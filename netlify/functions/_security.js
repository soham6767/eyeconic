const crypto = require("crypto");
const EYECONIC_DATA = require("../../data.js");

const MAX_BODY_BYTES = 16 * 1024; // 16 KB max JSON payload per API request
const MAX_LINE_ITEMS = 50;
const MAX_ORDER_TOKEN_AGE_MS = 30 * 60 * 1000; // 30 minutes
const DEFAULT_SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";

const STORE_COUPONS = [
  { code: "EYE10", minExclusive: 499, discountPercent: 10 },
  { code: "EYE15", minExclusive: 799, discountPercent: 15 }
];

const PRODUCTS_BY_SLUG = new Map(
  (EYECONIC_DATA.products || []).map((p) => [p.slug, p])
);

const RATE_BUCKETS = new Map();

function buildAllowedOrigins() {
  const origins = new Set([
    "https://eyeconicc.netlify.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000"
  ]);
  [process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.SITE_URL].forEach((val) => {
    if (!val) return;
    try {
      origins.add(new URL(val).origin);
    } catch {}
  });
  return origins;
}

function isOriginAllowed(origin) {
  if (!origin) return false;
  if (buildAllowedOrigins().has(origin)) return true;
  // Allow Netlify deploy previews strictly for the eyeconicc project
  return /^https:\/\/[a-z0-9-]+--eyeconicc\.netlify\.app$/i.test(origin);
}

function resolveRequestOrigin(headers = {}) {
  const origin = headers.origin || headers.Origin || "";
  if (origin) return origin.trim();
  const referer = headers.referer || headers.Referer || "";
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return "";
    }
  }
  return "";
}

function getCorsHeaders(requestOrigin) {
  const base = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    Vary: "Origin"
  };
  if (requestOrigin && isOriginAllowed(requestOrigin)) {
    base["Access-Control-Allow-Origin"] = requestOrigin;
    base["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    base["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return base;
}

function jsonResponse(statusCode, payload, requestOrigin = "") {
  return {
    statusCode,
    headers: getCorsHeaders(requestOrigin),
    body: JSON.stringify(payload)
  };
}

function verifyRequestOrigin(event) {
  const headers = event.headers || {};
  const originHeader = (headers.origin || headers.Origin || "").trim();
  const refererHeader = (headers.referer || headers.Referer || "").trim();

  if (originHeader && !isOriginAllowed(originHeader)) {
    return { ok: false, origin: originHeader };
  }
  if (!originHeader && refererHeader) {
    let refOrigin = "";
    try {
      refOrigin = new URL(refererHeader).origin;
    } catch {
      return { ok: false, origin: "" };
    }
    if (!isOriginAllowed(refOrigin)) {
      return { ok: false, origin: refOrigin };
    }
    return { ok: true, origin: refOrigin };
  }
  return { ok: true, origin: originHeader };
}

function getClientIp(headers = {}) {
  const raw =
    headers["x-nf-client-connection-ip"] ||
    headers["x-forwarded-for"] ||
    headers["client-ip"] ||
    "unknown";
  return String(raw).split(",")[0].trim().slice(0, 64) || "unknown";
}

function checkRateLimit(clientIp, bucket, limit = 25, windowMs = 60 * 1000) {
  const key = `${bucket}:${clientIp}`;
  const now = Date.now();
  const timestamps = (RATE_BUCKETS.get(key) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= limit) {
    RATE_BUCKETS.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  RATE_BUCKETS.set(key, timestamps);
  // Prevent unbounded growth on long-lived containers
  if (RATE_BUCKETS.size > 2000) {
    for (const [k, list] of RATE_BUCKETS.entries()) {
      if (!list.length || now - list[list.length - 1] >= windowMs) {
        RATE_BUCKETS.delete(k);
      }
    }
  }
  return true;
}

function safeJsonParse(rawText) {
  if (typeof rawText !== "string") {
    throw new Error("Invalid request body");
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    const err = new Error("Request payload too large");
    err.statusCode = 413;
    throw err;
  }
  const parsed = JSON.parse(rawText || "{}", (key, value) => {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      return undefined;
    }
    return value;
  });
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JSON payload must be an object");
  }
  return parsed;
}

function stripControlChars(str) {
  return String(str || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
}

function sanitizeCustomer(rawCustomer) {
  if (!rawCustomer || typeof rawCustomer !== "object" || Array.isArray(rawCustomer)) {
    return { error: "Customer details are required" };
  }
  const name = stripControlChars(rawCustomer.name).replace(/\s+/g, " ");
  const email = stripControlChars(rawCustomer.email).toLowerCase();
  const phone = stripControlChars(rawCustomer.phone).replace(/\s+/g, " ");
  const address = stripControlChars(rawCustomer.address).replace(/\s+/g, " ");

  if (name.length < 2 || name.length > 100) {
    return { error: "Please enter a valid full name (2–100 characters)" };
  }
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(email) || email.length > 150) {
    return { error: "Please enter a valid email address" };
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 6 || phoneDigits.length > 15 || phone.length > 25) {
    return { error: "Please enter a valid phone number" };
  }
  if (address.length < 5 || address.length > 500) {
    return { error: "Please enter a complete shipping address (5–500 characters)" };
  }

  return {
    customer: { name, email, phone, address }
  };
}

function computeServerOrder(rawItems, rawCouponCode) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: "Your cart is empty" };
  }
  if (rawItems.length > MAX_LINE_ITEMS) {
    return { error: "Too many distinct items in one order" };
  }

  const aggregated = new Map();
  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return { error: "Invalid cart item entry" };
    }
    const slug = typeof entry.slug === "string" ? entry.slug.trim() : "";
    const qty = Number(entry.qty);
    if (!slug || !PRODUCTS_BY_SLUG.has(slug)) {
      return { error: "One or more products in your cart are no longer available" };
    }
    if (!Number.isInteger(qty) || qty < 1) {
      return { error: "Item quantities must be positive whole numbers" };
    }
    const product = PRODUCTS_BY_SLUG.get(slug);
    if (!product.inStock) {
      return { error: `${product.name} is currently out of stock` };
    }
    const maxQty = Math.max(1, Number(product.qty) || 10);
    const nextQty = (aggregated.get(slug) || 0) + qty;
    if (nextQty > maxQty) {
      return { error: `Maximum available quantity for ${product.name} is ${maxQty}` };
    }
    aggregated.set(slug, nextQty);
  }

  const orderItems = [];
  let subtotal = 0;
  for (const [slug, qty] of aggregated.entries()) {
    const product = PRODUCTS_BY_SLUG.get(slug);
    const unitPrice = Number(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { error: `Invalid catalog pricing for ${product.name}` };
    }
    const lineTotal = Number((unitPrice * qty).toFixed(2));
    subtotal = Number((subtotal + lineTotal).toFixed(2));
    orderItems.push({
      slug: product.slug,
      name: product.name,
      price: unitPrice,
      qty,
      lineTotal
    });
  }

  let autoDiscountPercent = 0;
  let activeCode = "";
  if (subtotal > 799) {
    autoDiscountPercent = 15;
    activeCode = "EYE15";
  } else if (subtotal > 499) {
    autoDiscountPercent = 10;
    activeCode = "EYE10";
  }

  const manualCode = typeof rawCouponCode === "string" ? rawCouponCode.trim().toUpperCase() : "";
  const matchedManual = STORE_COUPONS.find((c) => c.code === manualCode && subtotal > c.minExclusive);
  const discountPercent = matchedManual ? Math.max(autoDiscountPercent, matchedManual.discountPercent) : autoDiscountPercent;
  const effectiveCode = matchedManual && matchedManual.discountPercent >= autoDiscountPercent ? matchedManual.code : activeCode;
  const discountAmount = discountPercent > 0 ? Number(((subtotal * discountPercent) / 100).toFixed(2)) : 0;
  const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
  const amountPaise = Math.round(finalTotal * 100);

  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    return { error: "Order amount must be at least ₹1.00" };
  }

  return {
    items: orderItems,
    pricing: {
      subtotal,
      discountPercent,
      discountAmount,
      finalTotal,
      amountPaise,
      couponCode: effectiveCode || null
    }
  };
}

function generateOrderId() {
  return `EYE-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

function toBase64Url(bufOrStr) {
  return Buffer.from(bufOrStr)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

function signOrderToken(payload, secret) {
  const envelope = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + MAX_ORDER_TOKEN_AGE_MS
  };
  const encoded = toBase64Url(JSON.stringify(envelope));
  const sig = crypto.createHmac("sha256", secret).update(`eyeconic_order:${encoded}`).digest("hex");
  return `${encoded}.${sig}`;
}

function verifyOrderToken(token, secret) {
  if (typeof token !== "string" || !token.includes(".")) {
    return { valid: false, error: "Missing order verification token" };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Malformed order verification token" };
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !/^[a-f0-9]{64}$/i.test(providedSig)) {
    return { valid: false, error: "Malformed order token signature" };
  }
  const expectedSig = crypto.createHmac("sha256", secret).update(`eyeconic_order:${encoded}`).digest("hex");
  const actualBuf = Buffer.from(providedSig.toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false, error: "Order verification token signature mismatch" };
  }

  let data;
  try {
    data = JSON.parse(fromBase64Url(encoded));
  } catch {
    return { valid: false, error: "Corrupted order verification token" };
  }
  if (!data || typeof data.exp !== "number" || Date.now() > data.exp) {
    return { valid: false, error: "Checkout session expired. Please refresh the cart and try again." };
  }
  return { valid: true, data };
}

function getSupabaseServerConfig() {
  const url = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { url, serviceKey };
}

module.exports = {
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimit,
  safeJsonParse,
  sanitizeCustomer,
  computeServerOrder,
  generateOrderId,
  signOrderToken,
  verifyOrderToken,
  getSupabaseServerConfig
};
