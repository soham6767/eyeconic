// Netlify Function: Server-side customer support / contact form handler (keeps owner email hidden)
const crypto = require("crypto");
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimit,
  safeJsonParse,
  stripControlChars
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
  if (!checkRateLimit(clientIp, "contact-submit", 10, 60 * 1000)) {
    return jsonResponse(429, { error: "Too many support requests. Please wait a minute before retrying." }, requestOrigin);
  }

  let body;
  try {
    body = safeJsonParse(event.body || "{}");
  } catch (err) {
    return jsonResponse(err.statusCode || 400, { error: err.message || "Invalid request" }, requestOrigin);
  }

  const name = stripControlChars(body.name).slice(0, 100);
  const email = stripControlChars(body.email).toLowerCase().slice(0, 150);
  const orderId = stripControlChars(body.orderId || "").slice(0, 40);
  const message = stripControlChars(body.message).slice(0, 1500);

  if (name.length < 2) {
    return jsonResponse(400, { error: "Please enter your full name." }, requestOrigin);
  }
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(email)) {
    return jsonResponse(400, { error: "Please enter a valid email address." }, requestOrigin);
  }
  if (message.length < 10) {
    return jsonResponse(400, { error: "Please enter a message (at least 10 characters)." }, requestOrigin);
  }

  const ticketId = `SUP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const supportEmail = (process.env.SUPPORT_EMAIL || process.env.ORDER_NOTIFICATION_EMAIL || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || "Eyeconic Support <onboarding@resend.dev>").trim();

  if (apiKey && supportEmail) {
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [supportEmail],
          reply_to: email,
          subject: `[Eyeconic Support ${ticketId}] Inquiry from ${name}`,
          text: `Ticket: ${ticketId}\nName: ${name}\nEmail: ${email}\nOrder ID: ${orderId || "N/A"}\n\nMessage:\n${message}`
        })
      });
    } catch {}
  }

  return jsonResponse(200, { received: true, ticketId }, requestOrigin);
};
