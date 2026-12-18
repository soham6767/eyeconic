const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = path.resolve(__dirname);
const PUBLIC_DIR = path.resolve(ROOT, "public");
const MAX_POST_BYTES = 16 * 1024;

if (process.env.EYECONIC_DEV === undefined && process.env.NODE_ENV !== "production") {
  process.env.EYECONIC_DEV = "true";
}

// Load optional local .env or .env.local variables for local testing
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

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon"
};

const SECURITY_HEADERS = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net/npm/swiper@11.2.10/swiper-bundle.min.js https://checkout.razorpay.com https://api.razorpay.com https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/swiper@11.2.10/; font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; img-src 'self' data: blob: https://cdn.xpress.site https://*.razorpay.com https://inolzqwmaewoqmocyynt.supabase.co; frame-src https://api.razorpay.com https://checkout.razorpay.com https://challenges.cloudflare.com; connect-src 'self' https://inolzqwmaewoqmocyynt.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self' https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors 'none'"
};

const BLOCKED_STATIC_PATHS = new Set([
  "/server.js",
  "/supabase-schema.sql",
  "/package.json",
  "/package-lock.json",
  "/netlify.toml",
  "/vercel.json",
  "/tailwind.config.js",
  "/tailwind.input.css",
  "/.gitignore",
  "/.env"
]);

function isBlockedStaticPath(urlPath) {
  const lower = urlPath.toLowerCase();
  if (BLOCKED_STATIC_PATHS.has(lower)) return true;
  if (lower.startsWith("/.env") || lower.startsWith("/.git")) return true;
  if (lower.startsWith("/netlify/") || lower.startsWith("/tests/") || lower.startsWith("/scripts/")) return true;
  if (lower.endsWith(".sql")) return true;
  return false;
}

const LOCAL_FUNCTIONS = {
  "/.netlify/functions/public-config": require("./netlify/functions/public-config"),
  "/api/create-order": require("./netlify/functions/razorpay-create-order"),
  "/api/verify-payment": require("./netlify/functions/razorpay-verify-payment"),
  "/.netlify/functions/razorpay-create-order": require("./netlify/functions/razorpay-create-order"),
  "/.netlify/functions/razorpay-verify-payment": require("./netlify/functions/razorpay-verify-payment"),
  "/.netlify/functions/razorpay-webhook": require("./netlify/functions/razorpay-webhook"),
  "/.netlify/functions/track-order": require("./netlify/functions/track-order"),
  "/.netlify/functions/contact-submit": require("./netlify/functions/contact-submit"),
  "/.netlify/functions/ticket-reply": require("./netlify/functions/ticket-reply")
};

function handleNetlifyFunctionLocal(req, res, fnModule) {
  let byteCount = 0;
  const chunks = [];
  let aborted = false;

  req.on("data", (chunk) => {
    if (aborted) return;
    byteCount += chunk.length;
    if (byteCount > MAX_POST_BYTES) {
      aborted = true;
      res.writeHead(413, { "Content-Type": "application/json", ...SECURITY_HEADERS });
      res.end(JSON.stringify({ error: "Request payload too large" }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on("end", async () => {
    if (aborted) return;
    try {
      const rawBody = Buffer.concat(chunks).toString("utf8");
      const result = await fnModule.handler({
        httpMethod: req.method,
        headers: req.headers,
        body: rawBody,
        remoteIp: (req.socket && req.socket.remoteAddress) || "127.0.0.1"
      });
      res.writeHead(result.statusCode || 200, {
        ...SECURITY_HEADERS,
        ...(result.headers || { "Content-Type": "application/json" }),
        "Cache-Control": "no-store"
      });
      res.end(result.body || "");
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json", ...SECURITY_HEADERS });
      res.end(JSON.stringify({ error: "Local function execution error" }));
    }
  });
}

const server = http.createServer((req, res) => {
  const rawUrlPath = (req.url || "/").split("?")[0];
  let urlPath = "/";
  try {
    urlPath = decodeURIComponent(rawUrlPath);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
    res.end("Bad Request");
    return;
  }

  if (LOCAL_FUNCTIONS[urlPath]) {
    handleNetlifyFunctionLocal(req, res, LOCAL_FUNCTIONS[urlPath]);
    return;
  }

  if (isBlockedStaticPath(urlPath)) {
    const notFoundPath = path.join(PUBLIC_DIR, "404.html");
    res.writeHead(404, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS
    });
    fs.createReadStream(notFoundPath).pipe(res);
    return;
  }

  const relativePath = urlPath === "/" ? "index.html" : urlPath.replace(/^[/\\]+/, "");
  const resolvedPath = path.resolve(PUBLIC_DIR, relativePath);
  if (resolvedPath !== PUBLIC_DIR && !resolvedPath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
    res.end("Forbidden");
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(resolvedPath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        ...SECURITY_HEADERS
      });
      fs.createReadStream(resolvedPath).pipe(res);
      return;
    }

    // SPA fallback for client routes
    const indexFile = path.join(PUBLIC_DIR, "index.html");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...SECURITY_HEADERS
    });
    fs.createReadStream(indexFile).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Eyeconic storefront running at http://localhost:${PORT}`);
  });
}

module.exports = { server, isBlockedStaticPath, PUBLIC_DIR };
