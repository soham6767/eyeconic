// Netlify Function: Server-priced Razorpay order creation with official Razorpay SDK
const security = require("./_security");
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimitDistributed,
  safeJsonParse,
  sanitizeCustomer,
  computeServerOrder,
  generateOrderId,
  getOrderTokenSecret,
  signOrderToken,
  getSupabaseServerConfig,
  verifySupabaseUser,
  savePendingOrder
} = security;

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
  if (!(await checkRateLimitDistributed(clientIp, "create-order", 25, 60 * 1000))) {
    return jsonResponse(429, { error: "Too many checkout requests. Please wait a minute and try again." }, requestOrigin);
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  const { serviceKey } = getSupabaseServerConfig();
  if (!keyId || !keySecret || !serviceKey) {
    return jsonResponse(
      503,
      { error: "Server payment or database credentials not configured yet." },
      requestOrigin
    );
  }

  let body;
  try {
    body = safeJsonParse(event.body || "{}");
  } catch (err) {
    return jsonResponse(err.statusCode || 400, { error: err.message || "Invalid JSON request body" }, requestOrigin);
  }

  const reqHeaders = event.headers || {};
  const authHeader = reqHeaders.authorization || reqHeaders.Authorization || "";
  const userCheck = await verifySupabaseUser(authHeader);
  if (!userCheck.ok) {
    return jsonResponse(
      userCheck.statusCode === 503 ? 503 : 401,
      { error: userCheck.statusCode === 503 ? userCheck.error : "Please sign in to place an order." },
      requestOrigin
    );
  }
  const authenticatedUserId = (userCheck.user && (userCheck.user.id || userCheck.user.sub)) || null;

  const customerResult = sanitizeCustomer(body.customer);
  if (customerResult.error) {
    return jsonResponse(400, { error: customerResult.error }, requestOrigin);
  }

  const orderCalc = await computeServerOrder(body.items, body.couponCode);
  if (orderCalc.error) {
    return jsonResponse(orderCalc.statusCode || 400, { error: orderCalc.error }, requestOrigin);
  }

  const rawCustomer = customerResult.customer;
  const boundEmail = (userCheck.user && userCheck.user.email)
    ? String(userCheck.user.email).trim().toLowerCase().slice(0, 150)
    : rawCustomer.email;
  const customer = { ...rawCustomer, email: boundEmail };
  const { items, pricing } = orderCalc;
  if (!Number.isFinite(pricing.amountPaise) || pricing.amountPaise < 100) {
    return jsonResponse(400, { error: "Minimum order amount is Rs.1 (100 paise)." }, requestOrigin);
  }
  const orderId = generateOrderId();

  try {
    const rzp = security.createRazorpayClient(keyId, keySecret);
    const data = await rzp.orders.create({
      amount: pricing.amountPaise,
      currency: "INR",
      receipt: orderId,
      payment_capture: 1,
      notes: {
        eyeconic_order_id: orderId,
        customer_name: customer.name.slice(0, 80),
        customer_email: customer.email.slice(0, 100),
        customer_phone: customer.phone.slice(0, 20),
        subtotal: String(pricing.subtotal),
        discount_percent: String(pricing.discountPercent),
        coupon_code: pricing.couponCode || ""
      }
    });

    if (!data || !data.id) {
      return jsonResponse(500, { error: "Failed to initialize Razorpay order" }, requestOrigin);
    }

    await savePendingOrder({
      razorpay_order_id: data.id,
      order_id: orderId,
      user_id: authenticatedUserId,
      customer_name: customer.name,
      email: customer.email,
      phone: customer.phone,
      shipping_address: customer.address,
      items,
      subtotal: pricing.subtotal,
      discount_percent: pricing.discountPercent,
      discount_amount: pricing.discountAmount,
      coupon_code: pricing.couponCode || null,
      total: pricing.finalTotal
    });

    const tokenSecret = getOrderTokenSecret(keySecret);
    const orderToken = signOrderToken(
      {
        orderId,
        razorpayOrderId: data.id,
        userId: authenticatedUserId,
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
        order_id: data.id,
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
  } catch (err) {
    const rzpStatus = Number(err && (err.statusCode || err.status)) || 500;
    const msg =
      (err && err.error && err.error.description) ||
      (err && err.description) ||
      (err && err.message) ||
      "Unable to create payment order right now";

    if (rzpStatus === 401 || /authentication failed/i.test(msg)) {
      return jsonResponse(
        401,
        { error: "Razorpay authentication failed. Verify API credentials." },
        requestOrigin
      );
    }
    return jsonResponse(500, { error: msg }, requestOrigin);
  }
};
