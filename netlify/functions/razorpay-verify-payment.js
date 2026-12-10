// Netlify Function: Cryptographically verify Razorpay payment signature (HMAC-SHA256)
const crypto = require("crypto");

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keySecret) {
    return jsonResponse(503, { error: "RAZORPAY_KEY_SECRET is not configured on the server" });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return jsonResponse(400, { error: "Invalid JSON body" });
  }

  const razorpayOrderId = String(body.razorpay_order_id || "").trim();
  const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
  const razorpaySignature = String(body.razorpay_signature || "").trim();

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return jsonResponse(400, { verified: false, error: "Missing Razorpay payment fields" });
  }

  const expectedHex = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  const actualBuf = Buffer.from(razorpaySignature, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const isValid = actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

  if (!isValid) {
    return jsonResponse(400, { verified: false, error: "Payment signature verification failed" });
  }

  return jsonResponse(200, {
    verified: true,
    razorpayOrderId,
    paymentId: razorpayPaymentId
  });
};
