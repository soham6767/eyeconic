// Netlify Function: Server-priced Razorpay order creation with strict input validation
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimit,
  safeJsonParse,
  sanitizeCustomer,
  computeServerOrder,
  generateOrderId,
  getOrderTokenSecret,
  signOrderToken
} = require("./_security");

exports.handler = async (event) => {
  const originCheck = verifyRequestOrigin(event);
  const requestOrigin = originCheck.origin || resolveRequestOrigin(event.headers);

  if (event.httpMethod === "OPTIONS") {
    if (!originCheck.ok) {
      return jsonResponse(403, { error: "Origin not allowed" }, requestOrigin);
    }
    return {
      statusCode: 204,
      headers: jsonResponse(204, {}, requestOrigin).headers,
      body: ""
    };
  }

  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" }, requestOrigin);
  }

  if (!originCheck.ok) {
    return jsonResponse(403, { error: "Forbidden origin" }, requestOrigin);
  }

  const clientIp = getClientIp(event);
  if (!checkRateLimit(clientIp, "create-order", 25, 60 * 1000)) {
    return jsonResponse(429, { error: "Too many checkout requests. Please wait a minute and try again." }, requestOrigin);
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) {
    return jsonResponse(
      503,
      { error: "Razorpay keys not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Netlify Environment Variables." },
      requestOrigin
    );
  }

  let body;
  try {
    body = safeJsonParse(event.body || "{}");
  } catch (err) {
    return jsonResponse(err.statusCode || 400, { error: err.message || "Invalid JSON request body" }, requestOrigin);
  }

  const customerResult = sanitizeCustomer(body.customer);
  if (customerResult.error) {
    return jsonResponse(400, { error: customerResult.error }, requestOrigin);
  }

  const orderCalc = await computeServerOrder(body.items, body.couponCode);
  if (orderCalc.error) {
    return jsonResponse(orderCalc.statusCode || 400, { error: orderCalc.error }, requestOrigin);
  }

  const { customer } = customerResult;
  const { items, pricing } = orderCalc;
  const orderId = generateOrderId();

  try {
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authToken}`
      },
      body: JSON.stringify({
        amount: pricing.amountPaise,
        currency: "INR",
        receipt: orderId,
        payment_capture: 1,
        notes: {
          eyeconic_order_id: orderId,
          customer_name: customer.name.slice(0, 80),
          customer_email: customer.email.slice(0, 100),
          customer_phone: customer.phone.slice(0, 20),
          shipping_address: customer.address.slice(0, 220),
          subtotal: String(pricing.subtotal),
          discount_percent: String(pricing.discountPercent),
          coupon_code: pricing.couponCode || "",
          items_compact: items.map((it) => `${it.slug}:${it.qty}`).join(",").slice(0, 250)
        }
      })
    });

    const data = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !data.id) {
      const msg = (data && data.error && data.error.description) || "Failed to initialize Razorpay order";
      return jsonResponse(rzpRes.status >= 400 && rzpRes.status < 500 ? rzpRes.status : 502, { error: msg }, requestOrigin);
    }

    const tokenSecret = getOrderTokenSecret(keySecret);
    const orderToken = signOrderToken(
      {
        orderId,
        razorpayOrderId: data.id,
        amountPaise: pricing.amountPaise,
        currency: data.currency || "INR",
        customer,
        items,
        pricing
      },
      tokenSecret
    );

    return jsonResponse(
      200,
      {
        razorpayOrderId: data.id,
        orderId,
        amount: data.amount,
        currency: data.currency || "INR",
        keyId,
        pricing,
        orderToken
      },
      requestOrigin
    );
  } catch {
    return jsonResponse(500, { error: "Unable to create payment order right now" }, requestOrigin);
  }
};
