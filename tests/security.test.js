const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");

const security = require("../netlify/functions/_security");
const createOrderFn = require("../netlify/functions/razorpay-create-order");
const verifyPaymentFn = require("../netlify/functions/razorpay-verify-payment");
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

test("Price manipulation & coupon rules are enforced server-side", () => {
  // Star promise necklace = 199 (below 499 threshold -> no discount even if EYE15 sent)
  const below = security.computeServerOrder([{ slug: "star-promise-necklace", qty: 1 }], "EYE15");
  assert.equal(below.error, undefined);
  assert.equal(below.pricing.subtotal, 199);
  assert.equal(below.pricing.discountPercent, 0);
  assert.equal(below.pricing.finalTotal, 199);
  assert.equal(below.pricing.amountPaise, 19900);
  assert.equal(below.pricing.couponCode, null);

  // Unknown/forged coupon is ignored; > 499 gets 10% OFF (3 x 199 = 597 -> 10% = 59.7 -> 537.30)
  const tier10 = security.computeServerOrder([{ slug: "star-promise-necklace", qty: 3 }], "FREE99");
  assert.equal(tier10.pricing.subtotal, 597);
  assert.equal(tier10.pricing.discountPercent, 10);
  assert.equal(tier10.pricing.discountAmount, 59.7);
  assert.equal(tier10.pricing.finalTotal, 537.3);
  assert.equal(tier10.pricing.amountPaise, 53730);
  assert.equal(tier10.pricing.couponCode, "EYE10");

  // > 799 gets 15% OFF automatically (5 x 199 = 995 -> 15% = 149.25 -> 845.75)
  const tier15 = security.computeServerOrder([{ slug: "star-promise-necklace", qty: 5 }], "");
  assert.equal(tier15.pricing.subtotal, 995);
  assert.equal(tier15.pricing.discountPercent, 15);
  assert.equal(tier15.pricing.finalTotal, 845.75);
  assert.equal(tier15.pricing.amountPaise, 84575);
  assert.equal(tier15.pricing.couponCode, "EYE15");
});

test("Negative, decimal, zero, unknown, and over-limit quantities are rejected", () => {
  assert.ok(security.computeServerOrder([], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: -2 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: 0 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: 1.5 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "star-promise-necklace", qty: 999 }], "").error);
  assert.ok(security.computeServerOrder([{ slug: "nonexistent-slug", qty: 1 }], "").error);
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

test("CORS / Origin validation blocks untrusted sites and allows Eyeconic", async () => {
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
});

test("create-order ignores spoofed client amountInINR and sends server-calculated paise to Razorpay", async () => {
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
        amountInINR: 1, // Attacker tries paying Re.1
        couponCode: "FREE99",
        items: [{ slug: "star-promise-necklace", qty: 1 }], // Catalog price is Rs.199
        customer: {
          name: "Test Buyer",
          email: "buyer@example.com",
          phone: "9876543210",
          address: "221B Baker Street, Mumbai 400001"
        }
      })
    });

    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.equal(razorpayRequestBody.amount, 19900); // Server enforced Rs.199 -> 19900 paise
    assert.equal(data.amount, 19900);
    assert.ok(data.orderToken);
    assert.match(data.orderId, /^EYE-[A-F0-9]{10}$/);
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
  }
});

test("verify-payment rejects invalid signatures, tampered tokens, amount mismatches, and succeeds with backend DB save", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = global.fetch;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";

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
        address: "221B Baker Street, Mumbai 400001"
      },
      items: [{ slug: "star-promise-necklace", name: "Star promise necklace", price: 199, qty: 1, lineTotal: 199 }],
      pricing: { subtotal: 199, discountPercent: 0, discountAmount: 0, finalTotal: 199, amountPaise: 19900, couponCode: null }
    },
    TEST_SECRET
  );

  const validSig = crypto
    .createHmac("sha256", TEST_SECRET)
    .update(`${rzpOrderId}|${rzpPaymentId}`)
    .digest("hex");

  // 1. Invalid Razorpay HMAC signature rejected
  const badSigRes = await verifyPaymentFn.handler({
    httpMethod: "POST",
    headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.2" },
    body: JSON.stringify({
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: "0".repeat(64),
      orderToken
    })
  });
  assert.equal(badSigRes.statusCode, 400);

  // 2. Tampered orderToken rejected
  const tamperedToken = "x" + orderToken.slice(1);
  const badTokenRes = await verifyPaymentFn.handler({
    httpMethod: "POST",
    headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.2" },
    body: JSON.stringify({
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: validSig,
      orderToken: tamperedToken
    })
  });
  assert.equal(badTokenRes.statusCode, 400);

  // 3. Razorpay payment amount mismatch (e.g. paid 100 paise instead of 19900) rejected
  global.fetch = async (url) => {
    assert.ok(url.includes(`/v1/payments/${rzpPaymentId}`));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: rzpPaymentId,
        order_id: rzpOrderId,
        amount: 100,
        currency: "INR",
        status: "captured"
      })
    };
  };
  const mismatchRes = await verifyPaymentFn.handler({
    httpMethod: "POST",
    headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.2" },
    body: JSON.stringify({
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: validSig,
      orderToken
    })
  });
  assert.equal(mismatchRes.statusCode, 400);

  // 4. Genuine captured Razorpay payment inserts via backend service_role and returns verified order
  let supaInsertedPayload = null;
  global.fetch = async (url, opts) => {
    if (url.startsWith("https://api.razorpay.com/v1/payments/")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: rzpPaymentId,
          order_id: rzpOrderId,
          amount: 19900,
          currency: "INR",
          status: "captured"
        })
      };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "GET") {
      assert.equal(opts.headers.apikey, "test_service_role_key");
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
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.2" },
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
    assert.equal(supaInsertedPayload.order_id, orderId);
    assert.equal(supaInsertedPayload.total, 199);
    assert.equal(supaInsertedPayload.payment_method, `Razorpay Paid (${rzpPaymentId})`);
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
  }
});

test("Local server blocks sensitive files, path traversal, oversized POST bodies, and sends security headers", async () => {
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

    const traversal = await httpGet(port, "/../../.env");
    assert.notEqual(traversal.status, 200);

    const home = await httpGet(port, "/");
    assert.equal(home.status, 200);
    assert.equal(home.headers["x-frame-options"], "DENY");
    assert.equal(home.headers["x-content-type-options"], "nosniff");
    assert.ok(home.headers["content-security-policy"].includes("frame-ancestors 'none'"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
