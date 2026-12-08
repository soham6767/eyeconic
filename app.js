(() => {
  const { categories, mensCollectionCategory, mensSubcategories = [], products, policies } = window.EYECONIC_DATA;
  const CART_STORAGE_KEY = "eyeconic_cart_v1";
  const ORDERS_STORAGE_KEY = "eyeconic_orders_v1";
  const COUPON_STORAGE_KEY = "eyeconic_coupon_v1";
  const STORE_COUPONS = [
    { code: "EYE10", minExclusive: 499, discountPercent: 10, label: "10% OFF on orders above ₹499" },
    { code: "EYE15", minExclusive: 799, discountPercent: 15, label: "15% OFF on orders above ₹799" }
  ];

  const appMain = document.getElementById("app-main");
  let categoriesSwiper = null;

  // --- Helpers ---
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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

  function getCartDiscountSummary(subtotal, manualCode = loadAppliedCoupon()) {
    let autoDiscountPercent = 0;
    let activeCode = "";
    let tierReason = "";

    if (subtotal > 799) {
      autoDiscountPercent = 15;
      activeCode = "EYE15";
      tierReason = "Direct 15% OFF (Above ₹799)";
    } else if (subtotal > 499) {
      autoDiscountPercent = 10;
      activeCode = "EYE10";
      tierReason = "Direct 10% OFF (Above ₹499)";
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
      isAutoApplied: discountPercent > 0 && (!matchedManual || matchedManual.code === activeCode)
    };
  }

  function getCategoryBySlug(slug) {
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
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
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
    if (!product || !product.inStock) return;
    const cart = loadCart();
    const existing = cart.find((item) => item.slug === slug);
    const maxQty = Math.max(1, product.qty || 10);
    if (existing) {
      existing.qty = Math.min(maxQty, existing.qty + qty);
    } else {
      cart.push({ slug, qty: Math.min(maxQty, qty) });
    }
    saveCart(cart);
    showToast(`Added "${product.name}" to cart`);
  }

  function setCartQty(slug, qty) {
    const product = getProductBySlug(slug);
    let cart = loadCart();
    if (qty <= 0) {
      cart = cart.filter((i) => i.slug !== slug);
    } else {
      const maxQty = product ? Math.max(1, product.qty || 10) : 10;
      cart = cart.map((i) => (i.slug === slug ? { ...i, qty: Math.min(maxQty, qty) } : i));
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

    const priceOrStockHtml = product.inStock
      ? `<div class="flex items-center justify-between gap-2 w-full" data-product-price-row>
           <div class="flex items-center gap-2 flex-wrap">
             <span class="product-price-current font-inter font-semibold text-[13px] text-[#32191D]">₹<span>${formatINR(product.price)}</span></span>
             ${hasDiscount ? `<span class="product-price-original text-[12px] line-through font-urbanist font-normal text-[#6E534F]">₹${formatINR(product.originalPrice)}</span>` : ""}
           </div>
           <span class="w-7 h-7 rounded-full bg-[#D7C6B4] border border-[#B09D8F] text-[#471D1F] group-hover:bg-[#471D1F] group-hover:text-[#EEE2D4] group-hover:border-[#471D1F] flex items-center justify-center transition-colors shrink-0" title="View product">
             <i class="fas fa-arrow-right text-[10px]"></i>
           </span>
         </div>`
      : `<div class="flex items-center justify-between w-full" data-product-out-of-stock>
           <span class="font-ibm-plex-sans font-semibold text-[11px] tracking-wider uppercase px-2 py-0.5 rounded bg-[#471D1F]/10 text-[#471D1F]">OUT OF STOCK</span>
         </div>`;

    return `
      <a href="/products/${encodeURIComponent(product.slug)}" data-link class="product-card block group rounded-xl border border-[#B09D8F]/55">
        <div class="relative overflow-hidden bg-[#E4D5C5]">
          <div class="relative w-full aspect-[3/4] overflow-hidden product-image-container">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" class="product-image absolute inset-0 w-full h-full object-cover">
          </div>
          <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 max-w-[calc(100%-1.25rem)] font-ibm-plex-sans font-semibold" data-product-badges>
            ${newBadge}${discountBadge}
          </div>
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
            <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block relative rounded-2xl border border-[#B09D8F]/45 overflow-hidden shadow-[0_14px_34px_rgba(30,14,17,0.34)] hover:shadow-[0_22px_48px_rgba(30,14,17,0.5)] transition-all duration-300 h-[440px]">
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
          <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block w-full relative rounded-xl border border-[#B09D8F]/45 overflow-hidden aspect-[3/4] shadow-[0_10px_24px_rgba(30,14,17,0.28)]">
            <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
            <div class="absolute inset-x-0 bottom-0 min-h-[115px] flex flex-col justify-end items-center text-center px-3 pb-4" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.78) 48%, rgba(71, 29, 31, 0.35) 78%, transparent 100%);">
              <h3 class="text-[#EEE2D4] text-[15px] sm:text-[18px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(cat.name)}</h3>
            </div>
          </a>
        `
      )
      .join("");

    const mensCount = products.filter((p) => p.categories.includes("mens-accessories")).length;
    const heroVibes = [
      {
        id: "minimal",
        label: "Everyday Minimal",
        slugs: ["star-promise-necklace", "red-stone-promise-ring", "lily-charm-bracelet"]
      },
      {
        id: "mens",
        label: "Men's Edit",
        slugs: ["star-double-layer-stainless-steel-bracelet", "new-y2k-adjustable-ring-e", "silver-dolphin-pendant"]
      },
      {
        id: "under99",
        label: "Under ₹99 Steals",
        slugs: ["rhinestone-bracelet-pink-stone", "y2k-bow-earring", "angel-heart-y2k-pendant"]
      },
      {
        id: "party",
        label: "Party Sparkle",
        slugs: ["honeybee-promise-necklace", "pink-teardrop-dainty-hanging-hoop", "rhinestone-bracelet-white-stone"]
      }
    ];
    let activeHeroVibe = heroVibes[0];

    function getVibeProducts(vibe) {
      return vibe.slugs
        .map((slug, idx) => getProductBySlug(slug) || products[idx])
        .filter(Boolean);
    }

    function renderHeroTrioHtml(vibe) {
      const trio = getVibeProducts(vibe);
      return trio
        .map((item, idx) => {
          const cardTilt =
            idx === 0
              ? "sm:-rotate-2 sm:translate-y-1 hover:rotate-0 hover:-translate-y-1.5 border-[#B09D8F]/45 shadow-xl"
              : idx === 1
                ? "z-10 -translate-y-2.5 sm:-translate-y-3 hover:-translate-y-4 border-[#B09D8F]/75 shadow-2xl"
                : "sm:rotate-2 sm:translate-y-1 hover:rotate-0 hover:-translate-y-1.5 border-[#B09D8F]/45 shadow-xl";
          return `
            <a href="/products/${encodeURIComponent(item.slug)}" data-link class="group relative block rounded-xl overflow-hidden border bg-[#EEE2D4] transition-all duration-300 ${cardTilt}">
              ${idx === 1 ? `<span class="hidden sm:inline-flex absolute top-2.5 left-2.5 z-10 items-center gap-1 px-2.5 py-1 rounded-full bg-[#32191D]/90 border border-[#B09D8F]/50 text-[#EEE2D4] text-[9px] font-ibm-plex-sans font-semibold uppercase tracking-[0.12em] leading-none backdrop-blur-sm shadow-sm"><i class="fas fa-star text-[#D7C6B4] text-[8px]"></i> #1 Bestseller</span>` : `<span class="hidden sm:inline-flex absolute top-2.5 left-2.5 z-10 items-center px-2 py-0.5 rounded-full bg-[#EEE2D4]/90 border border-[#B09D8F]/50 text-[#32191D] text-[8.5px] font-ibm-plex-sans font-semibold uppercase tracking-[0.12em] leading-none shadow-sm">Bestseller</span>`}
              <div class="aspect-[3/4] overflow-hidden bg-[#E4D5C5]">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
              </div>
              <div class="p-2.5 text-center bg-[#EEE2D4]">
                <p class="text-[11px] font-ibm-plex-sans font-medium text-[#32191D] truncate">${escapeHtml(item.name)}</p>
                <p class="text-[11px] font-ibm-plex-sans font-semibold text-[#471D1F]">₹${item.price}</p>
              </div>
            </a>
          `;
        })
        .join("");
    }

    const initialTrio = getVibeProducts(activeHeroVibe);
    const initialStackTotal = initialTrio.reduce((sum, item) => sum + item.price, 0);
    const heroVibeTabsHtml = heroVibes
      .map((vibe, idx) => {
        const isActive = idx === 0;
        return `<button type="button" data-hero-vibe="${vibe.id}" class="px-3 py-1 rounded-full text-[11px] font-ibm-plex-sans transition-all cursor-pointer ${isActive ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/35 hover:bg-[#EEE2D4]/20 hover:text-[#EEE2D4]"}">${escapeHtml(vibe.label)}</button>`;
      })
      .join("");

    const offerRunwayGroupHtml = `
      <div class="offer-marquee-group gap-8 sm:gap-12 pr-8 sm:pr-12">
        <button type="button" data-copy-coupon="EYE10" class="group inline-flex items-center gap-3 sm:gap-4 cursor-pointer text-left">
          <span class="text-[#D7C6B4] text-lg sm:text-xl">✦</span>
          <span class="font-urbanist font-semibold text-[18px] sm:text-[22px] md:text-[26px] tracking-[-0.01em] text-[#EEE2D4]">
            BUY ABOVE ₹499 <span class="font-editorial italic font-semibold text-[#D7C6B4] mx-1">Get Direct 10% OFF</span>
          </span>
          <span class="px-3 py-1 rounded-full bg-[#EEE2D4]/15 group-hover:bg-[#EEE2D4] text-[#EEE2D4] group-hover:text-[#32191D] border border-[#B09D8F]/55 text-xs font-mono font-bold tracking-widest transition-colors">
            EYE10
          </span>
        </button>

        <button type="button" data-copy-coupon="EYE15" class="group inline-flex items-center gap-3 sm:gap-4 cursor-pointer text-left">
          <span class="text-[#EEE2D4] text-lg sm:text-xl">✦</span>
          <span class="font-urbanist font-semibold text-[18px] sm:text-[22px] md:text-[26px] tracking-[-0.01em] text-[#EEE2D4]">
            BUY ABOVE ₹799 <span class="font-editorial italic font-semibold text-[#D7C6B4] mx-1">Get Direct 15% OFF</span>
          </span>
          <span class="px-3 py-1 rounded-full bg-[#EEE2D4] group-hover:bg-[#D7C6B4] text-[#32191D] border border-[#B09D8F]/60 text-xs font-mono font-bold tracking-widest shadow-sm transition-colors">
            EYE15
          </span>
        </button>

        <a href="/products" data-link class="inline-flex items-center gap-3 hover:opacity-85 transition-opacity">
          <span class="text-[#D7C6B4] text-lg sm:text-xl">✦</span>
          <span class="font-urbanist font-medium text-[17px] sm:text-[21px] md:text-[24px] text-[#D7C6B4]">
            AUTO-APPLIED AT CHECKOUT <span class="font-editorial italic text-[#EEE2D4] ml-1">No Extra Steps</span>
          </span>
        </a>
      </div>
    `;

    appMain.innerHTML = `
      <!-- Luxury Boutique Hero Banner -->
      <section class="relative overflow-hidden border-b border-[#B09D8F]/20">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-8 md:py-12">
          <div class="relative rounded-2xl border border-[#B09D8F]/35 bg-gradient-to-br from-[#32191D] via-[#471D1F] to-[#59292B] p-6 sm:p-10 lg:p-12 shadow-[0_24px_60px_rgba(30,14,17,0.45)] overflow-hidden">
            <div class="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-[#D7C6B4]/10 blur-3xl pointer-events-none"></div>
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
              <div class="lg:col-span-6 text-center lg:text-left space-y-5">
                <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EEE2D4]/10 border border-[#B09D8F]/40 text-[#D7C6B4] text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em]">
                  <span class="w-1.5 h-1.5 rounded-full bg-[#D7C6B4]"></span>
                  Anti-Tarnish &amp; Everyday Jewels
                </span>
                <h1 class="font-urbanist font-medium text-[34px] sm:text-[44px] xl:text-[52px] text-[#EEE2D4] leading-[1.1] tracking-[-0.02em]">
                  Everyday Sparkle, Unmistakably <span class="font-editorial italic text-[#D7C6B4]">Eyeconic.</span>
                </h1>
                <p class="font-ibm-plex-sans text-[14px] sm:text-[15px] text-[#D7C6B4]/90 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  Your style, your sparkle. Discover jewellery that makes every outfit unforgettable - starting at just ₹99.
                </p>
                <div class="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                  <a href="/products?category=necklaces" data-link class="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#EEE2D4] hover:bg-[#D7C6B4] text-[#32191D] text-xs font-ibm-plex-sans font-semibold uppercase tracking-[0.14em] shadow-lg transition-all">
                    <span>Shop Necklaces</span>
                    <i class="fas fa-arrow-right text-[10px]"></i>
                  </a>
                  <a href="/products?category=mens-accessories" data-link class="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-[#B09D8F]/60 bg-[#EEE2D4]/5 hover:bg-[#EEE2D4]/15 text-[#EEE2D4] text-xs font-ibm-plex-sans font-semibold uppercase tracking-[0.14em] transition-all">
                    <span>Men's Collection (${mensCount})</span>
                  </a>
                  <a href="/products?category=under-99" data-link class="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-ibm-plex-sans font-medium text-[#D7C6B4] hover:text-[#EEE2D4] underline underline-offset-4">
                    <span>Under ₹99/- Deals</span>
                  </a>
                </div>
              </div>

              <!-- Editorial Studio Trio: Prominent Bestsellers + Vibe Switcher + Bundle Stack -->
              <div class="lg:col-span-6 relative">
                <!-- Bestsellers Standout Heading -->
                <div class="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3 mb-3.5">
                  <h2 class="font-urbanist font-semibold text-[24px] sm:text-[28px] xl:text-[32px] text-[#EEE2D4] tracking-[-0.02em] leading-none">
                    Our <span class="font-editorial italic font-bold text-[#D7C6B4] underline decoration-[#B09D8F]/60 decoration-2 underline-offset-4">Bestsellers</span>
                  </h2>
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEE2D4]/15 border border-[#B09D8F]/50 text-[#EEE2D4] text-[11px] font-ibm-plex-sans font-medium shadow-sm">
                    <i class="fas fa-star text-[#D7C6B4] text-[9px]"></i>
                    <span>Most Loved by Customers</span>
                  </span>
                </div>

                <!-- Pick Your Vibe Switcher -->
                <div class="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 mb-5" id="heroVibeTabs">
                  ${heroVibeTabsHtml}
                </div>

                <!-- Tilted Lookbook Trio -->
                <div id="heroVibeGrid" class="grid grid-cols-3 gap-2.5 sm:gap-4 items-end pt-3">
                  ${renderHeroTrioHtml(activeHeroVibe)}
                </div>

                <!-- Shop Full 3-Piece Stack One-Click Bar -->
                <div class="mt-5 flex flex-wrap items-center justify-center sm:justify-between gap-2.5 sm:gap-3 rounded-2xl sm:rounded-full border border-[#B09D8F]/35 bg-[#32191D]/75 px-4 py-2.5 sm:py-2 backdrop-blur-sm text-center sm:text-left">
                  <span class="text-[11px] font-ibm-plex-sans text-[#D7C6B4]">
                    <i class="fas fa-fire text-[#D7C6B4] mr-1 text-[10px]"></i>
                    Bestseller Trio · <span class="text-[#EEE2D4] font-medium" id="heroStackTitle">${escapeHtml(activeHeroVibe.label)}</span>
                  </span>
                  <button type="button" id="heroAddStackBtn" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EEE2D4] hover:bg-[#D7C6B4] text-[#32191D] text-[11px] font-ibm-plex-sans font-semibold tracking-wide transition-all cursor-pointer shadow-sm">
                    <i class="fas fa-plus text-[9px]"></i>
                    <span id="heroAddStackLabel">Add 3-Piece Stack (₹${initialStackTotal})</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Big Flowing Marketing Offer Runway Marquee -->
      <section class="offer-marquee-wrap relative overflow-hidden bg-gradient-to-r from-[#32191D] via-[#3F1A1D] to-[#32191D] border-y border-[#B09D8F]/35 py-5 sm:py-6 shadow-[0_10px_28px_rgba(30,14,17,0.28)]">
        <div class="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-20 bg-gradient-to-r from-[#32191D] to-transparent z-10"></div>
        <div class="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-20 bg-gradient-to-l from-[#32191D] to-transparent z-10"></div>
        <div class="offer-marquee-track items-center whitespace-nowrap">
          ${offerRunwayGroupHtml}
          ${offerRunwayGroupHtml}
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

      <!-- Separate Men's Collection Section (Single Showcase Card; Sub-Types Inside) -->
      <section class="bg-background py-8 md:py-12 border-t border-[#B09D8F]/20">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="text-center lg:text-left mb-6 md:mb-8">
            <span class="inline-block text-[11px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#D7C6B4] mb-1">Signature Edit</span>
            <h2 class="font-urbanist font-medium text-[26px] md:text-[36px] xl:text-[40px] text-[#EEE2D4] tracking-[-0.02em] leading-tight">
              Men's <span class="font-editorial italic font-semibold text-[#D7C6B4]">Collection</span>
            </h2>
          </div>

          <!-- Desktop Card (matches carousel card size) -->
          <div class="hidden lg:block">
            <a href="/products?category=mens-accessories" data-link class="group block relative w-[360px] h-[440px] rounded-2xl border border-[#B09D8F]/45 overflow-hidden shadow-[0_14px_34px_rgba(30,14,17,0.34)] hover:shadow-[0_22px_48px_rgba(30,14,17,0.5)] transition-all duration-300">
              <img src="${escapeHtml(mensCollectionCategory.image)}" alt="${escapeHtml(mensCollectionCategory.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
              <div class="absolute inset-x-0 bottom-0 min-h-[210px] flex flex-col justify-end items-center text-center px-5 pb-6" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.82) 45%, rgba(71, 29, 31, 0.35) 75%, transparent 100%);">
                <h3 class="text-[#EEE2D4] text-[20px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(mensCollectionCategory.name)}</h3>
                <p class="text-[#D7C6B4]/90 text-[13px] font-ibm-plex-sans font-normal mt-1 line-clamp-2">${escapeHtml(mensCollectionCategory.subtitle)} (${mensCount} items)</p>
                <span class="mt-2 text-[11px] font-ibm-plex-sans text-[#D7C6B4]/90">Bracelets • Rings • Earrings • Neck Pieces</span>
                <span class="mt-3 inline-flex items-center gap-1.5 text-[11px] font-ibm-plex-sans uppercase tracking-[0.18em] text-[#D7C6B4]">Explore <i class="fas fa-arrow-right text-[9px]"></i></span>
              </div>
            </a>
          </div>

          <!-- Mobile & Tablet Card (matches 2-column grid card size) -->
          <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:hidden">
            <a href="/products?category=mens-accessories" data-link class="group block w-full relative rounded-xl border border-[#B09D8F]/45 overflow-hidden aspect-[3/4] shadow-[0_10px_24px_rgba(30,14,17,0.28)]">
              <img src="${escapeHtml(mensCollectionCategory.image)}" alt="${escapeHtml(mensCollectionCategory.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
              <div class="absolute inset-x-0 bottom-0 min-h-[120px] flex flex-col justify-end items-center text-center px-3 pb-4" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.78) 48%, rgba(71, 29, 31, 0.35) 78%, transparent 100%);">
                <h3 class="text-[#EEE2D4] text-[15px] sm:text-[18px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(mensCollectionCategory.name)}</h3>
                <span class="mt-0.5 text-[10px] font-ibm-plex-sans text-[#D7C6B4]">${mensCount} Pieces</span>
              </div>
            </a>
          </div>
        </div>
      </section>
    `;

    const heroVibeTabsEl = document.getElementById("heroVibeTabs");
    const heroVibeGridEl = document.getElementById("heroVibeGrid");
    const heroStackTitleEl = document.getElementById("heroStackTitle");
    const heroAddStackBtn = document.getElementById("heroAddStackBtn");
    const heroAddStackLabel = document.getElementById("heroAddStackLabel");

    if (heroVibeTabsEl && heroVibeGridEl) {
      heroVibeTabsEl.querySelectorAll("[data-hero-vibe]").forEach((tabBtn) => {
        tabBtn.addEventListener("click", () => {
          const nextVibe = heroVibes.find((v) => v.id === tabBtn.dataset.heroVibe);
          if (!nextVibe || nextVibe.id === activeHeroVibe.id) return;
          activeHeroVibe = nextVibe;

          heroVibeTabsEl.querySelectorAll("[data-hero-vibe]").forEach((btn) => {
            const selected = btn.dataset.heroVibe === activeHeroVibe.id;
            btn.className = `px-3 py-1 rounded-full text-[11px] font-ibm-plex-sans transition-all cursor-pointer ${selected ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/35 hover:bg-[#EEE2D4]/20 hover:text-[#EEE2D4]"}`;
          });

          heroVibeGridEl.innerHTML = renderHeroTrioHtml(activeHeroVibe);
          heroVibeGridEl.classList.remove("hero-vibe-animate");
          void heroVibeGridEl.offsetWidth;
          heroVibeGridEl.classList.add("hero-vibe-animate");

          const trio = getVibeProducts(activeHeroVibe);
          const total = trio.reduce((sum, item) => sum + item.price, 0);
          if (heroStackTitleEl) heroStackTitleEl.textContent = activeHeroVibe.label;
          if (heroAddStackLabel) heroAddStackLabel.textContent = `Add 3-Piece Stack (₹${total})`;
        });
      });
    }

    if (heroAddStackBtn) {
      heroAddStackBtn.addEventListener("click", () => {
        const trio = getVibeProducts(activeHeroVibe);
        let addedCount = 0;
        trio.forEach((item) => {
          if (item && item.inStock) {
            addToCart(item.slug, 1);
            addedCount += 1;
          }
        });
        if (addedCount > 0) {
          showToast(`Added ${addedCount}-piece ${activeHeroVibe.label} stack to bag`);
          const prevText = heroAddStackLabel ? heroAddStackLabel.textContent : "";
          if (heroAddStackLabel) heroAddStackLabel.textContent = `Added ${addedCount} Pieces ✓`;
          setTimeout(() => {
            if (heroAddStackLabel && document.body.contains(heroAddStackLabel)) {
              const total = getVibeProducts(activeHeroVibe).reduce((sum, item) => sum + item.price, 0);
              heroAddStackLabel.textContent = prevText || `Add 3-Piece Stack (₹${total})`;
            }
          }, 1500);
        } else {
          showToast("Some items in this stack are currently sold out");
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

    if (categorySlug === "rings") setActiveNav("rings");
    else if (categorySlug === "necklaces") setActiveNav("necklaces");
    else if (categorySlug === "bracelets") setActiveNav("bracelets");
    else if (categorySlug === "mens-accessories" || isMensSubcategory) setActiveNav("mens-accessories");
    else setActiveNav("");

    const state = {
      inStockOnly: false,
      newArrivalsOnly: false,
      brandEyeconic: false,
      sortBy: "newest"
    };

    function getFilteredProducts() {
      let list = products.slice();

      if (categorySlug) {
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
      if (state.brandEyeconic) {
        list = list.filter((p) => p.brand === "Eyeconic");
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
        case "rating":
          list.sort((a, b) => b.rating - a.rating);
          break;
        default:
          list.sort((a, b) => a.orderIndex - b.orderIndex);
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
          { slug: "under-99", label: "Under 99/-" },
          { slug: "rings", label: "Rings" },
          { slug: "necklaces", label: "Necklaces" },
          { slug: "bracelets", label: "Tulip Bracelets" },
          { slug: "earrings", label: "Earrings" },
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
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Brands</h4>
                  <div class="space-y-2.5 text-[13px] font-ibm-plex-sans text-foreground">
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="checkbox" id="filterBrandEyeconic" class="accent-primary">
                      <span>Eyeconic</span>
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
                    <option value="rating">Highest Rated</option>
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
    document.getElementById("filterBrandEyeconic").addEventListener("change", (e) => {
      state.brandEyeconic = e.target.checked;
      updateGrid();
    });
    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      updateGrid();
    });

    function clearAll() {
      state.inStockOnly = false;
      state.newArrivalsOnly = false;
      state.brandEyeconic = false;
      document.getElementById("filterInStock").checked = false;
      document.getElementById("filterNewArrivals").checked = false;
      document.getElementById("filterBrandEyeconic").checked = false;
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

    if (product.categories.includes("mens-accessories")) setActiveNav("mens-accessories");
    else if (product.categories.includes("rings")) setActiveNav("rings");
    else if (product.categories.includes("necklaces")) setActiveNav("necklaces");
    else if (product.categories.includes("bracelets")) setActiveNav("bracelets");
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
              <div class="relative flex-1 bg-[#E4D5C5] rounded-sm overflow-hidden aspect-square sm:aspect-[4/4.3]">
                <img id="pdpMainImage" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover">
                <button type="button" id="shareProductBtn" aria-label="Share product" class="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface shadow-md flex items-center justify-center text-foreground hover:text-primary cursor-pointer transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path>
                    <polyline points="16 6 12 2 8 6"></polyline>
                    <line x1="12" y1="2" x2="12" y2="15"></line>
                  </svg>
                </button>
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

              <!-- Pay Securely Using -->
              <div class="pt-4 text-center">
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
    const discountInfo = getCartDiscountSummary(subtotal, manualCoupon);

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
                  <span>Calculated at checkout</span>
                </div>
                <div class="border-t border-border pt-3 flex justify-between font-semibold text-foreground text-base">
                  <span>Total</span>
                  <span>₹${formatINR(discountInfo.finalTotal)}</span>
                </div>
              </div>

              <form id="checkoutForm" class="space-y-3 pt-2 border-t border-border">
                <p class="text-xs font-ibm-plex-sans font-medium text-foreground">Express Order Details</p>
                <input type="text" id="checkoutName" required placeholder="Full Name" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <input type="email" id="checkoutEmail" required placeholder="Email Address" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <input type="tel" id="checkoutPhone" required placeholder="Phone Number" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                <textarea id="checkoutAddress" required rows="2" placeholder="Full Shipping Address & PIN Code" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary"></textarea>
                <button type="submit" class="w-full h-11 rounded bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                  Place Order • ₹${formatINR(discountInfo.finalTotal)}
                </button>
              </form>
            </div>
          </div>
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

    document.getElementById("checkoutForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const orderId = "EYE-" + Math.floor(100000 + Math.random() * 900000);
      const email = document.getElementById("checkoutEmail").value.trim();
      const phone = document.getElementById("checkoutPhone").value.trim();
      const name = document.getElementById("checkoutName").value.trim();
      const orders = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
      orders.push({
        id: orderId,
        name,
        email,
        phone,
        subtotal,
        discountPercent: discountInfo.discountPercent,
        discountAmount: discountInfo.discountAmount,
        couponCode: discountInfo.effectiveCode || null,
        total: discountInfo.finalTotal,
        status: "Order Confirmed — Preparing for Dispatch (2–3 working days)",
        createdAt: new Date().toISOString()
      });
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
      saveCart([]);
      saveAppliedCoupon("");

      appMain.innerHTML = `
        <section class="bg-background py-16">
          <div class="max-w-lg mx-auto px-6 py-10 bg-[#D7C6B4] border border-border rounded-lg text-center shadow-sm">
            <div class="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto mb-4">
              <i class="fas fa-check text-2xl"></i>
            </div>
            <h1 class="font-urbanist font-semibold text-2xl md:text-3xl text-foreground mb-2">Order Confirmed!</h1>
            <p class="font-ibm-plex-sans text-sm text-muted mb-4">Thank you for shopping with Eyeconic, ${escapeHtml(name)}.</p>
            <div class="bg-[#EEE2D4] border border-border rounded-lg p-4 text-left text-xs font-ibm-plex-sans space-y-1.5 mb-6">
              <p><span class="text-subtle">Order ID:</span> <strong class="text-foreground">${orderId}</strong></p>
              <p><span class="text-subtle">Email:</span> ${escapeHtml(email)}</p>
              ${discountInfo.discountPercent > 0 ? `<p class="text-green-700 font-medium"><span class="text-subtle">Discount Applied:</span> ${discountInfo.discountPercent}% OFF (${escapeHtml(discountInfo.effectiveCode)}) · Saved ₹${formatINR(discountInfo.discountAmount)}</p>` : ""}
              <p><span class="text-subtle">Total Paid:</span> ₹${formatINR(discountInfo.finalTotal)}</p>
              <p><span class="text-subtle">Dispatch:</span> Within 2–3 working days via India Post</p>
            </div>
            <a href="/" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] bg-primary text-primary-foreground text-xs font-ibm-plex-sans font-semibold hover:bg-primary/90">
              Continue Shopping
            </a>
          </div>
        </section>
      `;
    });
  }

  // --- Policy Views ---
  function renderPolicy(policyKey) {
    const policy = policies[policyKey];
    if (!policy) {
      renderNotFound();
      return;
    }

    document.title = policy.title;
    setActiveNav("");

    const mainParagraphs = policy.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
    const extraSections = (policy.sections || [])
      .map(
        (sec) => `
          <h2>${escapeHtml(sec.subheading)}</h2>
          ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        `
      )
      .join("");

    appMain.innerHTML = `
      <section class="bg-background py-10 md:py-14">
        <div class="max-w-[1600px] mx-auto px-6 lg:px-12">
          <div class="flex flex-col lg:flex-row items-center justify-center gap-8">
            <div class="flex-1 w-full lg:max-w-3xl bg-[#D7C6B4] border border-border rounded-lg p-6 md:p-10 shadow-sm">
              <div class="policy-content">
                ${policyKey === "shipping-policy" || policyKey === "refund-policy" ? `<p>${escapeHtml(policy.heading)}</p>` : `<h1>${escapeHtml(policy.heading)}</h1>`}
                ${mainParagraphs}
                ${extraSections}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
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

  // --- Router ---
  function renderRoute() {
    const url = new URL(window.location.href);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/") {
      renderHome();
    } else if (path === "/products") {
      renderProductsListing(url.searchParams);
    } else if (path.startsWith("/products/")) {
      const slug = decodeURIComponent(path.slice("/products/".length));
      renderProductDetail(slug);
    } else if (path === "/cart") {
      renderCart();
    } else if (policies[path.slice(1)]) {
      renderPolicy(path.slice(1));
    } else {
      renderNotFound();
    }
  }

  // --- Live Search Suggestions ---
  function setupSearch(inputEl, dropdownEl, listEl, viewAllEl, formEl) {
    function highlightMatch(text, term) {
      if (!term) return escapeHtml(text);
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(${escaped})`, "ig");
      return escapeHtml(text).replace(regex, '<span class="search-highlight">$1</span>');
    }

    function updateSuggestions() {
      const q = inputEl.value.trim();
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

  document.getElementById("trackOrderForm").addEventListener("submit", (e) => {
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

    const orders = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
    const found = orders.find(
      (o) => o.id.toLowerCase() === orderId.toLowerCase() && (o.email.toLowerCase() === contact.toLowerCase() || o.phone === contact)
    );

    if (found) {
      trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-green-50 text-green-800 border border-green-200";
      trackStatusBox.innerHTML = `<strong>${escapeHtml(found.id)}</strong>: ${escapeHtml(found.status)}`;
    } else {
      trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-amber-50 text-amber-800 border border-amber-200";
      trackStatusBox.textContent = `No order found matching ID "${orderId}" and ${contact}. Please verify your confirmation details.`;
    }
    trackStatusBox.classList.remove("hidden");
  });

  // --- Link Interception ---
  document.addEventListener("click", (e) => {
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
  renderRoute();
})();
