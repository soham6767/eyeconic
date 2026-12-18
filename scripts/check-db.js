// Database & Storage verification script using .env Supabase variables
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function loadEnvFiles() {
  [".env", ".env.local"].forEach((envFile) => {
    const fullPath = path.join(ROOT, envFile);
    if (!fs.existsSync(fullPath)) return;
    const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) return;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) {
        process.env[key] = val;
      }
    });
  });
}

async function checkTable(url, key, table, selectCols = "*") {
  const res = await fetch(`${url}/rest/v1/${table}?select=${encodeURIComponent(selectCols)}&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` }
  });
  const body = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body };
}

async function ensureStorageBucket(url, secretKey) {
  const checkRes = await fetch(`${url}/storage/v1/bucket/product-images`, {
    headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}` }
  });
  if (checkRes.ok) {
    return { status: "exists" };
  }
  const createRes = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`
    },
    body: JSON.stringify({
      id: "product-images",
      name: "product-images",
      public: true,
      file_size_limit: 2097152,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp"]
    })
  });
  const payload = await createRes.json().catch(() => ({}));
  return { status: createRes.ok ? "created" : "error", code: createRes.status, payload };
}

async function main() {
  loadEnvFiles();
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const pubKey = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
  const secKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const jwksUrl = (process.env.SUPABASE_JWKS_URL || `${url}/auth/v1/.well-known/jwks.json`).trim();

  if (!url || !pubKey || !secKey) {
    console.error("Missing SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SECRET_KEY in .env");
    process.exit(1);
  }

  console.log("Checking Supabase project:", url);

  const jwksRes = await fetch(jwksUrl);
  const jwksData = await jwksRes.json().catch(() => ({}));
  console.log("JWKS:", jwksRes.ok ? `OK (${(jwksData.keys || []).length} key(s))` : `FAILED (${jwksRes.status})`);

  const ordersCheck = await checkTable(url, secKey, "orders", "order_id,tracking_id");
  const ordersBaseCheck = ordersCheck.ok ? ordersCheck : await checkTable(url, secKey, "orders", "order_id");
  console.log("Table public.orders:", ordersCheck.ok ? "OK (with tracking_id)" : ordersBaseCheck.ok ? "EXISTS (missing tracking_id column — run supabase-schema.sql)" : `MISSING (${ordersCheck.status})`);

  const productsCheck = await checkTable(url, secKey, "products", "slug");
  console.log("Table public.products:", productsCheck.ok ? "OK" : "MISSING (run supabase-schema.sql in Supabase SQL Editor)");

  const ticketsCheck = await checkTable(url, secKey, "support_tickets", "ticket_id");
  console.log("Table public.support_tickets:", ticketsCheck.ok ? "OK" : "MISSING (run supabase-schema.sql in Supabase SQL Editor)");

  const pendingCheck = await checkTable(url, secKey, "pending_orders", "razorpay_order_id");
  console.log("Table public.pending_orders:", pendingCheck.ok ? "OK" : "MISSING (run supabase-schema.sql in Supabase SQL Editor)");

  const rateLimitsCheck = await checkTable(url, secKey, "rate_limits", "key");
  console.log("Table public.rate_limits:", rateLimitsCheck.ok ? "OK" : "MISSING (run supabase-schema.sql in Supabase SQL Editor)");

  const bucketRes = await ensureStorageBucket(url, secKey);
  console.log("Bucket product-images:", bucketRes.status);

  if (!productsCheck.ok || !ticketsCheck.ok || !ordersCheck.ok || !pendingCheck.ok || !rateLimitsCheck.ok) {
    console.log("\nNext step: Run supabase-schema.sql in Supabase Dashboard -> SQL Editor, then run `npm run seed:products`.");
    process.exitCode = 2;
  } else {
    console.log("\nAll Supabase tables and storage bucket are ready!");
  }
}

main().catch((err) => {
  console.error("DB check error:", err);
  process.exit(1);
});
