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

test("create-order enforces live server pricing and returns derived orderToken", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  const prevFetch = global.fetch;
  const prevCreateRzpClient = security.createRazorpayClient;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;

  let razorpayRequestBody = null;
  global.fetch = async (url) => {
    if (String(url).includes("/rest/v1/products")) {
      return mockProductsFetchResponse(url);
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
    assert.equal(razorpayRequestBody.notes.items_compact, "star-promise-necklace:1");
    assert.equal(data.order_id, "order_TEST1234567890");
    assert.equal(data.razorpayOrderId, "order_TEST1234567890");
    assert.equal(data.amount, 19900);
    assert.ok(data.orderToken);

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
      headers: { origin: TRUSTED_ORIGIN, "x-nf-client-connection-ip": "10.0.0.1" },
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
  } finally {
    security.createRazorpayClient = prevCreateRzpClient;
    global.fetch = prevFetch;
    process.env.RAZORPAY_KEY_ID = prevId;
    process.env.RAZORPAY_KEY_SECRET = prevSec;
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
    if (url.includes("/rest/v1/orders") && opts.method === "GET") {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (url.includes("/rest/v1/orders") && opts.method === "POST") {
      supaInsertedPayload = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (url.includes("/rest/v1/rpc/decrement_product_stock")) {
      stockRpcCalls.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => 22 };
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
    if (url.includes("/rest/v1/orders") && opts.method === "GET") return { ok: true, status: 200, json: async () => [] };
    if (url.includes("/rest/v1/orders") && opts.method === "POST") {
      savedRow = JSON.parse(opts.body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (url.includes("/rest/v1/rpc/decrement_product_stock")) {
      stockCalls.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => 22 };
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
    assert.deepEqual(sentCustomerEmail.to, ["asha@example.com"]);

    const appJsContent = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
    assert.equal(appJsContent.includes("formsubmit.co"), false);
    assert.equal(appJsContent.includes("sohamchandanshive9@gmail.com"), false);

    // Hardcoded product arrays must be removed from data.js; seed catalog must satisfy DB constraints
    const dataJs = require("../public/data.js");
    assert.deepEqual(dataJs.products, []);
    const seedCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, "../scripts/seed-catalog.json"), "utf8"));
    assert.ok(seedCatalog.length >= 100);
    const allowedCats = new Set(["rings", "necklace", "pendant", "charms", "ear-rings", "bracelets"]);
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
      exp: nowSec + 300,
      app_metadata: {}
    });
    const denied = await security.verifySupabaseAdmin(`Bearer ${userToken}`);
    assert.equal(denied.ok, false);
    assert.equal(denied.statusCode, 403);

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
