/**
 * POST /api/verify-payment
 *
 * Verifies Razorpay's checkout callback signature using the Web Crypto API
 * (`crypto.subtle`) HMAC-SHA256 so it runs cleanly on Cloudflare Workers free
 * tier CPU limits with zero Node.js dependencies.
 *
 * Runtime: Cloudflare Pages Functions (Web Standards only — no Node.js APIs).
 *
 * STATUS: PAUSED / TEMPLATE READY FOR FUTURE ACTIVATION
 * Payment signature verification is disabled while checkout is in preview mode.
 * To activate later, set PAYMENTS_ENABLED = true, configure RAZORPAY_KEY_SECRET
 * in Cloudflare Pages Secrets, and enable payments in app.js.
 */

/* ==========================================================================
   CUSTOMIZE YOUR PRODUCT METADATA HERE
   Keep in sync with app.js and functions/api/create-order.js
   ========================================================================== */
const PAYMENTS_ENABLED = false;

const VERIFY_CONFIG = {
  BRAND_NAME: "IndexBadge",
  EXTENSION_NAME: "IndexBadge — Bulk Google Index Checker",
  CURRENCY: "USD",
  SUPPORT_EMAIL: "support@yourdomain.com",
};

const MAX_BODY_BYTES = 4096;
const ORDER_ID_REGEX = /^order_[A-Za-z0-9]{10,32}$/;
const PAYMENT_ID_REGEX = /^pay_[A-Za-z0-9]{10,32}$/;
const SIGNATURE_HEX_REGEX = /^[a-fA-F0-9]{64}$/;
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

function arrayBufferToHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function constantTimeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacSha256Hex(secret, message) {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(message);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    messageData
  );

  return arrayBufferToHex(signatureBuffer);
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
        verified: false,
        error: "Online payments are coming soon and currently disabled.",
      },
      503,
      allowMethods
    );
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse(
      request,
      { error: "Content-Type must be application/json." },
      400,
      allowMethods
    );
  }

  let payload;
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
    payload = JSON.parse(rawBody);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse(
        request,
        { error: "Request body must be a JSON object." },
        400,
        allowMethods
      );
    }
  } catch {
    return jsonResponse(
      request,
      { error: "Invalid JSON in request body." },
      400,
      allowMethods
    );
  }

  const orderId =
    typeof payload.razorpay_order_id === "string"
      ? payload.razorpay_order_id.trim()
      : "";
  const paymentId =
    typeof payload.razorpay_payment_id === "string"
      ? payload.razorpay_payment_id.trim()
      : "";
  const signature =
    typeof payload.razorpay_signature === "string"
      ? payload.razorpay_signature.trim().toLowerCase()
      : "";

  if (!ORDER_ID_REGEX.test(orderId)) {
    return jsonResponse(
      request,
      { verified: false, error: "Invalid razorpay_order_id format." },
      400,
      allowMethods
    );
  }

  if (!PAYMENT_ID_REGEX.test(paymentId)) {
    return jsonResponse(
      request,
      { verified: false, error: "Invalid razorpay_payment_id format." },
      400,
      allowMethods
    );
  }

  if (!SIGNATURE_HEX_REGEX.test(signature)) {
    return jsonResponse(
      request,
      { verified: false, error: "Invalid razorpay_signature format." },
      400,
      allowMethods
    );
  }

  const { valid: isEmailValid, email } = sanitizeEmail(payload.email);
  if (!isEmailValid) {
    return jsonResponse(
      request,
      { verified: false, error: "Please provide a valid email address." },
      400,
      allowMethods
    );
  }

  const keySecret =
    env && typeof env.RAZORPAY_KEY_SECRET === "string"
      ? env.RAZORPAY_KEY_SECRET.trim()
      : "";

  if (!keySecret) {
    return jsonResponse(
      request,
      { verified: false, error: "Payment verification service is unavailable." },
      500,
      allowMethods
    );
  }

  // Razorpay signature payload format: "<razorpay_order_id>|<razorpay_payment_id>"
  const signedPayload = `${orderId}|${paymentId}`;
  const expectedSignature = await computeHmacSha256Hex(keySecret, signedPayload);
  const isSignatureValid = constantTimeEqualHex(expectedSignature, signature);

  if (!isSignatureValid) {
    return jsonResponse(
      request,
      {
        verified: false,
        error: "Payment signature verification failed. Please contact support.",
      },
      400,
      allowMethods
    );
  }

  const verifiedAt = new Date().toISOString();

  /* ========================================================================
     CREDIT ALLOCATION & PERSISTENCE HOOK (Cloudflare Workers KV or D1)
     ------------------------------------------------------------------------
     Once you bind a KV namespace named `CREDITS_KV` in wrangler.toml (or
     attach a Cloudflare D1 database / API backend), fetch the authoritative
     order details from Razorpay Orders API (GET /v1/orders/<orderId>) using
     your server keys, read `order.notes.plan_id` & `order.notes.credits`,
     prevent replay for the same `paymentId`, and credit the user's account.

     Example with Workers KV:

     if (env.CREDITS_KV) {
       const existing = await env.CREDITS_KV.get(`payment:${paymentId}`);
       if (!existing) {
         await env.CREDITS_KV.put(
           `payment:${paymentId}`,
           JSON.stringify({
             paymentId,
             orderId,
             email: email || null,
             verifiedAt,
             status: "credited",
           })
         );
       }
     }
     ======================================================================== */

  return jsonResponse(
    request,
    {
      verified: true,
      orderId,
      paymentId,
      productName: VERIFY_CONFIG.EXTENSION_NAME,
      currency: VERIFY_CONFIG.CURRENCY,
      email: email || null,
      verifiedAt,
      creditStatus: "confirmed",
      supportEmail: VERIFY_CONFIG.SUPPORT_EMAIL,
    },
    200,
    allowMethods
  );
}
