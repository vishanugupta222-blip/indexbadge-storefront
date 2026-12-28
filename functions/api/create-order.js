/**
 * POST /api/create-order
 *
 * Creates a Razorpay Order server-side using Basic Auth with credentials from
 * `context.env`. Price, currency, and plan are strictly enforced on the server;
 * any client-supplied amount or currency values are ignored.
 *
 * Runtime: Cloudflare Pages Functions (Web Standards only — no Node.js APIs).
 *
 * STATUS: PAUSED / TEMPLATE READY FOR FUTURE ACTIVATION
 * Direct Razorpay order creation is disabled while checkout is in preview mode.
 * To activate later, set PAYMENTS_ENABLED = true, configure RAZORPAY_KEY_ID and
 * RAZORPAY_KEY_SECRET in Cloudflare Pages Secrets, and enable payments in app.js.
 */

/* ==========================================================================
   CUSTOMIZE YOUR PRODUCT & PRICING HERE (Single Source of Truth on Server)
   Keep brand/price in sync with app.js and functions/api/verify-payment.js
   ========================================================================== */
const PAYMENTS_ENABLED = false;

const ORDER_CONFIG = {
  BRAND_NAME: "IndexBadge",
  EXTENSION_NAME: "IndexBadge — Bulk Google Index Checker",
  // Requires International Payments enabled in Razorpay Dashboard for live USD billing.
  CURRENCY: "USD",
  RECEIPT_PREFIX: "idxbdg",
  SUPPORT_EMAIL: "support@yourdomain.com",
  DEFAULT_PLAN_ID: "pro",
  // Server-authoritative plan catalog (amount in smallest currency unit: cents for USD).
  // Client-supplied amounts or currencies are NEVER trusted.
  PLANS: {
    starter: {
      id: "starter",
      name: "Starter — Founding Member",
      credits: 500,
      bonusCredits: 0,
      regularAmountSubunits: 200, // Regular launch: $2 / month
      amountSubunits: 100, // Founding pre-order rate: $1 / month (50% off)
    },
    pro: {
      id: "pro",
      name: "Pro — Founding Member",
      credits: 2500,
      bonusCredits: 500,
      regularAmountSubunits: 700, // Regular launch: $7 / month
      amountSubunits: 400, // Founding pre-order rate: $4 / month (43% off)
    },
    agency: {
      id: "agency",
      name: "Agency — Founding Member",
      credits: 10000,
      bonusCredits: 2000,
      regularAmountSubunits: 1900, // Regular launch: $19 / month
      amountSubunits: 1000, // Founding pre-order rate: $10 / month (47% off)
    },
  },
};

const MAX_BODY_BYTES = 4096;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function buildHeaders(request, allowMethods, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    Vary: "Origin",
    ...extraHeaders,
  });

  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      const requestOrigin = new URL(request.url).origin;
      if (origin === requestOrigin) {
        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Access-Control-Allow-Methods", allowMethods);
        headers.set("Access-Control-Allow-Headers", "Content-Type");
        headers.set("Access-Control-Max-Age", "86400");
      }
    } catch {
      // Ignore malformed Origin/URL headers safely.
    }
  }

  return headers;
}

function jsonResponse(request, body, status, allowMethods, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildHeaders(request, allowMethods, extraHeaders),
  });
}

function sanitizeEmail(value) {
  if (value === undefined || value === null || value === "") {
    return { valid: true, email: "" };
  }
  if (typeof value !== "string") {
    return { valid: false, email: "" };
  }
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) {
    return { valid: true, email: "" };
  }
  if (cleaned.length > 254 || !EMAIL_REGEX.test(cleaned)) {
    return { valid: false, email: "" };
  }
  return { valid: true, email: cleaned };
}

function generateReceiptId(prefix) {
  // Razorpay requires `receipt` to be <= 40 characters.
  const safePrefix = String(prefix || "ord")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 12);
  const timestamp = Date.now().toString(36);
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  const randomHex = Array.from(randomBytes, (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return `${safePrefix}_${timestamp}_${randomHex}`.slice(0, 40);
}

export async function onRequest(context) {
  const { request, env } = context;
  const allowMethods = "POST, OPTIONS";

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: buildHeaders(request, allowMethods),
    });
  }

  if (request.method !== "POST") {
    return jsonResponse(
      request,
      { error: "Method not allowed. Use POST." },
      405,
      allowMethods,
      { Allow: allowMethods }
    );
  }

  if (!PAYMENTS_ENABLED) {
    return jsonResponse(
      request,
      {
        enabled: false,
        error: "Online payments are coming soon and currently disabled.",
      },
      503,
      allowMethods
    );
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    return jsonResponse(
      request,
      { error: "Content-Type must be application/json." },
      400,
      allowMethods
    );
  }

  let payload = {};
  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_BODY_BYTES) {
      return jsonResponse(
        request,
        { error: "Request body is too large." },
        400,
        allowMethods
      );
    }
    if (rawBody.trim().length > 0) {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return jsonResponse(
          request,
          { error: "Request body must be a JSON object." },
          400,
          allowMethods
        );
      }
      payload = parsed;
    }
  } catch {
    return jsonResponse(
      request,
      { error: "Invalid JSON in request body." },
      400,
      allowMethods
    );
  }

  // Validate optional email field only; NEVER trust client-sent amount/currency.
  const { valid: isEmailValid, email } = sanitizeEmail(payload.email);
  if (!isEmailValid) {
    return jsonResponse(
      request,
      { error: "Please provide a valid email address." },
      400,
      allowMethods
    );
  }

  const requestedPlanId =
    typeof payload.planId === "string"
      ? payload.planId.trim().toLowerCase()
      : ORDER_CONFIG.DEFAULT_PLAN_ID;
  const selectedPlan = ORDER_CONFIG.PLANS[requestedPlanId];
  if (!selectedPlan) {
    return jsonResponse(
      request,
      { error: "Invalid plan selected. Choose starter, pro, or agency." },
      400,
      allowMethods
    );
  }

  const keyId =
    env && typeof env.RAZORPAY_KEY_ID === "string"
      ? env.RAZORPAY_KEY_ID.trim()
      : "";
  const keySecret =
    env && typeof env.RAZORPAY_KEY_SECRET === "string"
      ? env.RAZORPAY_KEY_SECRET.trim()
      : "";

  if (!keyId || !keySecret) {
    return jsonResponse(
      request,
      { error: "Payment service is not configured right now." },
      500,
      allowMethods
    );
  }

  if (
    !Number.isInteger(selectedPlan.amountSubunits) ||
    selectedPlan.amountSubunits < 100
  ) {
    return jsonResponse(
      request,
      { error: "Server pricing configuration is invalid." },
      500,
      allowMethods
    );
  }

  const notes = {
    brand: ORDER_CONFIG.BRAND_NAME,
    product: ORDER_CONFIG.EXTENSION_NAME,
    plan_id: selectedPlan.id,
    plan_name: selectedPlan.name,
    credits: String(selectedPlan.credits),
    support_email: ORDER_CONFIG.SUPPORT_EMAIL,
  };
  if (email) {
    notes.customer_email = email;
  }

  const razorpayOrderPayload = {
    amount: selectedPlan.amountSubunits,
    currency: ORDER_CONFIG.CURRENCY,
    receipt: generateReceiptId(ORDER_CONFIG.RECEIPT_PREFIX),
    notes,
  };

  let razorpayResponse;
  try {
    const authToken = btoa(`${keyId}:${keySecret}`);
    razorpayResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(razorpayOrderPayload),
    });
  } catch {
    return jsonResponse(
      request,
      { error: "Unable to reach the payment provider. Please try again." },
      502,
      allowMethods
    );
  }

  if (!razorpayResponse.ok) {
    // Log only non-sensitive status metadata for debugging in Cloudflare Logs.
    console.error("Razorpay order creation failed", {
      status: razorpayResponse.status,
    });
    return jsonResponse(
      request,
      { error: "Could not create payment order. Please try again shortly." },
      502,
      allowMethods
    );
  }

  let order;
  try {
    order = await razorpayResponse.json();
  } catch {
    return jsonResponse(
      request,
      { error: "Received an invalid response from the payment provider." },
      502,
      allowMethods
    );
  }

  if (!order || typeof order.id !== "string" || !order.id.startsWith("order_")) {
    return jsonResponse(
      request,
      { error: "Payment provider returned an unexpected order format." },
      502,
      allowMethods
    );
  }

  return jsonResponse(
    request,
    {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      plan: selectedPlan.id,
      planName: selectedPlan.name,
      credits: selectedPlan.credits,
      productName: ORDER_CONFIG.EXTENSION_NAME,
    },
    200,
    allowMethods
  );
}
