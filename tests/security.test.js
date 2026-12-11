const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const security = require("../netlify/functions/_security");
const createOrderFn = require("../netlify/functions/razorpay-create-order");
const verifyPaymentFn = require("../netlify/functions/razorpay-verify-payment");
const webhookFn = require("../netlify/functions/razorpay-webhook");
const trackOrderFn = require("../netlify/functions/track-order");
const contactFn = require("../netlify/functions/contact-submit");
const { server } = require("../server");

const TRUSTED_ORIGIN = "https://eyeconicc.netlify.app";
const TEST_SECRET = "test_secret_key_for_unit_tests_only";
const TEST_KEY_ID = "rzp_test_UNITTEST0001";

function httpGet(port, reqPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: "127.0.0.1", port, path: reqPath, method: "GET" },
      (res) => {
        let body = "";
        res.on("data", (c) => {
          body += c;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, headers: res.headers, body });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

test("Price manipulation, curated 10% bundle savings, and coupon tiers are enforced server-side", () => {
  // Single necklace = 199 (no discount even if EYE15 sent)
  const below = security.computeServerOrder([{ slug: "star-promise-necklace", qty: 1 }], "EYE15");
  assert.equal(below.error, undefined);
  assert.equal(below.pricing.subtotal, 199);
  assert.equal(below.pricing.discountPercent, 0);
  assert.equal(below.pricing.finalTotal, 199);
  assert.equal(below.pricing.amountPaise, 19900);
  assert.equal(below.pricing.couponCode, null);

  // Curated 3-piece bundle ("Everyday Minimal": 199 + 99 + 89 = 387) gets 10% OFF -> 348.30
  const bundle = security.computeServerOrder(
    [
      { slug: "star-promise-necklace", qty: 1 },
      { slug: "red-stone-promise-ring", qty: 1 },
      { slug: "lily-charm-bracelet", qty: 1 }
    ],
    ""
  );
  assert.equal(bundle.pricing.subtotal, 387);
  assert.equal(bundle.pricing.discountPercent, 10);
  assert.equal(bundle.pricing.couponCode, "BUNDLE10");
  assert.equal(bundle.pricing.finalTotal, 348.3);

  // Unknown coupon ignored; > 499 gets 10% OFF
  const tier10 = security.computeServerOrder([{ slug: "star-promise-necklace", qty: 3 }], "FREE99");
  assert.equal(tier10.pricing.subtotal, 597);
  assert.equal(tier10.pricing.discountPercent, 10);
  assert.equal(tier10.pricing.finalTotal, 537.3);
  assert.equal(tier10.pricing.couponCode, "EYE10");

  // > 799 gets 15% OFF automatically
  const tier15 = security.computeServerOrder([{ slug: "star-promise-necklace", qty: 5 }], "");
  assert.equal(tier15.pricing.subtotal, 995);
  assert.equal(tier15.pricing.discountPercent, 15);
  assert.equal(tier15.pricing.finalTotal, 845.75);
  assert.equal(tier15.pricing.couponCode, "EYE15");
});

test("Negative, decimal, zero, unknown, over-limit quantities & bad Indian PIN codes are rejected", () => {
  assert.ok(security.computeServerOrder([], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: -2 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: 0 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: 1.5 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: 999 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "nonexistent-slug", qty: 1 }], "").error);

  assert.ok(
    security.sanitizeCustomer({
      name: "Test User",
      email: "test@example.com",
      phone: "+91 9876543210",
      street: "221B Baker Street",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "000000"
    }).error
  );
  const okCust = security.sanitizeCustomer({
    name: "Test User",
    email: "test@example.com",
    phone: "+91 9876543210",
    street: "221B Baker Street",
    city: "Mumbai",
    state: "Maharashtra",
    pincode: "400001"
  });
  assert.equal(okCust.error, undefined);
  assert.equal(okCust.customer.phone, "9876543210");
  assert.equal(okCust.customer.address, "221B Baker Street, Mumbai, Maharashtra - 400001");
});

test("Prototype pollution keys are stripped and oversized payloads rejected", () => {
  const parsed = security.safeJsonParse('{"__proto__":{"isAdmin":true},"customer":{"name":"Asha"}}');
  assert.equal(({}).isAdmin, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, "__proto__"), false);

  const huge = JSON.stringify({ pad: "x".repeat(20 * 1024) });
  assert.throws(() => security.safeJsonParse(huge), (err) => err.statusCode === 413);
});

test("CSPRNG order ID generator uses strong unpredictable hex", () => {
  const ids = new Set();
  for (let i = 0; i < 50; i++) {
    const id = security.generateOrderId();
    assert.match(id, /^EYE-[A-F0-9]{10}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 50);
});

test("Production Origin check rejects missing origin, localhost, and evil origins", async () => {
  const prevDev = process.env.EYECONIC_DEV;
  process.env.EYECONIC_DEV = "false";

  try {
    const missingOrigin = await createOrderFn.handler({
      httpMethod: "POST",
      headers: {},
      body: "{}"
    });
    assert.equal(missingOrigin.statusCode, 403);

    const localInProd = await createOrderFn.handler({
      httpMethod: "POST",
      headers: { origin: "http://localhost:3000" },
      body: "{}"
    });
    assert.equal(localInProd.statusCode, 403);

    const evilRes = await createOrderFn.handler({
      httpMethod: "POST",
      headers: { origin: "https://evil-attacker.example" },
      body: "{}"
    });
    assert.equal(evilRes.statusCode, 403);
    assert.equal(evilRes.headers["Access-Control-Allow-Origin"], undefined);

    const preflight = await createOrderFn.handler({
      httpMethod: "OPTIONS",
      headers: { origin: TRUSTED_ORIGIN },
      body: ""
    });
    assert.equal(preflight.statusCode, 204);
    assert.equal(preflight.headers["Access-Control-Allow-Origin"], TRUSTED_ORIGIN);
  } finally {
    process.env.EYECONIC_DEV = prevDev;
  }
});

test("create-order enforces server pricing and returns derived orderToken", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevFetch = global.fetch;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;

  let razorpayRequestBody = null;
  global.fetch = async (url, opts) => {
    assert.equal(url, "https://api.razorpay.com/v1/orders");
    razorpayRequestBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: "order_TEST1234567890",
        amount: razorpayRequestBody.amount,
        currency: "INR"
      })
    };
  };

  try {
    const res = await createOrderFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.1" },
      body: JSON.stringify({
        amountInINR: 1,
        couponCode: "FREE99",
        items: [{ slug: "star-promise-necklace", qty: 1 }],
        customer: {
          name: "Test Buyer",
          email: "buyer@example.com",
          phone: "9876543210",
          street: "221B Baker Street",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400001"
        }
      })
    });

    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.equal(razorpayRequestBody.amount, 19900);
    assert.equal(razorpayRequestBody.payment_capture, 1);
    assert.equal(data.amount, 19900);
    assert.ok(data.orderToken);
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
  }
});

test("verify-payment requires captured status (auto-captures authorized), requires DB key (503), and persists atomically", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = global.fetch;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;

  // Missing SUPABASE_SERVICE_ROLE_KEY must return 503 instead of unsafe anon fallback
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  const noDbRes = await verifyPaymentFn.handler({
    httpMethod: "POST",
    headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.9" },
    body: "{}"
  });
  assert.equal(noDbRes.statusCode, 503);

  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";
  const tokenSecret = security.getOrderTokenSecret(TEST_SECRET);
  const orderId = security.generateOrderId();
  const rzpOrderId = "order_ABC123456789";
  const rzpPaymentId = "pay_XYZ987654321";
  const orderToken = security.signOrderToken(
    {
      orderId,
      razorpayOrderId: rzpOrderId,
      amountPaise: 19900,
      currency: "INR",
      customer: {
        name: "Test Buyer",
        email: "buyer@example.com",
        phone: "9876543210",
        address: "221B Baker Street, Mumbai, Maharashtra - 400001"
      },
      items: [{ slug: "star-promise-necklace", name: "Star promise necklace", price: 199, qty: 1, lineTotal: 199 }],
      pricing: { subtotal: 199, discountPercent: 0, discountAmount: 0, finalTotal: 199, amountPaise: 19900, couponCode: null }
    },
    tokenSecret
  );

  const validSig = crypto
    .createHmac("sha256", TEST_SECRET)
    .update(`${rzpOrderId}|${rzpPaymentId}`)
    .digest("hex");

  // Authorized payment that fails to capture must be rejected (400)
  global.fetch = async (url) => {
    if (url.endsWith(`/payments/${rzpPaymentId}`)) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: rzpPaymentId, order_id: rzpOrderId, amount: 19900, currency: "INR", status: "authorized" })
      };
    }
    return { ok: false, status: 400, json: async () => ({ status: "failed" }) };
  };
  const failedCapture = await verifyPaymentFn.handler({
    httpMethod: "POST",
    headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.3" },
    body: JSON.stringify({
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: validSig,
      orderToken
    })
  });
  assert.equal(failedCapture.statusCode, 400);

  // Captured payment saves with razorpay_payment_id and returns verified: true
  let supaInsertedPayload = null;
  global.fetch = async (url, opts) => {
    if (url.startsWith("https://api.razorpay.com/v1/payments/")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: rzpPaymentId, order_id: rzpOrderId, amount: 19900, currency: "INR", status: "captured" })
      };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "GET") {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "POST") {
      supaInsertedPayload = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  try {
    const okRes = await verifyPaymentFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.3" },
      body: JSON.stringify({
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: rzpPaymentId,
        razorpay_signature: validSig,
        orderToken
      })
    });
    assert.equal(okRes.statusCode, 200);
    const okData = JSON.parse(okRes.body);
    assert.equal(okData.verified, true);
    assert.equal(okData.orderSavedInDb, true);
    assert.equal(supaInsertedPayload.razorpay_payment_id, rzpPaymentId);
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
  }
});

test("Razorpay webhook verifies X-Razorpay-Signature HMAC and saves captured payment idempotently", async () => {
  const prevWh = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevSupa = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = global.fetch;

  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_12345";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";

  const webhookPayload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_WH123456789",
          order_id: "order_WH123456789",
          amount: 19900,
          currency: "INR",
          status: "captured",
          email: "buyer@example.com",
          contact: "9876543210",
          notes: {
            eyeconic_order_id: "EYE-ABCDEF1234",
            customer_name: "Webhook Buyer",
            customer_email: "buyer@example.com",
            customer_phone: "9876543210",
            shipping_address: "221B Baker St, Mumbai, MH - 400001",
            subtotal: "199",
            discount_percent: "0"
          }
        }
      }
    }
  });
  const sig = crypto.createHmac("sha256", "whsec_test_12345").update(webhookPayload).digest("hex");

  const badRes = await webhookFn.handler({
    httpMethod: "POST",
    headers: { "x-razorpay-signature": "0".repeat(64) },
    body: webhookPayload
  });
  assert.equal(badRes.statusCode, 401);

  let savedRow = null;
  global.fetch = async (url, opts) => {
    if (opts.method === "GET") return { ok: true, status: 200, json: async () => [] };
    if (opts.method === "POST") {
      savedRow = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    throw new Error("Unexpected URL " + url);
  };

  try {
    const okRes = await webhookFn.handler({
      httpMethod: "POST",
      headers: { "x-razorpay-signature": sig },
      body: webhookPayload
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(savedRow.order_id, "EYE-ABCDEF1234");
    assert.equal(savedRow.razorpay_payment_id, "pay_WH123456789");
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_WEBHOOK_SECRET = prevWh;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupa;
  }
});

test("track-order and contact-submit proxies enforce validation and hide private emails from client bundle", async () => {
  const prevFetch = global.fetch;
  let calledRpc = null;
  global.fetch = async (url, opts) => {
    calledRpc = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      json: async () => [{ order_id: "EYE-1234567890", status: "Shipped via India Post", total: 199 }]
    };
  };

  try {
    const res = await trackOrderFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.5" },
      body: JSON.stringify({ orderId: "EYE-1234567890", contact: "+91 9876543210", mode: "phone" })
    });
    assert.equal(res.statusCode, 200);
    assert.equal(calledRpc.p_contact, "9876543210");

    const contactBad = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.6" },
      body: JSON.stringify({ name: "A", email: "bad", message: "hi" })
    });
    assert.equal(contactBad.statusCode, 400);

    const appJsContent = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
    assert.equal(appJsContent.includes("formsubmit.co"), false);
    assert.equal(appJsContent.includes("sohamchandanshive9@gmail.com"), false);
  } finally {
    global.fetch = prevFetch;
  }
});

test("Local server serves only public/ with compiled Tailwind, strict CSP, and blocks sensitive paths", async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    const blockedPaths = [
      "/.env",
      "/.env.local",
      "/server.js",
      "/supabase-schema.sql",
      "/package.json",
      "/netlify.toml",
      "/vercel.json",
      "/.gitignore",
      "/netlify/functions/_security.js",
      "/tests/security.test.js"
    ];

    for (const p of blockedPaths) {
      const res = await httpGet(port, p);
      assert.equal(res.status, 404, `Expected 404 for ${p}, got ${res.status}`);
      assert.equal(res.body.includes("RAZORPAY_KEY_SECRET"), false);
    }

    const home = await httpGet(port, "/");
    assert.equal(home.status, 200);
    assert.equal(home.headers["x-frame-options"], "DENY");
    assert.equal(home.headers["x-content-type-options"], "nosniff");
    const csp = home.headers["content-security-policy"];
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.equal(csp.includes("cdn.tailwindcss.com"), false);
    assert.equal(csp.includes("formsubmit.co"), false);
    const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src"));
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false);

    const css = await httpGet(port, "/tailwind.css");
    assert.equal(css.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
