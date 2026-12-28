# IndexBadge — Bulk Google Index Checker Storefront (Cloudflare Pages)

Zero-build, production-ready storefront for the **IndexBadge** Chrome extension featuring:
- A responsive **Google Sign-In header bar & right-side Account Drawer** (live Google Identity Services ready + toggleable Demo Preview mode with Free/Pro badge switcher)
- An **interactive client-side Live Demo (`#live-demo`)** simulating selective 10-URL batch checks and smart credit caching (zero real API calls)
- **3 credit-based monthly plans** with a dual-currency **`USD ($ · Cards)` | `INR (₹ · UPI & Cards)`** toggle (`Starter $1 / ₹99`, `Pro $4 / ₹349`, `Agency $10 / ₹899` Founding rates)
- **KYC-ready legal pages** (`privacy.html`, `terms.html`, `refund.html`, `contact.html`) tailored for a credit-based URL indexing checker
- **Active, auto-detecting Razorpay serverless functions** inside `functions/api/` (server-authoritative `USD` & `INR` plan pricing; automatically stays in zero-risk Reservation modal mode on `*.github.io` or before Cloudflare secrets are added)

## Quick Customization Map

| File | What to edit |
| --- | --- |
| `app.js` | `STORE_CONFIG` block at top (`brandName`, `extensionName`, `defaultCurrency`, `plans`, `supportEmail`, `GOOGLE_CLIENT_ID`, `enableDemoAuth`, `paymentsEnabled`) and `DEMO_URLS` |
| `functions/api/config.js` | `PAYMENTS_ENABLED` (`true` — safely returns `500` until `RAZORPAY_KEY_ID` is set) |
| `functions/api/create-order.js` | `PAYMENTS_ENABLED` and `ORDER_CONFIG.PLANS` (**server-authoritative** `amounts: { USD, INR }` in cents/paise & `credits` for `starter`, `pro`, `agency`; UPI works on `INR`, `USD` requires International Payments enabled in Razorpay) |
| `functions/api/verify-payment.js` | `PAYMENTS_ENABLED` and `VERIFY_CONFIG` (Web Crypto HMAC-SHA256 verification + commented `CREDITS_KV` hook) |
| `index.html` | Copy, hero sample URLs, comparison rows, currency toggle, plan card text, FAQ, and active Razorpay SDK script |
| `privacy.html`, `terms.html`, `refund.html`, `contact.html` | Replace bracketed placeholders (`[LEGAL_ENTITY_NAME]`, `[SUPPORT_EMAIL]`, `[SUPPORT_PHONE]`, `[BUSINESS_ADDRESS]`, `[JURISDICTION]`, `[EFFECTIVE_DATE]`, `[SUPPORT_HOURS]`, `[CONTACT_PERSON_NAME]`) and remove the yellow notice box |
| `wrangler.toml` | Update `name` to your Cloudflare Pages project name |

## Founding Pre-Order Plans Catalog (USD & INR — Server-Enforced)

| Plan | Monthly Credits | Bonus (Launch) | USD (Cards) | INR (UPI & Cards) | Server Subunits (`USD` / `INR`) |
| --- | --- | --- | --- | --- | --- |
| `starter` | 500 URL checks / mo | Beta invite | ~~$2~~ **$1 / mo** (50% off) | ~~₹199~~ **₹99 / mo** (50% off) | `100` / `9900` |
| `pro` *(Most Popular)* | 2,500 URL checks / mo | **+500 bonus** | ~~$7~~ **$4 / mo** (43% off) | ~~₹599~~ **₹349 / mo** (42% off) | `400` / `34900` |
| `agency` | 10,000 URL checks / mo | **+2,000 bonus** | ~~$19~~ **$10 / mo** (47% off) | ~~₹1,499~~ **₹899 / mo** (40% off) | `1000` / `89900` |

> **Smart Auto-Activation:** On static previews (`*.github.io`) or whenever `GET /api/config` is unreachable / secrets aren't set yet, clicking any plan opens the `$0 / ₹0` Founding Member Reservation modal cleanly with zero broken errors. As soon as you add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in Cloudflare Pages, Razorpay Checkout opens automatically.

## 1. Google Sign-In Setup (Demo Preview vs. Live OAuth)
- **Demo mode (default):** `STORE_CONFIG.enableDemoAuth` is `true`. Click **Sign in with Google** → **Continue with Demo Account** to test the profile pill, Free/Pro badge switcher, cross-page persistence, and Sign Out.
- **Live Google OAuth (no client secret needed):** Create a Web OAuth 2.0 Client ID in Google Cloud Console (add `http://localhost:8788`, `https://<your-project>.pages.dev`, and your custom domain), paste it into `STORE_CONFIG.GOOGLE_CLIENT_ID`, and set `enableDemoAuth: false`.
- Verify Google ID tokens server-side before granting real paid credits.

## 2. Local Testing with Wrangler
```bash
cp .dev.vars.example .dev.vars   # Add Razorpay Test Mode keys (rzp_test_...)
npx wrangler pages dev .
```

## 3. Deploy to Cloudflare Pages
1. Push this folder to GitHub (`git status` to confirm `.dev.vars` is ignored).
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select your repo:
   - Framework preset: `None`
   - Build command: *(blank)*
   - Output directory: `.`
3. Optional custom domain: **Custom domains → Set up a custom domain** (add the `CNAME` record pointing to `<your-project>.pages.dev`).

## 4. Going Live with Razorpay (No Code Changes Needed)
1. **Test Mode first:** In Cloudflare Pages (**Settings → Variables and Secrets**), add encrypted secrets `RAZORPAY_KEY_ID` (`rzp_test_...`) and `RAZORPAY_KEY_SECRET`, then redeploy and test both `INR` (UPI) and `USD` (card) flows.
2. **Custom domain & KYC:** Connect your custom domain, replace all `[BRACKETED]` placeholders in `privacy.html`, `terms.html`, `refund.html`, and `contact.html`, remove the yellow `.placeholder-note` boxes, and complete Razorpay KYC (+ request **International Payments** for live `USD`).
3. **Live Mode:** Replace the two Cloudflare Pages secrets with your Live Mode keys (`rzp_live_...`) and redeploy.
