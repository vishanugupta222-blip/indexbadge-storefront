/**
 * GET /api/config
 *
 * Returns ONLY the public Razorpay Key ID from Cloudflare environment bindings.
 * Never return RAZORPAY_KEY_SECRET or any other secret environment variable.
 *
 * Runtime: Cloudflare Pages Functions (Web Standards only — no Node.js APIs).
 *
 * STATUS: PAUSED / TEMPLATE READY FOR FUTURE ACTIVATION
 * Flip PAYMENTS_ENABLED to `true` after configuring RAZORPAY_KEY_ID and
 * RAZORPAY_KEY_SECRET in Cloudflare Pages Secrets.
 */

const PAYMENTS_ENABLED = false;

function buildHeaders(request, allowMethods, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    Vary: "Origin",
    ...extraHeaders,
  });

  // Same-origin safe CORS: only reflect Origin when it matches this endpoint's origin.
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
      // Ignore malformed URL headers without leaking details.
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

export async function onRequest(context) {
  const { request, env } = context;
  const allowMethods = "GET, OPTIONS";

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: buildHeaders(request, allowMethods),
    });
  }

  if (request.method !== "GET") {
    return jsonResponse(
      request,
      { error: "Method not allowed. Use GET." },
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

  const keyId =
    env && typeof env.RAZORPAY_KEY_ID === "string"
      ? env.RAZORPAY_KEY_ID.trim()
      : "";

  if (!keyId) {
    return jsonResponse(
      request,
      { error: "Payment configuration is not available right now." },
      500,
      allowMethods
    );
  }

  // Explicitly return ONLY the public key ID.
  return jsonResponse(request, { keyId }, 200, allowMethods);
}
