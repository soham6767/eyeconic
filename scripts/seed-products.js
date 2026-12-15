// One-time idempotent migration script: seeds Eyeconic catalog from scripts/seed-catalog.json into Supabase public.products
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";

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

async function seedProducts() {
  loadEnvFiles();
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!serviceKey) {
    console.error("Error: SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is required in environment or .env/.env.local to seed public.products.");
    process.exit(1);
  }

  const catalogPath = path.join(__dirname, "seed-catalog.json");
  const rows = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  if (!Array.isArray(rows) || rows.length === 0) {
    console.error("Error: scripts/seed-catalog.json is empty.");
    process.exit(1);
  }

  const batchSize = 25;
  let totalSeeded = 0;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const res = await fetch(`${supabaseUrl}/rest/v1/products?on_conflict=slug`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "resolution=merge-duplicates,return=representation"
      },
      body: JSON.stringify(batch)
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`Failed seeding batch ${i / batchSize + 1} (${res.status}):`, errText);
      process.exit(1);
    }

    const inserted = await res.json().catch(() => []);
    totalSeeded += Array.isArray(inserted) ? inserted.length : batch.length;
    console.log(`Seeded batch ${Math.floor(i / batchSize) + 1}: ${batch.length} products`);
  }

  console.log(`Done! Upserted ${totalSeeded} products into ${supabaseUrl}/rest/v1/products.`);
}

seedProducts().catch((err) => {
  console.error("Unexpected seed error:", err);
  process.exit(1);
});
