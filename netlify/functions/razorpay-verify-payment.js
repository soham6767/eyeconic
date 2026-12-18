// Netlify Function: Cryptographically verify Razorpay signature + live captured status + atomic Supabase order save
const crypto = require("crypto");
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimitDistributed,
  safeJsonParse,
  getOrderTokenSecret,
  verifyOrderToken,
  getSupabaseServerConfig,
  decrementOrderStock,
  flagOrderOversellReview,
  getPendingOrderByRazorpayId,
  deletePendingOrder,
  saveOrderIdempotently,
  sendServerOrderEmail
} = require("./_security");

const RAZORPAY_ORDER_RE = /^order_[A-Za-z0-9]{1,40}$/;
const RAZORPAY_PAYMENT_RE = /^pay_[A-Za-z0-9]{1,40}$/;
const HEX_SIGNATURE_RE = /^[a-f0-9]{64}$/i;

async function verifyCapturedPaymentWithRazorpay(paymentId, expectedOrderId, expectedAmountPaise, keyId, keySecret) {
  const authToken = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${authToken}`
    }
  });
  let payment = await rzpRes.json().catch(() => null);
  if (!rzpRes.ok || !payment || !payment.id) {
    return { ok: false, error: "Could not confirm payment status with Razorpay" };
  }
  if (payment.id !== paymentId || payment.order_id !== expectedOrderId) {
    return { ok: false, error: "Payment does not match the created order" };
  }
  if (payment.currency !== "INR" || Number(payment.amount) !== Number(expectedAmountPaise)) {
    return { ok: false, error: "Paid amount does not match the order total" };
  }

  // If payment landed as authorized (manual capture setting), capture immediately and verify captured status
  if (payment.status === "authorized") {
    const capRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authToken}`
      },
      body: JSON.stringify({
        amount: Number(expectedAmountPaise),
        currency: "INR"
      })
    });
    const capData = await capRes.json().catch(() => null);
    if (!capRes.ok || !capData || capData.status !== "captured") {
      return { ok: false, error: "Payment could not be captured yet" };
    }
    payment = capData;
  }

  if (payment.status !== "captured") {
    return { ok: false, error: `Payment is not captured (status: ${payment.status || "unknown"})` };
  }
  return { ok: true, payment };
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

  const clientIp = getClientIp(event);
  if (!(await checkRateLimitDistributed(clientIp, "verify-payment", 30, 60 * 1000))) {
    return jsonResponse(429, { error: "Too many verification requests. Please wait a moment." }, requestOrigin);
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  const { serviceKey } = getSupabaseServerConfig();
  if (!keyId || !keySecret || !serviceKey) {
    return jsonResponse(503, { error: "Server payment or database credentials are not configured" }, requestOrigin);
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

  const tokenSecret = getOrderTokenSecret(keySecret);
  const tokenResult = verifyOrderToken(orderToken, tokenSecret);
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
    const apiCheck = await verifyCapturedPaymentWithRazorpay(
      razorpayPaymentId,
      razorpayOrderId,
      tokenData.amountPaise,
      keyId,
      keySecret
    );
    if (!apiCheck.ok) {
      return jsonResponse(400, { verified: false, error: apiCheck.error }, requestOrigin);
    }

    const pendingOrder = await getPendingOrderByRazorpayId(razorpayOrderId);

    const orderPayload = {
      order_id: (pendingOrder && pendingOrder.order_id) || tokenData.orderId,
      user_id: tokenData.userId || (pendingOrder && pendingOrder.user_id) || null,
      customer_name: (pendingOrder && pendingOrder.customer_name) || tokenData.customer.name,
      email: (pendingOrder && pendingOrder.email) || tokenData.customer.email,
      phone: (pendingOrder && pendingOrder.phone) || tokenData.customer.phone,
      shipping_address: (pendingOrder && pendingOrder.shipping_address) || tokenData.customer.address,
      items: (pendingOrder && Array.isArray(pendingOrder.items) && pendingOrder.items.length > 0)
        ? pendingOrder.items
        : tokenData.items,
      subtotal: tokenData.pricing.subtotal,
      discount_percent: tokenData.pricing.discountPercent,
      discount_amount: tokenData.pricing.discountAmount,
      coupon_code: tokenData.pricing.couponCode || null,
      total: tokenData.pricing.finalTotal,
      payment_method: `Razorpay Paid (${razorpayPaymentId})`,
      status: "Payment Verified (Razorpay) — Preparing for Dispatch (2–3 working days)"
    };

    const dbSave = await saveOrderIdempotently(orderPayload, razorpayPaymentId);
    let oversellNote = null;
    if (!dbSave.deduplicated) {
      const stockResult = await decrementOrderStock(orderPayload.items);
      oversellNote = await flagOrderOversellReview(orderPayload.order_id, stockResult);
      if (oversellNote) {
        orderPayload.tracking_note = oversellNote;
      }
    }
    const emailResult = !dbSave.deduplicated
      ? await sendServerOrderEmail(orderPayload)
      : { sent: true };

    await deletePendingOrder(razorpayOrderId);

    return jsonResponse(
      200,
      {
        verified: true,
        orderSavedInDb: true,
        emailSent: Boolean(emailResult.sent),
        oversellReview: Boolean(oversellNote),
        razorpayOrderId,
        paymentId: razorpayPaymentId,
        order: orderPayload
      },
      requestOrigin
    );
  } catch {
    return jsonResponse(500, { verified: false, error: "Unable to finalize verified order" }, requestOrigin);
  }
};
