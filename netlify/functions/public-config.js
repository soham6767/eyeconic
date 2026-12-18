// Netlify Function: Expose safe non-secret public runtime flags (e.g. Turnstile site key)
const {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin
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

  if (event.httpMethod !== "GET") {
    return jsonResponse(405, { error: "Method not allowed" }, requestOrigin);
  }

  if (!originCheck.ok) {
    return jsonResponse(403, { error: "Forbidden origin" }, requestOrigin);
  }

  const turnstileSiteKey = (process.env.TURNSTILE_SITE_KEY || "").trim();
  const hasTurnstileSecret = Boolean((process.env.TURNSTILE_SECRET_KEY || "").trim());

  return jsonResponse(
    200,
    {
      turnstileSiteKey: turnstileSiteKey && hasTurnstileSecret ? turnstileSiteKey : ""
    },
    requestOrigin
  );
};
