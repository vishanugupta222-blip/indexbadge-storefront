# IndexBadge — Bulk Google Index Checker Storefront (Cloudflare Pages)

Zero-build, production-ready storefront for the **IndexBadge** Chrome extension featuring:
- A responsive **Google Sign-In header bar & right-side Account Drawer** (live Google Identity Services ready + toggleable Demo Preview mode with Free/Pro badge switcher)
- An **interactive client-side Live Demo (`#live-demo`)** simulating selective 10-URL batch checks and smart credit caching (zero real API calls)
- **3 credit-based monthly plans** (`Starter $1`, `Pro $4`, `Agency $10` Founding rates) wired to a **Founding Member Pre-Order Reservation** modal
- **KYC-ready legal pages** (`privacy.html`, `terms.html`, `refund.html`, `contact.html`) tailored for a credit-based URL indexing checker
- **Paused, ready-to-activate Razorpay serverless templates** inside `functions/api/` (server-authoritative plan pricing; zero live calls while `PAYMENTS_ENABLED = false`)

## Quick Customization Map

| File | What to edit |
| --- | --- |
| `app.js` | `STORE_CONFIG` block at top (`brandName`, `extensionName`, `plans`, `supportEmail`, `GOOGLE_CLIENT_ID`, `enableDemoAuth`, `paymentsEnabled`) and `DEMO_URLS` |
| `functions/api/config.js` | `PAYMENTS_ENABLED` (`false` while paused, `true` when launching Razorpay) |
| `functions/api/create-order.js` | `PAYMENTS_ENABLED` and `ORDER_CONFIG.PLANS` (**server-authoritative** `amountSubunits` in USD cents & `credits` for `starter`, `pro`, `agency`; requires International Payments enabled in Razorpay for live USD billing) |
| `functions/api/verify-payment.js` | `PAYMENTS_ENABLED` and `VERIFY_CONFIG` (includes commented `CREDITS_KV` hook) |
| `index.html` | Copy, hero sample URLs, comparison rows, plan card text, FAQ, and commented Razorpay SDK tag |
| `privacy.html`, `terms.html`, `refund.html`, `contact.html` | Replace bracketed placeholders (`[LEGAL_ENTITY_NAME]`, `[SUPPORT_EMAIL]`, `[SUPPORT_PHONE]`, `[BUSINESS_ADDRESS]`, `[JURISDICTION]`, `[EFFECTIVE_DATE]`, `[SUPPORT_HOURS]`, `[CONTACT_PERSON_NAME]`) and remove the yellow notice box |
| `wrangler.toml` | Update `name` to your Cloudflare Pages project name |

## Founding Pre-Order Plans Catalog (USD — Server-Enforced)

| Plan | Monthly Credits | Bonus (Launch) | Regular Price | Founding Rate (Locked) | `amountSubunits` (cents) |
| --- | --- | --- | --- | --- | --- |
| `starter` | 500 URL checks / mo | Beta invite | $2 / mo | **$1 / mo** (50% off) | `100` |
| `pro` *(Most Popular)* | 2,500 URL checks / mo | **+500 bonus** | $7 / mo | **$4 / mo** (43% off) | `400` |
| `agency` | 10,000 URL checks / mo | **+2,000 bonus** | $19 / mo | **$10 / mo** (47% off) | `1000` |

## 1. Google Sign-In Setup (Demo Preview vs. Live OAuth)
- **Demo mode (default):** `STORE_CONFIG.enableDemoAuth` is `true`. Click **Sign in with Google** → **Continue with Demo Account** to test the profile pill, Free/Pro badge switcher, cross-page persistence, and Sign Out.
- **Live Google OAuth (no client secret needed):** Create a Web OAuth 2.0 Client ID in Google Cloud Console (add `http://localhost:8788`, `https://<your-project>.pages.dev`, and your custom domain), paste it into `STORE_CONFIG.GOOGLE_CLIENT_ID`, and set `enableDemoAuth: false`.
- Verify Google ID tokens server-side before granting real paid credits.

## 2. Local Testing with Wrangler
```bash
cp .dev.vars.example .dev.vars   # Needed once Razorpay is enabled
npx wrangler pages dev .
```

## 3. Deploy to Cloudflare Pages
1. Push this folder to GitHub (`git status` to confirm `.dev.vars` is ignored).
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select your repo:
   - Framework preset: `None`
   - Build command: *(blank)*
   - Output directory: `.`
3. Optional custom domain: **Custom domains → Set up a custom domain** (add the `CNAME` record pointing to `<your-project>.pages.dev`).

## 4. Activating Live Razorpay Checkout Later
1. Replace all `[BRACKETED]` placeholders in `privacy.html`, `terms.html`, `refund.html`, and `contact.html`, remove the yellow `.placeholder-note` boxes, and complete Razorpay KYC using your live HTTPS URL.
2. Add encrypted Secrets in Cloudflare Pages (**Settings → Variables and Secrets**): `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (Test Mode first, then Live Mode after KYC approval).
3. Uncomment `<script src="https://checkout.razorpay.com/v1/checkout.js" defer></script>` in `index.html`.
4. Flip `paymentsEnabled: true` in `app.js` and `PAYMENTS_ENABLED = true` in `functions/api/config.js`, `functions/api/create-order.js`, and `functions/api/verify-payment.js`.
5. Redeploy and test end-to-end in Razorpay Test Mode before switching to Live Mode keys.
