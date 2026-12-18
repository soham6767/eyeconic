// Netlify Function: Rate-limited server proxy for Track Order lookups
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimitDistributed,
  safeJsonParse,
  stripControlChars,
  normalizeIndianPhone,
  getSupabaseServerConfig
} = require("./_security");

exports.handler = async (event) => {
  const originCheck = verifyRequestOrigin(event);
  const requestOrigin = originCheck.origin || resolveRequestOrigin(event.headers);

  if (event.httpMethod === "OPTIONS") {
    if (!originCheck.ok) {
      return jsonResponse(403, { error: "Origin not allowed" }, requestOrigin);
    }
    return { statusCode: 204, headers: jsonResponse(204, {}, requestOrigin).headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" }, requestOrigin);
  }

  if (!originCheck.ok) {
    return jsonResponse(403, { error: "Forbidden origin" }, requestOrigin);
  }

  const clientIp = getClientIp(event);
  if (!(await checkRateLimitDistributed(clientIp, "track-order", 20, 60 * 1000))) {
    return jsonResponse(429, { error: "Too many tracking attempts. Please wait a minute and try again." }, requestOrigin);
  }

  let body;
  try {
    body = safeJsonParse(event.body || "{}");
  } catch (err) {
    return jsonResponse(err.statusCode || 400, { error: err.message || "Invalid request" }, requestOrigin);
  }

  const orderId = stripControlChars(body.orderId).slice(0, 40);
  const mode = body.mode === "phone" ? "phone" : "email";
  let contact = stripControlChars(body.contact).slice(0, 150);

  if (orderId.length < 6 || contact.length < 5) {
    return jsonResponse(400, { error: "Please enter a valid Order ID and contact detail." }, requestOrigin);
  }

  if (mode === "phone") {
    const normalized = normalizeIndianPhone(contact);
    if (normalized.length < 10) {
      return jsonResponse(400, { error: "Please enter a valid 10-digit phone number." }, requestOrigin);
    }
    contact = normalized;
  } else {
    contact = contact.toLowerCase();
  }

  const { url, serviceKey, anonKey } = getSupabaseServerConfig();
  const apiKey = serviceKey || anonKey || process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_J5416kZxGoNm542sBRSBzw_u9yHXa7f";

  try {
    const res = await fetch(`${url}/rest/v1/rpc/track_eyeconic_order`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: apiKey,
        ...(serviceKey ? { Authorization: `Bearer ${serviceKey}` } : {})
      },
      body: JSON.stringify({
        p_order_id: orderId,
        p_contact: contact
      })
    });
    if (!res.ok) {
      return jsonResponse(502, { error: "Unable to check order status right now" }, requestOrigin);
    }
    const rows = await res.json().catch(() => []);
    const order = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    return jsonResponse(200, { found: Boolean(order), order }, requestOrigin);
  } catch {
    return jsonResponse(500, { error: "Unable to check order status right now" }, requestOrigin);
  }
};
