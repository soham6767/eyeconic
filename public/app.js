(() => {
  const { categories, mensCollectionCategory, mensSubcategories = [], products, policies, navItems = [], bundleVibes = [] } = window.EYECONIC_DATA;
  const CART_STORAGE_KEY = "eyeconic_cart_v1";
  const WISHLIST_STORAGE_KEY = "eyeconic_wishlist_v1";
  const ORDERS_STORAGE_KEY = "eyeconic_orders_v1";
  const COUPON_STORAGE_KEY = "eyeconic_coupon_v1";
  const ADMIN_SESSION_STORAGE_KEY = "eyeconic_admin_session_v1";
  const SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";
  const SUPABASE_KEY = "sb_publishable_J5416kZxGoNm542sBRSBzw_u9yHXa7f";
  const STORE_COUPONS = [
    { code: "EYE10", minExclusive: 499, discountPercent: 10, label: "10% OFF on orders above ₹499" },
    { code: "EYE15", minExclusive: 799, discountPercent: 15, label: "15% OFF on orders above ₹799" }
  ];
  const BESTSELLERS_SLUGS = [
    "star-promise-necklace",
    "red-stone-promise-ring",
    "lily-charm-bracelet",
    "silver-dolphin-pendant",
    "honeybee-promise-necklace",
    "star-double-layer-stainless-steel-bracelet",
    "new-y2k-adjustable-ring-e",
    "pink-teardrop-dainty-hanging-hoop",
    "white-clover-dainty-hanging-hoop",
    "y2k-bow-earring",
    "rhinestone-bracelet-pink-stone",
    "angel-heart-y2k-pendant"
  ];

  const appMain = document.getElementById("app-main");
  let categoriesSwiper = null;

  // --- Helpers ---
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeJsonParseLocal(rawText, fallback) {
    if (!rawText || typeof rawText !== "string") return fallback;
    try {
      return JSON.parse(rawText, (key, value) => {
        if (key === "__proto__" || key === "constructor" || key === "prototype") {
          return undefined;
        }
        return value;
      });
    } catch {
      return fallback;
    }
  }

  function sanitizeTelHref(phone) {
    return String(phone || "").replace(/[^0-9+\-\s()]/g, "").slice(0, 25);
  }

  function isValidUuid(val) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(val || "").trim());
  }

  function parseJwtPayload(token) {
    try {
      const parts = String(token || "").split(".");
      if (parts.length !== 3) return null;
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "===".slice((base64.length + 3) % 4);
      return safeJsonParseLocal(atob(padded), null);
    } catch {
      return null;
    }
  }

  function formatINR(num) {
    return Number(num).toFixed(2);
  }

  function loadAppliedCoupon() {
    return (localStorage.getItem(COUPON_STORAGE_KEY) || "").trim().toUpperCase();
  }

  function saveAppliedCoupon(code) {
    if (code) {
      localStorage.setItem(COUPON_STORAGE_KEY, code.trim().toUpperCase());
    } else {
      localStorage.removeItem(COUPON_STORAGE_KEY);
    }
  }

  function hasCompleteBundleInCart(cartItems) {
    if (!Array.isArray(cartItems) || cartItems.length === 0 || bundleVibes.length === 0) return false;
    const slugSet = new Set(cartItems.filter((it) => it && it.qty >= 1).map((it) => (it.product ? it.product.slug : it.slug)));
    return bundleVibes.some((b) => Array.isArray(b.slugs) && b.slugs.length === 3 && b.slugs.every((s) => slugSet.has(s)));
  }

  function getCartDiscountSummary(subtotal, manualCode = loadAppliedCoupon(), cartItems = null) {
    let autoDiscountPercent = 0;
    let activeCode = "";
    let tierReason = "";
    const bundleMatched = hasCompleteBundleInCart(cartItems || loadCart());

    if (subtotal > 799) {
      autoDiscountPercent = 15;
      activeCode = "EYE15";
      tierReason = "Direct 15% OFF (Above ₹799)";
    } else if (subtotal > 499) {
      autoDiscountPercent = 10;
      activeCode = "EYE10";
      tierReason = "Direct 10% OFF (Above ₹499)";
    } else if (bundleMatched) {
      autoDiscountPercent = 10;
      activeCode = "BUNDLE10";
      tierReason = "Curated 3-Piece Bundle Savings (10% OFF)";
    }

    const matchedManual = STORE_COUPONS.find((c) => c.code === manualCode && subtotal > c.minExclusive);
    const discountPercent = matchedManual ? Math.max(autoDiscountPercent, matchedManual.discountPercent) : autoDiscountPercent;
    const effectiveCode = matchedManual && matchedManual.discountPercent >= autoDiscountPercent ? matchedManual.code : activeCode;
    const discountAmount = discountPercent > 0 ? Number(((subtotal * discountPercent) / 100).toFixed(2)) : 0;
    const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

    return {
      subtotal,
      discountPercent,
      discountAmount,
      finalTotal,
      effectiveCode,
      tierReason,
      bundleMatched,
      isAutoApplied: discountPercent > 0 && (!matchedManual || matchedManual.code === activeCode)
    };
  }

  // --- Rate-Limited Track Order Proxy & Supabase Admin Helpers ---
  async function supabaseTrackOrder(orderId, contact, mode = "email") {
    const res = await fetch("/.netlify/functions/track-order", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ orderId, contact, mode })
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data && data.found ? data.order : null;
  }

  function loadAdminSession() {
    localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    try {
      const raw = safeJsonParseLocal(sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY), null);
      if (raw && typeof raw.access_token === "string") {
        const claims = parseJwtPayload(raw.access_token);
        const isNotExpired = claims && typeof claims.exp === "number" && claims.exp * 1000 > Date.now() + 10000;
        if (isNotExpired) {
          return raw;
        }
      }
    } catch {}
    sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    return null;
  }

  function saveAdminSession(session) {
    localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    if (!session || !session.access_token) {
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      return;
    }
    const claims = parseJwtPayload(session.access_token);
    const expiresAt =
      claims && typeof claims.exp === "number"
        ? claims.exp * 1000
        : session.expires_in
          ? Date.now() + (session.expires_in - 60) * 1000
          : Date.now() + 3500 * 1000;
    sessionStorage.setItem(
      ADMIN_SESSION_STORAGE_KEY,
      JSON.stringify({
        access_token: session.access_token,
        expires_at: expiresAt
      })
    );
  }

  async function supabaseAdminSignIn(email, password) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY
      },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || data.message || "Invalid email or password");
    }
    saveAdminSession(data);
    return data;
  }

  async function supabaseAdminSignOut(accessToken) {
    saveAdminSession(null);
    if (!accessToken) return;
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${accessToken}`
        }
      });
    } catch {}
  }

  async function supabaseAdminFetchOrders(accessToken) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/orders?select=*&order=created_at.desc`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (res.status === 401) {
      saveAdminSession(null);
      throw new Error("Session expired. Please sign in again.");
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || "Could not load orders");
    }
    return Array.isArray(data) ? data : [];
  }

  async function supabaseAdminUpdateOrder(accessToken, rowId, patch) {
    if (!isValidUuid(rowId)) {
      throw new Error("Invalid order identifier");
    }
    const allowedPatch = {
      status: String(patch.status || "").trim().slice(0, 140),
      tracking_note: String(patch.tracking_note || "").trim().slice(0, 200)
    };
    const res = await fetch(`${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(rowId)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${accessToken}`,
        Prefer: "return=minimal"
      },
      body: JSON.stringify(allowedPatch)
    });
    if (!res.ok) {
      let msg = `Update failed (${res.status})`;
      try {
        const err = await res.json();
        if (err && err.message) msg = err.message;
      } catch {}
      throw new Error(msg);
    }
    return true;
  }

  async function supabaseAdminDeleteOrder(accessToken, rowId) {
    if (!isValidUuid(rowId)) {
      throw new Error("Invalid order identifier");
    }
    const res = await fetch(`${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(rowId)}`, {
      method: "DELETE",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${accessToken}`,
        Prefer: "return=minimal"
      }
    });
    if (!res.ok) {
      let msg = `Delete failed (${res.status})`;
      try {
        const err = await res.json();
        if (err && err.message) msg = err.message;
      } catch {}
      throw new Error(msg);
    }
    return true;
  }

  function loadWishlist() {
    const parsed = safeJsonParseLocal(localStorage.getItem(WISHLIST_STORAGE_KEY), []);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((slug) => typeof slug === "string" && getProductBySlug(slug));
  }

  function saveWishlist(list) {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(list));
    updateWishlistBadges();
  }

  function isWishlisted(slug) {
    return loadWishlist().includes(slug);
  }

  function toggleWishlist(slug) {
    const product = getProductBySlug(slug);
    if (!product) return false;
    const list = loadWishlist();
    const exists = list.includes(slug);
    const next = exists ? list.filter((s) => s !== slug) : [slug, ...list];
    saveWishlist(next);
    showToast(exists ? `Removed "${product.name}" from wishlist` : `Saved "${product.name}" to wishlist`);
    return !exists;
  }

  function updateWishlistBadges() {
    const count = loadWishlist().length;
    document.querySelectorAll("[data-wishlist-badge]").forEach((el) => {
      el.textContent = count;
      if (count > 0) {
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    });
  }

  function renderSharedNavigation() {
    const desktopNav = document.getElementById("desktopSecondaryNav");
    const mobileNav = document.getElementById("mobileDrawerNav");
    const footerCats = document.getElementById("footerCategoriesList");

    if (desktopNav && navItems.length > 0) {
      desktopNav.innerHTML = navItems
        .map(
          (item) => `
            <a href="${escapeHtml(item.href)}" data-link data-nav-key="${escapeHtml(item.key)}" class="relative px-3.5 py-1.5 rounded-full text-[13px] font-ibm-plex-sans tracking-wide text-[#471D1F] hover:text-[#32191D] hover:bg-[#EEE2D4]/75 transition-all whitespace-nowrap">
              <span>${escapeHtml(item.label)}</span>
            </a>
          `
        )
        .join("");
    }

    if (mobileNav && navItems.length > 0) {
      mobileNav.innerHTML = navItems
        .map(
          (item) => `
            <a href="${escapeHtml(item.href)}" data-link data-mobile-nav-key="${escapeHtml(item.key)}" class="relative pb-2 text-muted hover:text-foreground flex items-center gap-2">
              ${item.key === "bestsellers" ? '<i class="fas fa-star text-primary text-xs"></i>' : ""}
              <span>${escapeHtml(item.label)}</span>
              <span class="mobile-nav-bar hidden absolute left-0 bottom-0 w-10 h-[2px] bg-primary"></span>
            </a>
          `
        )
        .join("");
    }

    if (footerCats) {
      const footerSlugs = ["rings", "necklaces", "bracelets", "earrings", "jewellery-box", "under-99"];
      const items = [
        ...footerSlugs.map((slug) => getCategoryBySlug(slug)).filter(Boolean).map((c) => ({
          label: c.name,
          href: `/products?category=${encodeURIComponent(c.slug)}`
        })),
        { label: "Men's Collection", href: "/products?category=mens-accessories" }
      ];
      footerCats.innerHTML = items
        .map((it) => `<li><a href="${escapeHtml(it.href)}" data-link class="hover:text-[#EEE2D4] transition-colors">${escapeHtml(it.label)}</a></li>`)
        .join("");
    }
  }

  function getCategoryBySlug(slug) {
    if (slug === "bestsellers") {
      const heroProd = getProductBySlug("star-promise-necklace") || products[0];
      return {
        slug: "bestsellers",
        name: "Best Selling",
        subtitle: "Customer-favorite rings, necklaces, bracelets & men's picks from Eyeconic",
        image: heroProd ? heroProd.image : ""
      };
    }
    if (mensCollectionCategory && slug === mensCollectionCategory.slug) {
      return mensCollectionCategory;
    }
    const mensSub = mensSubcategories.find((c) => c.slug === slug);
    if (mensSub) {
      return mensSub;
    }
    return categories.find((c) => c.slug === slug) || null;
  }

  function getProductBySlug(slug) {
    return products.find((p) => p.slug === slug) || null;
  }

  function showToast(msg) {
    const toast = document.getElementById("toastNotice");
    const toastMsg = document.getElementById("toastMessage");
    toastMsg.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 2600);
  }

  // --- Cart Storage ---
  function loadCart() {
    const parsed = safeJsonParseLocal(localStorage.getItem(CART_STORAGE_KEY), []);
    if (!Array.isArray(parsed)) return [];
    const cleaned = [];
    for (const item of parsed) {
      if (!item || typeof item.slug !== "string") continue;
      const product = getProductBySlug(item.slug);
      if (!product || !product.inStock) continue;
      const qtyNum = Math.floor(Number(item.qty));
      if (!Number.isFinite(qtyNum) || qtyNum < 1) continue;
      const maxQty = Math.max(1, product.qty || 10);
      cleaned.push({ slug: product.slug, qty: Math.min(maxQty, qtyNum) });
    }
    return cleaned;
  }

  function saveCart(cart) {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    updateCartBadges();
  }

  function getCartCount() {
    return loadCart().reduce((sum, item) => sum + item.qty, 0);
  }

  function updateCartBadges() {
    const count = getCartCount();
    document.querySelectorAll("[data-cart-badge]").forEach((el) => {
      el.textContent = count;
      if (count > 0) {
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    });
  }

  function addToCart(slug, qty = 1) {
    const product = getProductBySlug(slug);
    const addQty = Math.floor(Number(qty));
    if (!product || !product.inStock || !Number.isFinite(addQty) || addQty < 1) return;
    const cart = loadCart();
    const existing = cart.find((item) => item.slug === slug);
    const maxQty = Math.max(1, product.qty || 10);
    if (existing) {
      existing.qty = Math.min(maxQty, existing.qty + addQty);
    } else {
      cart.push({ slug, qty: Math.min(maxQty, addQty) });
    }
    saveCart(cart);
    showToast(`Added "${product.name}" to cart`);
  }

  function setCartQty(slug, qty) {
    const product = getProductBySlug(slug);
    const nextQty = Math.floor(Number(qty));
    let cart = loadCart();
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      cart = cart.filter((i) => i.slug !== slug);
    } else {
      const maxQty = product ? Math.max(1, product.qty || 10) : 10;
      cart = cart.map((i) => (i.slug === slug ? { ...i, qty: Math.min(maxQty, nextQty) } : i));
    }
    saveCart(cart);
  }

  function removeFromCart(slug) {
    const cart = loadCart().filter((i) => i.slug !== slug);
    saveCart(cart);
  }

  // --- Navigation & Active State ---
  function navigateTo(url) {
    if (url.startsWith("http")) {
      window.location.href = url;
      return;
    }
    window.history.pushState({}, "", url);
    renderRoute();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function setActiveNav(key) {
    document.querySelectorAll("[data-nav-key]").forEach((el) => {
      if (el.dataset.navKey === key) {
        el.classList.remove("text-[#471D1F]", "hover:bg-[#EEE2D4]/70");
        el.classList.add("font-semibold", "bg-[#471D1F]", "text-[#EEE2D4]", "shadow-sm");
      } else {
        el.classList.remove("font-semibold", "bg-[#471D1F]", "text-[#EEE2D4]", "shadow-sm");
        el.classList.add("text-[#471D1F]", "hover:bg-[#EEE2D4]/70");
      }
    });
    document.querySelectorAll("[data-mobile-nav-key]").forEach((el) => {
      const bar = el.querySelector(".mobile-nav-bar");
      if (el.dataset.mobileNavKey === key) {
        el.classList.add("font-semibold", "text-[#471D1F]");
        if (bar) bar.classList.remove("hidden");
      } else {
        el.classList.remove("font-semibold", "text-[#471D1F]");
        if (bar) bar.classList.add("hidden");
      }
    });
  }

  // --- Product Card Component ---
  function renderProductCard(product) {
    const hasDiscount = product.originalPrice && product.originalPrice > product.price;
    const discountBadge = hasDiscount
      ? `<span class="bg-[#471D1F] text-[#EEE2D4] text-[9px] lg:text-[10px] font-ibm-plex-sans font-semibold tracking-wider uppercase px-2 py-1 rounded-full shadow-sm">${product.discountPercent}% OFF</span>`
      : "";
    const newBadge = product.isNew
      ? `<span class="bg-[#32191D] text-[#D7C6B4] text-[9px] lg:text-[10px] font-ibm-plex-sans font-semibold tracking-wider uppercase px-2 py-1 rounded-full shadow-sm">NEW</span>`
      : "";
    const saved = isWishlisted(product.slug);

    const priceOrStockHtml = product.inStock
      ? `<div class="flex items-center justify-between gap-2 w-full" data-product-price-row>
           <div class="flex items-center gap-2 flex-wrap">
             <span class="product-price-current font-inter font-semibold text-[13px] text-[#32191D]">₹<span>${formatINR(product.price)}</span></span>
             ${hasDiscount ? `<span class="product-price-original text-[12px] line-through font-urbanist font-normal text-[#6E534F]">₹${formatINR(product.originalPrice)}</span>` : ""}
           </div>
           <button type="button" data-quick-add="${escapeHtml(product.slug)}" aria-label="Quick add ${escapeHtml(product.name)} to cart" class="w-8 h-8 rounded-full bg-[#D7C6B4] border border-[#B09D8F] text-[#471D1F] hover:bg-[#471D1F] hover:text-[#EEE2D4] hover:border-[#471D1F] flex items-center justify-center transition-colors shrink-0 cursor-pointer" title="Add to cart">
             <i class="fas fa-shopping-bag text-[11px]"></i>
           </button>
         </div>`
      : `<div class="flex items-center justify-between w-full" data-product-out-of-stock>
           <span class="font-ibm-plex-sans font-semibold text-[11px] tracking-wider uppercase px-2 py-0.5 rounded bg-[#471D1F]/10 text-[#471D1F]">OUT OF STOCK</span>
         </div>`;

    return `
      <a href="/products/${encodeURIComponent(product.slug)}" data-link class="product-card block group rounded-xl border border-[#B09D8F]/55">
        <div class="relative overflow-hidden bg-[#E4D5C5]">
          <div class="relative w-full aspect-[3/4] overflow-hidden product-image-container img-shimmer">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" class="product-image absolute inset-0 w-full h-full object-cover">
          </div>
          <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 max-w-[calc(100%-3rem)] font-ibm-plex-sans font-semibold" data-product-badges>
            ${newBadge}${discountBadge}
          </div>
          <button type="button" data-wishlist-toggle="${escapeHtml(product.slug)}" aria-label="Save ${escapeHtml(product.name)} to wishlist" class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#EEE2D4]/90 border border-[#B09D8F]/60 flex items-center justify-center text-[#471D1F] hover:bg-[#EEE2D4] shadow-sm cursor-pointer transition-colors">
            <i class="${saved ? "fas text-red-600" : "far"} fa-heart text-xs"></i>
          </button>
        </div>
        <div class="pt-3 px-3 pb-3.5 lg:pt-3.5 lg:px-3.5 lg:pb-4 flex flex-col bg-[#EEE2D4]">
          <h3 class="font-ibm-plex-sans font-medium text-[#32191D] text-[13.5px] lg:text-[14px] mb-1.5 leading-snug line-clamp-1 group-hover:text-[#471D1F] transition-colors">${escapeHtml(product.name)}</h3>
          <div class="mt-auto min-h-[1.75rem] flex items-center">
            ${priceOrStockHtml}
          </div>
        </div>
      </a>
    `;
  }

  // --- Homepage View ---
  function renderHome() {
    document.title = "Eyeconic";
    setActiveNav("home");

    const desktopSlides = categories
      .map(
        (cat) => `
          <div class="swiper-slide">
            <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block relative rounded-2xl border border-[#B09D8F]/45 overflow-hidden shadow-[0_14px_34px_rgba(30,14,17,0.34)] hover:shadow-[0_22px_48px_rgba(30,14,17,0.5)] transition-all duration-300 h-[440px] img-shimmer">
              <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
              <div class="absolute inset-x-0 bottom-0 min-h-[200px] flex flex-col justify-end items-center text-center px-5 pb-6" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.82) 45%, rgba(71, 29, 31, 0.35) 75%, transparent 100%);">
                <h3 class="text-[#EEE2D4] text-[20px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(cat.name)}</h3>
                ${cat.subtitle ? `<p class="text-[#D7C6B4]/90 text-[13px] font-ibm-plex-sans font-normal mt-1 line-clamp-2">${escapeHtml(cat.subtitle)}</p>` : ""}
                <span class="mt-3 inline-flex items-center gap-1.5 text-[11px] font-ibm-plex-sans uppercase tracking-[0.18em] text-[#D7C6B4] opacity-85 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">Explore <i class="fas fa-arrow-right text-[9px]"></i></span>
              </div>
            </a>
          </div>
        `
      )
      .join("");

    const mobileCards = categories
      .map(
        (cat) => `
          <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block w-full relative rounded-xl border border-[#B09D8F]/45 overflow-hidden aspect-[3/4] shadow-[0_10px_24px_rgba(30,14,17,0.28)] img-shimmer">
            <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
            <div class="absolute inset-x-0 bottom-0 min-h-[115px] flex flex-col justify-end items-center text-center px-3 pb-4" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.78) 48%, rgba(71, 29, 31, 0.35) 78%, transparent 100%);">
              <h3 class="text-[#EEE2D4] text-[15px] sm:text-[18px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(cat.name)}</h3>
            </div>
          </a>
        `
      )
      .join("");

    const mensCount = products.filter((p) => p.categories.includes("mens-accessories")).length;
    const mensShowcaseCards = mensSubcategories
      .map((sub) => {
        const subCount = products.filter((p) => p.categories.includes(sub.slug)).length;
        return `
          <a href="/products?category=${encodeURIComponent(sub.slug)}" data-link class="group block relative rounded-2xl border border-[#B09D8F]/45 overflow-hidden aspect-[3/4] shadow-[0_12px_30px_rgba(30,14,17,0.34)] hover:shadow-[0_20px_44px_rgba(30,14,17,0.48)] transition-all duration-300 img-shimmer">
            <img src="${escapeHtml(sub.image)}" alt="${escapeHtml(sub.fullName || sub.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
            <div class="absolute inset-x-0 bottom-0 min-h-[160px] flex flex-col justify-end items-center text-center px-4 pb-5" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.95) 0%, rgba(71, 29, 31, 0.8) 50%, rgba(71, 29, 31, 0.25) 80%, transparent 100%);">
              <h3 class="text-[#EEE2D4] text-[16px] sm:text-[19px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(sub.fullName || sub.name)}</h3>
              <p class="text-[#D7C6B4]/90 text-[11px] sm:text-[12px] font-ibm-plex-sans mt-1 line-clamp-2 hidden sm:block">${escapeHtml(sub.subtitle || "")}</p>
              <span class="mt-2 inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-ibm-plex-sans uppercase tracking-[0.16em] text-[#D7C6B4]">
                ${subCount} Pieces <i class="fas fa-arrow-right text-[9px]"></i>
              </span>
            </div>
          </a>
        `;
      })
      .join("");

    let activeBundle = bundleVibes[0] || {
      id: "minimal",
      label: "Everyday Minimal",
      slugs: ["star-promise-necklace", "red-stone-promise-ring", "lily-charm-bracelet"]
    };

    function getBundleProducts(bundle) {
      return bundle.slugs
        .map((slug, idx) => getProductBySlug(slug) || products[idx])
        .filter(Boolean);
    }

    function getBundlePricing(bundle) {
      const items = getBundleProducts(bundle);
      const subtotal = items.reduce((sum, item) => sum + item.price, 0);
      const bundleCartShape = items.map((item) => ({ slug: item.slug, qty: 1 }));
      const discount = getCartDiscountSummary(subtotal, "", bundleCartShape);
      return { items, subtotal, discount };
    }

    function renderBundleCardsHtml(bundle) {
      const items = getBundleProducts(bundle);
      return items
        .map(
          (item) => `
            <a href="/products/${encodeURIComponent(item.slug)}" data-link class="group block rounded-xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-[0_12px_28px_rgba(30,14,17,0.3)] hover:-translate-y-1.5 transition-all duration-300">
              <div class="aspect-[3/4] overflow-hidden bg-[#E4D5C5] img-shimmer">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
              </div>
              <div class="p-2.5 sm:p-3.5 text-center bg-[#EEE2D4]">
                <p class="text-[11px] sm:text-[13px] font-ibm-plex-sans font-medium text-[#32191D] truncate">${escapeHtml(item.name)}</p>
                <p class="text-[11px] sm:text-[13px] font-inter font-semibold text-[#471D1F] mt-0.5">₹${item.price}</p>
              </div>
            </a>
          `
        )
        .join("");
    }

    const initialBundlePricing = getBundlePricing(activeBundle);
    const bundleTabsHtml = bundleVibes
      .map((bundle, idx) => {
        const isActive = idx === 0;
        return `<button type="button" data-bundle-vibe="${bundle.id}" class="px-3.5 py-1.5 rounded-full text-xs font-ibm-plex-sans transition-all cursor-pointer ${isActive ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/40 hover:bg-[#EEE2D4]/20 hover:text-[#EEE2D4]"}">${escapeHtml(bundle.label)}</button>`;
      })
      .join("");
    const initialBundleButtonText =
      initialBundlePricing.discount.discountPercent > 0
        ? `Add 3-Piece Bundle (₹${formatINR(initialBundlePricing.discount.finalTotal)} · ${initialBundlePricing.discount.discountPercent}% OFF)`
        : `Add 3-Piece Bundle (₹${initialBundlePricing.subtotal})`;
    const initialBundleNote =
      initialBundlePricing.discount.discountPercent > 0
        ? `Bundle Savings: ${initialBundlePricing.discount.discountPercent}% OFF (${initialBundlePricing.discount.effectiveCode})`
        : "Complete 3-piece curated look";

    const sparkleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-4 h-4 sm:w-5 sm:h-5 text-[#D7C6B4] shrink-0" aria-hidden="true"><path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"/></svg>`;
    const offerRunwayGroupHtml = `
      <div class="offer-marquee-group gap-8 sm:gap-12 pr-8 sm:pr-12">
        <button type="button" data-copy-coupon="EYE10" class="group inline-flex items-center gap-3 sm:gap-4 cursor-pointer text-left">
          ${sparkleSvg}
          <span class="font-urbanist font-semibold text-[18px] sm:text-[22px] md:text-[26px] tracking-[-0.01em] text-[#EEE2D4]">
            BUY ABOVE ₹499 <span class="font-editorial italic font-semibold text-[#D7C6B4] mx-1">Get Direct 10% OFF</span>
          </span>
          <span class="px-3 py-1 rounded-full bg-[#EEE2D4]/15 group-hover:bg-[#EEE2D4] text-[#EEE2D4] group-hover:text-[#32191D] border border-[#B09D8F]/55 text-xs font-mono font-bold tracking-widest transition-colors">
            EYE10
          </span>
        </button>

        <button type="button" data-copy-coupon="EYE15" class="group inline-flex items-center gap-3 sm:gap-4 cursor-pointer text-left">
          ${sparkleSvg}
          <span class="font-urbanist font-semibold text-[18px] sm:text-[22px] md:text-[26px] tracking-[-0.01em] text-[#EEE2D4]">
            BUY ABOVE ₹799 <span class="font-editorial italic font-semibold text-[#D7C6B4] mx-1">Get Direct 15% OFF</span>
          </span>
          <span class="px-3 py-1 rounded-full bg-[#EEE2D4] group-hover:bg-[#D7C6B4] text-[#32191D] border border-[#B09D8F]/60 text-xs font-mono font-bold tracking-widest shadow-sm transition-colors">
            EYE15
          </span>
        </button>

        <a href="/products" data-link class="inline-flex items-center gap-3 hover:opacity-85 transition-opacity">
          ${sparkleSvg}
          <span class="font-urbanist font-medium text-[17px] sm:text-[21px] md:text-[24px] text-[#D7C6B4]">
            FREE SHIPPING PAN-INDIA <span class="font-editorial italic text-[#EEE2D4] ml-1">Via India Post</span>
          </span>
        </a>
      </div>
    `;

    const heroHighlightProduct = getProductBySlug("star-promise-necklace") || products[0];

    appMain.innerHTML = `
      <!-- Big Flowing Marketing Offer Runway Marquee -->
      <section class="offer-marquee-wrap relative overflow-hidden bg-gradient-to-r from-[#32191D] via-[#3F1A1D] to-[#32191D] border-b border-[#B09D8F]/35 py-4 sm:py-5 shadow-[0_10px_28px_rgba(30,14,17,0.28)]">
        <div class="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-20 bg-gradient-to-r from-[#32191D] to-transparent z-10"></div>
        <div class="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-20 bg-gradient-to-l from-[#32191D] to-transparent z-10"></div>
        <div class="offer-marquee-track items-center whitespace-nowrap">
          ${offerRunwayGroupHtml}
          ${offerRunwayGroupHtml}
        </div>
      </section>

      <!-- Compact Editorial Hero Banner -->
      <section class="bg-gradient-to-br from-[#32191D] via-[#471D1F] to-[#2C1417] border-b border-[#B09D8F]/25 py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div class="lg:col-span-7 text-center lg:text-left space-y-4">
              <span class="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#EEE2D4]/10 border border-[#B09D8F]/40 text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#D7C6B4]">
                Anti-Tarnish Everyday Jewels · Starting ₹45
              </span>
              <h1 class="font-urbanist font-semibold text-[34px] sm:text-[44px] lg:text-[52px] text-[#EEE2D4] tracking-[-0.025em] leading-[1.08]">
                Delicate Sparkle, <span class="font-editorial italic font-semibold text-[#D7C6B4]">Unmistakably Eyeconic.</span>
              </h1>
              <p class="font-ibm-plex-sans text-sm sm:text-[15px] text-[#D7C6B4]/90 max-w-xl mx-auto lg:mx-0">
                Curated promise rings, tulip bracelets, dainty earrings &amp; stainless steel pieces with FREE shipping across India.
              </p>
              <div class="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <a href="/products?category=bestsellers" data-link class="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#EEE2D4] hover:bg-[#D7C6B4] text-[#32191D] text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider shadow-md transition-colors">
                  <span>Shop Bestsellers</span>
                  <i class="fas fa-arrow-right text-[10px]"></i>
                </a>
                <a href="/products?category=under-99" data-link class="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-transparent border border-[#B09D8F]/65 hover:bg-[#EEE2D4]/15 text-[#EEE2D4] text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider transition-colors">
                  <span>Explore Under ₹99</span>
                </a>
              </div>
            </div>
            <div class="hidden lg:grid lg:col-span-5 grid-cols-2 gap-4 items-center">
              <a href="/products/${encodeURIComponent(heroHighlightProduct.slug)}" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-xl aspect-[3/4] img-shimmer">
                <img src="${escapeHtml(heroHighlightProduct.image)}" alt="${escapeHtml(heroHighlightProduct.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
              </a>
              <div class="space-y-4">
                <a href="/products?category=rings" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-lg aspect-square img-shimmer">
                  <img src="${escapeHtml(categories[3].image)}" alt="Promise & Tulip Rings" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
                </a>
                <a href="/products?category=bracelets" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-lg aspect-square img-shimmer">
                  <img src="${escapeHtml(categories[1].image)}" alt="Tulip Bracelets" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="bg-background py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="flex flex-col lg:flex-row lg:items-end justify-between mb-6 md:mb-8 gap-2">
            <div class="text-center lg:text-left">
              <span class="inline-block text-[11px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#D7C6B4] mb-1">Curated Collections</span>
              <h2 class="font-urbanist font-medium text-[26px] md:text-[36px] xl:text-[40px] text-[#EEE2D4] tracking-[-0.02em] leading-tight">
                Featured <span class="font-editorial italic font-semibold text-[#D7C6B4]">Categories</span>
              </h2>
            </div>
            <a href="/products" data-link class="hidden lg:inline-flex items-center gap-2 text-xs font-ibm-plex-sans uppercase tracking-[0.16em] text-[#D7C6B4] hover:text-[#FFFFFF] border-b border-[#B09D8F]/50 pb-1 transition-colors">
              <span>Browse All Jewellery</span>
              <i class="fas fa-arrow-right text-[10px]"></i>
            </a>
          </div>

          <!-- Desktop Swiper Carousel -->
          <div class="hidden lg:block relative">
            <div class="swiper categories-carousel">
              <div class="swiper-wrapper">
                ${desktopSlides}
              </div>
            </div>
            <button type="button" aria-label="Previous categories" class="categories-carousel-prev absolute left-0 top-1/2 -translate-y-1/2 -translate-x-5 z-10 w-12 h-12 rounded-full bg-surface border border-border shadow-lg flex items-center justify-center text-foreground hover:text-primary cursor-pointer">
              <i class="fas fa-chevron-left text-sm"></i>
            </button>
            <button type="button" aria-label="Next categories" class="categories-carousel-next absolute right-0 top-1/2 -translate-y-1/2 translate-x-5 z-10 w-12 h-12 rounded-full bg-surface border border-border shadow-lg flex items-center justify-center text-foreground hover:text-primary cursor-pointer">
              <i class="fas fa-chevron-right text-sm"></i>
            </button>
          </div>

          <!-- Mobile & Tablet 2-Column Grid (tight spacing between columns) -->
          <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:hidden">
            ${mobileCards}
          </div>
        </div>
      </section>

      <!-- Men's Collection Showcase (4 Balanced Sub-Type Cards) -->
      <section class="bg-background py-8 md:py-12 border-t border-[#B09D8F]/20">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="flex flex-col lg:flex-row lg:items-end justify-between mb-6 md:mb-8 gap-2">
            <div class="text-center lg:text-left">
              <span class="inline-block text-[11px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#D7C6B4] mb-1">Signature Edit</span>
              <h2 class="font-urbanist font-medium text-[26px] md:text-[36px] xl:text-[40px] text-[#EEE2D4] tracking-[-0.02em] leading-tight">
                Men's <span class="font-editorial italic font-semibold text-[#D7C6B4]">Collection</span>
              </h2>
            </div>
            <a href="/products?category=mens-accessories" data-link class="inline-flex items-center justify-center lg:justify-start gap-2 text-xs font-ibm-plex-sans uppercase tracking-[0.16em] text-[#D7C6B4] hover:text-[#EEE2D4] border-b border-[#B09D8F]/50 pb-1 self-center lg:self-auto transition-colors">
              <span>Explore All ${mensCount} Men's Pieces</span>
              <i class="fas fa-arrow-right text-[10px]"></i>
            </a>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            ${mensShowcaseCards}
          </div>
        </div>
      </section>

      <!-- Curated 3-Piece Bundles Section (Below Men's Collection) -->
      <section class="bg-background py-8 md:py-12 border-t border-[#B09D8F]/20">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="flex flex-col lg:flex-row lg:items-end justify-between mb-6 md:mb-8 gap-3">
            <div class="text-center lg:text-left">
              <span class="inline-block text-[11px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#D7C6B4] mb-1">Complete The Look</span>
              <h2 class="font-urbanist font-medium text-[26px] md:text-[36px] xl:text-[40px] text-[#EEE2D4] tracking-[-0.02em] leading-tight">
                Curated <span class="font-editorial italic font-semibold text-[#D7C6B4]">3-Piece Bundles</span>
              </h2>
            </div>
            <a href="/products?category=bestsellers" data-link class="inline-flex items-center justify-center lg:justify-start gap-2 text-xs font-ibm-plex-sans uppercase tracking-[0.16em] text-[#D7C6B4] hover:text-[#EEE2D4] border-b border-[#B09D8F]/50 pb-1 self-center lg:self-auto transition-colors">
              <span>Shop Best Selling</span>
              <i class="fas fa-arrow-right text-[10px]"></i>
            </a>
          </div>

          <div class="rounded-2xl border border-[#B09D8F]/35 bg-gradient-to-br from-[#32191D] via-[#471D1F] to-[#32191D] p-5 sm:p-7 lg:p-8 shadow-[0_18px_45px_rgba(30,14,17,0.35)]">
            <div class="flex flex-wrap items-center justify-center lg:justify-between gap-3 mb-6">
              <div class="flex flex-wrap items-center justify-center gap-2" id="bundleVibeTabs">
                ${bundleTabsHtml}
              </div>
              <span class="text-xs font-ibm-plex-sans text-[#D7C6B4]" id="bundleOfferNote">${escapeHtml(initialBundleNote)}</span>
            </div>

            <div id="bundleCardsGrid" class="grid grid-cols-3 gap-2.5 sm:gap-5 max-w-4xl mx-auto">
              ${renderBundleCardsHtml(activeBundle)}
            </div>

            <div class="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl sm:rounded-full border border-[#B09D8F]/35 bg-[#32191D]/80 px-5 py-3 max-w-4xl mx-auto">
              <div class="text-center sm:text-left">
                <p class="text-xs sm:text-[13px] font-ibm-plex-sans text-[#EEE2D4] font-medium" id="bundleTitleText">${escapeHtml(activeBundle.label)} · 3 Matching Pieces</p>
                <p class="text-[11px] font-ibm-plex-sans text-[#D7C6B4]">Includes 10% Curated Bundle Savings · 15% OFF above ₹799</p>
              </div>
              <button type="button" id="bundleAddStackBtn" class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#EEE2D4] hover:bg-[#D7C6B4] text-[#32191D] text-xs font-ibm-plex-sans font-semibold tracking-wide shadow-md transition-all cursor-pointer w-full sm:w-auto">
                <i class="fas fa-shopping-bag text-[11px]"></i>
                <span id="bundleAddStackLabel">${escapeHtml(initialBundleButtonText)}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    `;

    const bundleVibeTabsEl = document.getElementById("bundleVibeTabs");
    const bundleCardsGridEl = document.getElementById("bundleCardsGrid");
    const bundleTitleTextEl = document.getElementById("bundleTitleText");
    const bundleOfferNoteEl = document.getElementById("bundleOfferNote");
    const bundleAddStackBtn = document.getElementById("bundleAddStackBtn");
    const bundleAddStackLabel = document.getElementById("bundleAddStackLabel");

    function formatBundleActionText(pricing) {
      return pricing.discount.discountPercent > 0
        ? `Add 3-Piece Bundle (₹${formatINR(pricing.discount.finalTotal)} · ${pricing.discount.discountPercent}% OFF)`
        : `Add 3-Piece Bundle (₹${pricing.subtotal})`;
    }

    if (bundleVibeTabsEl && bundleCardsGridEl) {
      bundleVibeTabsEl.querySelectorAll("[data-bundle-vibe]").forEach((tabBtn) => {
        tabBtn.addEventListener("click", () => {
          const nextBundle = bundleVibes.find((b) => b.id === tabBtn.dataset.bundleVibe);
          if (!nextBundle || nextBundle.id === activeBundle.id) return;
          activeBundle = nextBundle;

          bundleVibeTabsEl.querySelectorAll("[data-bundle-vibe]").forEach((btn) => {
            const selected = btn.dataset.bundleVibe === activeBundle.id;
            btn.className = `px-3.5 py-1.5 rounded-full text-xs font-ibm-plex-sans transition-all cursor-pointer ${selected ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/40 hover:bg-[#EEE2D4]/20 hover:text-[#EEE2D4]"}`;
          });

          bundleCardsGridEl.innerHTML = renderBundleCardsHtml(activeBundle);
          const pricing = getBundlePricing(activeBundle);
          if (bundleTitleTextEl) bundleTitleTextEl.textContent = `${activeBundle.label} · 3 Matching Pieces`;
          if (bundleOfferNoteEl) {
            bundleOfferNoteEl.textContent =
              pricing.discount.discountPercent > 0
                ? `Bundle Savings: ${pricing.discount.discountPercent}% OFF (${pricing.discount.effectiveCode})`
                : "Complete 3-piece curated look";
          }
          if (bundleAddStackLabel) bundleAddStackLabel.textContent = formatBundleActionText(pricing);
        });
      });
    }

    if (bundleAddStackBtn) {
      bundleAddStackBtn.addEventListener("click", () => {
        const items = getBundleProducts(activeBundle);
        let added = 0;
        items.forEach((item) => {
          if (item && item.inStock) {
            addToCart(item.slug, 1);
            added += 1;
          }
        });
        if (added > 0) {
          showToast(`Added ${added}-piece ${activeBundle.label} bundle to cart`);
          if (bundleAddStackLabel) bundleAddStackLabel.textContent = `Added ${added} Pieces ✓`;
          setTimeout(() => {
            if (bundleAddStackLabel && document.body.contains(bundleAddStackLabel)) {
              bundleAddStackLabel.textContent = formatBundleActionText(getBundlePricing(activeBundle));
            }
          }, 1500);
        } else {
          showToast("Some items in this bundle are currently out of stock");
        }
      });
    }

    if (categoriesSwiper) {
      categoriesSwiper.destroy(true, true);
      categoriesSwiper = null;
    }

    appMain.querySelectorAll("[data-copy-coupon]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const code = btn.dataset.copyCoupon;
        saveAppliedCoupon(code);
        try {
          if (navigator.clipboard) await navigator.clipboard.writeText(code);
        } catch {}
        showToast(`Coupon ${code} saved — auto-applies when eligible in cart`);
      });
    });

    if (window.Swiper) {
      categoriesSwiper = new window.Swiper(".categories-carousel", {
        slidesPerView: 3.6,
        spaceBetween: 16,
        navigation: {
          nextEl: ".categories-carousel-next",
          prevEl: ".categories-carousel-prev"
        },
        breakpoints: {
          1024: { slidesPerView: 3.3, spaceBetween: 14 },
          1280: { slidesPerView: 3.6, spaceBetween: 16 }
        }
      });
    }
  }

  // --- Products Listing View ---
  function renderProductsListing(searchParams) {
    const categorySlug = searchParams.get("category") || "";
    const query = (searchParams.get("q") || "").trim();
    const category = getCategoryBySlug(categorySlug);

    const isMensSubcategory = mensSubcategories.some((sub) => sub.slug === categorySlug);
    const isMensView = (categorySlug === "mens-accessories" || isMensSubcategory) && !query;

    let titleText = "All Products";
    let subtitleText = "";
    if (query) {
      titleText = `Search: "${query}"`;
      subtitleText = "Matching jewelry and accessories from Eyeconic";
    } else if (category) {
      titleText = category.fullName || category.name;
      subtitleText = category.subtitle || "";
    }

    document.title = `${titleText} | Eyeconic`;

    if (categorySlug === "bestsellers") setActiveNav("bestsellers");
    else if (categorySlug === "rings") setActiveNav("rings");
    else if (categorySlug === "necklaces") setActiveNav("necklaces");
    else if (categorySlug === "bracelets" || categorySlug === "bracelets-1") setActiveNav("bracelets");
    else if (categorySlug === "earrings") setActiveNav("earrings");
    else if (categorySlug === "jewellery-box") setActiveNav("jewellery-box");
    else if (categorySlug === "mens-accessories" || isMensSubcategory) setActiveNav("mens-accessories");
    else setActiveNav("");

    const state = {
      inStockOnly: false,
      newArrivalsOnly: false,
      priceRange: "all",
      sortBy: "newest"
    };

    function getFilteredProducts() {
      let list = products.slice();

      if (categorySlug === "bestsellers") {
        list = list.filter((p) => BESTSELLERS_SLUGS.includes(p.slug));
      } else if (categorySlug) {
        list = list.filter((p) => p.categories.includes(categorySlug));
      }
      if (query) {
        const lower = query.toLowerCase();
        list = list.filter((p) => p.name.toLowerCase().includes(lower));
      }
      if (state.inStockOnly) {
        list = list.filter((p) => p.inStock);
      }
      if (state.newArrivalsOnly) {
        list = list.filter((p) => p.isNew);
      }
      if (state.priceRange === "under-99") {
        list = list.filter((p) => p.price <= 99);
      } else if (state.priceRange === "100-299") {
        list = list.filter((p) => p.price >= 100 && p.price <= 299);
      } else if (state.priceRange === "300-plus") {
        list = list.filter((p) => p.price >= 300);
      }

      switch (state.sortBy) {
        case "oldest":
          list.sort((a, b) => b.orderIndex - a.orderIndex);
          break;
        case "price-asc":
          list.sort((a, b) => a.price - b.price);
          break;
        case "price-desc":
          list.sort((a, b) => b.price - a.price);
          break;
        case "name-asc":
          list.sort((a, b) => a.name.localeCompare(b.name));
          break;
        case "name-desc":
          list.sort((a, b) => b.name.localeCompare(a.name));
          break;
        default:
          if (categorySlug === "bestsellers") {
            list.sort((a, b) => BESTSELLERS_SLUGS.indexOf(a.slug) - BESTSELLERS_SLUGS.indexOf(b.slug));
          } else {
            list.sort((a, b) => a.orderIndex - b.orderIndex);
          }
          break;
      }
      return list;
    }

    const mensTotalCount = products.filter((p) => p.categories.includes("mens-accessories")).length;
    const chipSource = isMensView
      ? [
          { slug: "mens-accessories", label: `All Men's (${mensTotalCount})` },
          ...mensSubcategories.map((sub) => ({
            slug: sub.slug,
            label: `${sub.name} (${products.filter((p) => p.categories.includes(sub.slug)).length})`
          })),
          { slug: "", label: "All Store" }
        ]
      : [
          { slug: "", label: "All" },
          { slug: "bestsellers", label: "Best Selling" },
          { slug: "under-99", label: "Under 99/-" },
          { slug: "rings", label: "Rings" },
          { slug: "necklaces", label: "Necklaces" },
          { slug: "bracelets", label: "Tulip Bracelets" },
          { slug: "earrings", label: "Earrings" },
          { slug: "jewellery-box", label: "Jewellery Box" },
          { slug: "mens-accessories", label: "Men's Collection" }
        ];
    const quickFilterChips = chipSource
      .map((chip) => {
        const isActive = chip.slug === categorySlug && !query;
        const href = chip.slug ? `/products?category=${encodeURIComponent(chip.slug)}` : "/products";
        return `<a href="${href}" data-link class="px-3.5 py-1.5 rounded-full text-xs font-ibm-plex-sans transition-all ${isActive ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/35 hover:bg-[#EEE2D4]/20"}">${escapeHtml(chip.label)}</a>`;
      })
      .join("");

    const mensSubcategoryShowcase = isMensView
      ? `
        <div class="mb-8 md:mb-10">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 class="font-urbanist font-medium text-[18px] md:text-[22px] text-[#EEE2D4]">
              Browse Men's <span class="font-editorial italic font-semibold text-[#D7C6B4]">Sub-Types</span>
            </h2>
            ${isMensSubcategory ? `<a href="/products?category=mens-accessories" data-link class="text-xs font-ibm-plex-sans text-[#D7C6B4] hover:underline">View All ${mensTotalCount} Men's Pieces &rarr;</a>` : ""}
          </div>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            ${mensSubcategories
              .map((sub) => {
                const subCount = products.filter((p) => p.categories.includes(sub.slug)).length;
                const isSelected = categorySlug === sub.slug;
                return `
                  <a href="/products?category=${encodeURIComponent(sub.slug)}" data-link class="group relative rounded-xl overflow-hidden aspect-[4/3] sm:aspect-[16/10] border transition-all duration-300 ${isSelected ? "border-[#B09D8F] ring-2 ring-[#B09D8F]/70 shadow-[0_12px_30px_rgba(30,14,17,0.45)]" : "border-[#B09D8F]/35 hover:border-[#B09D8F]/80 shadow-[0_8px_22px_rgba(30,14,17,0.3)]"}">
                    <img src="${escapeHtml(sub.image)}" alt="${escapeHtml(sub.fullName || sub.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
                    <div class="absolute inset-0 flex flex-col justify-end p-3.5 sm:p-4" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.72) 55%, rgba(71, 29, 31, 0.2) 100%);">
                      <div class="flex items-end justify-between gap-2">
                        <div>
                          <h3 class="text-[#EEE2D4] text-[15px] sm:text-[17px] font-ibm-plex-sans font-semibold leading-tight">${escapeHtml(sub.name)}</h3>
                          <span class="text-[11px] font-ibm-plex-sans text-[#D7C6B4]">${subCount} ${subCount === 1 ? "Piece" : "Pieces"}</span>
                        </div>
                        <span class="w-7 h-7 rounded-full flex items-center justify-center ${isSelected ? "bg-[#EEE2D4] text-[#32191D]" : "bg-[#EEE2D4]/15 text-[#EEE2D4] group-hover:bg-[#EEE2D4] group-hover:text-[#32191D]"} transition-colors">
                          <i class="fas fa-arrow-right text-[10px]"></i>
                        </span>
                      </div>
                    </div>
                  </a>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    const bannerImage = category ? category.image : categories[2].image;

    appMain.innerHTML = `
      <section class="bg-background py-6 md:py-10">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <!-- Luxury Category Showcase Header -->
          <div class="relative rounded-2xl border border-[#B09D8F]/35 bg-gradient-to-r from-[#32191D] via-[#471D1F] to-[#471D1F] px-6 py-8 md:py-10 mb-8 md:mb-10 overflow-hidden shadow-[0_18px_45px_rgba(30,14,17,0.38)]">
            <img src="${escapeHtml(bannerImage)}" alt="${escapeHtml(titleText)}" class="absolute right-0 top-0 h-full w-1/2 object-cover opacity-20 mix-blend-luminosity pointer-events-none">
            <div class="relative z-10 text-center max-w-2xl mx-auto">
              <span class="inline-block text-[10px] font-ibm-plex-sans uppercase tracking-[0.24em] text-[#D7C6B4] mb-2">Eyeconic Collection</span>
              <h1 class="font-editorial italic font-semibold text-[34px] md:text-[46px] text-[#EEE2D4] tracking-[-0.01em] leading-tight">${escapeHtml(titleText)}</h1>
              ${subtitleText ? `<p class="font-ibm-plex-sans text-[13.5px] md:text-[15px] text-[#D7C6B4]/90 mt-2">${escapeHtml(subtitleText)}</p>` : ""}
              <div class="flex flex-wrap items-center justify-center gap-2 mt-5">
                ${quickFilterChips}
              </div>
            </div>
          </div>
          ${mensSubcategoryShowcase}

          <div class="flex flex-col lg:flex-row gap-8 items-start">
            <!-- Mobile Filter Button -->
            <div class="w-full flex items-center justify-between lg:hidden mb-2">
              <button id="toggleMobileFilters" class="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm font-ibm-plex-sans bg-surface text-foreground">
                <i class="fas fa-sliders-h text-xs"></i> Filter
              </button>
              <span id="mobileResultCount" class="text-xs font-ibm-plex-sans text-[#D7C6B4]"></span>
            </div>

            <!-- Left Filter Sidebar -->
            <aside id="filterSidebar" class="hidden lg:block w-full lg:w-72 shrink-0 bg-[#EEE2D4] border border-[#B09D8F]/60 p-6 rounded-xl shadow-[0_12px_30px_rgba(30,14,17,0.22)]">
              <div class="flex items-center justify-between mb-6">
                <div class="flex items-center gap-2 font-ibm-plex-sans font-semibold text-sm text-foreground">
                  <i class="fas fa-sliders-h text-xs"></i>
                  <span>Filter</span>
                </div>
                <button id="clearFiltersBtn" class="text-xs font-ibm-plex-sans text-primary hover:underline cursor-pointer">Clear Filters</button>
              </div>

              <div class="space-y-6">
                <div>
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Availability</h4>
                  <div class="space-y-2.5 text-[13px] font-ibm-plex-sans text-foreground">
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="checkbox" id="filterInStock" class="accent-primary">
                      <span>In Stock</span>
                    </label>
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="checkbox" id="filterNewArrivals" class="accent-primary">
                      <span>New Arrivals</span>
                    </label>
                  </div>
                </div>

                <div>
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Price Range</h4>
                  <div class="space-y-2 text-[13px] font-ibm-plex-sans text-foreground">
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="radio" name="filterPriceRange" value="all" checked class="accent-primary">
                      <span>All Prices</span>
                    </label>
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="radio" name="filterPriceRange" value="under-99" class="accent-primary">
                      <span>Under ₹99</span>
                    </label>
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="radio" name="filterPriceRange" value="100-299" class="accent-primary">
                      <span>₹100 – ₹299</span>
                    </label>
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="radio" name="filterPriceRange" value="300-plus" class="accent-primary">
                      <span>₹300 &amp; Above</span>
                    </label>
                  </div>
                </div>
              </div>
            </aside>

            <!-- Right Products Column -->
            <div class="flex-1 w-full">
              <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
                <p id="listingSummaryText" class="text-[13px] font-ibm-plex-sans text-[#D7C6B4]">Showing all products${category ? ` on ${escapeHtml(category.name)}` : ""}</p>
                <div class="relative">
                  <select id="sortSelect" data-sort-select class="appearance-none bg-[#EEE2D4] border border-[#B09D8F]/70 rounded-full px-4 py-2 pr-9 text-[13px] font-ibm-plex-sans font-medium text-[#32191D] focus:outline-none focus:border-primary cursor-pointer shadow-sm">
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="name-asc">Name: A to Z</option>
                    <option value="name-desc">Name: Z to A</option>
                  </select>
                  <i class="fas fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-subtle pointer-events-none"></i>
                </div>
              </div>

              <div id="productsGrid" data-products-listing class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6"></div>

              <div id="emptyListingState" class="hidden text-center py-16 border border-border rounded-lg bg-surface">
                <i class="fas fa-search text-2xl text-subtle mb-3"></i>
                <h3 class="font-ibm-plex-sans font-medium text-base text-foreground">No products found</h3>
                <p class="font-ibm-plex-sans text-xs text-subtle mt-1 mb-4">Try clearing your filters or browsing another category.</p>
                <button id="resetEmptyFiltersBtn" class="px-4 py-2 rounded-lg border border-border bg-btn-bg text-xs font-ibm-plex-sans font-medium hover:bg-surface-hover cursor-pointer">Reset Filters</button>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    const gridEl = document.getElementById("productsGrid");
    const emptyEl = document.getElementById("emptyListingState");
    const summaryEl = document.getElementById("listingSummaryText");
    const mobileCountEl = document.getElementById("mobileResultCount");
    const filterSidebar = document.getElementById("filterSidebar");

    function updateGrid() {
      const list = getFilteredProducts();
      if (list.length === 0) {
        gridEl.className = "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6";
        gridEl.innerHTML = "";
        emptyEl.classList.remove("hidden");
      } else if (categorySlug === "mens-accessories" && !query && mensSubcategories.length > 0) {
        emptyEl.classList.add("hidden");
        gridEl.className = "space-y-12";
        gridEl.innerHTML = mensSubcategories
          .map((sub) => {
            const subItems = list.filter((p) => p.categories.includes(sub.slug));
            if (subItems.length === 0) return "";
            return `
              <div class="pt-6 first:pt-0 border-t first:border-t-0 border-[#B09D8F]/20">
                <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 class="font-urbanist font-medium text-[22px] md:text-[28px] text-[#EEE2D4] tracking-[-0.02em] leading-tight">
                      Men's <span class="font-editorial italic font-semibold text-[#D7C6B4]">${escapeHtml(sub.name)}</span>
                    </h2>
                    ${sub.subtitle ? `<p class="text-xs font-ibm-plex-sans text-[#D7C6B4]/80 mt-0.5">${escapeHtml(sub.subtitle)}</p>` : ""}
                  </div>
                  <a href="/products?category=${encodeURIComponent(sub.slug)}" data-link class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EEE2D4]/10 border border-[#B09D8F]/35 text-[#D7C6B4] hover:bg-[#EEE2D4] hover:text-[#32191D] text-xs font-ibm-plex-sans font-medium transition-colors">
                    <span>${subItems.length} ${subItems.length === 1 ? "Piece" : "Pieces"}</span>
                    <i class="fas fa-arrow-right text-[9px]"></i>
                  </a>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6">
                  ${subItems.map(renderProductCard).join("")}
                </div>
              </div>
            `;
          })
          .join("");
      } else {
        emptyEl.classList.add("hidden");
        gridEl.className = "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6";
        gridEl.innerHTML = list.map(renderProductCard).join("");
      }
      const displayCategoryName = category ? (category.fullName || category.name) : "";
      const label = category ? `Showing ${list.length} product${list.length === 1 ? "" : "s"} on ${displayCategoryName}` : `Showing ${list.length} product${list.length === 1 ? "" : "s"}`;
      summaryEl.textContent = label;
      if (mobileCountEl) mobileCountEl.textContent = `${list.length} items`;
    }

    document.getElementById("filterInStock").addEventListener("change", (e) => {
      state.inStockOnly = e.target.checked;
      updateGrid();
    });
    document.getElementById("filterNewArrivals").addEventListener("change", (e) => {
      state.newArrivalsOnly = e.target.checked;
      updateGrid();
    });
    document.querySelectorAll('input[name="filterPriceRange"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        state.priceRange = e.target.value;
        updateGrid();
      });
    });
    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      updateGrid();
    });

    function clearAll() {
      state.inStockOnly = false;
      state.newArrivalsOnly = false;
      state.priceRange = "all";
      document.getElementById("filterInStock").checked = false;
      document.getElementById("filterNewArrivals").checked = false;
      const allPriceRadio = document.querySelector('input[name="filterPriceRange"][value="all"]');
      if (allPriceRadio) allPriceRadio.checked = true;
      updateGrid();
    }

    document.getElementById("clearFiltersBtn").addEventListener("click", clearAll);
    document.getElementById("resetEmptyFiltersBtn").addEventListener("click", clearAll);
    document.getElementById("toggleMobileFilters").addEventListener("click", () => {
      filterSidebar.classList.toggle("hidden");
    });

    updateGrid();
  }

  // --- Product Detail View ---
  function renderProductDetail(slug) {
    const product = getProductBySlug(slug);
    if (!product) {
      renderNotFound();
      return;
    }

    document.title = `${product.name} | Eyeconic`;
    const primaryCat = getCategoryBySlug(product.primaryCategory) || categories[0];

    // Match nav state against product.primaryCategory first so breadcrumb and navbar align
    const navSlug = primaryCat ? primaryCat.slug : "";
    if (navSlug === "rings") setActiveNav("rings");
    else if (navSlug === "necklaces") setActiveNav("necklaces");
    else if (navSlug === "bracelets" || navSlug === "bracelets-1") setActiveNav("bracelets");
    else if (navSlug === "earrings") setActiveNav("earrings");
    else if (navSlug === "jewellery-box") setActiveNav("jewellery-box");
    else if (navSlug === "mens-accessories" || product.categories.includes("mens-accessories")) setActiveNav("mens-accessories");
    else setActiveNav("");

    const hasDiscount = product.originalPrice && product.originalPrice > product.price;
    const related = products
      .filter((p) => p.slug !== product.slug && p.categories.some((c) => product.categories.includes(c)))
      .slice(0, 4);

    if (related.length < 4) {
      products.forEach((p) => {
        if (related.length < 4 && p.slug !== product.slug && !related.some((r) => r.slug === p.slug)) {
          related.push(p);
        }
      });
    }

    let selectedQty = 1;
    const maxQty = Math.max(1, product.qty || 1);

    appMain.innerHTML = `
      <section class="bg-background py-6 md:py-10">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <!-- Breadcrumb -->
          <nav class="flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-[#D7C6B4] mb-6 overflow-x-auto whitespace-nowrap">
            <a href="/" data-link class="hover:text-[#FFFFFF]">Home</a>
            <span>/</span>
            <a href="/products?category=${encodeURIComponent(primaryCat.slug)}" data-link class="hover:text-[#FFFFFF]">${escapeHtml(primaryCat.name)}</a>
            <span>/</span>
            <span class="text-[#EEE2D4] font-medium truncate max-w-[260px] sm:max-w-md">${escapeHtml(product.name)}</span>
          </nav>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <!-- Left Image Gallery -->
            <div class="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
              <!-- Thumbnails -->
              <div class="flex sm:flex-col gap-3 shrink-0">
                ${(product.images && product.images.length ? product.images : [product.image])
                  .map(
                    (imgUrl, idx) => `
                      <button type="button" data-pdp-thumb="${escapeHtml(imgUrl)}" class="w-16 h-16 rounded border-2 ${idx === 0 ? "border-[#EEE2D4]" : "border-transparent hover:border-[#D7C6B4]/60"} overflow-hidden bg-[#E4D5C5] cursor-pointer transition-colors">
                        <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(product.name)} ${idx + 1}" class="w-full h-full object-cover">
                      </button>
                    `
                  )
                  .join("")}
              </div>

              <!-- Main Product Image -->
              <div class="relative flex-1 bg-[#E4D5C5] rounded-sm overflow-hidden aspect-square sm:aspect-[4/4.3] img-shimmer">
                <img id="pdpMainImage" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover">
                <div class="absolute top-4 right-4 flex items-center gap-2">
                  <button type="button" id="pdpWishlistBtn" aria-label="Save to wishlist" class="w-10 h-10 rounded-full bg-surface shadow-md flex items-center justify-center text-foreground hover:text-red-600 cursor-pointer transition-colors">
                    <i class="${isWishlisted(product.slug) ? "fas text-red-600" : "far"} fa-heart text-base"></i>
                  </button>
                  <button type="button" id="shareProductBtn" aria-label="Share product" class="w-10 h-10 rounded-full bg-surface shadow-md flex items-center justify-center text-foreground hover:text-primary cursor-pointer transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path>
                      <polyline points="16 6 12 2 8 6"></polyline>
                      <line x1="12" y1="2" x2="12" y2="15"></line>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <!-- Right Product Info & Actions (Vanilla Crème Panel) -->
            <div class="lg:col-span-5 space-y-5 bg-[#D7C6B4] border border-border rounded-lg p-6 md:p-8 shadow-sm">
              ${product.isNew || product.isOnSale ? `
                <div class="flex items-center gap-2">
                  ${product.isNew ? `<span class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-primary text-primary-foreground rounded-sm">NEW!</span>` : ""}
                  ${product.isOnSale ? `<span class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-red-600 text-white rounded-sm">SALE</span>` : ""}
                </div>
              ` : ""}

              <div>
                <h1 class="text-[23px] lg:text-[27px] xl:text-[25px] font-normal text-foreground font-ibm-plex-sans leading-snug">${escapeHtml(product.name)}</h1>

                <div class="flex items-center justify-between gap-4 mt-3 pb-5 border-b border-border">
                  <div class="flex items-baseline gap-2.5 flex-wrap">
                    <span class="text-xl md:text-2xl font-ibm-plex-sans font-medium text-foreground">₹ ${formatINR(product.price)}</span>
                    ${hasDiscount ? `<span class="text-sm line-through text-subtle font-ibm-plex-sans">₹${formatINR(product.originalPrice)}</span>` : ""}
                    ${hasDiscount ? `<span class="bg-red-600 text-white text-[11px] font-ibm-plex-sans font-semibold px-2 py-0.5 uppercase">${product.discountPercent}% OFF</span>` : ""}
                  </div>

                  <div class="flex items-center gap-1.5 text-xs font-ibm-plex-sans font-medium ${product.inStock ? "text-green-700" : "text-red-700"}">
                    <span class="w-2 h-2 rounded-full ${product.inStock ? "bg-green-700" : "bg-red-700"}"></span>
                    <span>${product.inStock ? "In Stock" : "Out of Stock"}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 text-[13px] font-ibm-plex-sans text-foreground">
                <i class="fas fa-lock text-subtle"></i>
                <span>Secure Payment</span>
              </div>

              <!-- Direct Tier Discount Offers -->
              <div class="rounded-lg bg-[#EEE2D4]/80 border border-border p-3 space-y-1.5 text-xs font-ibm-plex-sans">
                <p class="font-semibold text-[#471D1F] flex items-center gap-1.5">
                  <i class="fas fa-percent text-[10px]"></i>
                  <span>Direct Checkout Offers (Auto-Applied)</span>
                </p>
                <p class="text-[#32191D]">• Buy above <strong>₹499</strong> &amp; get <strong>10% OFF</strong> (Code: <span class="font-mono font-semibold text-[#471D1F]">EYE10</span>)</p>
                <p class="text-[#32191D]">• Buy above <strong>₹799</strong> &amp; get <strong>15% OFF</strong> (Code: <span class="font-mono font-semibold text-[#471D1F]">EYE15</span>)</p>
              </div>

              <!-- Quantity + Add to Cart -->
              <div class="flex items-stretch gap-3 pt-1">
                <div class="inline-flex items-center border border-border rounded-[4px] h-12 bg-surface">
                  <button type="button" id="pdpQtyDec" class="w-10 h-full flex items-center justify-center text-muted hover:bg-surface-hover disabled:opacity-40 cursor-pointer" ${!product.inStock ? "disabled" : ""}>−</button>
                  <span id="pdpQtyValue" class="w-10 text-center text-sm font-ibm-plex-sans font-medium">1</span>
                  <button type="button" id="pdpQtyInc" class="w-10 h-full flex items-center justify-center text-muted hover:bg-surface-hover disabled:opacity-40 cursor-pointer" ${!product.inStock ? "disabled" : ""}>+</button>
                </div>

                ${product.inStock ? `
                  <button type="button" id="pdpAddToCartBtn" class="flex-1 h-12 border border-border-strong rounded-[4px] bg-surface hover:bg-surface-hover text-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors">
                    <i class="fas fa-shopping-bag text-xs"></i>
                    <span>ADD TO CART</span>
                  </button>
                ` : `
                  <button type="button" disabled class="flex-1 h-12 rounded-[4px] bg-[#B09D8F] text-[#EEE2D4] border border-border text-xs font-ibm-plex-sans font-medium cursor-not-allowed">
                    Out of Stock
                  </button>
                `}
              </div>

              <!-- Buy Now Button -->
              ${product.inStock ? `
                <button type="button" id="pdpBuyNowBtn" class="w-full h-12 rounded-[4px] bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <span>»</span>
                  <span>BUY NOW</span>
                </button>
              ` : ""}

              <!-- Pay Securely Using & Pincode Delivery Estimator -->
              <div class="rounded-lg bg-[#EEE2D4]/85 border border-border p-3.5 space-y-2.5 text-xs font-ibm-plex-sans">
                <p class="font-semibold text-[#32191D] flex items-center gap-1.5">
                  <i class="fas fa-truck text-[#471D1F]"></i>
                  <span>Check Pan-India Delivery (FREE Shipping)</span>
                </p>
                <form id="pdpPincodeForm" class="flex gap-2">
                  <input type="text" id="pdpPincodeInput" maxlength="6" inputmode="numeric" placeholder="Enter 6-digit PIN code" class="flex-1 min-w-0 px-3 py-1.5 rounded bg-[#FAF5EF] border border-border text-xs text-[#32191D] focus:outline-none focus:border-primary">
                  <button type="submit" class="px-3.5 py-1.5 rounded bg-primary text-primary-foreground font-semibold text-xs cursor-pointer hover:bg-primary/90">Check</button>
                </form>
                <p id="pdpPincodeResult" class="text-[11px] text-[#6E534F]">Dispatched within 2–3 working days via India Post.</p>
              </div>

              <!-- Collapsible Product Specs, Sizing & Care -->
              <div class="space-y-2 pt-1 text-xs font-ibm-plex-sans text-[#32191D]">
                <details open class="rounded-lg bg-[#EEE2D4]/70 border border-border px-3.5 py-2.5">
                  <summary class="font-semibold cursor-pointer select-none flex items-center justify-between">
                    <span>Product Details &amp; Sizing</span>
                    <i class="fas fa-chevron-down text-[10px] text-[#6E534F]"></i>
                  </summary>
                  <div class="mt-2.5 space-y-1.5 text-[#471D1F] leading-relaxed">
                    <p>${escapeHtml(product.description || "")}</p>
                    <p><strong>Material:</strong> ${escapeHtml(product.material || "Anti-Tarnish Finish")}</p>
                    <p><strong>Fit / Sizing:</strong> ${escapeHtml(product.sizing || "Standard Everyday Fit")}</p>
                  </div>
                </details>
                <details class="rounded-lg bg-[#EEE2D4]/70 border border-border px-3.5 py-2.5">
                  <summary class="font-semibold cursor-pointer select-none flex items-center justify-between">
                    <span>Jewellery Care &amp; Policies</span>
                    <i class="fas fa-chevron-down text-[10px] text-[#6E534F]"></i>
                  </summary>
                  <div class="mt-2.5 space-y-1.5 text-[#471D1F] leading-relaxed">
                    <p>${escapeHtml(product.careNote || "")}</p>
                    <p>Prepaid UPI / Cards / Netbanking via Razorpay. <a href="/shipping-policy" data-link class="underline font-medium">Shipping Policy</a> · <a href="/refund-policy" data-link class="underline font-medium">Refund Policy</a></p>
                  </div>
                </details>
              </div>

              <!-- Pay Securely Using -->
              <div class="pt-3 text-center">
                <p class="text-xs font-ibm-plex-sans text-foreground mb-3">Pay Securely Using:</p>
                <div class="flex justify-center">
                  <img src="/assets/visacards.svg" alt="Payment Cards" class="h-10 w-auto object-contain">
                </div>
              </div>
            </div>
          </div>

          <!-- You May Also Like -->
          <div class="mt-16 pt-12 border-t border-[#D7C6B4]/20">
            <h2 class="font-urbanist font-medium text-2xl md:text-3xl text-[#EEE2D4] mb-8">You May Also Like</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
              ${related.map(renderProductCard).join("")}
            </div>
          </div>
        </div>
      </section>
    `;

    const mainImgEl = document.getElementById("pdpMainImage");
    const thumbBtns = appMain.querySelectorAll("[data-pdp-thumb]");
    thumbBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        mainImgEl.src = btn.dataset.pdpThumb;
        thumbBtns.forEach((b) => {
          b.classList.remove("border-[#EEE2D4]");
          b.classList.add("border-transparent");
        });
        btn.classList.remove("border-transparent");
        btn.classList.add("border-[#EEE2D4]");
      });
    });

    document.getElementById("shareProductBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Product link copied to clipboard");
      } catch {
        showToast("Share link ready: " + window.location.pathname);
      }
    });

    const pdpWishlistBtn = document.getElementById("pdpWishlistBtn");
    if (pdpWishlistBtn) {
      pdpWishlistBtn.addEventListener("click", () => {
        const nowSaved = toggleWishlist(product.slug);
        pdpWishlistBtn.innerHTML = `<i class="${nowSaved ? "fas text-red-600" : "far"} fa-heart text-base"></i>`;
      });
    }

    const pincodeForm = document.getElementById("pdpPincodeForm");
    const pincodeInput = document.getElementById("pdpPincodeInput");
    const pincodeResult = document.getElementById("pdpPincodeResult");
    if (pincodeForm && pincodeInput && pincodeResult) {
      pincodeForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const pin = pincodeInput.value.trim();
        if (!/^[1-9][0-9]{5}$/.test(pin)) {
          pincodeResult.className = "text-[11px] text-red-700 font-medium";
          pincodeResult.textContent = "Please enter a valid 6-digit Indian PIN code (e.g. 400001).";
          return;
        }
        pincodeResult.className = "text-[11px] text-green-700 font-medium";
        pincodeResult.textContent = `Deliverable to PIN ${pin} · FREE India Post shipping (Est. 5–6 working days after 2–3 day dispatch).`;
      });
    }

    if (product.inStock) {
      const qtyValEl = document.getElementById("pdpQtyValue");
      document.getElementById("pdpQtyDec").addEventListener("click", () => {
        if (selectedQty > 1) {
          selectedQty--;
          qtyValEl.textContent = selectedQty;
        }
      });
      document.getElementById("pdpQtyInc").addEventListener("click", () => {
        if (selectedQty < maxQty) {
          selectedQty++;
          qtyValEl.textContent = selectedQty;
        } else {
          showToast(`Maximum available quantity is ${maxQty}`);
        }
      });
      document.getElementById("pdpAddToCartBtn").addEventListener("click", () => {
        addToCart(product.slug, selectedQty);
      });
      document.getElementById("pdpBuyNowBtn").addEventListener("click", () => {
        addToCart(product.slug, selectedQty);
        navigateTo("/cart");
      });
    }
  }

  // --- Cart View ---
  function renderCart() {
    document.title = "My Cart | Eyeconic";
    setActiveNav("");

    const cart = loadCart()
      .map((item) => {
        const product = getProductBySlug(item.slug);
        return product ? { ...item, product } : null;
      })
      .filter(Boolean);

    if (cart.length === 0) {
      appMain.innerHTML = `
        <section class="bg-background py-8 md:py-12" data-cart-page>
          <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
            <a href="/" data-link class="inline-flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-[#D7C6B4] hover:text-[#FFFFFF] mb-4">
              <i class="fas fa-chevron-left text-[10px]"></i>
              <span>Continue shopping</span>
            </a>

            <h1 class="font-ibm-plex-sans font-semibold text-[28px] md:text-[32px] text-[#EEE2D4]">My Cart</h1>
            <div class="border-b border-[#D7C6B4]/20" data-cart-page-header-divider></div>

            <div class="mt-8 py-16 px-6 bg-[#D7C6B4] border border-border rounded-lg flex flex-col items-center justify-center text-center">
              <div class="w-20 h-20 rounded-full border border-border bg-[#EEE2D4] flex items-center justify-center text-subtle mb-5">
                <i class="fas fa-shopping-cart text-2xl"></i>
              </div>
              <h2 class="font-ibm-plex-sans font-medium text-lg text-foreground mb-1">Your cart is empty</h2>
              <p class="font-ibm-plex-sans text-[13px] text-subtle mb-6">Add items to your cart to continue.</p>
              <a href="/products" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] bg-primary hover:bg-primary/90 text-[13px] font-ibm-plex-sans font-semibold text-primary-foreground transition-colors">
                Browse products
              </a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.qty, 0);
    const manualCoupon = loadAppliedCoupon();
    const discountInfo = getCartDiscountSummary(subtotal, manualCoupon, cart);
    const cartSlugs = new Set(cart.map((c) => c.product.slug));
    const cartSuggestions = products.filter((p) => p.inStock && !cartSlugs.has(p.slug)).slice(0, 4);

    let tierBannerHtml = "";
    if (subtotal <= 499) {
      const need10 = Math.max(1, Math.ceil(500 - subtotal));
      const pct = Math.min(100, Math.round((subtotal / 500) * 100));
      tierBannerHtml = `
        <div class="mt-5 rounded-xl border border-[#B09D8F]/40 bg-[#32191D]/90 p-4 text-[#EEE2D4]">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-ibm-plex-sans mb-2">
            <span><i class="fas fa-sparkles text-[#D7C6B4] mr-1.5"></i> Add <strong>₹${formatINR(need10)}</strong> more to unlock <strong>Direct 10% OFF</strong> (orders above ₹499)!</span>
            <span class="text-[11px] text-[#D7C6B4]">Also get 15% OFF above ₹799</span>
          </div>
          <div class="w-full h-2 rounded-full bg-[#EEE2D4]/15 overflow-hidden">
            <div class="h-full bg-[#D7C6B4] rounded-full transition-all duration-500" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    } else if (subtotal <= 799) {
      const need15 = Math.max(1, Math.ceil(800 - subtotal));
      const pct = Math.min(100, Math.round((subtotal / 800) * 100));
      tierBannerHtml = `
        <div class="mt-5 rounded-xl border border-[#B09D8F]/45 bg-[#32191D]/90 p-4 text-[#EEE2D4]">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-ibm-plex-sans mb-2">
            <span><i class="fas fa-check-circle text-green-400 mr-1.5"></i> <strong>10% OFF Applied!</strong> Add <strong>₹${formatINR(need15)}</strong> more to unlock <strong>15% OFF</strong> (above ₹799)</span>
            <span class="px-2.5 py-0.5 rounded-full bg-[#EEE2D4] text-[#32191D] text-[10px] font-semibold">Saving ₹${formatINR(discountInfo.discountAmount)}</span>
          </div>
          <div class="w-full h-2 rounded-full bg-[#EEE2D4]/15 overflow-hidden">
            <div class="h-full bg-green-400 rounded-full transition-all duration-500" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    } else {
      tierBannerHtml = `
        <div class="mt-5 rounded-xl border border-green-400/40 bg-[#32191D]/90 p-4 text-[#EEE2D4]">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-ibm-plex-sans">
            <span><i class="fas fa-crown text-[#D7C6B4] mr-1.5"></i> <strong>Maximum Tier Unlocked:</strong> Direct <strong>15% OFF</strong> applied automatically (orders above ₹799)!</span>
            <span class="px-2.5 py-0.5 rounded-full bg-green-500 text-white text-[11px] font-semibold">You Save ₹${formatINR(discountInfo.discountAmount)}</span>
          </div>
        </div>
      `;
    }

    const couponChipsHtml = STORE_COUPONS.map((c) => {
      const isEligible = subtotal > c.minExclusive;
      const isApplied = discountInfo.effectiveCode === c.code;
      return `
        <button type="button" data-apply-coupon="${c.code}" class="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-ibm-plex-sans transition-all cursor-pointer ${isApplied ? "bg-[#471D1F]/10 border-[#471D1F] text-[#32191D]" : isEligible ? "bg-[#EEE2D4] border-border hover:border-[#471D1F] text-foreground" : "bg-[#EEE2D4]/50 border-border/60 text-subtle"}">
          <div>
            <span class="font-mono font-bold text-[#471D1F]">${c.code}</span>
            <span class="block text-[11px]">${escapeHtml(c.label)}</span>
          </div>
          <span class="shrink-0 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${isApplied ? "bg-green-700 text-white" : isEligible ? "bg-[#471D1F] text-[#EEE2D4]" : "bg-[#B09D8F]/40 text-[#32191D]"}">
            ${isApplied ? "Applied" : isEligible ? "Apply" : `Min > ₹${c.minExclusive}`}
          </span>
        </button>
      `;
    }).join("");

    const rowsHtml = cart
      .map(
        ({ product, qty }) => `
          <div class="flex gap-4 py-5 border-b border-border items-center" data-cart-item>
            <a href="/products/${encodeURIComponent(product.slug)}" data-link class="w-20 h-24 shrink-0 rounded overflow-hidden bg-[#E4D5C5]">
              <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover">
            </a>
            <div class="flex-1 min-w-0">
              <a href="/products/${encodeURIComponent(product.slug)}" data-link class="font-ibm-plex-sans font-medium text-sm text-foreground hover:text-primary line-clamp-2" data-cart-item-name>${escapeHtml(product.name)}</a>
              <p class="text-xs font-ibm-plex-sans text-subtle mt-1">₹${formatINR(product.price)} each</p>
              <div class="flex items-center gap-3 mt-3">
                <div class="inline-flex items-center border border-border rounded h-8 bg-surface">
                  <button type="button" data-cart-dec="${escapeHtml(product.slug)}" class="w-8 h-full flex items-center justify-center text-muted hover:bg-surface-hover cursor-pointer">−</button>
                  <span class="w-8 text-center text-xs font-ibm-plex-sans font-medium">${qty}</span>
                  <button type="button" data-cart-inc="${escapeHtml(product.slug)}" class="w-8 h-full flex items-center justify-center text-muted hover:bg-surface-hover cursor-pointer">+</button>
                </div>
                <button type="button" data-cart-remove="${escapeHtml(product.slug)}" class="text-xs font-ibm-plex-sans text-subtle hover:text-red-600 cursor-pointer">
                  <i class="fas fa-trash-alt mr-1"></i> Remove
                </button>
              </div>
            </div>
            <div class="text-right font-ibm-plex-sans font-semibold text-sm text-foreground">
              ₹${formatINR(product.price * qty)}
            </div>
          </div>
        `
      )
      .join("");

    appMain.innerHTML = `
      <section class="bg-background py-8 md:py-12" data-cart-page>
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <a href="/" data-link class="inline-flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-[#D7C6B4] hover:text-[#FFFFFF] mb-4">
            <i class="fas fa-chevron-left text-[10px]"></i>
            <span>Continue shopping</span>
          </a>

          <h1 class="font-ibm-plex-sans font-semibold text-[28px] md:text-[32px] text-[#EEE2D4]">My Cart</h1>
          <div class="border-b border-[#D7C6B4]/20" data-cart-page-header-divider></div>

          ${tierBannerHtml}

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6 items-start">
            <div class="lg:col-span-8 bg-[#D7C6B4] border border-border rounded-lg px-6">
              ${rowsHtml}
            </div>

            <div class="lg:col-span-4 bg-surface border border-border rounded-lg p-6 space-y-4">
              <h2 class="font-ibm-plex-sans font-semibold text-base text-foreground">Order Summary</h2>

              <!-- Coupon Code Feature -->
              <div class="p-3.5 rounded-lg bg-[#EEE2D4] border border-border space-y-2.5">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-ibm-plex-sans font-semibold text-foreground flex items-center gap-1.5">
                    <i class="fas fa-ticket-alt text-[#471D1F]"></i> Coupons &amp; Auto Discounts
                  </span>
                  ${discountInfo.effectiveCode ? `<span class="text-[10px] font-ibm-plex-sans font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">${escapeHtml(discountInfo.effectiveCode)} Active</span>` : ""}
                </div>
                <form id="cartCouponForm" class="flex gap-2">
                  <input type="text" id="cartCouponInput" value="${escapeHtml(discountInfo.effectiveCode || manualCoupon)}" placeholder="Enter EYE10 or EYE15" class="flex-1 min-w-0 px-3 py-1.5 text-xs font-ibm-plex-sans uppercase text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                  <button type="submit" class="px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold cursor-pointer">Apply</button>
                </form>
                <p id="cartCouponFeedback" class="hidden text-[11px] font-ibm-plex-sans"></p>
                <div class="space-y-1.5 pt-1">
                  ${couponChipsHtml}
                </div>
              </div>

              <div class="space-y-2 text-sm font-ibm-plex-sans">
                <div class="flex justify-between text-muted">
                  <span>Subtotal</span>
                  <span>₹${formatINR(subtotal)}</span>
                </div>
                ${discountInfo.discountPercent > 0 ? `
                  <div class="flex justify-between text-green-700 font-medium">
                    <span>Direct Discount (${discountInfo.discountPercent}% OFF · ${escapeHtml(discountInfo.effectiveCode)})</span>
                    <span>− ₹${formatINR(discountInfo.discountAmount)}</span>
                  </div>
                ` : ""}
                <div class="flex justify-between text-muted">
                  <span>Shipping (India Post)</span>
                  <span class="font-semibold text-green-700">FREE</span>
                </div>
                <div class="border-t border-border pt-3 flex justify-between font-semibold text-foreground text-base">
                  <span>Total</span>
                  <span>₹${formatINR(discountInfo.finalTotal)}</span>
                </div>
              </div>

              <form id="checkoutForm" class="space-y-2.5 pt-2 border-t border-border">
                <p class="text-xs font-ibm-plex-sans font-medium text-foreground">Express Checkout (Prepaid Online Payment)</p>
                <input type="text" id="checkoutName" required maxlength="100" placeholder="Full Name" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <input type="email" id="checkoutEmail" required maxlength="150" placeholder="Email Address" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <input type="tel" id="checkoutPhone" required maxlength="20" placeholder="10-Digit Mobile Number (WhatsApp / Call)" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <input type="text" id="checkoutStreet" required maxlength="250" placeholder="House / Flat No., Building, Street &amp; Area" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <div class="grid grid-cols-2 gap-2">
                  <input type="text" id="checkoutCity" required maxlength="80" placeholder="City" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                  <input type="text" id="checkoutState" required maxlength="80" placeholder="State" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                </div>
                <input type="text" id="checkoutPincode" required maxlength="6" inputmode="numeric" pattern="[1-9][0-9]{5}" placeholder="6-Digit Indian PIN Code (e.g. 400001)" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <div class="rounded-lg bg-[#EEE2D4] border border-border p-3 flex items-center justify-between gap-2 text-xs font-ibm-plex-sans">
                  <div>
                    <span class="font-semibold text-[#32191D] block">Razorpay Secure Checkout</span>
                    <span class="text-[11px] text-[#6E534F]">UPI · GPay · PhonePe · Paytm · Cards · NetBanking</span>
                  </div>
                  <i class="fas fa-shield-alt text-[#471D1F] text-base"></i>
                </div>
                <p id="checkoutErrorBox" class="hidden text-[11px] font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2"></p>
                <button type="submit" id="checkoutSubmitBtn" class="w-full h-11 rounded bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                  Pay Online • ₹${formatINR(discountInfo.finalTotal)}
                </button>
              </form>
            </div>
          </div>

          ${cartSuggestions.length > 0 ? `
            <div class="mt-12 pt-10 border-t border-[#D7C6B4]/20">
              <div class="flex items-center justify-between gap-4 mb-6">
                <h2 class="font-urbanist font-medium text-xl md:text-2xl text-[#EEE2D4]">You May Also Like</h2>
                <a href="/products" data-link class="text-xs font-ibm-plex-sans text-[#D7C6B4] hover:text-[#EEE2D4] underline">View All</a>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
                ${cartSuggestions.map(renderProductCard).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </section>
    `;

    const couponForm = document.getElementById("cartCouponForm");
    const couponInput = document.getElementById("cartCouponInput");
    const couponFeedback = document.getElementById("cartCouponFeedback");

    function handleCouponApply(rawCode) {
      const code = (rawCode || "").trim().toUpperCase();
      if (!code) {
        saveAppliedCoupon("");
        renderCart();
        return;
      }
      const found = STORE_COUPONS.find((c) => c.code === code);
      if (!found) {
        if (couponFeedback) {
          couponFeedback.textContent = "Invalid coupon code. Try EYE10 (above ₹499) or EYE15 (above ₹799).";
          couponFeedback.className = "text-[11px] font-ibm-plex-sans text-red-700";
          couponFeedback.classList.remove("hidden");
        }
        return;
      }
      if (subtotal <= found.minExclusive) {
        const diff = Math.max(1, Math.ceil(found.minExclusive + 1 - subtotal));
        if (couponFeedback) {
          couponFeedback.textContent = `${found.code} requires order above ₹${found.minExclusive}. Add ₹${formatINR(diff)} more!`;
          couponFeedback.className = "text-[11px] font-ibm-plex-sans text-amber-800";
          couponFeedback.classList.remove("hidden");
        }
        return;
      }
      saveAppliedCoupon(found.code);
      showToast(`${found.code} applied — ${found.discountPercent}% OFF!`);
      renderCart();
    }

    if (couponForm && couponInput) {
      couponForm.addEventListener("submit", (e) => {
        e.preventDefault();
        handleCouponApply(couponInput.value);
      });
    }

    appMain.querySelectorAll("[data-apply-coupon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        handleCouponApply(btn.dataset.applyCoupon);
      });
    });

    appMain.querySelectorAll("[data-cart-dec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.cartDec;
        const item = loadCart().find((i) => i.slug === slug);
        if (item) {
          setCartQty(slug, item.qty - 1);
          renderCart();
        }
      });
    });

    appMain.querySelectorAll("[data-cart-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.cartInc;
        const item = loadCart().find((i) => i.slug === slug);
        if (item) {
          setCartQty(slug, item.qty + 1);
          renderCart();
        }
      });
    });

    appMain.querySelectorAll("[data-cart-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeFromCart(btn.dataset.cartRemove);
        renderCart();
      });
    });

    document.getElementById("checkoutForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById("checkoutSubmitBtn");
      const errorBox = document.getElementById("checkoutErrorBox");
      if (errorBox) errorBox.classList.add("hidden");

      const showCheckoutError = (msg) => {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = `Pay Online • ₹${formatINR(discountInfo.finalTotal)}`;
        }
        if (errorBox) {
          errorBox.textContent = msg;
          errorBox.classList.remove("hidden");
        }
      };

      const email = document.getElementById("checkoutEmail").value.trim();
      const phone = document.getElementById("checkoutPhone").value.trim();
      const name = document.getElementById("checkoutName").value.trim();
      const street = document.getElementById("checkoutStreet").value.trim();
      const city = document.getElementById("checkoutCity").value.trim();
      const state = document.getElementById("checkoutState").value.trim();
      const pincode = document.getElementById("checkoutPincode").value.trim();
      const requestItems = cart.map(({ product, qty }) => ({
        slug: product.slug,
        qty
      }));

      const digits = phone.replace(/\D/g, "");
      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || digits.length < 10) {
        showCheckoutError("Please enter a valid name, email, and 10-digit mobile number.");
        return;
      }
      if (street.length < 5 || city.length < 2 || state.length < 2 || !/^[1-9][0-9]{5}$/.test(pincode)) {
        showCheckoutError("Please enter a complete street address, city, state, and valid 6-digit PIN code.");
        return;
      }

      if (!window.Razorpay) {
        showCheckoutError("Razorpay checkout failed to load. Please refresh the page and try again.");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Opening Razorpay...";
      }

      let rzpOrder;
      try {
        const createRes = await fetch("/.netlify/functions/razorpay-create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: requestItems,
            couponCode: manualCoupon,
            customer: { name, email, phone, street, city, state, pincode }
          })
        });
        const createData = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !createData.razorpayOrderId || !createData.keyId || !createData.orderToken) {
          throw new Error(createData.error || `Could not start payment (${createRes.status})`);
        }
        rzpOrder = createData;
      } catch (err) {
        showCheckoutError(err.message || "Could not initialize Razorpay checkout.");
        return;
      }

      const serverOrderId = rzpOrder.orderId || "";
      const rzp = new window.Razorpay({
        key: rzpOrder.keyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency || "INR",
        name: "Eyeconic",
        description: `Order ${serverOrderId}`,
        image: `${window.location.origin}/assets/eyeconic-logo.jpg`,
        order_id: rzpOrder.razorpayOrderId,
        prefill: {
          name,
          email,
          contact: phone
        },
        notes: {
          eyeconic_order_id: serverOrderId
        },
        theme: {
          color: "#471D1F"
        },
        modal: {
          ondismiss: () => {
            showCheckoutError("Payment cancelled. Your cart is still saved whenever you're ready.");
          }
        },
        handler: async (rzpResponse) => {
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Verifying Payment...";
          }
          try {
            const verifyRes = await fetch("/.netlify/functions/razorpay-verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
                orderToken: rzpOrder.orderToken
              })
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyData.verified || !verifyData.order || !verifyData.orderSavedInDb) {
              throw new Error(verifyData.error || "Payment verification failed");
            }

            const orderPayload = verifyData.order;
            const paymentId = verifyData.paymentId || rzpResponse.razorpay_payment_id;
            const confirmedOrderId = orderPayload.order_id || serverOrderId;

            // Store only non-PII summary locally so personal customer data never lingers on shared devices
            const orders = safeJsonParseLocal(localStorage.getItem(ORDERS_STORAGE_KEY), []);
            orders.push({
              id: confirmedOrderId,
              total: orderPayload.total,
              status: orderPayload.status,
              createdAt: new Date().toISOString()
            });
            localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(-10)));
            saveCart([]);
            saveAppliedCoupon("");

            appMain.innerHTML = `
              <section class="bg-background py-16">
                <div class="max-w-lg mx-auto px-6 py-10 bg-[#D7C6B4] border border-border rounded-lg text-center shadow-sm">
                  <div class="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto mb-4">
                    <i class="fas fa-check text-2xl"></i>
                  </div>
                  <h1 class="font-urbanist font-semibold text-2xl md:text-3xl text-foreground mb-2">Payment Verified &amp; Order Confirmed!</h1>
                  <p class="font-ibm-plex-sans text-sm text-muted mb-4">Thank you for shopping with Eyeconic, ${escapeHtml(orderPayload.customer_name)}.</p>
                  <div class="bg-[#EEE2D4] border border-border rounded-lg p-4 text-left text-xs font-ibm-plex-sans space-y-1.5 mb-6">
                    <p><span class="text-subtle">Order ID:</span> <strong class="text-foreground">${escapeHtml(confirmedOrderId)}</strong></p>
                    <p><span class="text-subtle">Payment ID:</span> <span class="font-mono text-green-700 font-semibold">${escapeHtml(paymentId)}</span></p>
                    <p><span class="text-subtle">Name:</span> ${escapeHtml(orderPayload.customer_name)} (${escapeHtml(orderPayload.phone)})</p>
                    <p><span class="text-subtle">Email:</span> ${escapeHtml(orderPayload.email)}</p>
                    <p><span class="text-subtle">Address:</span> ${escapeHtml(orderPayload.shipping_address)}</p>
                    ${orderPayload.discount_percent > 0 ? `<p class="text-green-700 font-medium"><span class="text-subtle">Discount Applied:</span> ${orderPayload.discount_percent}% OFF (${escapeHtml(orderPayload.coupon_code)}) · Saved ₹${formatINR(orderPayload.discount_amount)}</p>` : ""}
                    <p><span class="text-subtle">Shipping:</span> FREE via India Post</p>
                    <p><span class="text-subtle">Total Paid:</span> ₹${formatINR(orderPayload.total)}</p>
                    <p><span class="text-subtle">Dispatch:</span> Within 2–3 working days via India Post</p>
                    ${verifyData.emailSent ? `<p class="text-green-700 font-medium"><i class="fas fa-envelope-open-text mr-1"></i> Store notification sent</p>` : ""}
                  </div>
                  <a href="/" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] bg-primary text-primary-foreground text-xs font-ibm-plex-sans font-semibold hover:bg-primary/90">
                    Continue Shopping
                  </a>
                </div>
              </section>
            `;
          } catch (err) {
            showCheckoutError(
              `Payment verification/saving failed (${err.message}). If amount was debited, contact support with Payment ID ${rzpResponse.razorpay_payment_id}.`
            );
          }
        }
      });

      rzp.on("payment.failed", (resp) => {
        const reason = (resp && resp.error && resp.error.description) || "Payment failed. Please try again.";
        showCheckoutError(reason);
      });

      rzp.open();
    });
  }

  // --- Policy Views ---
  function renderPolicyParagraph(text) {
    return `<p>${escapeHtml(text).replace("(/contact)", ' (<a href="/contact" data-link class="underline font-semibold text-primary">Contact &amp; Support</a>)')}</p>`;
  }

  function renderPolicy(policyKey) {
    const policy = policies[policyKey];
    if (!policy) {
      renderNotFound();
      return;
    }

    document.title = policy.title;
    setActiveNav("");

    const mainParagraphs = policy.paragraphs.map(renderPolicyParagraph).join("");
    const extraSections = (policy.sections || [])
      .map(
        (sec) => `
          <h2>${escapeHtml(sec.subheading)}</h2>
          ${sec.paragraphs.map(renderPolicyParagraph).join("")}
        `
      )
      .join("");

    appMain.innerHTML = `
      <section class="bg-background py-10 md:py-14">
        <div class="max-w-[1600px] mx-auto px-6 lg:px-12">
          <div class="flex flex-col lg:flex-row items-center justify-center gap-8">
            <div class="flex-1 w-full lg:max-w-3xl bg-[#D7C6B4] border border-border rounded-lg p-6 md:p-10 shadow-sm">
              <div class="policy-content">
                <h1>${escapeHtml(policy.heading)}</h1>
                ${mainParagraphs}
                ${extraSections}
              </div>
              <div class="mt-8 pt-6 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs font-ibm-plex-sans">
                <span class="text-subtle">Have questions about this policy or an order?</span>
                <a href="/contact" data-link class="px-4 py-2 rounded-full bg-primary text-primary-foreground font-semibold hover:bg-primary/90">Contact Eyeconic Support</a>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  // --- Wishlist View (/wishlist) ---
  function renderWishlist() {
    document.title = "Saved Wishlist | Eyeconic";
    setActiveNav("");
    const savedItems = loadWishlist().map(getProductBySlug).filter(Boolean);

    appMain.innerHTML = `
      <section class="bg-background py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <a href="/" data-link class="inline-flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-[#D7C6B4] hover:text-[#FFFFFF] mb-4">
            <i class="fas fa-chevron-left text-[10px]"></i>
            <span>Continue shopping</span>
          </a>
          <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h1 class="font-urbanist font-semibold text-[28px] md:text-[34px] text-[#EEE2D4]">Saved Wishlist (${savedItems.length})</h1>
          </div>
          ${
            savedItems.length === 0
              ? `
                <div class="py-16 px-6 bg-[#D7C6B4] border border-border rounded-lg text-center">
                  <div class="w-16 h-16 rounded-full bg-[#EEE2D4] border border-border flex items-center justify-center mx-auto mb-4 text-subtle">
                    <i class="far fa-heart text-2xl"></i>
                  </div>
                  <h2 class="font-ibm-plex-sans font-medium text-lg text-foreground mb-1">No saved items yet</h2>
                  <p class="font-ibm-plex-sans text-xs text-subtle mb-6">Tap the heart icon on any ring, necklace, or bracelet to save it for later.</p>
                  <a href="/products" data-link class="inline-flex px-6 py-2.5 rounded-[7px] bg-primary text-primary-foreground text-xs font-ibm-plex-sans font-semibold">Explore Collection</a>
                </div>
              `
              : `<div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6">${savedItems.map(renderProductCard).join("")}</div>`
          }
        </div>
      </section>
    `;
  }

  // --- Contact & Support View (/contact) ---
  function renderContact() {
    document.title = "Contact & Support | Eyeconic";
    setActiveNav("");

    appMain.innerHTML = `
      <section class="bg-background py-10 md:py-14">
        <div class="max-w-2xl mx-auto px-4 sm:px-6">
          <div class="bg-[#D7C6B4] border border-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
            <div>
              <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#471D1F]">Customer Care</span>
              <h1 class="font-urbanist font-semibold text-2xl sm:text-3xl text-[#32191D] mt-1">Contact Eyeconic Support</h1>
              <p class="text-xs sm:text-sm font-ibm-plex-sans text-[#6E534F] mt-1.5">
                Need help with order tracking, dispatch, or a 24-hour unboxing damage claim? Send us a message with your Order ID below.
              </p>
            </div>

            <form id="contactSupportForm" class="space-y-3.5">
              <div>
                <label for="contactName" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Full Name</label>
                <input type="text" id="contactName" required maxlength="100" placeholder="Your name" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label for="contactEmail" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Email Address</label>
                  <input type="email" id="contactEmail" required maxlength="150" placeholder="you@example.com" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
                </div>
                <div>
                  <label for="contactOrderId" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Order ID (Optional)</label>
                  <input type="text" id="contactOrderId" maxlength="40" placeholder="e.g. EYE-A1B2C3D4E5" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
                </div>
              </div>
              <div>
                <label for="contactMessage" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Message</label>
                <textarea id="contactMessage" required rows="4" maxlength="1500" placeholder="Share your question or parcel details (for damage claims, mention unboxing video link)..." class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary"></textarea>
              </div>
              <div id="contactFeedbackBox" class="hidden rounded-lg p-3 text-xs font-ibm-plex-sans"></div>
              <button type="submit" id="contactSubmitBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                Send Message
              </button>
            </form>
          </div>
        </div>
      </section>
    `;

    document.getElementById("contactSupportForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("contactSubmitBtn");
      const box = document.getElementById("contactFeedbackBox");
      box.classList.add("hidden");
      btn.disabled = true;
      btn.textContent = "Sending...";

      try {
        const res = await fetch("/.netlify/functions/contact-submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: document.getElementById("contactName").value.trim(),
            email: document.getElementById("contactEmail").value.trim(),
            orderId: document.getElementById("contactOrderId").value.trim(),
            message: document.getElementById("contactMessage").value.trim()
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.received) {
          throw new Error(data.error || "Could not submit message right now.");
        }
        box.className = "rounded-lg p-3 text-xs font-ibm-plex-sans bg-green-50 text-green-800 border border-green-200";
        box.textContent = `Support request received (Reference: ${data.ticketId}). We will reply to your email shortly.`;
        box.classList.remove("hidden");
        e.target.reset();
      } catch (err) {
        box.className = "rounded-lg p-3 text-xs font-ibm-plex-sans bg-red-50 text-red-700 border border-red-200";
        box.textContent = err.message;
        box.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Send Message";
      }
    });
  }

  function renderNotFound() {
    document.title = "Page Not Found | Eyeconic";
    setActiveNav("");
    appMain.innerHTML = `
      <section class="py-20 text-center px-4">
        <div class="max-w-md mx-auto bg-[#D7C6B4] border border-border rounded-lg p-8 shadow-sm">
          <h1 class="font-urbanist font-semibold text-3xl text-foreground mb-2">Page Not Found</h1>
          <p class="font-ibm-plex-sans text-sm text-subtle mb-6">The page you are looking for does not exist.</p>
          <a href="/" data-link class="inline-flex px-6 py-2.5 rounded-[7px] bg-primary text-primary-foreground text-xs font-ibm-plex-sans font-semibold">Back to Home</a>
        </div>
      </section>
    `;
  }

  // --- Owner Admin Dashboard View (/admin) ---
  async function renderAdmin() {
    document.title = "Owner Orders Dashboard | Eyeconic";
    setActiveNav("");

    const session = loadAdminSession();
    if (!session) {
      appMain.innerHTML = `
        <section class="bg-background py-12 md:py-16">
          <div class="max-w-md mx-auto px-4">
            <div class="bg-[#EEE2D4] border border-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
              <div class="text-center">
                <span class="inline-block text-[10px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#471D1F] mb-1">Store Management</span>
                <h1 class="font-urbanist font-semibold text-2xl text-[#32191D]">Owner Orders Login</h1>
                <p class="text-xs font-ibm-plex-sans text-[#6E534F] mt-1">Sign in with your Supabase Admin email &amp; password to view customer orders.</p>
              </div>
              <form id="adminLoginForm" class="space-y-3.5">
                <div>
                  <label for="adminEmail" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Admin Email</label>
                  <input type="email" id="adminEmail" required placeholder="you@example.com" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
                </div>
                <div>
                  <label for="adminPassword" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Password</label>
                  <input type="password" id="adminPassword" required placeholder="••••••••" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
                </div>
                <p id="adminLoginError" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
                <button type="submit" id="adminLoginBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                  Sign In to Orders
                </button>
              </form>
            </div>
          </div>
        </section>
      `;

      document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("adminLoginBtn");
        const errEl = document.getElementById("adminLoginError");
        errEl.classList.add("hidden");
        btn.disabled = true;
        btn.textContent = "Signing In...";
        try {
          await supabaseAdminSignIn(
            document.getElementById("adminEmail").value.trim(),
            document.getElementById("adminPassword").value
          );
          renderAdmin();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "Sign In to Orders";
          errEl.textContent = err.message;
          errEl.classList.remove("hidden");
        }
      });
      return;
    }

    appMain.innerHTML = `
      <section class="bg-background py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#D7C6B4]">Supabase Live Sync · <span id="adminLastSyncText">Just now</span></span>
              <h1 class="font-urbanist font-semibold text-2xl md:text-3xl text-[#EEE2D4]">Customer Orders</h1>
            </div>
            <div class="flex items-center gap-2.5">
              <button type="button" id="adminRefreshBtn" class="px-4 py-2 rounded-full bg-[#EEE2D4]/15 border border-[#B09D8F]/45 text-[#EEE2D4] hover:bg-[#EEE2D4] hover:text-[#32191D] text-xs font-ibm-plex-sans font-medium cursor-pointer transition-colors">
                <i class="fas fa-sync-alt mr-1.5"></i> Refresh Orders
              </button>
              <button type="button" id="adminLogoutBtn" class="px-4 py-2 rounded-full bg-[#EEE2D4] text-[#32191D] hover:bg-[#D7C6B4] text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors">
                Sign Out
              </button>
            </div>
          </div>
          <div id="adminOrdersContent" class="rounded-xl bg-[#D7C6B4] border border-border p-6 text-sm font-ibm-plex-sans text-[#32191D]">
            Loading live orders from Supabase...
          </div>
        </div>
      </section>
    `;

    const syncLabelEl = document.getElementById("adminLastSyncText");
    if (syncLabelEl) {
      syncLabelEl.textContent = `Synced at ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
    }

    if (window._eyeconicAdminTimer) {
      clearInterval(window._eyeconicAdminTimer);
    }
    window._eyeconicAdminTimer = setInterval(() => {
      const stillOnAdmin = window.location.pathname.replace(/\/+$/, "") === "/admin";
      const activeTag = document.activeElement ? document.activeElement.tagName : "";
      if (stillOnAdmin && loadAdminSession() && activeTag !== "INPUT" && activeTag !== "SELECT") {
        renderAdmin();
      } else if (!stillOnAdmin) {
        clearInterval(window._eyeconicAdminTimer);
        window._eyeconicAdminTimer = null;
      }
    }, 15000);

    document.getElementById("adminRefreshBtn").addEventListener("click", renderAdmin);
    document.getElementById("adminLogoutBtn").addEventListener("click", async () => {
      await supabaseAdminSignOut(session.access_token);
      renderAdmin();
    });

    const contentEl = document.getElementById("adminOrdersContent");
    try {
      const orders = await supabaseAdminFetchOrders(session.access_token);
      if (orders.length === 0) {
        contentEl.innerHTML = `<p class="text-center py-10 text-muted">No customer orders yet. Place a test order from Cart to verify!</p>`;
        return;
      }

      const statusOptions = [
        "Order Confirmed — Preparing for Dispatch (2–3 working days)",
        "Packed — Ready for India Post Pickup",
        "Shipped via India Post",
        "Delivered",
        "Cancelled"
      ];

      const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
      contentEl.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
          <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
            <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Total Orders</p>
            <p class="text-2xl font-bold text-[#32191D] mt-1">${orders.length}</p>
          </div>
          <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
            <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Total Sales</p>
            <p class="text-2xl font-bold text-[#471D1F] mt-1">₹${formatINR(totalRevenue)}</p>
          </div>
          <div class="col-span-2 sm:col-span-1 p-4 rounded-xl bg-[#EEE2D4] border border-border">
            <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Preparing Dispatch</p>
            <p class="text-2xl font-bold text-[#32191D] mt-1">${orders.filter((o) => (o.status || "").toLowerCase().includes("preparing") || (o.status || "").toLowerCase().includes("confirmed")).length}</p>
          </div>
        </div>
        <div class="space-y-4">
          ${orders
            .map((order) => {
              const itemsList = Array.isArray(order.items) ? order.items : [];
              const dateStr = order.created_at ? new Date(order.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";
              return `
                <div class="rounded-xl bg-[#EEE2D4] border border-border p-5 space-y-3" data-admin-order-row="${escapeHtml(order.id)}">
                  <div class="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
                    <div>
                      <span class="font-mono font-bold text-sm text-[#471D1F]">${escapeHtml(order.order_id)}</span>
                      <span class="text-xs text-[#6E534F] ml-2">${escapeHtml(dateStr)}</span>
                      <p class="text-sm font-semibold text-[#32191D] mt-1">${escapeHtml(order.customer_name)} · <a href="tel:${escapeHtml(sanitizeTelHref(order.phone))}" class="underline">${escapeHtml(order.phone)}</a> · ${escapeHtml(order.email)}</p>
                      <p class="text-xs text-[#471D1F] mt-0.5"><i class="fas fa-map-marker-alt mr-1"></i> ${escapeHtml(order.shipping_address)}</p>
                    </div>
                    <div class="text-right">
                      <p class="text-lg font-bold text-[#471D1F]">₹${formatINR(order.total)}</p>
                      ${order.payment_method ? `<p class="text-[11px] font-medium ${String(order.payment_method).toLowerCase().includes("paid") ? "text-green-700" : "text-[#6E534F]"}">${escapeHtml(order.payment_method)}</p>` : ""}
                      ${order.coupon_code ? `<p class="text-[11px] text-green-700 font-medium">${escapeHtml(order.coupon_code)} (${order.discount_percent}% OFF · −₹${formatINR(order.discount_amount)})</p>` : ""}
                    </div>
                  </div>
                  <div class="text-xs text-[#32191D] space-y-1">
                    <p class="font-semibold text-[#6E534F] uppercase tracking-wider text-[10px]">Items Ordered</p>
                    ${itemsList.map((it) => `<p>• ${it.qty} × <strong>${escapeHtml(it.name)}</strong> (₹${formatINR(it.lineTotal || it.price * it.qty)})</p>`).join("")}
                  </div>
                  <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-border/70">
                    <select data-admin-status class="flex-1 min-w-[220px] px-3 py-2 rounded bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                      ${statusOptions.map((st) => `<option value="${escapeHtml(st)}" ${order.status === st ? "selected" : ""}>${escapeHtml(st)}</option>`).join("")}
                    </select>
                    <input type="text" data-admin-tracking value="${escapeHtml(order.tracking_note || "")}" placeholder="Tracking ID / Note (optional)" class="flex-1 min-w-[180px] px-3 py-2 rounded bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                    <button type="button" data-admin-save="${escapeHtml(order.id)}" class="px-4 py-2 rounded bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer">
                      Save Status
                    </button>
                    <button type="button" data-admin-delete="${escapeHtml(order.id)}" data-admin-order-id="${escapeHtml(order.order_id)}" class="px-3.5 py-2 rounded border border-red-300 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold cursor-pointer transition-colors">
                      <i class="fas fa-trash-alt mr-1"></i> Delete
                    </button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      `;

      contentEl.querySelectorAll("[data-admin-save]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const rowId = btn.dataset.adminSave;
          const card = btn.closest("[data-admin-order-row]");
          const status = card.querySelector("[data-admin-status]").value;
          const tracking_note = card.querySelector("[data-admin-tracking]").value.trim();
          btn.disabled = true;
          btn.textContent = "Saving...";
          try {
            await supabaseAdminUpdateOrder(session.access_token, rowId, { status, tracking_note });
            showToast("Order status updated in Supabase");
          } catch (err) {
            showToast(err.message);
          } finally {
            btn.disabled = false;
            btn.textContent = "Save Status";
          }
        });
      });

      contentEl.querySelectorAll("[data-admin-delete]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const rowId = btn.dataset.adminDelete;
          const orderCode = btn.dataset.adminOrderId || "this order";
          if (!window.confirm(`Delete order ${orderCode} permanently from Supabase?`)) {
            return;
          }
          btn.disabled = true;
          btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Deleting...';
          try {
            await supabaseAdminDeleteOrder(session.access_token, rowId);
            showToast(`Deleted order ${orderCode}`);
            renderAdmin();
          } catch (err) {
            showToast(err.message);
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-trash-alt mr-1"></i> Delete';
          }
        });
      });
    } catch (err) {
      contentEl.innerHTML = `<div class="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700">${escapeHtml(err.message)}</div>`;
    }
  }

  // --- Router ---
  function renderRoute() {
    const url = new URL(window.location.href);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const currentQuery = path === "/products" ? url.searchParams.get("q") || "" : "";
    const desktopInput = document.getElementById("searchInput");
    const mobileInput = document.getElementById("mobileSearchInput");
    if (desktopInput && desktopInput.value !== currentQuery) desktopInput.value = currentQuery;
    if (mobileInput && mobileInput.value !== currentQuery) mobileInput.value = currentQuery;

    if (path === "/") {
      renderHome();
    } else if (path === "/products") {
      renderProductsListing(url.searchParams);
    } else if (path.startsWith("/products/")) {
      const slug = decodeURIComponent(path.slice("/products/".length));
      renderProductDetail(slug);
    } else if (path === "/cart") {
      renderCart();
    } else if (path === "/wishlist") {
      renderWishlist();
    } else if (path === "/contact") {
      renderContact();
    } else if (path === "/admin") {
      renderAdmin();
    } else if (policies[path.slice(1)]) {
      renderPolicy(path.slice(1));
    } else {
      renderNotFound();
    }
  }

  // --- Live Search Suggestions ---
  function setupSearch(inputEl, dropdownEl, listEl, viewAllEl, formEl) {
    function highlightMatch(text, term) {
      const raw = String(text || "");
      if (!term) return escapeHtml(raw);
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(${escaped})`, "ig");
      const parts = raw.split(regex);
      return parts
        .map((part, idx) =>
          idx % 2 === 1 ? `<span class="search-highlight">${escapeHtml(part)}</span>` : escapeHtml(part)
        )
        .join("");
    }

    function updateSuggestions() {
      const q = inputEl.value.trim().slice(0, 100);
      if (!q) {
        dropdownEl.classList.add("hidden");
        return;
      }

      const lower = q.toLowerCase();
      const matches = products.filter((p) => p.name.toLowerCase().includes(lower)).slice(0, 6);

      viewAllEl.setAttribute("href", `/products?q=${encodeURIComponent(q)}`);

      if (matches.length === 0) {
        listEl.innerHTML = `<div class="px-4 py-3 text-xs font-ibm-plex-sans text-subtle">No products found for "${escapeHtml(q)}"</div>`;
      } else {
        listEl.innerHTML = matches
          .map(
            (p) => `
              <a href="/products/${encodeURIComponent(p.slug)}" data-link class="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface transition-colors">
                <div class="flex items-center gap-3 min-w-0">
                  <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="w-11 h-11 rounded object-cover bg-[#E4D5C5] shrink-0">
                  <span class="text-[13px] font-ibm-plex-sans text-foreground truncate">${highlightMatch(p.name, q)}</span>
                </div>
                <span class="text-xs font-ibm-plex-sans font-medium text-foreground shrink-0">₹${formatINR(p.price)}</span>
              </a>
            `
          )
          .join("");
      }

      dropdownEl.classList.remove("hidden");
    }

    inputEl.addEventListener("input", updateSuggestions);
    inputEl.addEventListener("focus", () => {
      if (inputEl.value.trim()) updateSuggestions();
    });

    formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = inputEl.value.trim();
      dropdownEl.classList.add("hidden");
      if (q) {
        navigateTo(`/products?q=${encodeURIComponent(q)}`);
      }
    });

    document.addEventListener("click", (e) => {
      if (!dropdownEl.contains(e.target) && e.target !== inputEl) {
        dropdownEl.classList.add("hidden");
      }
    });
  }

  // --- Mobile Drawer ---
  const mobileMenu = document.getElementById("mobileMenu");
  const mobileMenuBackdrop = document.getElementById("mobileMenuBackdrop");

  function openMobileMenu() {
    mobileMenuBackdrop.classList.remove("hidden");
    mobileMenu.classList.remove("-translate-x-full");
  }

  function closeMobileMenu() {
    mobileMenu.classList.add("-translate-x-full");
    mobileMenuBackdrop.classList.add("hidden");
  }

  document.getElementById("mobileMenuToggle").addEventListener("click", openMobileMenu);
  document.getElementById("desktopMenuToggle").addEventListener("click", openMobileMenu);
  document.getElementById("closeMobileMenu").addEventListener("click", closeMobileMenu);
  mobileMenuBackdrop.addEventListener("click", closeMobileMenu);

  // Mobile search toggle
  document.getElementById("mobileSearchToggle").addEventListener("click", () => {
    const bar = document.getElementById("mobileSearchBar");
    bar.classList.toggle("hidden");
    if (!bar.classList.contains("hidden")) {
      document.getElementById("mobileSearchInput").focus();
    }
  });

  // --- Track Order Modal ---
  const trackBackdrop = document.getElementById("trackOrderBackdrop");
  const trackModeEmail = document.getElementById("trackModeEmail");
  const trackModePhone = document.getElementById("trackModePhone");
  const trackEmailWrap = document.getElementById("trackContactEmailWrap");
  const trackPhoneWrap = document.getElementById("trackContactPhoneWrap");
  const trackStatusBox = document.getElementById("trackOrderStatusBox");
  let trackMode = "email";

  function openTrackModal() {
    closeMobileMenu();
    trackStatusBox.classList.add("hidden");
    trackBackdrop.classList.remove("hidden");
  }

  function closeTrackModal() {
    trackBackdrop.classList.add("hidden");
  }

  document.querySelectorAll("[data-track-order-open]").forEach((btn) => {
    btn.addEventListener("click", openTrackModal);
  });
  document.querySelectorAll("[data-track-order-close]").forEach((btn) => {
    btn.addEventListener("click", closeTrackModal);
  });
  trackBackdrop.addEventListener("click", (e) => {
    if (e.target === trackBackdrop) closeTrackModal();
  });

  trackModeEmail.addEventListener("click", () => {
    trackMode = "email";
    trackModeEmail.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium bg-primary text-primary-foreground transition-colors cursor-pointer";
    trackModePhone.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium text-muted hover:text-foreground transition-colors cursor-pointer";
    trackEmailWrap.classList.remove("hidden");
    trackPhoneWrap.classList.add("hidden");
  });

  trackModePhone.addEventListener("click", () => {
    trackMode = "phone";
    trackModePhone.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium bg-primary text-primary-foreground transition-colors cursor-pointer";
    trackModeEmail.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium text-muted hover:text-foreground transition-colors cursor-pointer";
    trackPhoneWrap.classList.remove("hidden");
    trackEmailWrap.classList.add("hidden");
  });

  document.getElementById("trackOrderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const orderId = document.getElementById("trackOrderId").value.trim();
    const contact =
      trackMode === "email"
        ? document.getElementById("trackEmailInput").value.trim()
        : document.getElementById("trackPhoneInput").value.trim();

    if (!orderId || !contact) {
      trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-red-50 text-red-700 border border-red-200";
      trackStatusBox.textContent = "Please enter both your Order ID and " + (trackMode === "email" ? "Email Address." : "Phone Number.");
      trackStatusBox.classList.remove("hidden");
      return;
    }

    trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-[#EEE2D4] text-[#32191D] border border-border";
    trackStatusBox.textContent = "Checking order status...";
    trackStatusBox.classList.remove("hidden");

    const remoteOrder = await supabaseTrackOrder(orderId, contact, trackMode).catch(() => null);
    if (remoteOrder) {
      trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-green-50 text-green-800 border border-green-200 space-y-1";
      trackStatusBox.innerHTML = `
        <p><strong>${escapeHtml(remoteOrder.order_id)}</strong>: ${escapeHtml(remoteOrder.status)}</p>
        ${remoteOrder.tracking_note ? `<p class="text-[11px]">Tracking: ${escapeHtml(remoteOrder.tracking_note)}</p>` : ""}
        <p class="text-[11px]">Order Total: ₹${formatINR(remoteOrder.total)}</p>
      `;
      return;
    }

    const orders = safeJsonParseLocal(localStorage.getItem(ORDERS_STORAGE_KEY), []);
    const found = Array.isArray(orders)
      ? orders.find((o) => o && typeof o.id === "string" && o.id.toLowerCase() === orderId.toLowerCase())
      : null;

    if (found) {
      trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-green-50 text-green-800 border border-green-200";
      trackStatusBox.innerHTML = `<strong>${escapeHtml(found.id)}</strong>: ${escapeHtml(found.status)}`;
    } else {
      trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-amber-50 text-amber-800 border border-amber-200";
      trackStatusBox.textContent = `No order found matching ID "${orderId}" and ${contact}. Please verify your confirmation details.`;
    }
    trackStatusBox.classList.remove("hidden");
  });

  // --- Link, Quick-Add & Wishlist Interception ---
  document.addEventListener("click", (e) => {
    const quickAddBtn = e.target.closest("[data-quick-add]");
    if (quickAddBtn) {
      e.preventDefault();
      e.stopPropagation();
      addToCart(quickAddBtn.dataset.quickAdd, 1);
      return;
    }

    const wishBtn = e.target.closest("[data-wishlist-toggle]");
    if (wishBtn) {
      e.preventDefault();
      e.stopPropagation();
      const slug = wishBtn.dataset.wishlistToggle;
      const nowSaved = toggleWishlist(slug);
      wishBtn.innerHTML = `<i class="${nowSaved ? "fas text-red-600" : "far"} fa-heart text-xs"></i>`;
      if (window.location.pathname.replace(/\/+$/, "") === "/wishlist") {
        renderWishlist();
      }
      return;
    }

    const link = e.target.closest("a[data-link]");
    if (!link) return;
    const href = link.getAttribute("href");
    if (!href) return;
    e.preventDefault();
    closeMobileMenu();
    document.getElementById("searchSuggestions").classList.add("hidden");
    document.getElementById("mobileSearchSuggestions").classList.add("hidden");
    navigateTo(href);
  });

  window.addEventListener("popstate", renderRoute);

  // --- Init ---
  renderSharedNavigation();
  setupSearch(
    document.getElementById("searchInput"),
    document.getElementById("searchSuggestions"),
    document.getElementById("searchSuggestionsList"),
    document.getElementById("searchViewAllLink"),
    document.getElementById("desktopSearchForm")
  );

  setupSearch(
    document.getElementById("mobileSearchInput"),
    document.getElementById("mobileSearchSuggestions"),
    document.getElementById("mobileSearchSuggestionsList"),
    document.getElementById("mobileSearchViewAllLink"),
    document.getElementById("mobileSearchForm")
  );

  updateCartBadges();
  updateWishlistBadges();
  renderRoute();
})();
