/**
 * IndexBadge Storefront — Client Logic
 *
 * Includes:
 *   1. Google Sign-In header bar & right-side Account Drawer
 *      - Uses Google Identity Services (GIS) when GOOGLE_CLIENT_ID is set.
 *      - Includes a toggleable Demo Preview mode (`enableDemoAuth: true`) so
 *        you can test signed-in Free/Pro UI states without live OAuth keys.
 *      - Zero client secrets anywhere in frontend code.
 *   2. Interactive Simulated Live Demo (`#live-demo`)
 *      - 100% client-side simulation of 10-URL batch checks and smart caching.
 *      - Makes ZERO real API/network calls and uses ZERO credits.
 *   3. 3 Credit-Based Plans + Dual-Currency (USD / INR) Checkout
 *      - Auto-activates Razorpay Checkout when hosted on Cloudflare Pages with
 *        RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET configured.
 *      - Stays cleanly in Founding Member Reservation modal mode on *.github.io
 *        or whenever /api/config is not yet configured.
 */

(function () {
  "use strict";

  /* ========================================================================
     CUSTOMIZE BRAND, CREDIT PLANS, GOOGLE LOGIN & PAYMENT MODE HERE
     Keep plan prices/credits in sync with functions/api/create-order.js.
     NOTE: Never put Google Client Secret or Razorpay Key Secret in this file.
     ======================================================================== */
  const STORE_CONFIG = {
    brandName: "IndexBadge",
    extensionName: "IndexBadge",
    productTagline: "Bulk Google Index Checker",
    defaultCurrency: "USD",
    allowedCurrencies: ["USD", "INR"],
    supportEmail: "support@yourdomain.com",
    themeColor: "#1d4ed8",
    apiBase: "",
    maxBatchSize: 10,
    defaultPlanId: "pro",

    foundingBatchCap: 100,

    plans: {
      starter: {
        id: "starter",
        shortName: "Starter",
        name: "Starter — Founding Member",
        credits: 500,
        bonusCredits: 0,
        periodLabel: "/ month",
        pricing: {
          USD: {
            regularPrice: "$2",
            displayPrice: "$1",
            discountLabel: "Save 50%",
            amountSubunits: 100, // $1.00 USD in cents
            zeroLabel: "$0",
          },
          INR: {
            regularPrice: "₹199",
            displayPrice: "₹99",
            discountLabel: "Save 50%",
            amountSubunits: 9900, // ₹99.00 INR in paise
            zeroLabel: "₹0",
          },
        },
      },
      pro: {
        id: "pro",
        shortName: "Pro",
        name: "Pro — Founding Member",
        credits: 2500,
        bonusCredits: 500,
        periodLabel: "/ month",
        pricing: {
          USD: {
            regularPrice: "$7",
            displayPrice: "$4",
            discountLabel: "Save 43%",
            amountSubunits: 400, // $4.00 USD in cents
            zeroLabel: "$0",
          },
          INR: {
            regularPrice: "₹599",
            displayPrice: "₹349",
            discountLabel: "Save 42%",
            amountSubunits: 34900, // ₹349.00 INR in paise
            zeroLabel: "₹0",
          },
        },
      },
      agency: {
        id: "agency",
        shortName: "Agency",
        name: "Agency — Founding Member",
        credits: 10000,
        bonusCredits: 2000,
        periodLabel: "/ month",
        pricing: {
          USD: {
            regularPrice: "$19",
            displayPrice: "$10",
            discountLabel: "Save 47%",
            amountSubunits: 1000, // $10.00 USD in cents
            zeroLabel: "$0",
          },
          INR: {
            regularPrice: "₹1,499",
            displayPrice: "₹899",
            discountLabel: "Save 40%",
            amountSubunits: 89900, // ₹899.00 INR in paise
            zeroLabel: "₹0",
          },
        },
      },
    },

    // Google Identity Services (public Client ID only — NO client secret!)
    // Replace with your real OAuth 2.0 Web Client ID from Google Cloud Console.
    GOOGLE_CLIENT_ID: "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com",
    // Set to false once GOOGLE_CLIENT_ID is configured for live Google OAuth.
    enableDemoAuth: true,

    // True enables live Razorpay auto-detection via GET /api/config on Cloudflare Pages.
    // On *.github.io (static preview) or when secrets aren't set yet, the storefront
    // automatically stays in zero-risk Founding Member Reservation modal mode.
    paymentsEnabled: true,
  };

  // Simulated sample URLs for #live-demo (100% client-side — zero API calls)
  const DEMO_URLS = [
    {
      id: "u1",
      url: "https://sampleblog.com/articles/seo-checklist-2026",
      defaultChecked: true,
      result: "indexed",
      label: "Indexed",
      credits: 1,
    },
    {
      id: "u2",
      url: "https://sampleblog.com/articles/internal-linking-guide",
      defaultChecked: true,
      result: "cached",
      label: "Indexed · Cached (0 cr)",
      credits: 0,
    },
    {
      id: "u3",
      url: "https://sampleblog.com/articles/draft-product-launch-notes",
      defaultChecked: true,
      result: "not-indexed",
      label: "Not Indexed",
      credits: 1,
    },
    {
      id: "u4",
      url: "https://sampleblog.com/articles/core-web-vitals-tips",
      defaultChecked: true,
      result: "indexed",
      label: "Indexed",
      credits: 1,
    },
    {
      id: "u5",
      url: "https://sampleblog.com/articles/thin-tag-archive-page",
      defaultChecked: true,
      result: "not-indexed",
      label: "Not Indexed",
      credits: 1,
    },
    {
      id: "u6",
      url: "https://sampleblog.com/articles/keyword-research-workflow",
      defaultChecked: false,
      result: "indexed",
      label: "Indexed",
      credits: 1,
    },
  ];

  const SESSION_STORAGE_KEY = "indexbadge_user_session_v1";
  const WAITLIST_STORAGE_KEY = "indexbadge_waitlist_v1";
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const DEMO_USER = {
    name: "Alex Sharma",
    email: "alex.sharma@example.com",
    picture: "",
    plan: "free",
    authMode: "demo",
  };

  let memoryUser = null;
  let cachedKeyId = null;
  let activeCurrency = STORE_CONFIG.defaultCurrency;
  let isProcessing = false;
  let isDemoRunning = false;
  let demoTimers = [];
  let selectedPlanId = STORE_CONFIG.defaultPlanId;
  let gisScriptRequested = false;
  let gisInitialized = false;
  let lastFocusedElement = null;

  const elements = {
    // Header auth controls (shared across all pages)
    signInBtn: document.getElementById("google-signin-btn"),
    accountTrigger: document.getElementById("account-trigger"),
    headerAvatar: document.getElementById("header-account-avatar"),
    headerName: document.getElementById("header-account-name"),
    headerPlanBadge: document.getElementById("header-plan-badge"),

    // Interactive Live Demo (index.html)
    demoList: document.getElementById("demo-url-list"),
    demoCounter: document.getElementById("demo-selection-counter"),
    demoToggleAllBtn: document.getElementById("demo-toggle-all-btn"),
    demoCheckBtn: document.getElementById("demo-check-btn"),
    demoResetBtn: document.getElementById("demo-reset-btn"),
    demoStatIndexed: document.getElementById("demo-stat-indexed"),
    demoStatNotIndexed: document.getElementById("demo-stat-not-indexed"),
    demoStatCredits: document.getElementById("demo-stat-credits"),
    demoStatSpeed: document.getElementById("demo-stat-speed"),
    demoNudge: document.getElementById("demo-nudge"),
    demoNudgeText: document.querySelector("#demo-nudge span"),
    mobileStickyCta: document.getElementById("mobile-sticky-cta"),
    mobileStickyStrong: document.querySelector("#mobile-sticky-cta .mobile-sticky-text strong"),
    mobileStickySub: document.querySelector("#mobile-sticky-cta .mobile-sticky-text span"),

    // Currency toggle & pricing plan buttons (index.html)
    currencyButtons: document.querySelectorAll("[data-currency-btn]"),
    currencyHint: document.getElementById("currency-hint"),
    pricingChip: document.querySelector("#pricing .checkout-notice-chip"),
    planButtons: document.querySelectorAll("[data-select-plan]"),
    pricingErrorBanner: document.getElementById("checkout-error"),
    pricingErrorTitle: document.getElementById("checkout-error-title"),
    pricingErrorMessage: document.getElementById("checkout-error-message"),
    pricingInfoBanner: document.getElementById("checkout-info"),
    pricingInfoMessage: document.getElementById("checkout-info-message"),
    successPanel: document.getElementById("checkout-success"),
    successPaymentId: document.getElementById("success-payment-id"),
    successOrderId: document.getElementById("success-order-id"),
    successEmailNote: document.getElementById("success-email-note"),

    // Coming Soon / Founding Reservation modal (index.html)
    previewModalBackdrop: document.getElementById("coming-soon-backdrop"),
    previewModalClose: document.getElementById("coming-soon-close"),
    previewModalDoneBtn: document.getElementById("coming-soon-done-btn"),
    modalZeroNote: document.querySelector("#coming-soon-backdrop .modal-header-text p"),
    modalZeroPerk: document.querySelector("#coming-soon-backdrop .modal-perks li:first-child"),
    modalPlanName: document.getElementById("modal-plan-name"),
    modalPlanSub: document.getElementById("modal-plan-sub"),
    modalPlanPrice: document.getElementById("modal-plan-price"),
    modalPlanRegular: document.getElementById("modal-plan-regular"),
    modalPlanBonus: document.getElementById("modal-plan-bonus"),
    waitlistForm: document.getElementById("waitlist-form"),
    waitlistEmailInput: document.getElementById("waitlist-email"),
    waitlistFeedback: document.getElementById("waitlist-feedback"),

    // Common helpers
    yearSpans: document.querySelectorAll("[data-current-year]"),
    copyButtons: document.querySelectorAll("[data-copy-target], [data-copy-value]"),
  };

  let drawerRefs = null;

  /* ========================================================================
     Helpers
     ======================================================================== */
  function isStaticPreviewHost() {
    const hostname = String(window.location?.hostname || "").toLowerCase();
    return hostname.endsWith(".github.io");
  }

  function getPlan(planId) {
    return (
      STORE_CONFIG.plans[planId] ||
      STORE_CONFIG.plans[STORE_CONFIG.defaultPlanId]
    );
  }

  function getPlanPricing(planId, currency = activeCurrency) {
    const plan = getPlan(planId);
    const safeCurrency = STORE_CONFIG.allowedCurrencies.includes(currency)
      ? currency
      : STORE_CONFIG.defaultCurrency;
    return plan.pricing[safeCurrency] || plan.pricing[STORE_CONFIG.defaultCurrency];
  }

  function applyCurrency(currency) {
    const nextCurrency = STORE_CONFIG.allowedCurrencies.includes(currency)
      ? currency
      : STORE_CONFIG.defaultCurrency;
    activeCurrency = nextCurrency;

    elements.currencyButtons.forEach((btn) => {
      const btnCurrency = btn.getAttribute("data-currency-btn");
      btn.setAttribute("aria-pressed", String(btnCurrency === nextCurrency));
    });

    if (elements.currencyHint) {
      elements.currencyHint.textContent =
        nextCurrency === "INR"
          ? "India billing in INR via UPI, cards, net banking & wallets (switch to USD for global cards)."
          : "Global billing in USD via cards (switch to INR for UPI payments in India).";
    }

    const starterPricing = getPlanPricing("starter", nextCurrency);
    const proPricing = getPlanPricing("pro", nextCurrency);

    Object.keys(STORE_CONFIG.plans).forEach((planId) => {
      const pricing = getPlanPricing(planId, nextCurrency);
      document
        .querySelectorAll(`[data-plan-regular="${planId}"]`)
        .forEach((el) => {
          el.textContent = `${pricing.regularPrice}/mo`;
        });
      document
        .querySelectorAll(`[data-plan-save="${planId}"]`)
        .forEach((el) => {
          el.textContent = pricing.discountLabel;
        });
      document
        .querySelectorAll(`[data-plan-price="${planId}"]`)
        .forEach((el) => {
          el.textContent = pricing.displayPrice;
        });
    });

    elements.planButtons.forEach((btn) => {
      const planId = btn.getAttribute("data-select-plan");
      const plan = getPlan(planId);
      const pricing = getPlanPricing(plan.id, nextCurrency);
      btn.textContent = `Lock ${plan.shortName} — ${pricing.displayPrice}/mo`;
    });

    document.querySelectorAll("[data-plan-sub]").forEach((el) => {
      el.textContent = `${starterPricing.zeroLabel} today · Cancel anytime`;
    });
    document.querySelectorAll("[data-plan-sub-featured]").forEach((el) => {
      el.textContent = `${starterPricing.zeroLabel} today · Best value for active sites`;
    });

    if (elements.pricingChip) {
      elements.pricingChip.textContent = `Pre-Order Reservation · ${starterPricing.zeroLabel} charged today`;
    }
    if (elements.demoNudgeText) {
      elements.demoNudgeText.textContent = "";
      const lead = document.createElement("strong");
      lead.textContent = "Want this inside your Chrome toolbar?";
      elements.demoNudgeText.appendChild(lead);
      elements.demoNudgeText.appendChild(
        document.createTextNode(
          ` Lock in your ${proPricing.discountLabel.replace("Save ", "")} off Founding Member rate — ${proPricing.zeroLabel} charged today.`
        )
      );
    }
    if (elements.mobileStickyStrong) {
      elements.mobileStickyStrong.textContent = `Starting at ${starterPricing.displayPrice}/mo`;
    }
    if (elements.mobileStickySub) {
      elements.mobileStickySub.textContent = `${starterPricing.zeroLabel} due today · No card`;
    }
  }

  function isRealGoogleClientConfigured() {
    const id = (STORE_CONFIG.GOOGLE_CLIENT_ID || "").trim();
    return (
      id.length > 0 &&
      !id.startsWith("YOUR_GOOGLE_CLIENT_ID") &&
      id.endsWith(".apps.googleusercontent.com")
    );
  }

  function sanitizePictureUrl(url) {
    if (typeof url !== "string") return "";
    const trimmed = url.trim();
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  }

  function getInitials(name, email) {
    const source = (name || email || "U").trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }

  function renderAvatar(container, user) {
    if (!container) return;
    container.textContent = "";
    const safeUrl = sanitizePictureUrl(user?.picture);
    if (safeUrl) {
      const img = document.createElement("img");
      img.src = safeUrl;
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => {
        container.textContent = getInitials(user?.name, user?.email);
      });
      container.appendChild(img);
    } else {
      container.textContent = getInitials(user?.name, user?.email);
    }
  }

  function setPlanBadge(el, plan) {
    if (!el) return;
    const isPro = plan === "pro";
    el.textContent = isPro ? "Pro" : "Free";
    el.classList.toggle("plan-badge--pro", isPro);
    el.classList.toggle("plan-badge--free", !isPro);
  }

  function setCurrentYear() {
    const year = String(new Date().getFullYear());
    elements.yearSpans.forEach((el) => {
      el.textContent = year;
    });
  }

  function updateOverlayScrollLock() {
    const drawerOpen = drawerRefs && !drawerRefs.drawer.hidden;
    const modalOpen =
      elements.previewModalBackdrop && !elements.previewModalBackdrop.hidden;
    document.body.classList.toggle(
      "has-overlay-open",
      Boolean(drawerOpen || modalOpen)
    );
  }

  /* ========================================================================
     Interactive Simulated Live Demo (#live-demo)
     ======================================================================== */
  function setDemoBadge(badgeEl, variant, text) {
    if (!badgeEl) return;
    badgeEl.className = "popup-badge";
    if (variant === "indexed") badgeEl.classList.add("popup-badge--indexed");
    else if (variant === "not-indexed") badgeEl.classList.add("popup-badge--not-indexed");
    else if (variant === "cached") badgeEl.classList.add("popup-badge--cached");
    else if (variant === "checking") badgeEl.classList.add("popup-badge--checking");
    else badgeEl.classList.add("popup-badge--ready");
    badgeEl.textContent = text;
  }

  function getDemoCheckboxes() {
    if (!elements.demoList) return [];
    return Array.from(elements.demoList.querySelectorAll(".demo-checkbox"));
  }

  function updateDemoCounter() {
    const checkboxes = getDemoCheckboxes();
    const checkedCount = checkboxes.filter((cb) => cb.checked).length;
    if (elements.demoCounter) {
      elements.demoCounter.textContent = `${checkedCount} / ${STORE_CONFIG.maxBatchSize} selected`;
    }
    if (elements.demoCheckBtn && !isDemoRunning) {
      elements.demoCheckBtn.disabled = checkedCount === 0;
      elements.demoCheckBtn.textContent = "Check Indexing";
    }
    if (elements.demoToggleAllBtn && !isDemoRunning) {
      const allChecked =
        checkboxes.length > 0 && checkboxes.every((cb) => cb.checked);
      elements.demoToggleAllBtn.textContent = allChecked ? "Uncheck All" : "Toggle All";
    }
  }

  function clearDemoTimers() {
    demoTimers.forEach((timerId) => window.clearTimeout(timerId));
    demoTimers = [];
  }

  function resetDemoStats() {
    if (elements.demoStatIndexed) elements.demoStatIndexed.textContent = "—";
    if (elements.demoStatNotIndexed) elements.demoStatNotIndexed.textContent = "—";
    if (elements.demoStatCredits) elements.demoStatCredits.textContent = "—";
    if (elements.demoStatSpeed) elements.demoStatSpeed.textContent = "—";
    if (elements.demoNudge) elements.demoNudge.hidden = true;
  }

  function renderDemoList() {
    if (!elements.demoList) return;
    clearDemoTimers();
    isDemoRunning = false;
    elements.demoList.textContent = "";

    DEMO_URLS.forEach((item) => {
      const li = document.createElement("li");
      li.className = "demo-row";
      li.setAttribute("data-demo-row", item.id);

      const label = document.createElement("label");
      label.className = "demo-row-label";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "demo-checkbox";
      checkbox.checked = item.defaultChecked;
      checkbox.setAttribute("data-demo-id", item.id);
      checkbox.addEventListener("change", () => {
        if (isDemoRunning) return;
        updateDemoCounter();
      });

      const urlText = document.createElement("span");
      urlText.className = "demo-url-text";
      urlText.textContent = item.url;
      urlText.title = item.url;

      label.appendChild(checkbox);
      label.appendChild(urlText);

      const badge = document.createElement("span");
      badge.className = "popup-badge popup-badge--ready";
      badge.setAttribute("data-demo-badge", item.id);
      badge.textContent = "Ready";

      li.appendChild(label);
      li.appendChild(badge);
      elements.demoList.appendChild(li);
    });

    if (elements.demoToggleAllBtn) elements.demoToggleAllBtn.disabled = false;
    if (elements.demoResetBtn) elements.demoResetBtn.disabled = false;
    resetDemoStats();
    updateDemoCounter();
  }

  function runDemoBatch() {
    if (!elements.demoList || isDemoRunning) return;
    const selectedItems = getDemoCheckboxes()
      .filter((cb) => cb.checked)
      .map((cb) => DEMO_URLS.find((u) => u.id === cb.getAttribute("data-demo-id")))
      .filter(Boolean);

    if (selectedItems.length === 0) return;

    clearDemoTimers();
    isDemoRunning = true;

    if (elements.demoCheckBtn) {
      elements.demoCheckBtn.disabled = true;
      elements.demoCheckBtn.textContent = "Checking Batch...";
    }
    if (elements.demoToggleAllBtn) elements.demoToggleAllBtn.disabled = true;
    getDemoCheckboxes().forEach((cb) => {
      cb.disabled = true;
    });
    resetDemoStats();

    // Mark selected rows Checking... (amber) and unselected as Ready
    DEMO_URLS.forEach((item) => {
      const row = elements.demoList.querySelector(`[data-demo-row="${item.id}"]`);
      const badge = elements.demoList.querySelector(`[data-demo-badge="${item.id}"]`);
      const isSelected = selectedItems.some((s) => s.id === item.id);
      if (isSelected) {
        if (row) row.classList.add("is-checking");
        setDemoBadge(badge, "checking", "Checking...");
      } else {
        if (row) row.classList.remove("is-checking");
        setDemoBadge(badge, "ready", "Ready");
      }
    });

    const startTime = performance.now();
    let indexedCount = 0;
    let notIndexedCount = 0;
    let creditsUsed = 0;
    let cachedSaved = 0;

    selectedItems.forEach((item, index) => {
      const delayMs = 180 * (index + 1);
      const timerId = window.setTimeout(() => {
        const row = elements.demoList.querySelector(`[data-demo-row="${item.id}"]`);
        const badge = elements.demoList.querySelector(`[data-demo-badge="${item.id}"]`);
        if (row) row.classList.remove("is-checking");
        setDemoBadge(badge, item.result, item.label);

        if (item.result === "indexed") {
          indexedCount += 1;
          creditsUsed += 1;
        } else if (item.result === "cached") {
          indexedCount += 1;
          cachedSaved += 1;
        } else {
          notIndexedCount += 1;
          creditsUsed += 1;
        }

        if (index === selectedItems.length - 1) {
          const elapsedSec = ((performance.now() - startTime) / 1000).toFixed(2);
          if (elements.demoStatIndexed) {
            elements.demoStatIndexed.textContent = String(indexedCount);
          }
          if (elements.demoStatNotIndexed) {
            elements.demoStatNotIndexed.textContent = String(notIndexedCount);
          }
          if (elements.demoStatCredits) {
            elements.demoStatCredits.textContent =
              cachedSaved > 0
                ? `${creditsUsed} cr (${cachedSaved} saved)`
                : `${creditsUsed} cr`;
          }
          if (elements.demoStatSpeed) {
            elements.demoStatSpeed.textContent = `${elapsedSec}s`;
          }
          if (elements.demoNudge) {
            elements.demoNudge.hidden = false;
          }

          isDemoRunning = false;
          getDemoCheckboxes().forEach((cb) => {
            cb.disabled = false;
          });
          if (elements.demoToggleAllBtn) elements.demoToggleAllBtn.disabled = false;
          updateDemoCounter();
        }
      }, delayMs);

      demoTimers.push(timerId);
    });
  }

  function wireLiveDemo() {
    if (!elements.demoList) return;
    renderDemoList();

    if (elements.demoToggleAllBtn) {
      elements.demoToggleAllBtn.addEventListener("click", () => {
        if (isDemoRunning) return;
        const checkboxes = getDemoCheckboxes();
        const shouldCheckAll = checkboxes.some((cb) => !cb.checked);
        checkboxes.forEach((cb) => {
          cb.checked = shouldCheckAll;
        });
        updateDemoCounter();
      });
    }

    if (elements.demoCheckBtn) {
      elements.demoCheckBtn.addEventListener("click", runDemoBatch);
    }

    if (elements.demoResetBtn) {
      elements.demoResetBtn.addEventListener("click", renderDemoList);
    }
  }

  /* ========================================================================
     Session Storage (Safe client-side profile only — no secrets/tokens)
     ======================================================================== */
  function readStoredUser() {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return memoryUser;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      if (typeof parsed.email !== "string" || !parsed.email.trim()) return null;
      return {
        name:
          typeof parsed.name === "string" && parsed.name.trim()
            ? parsed.name.trim().slice(0, 80)
            : parsed.email.split("@")[0],
        email: parsed.email.trim().toLowerCase().slice(0, 254),
        picture: sanitizePictureUrl(parsed.picture),
        plan: parsed.plan === "pro" ? "pro" : "free",
        authMode: parsed.authMode === "google" ? "google" : "demo",
      };
    } catch {
      return memoryUser;
    }
  }

  function saveUser(user) {
    memoryUser = user;
    try {
      if (user) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota or private-mode restrictions safely.
    }
  }

  function decodeGoogleJwtPayload(jwt) {
    // Client-side display decode only.
    // IMPORTANT: Verify ID token signatures server-side before granting real credits.
    if (typeof jwt !== "string") return null;
    const segments = jwt.split(".");
    if (segments.length !== 3) return null;
    const base64 = segments[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );
    const json = decodeURIComponent(
      atob(padded)
        .split("")
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`)
        .join("")
    );
    return JSON.parse(json);
  }

  /* ========================================================================
     Google Identity Services (GIS) Loader (loaded ONLY when configured)
     ======================================================================== */
  function handleGoogleCredential(response) {
    try {
      const payload = decodeGoogleJwtPayload(response?.credential);
      if (!payload || !payload.email) return;

      const user = {
        name:
          typeof payload.name === "string" && payload.name.trim()
            ? payload.name.trim()
            : payload.email.split("@")[0],
        email: String(payload.email).trim().toLowerCase(),
        picture: sanitizePictureUrl(payload.picture),
        plan: "free",
        authMode: "google",
      };

      saveUser(user);
      syncAuthUI();
    } catch {
      // Leave user signed out cleanly if credential parsing fails.
    }
  }

  function initGoogleIdentityServices() {
    if (!isRealGoogleClientConfigured() || gisInitialized) return;
    if (!window.google?.accounts?.id) return;

    window.google.accounts.id.initialize({
      client_id: STORE_CONFIG.GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential,
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    gisInitialized = true;

    if (drawerRefs?.gisMount) {
      drawerRefs.gisMount.textContent = "";
      window.google.accounts.id.renderButton(drawerRefs.gisMount, {
        theme: "outline",
        size: "large",
        shape: "rectangular",
        width: 280,
        text: "signin_with",
      });
    }
  }

  function ensureGoogleScriptLoaded() {
    if (!isRealGoogleClientConfigured()) return;
    if (window.google?.accounts?.id) {
      initGoogleIdentityServices();
      return;
    }
    if (gisScriptRequested) return;
    gisScriptRequested = true;

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.addEventListener("load", initGoogleIdentityServices);
    document.head.appendChild(script);
  }

  /* ========================================================================
     Right-Side Account Drawer (built with safe DOM APIs)
     ======================================================================== */
  function createCloseIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const l1 = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l1.setAttribute("x1", "18");
    l1.setAttribute("y1", "6");
    l1.setAttribute("x2", "6");
    l1.setAttribute("y2", "18");

    const l2 = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l2.setAttribute("x1", "6");
    l2.setAttribute("y1", "6");
    l2.setAttribute("x2", "18");
    l2.setAttribute("y2", "18");

    svg.appendChild(l1);
    svg.appendChild(l2);
    return svg;
  }

  function buildAccountDrawer() {
    if (drawerRefs) return drawerRefs;

    const backdrop = document.createElement("div");
    backdrop.id = "account-drawer-backdrop";
    backdrop.className = "drawer-backdrop";
    backdrop.hidden = true;

    const drawer = document.createElement("aside");
    drawer.id = "account-drawer";
    drawer.className = "account-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-labelledby", "account-drawer-title");
    drawer.hidden = true;

    const header = document.createElement("div");
    header.className = "drawer-header";

    const title = document.createElement("h2");
    title.id = "account-drawer-title";
    title.textContent = "Account";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.id = "account-drawer-close";
    closeBtn.className = "icon-close-btn";
    closeBtn.setAttribute("aria-label", "Close account panel");
    closeBtn.appendChild(createCloseIcon());

    header.appendChild(title);
    header.appendChild(closeBtn);

    const body = document.createElement("div");
    body.className = "drawer-body";

    const signedOutView = document.createElement("div");
    signedOutView.id = "drawer-signed-out-view";
    signedOutView.className = "drawer-section";

    const signedOutIntro = document.createElement("p");
    signedOutIntro.className = "drawer-note";
    signedOutIntro.textContent = `Sign in with Google to link your ${STORE_CONFIG.extensionName} Chrome extension, track URL credits, and pre-fill checkout.`;

    const gisMount = document.createElement("div");
    gisMount.id = "gis-button-mount";
    gisMount.className = "gis-button-mount";

    const demoNote = document.createElement("p");
    demoNote.id = "drawer-oauth-demo-note";
    demoNote.className = "drawer-note drawer-note--demo";
    demoNote.textContent =
      "Demo Preview Mode is active because GOOGLE_CLIENT_ID is still a placeholder in app.js. You can test the signed-in UI right now without live OAuth credentials.";

    const demoSignInBtn = document.createElement("button");
    demoSignInBtn.type = "button";
    demoSignInBtn.id = "demo-google-signin-btn";
    demoSignInBtn.className = "btn btn--primary btn--block";
    demoSignInBtn.textContent = "Continue with Demo Account";

    const configHintBtn = document.createElement("button");
    configHintBtn.type = "button";
    configHintBtn.id = "drawer-upgrade-preview-out";
    configHintBtn.className = "btn btn--secondary btn--block";
    configHintBtn.textContent = "View Credit Plans";

    signedOutView.appendChild(signedOutIntro);
    signedOutView.appendChild(gisMount);
    signedOutView.appendChild(demoNote);
    signedOutView.appendChild(demoSignInBtn);
    signedOutView.appendChild(configHintBtn);

    const signedInView = document.createElement("div");
    signedInView.id = "drawer-signed-in-view";
    signedInView.className = "drawer-section";

    const profileCard = document.createElement("div");
    profileCard.className = "drawer-profile-card";

    const avatar = document.createElement("div");
    avatar.id = "drawer-account-avatar";
    avatar.className = "account-avatar account-avatar--lg";
    avatar.setAttribute("aria-hidden", "true");

    const info = document.createElement("div");
    info.className = "drawer-profile-info";

    const nameEl = document.createElement("p");
    nameEl.id = "drawer-account-name";
    nameEl.className = "drawer-profile-name";

    const emailEl = document.createElement("p");
    emailEl.id = "drawer-account-email";
    emailEl.className = "drawer-profile-email";

    const badgeRow = document.createElement("div");
    badgeRow.className = "drawer-badge-row";

    const planBadge = document.createElement("span");
    planBadge.id = "drawer-plan-badge";
    planBadge.className = "plan-badge plan-badge--free";

    const modeChip = document.createElement("span");
    modeChip.id = "drawer-mode-chip";
    modeChip.className = "drawer-mode-chip";

    badgeRow.appendChild(planBadge);
    badgeRow.appendChild(modeChip);

    info.appendChild(nameEl);
    info.appendChild(emailEl);
    info.appendChild(badgeRow);

    profileCard.appendChild(avatar);
    profileCard.appendChild(info);

    const demoSwitchSection = document.createElement("div");
    demoSwitchSection.id = "drawer-demo-switcher";
    demoSwitchSection.className = "drawer-section";

    const switchLabel = document.createElement("p");
    switchLabel.className = "drawer-section-title";
    switchLabel.textContent = "Preview Plan Badge (Demo Mode)";

    const segment = document.createElement("div");
    segment.className = "drawer-segment";
    segment.setAttribute("role", "group");
    segment.setAttribute("aria-label", "Preview account badge state");

    const freeBtn = document.createElement("button");
    freeBtn.type = "button";
    freeBtn.id = "demo-plan-free-btn";
    freeBtn.textContent = "Free Badge";

    const proBtn = document.createElement("button");
    proBtn.type = "button";
    proBtn.id = "demo-plan-pro-btn";
    proBtn.textContent = "Pro Badge";

    segment.appendChild(freeBtn);
    segment.appendChild(proBtn);
    demoSwitchSection.appendChild(switchLabel);
    demoSwitchSection.appendChild(segment);

    const statusSummary = document.createElement("p");
    statusSummary.id = "drawer-plan-summary";
    statusSummary.className = "drawer-note";

    signedInView.appendChild(profileCard);
    signedInView.appendChild(demoSwitchSection);
    signedInView.appendChild(statusSummary);

    body.appendChild(signedOutView);
    body.appendChild(signedInView);

    const footer = document.createElement("div");
    footer.id = "drawer-signed-in-footer";
    footer.className = "drawer-footer";

    const upgradeBtn = document.createElement("button");
    upgradeBtn.type = "button";
    upgradeBtn.id = "drawer-upgrade-btn";
    upgradeBtn.className = "btn btn--primary btn--block";
    upgradeBtn.textContent = "Upgrade Credits";

    const signOutBtn = document.createElement("button");
    signOutBtn.type = "button";
    signOutBtn.id = "sign-out-btn";
    signOutBtn.className = "btn btn--secondary btn--block";
    signOutBtn.textContent = "Sign out";

    footer.appendChild(upgradeBtn);
    footer.appendChild(signOutBtn);

    drawer.appendChild(header);
    drawer.appendChild(body);
    drawer.appendChild(footer);

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    closeBtn.addEventListener("click", closeAccountDrawer);
    backdrop.addEventListener("click", closeAccountDrawer);

    demoSignInBtn.addEventListener("click", () => {
      saveUser({ ...DEMO_USER });
      syncAuthUI();
    });

    configHintBtn.addEventListener("click", () => {
      closeAccountDrawer();
      const pricingEl = document.getElementById("pricing");
      if (pricingEl) {
        pricingEl.scrollIntoView({ behavior: "smooth" });
      } else {
        window.location.href = "index.html#pricing";
      }
    });

    freeBtn.addEventListener("click", () => {
      const current = readStoredUser();
      if (!current || current.authMode !== "demo") return;
      saveUser({ ...current, plan: "free" });
      syncAuthUI();
    });

    proBtn.addEventListener("click", () => {
      const current = readStoredUser();
      if (!current || current.authMode !== "demo") return;
      saveUser({ ...current, plan: "pro" });
      syncAuthUI();
    });

    upgradeBtn.addEventListener("click", () => {
      closeAccountDrawer();
      if (elements.previewModalBackdrop) {
        handlePlanSelection("pro");
      } else {
        window.location.href = "index.html#pricing";
      }
    });

    signOutBtn.addEventListener("click", () => {
      const current = readStoredUser();
      saveUser(null);
      if (
        current?.authMode === "google" &&
        window.google?.accounts?.id?.disableAutoSelect
      ) {
        window.google.accounts.id.disableAutoSelect();
      }
      syncAuthUI();
    });

    drawerRefs = {
      backdrop,
      drawer,
      closeBtn,
      title,
      signedOutView,
      signedInView,
      gisMount,
      demoNote,
      demoSignInBtn,
      avatar,
      nameEl,
      emailEl,
      planBadge,
      modeChip,
      demoSwitchSection,
      freeBtn,
      proBtn,
      statusSummary,
      footer,
      upgradeBtn,
      signOutBtn,
    };

    return drawerRefs;
  }

  function openAccountDrawer() {
    const refs = buildAccountDrawer();
    lastFocusedElement = document.activeElement;
    syncAuthUI();

    refs.backdrop.hidden = false;
    refs.drawer.hidden = false;
    updateOverlayScrollLock();

    window.requestAnimationFrame(() => {
      refs.backdrop.classList.add("is-open");
      refs.drawer.classList.add("is-open");
      refs.closeBtn.focus();
    });

    if (isRealGoogleClientConfigured()) {
      ensureGoogleScriptLoaded();
      initGoogleIdentityServices();
    }
  }

  function closeAccountDrawer() {
    if (!drawerRefs || drawerRefs.drawer.hidden) return;
    drawerRefs.backdrop.classList.remove("is-open");
    drawerRefs.drawer.classList.remove("is-open");

    window.setTimeout(() => {
      if (!drawerRefs) return;
      drawerRefs.backdrop.hidden = true;
      drawerRefs.drawer.hidden = true;
      updateOverlayScrollLock();
      if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
        lastFocusedElement.focus();
      }
    }, 200);
  }

  function syncAuthUI() {
    const user = readStoredUser();
    const isSignedIn = Boolean(user);
    const hasRealGoogle = isRealGoogleClientConfigured();

    if (elements.signInBtn) elements.signInBtn.hidden = isSignedIn;
    if (elements.accountTrigger) elements.accountTrigger.hidden = !isSignedIn;

    if (isSignedIn) {
      renderAvatar(elements.headerAvatar, user);
      if (elements.headerName) {
        elements.headerName.textContent = user.name.split(" ")[0] || user.name;
      }
      setPlanBadge(elements.headerPlanBadge, user.plan);

      if (
        elements.waitlistEmailInput &&
        !elements.waitlistEmailInput.value.trim()
      ) {
        elements.waitlistEmailInput.value = user.email;
      }
    }

    if (drawerRefs) {
      drawerRefs.title.textContent = isSignedIn ? "Your Account" : "Sign in";
      drawerRefs.signedOutView.hidden = isSignedIn;
      drawerRefs.signedInView.hidden = !isSignedIn;
      drawerRefs.footer.hidden = !isSignedIn;

      drawerRefs.gisMount.hidden = !hasRealGoogle;
      drawerRefs.demoNote.hidden = hasRealGoogle || !STORE_CONFIG.enableDemoAuth;
      drawerRefs.demoSignInBtn.hidden = !STORE_CONFIG.enableDemoAuth;

      if (!hasRealGoogle && !STORE_CONFIG.enableDemoAuth) {
        drawerRefs.demoNote.hidden = false;
        drawerRefs.demoNote.textContent =
          "Set STORE_CONFIG.GOOGLE_CLIENT_ID in app.js (or enable enableDemoAuth) to activate Google Sign-In.";
      }

      if (isSignedIn) {
        renderAvatar(drawerRefs.avatar, user);
        drawerRefs.nameEl.textContent = user.name;
        drawerRefs.emailEl.textContent = user.email;
        setPlanBadge(drawerRefs.planBadge, user.plan);

        const isDemo = user.authMode === "demo";
        drawerRefs.modeChip.textContent = isDemo ? "Demo Preview" : "Google";
        drawerRefs.demoSwitchSection.hidden = !isDemo;
        drawerRefs.freeBtn.setAttribute("aria-pressed", String(user.plan === "free"));
        drawerRefs.proBtn.setAttribute("aria-pressed", String(user.plan === "pro"));

        drawerRefs.upgradeBtn.hidden = user.plan === "pro";
        drawerRefs.statusSummary.textContent =
          user.plan === "pro"
            ? `${STORE_CONFIG.extensionName} Pro badge active for this preview session (2,500 URL checks / month).`
            : STORE_CONFIG.paymentsEnabled && !isStaticPreviewHost()
              ? "Free tier active. Choose a credit plan to run more monthly URL checks."
              : "Free tier active. Reserve a Founding rate risk-free — click Upgrade Credits to preview plans.";
      }
    }
  }

  /* ========================================================================
     Payments Coming Soon / Checkout Preview Modal
     ======================================================================== */
  function openComingSoonModal(planId) {
    if (!elements.previewModalBackdrop) return;
    const plan = getPlan(planId);
    const pricing = getPlanPricing(plan.id);
    selectedPlanId = plan.id;
    lastFocusedElement = document.activeElement;

    if (elements.modalZeroNote) {
      elements.modalZeroNote.textContent = `${pricing.zeroLabel} charged today · Lock your launch discount risk-free`;
    }
    if (elements.modalZeroPerk) {
      elements.modalZeroPerk.textContent = `✓ ${pricing.zeroLabel} due today — no card or payment required`;
    }
    if (elements.modalPlanName) {
      elements.modalPlanName.textContent = `${STORE_CONFIG.extensionName} — ${plan.name}`;
    }
    if (elements.modalPlanSub) {
      const bonusPart =
        plan.bonusCredits > 0
          ? ` + ${plan.bonusCredits.toLocaleString("en-IN")} bonus`
          : "";
      elements.modalPlanSub.textContent = `${plan.credits.toLocaleString("en-IN")} checks / mo${bonusPart} · Smart caching`;
    }
    if (elements.modalPlanPrice) {
      elements.modalPlanPrice.textContent = `${pricing.displayPrice} ${plan.periodLabel}`;
    }
    if (elements.modalPlanRegular) {
      elements.modalPlanRegular.textContent = `${pricing.regularPrice} ${plan.periodLabel} (${pricing.discountLabel})`;
    }
    if (elements.modalPlanBonus) {
      elements.modalPlanBonus.textContent =
        plan.bonusCredits > 0
          ? `✓ Includes +${plan.bonusCredits.toLocaleString("en-IN")} bonus launch credits free`
          : `✓ Priority Batch 1 Chrome Web Store invite included`;
    }

    const user = readStoredUser();
    if (
      elements.waitlistEmailInput &&
      user?.email &&
      !elements.waitlistEmailInput.value.trim()
    ) {
      elements.waitlistEmailInput.value = user.email;
    }

    if (elements.waitlistFeedback) {
      elements.waitlistFeedback.hidden = true;
      elements.waitlistFeedback.classList.remove("waitlist-feedback--error");
    }

    elements.previewModalBackdrop.hidden = false;
    updateOverlayScrollLock();

    window.requestAnimationFrame(() => {
      elements.previewModalBackdrop.classList.add("is-open");
      if (elements.previewModalClose) {
        elements.previewModalClose.focus();
      }
    });
  }

  function closeComingSoonModal() {
    if (!elements.previewModalBackdrop || elements.previewModalBackdrop.hidden) {
      return;
    }
    elements.previewModalBackdrop.classList.remove("is-open");

    window.setTimeout(() => {
      if (!elements.previewModalBackdrop) return;
      elements.previewModalBackdrop.hidden = true;
      updateOverlayScrollLock();
      if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
        lastFocusedElement.focus();
      }
    }, 180);
  }

  function handleWaitlistSubmit(event) {
    event.preventDefault();
    if (!elements.waitlistEmailInput || !elements.waitlistFeedback) return;

    const email = elements.waitlistEmailInput.value.trim().toLowerCase();
    if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
      elements.waitlistFeedback.textContent =
        "Please enter a valid email address so we can lock in your Founding rate.";
      elements.waitlistFeedback.classList.add("waitlist-feedback--error");
      elements.waitlistFeedback.hidden = false;
      elements.waitlistEmailInput.focus();
      return;
    }

    const plan = getPlan(selectedPlanId);
    const pricing = getPlanPricing(plan.id);
    try {
      window.localStorage.setItem(
        WAITLIST_STORAGE_KEY,
        JSON.stringify({
          email,
          planId: plan.id,
          currency: activeCurrency,
          rate: pricing.displayPrice,
        })
      );
    } catch {
      // Safe fallback when storage is unavailable.
    }

    elements.waitlistFeedback.classList.remove("waitlist-feedback--error");
    elements.waitlistFeedback.textContent = `Spot reserved (preview)! ${email} is saved locally to lock ${plan.name} at ${pricing.displayPrice} ${plan.periodLabel} instead of ${pricing.regularPrice}. ${pricing.zeroLabel} charged today — email ${STORE_CONFIG.supportEmail} for direct Batch 1 beta access.`;
    elements.waitlistFeedback.hidden = false;
  }

  /* ========================================================================
     Plan Selection Handler (Paused Preview Mode OR Future Live Razorpay)
     ======================================================================== */
  function hideBanners() {
    if (elements.pricingErrorBanner) elements.pricingErrorBanner.hidden = true;
    if (elements.pricingInfoBanner) elements.pricingInfoBanner.hidden = true;
  }

  function showError(title, message) {
    if (elements.pricingInfoBanner) elements.pricingInfoBanner.hidden = true;
    if (!elements.pricingErrorBanner) return;
    if (elements.pricingErrorTitle) elements.pricingErrorTitle.textContent = title;
    if (elements.pricingErrorMessage) elements.pricingErrorMessage.textContent = message;
    elements.pricingErrorBanner.hidden = false;
  }

  function showInfo(message) {
    if (elements.pricingErrorBanner) elements.pricingErrorBanner.hidden = true;
    if (!elements.pricingInfoBanner) return;
    if (elements.pricingInfoMessage) elements.pricingInfoMessage.textContent = message;
    elements.pricingInfoBanner.hidden = false;
  }

  async function fetchJson(path, options = {}) {
    const response = await fetch(`${STORE_CONFIG.apiBase}${path}`, {
      headers: { Accept: "application/json", ...(options.headers || {}) },
      ...options,
    });
    let data = null;
    const ct = response.headers.get("Content-Type") || "";
    if (ct.toLowerCase().includes("application/json")) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      const serverMessage =
        data && typeof data.error === "string" ? data.error : null;
      throw new Error(serverMessage || `Request failed with status ${response.status}.`);
    }
    return data;
  }

  async function handlePlanSelection(planId) {
    hideBanners();
    const plan = getPlan(planId);
    selectedPlanId = plan.id;

    // Static previews (like GitHub Pages) cannot run Cloudflare Pages Functions.
    if (!STORE_CONFIG.paymentsEnabled || isStaticPreviewHost()) {
      openComingSoonModal(plan.id);
      return;
    }

    if (isProcessing) return;

    const user = readStoredUser();
    const email = user?.email || "";

    try {
      isProcessing = true;
      if (!cachedKeyId) {
        try {
          const cfg = await fetchJson("/api/config", { method: "GET" });
          cachedKeyId = cfg && typeof cfg.keyId === "string" ? cfg.keyId.trim() : null;
        } catch {
          // Secrets not configured yet or running on a plain static server:
          // fall back cleanly to the zero-risk Founding Member Reservation modal.
          isProcessing = false;
          openComingSoonModal(plan.id);
          return;
        }
      }

      if (!cachedKeyId) {
        isProcessing = false;
        openComingSoonModal(plan.id);
        return;
      }

      if (typeof window.Razorpay !== "function") {
        isProcessing = false;
        showError(
          "Checkout script blocked",
          "Could not load Razorpay Checkout. Please disable any ad blocker and reload."
        );
        return;
      }

      const order = await fetchJson("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          currency: activeCurrency,
          ...(email ? { email } : {}),
        }),
      });

      const rzp = new window.Razorpay({
        key: cachedKeyId,
        amount: order.amount,
        currency: order.currency,
        name: STORE_CONFIG.brandName,
        description: `${plan.name} — ${plan.credits.toLocaleString("en-IN")} URL checks / month`,
        order_id: order.orderId,
        prefill: email ? { email } : {},
        theme: { color: STORE_CONFIG.themeColor },
        modal: {
          ondismiss: () => {
            isProcessing = false;
            showInfo("Checkout was closed before payment completed. You were not charged.");
          },
        },
        handler: async (razorpayResponse) => {
          try {
            const verification = await fetchJson("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: razorpayResponse.razorpay_order_id,
                razorpay_payment_id: razorpayResponse.razorpay_payment_id,
                razorpay_signature: razorpayResponse.razorpay_signature,
                ...(email ? { email } : {}),
              }),
            });
            isProcessing = false;
            if (elements.successPanel) {
              if (elements.successPaymentId) {
                elements.successPaymentId.textContent = verification.paymentId || "";
              }
              if (elements.successOrderId) {
                elements.successOrderId.textContent = verification.orderId || "";
              }
              if (elements.successEmailNote) {
                elements.successEmailNote.textContent = `Save your Payment ID above. For activation help, contact ${STORE_CONFIG.supportEmail}.`;
              }
              elements.successPanel.hidden = false;
            }
          } catch (err) {
            isProcessing = false;
            showError(
              "Verification pending",
              err.message || `Could not verify payment. Contact ${STORE_CONFIG.supportEmail}.`
            );
          }
        },
      });
      rzp.on("payment.failed", (evt) => {
        isProcessing = false;
        showError(
          "Payment failed",
          evt?.error?.description || "The payment could not be completed. Please try again."
        );
      });
      rzp.open();
    } catch (err) {
      isProcessing = false;
      showError("Unable to start checkout", err.message || "Please try again shortly.");
    }
  }

  /* ========================================================================
     Copy Buttons & Init
     ======================================================================== */
  function wireCopyButtons() {
    elements.copyButtons.forEach((button) => {
      button.addEventListener("click", async () => {
        const directValue = button.getAttribute("data-copy-value");
        const targetId = button.getAttribute("data-copy-target");
        const targetEl = targetId ? document.getElementById(targetId) : null;
        const text = directValue || (targetEl ? targetEl.textContent.trim() : "");
        if (!text) return;

        const originalLabel = button.textContent;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            const temp = document.createElement("textarea");
            temp.value = text;
            temp.setAttribute("readonly", "");
            temp.style.position = "absolute";
            temp.style.left = "-9999px";
            document.body.appendChild(temp);
            temp.select();
            document.execCommand("copy");
            document.body.removeChild(temp);
          }
          button.textContent = "Copied";
          window.setTimeout(() => {
            button.textContent = originalLabel;
          }, 1600);
        } catch {
          button.textContent = "Copy failed";
          window.setTimeout(() => {
            button.textContent = originalLabel;
          }, 1600);
        }
      });
    });
  }

  function wireMobileStickyCta() {
    if (!elements.mobileStickyCta) return;
    const heroEl = document.querySelector(".hero");
    if (!heroEl) return;

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          elements.mobileStickyCta.classList.toggle(
            "is-visible",
            !entry.isIntersecting
          );
        },
        { threshold: 0.1 }
      );
      observer.observe(heroEl);
    } else {
      window.addEventListener("scroll", () => {
        elements.mobileStickyCta.classList.toggle(
          "is-visible",
          window.scrollY > heroEl.offsetHeight * 0.75
        );
      });
    }
  }

  function init() {
    setCurrentYear();
    wireCopyButtons();
    wireLiveDemo();
    wireMobileStickyCta();
    applyCurrency(activeCurrency);
    syncAuthUI();

    if (isRealGoogleClientConfigured()) {
      ensureGoogleScriptLoaded();
    }

    if (elements.signInBtn) {
      elements.signInBtn.addEventListener("click", openAccountDrawer);
    }
    if (elements.accountTrigger) {
      elements.accountTrigger.addEventListener("click", openAccountDrawer);
    }

    elements.currencyButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        applyCurrency(btn.getAttribute("data-currency-btn"));
      });
    });

    elements.planButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        handlePlanSelection(btn.getAttribute("data-select-plan"));
      });
    });

    if (elements.previewModalClose) {
      elements.previewModalClose.addEventListener("click", closeComingSoonModal);
    }
    if (elements.previewModalDoneBtn) {
      elements.previewModalDoneBtn.addEventListener("click", closeComingSoonModal);
    }
    if (elements.previewModalBackdrop) {
      elements.previewModalBackdrop.addEventListener("click", (event) => {
        if (event.target === elements.previewModalBackdrop) {
          closeComingSoonModal();
        }
      });
    }
    if (elements.waitlistForm) {
      elements.waitlistForm.addEventListener("submit", handleWaitlistSubmit);
    }

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (elements.previewModalBackdrop && !elements.previewModalBackdrop.hidden) {
        closeComingSoonModal();
      } else if (drawerRefs && !drawerRefs.drawer.hidden) {
        closeAccountDrawer();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
