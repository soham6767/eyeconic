// Netlify Function: Cryptographically verify Razorpay signature + live API payment + persist verified order
const crypto = require("crypto");
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimit,
  safeJsonParse,
  verifyOrderToken,
  getSupabaseServerConfig
} = require("./_security");

const RAZORPAY_ORDER_RE = /^order_[A-Za-z0-9]{1,40}$/;
const RAZORPAY_PAYMENT_RE = /^pay_[A-Za-z0-9]{1,40}$/;
const HEX_SIGNATURE_RE = /^[a-f0-9]{64}$/i;

async function verifyRazorpayPaymentStatus(paymentId, expectedOrderId, expectedAmountPaise, keyId, keySecret) {
  const authToken = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${authToken}`
    }
  });
  const payment = await rzpRes.json().catch(() => null);
  if (!rzpRes.ok || !payment || !payment.id) {
    return { ok: false, error: "Could not confirm payment status with Razorpay" };
  }
  if (payment.id !== paymentId || payment.order_id !== expectedOrderId) {
    return { ok: false, error: "Payment does not match the created order" };
  }
  if (payment.currency !== "INR" || Number(payment.amount) !== Number(expectedAmountPaise)) {
    return { ok: false, error: "Paid amount does not match the order total" };
  }
  if (payment.status !== "captured" && payment.status !== "authorized") {
    return { ok: false, error: `Payment is not completed (status: ${payment.status || "unknown"})` };
  }
  return { ok: true, payment };
}

async function saveVerifiedOrderToSupabase(orderPayload) {
  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) {
    return { saved: false, reason: "SUPABASE_SERVICE_ROLE_KEY not configured" };
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`
  };

  // Prevent replay of an already-recorded Razorpay payment ID or order ID
  const dupFilter = `or=(order_id.eq.${encodeURIComponent(orderPayload.order_id)},payment_method.eq.${encodeURIComponent(orderPayload.payment_method)})`;
  const existingRes = await fetch(`${url}/rest/v1/orders?${dupFilter}&select=order_id&limit=1`, {
    method: "GET",
    headers
  });
  if (existingRes.ok) {
    const existingRows = await existingRes.json().catch(() => []);
    if (Array.isArray(existingRows) && existingRows.length > 0) {
      return { saved: true, deduplicated: true };
    }
  }

  const insertRes = await fetch(`${url}/rest/v1/orders`, {
    method: "POST",
    headers: {
      ...headers,
      Prefer: "return=minimal"
    },
    body: JSON.stringify(orderPayload)
  });

  if (!insertRes.ok) {
    const errBody = await insertRes.json().catch(() => null);
    throw new Error((errBody && errBody.message) || `Database save error (${insertRes.status})`);
  }
  return { saved: true, deduplicated: false };
}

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

  const clientIp = getClientIp(event.headers);
  if (!checkRateLimit(clientIp, "verify-payment", 30, 60 * 1000)) {
    return jsonResponse(429, { error: "Too many verification requests. Please wait a moment." }, requestOrigin);
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) {
    return jsonResponse(503, { error: "Razorpay server credentials are not configured" }, requestOrigin);
  }

  let body;
  try {
    body = safeJsonParse(event.body || "{}");
  } catch (err) {
    return jsonResponse(err.statusCode || 400, { error: err.message || "Invalid JSON body" }, requestOrigin);
  }

  const razorpayOrderId = String(body.razorpay_order_id || "").trim();
  const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
  const razorpaySignature = String(body.razorpay_signature || "").trim();
  const orderToken = String(body.orderToken || "").trim();

  if (
    !RAZORPAY_ORDER_RE.test(razorpayOrderId) ||
    !RAZORPAY_PAYMENT_RE.test(razorpayPaymentId) ||
    !HEX_SIGNATURE_RE.test(razorpaySignature)
  ) {
    return jsonResponse(400, { verified: false, error: "Invalid Razorpay payment fields" }, requestOrigin);
  }

  const tokenResult = verifyOrderToken(orderToken, keySecret);
  if (!tokenResult.valid) {
    return jsonResponse(400, { verified: false, error: tokenResult.error }, requestOrigin);
  }

  const tokenData = tokenResult.data;
  if (tokenData.razorpayOrderId !== razorpayOrderId) {
    return jsonResponse(400, { verified: false, error: "Order ID does not match checkout session" }, requestOrigin);
  }

  const expectedHex = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  const actualBuf = Buffer.from(razorpaySignature.toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const isSigValid = actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

  if (!isSigValid) {
    return jsonResponse(400, { verified: false, error: "Payment signature verification failed" }, requestOrigin);
  }

  try {
    const apiCheck = await verifyRazorpayPaymentStatus(
      razorpayPaymentId,
      razorpayOrderId,
      tokenData.amountPaise,
      keyId,
      keySecret
    );
    if (!apiCheck.ok) {
      return jsonResponse(400, { verified: false, error: apiCheck.error }, requestOrigin);
    }

    const orderPayload = {
      order_id: tokenData.orderId,
      customer_name: tokenData.customer.name,
      email: tokenData.customer.email,
      phone: tokenData.customer.phone,
      shipping_address: tokenData.customer.address,
      items: tokenData.items,
      subtotal: tokenData.pricing.subtotal,
      discount_percent: tokenData.pricing.discountPercent,
      discount_amount: tokenData.pricing.discountAmount,
      coupon_code: tokenData.pricing.couponCode || null,
      total: tokenData.pricing.finalTotal,
      payment_method: `Razorpay Paid (${razorpayPaymentId})`,
      status: "Payment Verified (Razorpay) — Preparing for Dispatch (2–3 working days)"
    };

    const dbSave = await saveVerifiedOrderToSupabase(orderPayload);

    return jsonResponse(
      200,
      {
        verified: true,
        orderSavedInDb: Boolean(dbSave.saved),
        razorpayOrderId,
        paymentId: razorpayPaymentId,
        order: orderPayload
      },
      requestOrigin
    );
  } catch (err) {
    return jsonResponse(500, { verified: false, error: "Unable to finalize verified order" }, requestOrigin);
  }
};
