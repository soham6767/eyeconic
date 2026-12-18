const crypto = require("crypto");
const Razorpay = require("razorpay");
const {
  validatePaymentVerification,
  validateWebhookSignature
} = require("razorpay/dist/utils/razorpay-utils");

const MAX_BODY_BYTES = 16 * 1024;
const MAX_LINE_ITEMS = 50;
const MAX_ORDER_TOKEN_AGE_MS = 30 * 60 * 1000;
const DEFAULT_SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_J5416kZxGoNm542sBRSBzw_u9yHXa7f";
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,120}$/i;
const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;
let jwksCache = { url: "", fetchedAt: 0, keys: [] };

const STORE_COUPONS = [
  { code: "EYE10", minExclusive: 499, discountPercent: 10 },
  { code: "EYE15", minExclusive: 799, discountPercent: 15 }
];

const BUNDLE_VIBES = [
  {
    id: "minimal",
    label: "Everyday Minimal",
    slugs: ["star-promise-necklace", "red-stone-promise-ring", "lily-charm-bracelet"]
  },
  {
    id: "mens",
    label: "Men's Edit",
    slugs: ["star-double-layer-stainless-steel-bracelet", "new-y2k-adjustable-ring-e", "silver-dolphin-pendant"]
  },
  {
    id: "under199",
    label: "Under ₹199 Steals",
    slugs: ["rhinestone-bracelet-pink-stone", "y2k-bow-earring", "angel-heart-y2k-pendant"]
  },
  {
    id: "party",
    label: "Party Sparkle",
    slugs: ["honeybee-promise-necklace", "pink-teardrop-dainty-hanging-hoop", "rhinestone-bracelet-white-stone"]
  }
];

const RATE_BUCKETS = new Map();

function isDevMode() {
  return process.env.EYECONIC_DEV === "true" || process.env.CONTEXT === "dev";
}

function buildAllowedOrigins() {
  const origins = new Set(["https://eyeconicc.netlify.app"]);
  if (isDevMode()) {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  [process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.SITE_URL].forEach((val) => {
    if (!val) return;
    try {
      const parsed = new URL(val);
      if (parsed.protocol === "https:" || isDevMode()) {
        origins.add(parsed.origin);
      }
    } catch {}
  });
  return origins;
}

function isOriginAllowed(origin) {
  if (!origin) return false;
  if (buildAllowedOrigins().has(origin)) return true;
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
    base["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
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

  if (originHeader) {
    return { ok: isOriginAllowed(originHeader), origin: originHeader };
  }

  if (refererHeader) {
    let refOrigin = "";
    try {
      refOrigin = new URL(refererHeader).origin;
    } catch {
      return { ok: false, origin: "" };
    }
    return { ok: isOriginAllowed(refOrigin), origin: refOrigin };
  }

  // Require Origin/Referer on production POSTs; allow originless requests only in local dev/unit tools
  if (!isDevMode() && event.httpMethod === "POST") {
    return { ok: false, origin: "" };
  }
  return { ok: true, origin: "" };
}

function getClientIp(event) {
  const headers = (event && event.headers) || {};
  const lowerHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    lowerHeaders[String(k).toLowerCase()] = v;
  }
  const nfIp =
    lowerHeaders["x-nf-client-connection-ip"] ||
    lowerHeaders["client-ip"] ||
    lowerHeaders["cf-connecting-ip"];
  if (nfIp) {
    const candidate = String(nfIp).split(",")[0].trim().slice(0, 64);
    if (candidate) return candidate;
  }
  const xff = lowerHeaders["x-forwarded-for"];
  if (xff) {
    const candidate = String(xff).split(",")[0].trim().slice(0, 64);
    if (candidate) return candidate;
  }
  if (isDevMode() && event && event.remoteIp) {
    return String(event.remoteIp).slice(0, 64);
  }
  const ua = String(lowerHeaders["user-agent"] || "").slice(0, 80);
  const origin = String(lowerHeaders["origin"] || lowerHeaders["referer"] || "").slice(0, 80);
  if (ua || origin) {
    const tag = crypto.createHash("sha256").update(`${ua}|${origin}`).digest("hex").slice(0, 16);
    return `anon-${tag}`;
  }
  return "unknown";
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
  if (RATE_BUCKETS.size > 2000) {
    for (const [k, list] of RATE_BUCKETS.entries()) {
      if (!list.length || now - list[list.length - 1] >= windowMs) {
        RATE_BUCKETS.delete(k);
      }
    }
  }
  return true;
}

async function checkRateLimitDistributed(clientIp, bucket, limit = 25, windowMs = 60 * 1000) {
  const localAllowed = checkRateLimit(clientIp, bucket, limit, windowMs);
  if (!localAllowed) {
    return false;
  }

  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) {
    return true;
  }

  const key = `${bucket}:${clientIp}`.slice(0, 160);
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  try {
    const res = await fetch(`${url}/rest/v1/rpc/check_rate_limit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      },
      body: JSON.stringify({
        p_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds
      })
    });
    if (!res.ok) {
      return localAllowed;
    }
    const allowed = await res.json().catch(() => null);
    if (typeof allowed === "boolean") {
      return allowed;
    }
    return localAllowed;
  } catch {
    return localAllowed;
  }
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

function normalizeIndianPhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

function sanitizeCustomer(rawCustomer) {
  if (!rawCustomer || typeof rawCustomer !== "object" || Array.isArray(rawCustomer)) {
    return { error: "Customer details are required" };
  }
  const name = stripControlChars(rawCustomer.name).replace(/\s+/g, " ");
  const email = stripControlChars(rawCustomer.email).toLowerCase();
  const phoneRaw = stripControlChars(rawCustomer.phone).replace(/\s+/g, " ");
  const normalizedPhone = normalizeIndianPhone(phoneRaw);

  if (name.length < 2 || name.length > 100) {
    return { error: "Please enter a valid full name (2–100 characters)" };
  }
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(email) || email.length > 150) {
    return { error: "Please enter a valid email address" };
  }
  if (normalizedPhone.length < 10 || normalizedPhone.length > 15 || phoneRaw.length > 25) {
    return { error: "Please enter a valid 10-digit mobile number" };
  }

  let shippingAddress = "";
  if (rawCustomer.street !== undefined || rawCustomer.pincode !== undefined) {
    const street = stripControlChars(rawCustomer.street).replace(/\s+/g, " ");
    const city = stripControlChars(rawCustomer.city).replace(/\s+/g, " ");
    const state = stripControlChars(rawCustomer.state).replace(/\s+/g, " ");
    const pincode = stripControlChars(rawCustomer.pincode).replace(/\s+/g, "");

    if (street.length < 5 || street.length > 250) {
      return { error: "Please enter your house/street address (5–250 characters)" };
    }
    if (city.length < 2 || city.length > 80) {
      return { error: "Please enter a valid city" };
    }
    if (state.length < 2 || state.length > 80) {
      return { error: "Please enter a valid state" };
    }
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      return { error: "Please enter a valid 6-digit Indian PIN code" };
    }
    shippingAddress = `${street}, ${city}, ${state} - ${pincode}`;
  } else {
    shippingAddress = stripControlChars(rawCustomer.address).replace(/\s+/g, " ");
    if (shippingAddress.length < 5 || shippingAddress.length > 500) {
      return { error: "Please enter a complete shipping address (5–500 characters)" };
    }
  }

  return {
    customer: { name, email, phone: normalizedPhone, address: shippingAddress }
  };
}

function hasCompleteBundle(slugCounts) {
  return BUNDLE_VIBES.some(
    (b) => Array.isArray(b.slugs) && b.slugs.length === 3 && b.slugs.every((slug) => (slugCounts.get(slug) || 0) >= 1)
  );
}

async function fetchLiveProductsBySlugs(slugs) {
  const cleanSlugs = Array.from(new Set(slugs)).filter((s) => SLUG_RE.test(s));
  if (cleanSlugs.length === 0) {
    return new Map();
  }

  const { url, serviceKey, anonKey } = getSupabaseServerConfig();
  const readKey = serviceKey || anonKey || DEFAULT_SUPABASE_ANON_KEY;
  const inList = cleanSlugs.join(",");
  const endpoint = `${url}/rest/v1/products?slug=in.(${encodeURIComponent(inList)})&is_active=eq.true&select=slug,name,price,stock,is_active`;

  const res = await fetch(endpoint, {
    method: "GET",
    headers: {
      apikey: readKey,
      Authorization: `Bearer ${readKey}`
    }
  });

  if (!res.ok) {
    const err = new Error(`Catalog lookup failed (${res.status})`);
    err.statusCode = 503;
    throw err;
  }

  const rows = await res.json().catch(() => []);
  const map = new Map();
  if (Array.isArray(rows)) {
    rows.forEach((row) => {
      if (row && typeof row.slug === "string") {
        map.set(row.slug, row);
      }
    });
  }
  return map;
}

async function computeServerOrder(rawItems, rawCouponCode) {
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
    if (!slug || !SLUG_RE.test(slug)) {
      return { error: "One or more products in your cart are no longer available" };
    }
    if (!Number.isInteger(qty) || qty < 1) {
      return { error: "Item quantities must be positive whole numbers" };
    }
    aggregated.set(slug, (aggregated.get(slug) || 0) + qty);
  }

  let productsBySlug;
  try {
    productsBySlug = await fetchLiveProductsBySlugs(Array.from(aggregated.keys()));
  } catch (err) {
    return {
      error: "Unable to verify live product pricing and stock right now. Please try again.",
      statusCode: err.statusCode || 503
    };
  }

  const orderItems = [];
  let subtotal = 0;
  for (const [slug, qty] of aggregated.entries()) {
    const product = productsBySlug.get(slug);
    if (!product || product.is_active === false) {
      return { error: "One or more products in your cart are no longer available" };
    }
    const availableStock = Number(product.stock);
    if (!Number.isFinite(availableStock) || availableStock <= 0) {
      return { error: `${product.name} is currently out of stock` };
    }
    if (qty > availableStock) {
      return { error: `Maximum available quantity for ${product.name} is ${availableStock}` };
    }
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
  const bundleMatched = hasCompleteBundle(aggregated);

  if (subtotal > 799) {
    autoDiscountPercent = 15;
    activeCode = "EYE15";
  } else if (subtotal > 499) {
    autoDiscountPercent = 10;
    activeCode = "EYE10";
  } else if (bundleMatched) {
    autoDiscountPercent = 10;
    activeCode = "BUNDLE10";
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
      couponCode: effectiveCode || null,
      bundleMatched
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

function getOrderTokenSecret(razorpaySecretFallback) {
  const dedicated = (process.env.ORDER_TOKEN_SECRET || "").trim();
  if (dedicated) return dedicated;
  return crypto
    .createHmac("sha256", String(razorpaySecretFallback || ""))
    .update("eyeconic_order_token_subkey_v1")
    .digest("hex");
}

function signOrderToken(payload, tokenSecret) {
  const envelope = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + MAX_ORDER_TOKEN_AGE_MS
  };
  const encoded = toBase64Url(JSON.stringify(envelope));
  const sig = crypto.createHmac("sha256", tokenSecret).update(`eyeconic_order:${encoded}`).digest("hex");
  return `${encoded}.${sig}`;
}

function verifyOrderToken(token, tokenSecret) {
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
  const expectedSig = crypto.createHmac("sha256", tokenSecret).update(`eyeconic_order:${encoded}`).digest("hex");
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
  const serviceKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY).trim();
  const jwksUrl = (process.env.SUPABASE_JWKS_URL || `${url}/auth/v1/.well-known/jwks.json`).trim();
  return { url, serviceKey, anonKey, jwksUrl };
}

function decodeBase64UrlToBuffer(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

async function fetchJwksKeys(jwksUrl, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && jwksCache.url === jwksUrl && jwksCache.keys.length > 0 && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keys;
  }
  const res = await fetch(jwksUrl, { method: "GET" });
  if (!res.ok) {
    throw new Error(`JWKS fetch failed (${res.status})`);
  }
  const data = await res.json().catch(() => null);
  const keys = data && Array.isArray(data.keys) ? data.keys : [];
  jwksCache = { url: jwksUrl, fetchedAt: now, keys };
  return keys;
}

async function verifyJwtWithJwks(token, jwksUrl, expectedIssuer, options = {}) {
  const requireAdminRole = options.requireAdminRole !== false;
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return { handled: false };

  let header;
  let payload;
  try {
    header = JSON.parse(decodeBase64UrlToBuffer(parts[0]).toString("utf8"));
    payload = JSON.parse(decodeBase64UrlToBuffer(parts[1]).toString("utf8"));
  } catch {
    return { handled: true, ok: false, statusCode: 401, error: "Malformed JWT token" };
  }

  if (!header || typeof header !== "object" || !payload || typeof payload !== "object" || typeof payload.exp !== "number") {
    return { handled: true, ok: false, statusCode: 401, error: "Invalid JWT claims" };
  }
  if (Date.now() >= payload.exp * 1000) {
    return { handled: true, ok: false, statusCode: 401, error: "Session expired" };
  }
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== "number" || Date.now() < payload.nbf * 1000) {
      return { handled: true, ok: false, statusCode: 401, error: "Session not active yet" };
    }
  }
  if (expectedIssuer) {
    const normalizedExpected = String(expectedIssuer).replace(/\/+$/, "");
    const normalizedIss = payload.iss ? String(payload.iss).replace(/\/+$/, "") : "";
    if (!normalizedIss || normalizedIss !== normalizedExpected) {
      return { handled: true, ok: false, statusCode: 401, error: "Token issuer invalid or missing" };
    }
  }
  const audOk = payload.aud === "authenticated" || (Array.isArray(payload.aud) && payload.aud.includes("authenticated"));
  if (!audOk) {
    return { handled: true, ok: false, statusCode: 401, error: "Invalid JWT audience" };
  }

  const headerAlg = String(header.alg || "").toUpperCase();
  if (!headerAlg || headerAlg === "NONE") {
    return { handled: true, ok: false, statusCode: 401, error: "Unsupported JWT algorithm" };
  }

  let keys = await fetchJwksKeys(jwksUrl, false);
  if (keys.length === 0 && headerAlg === "HS256") {
    return { handled: false };
  }
  if (headerAlg !== "ES256" && headerAlg !== "RS256") {
    return { handled: true, ok: false, statusCode: 401, error: "Unsupported JWT algorithm" };
  }

  const hasKids = keys.some((k) => Boolean(k && k.kid));
  if (hasKids && !header.kid) {
    return { handled: true, ok: false, statusCode: 401, error: "Missing JWT key ID" };
  }

  let jwk = keys.find((k) => (header.kid ? k && k.kid === header.kid : Boolean(k)));
  if (!jwk && header.kid) {
    keys = await fetchJwksKeys(jwksUrl, true);
    jwk = keys.find((k) => k && k.kid === header.kid);
  }
  if (!jwk) {
    return { handled: true, ok: false, statusCode: 401, error: "Signing key not found in JWKS" };
  }

  const jwkAlg = String(jwk.alg || "").toUpperCase();
  if (jwkAlg && jwkAlg !== headerAlg) {
    return { handled: true, ok: false, statusCode: 401, error: "JWT algorithm mismatch" };
  }
  const ktyOk = (headerAlg === "ES256" && jwk.kty === "EC") || (headerAlg === "RS256" && jwk.kty === "RSA");
  if (!ktyOk) {
    return { handled: true, ok: false, statusCode: 401, error: "JWT key type mismatch" };
  }

  try {
    const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, "utf8");
    const sigBuf = decodeBase64UrlToBuffer(parts[2]);
    const verified =
      headerAlg === "ES256"
        ? crypto.verify("sha256", signingInput, { key: publicKey, dsaEncoding: "ieee-p1363" }, sigBuf)
        : crypto.verify("sha256", signingInput, publicKey, sigBuf);

    if (!verified) {
      return { handled: true, ok: false, statusCode: 401, error: "Invalid JWT signature" };
    }
  } catch {
    return { handled: true, ok: false, statusCode: 401, error: "JWT signature verification failed" };
  }

  if (requireAdminRole) {
    const role = payload.app_metadata && payload.app_metadata.role;
    if (role !== "admin") {
      return { handled: true, ok: false, statusCode: 403, error: "Admin role required" };
    }
  }
  const normalizedUser = { ...payload, id: payload.id || payload.sub || null };
  return { handled: true, ok: true, user: normalizedUser };
}

async function verifySupabaseUser(authHeader) {
  const match = /^Bearer\s+(\S+)$/i.exec(String(authHeader || "").trim());
  if (!match) {
    return { ok: false, statusCode: 401, error: "Missing authorization token" };
  }
  const token = match[1];
  const { url, serviceKey, anonKey, jwksUrl } = getSupabaseServerConfig();
  const apiKey = serviceKey || anonKey;
  if (!apiKey) {
    return { ok: false, statusCode: 503, error: "Supabase credentials not configured" };
  }

  if (token.split(".").length === 3 && jwksUrl) {
    try {
      const jwksResult = await verifyJwtWithJwks(token, jwksUrl, `${url}/auth/v1`, { requireAdminRole: false });
      if (jwksResult.handled) {
        return jwksResult.ok
          ? { ok: true, user: jwksResult.user }
          : { ok: false, statusCode: jwksResult.statusCode, error: jwksResult.error };
      }
    } catch {
      // Fallback to /auth/v1/user if JWKS endpoint is unreachable or uses symmetric legacy HS256
    }
  }

  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${token}`
      }
    });
    if (!res.ok) {
      return { ok: false, statusCode: 401, error: "Invalid or expired user session" };
    }
    const user = await res.json().catch(() => null);
    if (!user || (!user.id && !user.sub)) {
      return { ok: false, statusCode: 401, error: "Invalid user session" };
    }
    return { ok: true, user: { ...user, id: user.id || user.sub } };
  } catch {
    return { ok: false, statusCode: 503, error: "Unable to verify user session" };
  }
}

async function verifySupabaseAdmin(authHeader) {
  const userCheck = await verifySupabaseUser(authHeader);
  if (!userCheck.ok) {
    return userCheck;
  }
  const role = userCheck.user && userCheck.user.app_metadata && userCheck.user.app_metadata.role;
  if (role !== "admin") {
    return { ok: false, statusCode: 403, error: "Admin role required" };
  }
  return userCheck;
}

async function decrementOrderStock(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { decremented: 0, oversoldItems: [], errors: [] };
  }
  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) {
    return { decremented: 0, oversoldItems: [], errors: ["Missing service role key"] };
  }

  let decremented = 0;
  const oversoldItems = [];
  const errors = [];
  for (const item of items) {
    if (!item || typeof item.slug !== "string") continue;
    const slug = item.slug.trim();
    const qty = Math.floor(Number(item.qty));
    if (!SLUG_RE.test(slug) || !Number.isFinite(qty) || qty <= 0) continue;
    try {
      const res = await fetch(`${url}/rest/v1/rpc/decrement_product_stock`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        },
        body: JSON.stringify({ p_slug: slug, p_qty: qty })
      });
      if (!res.ok) {
        errors.push(`${slug} (HTTP ${res.status})`);
        continue;
      }
      const data = await res.json().catch(() => null);
      if (data && typeof data === "object" && !Array.isArray(data)) {
        if (data.ok === false) {
          errors.push(`${slug} (${data.reason || "decrement failed"})`);
        } else {
          decremented += 1;
          if (data.oversold) {
            oversoldItems.push({
              slug,
              qty,
              previousStock: Number(data.previous_stock ?? 0),
              newStock: Number(data.new_stock ?? 0)
            });
          }
        }
      } else {
        decremented += 1;
      }
    } catch (err) {
      errors.push(`${slug} (${(err && err.message) || "network error"})`);
    }
  }
  return { decremented, oversoldItems, errors };
}

async function flagOrderOversellReview(orderId, stockResult) {
  if (!orderId || !stockResult) return null;
  const oversold = Array.isArray(stockResult.oversoldItems) ? stockResult.oversoldItems : [];
  const errors = Array.isArray(stockResult.errors) ? stockResult.errors : [];
  if (oversold.length === 0 && errors.length === 0) return null;

  const parts = [];
  if (oversold.length > 0) {
    parts.push(
      "Insufficient stock on: " +
        oversold.map((it) => `${it.slug} (wanted ${it.qty}, had ${it.previousStock})`).join(", ")
    );
  }
  if (errors.length > 0) {
    parts.push("Stock update errors: " + errors.join(", "));
  }
  const note = `[OVERSELL REVIEW] ${parts.join("; ")}`.slice(0, 480);

  const { url, serviceKey } = getSupabaseServerConfig();
  if (serviceKey) {
    try {
      await fetch(`${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "return=minimal"
        },
        body: JSON.stringify({ tracking_note: note })
      });
    } catch {}
  }
  return note;
}

async function savePendingOrder(pendingPayload) {
  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  let res = await fetch(`${url}/rest/v1/pending_orders?on_conflict=razorpay_order_id`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify(pendingPayload)
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    if (errBody && errBody.code === "PGRST204" && Object.prototype.hasOwnProperty.call(pendingPayload, "user_id")) {
      const { user_id, ...fallbackPayload } = pendingPayload;
      res = await fetch(`${url}/rest/v1/pending_orders?on_conflict=razorpay_order_id`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify(fallbackPayload)
      });
      if (res.ok) return { saved: true };
    }
    throw new Error((errBody && errBody.message) || `Pending order save failed (${res.status})`);
  }
  return { saved: true };
}

async function getPendingOrderByRazorpayId(razorpayOrderId) {
  if (!razorpayOrderId) return null;
  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) return null;
  try {
    const res = await fetch(
      `${url}/rest/v1/pending_orders?razorpay_order_id=eq.${encodeURIComponent(String(razorpayOrderId).trim())}&select=*&limit=1`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
    if (!res.ok) return null;
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    return null;
  }
}

async function deletePendingOrder(razorpayOrderId) {
  if (!razorpayOrderId) return;
  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) return;
  try {
    await fetch(
      `${url}/rest/v1/pending_orders?razorpay_order_id=eq.${encodeURIComponent(String(razorpayOrderId).trim())}`,
      {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
  } catch {}
}

async function saveOrderIdempotently(orderPayload, razorpayPaymentId) {
  const { url, serviceKey } = getSupabaseServerConfig();
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`
  };

  // Query order_id and razorpay_payment_id (never payment_method, whose parentheses break PostgREST or=())
  const filters = [`order_id.eq.${encodeURIComponent(orderPayload.order_id)}`];
  if (razorpayPaymentId) {
    filters.push(`razorpay_payment_id.eq.${encodeURIComponent(String(razorpayPaymentId).trim())}`);
  }
  const dupFilter = filters.length > 1 ? `or=(${filters.join(",")})` : filters[0];
  let existingRes = await fetch(`${url}/rest/v1/orders?${dupFilter}&select=order_id&limit=1`, {
    method: "GET",
    headers
  });
  if (!existingRes.ok && razorpayPaymentId) {
    existingRes = await fetch(
      `${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderPayload.order_id)}&select=order_id&limit=1`,
      { method: "GET", headers }
    );
  }
  if (existingRes.ok) {
    const existingRows = await existingRes.json().catch(() => []);
    if (Array.isArray(existingRows) && existingRows.length > 0) {
      return { saved: true, deduplicated: true, order_id: existingRows[0].order_id };
    }
  }

  const payloadWithPaymentId = razorpayPaymentId
    ? { ...orderPayload, razorpay_payment_id: razorpayPaymentId }
    : orderPayload;

  let insertRes = await fetch(`${url}/rest/v1/orders`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify(payloadWithPaymentId)
  });

  if (insertRes.status === 409) {
    return { saved: true, deduplicated: true };
  }

  if (!insertRes.ok) {
    const errBody = await insertRes.json().catch(() => null);
    // Fallback if database hasn't added optional razorpay_payment_id or user_id columns yet
    if (errBody && errBody.code === "PGRST204") {
      const stripped = { ...orderPayload };
      if (String(errBody.message || "").includes("user_id")) {
        delete stripped.user_id;
      }
      const nextBody = String(errBody.message || "").includes("razorpay_payment_id") || !razorpayPaymentId
        ? stripped
        : { ...stripped, razorpay_payment_id: razorpayPaymentId };
      insertRes = await fetch(`${url}/rest/v1/orders`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify(nextBody)
      });
      if (!insertRes.ok && insertRes.status !== 409) {
        const { user_id, ...minimalOrder } = orderPayload;
        insertRes = await fetch(`${url}/rest/v1/orders`, {
          method: "POST",
          headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify(minimalOrder)
        });
      }
      if (insertRes.ok || insertRes.status === 409) {
        return { saved: true, deduplicated: insertRes.status === 409 };
      }
    }
    throw new Error((errBody && errBody.message) || `Database save error (${insertRes.status})`);
  }

  return { saved: true, deduplicated: false };
}

function formatInrAmount(value, fallback = "N/A") {
  const num = Number(value);
  return Number.isFinite(num) ? `Rs.${num.toFixed(2)}` : fallback;
}

async function sendServerOrderEmail(order) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const toEmail = (process.env.ORDER_NOTIFICATION_EMAIL || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || "Eyeconic Orders <onboarding@resend.dev>").trim();
  if (!apiKey || !toEmail) {
    return { sent: false, reason: "Email provider not configured" };
  }

  try {
    const rawItems = Array.isArray(order.items) ? order.items : [];
    const itemLines = rawItems.length
      ? rawItems
          .map((it) => {
            const rawLine = it && it.lineTotal !== undefined ? Number(it.lineTotal) : Number(it && it.price) * Number(it && it.qty);
            const priceLabel = Number.isFinite(rawLine) ? `Rs.${rawLine.toFixed(2)}` : "See payment record";
            return `- ${it.qty}x ${it.name} (${priceLabel})`;
          })
          .join("\n")
      : "- Items metadata unavailable (see Razorpay dashboard)";

    const oversellBanner = order.tracking_note && String(order.tracking_note).includes("[OVERSELL REVIEW]")
      ? `\nACTION REQUIRED: ${order.tracking_note}\n`
      : "";

    const discountPct = Number.isFinite(Number(order.discount_percent)) ? Number(order.discount_percent) : 0;
    const totalLabel = formatInrAmount(order.total, "See Razorpay");

    const textBody = [
      `New Verified Eyeconic Order: ${order.order_id}`,
      oversellBanner,
      `Customer: ${order.customer_name}`,
      `Email: ${order.email || "N/A"}`,
      `Phone: ${order.phone || "N/A"}`,
      `Address: ${order.shipping_address || "N/A"}`,
      ``,
      `Items:`,
      itemLines,
      ``,
      `Subtotal: ${formatInrAmount(order.subtotal)}`,
      `Discount: ${discountPct}% (${order.coupon_code || "NONE"}) - ${formatInrAmount(order.discount_amount ?? 0)}`,
      `Total Paid: ${totalLabel}`,
      `Payment: ${order.payment_method}`,
      `Status: ${order.status}`
    ].join("\n");

    const subjectPrefix = oversellBanner ? "[OVERSELL REVIEW] " : "";
    const emailPayload = {
      from: fromEmail,
      to: [toEmail],
      subject: `${subjectPrefix}New Eyeconic Order ${order.order_id} - ${totalLabel}`,
      text: textBody
    };
    if (order.email && String(order.email).includes("@")) {
      emailPayload.reply_to = order.email;
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(emailPayload)
    });
    return { sent: res.ok };
  } catch {
    return { sent: false };
  }
}

function createRazorpayClient(keyId, keySecret) {
  return new Razorpay({
    key_id: String(keyId || "").trim(),
    key_secret: String(keySecret || "").trim()
  });
}

module.exports = {
  isDevMode,
  jsonResponse,
  resolveRequestOrigin,
  verifyRequestOrigin,
  getClientIp,
  checkRateLimit,
  checkRateLimitDistributed,
  safeJsonParse,
  stripControlChars,
  normalizeIndianPhone,
  sanitizeCustomer,
  computeServerOrder,
  generateOrderId,
  getOrderTokenSecret,
  signOrderToken,
  verifyOrderToken,
  getSupabaseServerConfig,
  verifySupabaseUser,
  verifySupabaseAdmin,
  decrementOrderStock,
  flagOrderOversellReview,
  savePendingOrder,
  getPendingOrderByRazorpayId,
  deletePendingOrder,
  saveOrderIdempotently,
  sendServerOrderEmail,
  createRazorpayClient,
  validatePaymentVerification,
  validateWebhookSignature
};
