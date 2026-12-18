// Netlify Function: Admin-only Support Ticket Reply handler (verifies admin JWT, saves thread, emails buyer via Resend)
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimitDistributed,
  safeJsonParse,
  stripControlChars,
  getSupabaseServerConfig,
  verifySupabaseAdmin
} = require("./_security");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKET_CODE_RE = /^SUP-[A-Z0-9]{4,20}$/i;
const VALID_STATUSES = new Set(["open", "in_progress", "resolved"]);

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
  if (!(await checkRateLimitDistributed(clientIp, "ticket-reply", 30, 60 * 1000))) {
    return jsonResponse(429, { error: "Too many reply requests. Please wait a minute." }, requestOrigin);
  }

  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) {
    return jsonResponse(503, { error: "Database credentials are not configured" }, requestOrigin);
  }

  const headers = event.headers || {};
  const authHeader = headers.authorization || headers.Authorization || "";
  const adminCheck = await verifySupabaseAdmin(authHeader);
  if (!adminCheck.ok) {
    return jsonResponse(adminCheck.statusCode || 403, { error: adminCheck.error || "Forbidden" }, requestOrigin);
  }

  let body;
  try {
    body = safeJsonParse(event.body || "{}");
  } catch (err) {
    return jsonResponse(err.statusCode || 400, { error: err.message || "Invalid JSON body" }, requestOrigin);
  }

  const rowId = stripControlChars(body.id || "").trim();
  const ticketCode = stripControlChars(body.ticketId || "").trim().toUpperCase();
  const replyMessage = stripControlChars(body.replyMessage || body.message || "").slice(0, 3000);
  const requestedStatus = stripControlChars(body.status || "").trim();

  if (!UUID_RE.test(rowId) && !TICKET_CODE_RE.test(ticketCode)) {
    return jsonResponse(400, { error: "A valid ticket identifier is required." }, requestOrigin);
  }
  if (replyMessage.length < 2) {
    return jsonResponse(400, { error: "Please enter a reply message (at least 2 characters)." }, requestOrigin);
  }
  if (requestedStatus && !VALID_STATUSES.has(requestedStatus)) {
    return jsonResponse(400, { error: "Invalid ticket status." }, requestOrigin);
  }

  const serviceHeaders = {
    "Content-Type": "application/json",
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`
  };

  const filterParam = UUID_RE.test(rowId)
    ? `id=eq.${encodeURIComponent(rowId)}`
    : `ticket_id=eq.${encodeURIComponent(ticketCode)}`;

  try {
    const fetchRes = await fetch(`${url}/rest/v1/support_tickets?${filterParam}&select=*&limit=1`, {
      method: "GET",
      headers: serviceHeaders
    });

    if (!fetchRes.ok) {
      return jsonResponse(502, { error: "Unable to load support ticket" }, requestOrigin);
    }

    const rows = await fetchRes.json().catch(() => []);
    const ticket = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    if (!ticket) {
      return jsonResponse(404, { error: "Support ticket not found" }, requestOrigin);
    }

    const nowIso = new Date().toISOString();
    const existingMessages = Array.isArray(ticket.messages) ? ticket.messages : [];
    const updatedMessages = [
      ...existingMessages,
      {
        sender: "admin",
        sender_name: "Eyeconic Support",
        body: replyMessage,
        created_at: nowIso
      }
    ];

    const nextStatus = requestedStatus || (ticket.status === "open" ? "in_progress" : ticket.status || "in_progress");

    const patchRes = await fetch(`${url}/rest/v1/support_tickets?id=eq.${encodeURIComponent(ticket.id)}`, {
      method: "PATCH",
      headers: {
        ...serviceHeaders,
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        messages: updatedMessages,
        status: nextStatus,
        updated_at: nowIso
      })
    });

    if (!patchRes.ok) {
      return jsonResponse(502, { error: "Failed to save ticket reply" }, requestOrigin);
    }

    const updatedRows = await patchRes.json().catch(() => []);
    const updatedTicket = Array.isArray(updatedRows) && updatedRows.length > 0
      ? updatedRows[0]
      : { ...ticket, messages: updatedMessages, status: nextStatus, updated_at: nowIso };

    let emailSent = false;
    let emailWarning = null;
    const apiKey = (process.env.RESEND_API_KEY || "").trim();
    const supportEmail = (process.env.SUPPORT_EMAIL || process.env.ORDER_NOTIFICATION_EMAIL || "").trim();
    const fromEmail = (process.env.RESEND_FROM_EMAIL || "Eyeconic Support <onboarding@resend.dev>").trim();

    if (!apiKey) {
      emailWarning = "Reply saved in DB, but RESEND_API_KEY is not configured for customer emails.";
    } else if (ticket.email) {
      try {
        const emailPayload = {
          from: fromEmail,
          to: [ticket.email],
          subject: `Re: [${ticket.ticket_id}] ${ticket.subject}`,
          text: [
            `Hi ${ticket.customer_name || "there"},`,
            ``,
            `Our Eyeconic Support team has replied to your ticket (${ticket.ticket_id}):`,
            ``,
            replyMessage,
            ``,
            `---`,
            `Ticket Reference: ${ticket.ticket_id}`,
            `Category: ${ticket.category || "General Query"}`,
            ticket.order_id ? `Order ID: ${ticket.order_id}` : null,
            `Status: ${nextStatus.replace("_", " ").toUpperCase()}`,
            ``,
            `Warm regards,`,
            `Eyeconic Care Team`
          ]
            .filter((line) => line !== null)
            .join("\n")
        };
        if (supportEmail) {
          emailPayload.reply_to = supportEmail;
        }
        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify(emailPayload)
        });
        emailSent = emailRes.ok;
        if (!emailRes.ok) {
          const errData = await emailRes.json().catch(() => null);
          const providerMsg = (errData && (errData.message || errData.error)) || `HTTP ${emailRes.status}`;
          emailWarning = fromEmail.toLowerCase().includes("onboarding@resend.dev")
            ? `Reply saved in DB, but customer email failed (${providerMsg}). Set RESEND_FROM_EMAIL to a verified domain in Netlify.`
            : `Reply saved in DB, but customer email failed (${providerMsg}).`;
        }
      } catch {
        emailSent = false;
        emailWarning = "Reply saved in DB, but outbound email delivery failed.";
      }
    }

    return jsonResponse(
      200,
      {
        sent: true,
        emailSent,
        ...(emailWarning ? { emailWarning } : {}),
        ticket: updatedTicket
      },
      requestOrigin
    );
  } catch {
    return jsonResponse(500, { error: "Unable to send reply right now" }, requestOrigin);
  }
};
