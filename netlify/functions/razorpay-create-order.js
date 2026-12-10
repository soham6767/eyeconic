// Netlify Function: Create a Razorpay Order securely using server-side Key Secret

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

  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) {
    return jsonResponse(503, {
      error: "Razorpay keys not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Netlify Environment Variables."
    });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return jsonResponse(400, { error: "Invalid JSON request body" });
  }

  const amountInINR = Number(body.amountInINR);
  const amountPaise = Math.round(amountInINR * 100);
  const receipt = String(body.receipt || `EYE-${Date.now()}`).slice(0, 40);

  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    return jsonResponse(400, { error: "Order amount must be at least ₹1.00" });
  }

  try {
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authToken}`
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
        notes: body.notes && typeof body.notes === "object" ? body.notes : {}
      })
    });

    const data = await rzpRes.json();
    if (!rzpRes.ok || !data.id) {
      const msg = (data && data.error && data.error.description) || "Failed to create Razorpay order";
      return jsonResponse(rzpRes.status || 502, { error: msg });
    }

    return jsonResponse(200, {
      razorpayOrderId: data.id,
      amount: data.amount,
      currency: data.currency || "INR",
      keyId
    });
  } catch (err) {
    return jsonResponse(500, { error: err.message || "Razorpay order creation error" });
  }
};
