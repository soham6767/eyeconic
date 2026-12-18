const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const fs = require("node:fs");
const path = require("path");

const security = require("../netlify/functions/_security");
const createOrderFn = require("../netlify/functions/razorpay-create-order");
const verifyPaymentFn = require("../netlify/functions/razorpay-verify-payment");
const webhookFn = require("../netlify/functions/razorpay-webhook");
const trackOrderFn = require("../netlify/functions/track-order");
const contactFn = require("../netlify/functions/contact-submit");
const ticketReplyFn = require("../netlify/functions/ticket-reply");
const publicConfigFn = require("../netlify/functions/public-config");
const { server } = require("../server");

const TRUSTED_ORIGIN = "https://eyeconicc.netlify.app";
const TEST_SECRET = "test_secret_key_for_unit_tests_only";
const TEST_KEY_ID = "rzp_test_UNITTEST0001";

const MOCK_LIVE_PRODUCTS = [
  { slug: "star-promise-necklace", name: "Star promise necklace", price: 199, stock: 23, is_active: true },
  { slug: "red-stone-promise-ring", name: "Red stone promise ring", price: 99, stock: 4, is_active: true },
  { slug: "lily-charm-bracelet", name: "Lily charm bracelet", price: 89, stock: 18, is_active: true },
  { slug: "sold-out-ring", name: "Sold out ring", price: 149, stock: 0, is_active: true }
];

function mockProductsFetchResponse(url) {
  const parsed = new URL(url);
  const inRaw = parsed.searchParams.get("slug") || "";
  const matchedSlugs = inRaw.replace(/^in\.\(/, "").replace(/\)$/, "").split(",").map((s) => s.replace(/"/g, "").trim());
  const rows = MOCK_LIVE_PRODUCTS.filter((p) => matchedSlugs.includes(p.slug) && p.is_active);
  return { ok: true, status: 200, json: async () => rows };
}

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

test("Price manipulation, curated 10% bundle savings, and coupon tiers are enforced server-side from live Supabase products", async () => {
  const prevFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("/rest/v1/products")) {
      return mockProductsFetchResponse(url);
    }
    throw new Error("Unexpected fetch: " + url);
  };

  try {
    // Single necklace = 199 (no discount even if EYE15 sent)
    const below = await security.computeServerOrder([{ slug: "star-promise-necklace", qty: 1 }], "EYE15");
    assert.equal(below.error, undefined);
    assert.equal(below.pricing.subtotal, 199);
    assert.equal(below.pricing.discountPercent, 0);
    assert.equal(below.pricing.finalTotal, 199);
    assert.equal(below.pricing.amountPaise, 19900);
    assert.equal(below.pricing.couponCode, null);

    // Curated 3-piece bundle ("Everyday Minimal": 199 + 99 + 89 = 387) gets 10% OFF -> 348.30
    const bundle = await security.computeServerOrder(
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
    const tier10 = await security.computeServerOrder([{ slug: "star-promise-necklace", qty: 3 }], "FREE99");
    assert.equal(tier10.pricing.subtotal, 597);
    assert.equal(tier10.pricing.discountPercent, 10);
    assert.equal(tier10.pricing.finalTotal, 537.3);
    assert.equal(tier10.pricing.couponCode, "EYE10");

    // > 799 gets 15% OFF automatically
    const tier15 = await security.computeServerOrder([{ slug: "star-promise-necklace", qty: 5 }], "");
    assert.equal(tier15.pricing.subtotal, 995);
    assert.equal(tier15.pricing.discountPercent, 15);
    assert.equal(tier15.pricing.finalTotal, 845.75);
    assert.equal(tier15.pricing.couponCode, "EYE15");
  } finally {
    global.fetch = prevFetch;
  }
});

test("Negative, decimal, zero, out-of-stock, unknown, over-limit quantities & bad Indian PIN codes are rejected", async () => {
  const prevFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("/rest/v1/products")) {
      return mockProductsFetchResponse(url);
    }
    throw new Error("Unexpected fetch: " + url);
  };

  try {
    assert.ok((await security.computeServerOrder([], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "star-promise-necklace", qty: -2 }], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "star-promise-necklace", qty: 0 }], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "star-promise-necklace", qty: 1.5 }], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "star-promise-necklace", qty: 999 }], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "sold-out-ring", qty: 1 }], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "nonexistent-slug", qty: 1 }], "")).error);
    assert.ok((await security.computeServerOrder([{ slug: "bad,slug(1)", qty: 1 }], "")).error);
  } finally {
    global.fetch = prevFetch;
  }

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
    assert.ok(preflight.headers["Access-Control-Allow-Headers"].includes("Authorization"));
  } finally {
    process.env.EYECONIC_DEV = prevDev;
  }
});

test("create-order requires customer auth, enforces live server pricing, stores pending_orders, and binds userId", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevSupa = process.env.SUPABASE_SECRET_KEY;
  const prevFetch = global.fetch;
  const prevCreateRzpClient = security.createRazorpayClient;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";

  let razorpayRequestBody = null;
  let pendingOrderBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/rest/v1/rpc/check_rate_limit")) {
      return { ok: true, status: 200, json: async () => true };
    }
    if (String(url).includes("/auth/v1/user")) {
      const auth = (opts.headers && opts.headers.Authorization) || "";
      if (auth === "Bearer valid-customer-jwt") {
        return { ok: true, status: 200, json: async () => ({ id: "cust-uuid-1", email: "buyer@example.com", app_metadata: {} }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: "Invalid token" }) };
    }
    if (String(url).includes("/rest/v1/products")) {
      return mockProductsFetchResponse(url);
    }
    if (String(url).includes("/rest/v1/pending_orders") && opts.method === "POST") {
      pendingOrderBody = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };
  security.createRazorpayClient = () => ({
    orders: {
      create: async (payload) => {
        razorpayRequestBody = payload;
        return {
          id: "order_TEST1234567890",
          amount: payload.amount,
          currency: "INR"
        };
      }
    }
  });

  try {
    const validPayload = JSON.stringify({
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
    });

    const unauthRes = await createOrderFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.1" },
      body: validPayload
    });
    assert.equal(unauthRes.statusCode, 401);
    assert.equal(JSON.parse(unauthRes.body).error, "Please sign in to place an order.");

    const res = await createOrderFn.handler({
      httpMethod: "POST",
      headers: {
        origin: TRUSTED_ORIGIN,
        authorization: "Bearer valid-customer-jwt",
        "x-nf-client-connection-ip": "10.0.0.1"
      },
      body: validPayload
    });

    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.equal(razorpayRequestBody.amount, 19900);
    assert.equal(razorpayRequestBody.payment_capture, 1);
    assert.ok(pendingOrderBody);
    assert.equal(pendingOrderBody.user_id, "cust-uuid-1");
    assert.equal(pendingOrderBody.razorpay_order_id, "order_TEST1234567890");
    assert.equal(pendingOrderBody.items.length, 1);
    assert.equal(pendingOrderBody.items[0].slug, "star-promise-necklace");
    assert.equal(pendingOrderBody.shipping_address, "221B Baker Street, Mumbai, Maharashtra - 400001");
    assert.equal(data.order_id, "order_TEST1234567890");
    assert.equal(data.razorpayOrderId, "order_TEST1234567890");
    assert.equal(data.amount, 19900);
    assert.ok(data.orderToken);
    const decodedToken = security.verifyOrderToken(data.orderToken, security.getOrderTokenSecret(TEST_SECRET));
    assert.equal(decodedToken.valid, true);
    assert.equal(decodedToken.data.userId, "cust-uuid-1");

    security.createRazorpayClient = () => ({
      orders: {
        create: async () => {
          const err = new Error("Authentication failed");
          err.statusCode = 401;
          err.error = { description: "Authentication failed" };
          throw err;
        }
      }
    });
    const authFailRes = await createOrderFn.handler({
      httpMethod: "POST",
      headers: {
        origin: TRUSTED_ORIGIN,
        authorization: "Bearer valid-customer-jwt",
        "x-nf-client-connection-ip": "10.0.0.1"
      },
      body: JSON.stringify({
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
    assert.equal(authFailRes.statusCode, 401);
    assert.equal(JSON.parse(authFailRes.body).error, "Razorpay authentication failed. Verify API credentials.");
  } finally {
    security.createRazorpayClient = prevCreateRzpClient;
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
    process.env.SUPABASE_SECRET_KEY = prevSupa;
  }
});

test("verify-payment requires captured status, persists atomically, and decrements product stock once", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevSupaSecretKey = process.env.SUPABASE_SECRET_KEY;
  const prevFetch = global.fetch;
  const prevCreateRzpClient = security.createRazorpayClient;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;

  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  process.env.SUPABASE_SECRET_KEY = "";
  const noDbRes = await verifyPaymentFn.handler({
    httpMethod: "POST",
    headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.9" },
    body: "{}"
  });
  assert.equal(noDbRes.statusCode, 503);

  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";
  const tokenSecret = security.getOrderTokenSecret(TEST_SECRET);
  const orderId = security.generateOrderId();
  const rzpOrderId = "order_ABC123456789";
  const rzpPaymentId = "pay_XYZ987654321";
  const orderToken = security.signOrderToken(
    {
      orderId,
      razorpayOrderId: rzpOrderId,
      userId: "cust-uuid-1",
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

  global.fetch = async (url) => {
    if (String(url).includes("/rest/v1/rpc/check_rate_limit")) {
      return { ok: true, status: 200, json: async () => true };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };
  security.createRazorpayClient = () => ({
    payments: {
      fetch: async () => ({
        id: rzpPaymentId,
        order_id: rzpOrderId,
        amount: 19900,
        currency: "INR",
        status: "authorized"
      }),
      capture: async () => {
        throw new Error("Capture failed");
      }
    }
  });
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

  let supaInsertedPayload = null;
  const stockRpcCalls = [];
  security.createRazorpayClient = () => ({
    payments: {
      fetch: async () => ({
        id: rzpPaymentId,
        order_id: rzpOrderId,
        amount: 19900,
        currency: "INR",
        status: "captured"
      }),
      capture: async () => ({ status: "captured" })
    }
  });
  global.fetch = async (url, opts) => {
    if (String(url).includes("/rest/v1/rpc/check_rate_limit")) {
      return { ok: true, status: 200, json: async () => true };
    }
    if (String(url).includes("/rest/v1/pending_orders") && opts.method === "GET") {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (String(url).includes("/rest/v1/pending_orders") && opts.method === "DELETE") {
      return { ok: true, status: 204, json: async () => null };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "GET") {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "POST") {
      supaInsertedPayload = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (url.includes("/rest/v1/rpc/decrement_product_stock")) {
      stockRpcCalls.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => ({ ok: true, slug: "star-promise-necklace", previous_stock: 23, new_stock: 22, oversold: false }) };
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
    assert.equal(supaInsertedPayload.user_id, "cust-uuid-1");
    assert.deepEqual(stockRpcCalls, [{ p_slug: "star-promise-necklace", p_qty: 1 }]);
  } finally {
    security.createRazorpayClient = prevCreateRzpClient;
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
    process.env.SUPABASE_SECRET_KEY = prevSupaSecretKey;
  }
});

test("Razorpay webhook verifies X-Razorpay-Signature HMAC, saves idempotently, and decrements stock once", async () => {
  const prevWh = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevSupa = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevSupaSecret = process.env.SUPABASE_SECRET_KEY;
  const prevFetch = global.fetch;

  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_12345";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";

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
            discount_percent: "0",
            items_compact: "star-promise-necklace:1"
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
  const stockCalls = [];
  global.fetch = async (url, opts) => {
    if (url.includes("/rest/v1/pending_orders") && opts.method === "GET") return { ok: true, status: 200, json: async () => [] };
    if (url.includes("/rest/v1/pending_orders") && opts.method === "DELETE") return { ok: true, status: 204, json: async () => null };
    if (url.includes("/rest/v1/orders") && opts.method === "GET") return { ok: true, status: 200, json: async () => [] };
    if (url.includes("/rest/v1/orders") && opts.method === "POST") {
      savedRow = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (url.includes("/rest/v1/rpc/decrement_product_stock")) {
      stockCalls.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => ({ ok: true, slug: "star-promise-necklace", previous_stock: 23, new_stock: 22, oversold: false }) };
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
    assert.deepEqual(stockCalls, [{ p_slug: "star-promise-necklace", p_qty: 1 }]);
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_WEBHOOK_SECRET = prevWh;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupa;
    process.env.SUPABASE_SECRET_KEY = prevSupaSecret;
  }
});

test("track-order, contact-submit, and admin ticket-reply enforce validation, DB persistence, and admin JWT auth", async () => {
  const prevSupa = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevSupaSecret = process.env.SUPABASE_SECRET_KEY;
  const prevResend = process.env.RESEND_API_KEY;
  const prevFetch = global.fetch;

  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";
  process.env.RESEND_API_KEY = "re_test_key";

  let calledRpc = null;
  let savedTicketRow = null;
  let patchedTicket = null;
  let sentCustomerEmail = null;

  global.fetch = async (url, opts) => {
    if (url.includes("/rest/v1/rpc/check_rate_limit")) {
      return { ok: true, status: 200, json: async () => true };
    }
    if (url.includes("/rest/v1/rpc/track_eyeconic_order")) {
      calledRpc = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => [{ order_id: "EYE-1234567890", status: "Shipped via India Post", tracking_id: "EK123456789IN", total: 199 }]
      };
    }
    if (url.includes("/rest/v1/support_tickets") && opts.method === "POST") {
      savedTicketRow = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (url.includes("/auth/v1/user")) {
      const auth = (opts.headers && opts.headers.Authorization) || "";
      if (auth === "Bearer non-admin-jwt") {
        return { ok: true, status: 200, json: async () => ({ id: "u1", email: "user@example.com", app_metadata: {} }) };
      }
      if (auth === "Bearer valid-admin-jwt") {
        return { ok: true, status: 200, json: async () => ({ id: "a1", email: "admin@eyeconic.test", app_metadata: { role: "admin" } }) };
      }
      return { ok: false, status: 401, json: async () => ({ error: "Invalid JWT" }) };
    }
    if (url.includes("/rest/v1/support_tickets") && opts.method === "GET") {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            id: "11111111-1111-4111-8111-111111111111",
            ticket_id: "SUP-ABCD1234",
            customer_name: "Asha",
            email: "asha@example.com",
            order_id: "EYE-1234567890",
            category: "Order & Delivery",
            subject: "Tracking status",
            status: "open",
            messages: [{ sender: "customer", sender_name: "Asha", body: "Where is my order?" }]
          }
        ]
      };
    }
    if (url.includes("/rest/v1/support_tickets") && opts.method === "PATCH") {
      patchedTicket = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => [{ id: "11111111-1111-4111-8111-111111111111", ticket_id: "SUP-ABCD1234", ...patchedTicket }]
      };
    }
    if (url === "https://api.resend.com/emails") {
      sentCustomerEmail = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ id: "email_1" }) };
    }
    throw new Error("Unexpected URL: " + url);
  };

  try {
    const res = await trackOrderFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.5" },
      body: JSON.stringify({ orderId: "EYE-1234567890", contact: "+91 9876543210", mode: "phone" })
    });
    assert.equal(res.statusCode, 200);
    assert.equal(calledRpc.p_contact, "9876543210");
    assert.equal(JSON.parse(res.body).order.tracking_id, "EK123456789IN");

    const contactBad = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.6" },
      body: JSON.stringify({ name: "A", email: "bad", message: "hi" })
    });
    assert.equal(contactBad.statusCode, 400);

    const contactOk = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.7" },
      body: JSON.stringify({
        name: "Asha",
        email: "asha@example.com",
        orderId: "EYE-1234567890",
        category: "Order & Delivery",
        subject: "Need India Post tracking",
        message: "Could you share my India Post parcel tracking number?"
      })
    });
    assert.equal(contactOk.statusCode, 200);
    const contactData = JSON.parse(contactOk.body);
    assert.match(contactData.ticketId, /^SUP-[A-F0-9]{8}$/);
    assert.equal(savedTicketRow.category, "Order & Delivery");
    assert.equal(savedTicketRow.subject, "Need India Post tracking");
    assert.equal(savedTicketRow.status, "open");

    // Non-admin JWT rejected with 403
    const nonAdminReply = await ticketReplyFn.handler({
      httpMethod: "POST",
      headers: {
        origin: TRUSTED_ORIGIN,
        authorization: "Bearer non-admin-jwt",
        "x-nf-client-connection-ip": "10.0.0.8"
      },
      body: JSON.stringify({
        id: "11111111-1111-4111-8111-111111111111",
        replyMessage: "Trying unauthorized reply"
      })
    });
    assert.equal(nonAdminReply.statusCode, 403);

    // Valid admin JWT updates thread, status, and emails buyer
    const adminReply = await ticketReplyFn.handler({
      httpMethod: "POST",
      headers: {
        origin: TRUSTED_ORIGIN,
        authorization: "Bearer valid-admin-jwt",
        "x-nf-client-connection-ip": "10.0.0.8"
      },
      body: JSON.stringify({
        id: "11111111-1111-4111-8111-111111111111",
        replyMessage: "Your parcel was dispatched via India Post (EK123456789IN).",
        status: "resolved"
      })
    });
    assert.equal(adminReply.statusCode, 200);
    const replyBody = JSON.parse(adminReply.body);
    assert.equal(replyBody.sent, true);
    assert.equal(replyBody.emailSent, true);
    assert.equal(patchedTicket.status, "resolved");
    assert.equal(patchedTicket.messages.length, 2);
    assert.equal(patchedTicket.messages[1].sender, "admin");
    assert.equal(patchedTicket.messages[1].sender_email, undefined);
    assert.deepEqual(sentCustomerEmail.to, ["asha@example.com"]);

    const appJsContent = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
    assert.equal(appJsContent.includes("formsubmit.co"), false);
    assert.equal(appJsContent.includes("sohamchandanshive9@gmail.com"), false);

    // Hardcoded product arrays must be removed from data.js; seed catalog must satisfy DB constraints
    const dataJs = require("../public/data.js");
    assert.deepEqual(dataJs.products, []);
    const seedCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, "../scripts/seed-catalog.json"), "utf8"));
    assert.ok(seedCatalog.length >= 100);
    const allowedCats = new Set([
      "rings",
      "necklace",
      "pendant",
      "charms",
      "ear-rings",
      "bracelets",
      "nose-ring",
      "waist-chain",
      "hamper"
    ]);
    const allowedAud = new Set(["men", "women", "unisex"]);
    seedCatalog.forEach((p) => {
      assert.ok(allowedCats.has(p.primary_category), `Bad primary_category for ${p.slug}`);
      assert.ok(allowedAud.has(p.audience), `Bad audience for ${p.slug}`);
      assert.ok(p.price > 0, `Bad price for ${p.slug}`);
    });
  } finally {
    global.fetch = prevFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupa;
    process.env.SUPABASE_SECRET_KEY = prevSupaSecret;
    process.env.RESEND_API_KEY = prevResend;
  }
});

test("Local server serves only public/ with compiled Tailwind, strict CSP (with Supabase Storage img-src), and blocks sensitive paths", async () => {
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
      "/scripts/seed-products.js",
      "/scripts/seed-catalog.json",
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
    const imgSrc = csp.split(";").find((d) => d.trim().startsWith("img-src"));
    assert.ok(imgSrc.includes("https://inolzqwmaewoqmocyynt.supabase.co"));
    const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src"));
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false);
    assert.ok(scriptSrc.includes("https://challenges.cloudflare.com"));
    const frameSrc = csp.split(";").find((d) => d.trim().startsWith("frame-src"));
    assert.ok(frameSrc.includes("https://challenges.cloudflare.com"));

    const css = await httpGet(port, "/tailwind.css");
    assert.equal(css.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_JWKS_URL verify ES256 admin JWTs cryptographically", async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevSec = process.env.SUPABASE_SECRET_KEY;
  const prevLegacySec = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevPub = process.env.SUPABASE_PUBLISHABLE_KEY;
  const prevJwks = process.env.SUPABASE_JWKS_URL;
  const prevFetch = global.fetch;

  process.env.SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key";
  process.env.SUPABASE_JWKS_URL = "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1/.well-known/jwks.json";

  const cfg = security.getSupabaseServerConfig();
  assert.equal(cfg.serviceKey, "sb_secret_test_key");
  assert.equal(cfg.anonKey, "sb_publishable_test_key");
  assert.equal(cfg.jwksUrl, "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1/.well-known/jwks.json");

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const publicJwk = publicKey.export({ format: "jwk" });
  publicJwk.kid = "test-kid-es256";
  publicJwk.alg = "ES256";
  publicJwk.use = "sig";

  const b64u = (objOrBuf) => {
    const buf = Buffer.isBuffer(objOrBuf) ? objOrBuf : Buffer.from(JSON.stringify(objOrBuf), "utf8");
    return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  };

  function signEs256Jwt(payload) {
    const headerPart = b64u({ alg: "ES256", typ: "JWT", kid: "test-kid-es256" });
    const payloadPart = b64u(payload);
    const sig = crypto.sign("sha256", Buffer.from(`${headerPart}.${payloadPart}`, "utf8"), {
      key: privateKey,
      dsaEncoding: "ieee-p1363"
    });
    return `${headerPart}.${payloadPart}.${b64u(sig)}`;
  }

  let jwksFetches = 0;
  global.fetch = async (url) => {
    if (url === process.env.SUPABASE_JWKS_URL) {
      jwksFetches += 1;
      return { ok: true, status: 200, json: async () => ({ keys: [publicJwk] }) };
    }
    throw new Error("Unexpected fetch: " + url);
  };

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const adminToken = signEs256Jwt({
      sub: "admin-1",
      email: "admin@eyeconic.test",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      nbf: nowSec - 10,
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    });
    const ok = await security.verifySupabaseAdmin(`Bearer ${adminToken}`);
    assert.equal(ok.ok, true);
    assert.equal(ok.user.email, "admin@eyeconic.test");
    assert.equal(jwksFetches, 1);

    const userToken = signEs256Jwt({
      sub: "user-1",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      exp: nowSec + 300,
      app_metadata: {}
    });
    const denied = await security.verifySupabaseAdmin(`Bearer ${userToken}`);
    assert.equal(denied.ok, false);
    assert.equal(denied.statusCode, 403);

    // Reject missing iss, mismatched iss, wrong aud, future nbf, missing kid, and alg=none/HS256 downgrade
    const noIssToken = signEs256Jwt({
      sub: "admin-1",
      aud: "authenticated",
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    });
    assert.equal((await security.verifySupabaseAdmin(`Bearer ${noIssToken}`)).statusCode, 401);

    const badAudToken = signEs256Jwt({
      sub: "admin-1",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "anon",
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    });
    assert.equal((await security.verifySupabaseAdmin(`Bearer ${badAudToken}`)).statusCode, 401);

    const futureNbfToken = signEs256Jwt({
      sub: "admin-1",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      nbf: nowSec + 120,
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    });
    assert.equal((await security.verifySupabaseAdmin(`Bearer ${futureNbfToken}`)).statusCode, 401);

    const noKidToken = `${b64u({ alg: "ES256", typ: "JWT" })}.${b64u({
      sub: "admin-1",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    })}.${b64u(Buffer.from("sig"))}`;
    assert.equal((await security.verifySupabaseAdmin(`Bearer ${noKidToken}`)).statusCode, 401);

    const algNoneToken = `${b64u({ alg: "none", typ: "JWT", kid: "test-kid-es256" })}.${b64u({
      sub: "admin-1",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    })}.`;
    assert.equal((await security.verifySupabaseAdmin(`Bearer ${algNoneToken}`)).statusCode, 401);

    const algMismatchToken = `${b64u({ alg: "HS256", typ: "JWT", kid: "test-kid-es256" })}.${b64u({
      sub: "admin-1",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      exp: nowSec + 300,
      app_metadata: { role: "admin" }
    })}.${b64u(Buffer.from("sig"))}`;
    assert.equal((await security.verifySupabaseAdmin(`Bearer ${algMismatchToken}`)).statusCode, 401);

    const tampered = adminToken.slice(0, -4) + "AAAA";
    const badSig = await security.verifySupabaseAdmin(`Bearer ${tampered}`);
    assert.equal(badSig.ok, false);
    assert.equal(badSig.statusCode, 401);
  } finally {
    global.fetch = prevFetch;
    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SECRET_KEY = prevSec;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacySec;
    process.env.SUPABASE_PUBLISHABLE_KEY = prevPub;
    process.env.SUPABASE_JWKS_URL = prevJwks;
  }
});

test("saveOrderIdempotently avoids broken PostgREST parentheses filter and deduplicates by order_id or razorpay_payment_id", async () => {
  const prevSec = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = global.fetch;
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";

  let queriedUrl = "";
  let postCount = 0;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/rest/v1/orders") && opts.method === "GET") {
      queriedUrl = String(url);
      return { ok: true, status: 200, json: async () => [{ order_id: "EYE-EXIST1234" }] };
    }
    if (String(url).includes("/rest/v1/orders") && opts.method === "POST") {
      postCount += 1;
      return { ok: true, status: 201, json: async () => ({}) };
    }
    throw new Error("Unexpected URL: " + url);
  };

  try {
    const res = await security.saveOrderIdempotently(
      { order_id: "EYE-EXIST1234", payment_method: "Razorpay Paid (pay_PARENS123)" },
      "pay_PARENS123"
    );
    assert.equal(res.saved, true);
    assert.equal(res.deduplicated, true);
    assert.equal(postCount, 0);
    assert.equal(queriedUrl.includes("payment_method"), false);
    assert.ok(queriedUrl.includes("order_id.eq.EYE-EXIST1234"));
    assert.ok(queriedUrl.includes("razorpay_payment_id.eq.pay_PARENS123"));
  } finally {
    global.fetch = prevFetch;
    process.env.SUPABASE_SECRET_KEY = prevSec;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
  }
});

test("Webhook promotes full pending_orders items & address and never sends Rs.NaN emails", async () => {
  const prevWh = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevSupa = process.env.SUPABASE_SECRET_KEY;
  const prevResend = process.env.RESEND_API_KEY;
  const prevNotify = process.env.ORDER_NOTIFICATION_EMAIL;
  const prevFetch = global.fetch;

  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_pending_test";
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";
  process.env.RESEND_API_KEY = "re_test_key";
  process.env.ORDER_NOTIFICATION_EMAIL = "owner@eyeconic.test";

  const longAddress = "Apartment 402B, Rose Villa Heights, Opposite Old Banyan Garden Road, Bandra West, Mumbai, Maharashtra - 400050 (Near Chapel Road Gate 2 Landmark Extension)";
  const fullItems = Array.from({ length: 12 }, (_, idx) => ({
    slug: `item-slug-${idx + 1}`,
    name: `Crystal Piece ${idx + 1}`,
    price: 99,
    qty: 1,
    lineTotal: 99
  }));

  const payload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_PEND999",
          order_id: "order_PEND999",
          amount: 100980,
          currency: "INR",
          status: "captured",
          notes: { subtotal: "not-a-number" }
        }
      }
    }
  });
  const sig = crypto.createHmac("sha256", "whsec_pending_test").update(payload).digest("hex");

  let savedOrder = null;
  let sentEmail = null;
  let deletedPending = false;
  global.fetch = async (url, opts) => {
    if (url.includes("/rest/v1/pending_orders") && opts.method === "GET") {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            razorpay_order_id: "order_PEND999",
            order_id: "EYE-FULLPEND01",
            customer_name: "Priya",
            email: "priya@example.com",
            phone: "9876543210",
            shipping_address: longAddress,
            items: fullItems,
            subtotal: 1188,
            discount_percent: 15,
            discount_amount: 178.2,
            coupon_code: "EYE15",
            total: 1009.8
          }
        ]
      };
    }
    if (url.includes("/rest/v1/pending_orders") && opts.method === "DELETE") {
      deletedPending = true;
      return { ok: true, status: 204, json: async () => null };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "GET") {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "POST") {
      savedOrder = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (url.includes("/rest/v1/rpc/decrement_product_stock")) {
      return { ok: true, status: 200, json: async () => ({ ok: true, oversold: false, previous_stock: 10, new_stock: 9 }) };
    }
    if (url === "https://api.resend.com/emails") {
      sentEmail = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ id: "em_1" }) };
    }
    throw new Error("Unexpected URL: " + url);
  };

  try {
    const res = await webhookFn.handler({
      httpMethod: "POST",
      headers: { "x-razorpay-signature": sig },
      body: payload
    });
    assert.equal(res.statusCode, 200);
    assert.equal(deletedPending, true);
    assert.equal(savedOrder.items.length, 12);
    assert.equal(savedOrder.shipping_address, longAddress);
    assert.equal(sentEmail.text.includes("Rs.NaN"), false);
    assert.ok(sentEmail.text.includes("Rs.1009.80"));
  } finally {
    global.fetch = prevFetch;
    process.env.RAZORPAY_WEBHOOK_SECRET = prevWh;
    process.env.SUPABASE_SECRET_KEY = prevSupa;
    process.env.RESEND_API_KEY = prevResend;
    process.env.ORDER_NOTIFICATION_EMAIL = prevNotify;
  }
});

test("Oversell or stock decrement failures patch [OVERSELL REVIEW] tracking_note and alert owner email", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevSupa = process.env.SUPABASE_SECRET_KEY;
  const prevResend = process.env.RESEND_API_KEY;
  const prevNotify = process.env.ORDER_NOTIFICATION_EMAIL;
  const prevFetch = global.fetch;
  const prevCreateRzpClient = security.createRazorpayClient;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";
  process.env.RESEND_API_KEY = "re_test_key";
  process.env.ORDER_NOTIFICATION_EMAIL = "owner@eyeconic.test";

  const orderToken = security.signOrderToken(
    {
      orderId: "EYE-OVERSELL01",
      razorpayOrderId: "order_OV1",
      amountPaise: 19900,
      currency: "INR",
      customer: { name: "Alex", email: "alex@example.com", phone: "9876543210", address: "123 Street, City - 400001" },
      items: [{ slug: "red-stone-promise-ring", name: "Red stone ring", price: 99, qty: 5, lineTotal: 495 }],
      pricing: { subtotal: 495, discountPercent: 0, discountAmount: 0, finalTotal: 495, amountPaise: 49500, couponCode: null }
    },
    security.getOrderTokenSecret(TEST_SECRET)
  );
  const sig = crypto.createHmac("sha256", TEST_SECRET).update("order_OV1|pay_OV1").digest("hex");

  let patchedNote = "";
  let emailPayload = null;
  security.createRazorpayClient = () => ({
    payments: {
      fetch: async () => ({ id: "pay_OV1", order_id: "order_OV1", amount: 19900, currency: "INR", status: "captured" }),
      capture: async () => ({ status: "captured" })
    }
  });
  global.fetch = async (url, opts) => {
    if (String(url).includes("/rest/v1/rpc/check_rate_limit")) return { ok: true, status: 200, json: async () => true };
    if (String(url).includes("/rest/v1/pending_orders")) return { ok: true, status: 200, json: async () => [] };
    if (url.includes("/rest/v1/orders") && opts.method === "GET") return { ok: true, status: 200, json: async () => [] };
    if (url.includes("/rest/v1/orders") && opts.method === "POST") return { ok: true, status: 201, json: async () => ({}) };
    if (url.includes("/rest/v1/rpc/decrement_product_stock")) {
      return { ok: true, status: 200, json: async () => ({ ok: true, slug: "red-stone-promise-ring", previous_stock: 1, new_stock: 0, oversold: true }) };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "PATCH") {
      patchedNote = JSON.parse(opts.body).tracking_note;
      return { ok: true, status: 204, json: async () => null };
    }
    if (url === "https://api.resend.com/emails") {
      emailPayload = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ id: "em_ov" }) };
    }
    throw new Error("Unexpected URL: " + url);
  };

  try {
    const res = await verifyPaymentFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.21" },
      body: JSON.stringify({
        razorpay_order_id: "order_OV1",
        razorpay_payment_id: "pay_OV1",
        razorpay_signature: sig,
        orderToken
      })
    });
    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.equal(data.oversellReview, true);
    assert.ok(patchedNote.startsWith("[OVERSELL REVIEW]"));
    assert.ok(emailPayload.subject.startsWith("[OVERSELL REVIEW]"));
  } finally {
    security.createRazorpayClient = prevCreateRzpClient;
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
    process.env.SUPABASE_SECRET_KEY = prevSupa;
    process.env.RESEND_API_KEY = prevResend;
    process.env.ORDER_NOTIFICATION_EMAIL = prevNotify;
  }
});

test("Distributed rate limiter, honeypot, Turnstile, category allowlist, emailWarning, and static hygiene checks pass", async () => {
  const prevSupa = process.env.SUPABASE_SECRET_KEY;
  const prevTsSec = process.env.TURNSTILE_SECRET_KEY;
  const prevTsSite = process.env.TURNSTILE_SITE_KEY;
  const prevResend = process.env.RESEND_API_KEY;
  const prevFetch = global.fetch;

  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";
  process.env.TURNSTILE_SECRET_KEY = "ts_secret_test";
  process.env.TURNSTILE_SITE_KEY = "ts_site_test";
  process.env.RESEND_API_KEY = "re_test_key";

  // public-config exposes Turnstile site key only when configured
  const cfgRes = await publicConfigFn.handler({ httpMethod: "GET", headers: {} });
  assert.equal(cfgRes.statusCode, 200);
  assert.equal(JSON.parse(cfgRes.body).turnstileSiteKey, "ts_site_test");

  let savedCategory = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/rest/v1/rpc/check_rate_limit")) {
      const parsed = JSON.parse(opts.body);
      if (parsed.p_key.includes("10.0.0.77")) {
        return { ok: true, status: 200, json: async () => false };
      }
      return { ok: true, status: 200, json: async () => true };
    }
    if (String(url) === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
      const ok = String(opts.body).includes("response=valid-ts-token");
      return { ok: true, status: 200, json: async () => ({ success: ok }) };
    }
    if (String(url).includes("/rest/v1/support_tickets") && opts.method === "POST") {
      savedCategory = JSON.parse(opts.body).category;
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (String(url).includes("/auth/v1/user")) {
      return { ok: true, status: 200, json: async () => ({ id: "a1", email: "admin@eyeconic.test", app_metadata: { role: "admin" } }) };
    }
    if (String(url).includes("/rest/v1/support_tickets") && opts.method === "GET") {
      return {
        ok: true,
        status: 200,
        json: async () => [{ id: "11111111-1111-4111-8111-111111111111", ticket_id: "SUP-TEST1", email: "buyer@example.com", subject: "Help", status: "open", messages: [] }]
      };
    }
    if (String(url).includes("/rest/v1/support_tickets") && opts.method === "PATCH") {
      return { ok: true, status: 200, json: async () => [{ id: "11111111-1111-4111-8111-111111111111", ticket_id: "SUP-TEST1", status: "in_progress", messages: [] }] };
    }
    if (String(url) === "https://api.resend.com/emails") {
      return { ok: false, status: 403, json: async () => ({ message: "You can only send testing emails to your own email address" }) };
    }
    throw new Error("Unexpected URL: " + url);
  };

  try {
    // Distributed rate limit blocks even if in-memory counter is fresh
    const limited = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.77" },
      body: JSON.stringify({ name: "Bot", email: "bot@example.com", subject: "Hello", message: "Test message 123456" })
    });
    assert.equal(limited.statusCode, 429);

    // Honeypot rejects silently before DB
    const honey = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.88" },
      body: JSON.stringify({ name: "Bot", email: "bot@example.com", subject: "Hello", message: "Test message 123456", website: "http://spam.example" })
    });
    assert.equal(honey.statusCode, 400);

    // Missing or invalid Turnstile token is rejected
    const missingTs = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.88" },
      body: JSON.stringify({ name: "User", email: "u@example.com", subject: "Hello", message: "Test message 123456" })
    });
    assert.equal(missingTs.statusCode, 400);

    // Arbitrary category falls back strictly to "General Query"
    const okTicket = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.89" },
      body: JSON.stringify({
        name: "Riya",
        email: "riya@example.com",
        category: "Arbitrary Injected Category",
        subject: "Question about chain",
        message: "Does the sterling necklace tarnish in humidity?",
        turnstileToken: "valid-ts-token"
      })
    });
    assert.equal(okTicket.statusCode, 200);
    assert.equal(savedCategory, "General Query");

    // ticket-reply surfaces emailWarning when Resend fails with unverified sender domain
    const replyRes = await ticketReplyFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, authorization: "Bearer valid-admin", "x-nf-client-connection-ip": "10.0.0.89" },
      body: JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", replyMessage: "We are checking your order." })
    });
    assert.equal(replyRes.statusCode, 200);
    const replyData = JSON.parse(replyRes.body);
    assert.equal(replyData.sent, true);
    assert.equal(replyData.emailSent, false);
    assert.ok(replyData.emailWarning.includes("RESEND_FROM_EMAIL"));

    // Static checks for schema & frontend hardening
    const schemaSql = fs.readFileSync(path.join(__dirname, "../supabase-schema.sql"), "utf8");
    assert.equal(schemaSql.includes("sohamchandanshive9@gmail.com"), false);
    assert.ok(schemaSql.includes("public.pending_orders"));
    assert.ok(schemaSql.includes("public.rate_limits"));
    assert.ok(schemaSql.includes("for update"));

    const appJs = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
    assert.ok(appJs.includes("isCspAllowedImageUrl"));
    assert.ok(appJs.includes("refreshAdminSession"));
    assert.ok(appJs.includes("sessionUploadedUrls"));
    assert.equal(appJs.includes("o.id.toLowerCase() === orderId.toLowerCase()"), false);
  } finally {
    global.fetch = prevFetch;
    process.env.SUPABASE_SECRET_KEY = prevSupa;
    process.env.TURNSTILE_SECRET_KEY = prevTsSec;
    process.env.TURNSTILE_SITE_KEY = prevTsSite;
    process.env.RESEND_API_KEY = prevResend;
  }
});

test("Customer auth (verifySupabaseUser), schema, header links, PDP Swiper, Canvas Cropper, and marquee removal pass checks", async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevSec = process.env.SUPABASE_SECRET_KEY;
  const prevJwks = process.env.SUPABASE_JWKS_URL;
  const prevFetch = global.fetch;

  process.env.SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_key";
  process.env.SUPABASE_JWKS_URL = "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1/.well-known/jwks.json";

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = "cust-kid-1";
  jwk.alg = "ES256";
  jwk.use = "sig";

  const b64u = (objOrBuf) => {
    const buf = Buffer.isBuffer(objOrBuf) ? objOrBuf : Buffer.from(JSON.stringify(objOrBuf), "utf8");
    return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const signCustJwt = (payload) => {
    const h = b64u({ alg: "ES256", typ: "JWT", kid: "cust-kid-1" });
    const p = b64u(payload);
    const s = crypto.sign("sha256", Buffer.from(`${h}.${p}`, "utf8"), { key: privateKey, dsaEncoding: "ieee-p1363" });
    return `${h}.${p}.${b64u(s)}`;
  };

  global.fetch = async (url) => {
    if (url === process.env.SUPABASE_JWKS_URL) {
      return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
    }
    throw new Error("Unexpected URL: " + url);
  };

  try {
    const custJwt = signCustJwt({
      sub: "customer-123",
      email: "meera@example.com",
      iss: "https://inolzqwmaewoqmocyynt.supabase.co/auth/v1",
      aud: "authenticated",
      exp: nowSec + 300,
      app_metadata: {},
      user_metadata: { username: "meera_styles" }
    });
    const userRes = await security.verifySupabaseUser(`Bearer ${custJwt}`);
    assert.equal(userRes.ok, true);
    assert.equal(userRes.user.id, "customer-123");
    assert.equal(userRes.user.email, "meera@example.com");

    // Regular customer token must still be denied on admin-only routes
    const adminRes = await security.verifySupabaseAdmin(`Bearer ${custJwt}`);
    assert.equal(adminRes.ok, false);
    assert.equal(adminRes.statusCode, 403);

    const missingRes = await security.verifySupabaseUser("");
    assert.equal(missingRes.ok, false);
    assert.equal(missingRes.statusCode, 401);

    const schemaSql = fs.readFileSync(path.join(__dirname, "../supabase-schema.sql"), "utf8");
    assert.ok(schemaSql.includes("public.customer_profiles"));
    assert.ok(schemaSql.includes("public.handle_new_customer()"));
    assert.ok(schemaSql.includes("on_auth_user_created"));
    assert.ok(schemaSql.includes("orders_user_id_idx"));
    assert.ok(schemaSql.includes("Customers view own orders"));

    const indexHtml = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
    assert.ok(indexHtml.includes('id="headerAccountLink"'));
    assert.ok(indexHtml.includes('id="mobileHeaderAccountLink"'));
    assert.ok(indexHtml.includes('id="drawerAccountLink"'));
    assert.ok(indexHtml.includes("data-customer-logout"));
    assert.equal(indexHtml.includes("cropper"), false);

    const appJs = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
    assert.ok(appJs.includes('CUSTOMER_SESSION_STORAGE_KEY = "eyeconic_customer_session_v1"'));
    assert.ok(appJs.includes("ADMIN_SESSION_STORAGE_KEY"));
    assert.ok(appJs.includes('path === "/login"'));
    assert.ok(appJs.includes('path === "/signup"'));
    assert.ok(appJs.includes('path === "/account"'));
    assert.ok(appJs.includes("sanitizeNextRedirect"));
    assert.ok(appJs.includes("pdpGallerySwiper"));
    assert.ok(appJs.includes("pdpGalleryPagination"));
    assert.ok(appJs.includes("openImageFrameModal"));
    assert.ok(appJs.includes("parseImageFrame"));
    assert.ok(appJs.includes("formatFramedImageUrl"));
    assert.ok(appJs.includes("getImageFrameAttrs"));
    assert.ok(appJs.includes("data-img-edit"));
    assert.ok(appJs.includes("data-img-move"));
    assert.ok(appJs.includes("data-img-tile"));
    assert.equal(appJs.includes("openImageCropModal"), false);
    assert.equal(appJs.includes("offer-marquee-wrap"), false);
    assert.equal(appJs.includes("offerRunwayGroupHtml"), false);

    const stylesCss = fs.readFileSync(path.join(__dirname, "../public/styles.css"), "utf8");
    assert.ok(stylesCss.includes("img[data-framed-img]"));
  } finally {
    global.fetch = prevFetch;
    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SECRET_KEY = prevSec;
    process.env.SUPABASE_JWKS_URL = prevJwks;
  }
});

test("v3 security hardening: create-order binds JWT email, contact fails closed in prod, and auth/schema protections hold", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevSupa = process.env.SUPABASE_SECRET_KEY;
  const prevDev = process.env.EYECONIC_DEV;
  const prevTsSec = process.env.TURNSTILE_SECRET_KEY;
  const prevFetch = global.fetch;
  const prevCreateRzpClient = security.createRazorpayClient;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
  process.env.SUPABASE_SECRET_KEY = "test_service_role_key";

  let razorpayRequestBody = null;
  let pendingOrderBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/rest/v1/rpc/check_rate_limit")) {
      return { ok: true, status: 200, json: async () => true };
    }
    if (String(url).includes("/auth/v1/user")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: "cust-uuid-9", email: "verified-user@example.com", app_metadata: {} })
      };
    }
    if (String(url).includes("/rest/v1/products")) {
      return mockProductsFetchResponse(url);
    }
    if (String(url).includes("/rest/v1/pending_orders") && opts.method === "POST") {
      pendingOrderBody = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };
  security.createRazorpayClient = () => ({
    orders: {
      create: async (payload) => {
        razorpayRequestBody = payload;
        return { id: "order_TESTEMAILBIND1", amount: payload.amount, currency: "INR" };
      }
    }
  });

  try {
    // 1. Spoofed customer.email in checkout body must be overridden by authenticated Supabase JWT email
    const orderRes = await createOrderFn.handler({
      httpMethod: "POST",
      headers: {
        origin: TRUSTED_ORIGIN,
        authorization: "Bearer valid-customer-jwt",
        "x-nf-client-connection-ip": "10.0.0.21"
      },
      body: JSON.stringify({
        items: [{ slug: "star-promise-necklace", qty: 1 }],
        customer: {
          name: "Meera",
          email: "spoofed-victim@attacker.example",
          phone: "9876543210",
          street: "12 MG Road",
          city: "Pune",
          state: "Maharashtra",
          pincode: "411001"
        }
      })
    });
    assert.equal(orderRes.statusCode, 200);
    const orderBody = JSON.parse(orderRes.body);
    assert.equal(pendingOrderBody.email, "verified-user@example.com");
    assert.equal(razorpayRequestBody.notes.customer_email, "verified-user@example.com");
    const decoded = security.verifyOrderToken(orderBody.orderToken, security.getOrderTokenSecret(TEST_SECRET));
    assert.equal(decoded.valid, true);
    assert.equal(decoded.data.customer.email, "verified-user@example.com");

    // 2. contact-submit fails closed with 503 outside dev mode if TURNSTILE_SECRET_KEY is missing
    delete process.env.EYECONIC_DEV;
    delete process.env.TURNSTILE_SECRET_KEY;
    const prodFailClosed = await contactFn.handler({
      httpMethod: "POST",
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.22" },
      body: JSON.stringify({
        name: "Riya",
        email: "riya@example.com",
        subject: "Help needed",
        message: "Testing fail-closed turnstile verification."
      })
    });
    assert.equal(prodFailClosed.statusCode, 503);

    // 3. Schema hardening checks
    const schemaSql = fs.readFileSync(path.join(__dirname, "../supabase-schema.sql"), "utf8");
    assert.ok(schemaSql.includes("idx_customer_profiles_username_lower"));
    assert.ok(schemaSql.includes("guard_customer_profile_email"));
    assert.ok(schemaSql.includes("'nose-ring','waist-chain','hamper'"));
    assert.ok(schemaSql.includes("delete from public.pending_orders"));
    assert.ok(schemaSql.includes("delete from public.rate_limits"));

    // 4. Support / auth / Under ₹199 / 9 categories / 20 themes / Recs & Filter v3 contracts
    const indexHtml = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
    assert.equal(indexHtml.includes("/admin?tab=ticket"), false);

    const dataJs = require("../public/data.js");
    assert.equal(dataJs.coreCategories.length, 9);
    assert.ok(dataJs.coreCategories.some((c) => c.slug === "nose-ring"));
    assert.ok(dataJs.coreCategories.some((c) => c.slug === "waist-chain"));
    assert.ok(dataJs.coreCategories.some((c) => c.slug === "hamper"));
    assert.equal(dataJs.themes.length, 20);
    assert.ok(dataJs.categories.some((c) => c.slug === "under-199"));
    assert.equal(dataJs.categories.some((c) => c.slug === "under-99"), false);
    assert.ok(dataJs.bundleVibes.some((b) => b.id === "under199"));
    const securityJs = fs.readFileSync(path.join(__dirname, "../netlify/functions/_security.js"), "utf8");
    assert.ok(securityJs.includes('id: "under199"'));
    assert.equal(securityJs.includes('id: "under99"'), false);

    // Runtime verification: under199 bundle slugs trigger server-side BUNDLE10 (10% discount)
    const under199Catalog = [
      { slug: "rhinestone-bracelet-pink-stone", name: "Rhinestone bracelet", price: 149, stock: 5, is_active: true },
      { slug: "y2k-bow-earring", name: "Y2K bow earring", price: 129, stock: 5, is_active: true },
      { slug: "angel-heart-y2k-pendant", name: "Angel heart pendant", price: 159, stock: 5, is_active: true }
    ];
    global.fetch = async (url) => {
      if (String(url).includes("/rest/v1/products")) {
        return { ok: true, status: 200, json: async () => under199Catalog };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };
    const under199Res = await security.computeServerOrder(
      under199Catalog.map((item) => ({ slug: item.slug, qty: 1 })),
      ""
    );
    assert.equal(under199Res.error, undefined);
    assert.equal(under199Res.pricing.subtotal, 437);
    assert.equal(under199Res.pricing.couponCode, "BUNDLE10");
    assert.equal(under199Res.pricing.discountPercent, 10);

    const appJs = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
    assert.ok(appJs.includes('minlength="8"'));
    assert.ok(appJs.includes("loginForgotPasswordBtn"));
    assert.ok(appJs.includes("renderResetPassword"));
    assert.ok(appJs.includes("/auth/v1/recover"));
    assert.ok(appJs.includes("getPdpRecommendationShelves"));
    assert.ok(appJs.includes("Similar Styles"));
    assert.ok(appJs.includes("Complete the Look"));
    assert.ok(appJs.includes("syncListingChromeAndUrl"));
    assert.ok(appJs.includes("partialThemeMatchNote"));
    assert.ok(appJs.includes("400-plus"));
    assert.ok(appJs.includes("under-199"));
    assert.equal(appJs.includes("adminAuthTabTickets"), false);
  } finally {
    global.fetch = prevFetch;
    security.createRazorpayClient = prevCreateRzpClient;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
    process.env.SUPABASE_SECRET_KEY = prevSupa;
    if (prevDev === undefined) delete process.env.EYECONIC_DEV;
    else process.env.EYECONIC_DEV = prevDev;
    if (prevTsSec === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = prevTsSec;
  }
});

test("Performance optimization & CSP-safe skeleton loader contracts pass", async () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
  assert.ok(indexHtml.includes('rel="preconnect" href="https://fonts.googleapis.com"'));
  assert.ok(indexHtml.includes('rel="preconnect" href="https://fonts.gstatic.com" crossorigin'));
  assert.ok(indexHtml.includes('rel="preconnect" href="https://inolzqwmaewoqmocyynt.supabase.co" crossorigin'));
  assert.ok(indexHtml.includes('rel="preconnect" href="https://cdn.xpress.site" crossorigin'));
  assert.ok(indexHtml.includes("fonts.googleapis.com/css2?family=IBM+Plex+Sans"));
  assert.equal(indexHtml.includes("Space+Grotesk"), false);
  assert.equal(indexHtml.includes('<script src="https://checkout.razorpay.com/v1/checkout.js"></script>'), false);
  assert.ok(indexHtml.includes('<script defer src="/data.js?v=9"></script>'));
  assert.ok(indexHtml.includes('<script defer src="/app.min.js?v=9"></script>'));
  assert.ok(indexHtml.includes("/assets/eyeconic-logo.webp"));

  const stylesCss = fs.readFileSync(path.join(__dirname, "../public/styles.css"), "utf8");
  assert.equal(stylesCss.includes("@import"), false);
  assert.equal(stylesCss.includes("background-attachment: fixed"), false);
  assert.ok(stylesCss.includes("body::before"));
  assert.ok(stylesCss.includes(".skeleton-block"));
  assert.ok(stylesCss.includes(".img-shimmer.img-loaded"));
  assert.ok(stylesCss.includes(".img-shimmer img.img-fade.is-loaded"));
  assert.ok(stylesCss.includes("prefers-reduced-motion"));

  const appJs = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
  assert.ok(appJs.includes('CATALOG_CACHE_KEY = "eyeconic_catalog_cache_v1"'));
  assert.ok(appJs.includes("PRODUCT_SELECT_COLS"));
  assert.ok(appJs.includes("hydrateCatalogFromCache"));
  assert.ok(appJs.includes("loadRazorpaySdk"));
  assert.ok(appJs.includes("wireImageSkeletons"));
  assert.ok(appJs.includes("renderProductCardSkeleton"));
  assert.ok(appJs.includes('fetchpriority="high"'));
  assert.ok(appJs.includes('decoding="async"'));
  assert.ok(appJs.includes("products?is_active=eq.true&select=${PRODUCT_SELECT_COLS}"));
  assert.equal(appJs.includes("products?is_active=eq.true&select=*"), false);
  assert.equal(/<[^>]*\bonload\s*=/.test(appJs), false);

  const minJsPath = path.join(__dirname, "../public/app.min.js");
  assert.ok(fs.existsSync(minJsPath), "Expected built public/app.min.js");
  assert.ok(fs.statSync(minJsPath).size < fs.statSync(path.join(__dirname, "../public/app.js")).size * 0.78);

  const webpPath = path.join(__dirname, "../public/assets/eyeconic-logo.webp");
  assert.ok(fs.existsSync(webpPath), "Expected compressed WebP logo");
  assert.ok(fs.statSync(webpPath).size < 15000);

  const netlifyToml = fs.readFileSync(path.join(__dirname, "../netlify.toml"), "utf8");
  assert.ok(netlifyToml.includes('command = "npm run build"'));
  assert.ok(netlifyToml.includes('for = "/assets/*"'));
  assert.ok(netlifyToml.includes("max-age=31536000, immutable"));
  assert.ok(netlifyToml.includes("stale-while-revalidate=86400"));
  assert.ok(netlifyToml.includes("max-age=0, must-revalidate"));

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    const jsRes = await httpGet(port, "/app.min.js");
    assert.equal(jsRes.status, 200);
    const webpRes = await httpGet(port, "/assets/eyeconic-logo.webp");
    assert.equal(webpRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
