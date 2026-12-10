const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

// Load optional local .env or .env.local variables for local Razorpay testing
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

const LOCAL_FUNCTIONS = {
  "/.netlify/functions/razorpay-create-order": require("./netlify/functions/razorpay-create-order"),
  "/.netlify/functions/razorpay-verify-payment": require("./netlify/functions/razorpay-verify-payment")
};

function handleNetlifyFunctionLocal(req, res, fnModule) {
  let rawBody = "";
  req.on("data", (chunk) => {
    rawBody += chunk;
  });
  req.on("end", async () => {
    try {
      const result = await fnModule.handler({
        httpMethod: req.method,
        headers: req.headers,
        body: rawBody
      });
      res.writeHead(result.statusCode || 200, {
        ...(result.headers || { "Content-Type": "application/json" }),
        "Cache-Control": "no-store"
      });
      res.end(result.body || "");
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message || "Local function execution error" }));
    }
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  if (LOCAL_FUNCTIONS[urlPath]) {
    handleNetlifyFunctionLocal(req, res, LOCAL_FUNCTIONS[urlPath]);
    return;
  }

  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT, safePath === "/" ? "index.html" : safePath);

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate"
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // SPA fallback for client routes (/products, /products/:slug, /cart, /admin, /privacy-policy, etc.)
    const indexFile = path.join(ROOT, "index.html");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate"
    });
    fs.createReadStream(indexFile).pipe(res);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Eyeconic storefront running at http://localhost:${PORT}`);
});
