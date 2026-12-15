// Netlify Function: Signed Razorpay Webhook handler for asynchronous payment.captured reliability
const crypto = require("crypto");
const {
  jsonResponse,
  safeJsonParse,
  getSupabaseServerConfig,
  decrementOrderStock,
  saveOrderIdempotently,
  sendServerOrderEmail
} = require("./_security");

function parseCompactItems(rawCompact) {
  if (!rawCompact || typeof rawCompact !== "string") return [];
  return rawCompact
    .split(",")
    .map((entry) => {
      const [slugPart, qtyPart] = entry.split(":");
      const slug = String(slugPart || "").trim();
      const qty = Math.floor(Number(qtyPart));
      if (!/^[a-z0-9][a-z0-9-]{0,120}$/i.test(slug) || !Number.isFinite(qty) || qty <= 0) {
        return null;
      }
      return { slug, name: slug, qty };
    })
    .filter(Boolean);
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  const { serviceKey } = getSupabaseServerConfig();
  if (!webhookSecret || !serviceKey) {
    return jsonResponse(503, { error: "Webhook secret or database credentials not configured" });
  }

  const rawBody = typeof event.body === "string" ? event.body : "";
  const headers = event.headers || {};
  const signature = String(headers["x-razorpay-signature"] || headers["X-Razorpay-Signature"] || "").trim();

  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return jsonResponse(400, { error: "Invalid webhook signature format" });
  }

  const expectedSig = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  const actualBuf = Buffer.from(signature.toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return jsonResponse(401, { error: "Webhook signature verification failed" });
  }

  let payload;
  try {
    payload = safeJsonParse(rawBody);
  } catch {
    return jsonResponse(400, { error: "Invalid webhook JSON payload" });
  }

  if (payload.event !== "payment.captured") {
    return jsonResponse(200, { received: true, ignoredEvent: payload.event || "unknown" });
  }

  const payment = payload.payload && payload.payload.payment && payload.payload.payment.entity;
  if (!payment || !payment.id || payment.currency !== "INR" || Number(payment.amount) < 100) {
    return jsonResponse(400, { error: "Invalid payment entity in webhook" });
  }

  const notes = (payment.notes && typeof payment.notes === "object" ? payment.notes : {});
  const orderItems = parseCompactItems(notes.items_compact);
  const orderId = String(notes.eyeconic_order_id || `EYE-${String(payment.order_id || payment.id).slice(-10).toUpperCase()}`);
  const subtotal = Number(notes.subtotal || (Number(payment.amount) / 100).toFixed(2));
  const discountPercent = Math.max(0, Math.min(100, Number(notes.discount_percent || 0)));
  const total = Number((Number(payment.amount) / 100).toFixed(2));
  const discountAmount = Math.max(0, Number((subtotal - total).toFixed(2)));

  const orderPayload = {
    order_id: orderId,
    customer_name: String(notes.customer_name || "Razorpay Customer").slice(0, 100),
    email: String(notes.customer_email || payment.email || "unknown@eyeconic.store").slice(0, 150),
    phone: String(notes.customer_phone || payment.contact || "0000000000").slice(0, 25),
    shipping_address: String(notes.shipping_address || "Recorded via Razorpay Webhook").slice(0, 500),
    items: orderItems,
    subtotal,
    discount_percent: discountPercent,
    discount_amount: discountAmount,
    coupon_code: notes.coupon_code ? String(notes.coupon_code) : null,
    total,
    payment_method: `Razorpay Paid (${payment.id})`,
    status: "Payment Verified (Razorpay) — Preparing for Dispatch (2–3 working days)"
  };

  try {
    const dbSave = await saveOrderIdempotently(orderPayload, payment.id);
    if (!dbSave.deduplicated) {
      await decrementOrderStock(orderItems);
      await sendServerOrderEmail(orderPayload);
    }
    return jsonResponse(200, { received: true, saved: true, deduplicated: Boolean(dbSave.deduplicated) });
  } catch {
    return jsonResponse(500, { error: "Webhook persistence failed" });
  }
};
