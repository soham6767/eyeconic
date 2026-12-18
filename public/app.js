(() => {
  const DATA = window.EYECONIC_DATA || {};
  const {
    coreCategories = [],
    extraCollections = [],
    themes: STORE_THEMES = [
      "Minimalist",
      "Aesthetic",
      "Traditional",
      "Gold",
      "Silver",
      "Goth",
      "Everyday",
      "Luxury",
      "Trending",
      "Y2K",
      "Party",
      "Rose Gold",
      "Oxidised",
      "Pearl",
      "Kundan / Stone",
      "Boho",
      "Coquette",
      "Streetwear",
      "Festive / Wedding",
      "Gifting"
    ],
    categories = [],
    mensCollectionCategory,
    womensCollectionCategory,
    mensSubcategories = [],
    policies = {},
    navItems = [],
    bundleVibes = []
  } = DATA;

  const CART_STORAGE_KEY = "eyeconic_cart_v1";
  const WISHLIST_STORAGE_KEY = "eyeconic_wishlist_v1";
  const ORDERS_STORAGE_KEY = "eyeconic_orders_v1";
  const COUPON_STORAGE_KEY = "eyeconic_coupon_v1";
  const ADMIN_SESSION_STORAGE_KEY = "eyeconic_admin_session_v1";
  const CUSTOMER_SESSION_STORAGE_KEY = "eyeconic_customer_session_v1";

  const SUPABASE_URL = "https://inolzqwmaewoqmocyynt.supabase.co";
  const SUPABASE_KEY = "sb_publishable_J5416kZxGoNm542sBRSBzw_u9yHXa7f";
  const PRODUCT_IMAGES_BUCKET = "product-images";
  const FALLBACK_PRODUCT_IMAGE = "/assets/eyeconic-logo.webp";
  const CATALOG_CACHE_KEY = "eyeconic_catalog_cache_v1";
  const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
  const PRODUCT_SELECT_COLS =
    "id,slug,name,price,original_price,stock,primary_category,extra_categories,audience,themes,images,is_active,is_new,material,sizing,description,care_note,created_at";
  const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

  const CORE_CATEGORY_SLUGS = new Set([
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
  const CATEGORY_ALIAS_MAP = {
    necklaces: "necklace",
    pendants: "pendant",
    earrings: "ear-rings",
    "bracelets-1": "bracelets",
    nosering: "nose-ring",
    "nose-rings": "nose-ring",
    waistchain: "waist-chain",
    "waist-chains": "waist-chain",
    hampers: "hamper",
    "customised-hampers": "hamper",
    "under-99": "under-199"
  };

  const CATEGORY_SYNERGY_PAIRS = {
    necklace: new Set(["pendant", "ear-rings", "nose-ring", "hamper"]),
    pendant: new Set(["necklace", "charms", "bracelets"]),
    "ear-rings": new Set(["necklace", "nose-ring", "rings"]),
    rings: new Set(["bracelets", "ear-rings", "hamper"]),
    bracelets: new Set(["rings", "charms", "waist-chain", "hamper"]),
    charms: new Set(["bracelets", "pendant", "waist-chain"]),
    "nose-ring": new Set(["ear-rings", "necklace", "waist-chain"]),
    "waist-chain": new Set(["bracelets", "charms", "nose-ring"]),
    hamper: new Set(["necklace", "rings", "bracelets", "charms"])
  };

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

  const EXTRA_COLLECTION_OPTIONS = [
    { slug: "bestsellers", label: "Best Selling" },
    { slug: "under-199", label: "Under ₹199" },
    { slug: "tulip-bracelets", label: "Tulip Bracelets" },
    { slug: "anklets", label: "Anklets" },
    { slug: "bangles", label: "Bangles" },
    { slug: "hair-accessories", label: "Hair Accessories" },
    { slug: "gift-box", label: "Gift Box" },
    { slug: "jewellery-box", label: "Jewellery Box" },
    { slug: "bag-charm-keychain", label: "Bag Charm & Keychain" },
    { slug: "arm-cuff", label: "Arm Cuff" }
  ];

  const TICKET_ISSUE_CATEGORIES = [
    "Order & Delivery",
    "Return / Unboxing Video",
    "Sizing / Quality",
    "Payment",
    "General Query"
  ];

  const ORDER_STATUS_OPTIONS = [
    "Order Confirmed — Preparing for Dispatch (2–3 working days)",
    "Payment Verified (Razorpay) — Preparing for Dispatch (2–3 working days)",
    "Packed — Ready for India Post Pickup",
    "Shipped via India Post",
    "Delivered",
    "Cancelled"
  ];

  const appMain = document.getElementById("app-main");
  let categoriesSwiper = null;
  let pdpGallerySwiper = null;

  function sanitizeNextRedirect(rawNext, fallback = "/") {
    const val = String(rawNext || "").trim();
    if (!val.startsWith("/") || val.startsWith("//") || val.includes("\\")) {
      return fallback;
    }
    return val;
  }

  let catalogProducts = [];
  let catalogLoaded = false;
  let catalogLoadPromise = null;
  let catalogSnapshotSig = "";

  const adminState = {
    activeTab: "inventory",
    products: [],
    orders: [],
    tickets: [],
    selectedTicketId: null,
    invSearch: "",
    invCategory: "all",
    invAudience: "all",
    invTheme: "all",
    invStockFilter: "all",
    orderSearch: "",
    orderStatusFilter: "all",
    ticketSearch: "",
    ticketStatusFilter: "all",
    recPreviewSlug: "",
    modalProduct: null
  };

  // --- Helpers ---
  function escapeHtml(str) {
    return String(str ?? "")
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

  function parseImageFrame(url) {
    const raw = String(url || "").trim();
    const hashIdx = raw.indexOf("#");
    const baseUrl = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const hashPart = hashIdx >= 0 ? raw.slice(hashIdx + 1) : "";
    const match = /^frame=([0-9]+(?:\.[0-9]+)?),([0-9]+(?:\.[0-9]+)?),([0-9]+(?:\.[0-9]+)?)$/i.exec(hashPart);
    if (!match) {
      return { baseUrl, zoom: 1, posX: 50, posY: 50, hasCustomFrame: false };
    }
    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };
    const zoom = Number(clamp(match[1], 1, 3, 1).toFixed(2));
    const posX = Number(clamp(match[2], 0, 100, 50).toFixed(1));
    const posY = Number(clamp(match[3], 0, 100, 50).toFixed(1));
    const hasCustomFrame = zoom > 1.005 || Math.abs(posX - 50) > 0.2 || Math.abs(posY - 50) > 0.2;
    return { baseUrl, zoom, posX, posY, hasCustomFrame };
  }

  function formatFramedImageUrl(url, { zoom = 1, posX = 50, posY = 50 } = {}) {
    const { baseUrl } = parseImageFrame(url);
    const z = Math.min(3, Math.max(1, Number(zoom) || 1));
    const x = Math.min(100, Math.max(0, Number.isFinite(Number(posX)) ? Number(posX) : 50));
    const y = Math.min(100, Math.max(0, Number.isFinite(Number(posY)) ? Number(posY) : 50));
    if (z <= 1.005 && Math.abs(x - 50) < 0.2 && Math.abs(y - 50) < 0.2) {
      return baseUrl;
    }
    return `${baseUrl}#frame=${z.toFixed(2)},${x.toFixed(1)},${y.toFixed(1)}`;
  }

  function getImageFrameAttrs(url) {
    const frame = parseImageFrame(url);
    if (!frame.hasCustomFrame) return "";
    return `data-framed-img="1" style="--frame-zoom: ${frame.zoom}; object-position: ${frame.posX}% ${frame.posY}%; transform-origin: ${frame.posX}% ${frame.posY}%;"`;
  }

  function sanitizeImageUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return FALLBACK_PRODUCT_IMAGE;
    if (raw.startsWith("/")) return raw;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:") return parsed.href;
      if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
        return parsed.href;
      }
    } catch {}
    return FALLBACK_PRODUCT_IMAGE;
  }

  const CSP_IMAGE_ALLOWED_HOSTS = new Set(["inolzqwmaewoqmocyynt.supabase.co", "cdn.xpress.site"]);

  function isCspAllowedImageUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return false;
    if (raw.startsWith("/") && !raw.startsWith("//")) return true;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === "https:" && CSP_IMAGE_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
    } catch {
      return false;
    }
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
    return Number(num || 0).toFixed(2);
  }

  function slugifyName(name) {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100);
  }

  function normalizeCategorySlug(slug) {
    const clean = String(slug || "").trim().toLowerCase();
    return CATEGORY_ALIAS_MAP[clean] || clean;
  }

  function normalizeAudience(aud) {
    const clean = String(aud || "").trim().toLowerCase();
    if (clean === "men" || clean === "women" || clean === "unisex") return clean;
    return "women";
  }

  function getCoreCategoryName(slug) {
    const norm = normalizeCategorySlug(slug);
    const found = coreCategories.find((c) => c.slug === norm);
    return found ? found.name : norm;
  }

  function getAudienceLabel(aud) {
    if (aud === "men") return "Men";
    if (aud === "women") return "Women";
    return "Unisex";
  }

  function normalizeProductRow(raw, idx = 0) {
    const name = String(raw.name || "").trim();
    const lower = name.toLowerCase();
    const rawPrimary = normalizeCategorySlug(raw.primary_category || raw.primaryCategory || "charms");
    const primaryCategory = CORE_CATEGORY_SLUGS.has(rawPrimary) ? rawPrimary : "charms";
    const extraCategories = Array.isArray(raw.extra_categories)
      ? raw.extra_categories.map((c) => String(c || "").trim().toLowerCase()).filter(Boolean)
      : Array.isArray(raw.extraCategories)
        ? raw.extraCategories.map((c) => String(c || "").trim().toLowerCase()).filter(Boolean)
        : [];
    const audience = normalizeAudience(raw.audience || "women");
    const themes = Array.isArray(raw.themes)
      ? raw.themes.map((t) => String(t || "").trim()).filter(Boolean)
      : [];

    const price = Math.max(0, Number(raw.price || 0));
    const rawOrig = raw.original_price != null ? raw.original_price : raw.originalPrice;
    const originalPrice = rawOrig != null && Number(rawOrig) > price ? Number(rawOrig) : null;
    const discountPercent = originalPrice && originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

    const stock = Math.max(0, Math.floor(Number(raw.stock ?? raw.qty ?? 0)));
    const rawImgs = Array.isArray(raw.images) && raw.images.length > 0
      ? raw.images
      : raw.image
        ? [raw.image]
        : [];
    const images = rawImgs.map(sanitizeImageUrl).filter(Boolean);
    if (images.length === 0) images.push(FALLBACK_PRODUCT_IMAGE);

    const categoriesSet = new Set([primaryCategory]);
    extraCategories.forEach((c) => {
      const clean = normalizeCategorySlug(c);
      if (clean) categoriesSet.add(clean);
    });
    if (price > 0 && price <= 199) categoriesSet.add("under-199");

    const derivedMaterial = lower.includes("stainless")
      ? "316L Anti-Tarnish Stainless Steel"
      : categoriesSet.has("jewellery-box") || categoriesSet.has("gift-box")
        ? "Structured Faux-Leather & Velvet Lining"
        : categoriesSet.has("hair-accessories")
          ? "Durable Acrylic / Soft Satin Blend"
          : "Skin-Friendly Alloy & Anti-Tarnish Finish";

    const sizeMatch = name.match(/size\s*:?\s*(\d+)/i);
    const derivedSizing = sizeMatch
      ? `Standard Size ${sizeMatch[1]}`
      : lower.includes("non adjustable") || lower.includes("non-adjustable")
        ? "Fixed Non-Adjustable Fit"
        : lower.includes("adjustable") || primaryCategory === "rings" || primaryCategory === "bracelets"
          ? "Adjustable Free Size (Comfort Fit)"
          : primaryCategory === "necklace"
            ? "Standard Everyday Chain Length (~45 cm)"
            : primaryCategory === "nose-ring"
              ? "Free Fit Piercing / Clip-On Gauge"
              : primaryCategory === "waist-chain"
                ? "Adjustable Waist Chain (26–38 in)"
                : primaryCategory === "hamper"
                  ? "Curated Multi-Piece Gift Set"
                  : "Standard Everyday Fit";

    const description = String(raw.description || "").trim() ||
      `${name} crafted for effortless daily wear and gifting. Lightweight, photogenic finish designed to pair seamlessly with casual or festive outfits.`;
    const careNote = String(raw.care_note || raw.careNote || "").trim() ||
      "Keep dry after wear, avoid direct spray of perfumes/sanitizers, and store in an airtight zip pouch or Eyeconic ring organiser box.";

    return {
      id: raw.id || raw.slug,
      slug: String(raw.slug || "").trim(),
      name,
      description,
      price,
      originalPrice,
      discountPercent,
      stock,
      qty: stock,
      inStock: stock > 0,
      primaryCategory,
      extraCategories,
      categories: Array.from(categoriesSet),
      audience,
      themes,
      images,
      image: images[0],
      isActive: raw.is_active !== false && raw.isActive !== false,
      isNew: Boolean(raw.is_new ?? raw.isNew),
      isOnSale: Boolean(originalPrice && originalPrice > price),
      material: String(raw.material || "").trim() || derivedMaterial,
      sizing: String(raw.sizing || "").trim() || derivedSizing,
      careNote,
      createdAt: raw.created_at || null,
      orderIndex: idx
    };
  }

  function buildCatalogSignature(list) {
    return list
      .map((p) => `${p.slug}:${p.price}:${p.originalPrice || ""}:${p.stock}:${p.isNew ? 1 : 0}:${p.image}`)
      .join("|");
  }

  function hydrateCatalogFromCache() {
    try {
      const raw = sessionStorage.getItem(CATALOG_CACHE_KEY);
      if (!raw) return false;
      const parsed = safeJsonParseLocal(raw, null);
      if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length === 0 || Date.now() - parsed.ts > CATALOG_CACHE_TTL_MS) {
        return false;
      }
      catalogProducts = parsed.rows.map((row, i) => normalizeProductRow(row, i));
      catalogSnapshotSig = buildCatalogSignature(catalogProducts);
      catalogLoaded = true;
      return true;
    } catch {
      return false;
    }
  }

  function saveCatalogCache(rows) {
    try {
      if (Array.isArray(rows) && rows.length > 0) {
        sessionStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ts: Date.now(), rows }));
      }
    } catch {}
  }

  async function fetchLiveCatalog(force = false) {
    if (catalogLoadPromise && !force) return catalogLoadPromise;
    if (force) {
      try {
        sessionStorage.removeItem(CATALOG_CACHE_KEY);
      } catch {}
    }

    catalogLoadPromise = (async () => {
      try {
        const res = await fetch(
          `${SUPABASE_URL}/rest/v1/products?is_active=eq.true&select=${PRODUCT_SELECT_COLS}&order=created_at.desc`,
          {
            headers: {
              apikey: SUPABASE_KEY,
              Authorization: `Bearer ${SUPABASE_KEY}`
            }
          }
        );
        if (res.ok) {
          const rows = await res.json().catch(() => null);
          if (Array.isArray(rows)) {
            const nextProducts = rows.map((row, i) => normalizeProductRow(row, i));
            const nextSig = buildCatalogSignature(nextProducts);
            const didChange = catalogLoaded && nextSig !== catalogSnapshotSig;
            catalogProducts = nextProducts;
            catalogSnapshotSig = nextSig;
            catalogLoaded = true;
            saveCatalogCache(rows);
            updateCartBadges();
            updateWishlistBadges();
            if (didChange && !force && appMain) {
              const curPath = window.location.pathname.replace(/\/+$/, "") || "/";
              const activeTag = document.activeElement ? document.activeElement.tagName : "";
              const isEditing =
                appMain.contains(document.activeElement) &&
                ["INPUT", "TEXTAREA", "SELECT"].includes(activeTag);
              const isCatalogRoute =
                curPath === "/" ||
                curPath === "/products" ||
                curPath.startsWith("/products/") ||
                curPath === "/wishlist";
              if (isCatalogRoute && !isEditing) {
                renderRoute();
              }
            }
            return catalogProducts;
          }
        }
      } catch {}

      if (!catalogLoaded) {
        const fallback = Array.isArray(DATA.products) ? DATA.products : [];
        catalogProducts = fallback.map((row, i) => normalizeProductRow(row, i));
        catalogSnapshotSig = buildCatalogSignature(catalogProducts);
        catalogLoaded = true;
        updateCartBadges();
        updateWishlistBadges();
      }
      return catalogProducts;
    })();

    return catalogLoadPromise;
  }

  let razorpaySdkPromise = null;
  function loadRazorpaySdk() {
    if (window.Razorpay) return Promise.resolve();
    if (razorpaySdkPromise) return razorpaySdkPromise;
    razorpaySdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        razorpaySdkPromise = null;
        reject(new Error("Could not load Razorpay Checkout. Please check your connection and try again."));
      };
      document.head.appendChild(script);
    });
    return razorpaySdkPromise;
  }

  async function ensureCatalogLoaded() {
    if (catalogLoaded) return catalogProducts;
    return fetchLiveCatalog(false);
  }

  function getCatalogProducts() {
    return catalogProducts;
  }

  function getProductBySlug(slug) {
    return catalogProducts.find((p) => p.slug === slug) || null;
  }

  function matchesAudience(product, audienceFilter) {
    if (!audienceFilter || audienceFilter === "all") return true;
    if (audienceFilter === "men") return product.audience === "men" || product.audience === "unisex";
    if (audienceFilter === "women") return product.audience === "women" || product.audience === "unisex";
    if (audienceFilter === "unisex") return product.audience === "unisex";
    return true;
  }

  // --- Normalized 100-Point Theme, Synergy & Audience Recommendation Engine ---
  function scoreRecommendation(current, candidate, mode = "mixed") {
    if (!current || !candidate) return { eligible: false, score: -1, reasons: ["Missing product"], matchedThemes: [] };
    if (candidate.slug === current.slug) return { eligible: false, score: -1, reasons: ["Current item"], matchedThemes: [] };
    if (candidate.isActive === false) return { eligible: false, score: -1, reasons: ["Inactive listing"], matchedThemes: [] };
    if (candidate.stock <= 0 || !candidate.inStock) return { eligible: false, score: -1, reasons: ["Out of stock"], matchedThemes: [] };

    // Audience Gate
    if (current.audience === "men" && candidate.audience === "women") {
      return { eligible: false, score: -1, reasons: ["Excluded: Women-only item on Men's product"], matchedThemes: [] };
    }
    if (current.audience === "women" && candidate.audience === "men") {
      return { eligible: false, score: -1, reasons: ["Excluded: Men-only item on Women's product"], matchedThemes: [] };
    }

    const curThemesMap = new Map(
      (current.themes || []).map((t) => [String(t).trim().toLowerCase(), String(t).trim()])
    );
    const candThemeKeys = new Set(
      (candidate.themes || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean)
    );
    const matchedThemes = [];
    candThemeKeys.forEach((key) => {
      if (curThemesMap.has(key)) {
        matchedThemes.push(curThemesMap.get(key));
      }
    });

    const sameCat = candidate.primaryCategory === current.primaryCategory;
    const isSynergy = Boolean(
      CATEGORY_SYNERGY_PAIRS[current.primaryCategory] &&
      CATEGORY_SYNERGY_PAIRS[current.primaryCategory].has(candidate.primaryCategory)
    );
    const curHasGifting = curThemesMap.has("gifting");
    const isGiftingHamperCrossSell = curHasGifting && candidate.primaryCategory === "hamper";

    if (mode === "similar") {
      if (!sameCat) {
        return { eligible: false, score: -1, reasons: ["Different category"], matchedThemes };
      }
    } else if (mode === "cross-sell") {
      if (sameCat || (!isSynergy && !isGiftingHamperCrossSell)) {
        return { eligible: false, score: -1, reasons: ["Not a complementary cross-sell pair"], matchedThemes };
      }
    }

    let score = 0;
    const reasons = [];

    // 1. Audience Fit (max 15)
    const audPts = candidate.audience === current.audience ? 15 : 11;
    score += audPts;
    reasons.push(`Audience (${getAudienceLabel(candidate.audience)}) +${audPts}`);

    // 2. Theme Jaccard Similarity (max 35)
    const unionSize = new Set([...curThemesMap.keys(), ...candThemeKeys]).size;
    if (unionSize > 0 && matchedThemes.length > 0) {
      const themePts = Math.round((matchedThemes.length / unionSize) * 35);
      score += themePts;
      reasons.push(`Themes: ${matchedThemes.join(", ")} (+${themePts})`);
    }

    // 3. Category & Cross-Sell Synergy (max 25)
    if (mode === "similar") {
      score += 25;
      reasons.push(`Same Category (${getCoreCategoryName(candidate.primaryCategory)}) +25`);
    } else if (mode === "cross-sell") {
      score += 25;
      reasons.push(
        isGiftingHamperCrossSell
          ? "Gifting Hamper Pair +25"
          : `Complete the Look (${getCoreCategoryName(current.primaryCategory)} ↔ ${getCoreCategoryName(candidate.primaryCategory)}) +25`
      );
    } else if (isSynergy || isGiftingHamperCrossSell) {
      score += 25;
      reasons.push(`Cross-Sell Pair (${getCoreCategoryName(current.primaryCategory)} ↔ ${getCoreCategoryName(candidate.primaryCategory)}) +25`);
    } else if (sameCat) {
      score += 22;
      reasons.push(`Same Category (${getCoreCategoryName(candidate.primaryCategory)}) +22`);
    }

    // 4. Smooth Price Proximity within ±60% (max 15)
    if (current.price > 0) {
      const ratio = Math.abs(candidate.price - current.price) / (current.price * 0.6);
      const pricePts = Math.round(15 * Math.max(0, 1 - ratio));
      if (pricePts > 0) {
        score += pricePts;
        reasons.push(`Price Fit +${pricePts}`);
      }
    }

    // 5. Material Finish / Bestseller / Healthy Stock boost (max 10)
    if (current.material && candidate.material === current.material) {
      score += 5;
      reasons.push("Matching Finish +5");
    }
    if (BESTSELLERS_SLUGS.includes(candidate.slug) || candidate.isNew) {
      score += 3;
      reasons.push("Trending / New +3");
    }
    if (candidate.stock >= 5) {
      score += 2;
      reasons.push("Healthy Stock +2");
    }

    return { eligible: true, score, reasons, matchedThemes };
  }

  function getRecommendedProducts(currentProduct, limit = 4, sourcePool = catalogProducts, mode = "mixed") {
    if (!currentProduct) return [];
    const scored = sourcePool
      .map((candidate) => {
        const evalRes = scoreRecommendation(currentProduct, candidate, mode);
        return { product: candidate, ...evalRes };
      })
      .filter((entry) => entry.eligible);

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.matchedThemes.length !== a.matchedThemes.length) return b.matchedThemes.length - a.matchedThemes.length;
      if (b.product.stock !== a.product.stock) return b.product.stock - a.product.stock;
      return a.product.orderIndex - b.product.orderIndex;
    });

    return scored.slice(0, limit);
  }

  function getPdpRecommendationShelves(product, sourcePool = catalogProducts) {
    if (!product) return { similar: [], crossSell: [] };
    const similar = getRecommendedProducts(product, 4, sourcePool, "similar");
    const similarSlugs = new Set(similar.map((e) => e.product.slug));
    const crossPool = getRecommendedProducts(product, 16, sourcePool, "cross-sell").filter(
      (e) => !similarSlugs.has(e.product.slug)
    );

    const picked = [];
    const pickedSlugs = new Set();
    const catCounts = new Map();
    for (const entry of crossPool) {
      if (picked.length >= 4) break;
      const cat = entry.product.primaryCategory;
      const count = catCounts.get(cat) || 0;
      if (count < 2) {
        picked.push(entry);
        pickedSlugs.add(entry.product.slug);
        catCounts.set(cat, count + 1);
      }
    }
    if (picked.length < 4) {
      for (const entry of crossPool) {
        if (picked.length >= 4) break;
        if (!pickedSlugs.has(entry.product.slug)) {
          picked.push(entry);
          pickedSlugs.add(entry.product.slug);
        }
      }
    }

    return { similar, crossSell: picked };
  }

  function getCartRecommendedProducts(cartItems, limit = 4) {
    const cartSlugs = new Set(cartItems.map((c) => c.product.slug));
    const anchors = cartItems.map((c) => c.product);
    if (anchors.length === 0) return [];

    const scoredMap = new Map();
    catalogProducts.forEach((candidate) => {
      if (cartSlugs.has(candidate.slug) || candidate.stock <= 0 || !candidate.inStock || !candidate.isActive) return;

      let bestEval = null;
      let totalScore = 0;
      let eligibleCount = 0;

      for (const anchor of anchors) {
        const res = scoreRecommendation(anchor, candidate, "mixed");
        if (!res.eligible) continue; // Skip incompatible anchor instead of discarding for mixed-gender carts
        eligibleCount += 1;
        totalScore += res.score;
        if (!bestEval || res.score > bestEval.score) bestEval = res;
      }

      if (eligibleCount > 0 && bestEval) {
        let avgScore = totalScore / anchors.length;
        if (candidate.audience === "unisex") avgScore += 6;
        if (candidate.primaryCategory === "hamper") avgScore += 8;
        scoredMap.set(candidate.slug, {
          product: candidate,
          score: Math.round(avgScore),
          matchedThemes: bestEval.matchedThemes
        });
      }
    });

    return Array.from(scoredMap.values())
      .sort((a, b) => b.score - a.score || b.product.stock - a.product.stock)
      .slice(0, limit)
      .map((entry) => entry.product);
  }

  // --- Coupon & Discount Pricing ---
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, contact, mode })
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data && data.found ? data.order : null;
  }

  let adminRefreshPromise = null;

  function loadAdminSession() {
    localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    try {
      const raw = safeJsonParseLocal(sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY), null);
      if (raw && typeof raw.access_token === "string") {
        const claims = parseJwtPayload(raw.access_token);
        const isNotExpired = claims && typeof claims.exp === "number" && claims.exp * 1000 > Date.now() + 10000;
        const isAdmin = claims && claims.app_metadata && claims.app_metadata.role === "admin";
        if (isNotExpired && isAdmin) {
          return raw;
        }
        if (isAdmin && raw.refresh_token) {
          return null;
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
    const existing = safeJsonParseLocal(sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY), null);
    const claims = parseJwtPayload(session.access_token);
    const expiresAt =
      claims && typeof claims.exp === "number"
        ? claims.exp * 1000
        : session.expires_in
          ? Date.now() + (session.expires_in - 60) * 1000
          : Date.now() + 3500 * 1000;
    const saved = {
      access_token: session.access_token,
      refresh_token: session.refresh_token || (existing && existing.refresh_token) || "",
      expires_at: expiresAt,
      email: (claims && claims.email) || ""
    };
    sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(saved));
    return saved;
  }

  async function refreshAdminSession() {
    if (adminRefreshPromise) return adminRefreshPromise;
    const raw = safeJsonParseLocal(sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY), null);
    if (!raw || typeof raw.refresh_token !== "string" || !raw.refresh_token) {
      saveAdminSession(null);
      return null;
    }
    adminRefreshPromise = (async () => {
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({ refresh_token: raw.refresh_token })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.access_token) {
          saveAdminSession(null);
          return null;
        }
        const claims = parseJwtPayload(data.access_token);
        if (!claims || !claims.app_metadata || claims.app_metadata.role !== "admin") {
          saveAdminSession(null);
          return null;
        }
        return saveAdminSession(data);
      } catch {
        return null;
      } finally {
        adminRefreshPromise = null;
      }
    })();
    return adminRefreshPromise;
  }

  async function getValidAdminToken(fallbackToken) {
    const raw = safeJsonParseLocal(sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY), null);
    if (raw && typeof raw.access_token === "string") {
      const claims = parseJwtPayload(raw.access_token);
      const isAdmin = claims && claims.app_metadata && claims.app_metadata.role === "admin";
      if (isAdmin && claims && typeof claims.exp === "number") {
        if (claims.exp * 1000 > Date.now() + 60000) {
          return raw.access_token;
        }
        if (raw.refresh_token) {
          const refreshed = await refreshAdminSession();
          if (refreshed && refreshed.access_token) {
            return refreshed.access_token;
          }
        }
      }
    }
    return fallbackToken || "";
  }

  async function fetchWithAdminAuth(makeRequest, fallbackToken, fallbackMsg) {
    let token = await getValidAdminToken(fallbackToken);
    if (!token) {
      saveAdminSession(null);
      throw new Error("Session expired. Please sign in again.");
    }
    let res = await makeRequest(token);
    if (res.status === 401) {
      const refreshed = await refreshAdminSession();
      if (refreshed && refreshed.access_token) {
        token = refreshed.access_token;
        res = await makeRequest(token);
      }
    }
    await handleAdminResponse(res, fallbackMsg);
    return res;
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
    const claims = parseJwtPayload(data.access_token);
    if (!claims || !claims.app_metadata || claims.app_metadata.role !== "admin") {
      await supabaseAdminSignOut(data.access_token);
      throw new Error("Signed in, but this account does not have admin role permissions.");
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

  function adminHeaders(accessToken, extra = {}) {
    return {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${accessToken}`,
      ...extra
    };
  }

  async function handleAdminResponse(res, fallbackMsg) {
    if (res.status === 401) {
      saveAdminSession(null);
      throw new Error("Session expired. Please sign in again.");
    }
    if (!res.ok) {
      let msg = `${fallbackMsg} (${res.status})`;
      try {
        const err = await res.json();
        if (err && (err.message || err.error)) msg = err.message || err.error;
      } catch {}
      throw new Error(msg);
    }
    return true;
  }

  async function supabaseAdminFetchOrders(accessToken) {
    const res = await fetchWithAdminAuth(
      (tok) => fetch(`${SUPABASE_URL}/rest/v1/orders?select=*&order=created_at.desc`, { headers: adminHeaders(tok) }),
      accessToken,
      "Could not load orders"
    );
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? data : [];
  }

  async function supabaseAdminUpdateOrder(accessToken, rowId, patch) {
    if (!isValidUuid(rowId)) throw new Error("Invalid order identifier");
    const allowedPatch = {
      status: String(patch.status || "").trim().slice(0, 140),
      tracking_id: String(patch.tracking_id || "").trim().slice(0, 80) || null,
      tracking_note: String(patch.tracking_note || "").trim().slice(0, 200) || null
    };
    await fetchWithAdminAuth(
      (tok) =>
        fetch(`${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(rowId)}`, {
          method: "PATCH",
          headers: adminHeaders(tok, {
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          }),
          body: JSON.stringify(allowedPatch)
        }),
      accessToken,
      "Update failed"
    );
    return true;
  }

  async function supabaseAdminDeleteOrder(accessToken, rowId) {
    if (!isValidUuid(rowId)) throw new Error("Invalid order identifier");
    await fetchWithAdminAuth(
      (tok) =>
        fetch(`${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(rowId)}`, {
          method: "DELETE",
          headers: adminHeaders(tok, { Prefer: "return=minimal" })
        }),
      accessToken,
      "Delete failed"
    );
    return true;
  }

  async function supabaseAdminFetchProducts(accessToken) {
    const res = await fetchWithAdminAuth(
      (tok) => fetch(`${SUPABASE_URL}/rest/v1/products?select=*&order=created_at.desc`, { headers: adminHeaders(tok) }),
      accessToken,
      "Could not load products"
    );
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? data.map((row, idx) => normalizeProductRow(row, idx)) : [];
  }

  async function supabaseAdminSaveProduct(accessToken, payload, existingId = null) {
    const isEdit = Boolean(existingId);
    if (isEdit && !isValidUuid(existingId)) {
      throw new Error("Invalid product identifier");
    }
    const cleanPayload = {
      ...payload,
      updated_at: new Date().toISOString()
    };
    const url = isEdit
      ? `${SUPABASE_URL}/rest/v1/products?id=eq.${encodeURIComponent(existingId)}`
      : `${SUPABASE_URL}/rest/v1/products`;

    const res = await fetchWithAdminAuth(
      (tok) =>
        fetch(url, {
          method: isEdit ? "PATCH" : "POST",
          headers: adminHeaders(tok, {
            "Content-Type": "application/json",
            Prefer: "return=representation"
          }),
          body: JSON.stringify(cleanPayload)
        }),
      accessToken,
      isEdit ? "Failed to update product" : "Failed to create product"
    );
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) && rows[0] ? normalizeProductRow(rows[0], 0) : null;
  }

  async function supabaseAdminPatchProduct(accessToken, rowId, patch) {
    if (!isValidUuid(rowId)) throw new Error("Invalid product identifier");
    await fetchWithAdminAuth(
      (tok) =>
        fetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${encodeURIComponent(rowId)}`, {
          method: "PATCH",
          headers: adminHeaders(tok, {
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          }),
          body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() })
        }),
      accessToken,
      "Product update failed"
    );
    return true;
  }

  function extractStorageObjectPath(publicUrl) {
    const prefix = `${SUPABASE_URL}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
    if (!String(publicUrl || "").startsWith(prefix)) return null;
    return decodeURIComponent(String(publicUrl).slice(prefix.length).split("#")[0].split("?")[0]);
  }

  async function supabaseAdminUploadProductImage(accessToken, file, slugHint = "item") {
    if (!file || !ALLOWED_IMAGE_MIME.has(file.type)) {
      throw new Error(`${file ? file.name : "File"}: Only JPG, PNG, or WebP images are allowed.`);
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`${file.name}: Exceeds 2 MB limit.`);
    }
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const safeSlug = slugifyName(slugHint) || "product";
    const rand = Math.random().toString(36).slice(2, 8);
    const objectPath = `${safeSlug}/${Date.now()}-${rand}.${ext}`;

    await fetchWithAdminAuth(
      (tok) =>
        fetch(`${SUPABASE_URL}/storage/v1/object/${PRODUCT_IMAGES_BUCKET}/${objectPath}`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${tok}`,
            "Content-Type": file.type,
            "x-upsert": "true"
          },
          body: file
        }),
      accessToken,
      `Upload failed for ${file.name}`
    );
    return `${SUPABASE_URL}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${objectPath}`;
  }

  async function supabaseAdminDeleteStorageImage(accessToken, publicUrl) {
    const objectPath = extractStorageObjectPath(publicUrl);
    if (!objectPath) return false;
    try {
      const token = await getValidAdminToken(accessToken);
      if (!token) return false;
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${PRODUCT_IMAGES_BUCKET}/${objectPath}`, {
        method: "DELETE",
        headers: adminHeaders(token)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function supabaseAdminDeleteProduct(accessToken, product) {
    if (!product || !isValidUuid(product.id)) throw new Error("Invalid product identifier");
    await fetchWithAdminAuth(
      (tok) =>
        fetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${encodeURIComponent(product.id)}`, {
          method: "DELETE",
          headers: adminHeaders(tok, { Prefer: "return=minimal" })
        }),
      accessToken,
      "Failed to delete product"
    );
    for (const imgUrl of product.images || []) {
      await supabaseAdminDeleteStorageImage(accessToken, imgUrl);
    }
    return true;
  }

  async function supabaseAdminFetchTickets(accessToken) {
    const res = await fetchWithAdminAuth(
      (tok) => fetch(`${SUPABASE_URL}/rest/v1/support_tickets?select=*&order=updated_at.desc`, { headers: adminHeaders(tok) }),
      accessToken,
      "Could not load support tickets"
    );
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? data : [];
  }

  async function supabaseAdminUpdateTicketStatus(accessToken, rowId, status) {
    if (!isValidUuid(rowId)) throw new Error("Invalid ticket identifier");
    await fetchWithAdminAuth(
      (tok) =>
        fetch(`${SUPABASE_URL}/rest/v1/support_tickets?id=eq.${encodeURIComponent(rowId)}`, {
          method: "PATCH",
          headers: adminHeaders(tok, {
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          }),
          body: JSON.stringify({ status, updated_at: new Date().toISOString() })
        }),
      accessToken,
      "Could not update ticket status"
    );
    return true;
  }

  async function supabaseAdminSendTicketReply(accessToken, ticketId, replyMessage, status) {
    const res = await fetchWithAdminAuth(
      (tok) =>
        fetch("/.netlify/functions/ticket-reply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tok}`
          },
          body: JSON.stringify({
            id: isValidUuid(ticketId) ? ticketId : undefined,
            ticketId: !isValidUuid(ticketId) ? ticketId : undefined,
            replyMessage,
            status
          })
        }),
      accessToken,
      "Could not send reply"
    );
    const data = await res.json().catch(() => ({}));
    if (!data.sent) {
      throw new Error(data.error || "Could not send reply");
    }
    return data;
  }

  // --- Customer Auth & Session Storage (isolated from Admin sessionStorage) ---
  let customerRefreshPromise = null;

  function loadCustomerSessionRaw() {
    return safeJsonParseLocal(localStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY), null);
  }

  function loadCustomerSession() {
    try {
      const raw = loadCustomerSessionRaw();
      if (raw && typeof raw.access_token === "string") {
        const claims = parseJwtPayload(raw.access_token);
        const isNotExpired = claims && typeof claims.exp === "number" && claims.exp * 1000 > Date.now() + 10000;
        const userId = raw.user_id || (claims && claims.sub) || "";
        if (isNotExpired && userId) {
          return { ...raw, user_id: userId };
        }
        if (userId && raw.refresh_token) {
          return null;
        }
      }
    } catch {}
    localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
    return null;
  }

  function saveCustomerSession(authData, overrideUsername = "") {
    if (!authData || !authData.access_token) {
      localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
      updateHeaderAccountUI();
      return null;
    }
    const existing = loadCustomerSessionRaw();
    const claims = parseJwtPayload(authData.access_token);
    const userObj = authData.user || {};
    const userId = userObj.id || (claims && claims.sub) || (existing && existing.user_id) || "";
    const email = (userObj.email || (claims && claims.email) || (existing && existing.email) || "").toLowerCase();
    const metaUsername =
      (overrideUsername && String(overrideUsername).trim()) ||
      (userObj.user_metadata && userObj.user_metadata.username) ||
      (claims && claims.user_metadata && claims.user_metadata.username) ||
      (existing && existing.username) ||
      (email ? email.split("@")[0] : "Member");
    const expiresAt =
      claims && typeof claims.exp === "number"
        ? claims.exp * 1000
        : authData.expires_in
          ? Date.now() + (authData.expires_in - 60) * 1000
          : Date.now() + 3500 * 1000;
    const saved = {
      access_token: authData.access_token,
      refresh_token: authData.refresh_token || (existing && existing.refresh_token) || "",
      expires_at: expiresAt,
      user_id: userId,
      email,
      username: String(metaUsername).slice(0, 40)
    };
    localStorage.setItem(CUSTOMER_SESSION_STORAGE_KEY, JSON.stringify(saved));
    updateHeaderAccountUI();
    return saved;
  }

  async function getValidCustomerSession() {
    const raw = loadCustomerSessionRaw();
    if (!raw || typeof raw.access_token !== "string") {
      return null;
    }
    const claims = parseJwtPayload(raw.access_token);
    const userId = raw.user_id || (claims && claims.sub) || "";
    if (claims && typeof claims.exp === "number" && claims.exp * 1000 > Date.now() + 60000 && userId) {
      return { ...raw, user_id: userId };
    }
    if (!raw.refresh_token) {
      saveCustomerSession(null);
      return null;
    }
    if (customerRefreshPromise) return customerRefreshPromise;
    customerRefreshPromise = (async () => {
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({ refresh_token: raw.refresh_token })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.access_token) {
          saveCustomerSession(null);
          return null;
        }
        return saveCustomerSession(data);
      } catch {
        return null;
      } finally {
        customerRefreshPromise = null;
      }
    })();
    return customerRefreshPromise;
  }

  async function hydrateCustomerProfileUsername(accessToken, userId) {
    if (!accessToken || !userId) return;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/customer_profiles?id=eq.${encodeURIComponent(userId)}&select=username&limit=1`,
        {
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${accessToken}`
          }
        }
      );
      if (!res.ok) return;
      const rows = await res.json().catch(() => []);
      if (Array.isArray(rows) && rows[0] && rows[0].username) {
        const current = loadCustomerSessionRaw();
        if (current && current.access_token) {
          saveCustomerSession(current, rows[0].username);
        }
      }
    } catch {}
  }

  async function customerSignOut() {
    const existing = loadCustomerSessionRaw();
    const token = existing && existing.access_token;
    saveCustomerSession(null);
    if (token) {
      try {
        await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`
          }
        });
      } catch {}
    }
    showToast("Signed out of your Eyeconic account");
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/account" || path === "/cart") {
      renderRoute();
    }
  }

  function updateHeaderAccountUI() {
    const session = loadCustomerSession();
    const signedIn = Boolean(session && session.user_id);
    const labelText = signedIn ? `@${session.username || "Member"}` : "Sign In";
    const drawerText = signedIn ? `@${session.username || "Member"} (Account)` : "Sign In / Register";
    const targetHref = signedIn ? "/account" : "/login";

    ["headerAccountLink", "mobileHeaderAccountLink", "drawerAccountLink"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.setAttribute("href", targetHref);
      }
    });

    document.querySelectorAll("[data-account-label]").forEach((el) => {
      el.textContent = el.closest("#drawerAccountLink") ? drawerText : labelText;
    });
    document.querySelectorAll("[data-account-dot]").forEach((el) => {
      el.classList.toggle("hidden", !signedIn);
    });
    document.querySelectorAll("[data-customer-logout]").forEach((btn) => {
      btn.classList.toggle("hidden", !signedIn);
    });
  }

  async function renderSignup(searchParams = new URLSearchParams(window.location.search)) {
    document.title = "Create Account | Eyeconic";
    setActiveNav("");

    const rawNext = searchParams.get("next");
    const nextPath = rawNext ? sanitizeNextRedirect(rawNext, "/") : "/";
    const loginHref = rawNext ? `/login?next=${encodeURIComponent(nextPath)}` : "/login";

    const existing = await getValidCustomerSession();
    if (existing) {
      if (rawNext) {
        navigateTo(nextPath);
        return;
      }
      navigateTo("/account");
      return;
    }

    appMain.innerHTML = `
      <section class="bg-background py-12 md:py-16">
        <div class="max-w-md mx-auto px-4">
          <div class="bg-[#D7C6B4] border border-border rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
            <div class="text-center space-y-1">
              <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#471D1F]">Eyeconic Member Access</span>
              <h1 class="font-urbanist font-semibold text-2xl text-[#32191D]">Create Account</h1>
              <p class="text-xs font-ibm-plex-sans text-[#6E534F]">Sign up with a username, email, and 6-digit email OTP verification.</p>
            </div>

            <form id="customerSignupForm" class="space-y-3.5">
              <div>
                <label for="signupUsername" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Username</label>
                <input type="text" id="signupUsername" required minlength="2" maxlength="40" autocomplete="username" placeholder="e.g. aarav_styles" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <div>
                <label for="signupEmail" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Email Address</label>
                <input type="email" id="signupEmail" required maxlength="150" autocomplete="email" placeholder="you@example.com" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <div>
                <label for="signupPassword" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Password (min 8 characters)</label>
                <input type="password" id="signupPassword" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="••••••••" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <p id="signupErrorBox" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
              <button type="submit" id="signupSubmitBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                Continue &amp; Send Verification Code
              </button>
            </form>

            <form id="customerSignupOtpForm" class="hidden space-y-3.5">
              <div class="rounded-lg bg-[#EEE2D4] border border-border p-3 text-xs font-ibm-plex-sans text-[#32191D]">
                We sent a 6-digit verification code to <strong id="signupOtpEmailLabel"></strong>.
              </div>
              <div>
                <label for="signupOtpCode" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">6-Digit Email OTP Code</label>
                <input type="text" id="signupOtpCode" required minlength="6" maxlength="12" inputmode="numeric" autocomplete="one-time-code" placeholder="Enter 6-digit code" class="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest text-center text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <p id="signupOtpErrorBox" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
              <button type="submit" id="signupOtpVerifyBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                Verify Email &amp; Continue
              </button>
              <button type="button" id="signupResendOtpBtn" class="w-full py-2 text-xs font-ibm-plex-sans text-[#471D1F] underline cursor-pointer">
                Resend Verification Code
              </button>
            </form>

            <div class="text-center pt-2 border-t border-border text-xs font-ibm-plex-sans text-[#6E534F]">
              Already have an account? <a href="${escapeHtml(loginHref)}" data-link class="font-semibold text-[#471D1F] underline">Sign In</a>
            </div>
          </div>
        </div>
      </section>
    `;

    let pendingEmail = "";
    let pendingUsername = "";

    const signupForm = document.getElementById("customerSignupForm");
    const otpForm = document.getElementById("customerSignupOtpForm");
    const errBox = document.getElementById("signupErrorBox");
    const otpErrBox = document.getElementById("signupOtpErrorBox");

    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.classList.add("hidden");
      const btn = document.getElementById("signupSubmitBtn");
      const username = document.getElementById("signupUsername").value.trim();
      const email = document.getElementById("signupEmail").value.trim().toLowerCase();
      const password = document.getElementById("signupPassword").value;

      if (username.length < 2 || username.length > 40) {
        errBox.textContent = "Username must be 2 to 40 characters.";
        errBox.classList.remove("hidden");
        return;
      }
      if (password.length < 8) {
        errBox.textContent = "Password must be at least 8 characters long.";
        errBox.classList.remove("hidden");
        return;
      }

      btn.disabled = true;
      btn.textContent = "Creating Account...";
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({
            email,
            password,
            data: { username }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.msg || data.error_description || data.message || "Could not create account");
        }

        if (data.access_token) {
          const saved = saveCustomerSession(data, username);
          if (saved) await hydrateCustomerProfileUsername(saved.access_token, saved.user_id);
          showToast(`Welcome to Eyeconic, @${username}!`);
          navigateTo(nextPath);
          return;
        }

        pendingEmail = email;
        pendingUsername = username;
        document.getElementById("signupOtpEmailLabel").textContent = email;
        signupForm.classList.add("hidden");
        otpForm.classList.remove("hidden");
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Continue & Send Verification Code";
      }
    });

    otpForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      otpErrBox.classList.add("hidden");
      const verifyBtn = document.getElementById("signupOtpVerifyBtn");
      const token = document.getElementById("signupOtpCode").value.trim();

      verifyBtn.disabled = true;
      verifyBtn.textContent = "Verifying...";
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({
            email: pendingEmail,
            token,
            type: "signup"
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token) {
          throw new Error(data.msg || data.error_description || data.message || "Invalid or expired verification code");
        }
        const saved = saveCustomerSession(data, pendingUsername);
        if (saved) await hydrateCustomerProfileUsername(saved.access_token, saved.user_id);
        showToast(`Email verified — welcome @${(saved && saved.username) || pendingUsername}!`);
        navigateTo(nextPath);
      } catch (err) {
        otpErrBox.textContent = err.message;
        otpErrBox.classList.remove("hidden");
      } finally {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Verify Email & Continue";
      }
    });

    document.getElementById("signupResendOtpBtn").addEventListener("click", async () => {
      if (!pendingEmail) return;
      otpErrBox.classList.add("hidden");
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/resend`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({ type: "signup", email: pendingEmail })
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.msg || d.message || "Unable to resend code right now");
        }
        showToast("Verification code re-sent to your email");
      } catch (err) {
        otpErrBox.textContent = err.message;
        otpErrBox.classList.remove("hidden");
      }
    });
  }

  async function renderLogin(searchParams = new URLSearchParams(window.location.search)) {
    document.title = "Sign In | Eyeconic";
    setActiveNav("");

    const rawNext = searchParams.get("next");
    const nextPath = rawNext ? sanitizeNextRedirect(rawNext, "/") : "/";
    const signupHref = rawNext ? `/signup?next=${encodeURIComponent(nextPath)}` : "/signup";

    const existing = await getValidCustomerSession();
    if (existing) {
      if (rawNext) {
        navigateTo(nextPath);
        return;
      }
      navigateTo("/account");
      return;
    }

    appMain.innerHTML = `
      <section class="bg-background py-12 md:py-16">
        <div class="max-w-md mx-auto px-4">
          <div class="bg-[#D7C6B4] border border-border rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
            <div class="text-center space-y-1">
              <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#471D1F]">Eyeconic Account</span>
              <h1 class="font-urbanist font-semibold text-2xl text-[#32191D]">Sign In</h1>
              <p class="text-xs font-ibm-plex-sans text-[#6E534F]">Sign in with your password or an email OTP code to complete checkout.</p>
            </div>

            <div class="grid grid-cols-2 bg-[#EEE2D4] p-1 rounded-lg border border-border">
              <button type="button" id="loginTabPasswordBtn" class="py-2 rounded-md text-xs font-ibm-plex-sans font-semibold bg-primary text-primary-foreground cursor-pointer transition-colors">
                Password
              </button>
              <button type="button" id="loginTabOtpBtn" class="py-2 rounded-md text-xs font-ibm-plex-sans font-semibold text-[#471D1F] cursor-pointer transition-colors">
                Email OTP
              </button>
            </div>

            <!-- Password Login -->
            <form id="customerLoginPassForm" class="space-y-3.5">
              <div>
                <label for="loginPassEmail" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Email Address</label>
                <input type="email" id="loginPassEmail" required maxlength="150" autocomplete="email" placeholder="you@example.com" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="loginPassSecret" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D]">Password</label>
                  <button type="button" id="loginForgotPasswordBtn" class="text-[11px] font-ibm-plex-sans text-[#471D1F] underline cursor-pointer">Forgot Password?</button>
                </div>
                <input type="password" id="loginPassSecret" required minlength="8" maxlength="128" autocomplete="current-password" placeholder="••••••••" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <p id="loginPassInfo" class="hidden text-xs font-ibm-plex-sans text-green-800 bg-green-50 border border-green-200 rounded p-2.5"></p>
              <p id="loginPassError" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
              <button type="submit" id="loginPassSubmitBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                Sign In with Password
              </button>
            </form>

            <!-- Email OTP Login -->
            <div id="customerLoginOtpWrap" class="hidden space-y-3.5">
              <form id="customerLoginOtpSendForm" class="space-y-3.5">
                <div>
                  <label for="loginOtpEmail" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Registered Email Address</label>
                  <input type="email" id="loginOtpEmail" required maxlength="150" autocomplete="email" placeholder="you@example.com" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
                </div>
                <p id="loginOtpSendError" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
                <button type="submit" id="loginOtpSendBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                  Send 6-Digit Login Code
                </button>
              </form>

              <form id="customerLoginOtpVerifyForm" class="hidden space-y-3.5">
                <div class="rounded-lg bg-[#EEE2D4] border border-border p-3 text-xs font-ibm-plex-sans text-[#32191D]">
                  If an account exists for <strong id="loginOtpEmailLabel"></strong>, a 6-digit login code has been sent.
                </div>
                <div>
                  <label for="loginOtpCode" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">6-Digit OTP Code</label>
                  <input type="text" id="loginOtpCode" required minlength="6" maxlength="12" inputmode="numeric" autocomplete="one-time-code" placeholder="Enter 6-digit code" class="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest text-center text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
                </div>
                <p id="loginOtpVerifyError" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
                <button type="submit" id="loginOtpVerifyBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                  Verify Code &amp; Sign In
                </button>
                <button type="button" id="loginOtpBackBtn" class="w-full py-1.5 text-xs font-ibm-plex-sans text-[#471D1F] underline cursor-pointer">
                  Use a different email
                </button>
              </form>
            </div>

            <div class="text-center pt-2 border-t border-border text-xs font-ibm-plex-sans text-[#6E534F]">
              New to Eyeconic? <a href="${escapeHtml(signupHref)}" data-link class="font-semibold text-[#471D1F] underline">Create Account</a>
            </div>
          </div>
        </div>
      </section>
    `;

    const tabPassBtn = document.getElementById("loginTabPasswordBtn");
    const tabOtpBtn = document.getElementById("loginTabOtpBtn");
    const passForm = document.getElementById("customerLoginPassForm");
    const otpWrap = document.getElementById("customerLoginOtpWrap");

    const setLoginTab = (mode) => {
      const isPass = mode === "password";
      tabPassBtn.className = `py-2 rounded-md text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors ${isPass ? "bg-primary text-primary-foreground" : "text-[#471D1F]"}`;
      tabOtpBtn.className = `py-2 rounded-md text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors ${!isPass ? "bg-primary text-primary-foreground" : "text-[#471D1F]"}`;
      passForm.classList.toggle("hidden", !isPass);
      otpWrap.classList.toggle("hidden", isPass);
    };

    tabPassBtn.addEventListener("click", () => setLoginTab("password"));
    tabOtpBtn.addEventListener("click", () => setLoginTab("otp"));

    passForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("loginPassError");
      const infoBox = document.getElementById("loginPassInfo");
      const btn = document.getElementById("loginPassSubmitBtn");
      errBox.classList.add("hidden");
      if (infoBox) infoBox.classList.add("hidden");
      btn.disabled = true;
      btn.textContent = "Signing In...";
      try {
        const email = document.getElementById("loginPassEmail").value.trim().toLowerCase();
        const password = document.getElementById("loginPassSecret").value;
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token) {
          throw new Error(data.error_description || data.msg || data.message || "Invalid email or password");
        }
        const saved = saveCustomerSession(data);
        if (saved) await hydrateCustomerProfileUsername(saved.access_token, saved.user_id);
        const latest = loadCustomerSession() || saved;
        showToast(`Signed in as @${(latest && latest.username) || "Member"}`);
        navigateTo(nextPath);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Sign In with Password";
      }
    });

    const forgotBtn = document.getElementById("loginForgotPasswordBtn");
    if (forgotBtn) {
      forgotBtn.addEventListener("click", async () => {
        const errBox = document.getElementById("loginPassError");
        const infoBox = document.getElementById("loginPassInfo");
        errBox.classList.add("hidden");
        if (infoBox) infoBox.classList.add("hidden");
        const email = document.getElementById("loginPassEmail").value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
          errBox.textContent = "Enter your account email above first, then click Forgot Password.";
          errBox.classList.remove("hidden");
          return;
        }
        forgotBtn.disabled = true;
        try {
          await fetch(`${SUPABASE_URL}/auth/v1/recover`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: SUPABASE_KEY
            },
            body: JSON.stringify({ email })
          });
          if (infoBox) {
            infoBox.textContent = "If an account exists for that email, a password recovery link has been sent.";
            infoBox.classList.remove("hidden");
          }
        } catch {
          errBox.textContent = "Unable to send password recovery link right now.";
          errBox.classList.remove("hidden");
        } finally {
          forgotBtn.disabled = false;
        }
      });
    }

    let otpEmail = "";
    const otpSendForm = document.getElementById("customerLoginOtpSendForm");
    const otpVerifyForm = document.getElementById("customerLoginOtpVerifyForm");
    const otpSendErr = document.getElementById("loginOtpSendError");
    const otpVerifyErr = document.getElementById("loginOtpVerifyError");

    otpSendForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      otpSendErr.classList.add("hidden");
      const btn = document.getElementById("loginOtpSendBtn");
      otpEmail = document.getElementById("loginOtpEmail").value.trim().toLowerCase();
      btn.disabled = true;
      btn.textContent = "Sending Code...";
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/otp`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({ email: otpEmail, create_user: false })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const rawMsg = String(data.msg || data.error_description || data.message || "");
          // Never reveal whether an email is registered (prevent account enumeration)
          if (rawMsg.toLowerCase().includes("signup") || res.status === 422 || res.status === 400) {
            document.getElementById("loginOtpEmailLabel").textContent = otpEmail;
            otpSendForm.classList.add("hidden");
            otpVerifyForm.classList.remove("hidden");
            return;
          }
          throw new Error(rawMsg || "Could not process OTP request right now");
        }
        document.getElementById("loginOtpEmailLabel").textContent = otpEmail;
        otpSendForm.classList.add("hidden");
        otpVerifyForm.classList.remove("hidden");
      } catch (err) {
        otpSendErr.textContent = err.message;
        otpSendErr.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Send 6-Digit Login Code";
      }
    });

    otpVerifyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      otpVerifyErr.classList.add("hidden");
      const btn = document.getElementById("loginOtpVerifyBtn");
      const token = document.getElementById("loginOtpCode").value.trim();
      btn.disabled = true;
      btn.textContent = "Verifying...";
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY
          },
          body: JSON.stringify({ email: otpEmail, token, type: "email" })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token) {
          throw new Error(data.msg || data.error_description || data.message || "Invalid or expired OTP code");
        }
        const saved = saveCustomerSession(data);
        if (saved) await hydrateCustomerProfileUsername(saved.access_token, saved.user_id);
        const latest = loadCustomerSession() || saved;
        showToast(`Signed in as @${(latest && latest.username) || "Member"}`);
        navigateTo(nextPath);
      } catch (err) {
        otpVerifyErr.textContent = err.message;
        otpVerifyErr.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Verify Code & Sign In";
      }
    });

    document.getElementById("loginOtpBackBtn").addEventListener("click", () => {
      otpVerifyForm.classList.add("hidden");
      otpSendForm.classList.remove("hidden");
    });
  }

  async function renderAccount() {
    document.title = "My Account | Eyeconic";
    setActiveNav("");

    const session = await getValidCustomerSession();
    if (!session) {
      navigateTo("/login?next=/account");
      return;
    }

    await hydrateCustomerProfileUsername(session.access_token, session.user_id);
    const active = loadCustomerSession() || session;

    let myOrders = [];
    try {
      const ordRes = await fetch(
        `${SUPABASE_URL}/rest/v1/orders?user_id=eq.${encodeURIComponent(active.user_id)}&select=order_id,status,tracking_id,tracking_note,total,items,created_at&order=created_at.desc`,
        {
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${active.access_token}`
          }
        }
      );
      if (ordRes.ok) {
        const rows = await ordRes.json().catch(() => []);
        if (Array.isArray(rows)) myOrders = rows;
      }
    } catch {}

    const ordersHtml = myOrders.length
      ? myOrders
          .map(
            (ord) => `
              <div class="rounded-lg bg-[#FAF5EF] border border-border p-4 space-y-1.5 text-xs font-ibm-plex-sans">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-mono font-bold text-[#32191D]">${escapeHtml(ord.order_id)}</span>
                  <span class="font-semibold text-[#471D1F]">₹${formatINR(ord.total)}</span>
                </div>
                <p class="text-[#32191D]">${escapeHtml(ord.status || "Confirmed")}</p>
                ${ord.tracking_id ? `<p class="font-mono text-[11px] text-green-800">India Post ID: <strong>${escapeHtml(ord.tracking_id)}</strong></p>` : ""}
                <p class="text-[11px] text-[#6E534F]">${Array.isArray(ord.items) ? ord.items.map((it) => `${Number(it.qty)}x ${escapeHtml(it.name || it.slug)}`).join(" · ") : ""}</p>
              </div>
            `
          )
          .join("")
      : `<div class="rounded-lg bg-[#FAF5EF] border border-dashed border-border p-6 text-center text-xs font-ibm-plex-sans text-[#6E534F]">No orders linked to this account yet.</div>`;

    appMain.innerHTML = `
      <section class="bg-background py-10 md:py-14">
        <div class="max-w-3xl mx-auto px-4 space-y-6">
          <div class="bg-[#D7C6B4] border border-border rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#471D1F]">Signed In Member</span>
              <h1 class="font-urbanist font-semibold text-2xl text-[#32191D]">@${escapeHtml(active.username || "Member")}</h1>
              <p class="text-xs font-ibm-plex-sans text-[#6E534F]">${escapeHtml(active.email)}</p>
            </div>
            <div class="flex items-center gap-2.5">
              <a href="/cart" data-link class="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-ibm-plex-sans font-semibold hover:bg-primary/90">View Cart</a>
              <button type="button" id="accountPageSignOutBtn" class="px-4 py-2 rounded-lg border border-border bg-white text-xs font-ibm-plex-sans font-semibold text-red-700 hover:bg-red-50 cursor-pointer">Sign Out</button>
            </div>
          </div>

          <div class="bg-[#D7C6B4] border border-border rounded-xl p-6 space-y-4">
            <h2 class="font-urbanist font-semibold text-lg text-[#32191D]">Your Orders (${myOrders.length})</h2>
            <div class="space-y-3">${ordersHtml}</div>
          </div>
        </div>
      </section>
    `;

    const signOutBtn = document.getElementById("accountPageSignOutBtn");
    if (signOutBtn) {
      signOutBtn.addEventListener("click", customerSignOut);
    }
  }

  // --- Wishlist Storage ---
  function loadWishlist() {
    const parsed = safeJsonParseLocal(localStorage.getItem(WISHLIST_STORAGE_KEY), []);
    if (!Array.isArray(parsed)) return [];
    const slugs = parsed.filter((slug) => typeof slug === "string" && slug.trim().length > 0);
    if (!catalogLoaded) return slugs;
    return slugs.filter((slug) => getProductBySlug(slug));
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

  // --- Shared Navigation & Category Lookup ---
  function renderSharedNavigation() {
    const desktopNav = document.getElementById("desktopSecondaryNav");
    const mobileNav = document.getElementById("mobileDrawerNav");
    const footerCats = document.getElementById("footerCategoriesList");

    if (desktopNav && navItems.length > 0) {
      desktopNav.innerHTML = navItems
        .map(
          (item) => `
            <a href="${escapeHtml(item.href)}" data-link data-nav-key="${escapeHtml(item.key)}" class="relative px-3 py-1.5 rounded-full text-[12.5px] xl:text-[13px] font-ibm-plex-sans tracking-wide text-[#471D1F] hover:text-[#32191D] hover:bg-[#EEE2D4]/75 transition-all whitespace-nowrap shrink-0">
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
      const items = [
        ...coreCategories.map((c) => ({
          label: c.name,
          href: `/products?category=${encodeURIComponent(c.slug)}`
        })),
        { label: "Women's Collection", href: "/products?audience=women" },
        { label: "Men's Collection", href: "/products?audience=men" }
      ];
      footerCats.innerHTML = items
        .map((it) => `<li><a href="${escapeHtml(it.href)}" data-link class="hover:text-[#EEE2D4] transition-colors">${escapeHtml(it.label)}</a></li>`)
        .join("");
    }
  }

  function getCategoryBySlug(slug) {
    const clean = normalizeCategorySlug(slug);
    if (!clean) return null;
    if (mensCollectionCategory && clean === mensCollectionCategory.slug) return mensCollectionCategory;
    if (womensCollectionCategory && clean === womensCollectionCategory.slug) return womensCollectionCategory;
    const mensSub = mensSubcategories.find((c) => c.slug === clean);
    if (mensSub) return mensSub;
    const core = coreCategories.find((c) => c.slug === clean);
    if (core) return core;
    const extra = extraCollections.find((c) => c.slug === clean);
    if (extra) return extra;
    return categories.find((c) => c.slug === clean) || null;
  }

  function showToast(msg) {
    const toast = document.getElementById("toastNotice");
    const toastMsg = document.getElementById("toastMessage");
    if (!toast || !toastMsg) return;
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
      const qtyNum = Math.floor(Number(item.qty));
      if (!Number.isFinite(qtyNum) || qtyNum < 1) continue;
      if (!catalogLoaded) {
        cleaned.push({ slug: item.slug, qty: qtyNum });
        continue;
      }
      const product = getProductBySlug(item.slug);
      if (!product || !product.inStock) continue;
      const maxQty = Math.max(1, product.stock || 1);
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
    const maxQty = Math.max(1, product.stock || 1);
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
      const maxQty = product ? Math.max(1, product.stock || 1) : 10;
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
        el.classList.remove("text-[#471D1F]", "hover:bg-[#EEE2D4]/75");
        el.classList.add("font-semibold", "bg-[#471D1F]", "text-[#EEE2D4]", "shadow-sm");
      } else {
        el.classList.remove("font-semibold", "bg-[#471D1F]", "text-[#EEE2D4]", "shadow-sm");
        el.classList.add("text-[#471D1F]", "hover:bg-[#EEE2D4]/75");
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

  function wireImageSkeletons(root = appMain) {
    if (!root) return;
    root.querySelectorAll(".img-shimmer img").forEach((img) => {
      const wrap = img.closest(".img-shimmer");
      const markReady = () => {
        img.classList.add("is-loaded");
        if (wrap) wrap.classList.add("img-loaded");
      };
      if (img.complete && img.naturalWidth > 0) {
        markReady();
        return;
      }
      img.classList.add("img-fade");
      img.addEventListener("load", markReady, { once: true });
      img.addEventListener(
        "error",
        () => {
          if (!img.dataset.fallbackApplied) {
            img.dataset.fallbackApplied = "1";
            img.src = FALLBACK_PRODUCT_IMAGE;
          }
          markReady();
        },
        { once: true }
      );
    });
  }

  function renderProductCardSkeleton() {
    return `
      <div class="rounded-xl border border-[#B09D8F]/40 bg-[#EEE2D4] overflow-hidden">
        <div class="w-full aspect-[3/4] skeleton-block"></div>
        <div class="p-3.5 space-y-2.5">
          <div class="h-3.5 w-4/5 rounded skeleton-block"></div>
          <div class="h-3 w-1/2 rounded skeleton-block"></div>
          <div class="h-4 w-1/3 rounded skeleton-block mt-2"></div>
        </div>
      </div>
    `;
  }

  function renderLoadingState(path = "/") {
    if (String(path || "").startsWith("/products/")) {
      appMain.innerHTML = `
        <section class="bg-background py-6 md:py-10" aria-busy="true" aria-label="Loading product details">
          <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div class="lg:col-span-7 aspect-square sm:aspect-[4/4.3] rounded-lg skeleton-block"></div>
            <div class="lg:col-span-5 bg-[#D7C6B4] border border-border rounded-lg p-6 md:p-8 space-y-4">
              <div class="h-4 w-28 rounded skeleton-block"></div>
              <div class="h-7 w-4/5 rounded skeleton-block"></div>
              <div class="h-6 w-32 rounded skeleton-block"></div>
              <div class="h-24 w-full rounded-lg skeleton-block"></div>
              <div class="h-12 w-full rounded skeleton-block"></div>
              <div class="h-12 w-full rounded skeleton-block"></div>
            </div>
          </div>
        </section>
      `;
      return;
    }

    appMain.innerHTML = `
      <section class="bg-background py-6 md:py-10" aria-busy="true" aria-label="Loading Eyeconic collection">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 space-y-8">
          <div class="h-40 md:h-52 rounded-2xl skeleton-block opacity-40"></div>
          <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6">
            ${Array.from({ length: 8 }, renderProductCardSkeleton).join("")}
          </div>
        </div>
      </section>
    `;
  }

  // --- Product Card Component ---
  function renderProductCard(product, extraBadgeText = "") {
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
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" decoding="async" fetchpriority="low" class="product-image absolute inset-0 w-full h-full object-cover" ${getImageFrameAttrs(product.image)}>
          </div>
          <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 max-w-[calc(100%-3rem)] font-ibm-plex-sans font-semibold" data-product-badges>
            ${newBadge}${discountBadge}
          </div>
          <button type="button" data-wishlist-toggle="${escapeHtml(product.slug)}" aria-label="Save ${escapeHtml(product.name)} to wishlist" class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#EEE2D4]/90 border border-[#B09D8F]/60 flex items-center justify-center text-[#471D1F] hover:bg-[#EEE2D4] shadow-sm cursor-pointer transition-colors">
            <i class="${saved ? "fas text-red-600" : "far"} fa-heart text-xs"></i>
          </button>
        </div>
        <div class="pt-3 px-3 pb-3.5 lg:pt-3.5 lg:px-3.5 lg:pb-4 flex flex-col bg-[#EEE2D4]">
          <h3 class="font-ibm-plex-sans font-medium text-[#32191D] text-[13.5px] lg:text-[14px] mb-1 leading-snug line-clamp-1 group-hover:text-[#471D1F] transition-colors">${escapeHtml(product.name)}</h3>
          ${extraBadgeText ? `<p class="text-[11px] font-ibm-plex-sans text-[#6E534F] mb-1.5 truncate">${escapeHtml(extraBadgeText)}</p>` : ""}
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

    const products = getCatalogProducts();
    const displayCategories = categories.length > 0 ? categories : coreCategories;

    const desktopSlides = displayCategories
      .map(
        (cat) => `
          <div class="swiper-slide">
            <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block relative rounded-2xl border border-[#B09D8F]/45 overflow-hidden shadow-[0_14px_34px_rgba(30,14,17,0.34)] hover:shadow-[0_22px_48px_rgba(30,14,17,0.5)] transition-all duration-300 h-[440px] img-shimmer">
              <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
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

    const mobileCards = displayCategories
      .map(
        (cat) => `
          <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block w-full relative rounded-xl border border-[#B09D8F]/45 overflow-hidden aspect-[3/4] shadow-[0_10px_24px_rgba(30,14,17,0.28)] img-shimmer">
            <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
            <div class="absolute inset-x-0 bottom-0 min-h-[115px] flex flex-col justify-end items-center text-center px-3 pb-4" style="background: linear-gradient(to top, rgba(50, 25, 29, 0.94) 0%, rgba(71, 29, 31, 0.78) 48%, rgba(71, 29, 31, 0.35) 78%, transparent 100%);">
              <h3 class="text-[#EEE2D4] text-[15px] sm:text-[18px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(cat.name)}</h3>
            </div>
          </a>
        `
      )
      .join("");

    const mensPool = products.filter((p) => matchesAudience(p, "men"));
    const womensPool = products.filter((p) => matchesAudience(p, "women"));
    const mensCount = mensPool.length;
    const womensCount = womensPool.length;

    const mensShowcaseCards = mensSubcategories
      .map((sub) => {
        const targetCat = sub.primaryCategory || "bracelets";
        const subCount = mensPool.filter((p) =>
          sub.slug === "mens-neck-pieces"
            ? p.primaryCategory === "pendant" || p.primaryCategory === "necklace"
            : p.primaryCategory === targetCat
        ).length;
        const href =
          sub.slug === "mens-neck-pieces"
            ? `/products?audience=men&category=pendant`
            : `/products?audience=men&category=${encodeURIComponent(targetCat)}`;
        return `
          <a href="${href}" data-link class="group block relative rounded-2xl border border-[#B09D8F]/45 overflow-hidden aspect-[3/4] shadow-[0_12px_30px_rgba(30,14,17,0.34)] hover:shadow-[0_20px_44px_rgba(30,14,17,0.48)] transition-all duration-300 img-shimmer">
            <img src="${escapeHtml(sub.image)}" alt="${escapeHtml(sub.fullName || sub.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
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
      if (products.length === 0) return [];
      return bundle.slugs
        .map((slug, idx) => getProductBySlug(slug) || products[idx % products.length])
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
      if (items.length === 0) {
        return `<div class="col-span-3 py-8 text-center text-xs font-ibm-plex-sans text-[#D7C6B4]">Curated bundle pieces will appear once catalog products are loaded.</div>`;
      }
      return items
        .map(
          (item) => `
            <a href="/products/${encodeURIComponent(item.slug)}" data-link class="group block rounded-xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-[0_12px_28px_rgba(30,14,17,0.3)] hover:-translate-y-1.5 transition-all duration-300">
              <div class="aspect-[3/4] overflow-hidden bg-[#E4D5C5] img-shimmer">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" ${getImageFrameAttrs(item.image)}>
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
        return `<button type="button" data-bundle-vibe="${escapeHtml(bundle.id)}" class="px-3.5 py-1.5 rounded-full text-xs font-ibm-plex-sans transition-all cursor-pointer ${isActive ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/40 hover:bg-[#EEE2D4]/20 hover:text-[#EEE2D4]"}">${escapeHtml(bundle.label)}</button>`;
      })
      .join("");
    const initialBundleButtonText =
      initialBundlePricing.discount.discountPercent > 0
        ? `Add 3-Piece Bundle (₹${formatINR(initialBundlePricing.discount.finalTotal)} · ${initialBundlePricing.discount.discountPercent}% OFF)`
        : `Add 3-Piece Bundle (₹${formatINR(initialBundlePricing.subtotal)})`;
    const initialBundleNote =
      initialBundlePricing.discount.discountPercent > 0
        ? `Bundle Savings: ${initialBundlePricing.discount.discountPercent}% OFF (${initialBundlePricing.discount.effectiveCode})`
        : "Complete 3-piece curated look";

    const heroHighlightProduct = getProductBySlug("star-promise-necklace") || products[0] || null;
    const ringsBannerImg = (getCategoryBySlug("rings") && getCategoryBySlug("rings").image) || FALLBACK_PRODUCT_IMAGE;
    const braceletsBannerImg = (getCategoryBySlug("bracelets") && getCategoryBySlug("bracelets").image) || FALLBACK_PRODUCT_IMAGE;
    const heroPrimaryCardHtml = heroHighlightProduct
      ? `<a href="/products/${encodeURIComponent(heroHighlightProduct.slug)}" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-xl aspect-[3/4] img-shimmer">
           <img src="${escapeHtml(heroHighlightProduct.image)}" alt="${escapeHtml(heroHighlightProduct.name)}" loading="eager" decoding="async" fetchpriority="high" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" ${getImageFrameAttrs(heroHighlightProduct.image)}>
         </a>`
      : `<a href="/products" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-xl aspect-[3/4] img-shimmer">
           <img src="${escapeHtml((getCategoryBySlug("necklace") && getCategoryBySlug("necklace").image) || FALLBACK_PRODUCT_IMAGE)}" alt="Eyeconic Jewellery" loading="eager" decoding="async" fetchpriority="high" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
         </a>`;

    appMain.innerHTML = `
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
                <a href="/products?audience=women" data-link class="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-transparent border border-[#B09D8F]/65 hover:bg-[#EEE2D4]/15 text-[#EEE2D4] text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider transition-colors">
                  <span>Women (${womensCount})</span>
                </a>
                <a href="/products?audience=men" data-link class="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-transparent border border-[#B09D8F]/65 hover:bg-[#EEE2D4]/15 text-[#EEE2D4] text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider transition-colors">
                  <span>Men (${mensCount})</span>
                </a>
                <a href="/products?category=under-199" data-link class="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-transparent border border-[#B09D8F]/45 hover:bg-[#EEE2D4]/15 text-[#D7C6B4] text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider transition-colors">
                  <span>Under ₹199</span>
                </a>
              </div>
            </div>
            <div class="hidden lg:grid lg:col-span-5 grid-cols-2 gap-4 items-center">
              ${heroPrimaryCardHtml}
              <div class="space-y-4">
                <a href="/products?category=rings" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-lg aspect-square img-shimmer">
                  <img src="${escapeHtml(ringsBannerImg)}" alt="Promise & Tulip Rings" loading="eager" decoding="async" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
                </a>
                <a href="/products?category=bracelets" data-link class="group block rounded-2xl overflow-hidden border border-[#B09D8F]/45 bg-[#EEE2D4] shadow-lg aspect-square img-shimmer">
                  <img src="${escapeHtml(braceletsBannerImg)}" alt="Bracelets" loading="eager" decoding="async" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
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

          <!-- Mobile & Tablet 2-Column Grid -->
          <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:hidden">
            ${mobileCards}
          </div>
        </div>
      </section>

      <!-- Men's Collection Showcase -->
      <section class="bg-background py-8 md:py-12 border-t border-[#B09D8F]/20">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <div class="flex flex-col lg:flex-row lg:items-end justify-between mb-6 md:mb-8 gap-2">
            <div class="text-center lg:text-left">
              <span class="inline-block text-[11px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#D7C6B4] mb-1">Signature Edit (Includes Unisex)</span>
              <h2 class="font-urbanist font-medium text-[26px] md:text-[36px] xl:text-[40px] text-[#EEE2D4] tracking-[-0.02em] leading-tight">
                Men's <span class="font-editorial italic font-semibold text-[#D7C6B4]">Collection</span>
              </h2>
            </div>
            <a href="/products?audience=men" data-link class="inline-flex items-center justify-center lg:justify-start gap-2 text-xs font-ibm-plex-sans uppercase tracking-[0.16em] text-[#D7C6B4] hover:text-[#EEE2D4] border-b border-[#B09D8F]/50 pb-1 self-center lg:self-auto transition-colors">
              <span>Explore All ${mensCount} Men's Pieces</span>
              <i class="fas fa-arrow-right text-[10px]"></i>
            </a>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            ${mensShowcaseCards}
          </div>
        </div>
      </section>

      <!-- Curated 3-Piece Bundles Section -->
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
        : `Add 3-Piece Bundle (₹${formatINR(pricing.subtotal)})`;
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
          wireImageSkeletons(bundleCardsGridEl);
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
    wireImageSkeletons(appMain);
  }

  // --- Products Listing View ---
  function renderProductsListing(searchParams) {
    const rawCatSlug = (searchParams.get("category") || "").trim().toLowerCase();
    const rawAudience = (searchParams.get("audience") || "").trim().toLowerCase();
    const initialThemeRaw = (searchParams.get("theme") || "").trim();
    const initialPriceParam = (searchParams.get("price") || "").trim().toLowerCase();
    const initialSortParam = (searchParams.get("sort") || "").trim().toLowerCase();
    const query = (searchParams.get("q") || "").trim();

    let effectiveCategory = rawCatSlug;
    let initialAudience = ["men", "women", "unisex"].includes(rawAudience) ? rawAudience : "all";
    let initialPriceRange = ["under-199", "200-399", "400-plus"].includes(initialPriceParam) ? initialPriceParam : "all";

    if (rawCatSlug === "mens-accessories") {
      effectiveCategory = "";
      if (initialAudience === "all") initialAudience = "men";
    } else if (rawCatSlug === "womens-collection") {
      effectiveCategory = "";
      if (initialAudience === "all") initialAudience = "women";
    } else if (rawCatSlug.startsWith("mens-")) {
      const subObj = mensSubcategories.find((s) => s.slug === rawCatSlug);
      if (subObj) {
        effectiveCategory = subObj.primaryCategory || "";
        if (initialAudience === "all") initialAudience = "men";
      }
    } else if (rawCatSlug) {
      effectiveCategory = normalizeCategorySlug(rawCatSlug);
    }

    // Unify Under ₹199 price-tier category & sidebar price filter so changing price radio never gets trapped at 0
    if (effectiveCategory === "under-199") {
      effectiveCategory = "";
      if (initialPriceRange === "all") initialPriceRange = "under-199";
    }

    const state = {
      audience: initialAudience,
      selectedThemes: initialThemeRaw
        ? initialThemeRaw.split(",").map((s) => s.trim()).filter(Boolean)
        : [],
      inStockOnly: searchParams.get("instock") === "1",
      newArrivalsOnly: searchParams.get("new") === "1",
      priceRange: initialPriceRange,
      sortBy: ["newest", "oldest", "price-asc", "price-desc", "name-asc", "name-desc"].includes(initialSortParam)
        ? initialSortParam
        : "newest"
    };

    const products = getCatalogProducts();

    function getListingHeaderMeta() {
      const catSlugForLookup = rawCatSlug.startsWith("mens-") && rawCatSlug !== "mens-accessories" ? rawCatSlug : effectiveCategory;
      const catObj =
        (catSlugForLookup ? getCategoryBySlug(catSlugForLookup) : null) ||
        (state.priceRange === "under-199" && !effectiveCategory ? getCategoryBySlug("under-199") : null);

      let titleText = "All Jewellery";
      let subtitleText = "Anti-tarnish rings, necklaces, pendants, charms, earrings, bracelets, nose rings, waist chains & hampers";

      if (query) {
        titleText = `Search: "${query}"`;
        subtitleText = "Matching jewellery and accessories from Eyeconic";
      } else if (effectiveCategory && catObj) {
        titleText = catObj.fullName || catObj.name;
        if (state.audience === "men" && !rawCatSlug.startsWith("mens-")) titleText = `Men's ${titleText}`;
        else if (state.audience === "women") titleText = `Women's ${titleText}`;
        subtitleText = catObj.subtitle || "";
      } else if (state.priceRange === "under-199" && !effectiveCategory) {
        titleText = "Under ₹199";
        if (state.audience === "men") titleText = "Men's Under ₹199";
        else if (state.audience === "women") titleText = "Women's Under ₹199";
        subtitleText = (catObj && catObj.subtitle) || "Everyday steals priced ₹199 & under";
      } else if (state.audience === "men") {
        titleText = (mensCollectionCategory && mensCollectionCategory.name) || "Men's Collection";
        subtitleText = (mensCollectionCategory && mensCollectionCategory.subtitle) || "Includes Men & Unisex pieces";
      } else if (state.audience === "women") {
        titleText = (womensCollectionCategory && womensCollectionCategory.name) || "Women's Collection";
        subtitleText = (womensCollectionCategory && womensCollectionCategory.subtitle) || "Includes Women & Unisex pieces";
      } else if (state.audience === "unisex") {
        titleText = "Unisex Collection";
        subtitleText = "Versatile everyday pieces crafted for everyone";
      }

      const bannerImage =
        (catObj && catObj.image) ||
        (state.audience === "men" && mensCollectionCategory && mensCollectionCategory.image) ||
        (state.audience === "women" && womensCollectionCategory && womensCollectionCategory.image) ||
        (coreCategories[1] && coreCategories[1].image) ||
        FALLBACK_PRODUCT_IMAGE;

      return { titleText, subtitleText, bannerImage };
    }

    const initialMeta = getListingHeaderMeta();
    document.title = `${initialMeta.titleText} | Eyeconic`;

    if (effectiveCategory === "bestsellers") setActiveNav("bestsellers");
    else if (CORE_CATEGORY_SLUGS.has(effectiveCategory)) setActiveNav(effectiveCategory);
    else if (state.audience === "men") setActiveNav("men");
    else if (state.audience === "women") setActiveNav("women");
    else setActiveNav("");

    let partialThemeMatchNote = "";

    function getFilteredProducts() {
      partialThemeMatchNote = "";
      let list = products.slice();

      if (effectiveCategory === "bestsellers") {
        list = list.filter((p) => p.categories.includes("bestsellers") || BESTSELLERS_SLUGS.includes(p.slug));
      } else if (effectiveCategory) {
        if (rawCatSlug === "mens-neck-pieces") {
          list = list.filter((p) => p.primaryCategory === "pendant" || p.primaryCategory === "necklace");
        } else {
          list = list.filter((p) => p.primaryCategory === effectiveCategory || p.categories.includes(effectiveCategory));
        }
      }

      if (state.audience !== "all") {
        list = list.filter((p) => matchesAudience(p, state.audience));
      }

      if (query) {
        const lower = query.toLowerCase();
        list = list.filter(
          (p) =>
            p.name.toLowerCase().includes(lower) ||
            p.primaryCategory.toLowerCase().includes(lower) ||
            (p.themes || []).some((t) => t.toLowerCase().includes(lower))
        );
      }

      if (state.inStockOnly) list = list.filter((p) => p.inStock);
      if (state.newArrivalsOnly) list = list.filter((p) => p.isNew);
      if (state.priceRange === "under-199") list = list.filter((p) => p.price <= 199 || p.categories.includes("under-199"));
      else if (state.priceRange === "200-399") list = list.filter((p) => p.price >= 200 && p.price <= 399);
      else if (state.priceRange === "400-plus") list = list.filter((p) => p.price >= 400);

      // Multi-theme intersection (AND) so adding themes narrows results cleanly, with closest-match fallback
      const themeOverlapCount = new Map();
      if (state.selectedThemes.length > 0) {
        const lowerWanted = state.selectedThemes.map((t) => t.toLowerCase());
        const exactList = list.filter((p) => {
          const pThemes = (p.themes || []).map((t) => t.toLowerCase());
          return lowerWanted.every((wt) => pThemes.includes(wt));
        });
        if (exactList.length > 0 || lowerWanted.length === 1) {
          list = exactList;
        } else {
          const partialList = list.filter((p) => {
            const pThemes = new Set((p.themes || []).map((t) => t.toLowerCase()));
            let hits = 0;
            lowerWanted.forEach((wt) => {
              if (pThemes.has(wt)) hits += 1;
            });
            themeOverlapCount.set(p.slug, hits);
            return hits > 0;
          });
          if (partialList.length > 0) {
            partialThemeMatchNote = `Closest matches for ${state.selectedThemes.join(" + ")}`;
          }
          list = partialList;
        }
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
          if (partialThemeMatchNote) {
            list.sort((a, b) => (themeOverlapCount.get(b.slug) || 0) - (themeOverlapCount.get(a.slug) || 0) || a.orderIndex - b.orderIndex);
          } else if (effectiveCategory === "bestsellers") {
            list.sort((a, b) => {
              const ia = BESTSELLERS_SLUGS.indexOf(a.slug);
              const ib = BESTSELLERS_SLUGS.indexOf(b.slug);
              if (ia !== -1 && ib !== -1) return ia - ib;
              if (ia !== -1) return -1;
              if (ib !== -1) return 1;
              return a.orderIndex - b.orderIndex;
            });
          } else {
            list.sort((a, b) => a.orderIndex - b.orderIndex);
          }
          break;
      }
      return list;
    }

    function buildChipSource() {
      return [
        { key: "all", label: "All", href: "/products", active: !effectiveCategory && state.audience === "all" && state.priceRange === "all" && !query },
        { key: "bestsellers", label: "Best Selling", href: "/products?category=bestsellers", active: effectiveCategory === "bestsellers" && !query },
        { key: "under-199", label: "Under ₹199", href: "/products?category=under-199", active: state.priceRange === "under-199" && !effectiveCategory && !query },
        ...coreCategories.map((c) => ({
          key: c.slug,
          label: c.name,
          href: state.audience !== "all" ? `/products?audience=${encodeURIComponent(state.audience)}&category=${encodeURIComponent(c.slug)}` : `/products?category=${encodeURIComponent(c.slug)}`,
          active: effectiveCategory === c.slug && !query
        })),
        { key: "aud-women", label: "Women's", href: "/products?audience=women", active: state.audience === "women" && !effectiveCategory && state.priceRange === "all" && !query },
        { key: "aud-men", label: "Men's", href: "/products?audience=men", active: state.audience === "men" && !effectiveCategory && state.priceRange === "all" && !query }
      ];
    }

    const themePillsHtml = STORE_THEMES.map((theme) => {
      const active = state.selectedThemes.some((t) => t.toLowerCase() === theme.toLowerCase());
      return `<button type="button" data-filter-theme="${escapeHtml(theme)}" class="px-2.5 py-1 rounded-full text-[11px] font-ibm-plex-sans border transition-colors cursor-pointer ${active ? "bg-primary text-primary-foreground border-primary font-semibold" : "bg-[#FAF5EF] text-[#32191D] border-border hover:border-primary"}">${escapeHtml(theme)}</button>`;
    }).join("");

    appMain.innerHTML = `
      <section class="bg-background py-6 md:py-10">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <!-- Collection Banner -->
          <div class="relative rounded-2xl border border-[#B09D8F]/35 bg-gradient-to-r from-[#32191D] via-[#471D1F] to-[#471D1F] px-6 py-8 md:py-10 mb-8 md:mb-10 overflow-hidden shadow-[0_18px_45px_rgba(30,14,17,0.38)]">
            <img id="listingHeroImg" src="${escapeHtml(initialMeta.bannerImage)}" alt="${escapeHtml(initialMeta.titleText)}" decoding="async" fetchpriority="high" class="absolute right-0 top-0 h-full w-1/2 object-cover opacity-20 mix-blend-luminosity pointer-events-none">
            <div class="relative z-10 text-center max-w-3xl mx-auto">
              <span class="inline-block text-[10px] font-ibm-plex-sans uppercase tracking-[0.24em] text-[#D7C6B4] mb-2">Eyeconic Collection</span>
              <h1 id="listingHeroTitle" class="font-editorial italic font-semibold text-[34px] md:text-[46px] text-[#EEE2D4] tracking-[-0.01em] leading-tight">${escapeHtml(initialMeta.titleText)}</h1>
              <p id="listingHeroSubtitle" class="font-ibm-plex-sans text-[13.5px] md:text-[15px] text-[#D7C6B4]/90 mt-2 ${initialMeta.subtitleText ? "" : "hidden"}">${escapeHtml(initialMeta.subtitleText)}</p>
              <div id="listingQuickChips" class="flex flex-wrap items-center justify-center gap-2 mt-5"></div>
            </div>
          </div>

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
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Audience</h4>
                  <div class="space-y-2 text-[13px] font-ibm-plex-sans text-foreground">
                    ${[
                      { value: "all", label: "All Audiences" },
                      { value: "women", label: "Women (incl. Unisex)" },
                      { value: "men", label: "Men (incl. Unisex)" },
                      { value: "unisex", label: "Unisex Only" }
                    ]
                      .map(
                        (opt) => `
                          <label class="flex items-center gap-2.5 cursor-pointer select-none">
                            <input type="radio" name="filterAudience" value="${opt.value}" ${state.audience === opt.value ? "checked" : ""} class="accent-primary">
                            <span>${opt.label}</span>
                          </label>
                        `
                      )
                      .join("")}
                  </div>
                </div>

                <div>
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Themes</h4>
                  <div id="filterThemePills" class="flex flex-wrap gap-1.5">
                    ${themePillsHtml}
                  </div>
                </div>

                <div>
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Availability</h4>
                  <div class="space-y-2.5 text-[13px] font-ibm-plex-sans text-foreground">
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="checkbox" id="filterInStock" ${state.inStockOnly ? "checked" : ""} class="accent-primary">
                      <span>In Stock</span>
                    </label>
                    <label class="flex items-center gap-2.5 cursor-pointer select-none">
                      <input type="checkbox" id="filterNewArrivals" ${state.newArrivalsOnly ? "checked" : ""} class="accent-primary">
                      <span>New Arrivals</span>
                    </label>
                  </div>
                </div>

                <div>
                  <h4 class="font-ibm-plex-sans font-semibold text-[13px] text-foreground mb-3">Price Range</h4>
                  <div class="space-y-2 text-[13px] font-ibm-plex-sans text-foreground">
                    ${[
                      { value: "all", label: "All Prices" },
                      { value: "under-199", label: "Under ₹199" },
                      { value: "200-399", label: "₹200 – ₹399" },
                      { value: "400-plus", label: "₹400 & Above" }
                    ]
                      .map(
                        (opt) => `
                          <label class="flex items-center gap-2.5 cursor-pointer select-none">
                            <input type="radio" name="filterPriceRange" value="${opt.value}" ${state.priceRange === opt.value ? "checked" : ""} class="accent-primary">
                            <span>${opt.label}</span>
                          </label>
                        `
                      )
                      .join("")}
                  </div>
                </div>
              </div>
            </aside>

            <!-- Right Products Column -->
            <div class="flex-1 w-full">
              <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
                <p id="listingSummaryText" class="text-[13px] font-ibm-plex-sans text-[#D7C6B4]">Showing products</p>
                <div class="relative">
                  <select id="sortSelect" data-sort-select class="appearance-none bg-[#EEE2D4] border border-[#B09D8F]/70 rounded-full px-4 py-2 pr-9 text-[13px] font-ibm-plex-sans font-medium text-[#32191D] focus:outline-none focus:border-primary cursor-pointer shadow-sm">
                    <option value="newest" ${state.sortBy === "newest" ? "selected" : ""}>Newest First</option>
                    <option value="oldest" ${state.sortBy === "oldest" ? "selected" : ""}>Oldest First</option>
                    <option value="price-asc" ${state.sortBy === "price-asc" ? "selected" : ""}>Price: Low to High</option>
                    <option value="price-desc" ${state.sortBy === "price-desc" ? "selected" : ""}>Price: High to Low</option>
                    <option value="name-asc" ${state.sortBy === "name-asc" ? "selected" : ""}>Name: A to Z</option>
                    <option value="name-desc" ${state.sortBy === "name-desc" ? "selected" : ""}>Name: Z to A</option>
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

    function updateThemeButtonsUi() {
      document.querySelectorAll("[data-filter-theme]").forEach((btn) => {
        const theme = btn.dataset.filterTheme;
        const active = state.selectedThemes.some((t) => t.toLowerCase() === theme.toLowerCase());
        btn.className = `px-2.5 py-1 rounded-full text-[11px] font-ibm-plex-sans border transition-colors cursor-pointer ${active ? "bg-primary text-primary-foreground border-primary font-semibold" : "bg-[#FAF5EF] text-[#32191D] border-border hover:border-primary"}`;
      });
    }

    function syncListingChromeAndUrl(pushUrl = true) {
      const meta = getListingHeaderMeta();
      document.title = `${meta.titleText} | Eyeconic`;
      const heroTitleEl = document.getElementById("listingHeroTitle");
      const heroSubEl = document.getElementById("listingHeroSubtitle");
      const heroImgEl = document.getElementById("listingHeroImg");
      const chipsHost = document.getElementById("listingQuickChips");

      if (heroTitleEl) heroTitleEl.textContent = meta.titleText;
      if (heroSubEl) {
        heroSubEl.textContent = meta.subtitleText;
        heroSubEl.classList.toggle("hidden", !meta.subtitleText);
      }
      if (heroImgEl) {
        heroImgEl.src = meta.bannerImage;
        heroImgEl.alt = meta.titleText;
      }
      if (chipsHost) {
        chipsHost.innerHTML = buildChipSource()
          .map(
            (chip) =>
              `<a href="${chip.href}" data-link class="px-3.5 py-1.5 rounded-full text-xs font-ibm-plex-sans transition-all ${chip.active ? "bg-[#EEE2D4] text-[#32191D] font-semibold shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/35 hover:bg-[#EEE2D4]/20"}">${escapeHtml(chip.label)}</a>`
          )
          .join("");
      }

      if (effectiveCategory === "bestsellers") setActiveNav("bestsellers");
      else if (CORE_CATEGORY_SLUGS.has(effectiveCategory)) setActiveNav(effectiveCategory);
      else if (state.audience === "men") setActiveNav("men");
      else if (state.audience === "women") setActiveNav("women");
      else setActiveNav("");

      if (pushUrl && window.history && typeof window.history.replaceState === "function") {
        const nextParams = new URLSearchParams();
        if (effectiveCategory) nextParams.set("category", effectiveCategory);
        else if (state.priceRange === "under-199" && rawCatSlug === "under-199") nextParams.set("category", "under-199");
        if (state.audience !== "all") nextParams.set("audience", state.audience);
        if (state.selectedThemes.length > 0) nextParams.set("theme", state.selectedThemes.join(","));
        if (state.priceRange !== "all" && !(state.priceRange === "under-199" && nextParams.get("category") === "under-199")) {
          nextParams.set("price", state.priceRange);
        }
        if (state.inStockOnly) nextParams.set("instock", "1");
        if (state.newArrivalsOnly) nextParams.set("new", "1");
        if (state.sortBy !== "newest") nextParams.set("sort", state.sortBy);
        if (query) nextParams.set("q", query);
        const qs = nextParams.toString();
        const nextUrl = qs ? `/products?${qs}` : "/products";
        if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.replaceState({}, "", nextUrl);
        }
      }
    }

    function updateGrid(syncUrl = true) {
      syncListingChromeAndUrl(syncUrl);
      const list = getFilteredProducts();
      if (list.length === 0) {
        gridEl.className = "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6";
        gridEl.innerHTML = "";
        emptyEl.classList.remove("hidden");
      } else {
        emptyEl.classList.add("hidden");
        gridEl.className = "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6";
        gridEl.innerHTML = list.map((p) => renderProductCard(p)).join("");
        wireImageSkeletons(gridEl);
      }

      const labelParts = [`Showing ${list.length} product${list.length === 1 ? "" : "s"}`];
      if (state.audience !== "all") labelParts.push(`Audience: ${getAudienceLabel(state.audience)}`);
      if (state.selectedThemes.length > 0) labelParts.push(`Themes: ${state.selectedThemes.join(", ")}`);
      if (partialThemeMatchNote) labelParts.push(partialThemeMatchNote);
      summaryEl.textContent = labelParts.join(" · ");
      if (mobileCountEl) mobileCountEl.textContent = `${list.length} items`;
    }

    document.querySelectorAll('input[name="filterAudience"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        state.audience = e.target.value;
        updateGrid(true);
      });
    });

    document.querySelectorAll("[data-filter-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const theme = btn.dataset.filterTheme;
        const idx = state.selectedThemes.findIndex((t) => t.toLowerCase() === theme.toLowerCase());
        if (idx >= 0) state.selectedThemes.splice(idx, 1);
        else state.selectedThemes.push(theme);
        updateThemeButtonsUi();
        updateGrid(true);
      });
    });

    document.getElementById("filterInStock").addEventListener("change", (e) => {
      state.inStockOnly = e.target.checked;
      updateGrid(true);
    });
    document.getElementById("filterNewArrivals").addEventListener("change", (e) => {
      state.newArrivalsOnly = e.target.checked;
      updateGrid(true);
    });
    document.querySelectorAll('input[name="filterPriceRange"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        state.priceRange = e.target.value;
        updateGrid(true);
      });
    });
    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      updateGrid(true);
    });

    function clearAll() {
      if (effectiveCategory || query) {
        navigateTo("/products");
        return;
      }
      state.audience = "all";
      state.selectedThemes = [];
      state.inStockOnly = false;
      state.newArrivalsOnly = false;
      state.priceRange = "all";
      state.sortBy = "newest";
      const allAud = document.querySelector('input[name="filterAudience"][value="all"]');
      if (allAud) allAud.checked = true;
      updateThemeButtonsUi();
      document.getElementById("filterInStock").checked = false;
      document.getElementById("filterNewArrivals").checked = false;
      const allPriceRadio = document.querySelector('input[name="filterPriceRange"][value="all"]');
      if (allPriceRadio) allPriceRadio.checked = true;
      const sortEl = document.getElementById("sortSelect");
      if (sortEl) sortEl.value = "newest";
      updateGrid(true);
    }

    document.getElementById("clearFiltersBtn").addEventListener("click", clearAll);
    document.getElementById("resetEmptyFiltersBtn").addEventListener("click", clearAll);
    document.getElementById("toggleMobileFilters").addEventListener("click", () => {
      filterSidebar.classList.toggle("hidden");
    });

    updateGrid(false);
  }

  // --- Product Detail View ---
  function renderProductDetail(slug) {
    if (pdpGallerySwiper) {
      pdpGallerySwiper.destroy(true, true);
      pdpGallerySwiper = null;
    }
    const product = getProductBySlug(slug);
    if (!product) {
      renderNotFound();
      return;
    }

    document.title = `${product.name} | Eyeconic`;
    const primaryCat = getCategoryBySlug(product.primaryCategory) || coreCategories[0] || { slug: product.primaryCategory, name: getCoreCategoryName(product.primaryCategory) };
    const galleryImages = product.images && product.images.length ? product.images : [product.image];

    // Strictly highlight navbar from primaryCategory (no mens-accessories override)
    if (CORE_CATEGORY_SLUGS.has(product.primaryCategory)) {
      setActiveNav(product.primaryCategory);
    } else {
      setActiveNav("");
    }

    const hasDiscount = product.originalPrice && product.originalPrice > product.price;
    const { similar: similarEntries, crossSell: crossSellEntries } = getPdpRecommendationShelves(product);
    const fallbackRecs = similarEntries.length === 0 && crossSellEntries.length === 0 ? getRecommendedProducts(product, 4) : [];

    let selectedQty = 1;
    const maxQty = Math.max(1, product.stock || 1);

    const themeChipsHtml = (product.themes || [])
      .map(
        (t) =>
          `<a href="/products?theme=${encodeURIComponent(t)}" data-link class="px-2.5 py-0.5 rounded-full text-[11px] font-ibm-plex-sans bg-[#EEE2D4] border border-border text-[#471D1F] hover:bg-primary hover:text-primary-foreground transition-colors">${escapeHtml(t)}</a>`
      )
      .join("");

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
              <div class="flex sm:flex-col gap-3 shrink-0 overflow-x-auto sm:overflow-visible">
                ${galleryImages
                  .map(
                    (imgUrl, idx) => `
                      <button type="button" data-pdp-thumb="${idx}" class="w-16 h-16 shrink-0 rounded border-2 ${idx === 0 ? "border-[#EEE2D4]" : "border-transparent hover:border-[#D7C6B4]/60"} overflow-hidden bg-[#E4D5C5] cursor-pointer transition-colors">
                        <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(product.name)} ${idx + 1}" loading="lazy" decoding="async" fetchpriority="low" class="w-full h-full object-cover" ${getImageFrameAttrs(imgUrl)}>
                      </button>
                    `
                  )
                  .join("")}
              </div>

              <div class="relative flex-1 bg-[#E4D5C5] rounded-sm overflow-hidden aspect-square sm:aspect-[4/4.3]">
                <div id="pdpGallerySwiper" class="swiper w-full h-full touch-pan-y">
                  <div class="swiper-wrapper h-full">
                    ${galleryImages
                      .map(
                        (imgUrl, idx) => `
                          <div class="swiper-slide w-full h-full overflow-hidden img-shimmer">
                            <img ${idx === 0 ? 'id="pdpMainImage"' : ""} src="${escapeHtml(imgUrl)}" alt="${escapeHtml(product.name)} ${idx + 1}" loading="${idx === 0 ? "eager" : "lazy"}" decoding="async" fetchpriority="${idx === 0 ? "high" : "auto"}" class="w-full h-full object-cover select-none" ${getImageFrameAttrs(imgUrl)}>
                          </div>
                        `
                      )
                      .join("")}
                  </div>
                  ${galleryImages.length > 1 ? `<div id="pdpGalleryPagination" class="swiper-pagination !bottom-3 z-10"></div>` : ""}
                </div>
                <div class="absolute top-4 right-4 z-10 flex items-center gap-2">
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

            <!-- Right Product Info & Actions -->
            <div class="lg:col-span-5 space-y-5 bg-[#D7C6B4] border border-border rounded-lg p-6 md:p-8 shadow-sm">
              <div class="flex flex-wrap items-center gap-2">
                ${product.isNew ? `<span class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-primary text-primary-foreground rounded-sm">NEW!</span>` : ""}
                ${product.isOnSale ? `<span class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-red-600 text-white rounded-sm">SALE</span>` : ""}
                <a href="/products?audience=${encodeURIComponent(product.audience)}" data-link class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-[#EEE2D4] text-[#32191D] border border-border rounded-sm hover:bg-surface-hover">
                  ${escapeHtml(getAudienceLabel(product.audience))}
                </a>
                <a href="/products?category=${encodeURIComponent(product.primaryCategory)}" data-link class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-medium bg-[#EEE2D4]/70 text-[#471D1F] border border-border rounded-sm hover:bg-surface-hover">
                  ${escapeHtml(primaryCat.name)}
                </a>
              </div>

              <div>
                <h1 class="text-[23px] lg:text-[27px] xl:text-[25px] font-normal text-foreground font-ibm-plex-sans leading-snug">${escapeHtml(product.name)}</h1>

                ${themeChipsHtml ? `<div class="flex flex-wrap items-center gap-1.5 mt-2.5">${themeChipsHtml}</div>` : ""}

                <div class="flex items-center justify-between gap-4 mt-3 pb-5 border-b border-border">
                  <div class="flex items-baseline gap-2.5 flex-wrap">
                    <span class="text-xl md:text-2xl font-ibm-plex-sans font-medium text-foreground">₹ ${formatINR(product.price)}</span>
                    ${hasDiscount ? `<span class="text-sm line-through text-subtle font-ibm-plex-sans">₹${formatINR(product.originalPrice)}</span>` : ""}
                    ${hasDiscount ? `<span class="bg-red-600 text-white text-[11px] font-ibm-plex-sans font-semibold px-2 py-0.5 uppercase">${product.discountPercent}% OFF</span>` : ""}
                  </div>

                  <div class="flex items-center gap-1.5 text-xs font-ibm-plex-sans font-medium ${product.inStock ? "text-green-700" : "text-red-700"}">
                    <span class="w-2 h-2 rounded-full ${product.inStock ? "bg-green-700" : "bg-red-700"}"></span>
                    <span>${product.inStock ? `In Stock (${product.stock})` : "Out of Stock"}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 text-[13px] font-ibm-plex-sans text-foreground">
                <i class="fas fa-lock text-subtle"></i>
                <span>Secure Payment</span>
              </div>

              <div class="rounded-lg bg-[#EEE2D4]/80 border border-border p-3 space-y-1.5 text-xs font-ibm-plex-sans">
                <p class="font-semibold text-[#471D1F] flex items-center gap-1.5">
                  <i class="fas fa-percent text-[10px]"></i>
                  <span>Direct Checkout Offers (Auto-Applied)</span>
                </p>
                <p class="text-[#32191D]">• Buy above <strong>₹499</strong> &amp; get <strong>10% OFF</strong> (Code: <span class="font-mono font-semibold text-[#471D1F]">EYE10</span>)</p>
                <p class="text-[#32191D]">• Buy above <strong>₹799</strong> &amp; get <strong>15% OFF</strong> (Code: <span class="font-mono font-semibold text-[#471D1F]">EYE15</span>)</p>
              </div>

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

              ${product.inStock ? `
                <button type="button" id="pdpBuyNowBtn" class="w-full h-12 rounded-[4px] bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <span>»</span>
                  <span>BUY NOW</span>
                </button>
              ` : ""}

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

              <div class="pt-3 text-center">
                <p class="text-xs font-ibm-plex-sans text-foreground mb-3">Pay Securely Using:</p>
                <div class="flex justify-center">
                  <img src="/assets/visacards.svg" alt="Payment Cards" class="h-10 w-auto object-contain">
                </div>
              </div>
            </div>
          </div>

          <!-- Dual PDP Recommendation Shelves (100-pt Jaccard & Synergy Model) -->
          ${similarEntries.length > 0 ? `
            <div class="mt-16 pt-12 border-t border-[#D7C6B4]/20">
              <div class="flex flex-wrap items-end justify-between gap-3 mb-8">
                <div>
                  <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#D7C6B4]">Matched To This Piece</span>
                  <h2 class="font-urbanist font-medium text-2xl md:text-3xl text-[#EEE2D4]">Similar Styles</h2>
                </div>
                ${product.themes && product.themes.length > 0 ? `<span class="text-xs font-ibm-plex-sans text-[#D7C6B4]/85">${escapeHtml(getCoreCategoryName(product.primaryCategory))} · ${escapeHtml(product.themes.slice(0, 3).join(" · "))}</span>` : ""}
              </div>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
                ${similarEntries
                  .map((entry) => {
                    const sub = entry.matchedThemes.length > 0 ? entry.matchedThemes.slice(0, 2).join(" · ") : getCoreCategoryName(entry.product.primaryCategory);
                    return renderProductCard(entry.product, sub);
                  })
                  .join("")}
              </div>
            </div>
          ` : ""}

          ${crossSellEntries.length > 0 ? `
            <div class="mt-12 pt-10 border-t border-[#D7C6B4]/20">
              <div class="flex flex-wrap items-end justify-between gap-3 mb-8">
                <div>
                  <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#D7C6B4]">Styled For You</span>
                  <h2 class="font-urbanist font-medium text-2xl md:text-3xl text-[#EEE2D4]">Complete the Look</h2>
                </div>
                <span class="text-xs font-ibm-plex-sans text-[#D7C6B4]/85">Complementary pieces curated for layering &amp; gifting</span>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
                ${crossSellEntries
                  .map((entry) => {
                    const sub = entry.matchedThemes.length > 0
                      ? `${getCoreCategoryName(entry.product.primaryCategory)} · ${entry.matchedThemes[0]}`
                      : getCoreCategoryName(entry.product.primaryCategory);
                    return renderProductCard(entry.product, sub);
                  })
                  .join("")}
              </div>
            </div>
          ` : ""}

          ${fallbackRecs.length > 0 ? `
            <div class="mt-16 pt-12 border-t border-[#D7C6B4]/20">
              <div class="flex flex-wrap items-end justify-between gap-3 mb-8">
                <div>
                  <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#D7C6B4]">Styled For You</span>
                  <h2 class="font-urbanist font-medium text-2xl md:text-3xl text-[#EEE2D4]">You May Also Like</h2>
                </div>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
                ${fallbackRecs.map((entry) => renderProductCard(entry.product, getCoreCategoryName(entry.product.primaryCategory))).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </section>
    `;

    const thumbBtns = Array.from(appMain.querySelectorAll("[data-pdp-thumb]"));
    const syncThumbBorder = (activeIdx) => {
      thumbBtns.forEach((b, i) => {
        b.classList.toggle("border-[#EEE2D4]", i === activeIdx);
        b.classList.toggle("border-transparent", i !== activeIdx);
      });
    };

    if (window.Swiper && galleryImages.length > 1) {
      pdpGallerySwiper = new window.Swiper("#pdpGallerySwiper", {
        slidesPerView: 1,
        spaceBetween: 0,
        resistanceRatio: 0.65,
        pagination: { el: "#pdpGalleryPagination", clickable: true },
        on: {
          slideChange(sw) {
            syncThumbBorder(sw.activeIndex);
          }
        }
      });
    }

    thumbBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        if (pdpGallerySwiper) {
          pdpGallerySwiper.slideTo(idx);
        }
        syncThumbBorder(idx);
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
    wireImageSkeletons(appMain);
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
    const cartSuggestions = getCartRecommendedProducts(cart, 4);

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
            <a href="/products/${encodeURIComponent(product.slug)}" data-link class="w-20 h-24 shrink-0 rounded overflow-hidden bg-[#E4D5C5] img-shimmer">
              <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover" ${getImageFrameAttrs(product.image)}>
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

              ${(() => {
                const customerSession = loadCustomerSession();
                if (!customerSession) {
                  const rawLocal = loadCustomerSessionRaw();
                  if (rawLocal && rawLocal.refresh_token) {
                    getValidCustomerSession().then((refreshed) => {
                      if (refreshed && (window.location.pathname.replace(/\/+$/, "") || "/") === "/cart") {
                        renderCart();
                      }
                    });
                  }
                  return `
                    <form id="checkoutForm" class="space-y-3 pt-3 border-t border-border">
                      <div class="rounded-lg bg-[#EEE2D4] border border-border p-4 space-y-3 text-center">
                        <div class="w-9 h-9 mx-auto rounded-full bg-[#471D1F]/10 text-[#471D1F] flex items-center justify-center">
                          <i class="fas fa-user-lock text-sm"></i>
                        </div>
                        <div>
                          <p class="text-xs font-ibm-plex-sans font-semibold text-[#32191D]">Sign in required to place your order</p>
                          <p class="text-[11px] font-ibm-plex-sans text-[#6E534F] mt-1">Your cart items and coupons stay saved. Sign in with Password or Email OTP to complete Razorpay payment.</p>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <a href="/login?next=%2Fcart" data-link class="inline-flex h-10 items-center justify-center rounded bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider transition-colors">
                            Sign In to Checkout
                          </a>
                          <a href="/signup?next=%2Fcart" data-link class="inline-flex h-10 items-center justify-center rounded border border-border bg-white hover:bg-surface-hover text-[#32191D] text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider transition-colors">
                            Create Account
                          </a>
                        </div>
                      </div>
                    </form>
                  `;
                }
                return `
                  <form id="checkoutForm" class="space-y-2.5 pt-2 border-t border-border">
                    <div class="flex items-center justify-between gap-2 text-[11px] font-ibm-plex-sans bg-[#EEE2D4] border border-border rounded px-2.5 py-1.5">
                      <span class="text-[#32191D] truncate">Signed in as <strong>@${escapeHtml(customerSession.username || "Member")}</strong></span>
                      <button type="button" data-customer-logout class="text-[#471D1F] underline shrink-0 cursor-pointer">Switch Account</button>
                    </div>
                    <p class="text-xs font-ibm-plex-sans font-medium text-foreground">Express Checkout (Prepaid Online Payment)</p>
                    <input type="text" id="checkoutName" required maxlength="100" value="${escapeHtml(customerSession.username || "")}" placeholder="Full Name" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-foreground bg-input-bg border border-border rounded focus:outline-none focus:border-primary">
                    <input type="email" id="checkoutEmail" required readonly maxlength="150" value="${escapeHtml(customerSession.email || "")}" placeholder="Email Address" class="w-full px-3 py-2 text-xs font-ibm-plex-sans text-[#6E534F] bg-[#EEE2D4]/80 border border-border rounded cursor-not-allowed">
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
                `;
              })()}
            </div>
          </div>

          ${cartSuggestions.length > 0 ? `
            <div class="mt-12 pt-10 border-t border-[#D7C6B4]/20">
              <div class="flex items-center justify-between gap-4 mb-6">
                <h2 class="font-urbanist font-medium text-xl md:text-2xl text-[#EEE2D4]">You May Also Like</h2>
                <a href="/products" data-link class="text-xs font-ibm-plex-sans text-[#D7C6B4] hover:text-[#EEE2D4] underline">View All</a>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
                ${cartSuggestions.map((p) => renderProductCard(p)).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </section>
    `;

    wireImageSkeletons(appMain);
    if (loadCustomerSession()) {
      loadRazorpaySdk().catch(() => {});
    }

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

    const checkoutForm = document.getElementById("checkoutForm");
    if (checkoutForm && document.getElementById("checkoutSubmitBtn")) {
      checkoutForm.addEventListener("submit", async (e) => {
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

        const activeCustomerSession = await getValidCustomerSession();
        if (!activeCustomerSession) {
          showToast("Please sign in to place an order.");
          navigateTo("/login?next=%2Fcart");
          return;
        }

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
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Loading Razorpay...";
          }
          try {
            await loadRazorpaySdk();
          } catch (err) {
            showCheckoutError(err.message || "Razorpay checkout failed to load. Please refresh the page and try again.");
            return;
          }
          if (!window.Razorpay) {
            showCheckoutError("Razorpay checkout failed to load. Please refresh the page and try again.");
            return;
          }
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Opening Razorpay...";
        }

        let rzpOrder;
        try {
          const createRes = await fetch("/.netlify/functions/razorpay-create-order", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${activeCustomerSession.access_token}`
            },
            body: JSON.stringify({
              items: requestItems,
              couponCode: manualCoupon,
              customer: { name, email, phone, street, city, state, pincode }
            })
          });
          const createData = await createRes.json().catch(() => ({}));
          if (createRes.status === 401) {
            saveCustomerSession(null);
            showToast("Session expired — please sign in to checkout.");
            navigateTo("/login?next=%2Fcart");
            return;
          }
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
        prefill: { name, email, contact: phone },
        notes: { eyeconic_order_id: serverOrderId },
        config: {
          display: {
            blocks: {
              upi_block: {
                name: "Pay using UPI / UPI ID",
                instruments: [{ method: "upi", flows: ["collect", "intent", "qr"] }]
              }
            },
            sequence: ["block.upi_block"],
            preferences: { show_default_blocks: true }
          }
        },
        theme: { color: "#471D1F" },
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
            fetchLiveCatalog(true).catch(() => {});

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
                  <div class="flex flex-wrap justify-center gap-3">
                    <a href="/" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] bg-primary text-primary-foreground text-xs font-ibm-plex-sans font-semibold hover:bg-primary/90">
                      Continue Shopping
                    </a>
                    <a href="/account" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] border border-border bg-white text-[#32191D] text-xs font-ibm-plex-sans font-semibold hover:bg-surface-hover">
                      View My Orders
                    </a>
                  </div>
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
              : `<div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6">${savedItems.map((p) => renderProductCard(p)).join("")}</div>`
          }
        </div>
      </section>
    `;
    wireImageSkeletons(appMain);
  }

  let cachedPublicConfig = null;
  async function getPublicConfig() {
    if (cachedPublicConfig) return cachedPublicConfig;
    try {
      const res = await fetch("/.netlify/functions/public-config", { method: "GET" });
      const data = await res.json().catch(() => ({}));
      cachedPublicConfig = {
        turnstileSiteKey: typeof data.turnstileSiteKey === "string" ? data.turnstileSiteKey.trim() : ""
      };
    } catch {
      cachedPublicConfig = { turnstileSiteKey: "" };
    }
    return cachedPublicConfig;
  }

  let turnstileScriptPromise = null;
  function ensureTurnstileScript() {
    if (window.turnstile && typeof window.turnstile.render === "function") {
      return Promise.resolve(window.turnstile);
    }
    if (turnstileScriptPromise) return turnstileScriptPromise;
    turnstileScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.turnstile || null);
      script.onerror = () => reject(new Error("Verification widget failed to load"));
      document.head.appendChild(script);
    });
    return turnstileScriptPromise;
  }

  // --- Shared Raise Query Ticket Form Component ---
  function renderTicketFormHtml(prefix = "contact") {
    return `
      <form id="${prefix}SupportForm" class="space-y-3.5">
        <div class="hidden" aria-hidden="true">
          <label for="${prefix}Website">Website</label>
          <input type="text" id="${prefix}Website" name="website" tabindex="-1" autocomplete="off">
        </div>
        <div>
          <label for="${prefix}Name" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Full Name</label>
          <input type="text" id="${prefix}Name" required maxlength="100" placeholder="Your name" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label for="${prefix}Email" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Email Address</label>
            <input type="email" id="${prefix}Email" required maxlength="150" placeholder="you@example.com" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
          </div>
          <div>
            <label for="${prefix}OrderId" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Order ID (Optional)</label>
            <input type="text" id="${prefix}OrderId" maxlength="40" placeholder="e.g. EYE-A1B2C3D4E5" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label for="${prefix}Category" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Issue Type</label>
            <select id="${prefix}Category" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              ${TICKET_ISSUE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="${prefix}Subject" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Subject</label>
            <input type="text" id="${prefix}Subject" required maxlength="160" placeholder="Short summary of your query" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
          </div>
        </div>
        <div>
          <label for="${prefix}Message" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">Message</label>
          <textarea id="${prefix}Message" required rows="4" maxlength="1500" placeholder="Share your question or parcel details (for damage claims, mention unboxing video link)..." class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary"></textarea>
        </div>
        <div id="${prefix}TurnstileBox" class="hidden pt-1"></div>
        <div id="${prefix}FeedbackBox" class="hidden rounded-lg p-3 text-xs font-ibm-plex-sans"></div>
        <button type="submit" id="${prefix}SubmitBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
          Submit Support Ticket
        </button>
      </form>
    `;
  }

  function bindTicketForm(prefix = "contact") {
    const form = document.getElementById(`${prefix}SupportForm`);
    if (!form) return;

    let turnstileEnabled = false;
    let turnstileWidgetId = null;
    let turnstileToken = "";

    getPublicConfig().then(async (cfg) => {
      if (!cfg.turnstileSiteKey) return;
      const tsBox = document.getElementById(`${prefix}TurnstileBox`);
      if (!tsBox) return;
      try {
        const ts = await ensureTurnstileScript();
        if (!ts || typeof ts.render !== "function") return;
        tsBox.classList.remove("hidden");
        turnstileEnabled = true;
        turnstileWidgetId = ts.render(tsBox, {
          sitekey: cfg.turnstileSiteKey,
          callback: (tok) => {
            turnstileToken = tok || "";
          },
          "expired-callback": () => {
            turnstileToken = "";
          },
          "error-callback": () => {
            turnstileToken = "";
          }
        });
      } catch {}
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById(`${prefix}SubmitBtn`);
      const box = document.getElementById(`${prefix}FeedbackBox`);
      box.classList.add("hidden");
      btn.disabled = true;
      btn.textContent = "Submitting...";

      try {
        if (turnstileEnabled && !turnstileToken) {
          throw new Error("Please complete the human verification check.");
        }
        const websiteEl = document.getElementById(`${prefix}Website`);
        const res = await fetch("/.netlify/functions/contact-submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: document.getElementById(`${prefix}Name`).value.trim(),
            email: document.getElementById(`${prefix}Email`).value.trim(),
            orderId: document.getElementById(`${prefix}OrderId`).value.trim(),
            category: document.getElementById(`${prefix}Category`).value,
            subject: document.getElementById(`${prefix}Subject`).value.trim(),
            message: document.getElementById(`${prefix}Message`).value.trim(),
            website: websiteEl ? websiteEl.value.trim() : "",
            turnstileToken: turnstileToken || undefined
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.received) {
          throw new Error(data.error || "Could not submit ticket right now.");
        }
        box.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-green-50 text-green-800 border border-green-200";
        box.innerHTML = `Ticket created! Reference ID: <strong class="font-mono">${escapeHtml(data.ticketId)}</strong>. Our team has received your query and will reply to your email shortly.`;
        box.classList.remove("hidden");
        e.target.reset();
        turnstileToken = "";
        if (turnstileEnabled && turnstileWidgetId !== null && window.turnstile) {
          window.turnstile.reset(turnstileWidgetId);
        }
      } catch (err) {
        box.className = "rounded-lg p-3 text-xs font-ibm-plex-sans bg-red-50 text-red-700 border border-red-200";
        box.textContent = err.message;
        box.classList.remove("hidden");
        turnstileToken = "";
        if (turnstileEnabled && turnstileWidgetId !== null && window.turnstile) {
          window.turnstile.reset(turnstileWidgetId);
        }
      } finally {
        btn.disabled = false;
        btn.textContent = "Submit Support Ticket";
      }
    });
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
                Need help with order tracking, dispatch, sizing, or a 24-hour unboxing damage claim? Raise a support ticket below and receive a Ticket ID instantly.
              </p>
            </div>
            ${renderTicketFormHtml("contact")}
          </div>
        </div>
      </section>
    `;
    bindTicketForm("contact");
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

  // --- Dual-Tab Login + Raise Query Ticket + 4-Tab Owner Admin Console (/admin) ---
  function renderAdminUnauthenticated() {
    appMain.innerHTML = `
      <section class="bg-background py-10 md:py-16">
        <div class="max-w-md mx-auto px-4">
          <div class="bg-[#EEE2D4] border border-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
            <div class="text-center space-y-1">
              <span class="inline-block text-[10px] font-ibm-plex-sans uppercase tracking-[0.22em] text-[#471D1F]">Store Owner Access</span>
              <h1 class="font-urbanist font-semibold text-2xl text-[#32191D]">Admin Console Sign In</h1>
              <p class="text-xs font-ibm-plex-sans text-[#6E534F]">Sign in with your Supabase Admin email &amp; password to manage products, orders, and support tickets.</p>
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
                Sign In to Admin Console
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
        btn.textContent = "Sign In to Admin Console";
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  }

  async function renderAdmin(searchParams = new URLSearchParams(window.location.search)) {
    if (searchParams.get("tab") === "ticket") {
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState({}, "", "/contact");
      }
      renderContact();
      return;
    }

    document.title = "Admin Console | Eyeconic";
    setActiveNav("");

    let session = loadAdminSession();
    if (!session) {
      session = await refreshAdminSession();
    }
    if (!session) {
      renderAdminUnauthenticated();
      return;
    }

    const openCount = adminState.tickets.filter((t) => t.status === "open").length;

    appMain.innerHTML = `
      <section class="bg-background py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 space-y-6">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span class="text-[11px] font-ibm-plex-sans uppercase tracking-[0.2em] text-[#D7C6B4]">Supabase Live Sync · <span id="adminLastSyncText">Syncing...</span></span>
              <h1 class="font-urbanist font-semibold text-2xl md:text-3xl text-[#EEE2D4]">Eyeconic Admin Console</h1>
            </div>
            <div class="flex items-center gap-2.5">
              <button type="button" id="adminRefreshBtn" class="px-4 py-2 rounded-full bg-[#EEE2D4]/15 border border-[#B09D8F]/45 text-[#EEE2D4] hover:bg-[#EEE2D4] hover:text-[#32191D] text-xs font-ibm-plex-sans font-medium cursor-pointer transition-colors">
                <i class="fas fa-sync-alt mr-1.5"></i> Sync All
              </button>
              <button type="button" id="adminLogoutBtn" class="px-4 py-2 rounded-full bg-[#EEE2D4] text-[#32191D] hover:bg-[#D7C6B4] text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors">
                Sign Out
              </button>
            </div>
          </div>

          <!-- 4 Admin Console Tabs -->
          <div class="flex flex-wrap gap-2 border-b border-[#B09D8F]/30 pb-3" id="adminTabsBar">
            <button type="button" data-admin-tab="inventory" class="px-4 py-2 rounded-full text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors">
              <i class="fas fa-boxes mr-1.5"></i> Inventory
            </button>
            <button type="button" data-admin-tab="orders" class="px-4 py-2 rounded-full text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors">
              <i class="fas fa-shipping-fast mr-1.5"></i> Orders &amp; Tracking
            </button>
            <button type="button" data-admin-tab="tickets" class="px-4 py-2 rounded-full text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors">
              <i class="fas fa-inbox mr-1.5"></i> Support Tickets <span id="adminTicketsOpenBadge" class="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-red-600 text-white ${openCount > 0 ? "" : "hidden"}">${openCount}</span>
            </button>
            <button type="button" data-admin-tab="rec-lab" class="px-4 py-2 rounded-full text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors">
              <i class="fas fa-magic mr-1.5"></i> Rec Lab
            </button>
          </div>

          <div id="adminTabContent" class="rounded-xl bg-[#D7C6B4] border border-border p-4 sm:p-6 text-sm font-ibm-plex-sans text-[#32191D]">
            Loading live data from Supabase...
          </div>
        </div>
      </section>
      <div id="adminModalHost"></div>
    `;

    function updateTabButtons() {
      document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
        const isActive = btn.dataset.adminTab === adminState.activeTab;
        btn.className = `px-4 py-2 rounded-full text-xs font-ibm-plex-sans font-semibold cursor-pointer transition-colors ${isActive ? "bg-[#EEE2D4] text-[#32191D] shadow-sm" : "bg-[#EEE2D4]/10 text-[#D7C6B4] border border-[#B09D8F]/35 hover:bg-[#EEE2D4]/20"}`;
      });
    }

    function updateOpenTicketBadge() {
      const count = adminState.tickets.filter((t) => t.status === "open").length;
      const badge = document.getElementById("adminTicketsOpenBadge");
      if (!badge) return;
      badge.textContent = count;
      if (count > 0) badge.classList.remove("hidden");
      else badge.classList.add("hidden");
    }

    async function loadAllAdminData() {
      const syncLabel = document.getElementById("adminLastSyncText");
      try {
        const [prodRows, orderRows, ticketRows] = await Promise.all([
          supabaseAdminFetchProducts(session.access_token),
          supabaseAdminFetchOrders(session.access_token),
          supabaseAdminFetchTickets(session.access_token)
        ]);
        adminState.products = prodRows;
        adminState.orders = orderRows;
        adminState.tickets = ticketRows;
        if (!adminState.selectedTicketId && ticketRows.length > 0) {
          adminState.selectedTicketId = ticketRows[0].id;
        }
        if (!adminState.recPreviewSlug && prodRows.length > 0) {
          adminState.recPreviewSlug = prodRows[0].slug;
        }
        updateOpenTicketBadge();
        if (syncLabel) {
          syncLabel.textContent = `Synced at ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
        }
      } catch (err) {
        if (err.message.includes("Session expired")) {
          renderAdminUnauthenticated("login");
          throw err;
        }
        throw err;
      }
    }

    // --- Tab 1: Inventory Manager ---
    function renderInventoryTab() {
      const container = document.getElementById("adminTabContent");
      if (!container) return;

      const allProds = adminState.products;
      const activeCount = allProds.filter((p) => p.isActive).length;
      const lowStockCount = allProds.filter((p) => p.stock > 0 && p.stock <= 5).length;
      const outStockCount = allProds.filter((p) => p.stock === 0).length;

      const filtered = allProds.filter((p) => {
        if (adminState.invSearch) {
          const q = adminState.invSearch.toLowerCase();
          if (!p.name.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) return false;
        }
        if (adminState.invCategory !== "all" && p.primaryCategory !== adminState.invCategory) return false;
        if (adminState.invAudience !== "all") {
          if (adminState.invAudience === "unisex" && p.audience !== "unisex") return false;
          if (adminState.invAudience === "men" && !matchesAudience(p, "men")) return false;
          if (adminState.invAudience === "women" && !matchesAudience(p, "women")) return false;
        }
        if (adminState.invTheme !== "all") {
          const hasTheme = (p.themes || []).some((t) => t.toLowerCase() === adminState.invTheme.toLowerCase());
          if (!hasTheme) return false;
        }
        if (adminState.invStockFilter === "in" && p.stock <= 5) return false;
        if (adminState.invStockFilter === "low" && (p.stock === 0 || p.stock > 5)) return false;
        if (adminState.invStockFilter === "out" && p.stock !== 0) return false;
        return true;
      });

      container.innerHTML = `
        <div class="space-y-5">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Total Products</p>
              <p class="text-2xl font-bold text-[#32191D] mt-1">${allProds.length}</p>
            </div>
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Active Listings</p>
              <p class="text-2xl font-bold text-green-700 mt-1">${activeCount}</p>
            </div>
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Low Stock (&le; 5)</p>
              <p class="text-2xl font-bold text-amber-700 mt-1">${lowStockCount}</p>
            </div>
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Out of Stock</p>
              <p class="text-2xl font-bold text-red-700 mt-1">${outStockCount}</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 bg-[#EEE2D4] border border-border rounded-xl p-4">
            <div class="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <input type="text" id="invSearchInput" value="${escapeHtml(adminState.invSearch)}" placeholder="Search product name or slug..." class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D] min-w-[200px] flex-1">
              <select id="invCatFilter" class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                <option value="all">All Categories</option>
                ${coreCategories.map((c) => `<option value="${escapeHtml(c.slug)}" ${adminState.invCategory === c.slug ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
              </select>
              <select id="invAudFilter" class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                <option value="all" ${adminState.invAudience === "all" ? "selected" : ""}>All Audiences</option>
                <option value="men" ${adminState.invAudience === "men" ? "selected" : ""}>Men (incl. Unisex)</option>
                <option value="women" ${adminState.invAudience === "women" ? "selected" : ""}>Women (incl. Unisex)</option>
                <option value="unisex" ${adminState.invAudience === "unisex" ? "selected" : ""}>Unisex Only</option>
              </select>
              <select id="invThemeFilter" class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                <option value="all">All Themes</option>
                ${STORE_THEMES.map((t) => `<option value="${escapeHtml(t)}" ${adminState.invTheme === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
              </select>
              <select id="invStockFilter" class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                <option value="all" ${adminState.invStockFilter === "all" ? "selected" : ""}>All Stock Levels</option>
                <option value="in" ${adminState.invStockFilter === "in" ? "selected" : ""}>Healthy (&gt; 5)</option>
                <option value="low" ${adminState.invStockFilter === "low" ? "selected" : ""}>Low Stock (&le; 5)</option>
                <option value="out" ${adminState.invStockFilter === "out" ? "selected" : ""}>Out of Stock (0)</option>
              </select>
            </div>
            <button type="button" id="invAddProductBtn" class="px-4 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer whitespace-nowrap shadow-sm">
              <i class="fas fa-plus mr-1.5"></i> Add Product
            </button>
          </div>

          <p class="text-xs text-[#471D1F]">Showing ${filtered.length} of ${allProds.length} products</p>

          ${
            filtered.length === 0
              ? `<div class="rounded-xl bg-[#EEE2D4] border border-border p-10 text-center text-xs text-[#6E534F]">No products match your current filters.</div>`
              : `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  ${filtered
                    .map((p) => {
                      const stockColor = p.stock === 0 ? "text-red-700 bg-red-50 border-red-200" : p.stock <= 5 ? "text-amber-800 bg-amber-50 border-amber-200" : "text-green-800 bg-green-50 border-green-200";
                      return `
                        <div class="rounded-xl bg-[#EEE2D4] border border-border p-4 flex flex-col gap-3 ${p.isActive ? "" : "opacity-75"}" data-inv-card="${escapeHtml(p.id)}">
                          <div class="flex gap-3">
                            <div class="w-20 h-24 rounded-lg overflow-hidden bg-[#E4D5C5] border border-border shrink-0">
                              <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="w-full h-full object-cover" ${getImageFrameAttrs(p.image)}>
                            </div>
                            <div class="min-w-0 flex-1 space-y-1">
                              <div class="flex items-start justify-between gap-2">
                                <h3 class="font-semibold text-sm text-[#32191D] line-clamp-2 leading-snug">${escapeHtml(p.name)}</h3>
                                ${!p.isActive ? `<span class="shrink-0 px-1.5 py-0.5 rounded bg-gray-200 text-gray-700 text-[10px] font-semibold uppercase">Hidden</span>` : ""}
                              </div>
                              <p class="text-[11px] font-mono text-[#6E534F] truncate">${escapeHtml(p.slug)}</p>
                              <div class="flex flex-wrap gap-1 pt-0.5">
                                <span class="px-2 py-0.5 rounded bg-[#D7C6B4] text-[10px] font-semibold text-[#32191D]">${escapeHtml(getCoreCategoryName(p.primaryCategory))}</span>
                                <span class="px-2 py-0.5 rounded bg-primary/10 text-[10px] font-semibold text-[#471D1F]">${escapeHtml(getAudienceLabel(p.audience))}</span>
                                <span class="px-2 py-0.5 rounded bg-white border border-border text-[10px] font-semibold text-[#32191D]">₹${formatINR(p.price)}</span>
                              </div>
                            </div>
                          </div>

                          <div class="flex flex-wrap gap-1">
                            ${(p.themes || []).map((t) => `<span class="px-2 py-0.5 rounded-full bg-[#FAF5EF] border border-border text-[10px] text-[#471D1F]">${escapeHtml(t)}</span>`).join("")}
                            ${p.extraCategories.map((ec) => `<span class="px-2 py-0.5 rounded-full bg-[#471D1F] text-[#EEE2D4] text-[10px]">${escapeHtml(ec)}</span>`).join("")}
                          </div>

                          <div class="mt-auto pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                            <div class="inline-flex items-center gap-1.5">
                              <button type="button" data-inv-stock-delta="-1" data-inv-id="${escapeHtml(p.id)}" class="w-7 h-7 rounded border border-border bg-[#FAF5EF] hover:bg-[#D7C6B4] font-bold text-xs cursor-pointer" ${p.stock <= 0 ? "disabled" : ""}>−</button>
                              <span class="px-2.5 py-1 rounded border text-[11px] font-semibold ${stockColor}" data-inv-stock-val="${escapeHtml(p.id)}">Stock: ${p.stock}</span>
                              <button type="button" data-inv-stock-delta="1" data-inv-id="${escapeHtml(p.id)}" class="w-7 h-7 rounded border border-border bg-[#FAF5EF] hover:bg-[#D7C6B4] font-bold text-xs cursor-pointer">+</button>
                            </div>
                            <div class="flex items-center gap-1.5">
                              <button type="button" data-inv-edit="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded bg-[#FAF5EF] border border-border hover:bg-[#D7C6B4] text-xs font-medium text-[#32191D] cursor-pointer">
                                <i class="fas fa-edit mr-1"></i> Edit
                              </button>
                              <button type="button" data-inv-delete="${escapeHtml(p.id)}" class="px-2.5 py-1.5 rounded border border-red-300 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-medium cursor-pointer transition-colors">
                                <i class="fas fa-trash-alt"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </div>
      `;

      document.getElementById("invSearchInput").addEventListener("input", (e) => {
        adminState.invSearch = e.target.value;
        renderInventoryTab();
        const input = document.getElementById("invSearchInput");
        if (input) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
      });
      document.getElementById("invCatFilter").addEventListener("change", (e) => {
        adminState.invCategory = e.target.value;
        renderInventoryTab();
      });
      document.getElementById("invAudFilter").addEventListener("change", (e) => {
        adminState.invAudience = e.target.value;
        renderInventoryTab();
      });
      document.getElementById("invThemeFilter").addEventListener("change", (e) => {
        adminState.invTheme = e.target.value;
        renderInventoryTab();
      });
      document.getElementById("invStockFilter").addEventListener("change", (e) => {
        adminState.invStockFilter = e.target.value;
        renderInventoryTab();
      });
      document.getElementById("invAddProductBtn").addEventListener("click", () => openProductModal(null));

      container.querySelectorAll("[data-inv-stock-delta]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const prodId = btn.dataset.invId;
          const delta = Number(btn.dataset.invStockDelta);
          const prod = adminState.products.find((x) => x.id === prodId);
          if (!prod) return;
          const nextStock = Math.max(0, prod.stock + delta);
          btn.disabled = true;
          try {
            await supabaseAdminPatchProduct(session.access_token, prod.id, { stock: nextStock });
            prod.stock = nextStock;
            prod.qty = nextStock;
            prod.inStock = nextStock > 0;
            renderInventoryTab();
            fetchLiveCatalog(true).catch(() => {});
            showToast(`Updated stock for "${prod.name}" to ${nextStock}`);
          } catch (err) {
            showToast(err.message);
            btn.disabled = false;
          }
        });
      });

      container.querySelectorAll("[data-inv-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const prod = adminState.products.find((x) => x.id === btn.dataset.invEdit);
          if (prod) openProductModal(prod);
        });
      });

      container.querySelectorAll("[data-inv-delete]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const prod = adminState.products.find((x) => x.id === btn.dataset.invDelete);
          if (!prod) return;
          if (!window.confirm(`Delete "${prod.name}" permanently from Supabase and Storage?`)) return;
          btn.disabled = true;
          try {
            await supabaseAdminDeleteProduct(session.access_token, prod);
            adminState.products = adminState.products.filter((x) => x.id !== prod.id);
            renderInventoryTab();
            fetchLiveCatalog(true).catch(() => {});
            showToast(`Deleted "${prod.name}"`);
          } catch (err) {
            showToast(err.message);
            btn.disabled = false;
          }
        });
      });
    }

    // --- Add / Edit Product Modal ---
    function openProductModal(product) {
      const host = document.getElementById("adminModalHost");
      if (!host) return;
      const isEdit = Boolean(product);
      const modalImages = isEdit ? [...(product.images || [])] : [];
      const selectedThemes = new Set(isEdit ? product.themes || [] : ["Everyday"]);
      const selectedExtras = new Set(isEdit ? product.extraCategories || [] : []);
      const pendingDeleteUrls = [];
      const sessionUploadedUrls = [];

      host.innerHTML = `
        <div id="productModalBackdrop" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div class="bg-[#EEE2D4] border border-border rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
            <div class="flex items-center justify-between px-6 py-4 bg-[#D7C6B4] border-b border-border">
              <h2 class="font-urbanist font-semibold text-lg text-[#32191D]">${isEdit ? `Edit Product: ${escapeHtml(product.name)}` : "Add New Product"}</h2>
              <button type="button" id="closeProductModalBtn" class="p-1.5 text-[#471D1F] hover:text-[#32191D] cursor-pointer">
                <i class="fas fa-times text-base"></i>
              </button>
            </div>

            <form id="productCrudForm" class="p-6 space-y-4 overflow-y-auto text-xs font-ibm-plex-sans">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Product Name *</label>
                  <input type="text" id="prodNameInput" required value="${escapeHtml(isEdit ? product.name : "")}" placeholder="e.g. Celestial Gold Ring" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                </div>
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Slug *</label>
                  <input type="text" id="prodSlugInput" required value="${escapeHtml(isEdit ? product.slug : "")}" placeholder="celestial-gold-ring" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D] font-mono">
                </div>
              </div>

              <div class="grid grid-cols-3 gap-3">
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Price (₹) *</label>
                  <input type="number" id="prodPriceInput" required min="1" step="0.01" value="${isEdit ? product.price : ""}" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                </div>
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Original Price (₹)</label>
                  <input type="number" id="prodOrigPriceInput" min="0" step="0.01" value="${isEdit && product.originalPrice ? product.originalPrice : ""}" placeholder="Optional MRP" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                </div>
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Stock Qty *</label>
                  <input type="number" id="prodStockInput" required min="0" step="1" value="${isEdit ? product.stock : 10}" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Primary Category (1 Mandatory) *</label>
                  <select id="prodPrimaryCatSelect" required class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                    ${coreCategories.map((c) => `<option value="${escapeHtml(c.slug)}" ${isEdit && product.primaryCategory === c.slug ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
                  </select>
                </div>
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Audience (1 Mandatory) *</label>
                  <div class="grid grid-cols-3 gap-2">
                    ${["women", "men", "unisex"]
                      .map(
                        (aud) => `
                          <label class="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border border-border bg-[#FAF5EF] cursor-pointer">
                            <input type="radio" name="prodAudience" value="${aud}" ${(isEdit ? product.audience === aud : aud === "women") ? "checked" : ""} class="accent-primary">
                            <span class="font-medium">${getAudienceLabel(aud)}</span>
                          </label>
                        `
                      )
                      .join("")}
                  </div>
                </div>
              </div>

              <div>
                <label class="block font-semibold text-[#32191D] mb-1.5">Themes (Multi-Select for Recommendations)</label>
                <div id="prodThemesWrap" class="flex flex-wrap gap-1.5">
                  ${STORE_THEMES.map(
                    (t) => `<button type="button" data-modal-theme="${escapeHtml(t)}" class="px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors">${escapeHtml(t)}</button>`
                  ).join("")}
                </div>
              </div>

              <div>
                <label class="block font-semibold text-[#32191D] mb-1.5">Optional Extra Collections</label>
                <div id="prodExtrasWrap" class="flex flex-wrap gap-1.5">
                  ${EXTRA_COLLECTION_OPTIONS.map(
                    (ec) => `<button type="button" data-modal-extra="${escapeHtml(ec.slug)}" class="px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors">${escapeHtml(ec.label)}</button>`
                  ).join("")}
                </div>
              </div>

              <div>
                <label class="block font-semibold text-[#32191D] mb-1">Description</label>
                <textarea id="prodDescInput" rows="2" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">${escapeHtml(isEdit ? product.description : "")}</textarea>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Material</label>
                  <input type="text" id="prodMaterialInput" value="${escapeHtml(isEdit ? product.material : "")}" placeholder="e.g. 316L Stainless Steel" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                </div>
                <div>
                  <label class="block font-semibold text-[#32191D] mb-1">Sizing / Fit</label>
                  <input type="text" id="prodSizingInput" value="${escapeHtml(isEdit ? product.sizing : "")}" placeholder="e.g. Adjustable Free Size" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-[#32191D]">
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-5 pt-1">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" id="prodIsNewInput" ${isEdit && product.isNew ? "checked" : ""} class="accent-primary">
                  <span class="font-medium text-[#32191D]">Mark as NEW Arrival</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" id="prodIsActiveInput" ${!isEdit || product.isActive ? "checked" : ""} class="accent-primary">
                  <span class="font-medium text-[#32191D]">Active on Storefront</span>
                </label>
              </div>

              <!-- Multi-Image Uploader -->
              <div class="rounded-xl bg-[#FAF5EF] border border-border p-3.5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p class="font-semibold text-[#32191D]">Product Images (Exact Website Sequence · #1 = Cover &amp; First Slide)</p>
                    <p class="text-[11px] text-[#6E534F]">Upload JPG, PNG, or WebP (&le; 2 MB each). After upload, drag or use arrows to reorder, and click Edit to adjust zoom/framing anytime.</p>
                  </div>
                  <label class="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer">
                    <i class="fas fa-upload mr-1"></i> Upload Images
                    <input type="file" id="prodImageFilesInput" multiple accept="image/jpeg,image/png,image/webp" class="hidden">
                  </label>
                </div>

                <div class="flex gap-2">
                  <input type="url" id="prodImageUrlAddInput" placeholder="https://inolzqwmaewoqmocyynt.supabase.co/... or /assets/..." class="flex-1 px-3 py-1.5 rounded bg-white border border-border text-xs text-[#32191D]">
                  <button type="button" id="prodImageUrlAddBtn" class="px-3 py-1.5 rounded bg-[#D7C6B4] border border-border font-semibold hover:bg-surface-hover cursor-pointer">Add URL</button>
                </div>
                <p class="text-[11px] text-[#471D1F]">Allowed URLs: uploaded Supabase images, <code>cdn.xpress.site</code>, or local <code>/assets/...</code> paths.</p>

                <p id="prodImageUploadStatus" class="hidden text-[11px] text-[#471D1F] font-medium"></p>
                <div id="prodImagePreviews" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5"></div>
              </div>

              <p id="prodModalError" class="hidden text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>

              <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                <button type="button" id="cancelProductModalBtn" class="px-4 py-2 rounded-lg border border-border bg-white text-[#32191D] font-semibold cursor-pointer">Cancel</button>
                <button type="submit" id="saveProductModalBtn" class="px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer">
                  ${isEdit ? "Save Changes" : "Create Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      `;

      const nameInput = document.getElementById("prodNameInput");
      const slugInput = document.getElementById("prodSlugInput");
      let slugManuallyEdited = isEdit;
      nameInput.addEventListener("input", () => {
        if (!slugManuallyEdited) {
          slugInput.value = slugifyName(nameInput.value);
        }
      });
      slugInput.addEventListener("input", () => {
        slugManuallyEdited = true;
      });

      function renderModalPills() {
        document.querySelectorAll("[data-modal-theme]").forEach((btn) => {
          const on = selectedThemes.has(btn.dataset.modalTheme);
          btn.className = `px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${on ? "bg-primary text-primary-foreground border-primary" : "bg-[#FAF5EF] text-[#32191D] border-border hover:border-primary"}`;
        });
        document.querySelectorAll("[data-modal-extra]").forEach((btn) => {
          const on = selectedExtras.has(btn.dataset.modalExtra);
          btn.className = `px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${on ? "bg-[#32191D] text-[#EEE2D4] border-[#32191D]" : "bg-[#FAF5EF] text-[#32191D] border-border hover:border-primary"}`;
        });
      }

      document.querySelectorAll("[data-modal-theme]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.dataset.modalTheme;
          if (selectedThemes.has(val)) selectedThemes.delete(val);
          else selectedThemes.add(val);
          renderModalPills();
        });
      });

      document.querySelectorAll("[data-modal-extra]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.dataset.modalExtra;
          if (selectedExtras.has(val)) selectedExtras.delete(val);
          else selectedExtras.add(val);
          renderModalPills();
        });
      });
      renderModalPills();

      function openImageFrameModal(imageUrl) {
        return new Promise((resolve) => {
          const FRAME = 320;
          const initial = parseImageFrame(imageUrl);
          const overlay = document.createElement("div");
          overlay.id = "imageFrameOverlay";
          overlay.className = "fixed inset-0 bg-black/75 z-[60] flex items-center justify-center p-4";
          overlay.innerHTML = `
            <div class="bg-[#EEE2D4] border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
              <div class="flex items-center justify-between px-5 py-3.5 bg-[#D7C6B4] border-b border-border">
                <h3 class="font-urbanist font-semibold text-base text-[#32191D]">Edit Image Frame &amp; Zoom</h3>
                <button type="button" id="frameCancelTopBtn" class="p-1 text-[#471D1F] hover:text-[#32191D] cursor-pointer">
                  <i class="fas fa-times"></i>
                </button>
              </div>
              <div class="p-5 space-y-4">
                <p class="text-[11px] font-ibm-plex-sans text-[#6E534F] text-center">Drag inside the frame to reposition or adjust zoom. Original photo stays intact so you can zoom out or reset anytime.</p>
                <div class="flex justify-center">
                  <div id="frameViewportBox" class="relative w-[320px] h-[320px] overflow-hidden rounded border-2 border-[#471D1F] bg-[#1C1012] cursor-grab active:cursor-grabbing select-none touch-none shadow-inner">
                    <img id="framePreviewImg" src="${escapeHtml(initial.baseUrl)}" alt="Frame preview" class="w-full h-full object-cover pointer-events-none select-none">
                    <div class="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                      <div class="border-r border-b border-white/25"></div>
                      <div class="border-r border-b border-white/25"></div>
                      <div class="border-b border-white/25"></div>
                      <div class="border-r border-b border-white/25"></div>
                      <div class="border-r border-b border-white/25"></div>
                      <div class="border-b border-white/25"></div>
                      <div class="border-r border-white/25"></div>
                      <div class="border-r border-white/25"></div>
                      <div></div>
                    </div>
                  </div>
                </div>
                <div class="flex items-center gap-2 text-xs font-ibm-plex-sans text-[#32191D]">
                  <button type="button" id="frameZoomOutBtn" aria-label="Zoom out" class="w-7 h-7 rounded border border-border bg-white font-bold hover:bg-surface-hover cursor-pointer">−</button>
                  <input type="range" id="frameZoomSlider" min="1" max="3" step="0.05" value="${initial.zoom}" class="flex-1 accent-[#471D1F] cursor-pointer">
                  <button type="button" id="frameZoomInBtn" aria-label="Zoom in" class="w-7 h-7 rounded border border-border bg-white font-bold hover:bg-surface-hover cursor-pointer">+</button>
                  <span id="frameZoomVal" class="font-mono text-[11px] w-11 text-right">${initial.zoom.toFixed(2)}x</span>
                </div>
                <div class="flex items-center justify-between text-[11px] font-ibm-plex-sans text-[#6E534F]">
                  <span id="frameFocusLabel" class="font-mono">Focus: ${initial.posX.toFixed(0)}%, ${initial.posY.toFixed(0)}%</span>
                  <button type="button" id="frameResetBtn" class="px-2.5 py-1 rounded border border-border bg-white text-[11px] font-semibold text-[#32191D] hover:bg-surface-hover cursor-pointer">Reset Frame</button>
                </div>
                <p id="frameModalErr" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2"></p>
                <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                  <button type="button" id="frameCancelBtn" class="px-4 py-2 rounded-lg border border-border bg-white text-xs font-ibm-plex-sans font-semibold text-[#32191D] cursor-pointer">Cancel</button>
                  <button type="button" id="frameApplyBtn" class="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold cursor-pointer">Save Frame</button>
                </div>
              </div>
            </div>
          `;
          document.body.appendChild(overlay);

          const imgEl = document.getElementById("framePreviewImg");
          const viewportBox = document.getElementById("frameViewportBox");
          const zoomSlider = document.getElementById("frameZoomSlider");
          const zoomValEl = document.getElementById("frameZoomVal");
          const focusLabelEl = document.getElementById("frameFocusLabel");
          const errEl = document.getElementById("frameModalErr");
          const applyBtn = document.getElementById("frameApplyBtn");

          let zoom = initial.zoom;
          let posX = initial.posX;
          let posY = initial.posY;
          let dragging = false;
          let dragStartX = 0;
          let dragStartY = 0;
          let startPosX = posX;
          let startPosY = posY;

          const finish = (nextUrl) => {
            overlay.remove();
            resolve(nextUrl);
          };

          const renderFrameState = () => {
            zoom = Math.min(3, Math.max(1, Number(zoom) || 1));
            posX = Math.min(100, Math.max(0, Number(posX)));
            posY = Math.min(100, Math.max(0, Number(posY)));
            zoomSlider.value = zoom.toFixed(2);
            zoomValEl.textContent = `${zoom.toFixed(2)}x`;
            focusLabelEl.textContent = `Focus: ${posX.toFixed(0)}%, ${posY.toFixed(0)}%`;
            imgEl.style.objectPosition = `${posX}% ${posY}%`;
            imgEl.style.transformOrigin = `${posX}% ${posY}%`;
            imgEl.style.transform = `scale(${zoom})`;
          };

          imgEl.onerror = () => {
            errEl.textContent = "Unable to preview this image.";
            errEl.classList.remove("hidden");
            applyBtn.disabled = true;
          };
          renderFrameState();

          zoomSlider.addEventListener("input", () => {
            zoom = Number(zoomSlider.value) || 1;
            renderFrameState();
          });
          document.getElementById("frameZoomOutBtn").addEventListener("click", () => {
            zoom = Math.max(1, zoom - 0.15);
            renderFrameState();
          });
          document.getElementById("frameZoomInBtn").addEventListener("click", () => {
            zoom = Math.min(3, zoom + 0.15);
            renderFrameState();
          });

          viewportBox.addEventListener("pointerdown", (e) => {
            dragging = true;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            startPosX = posX;
            startPosY = posY;
            try {
              viewportBox.setPointerCapture(e.pointerId);
            } catch {}
          });
          viewportBox.addEventListener("pointermove", (e) => {
            if (!dragging) return;
            const sensitivity = (100 / FRAME) / Math.max(0.7, zoom * 0.85);
            posX = startPosX - (e.clientX - dragStartX) * sensitivity;
            posY = startPosY - (e.clientY - dragStartY) * sensitivity;
            renderFrameState();
          });
          const endDrag = () => {
            dragging = false;
          };
          viewportBox.addEventListener("pointerup", endDrag);
          viewportBox.addEventListener("pointercancel", endDrag);

          document.getElementById("frameResetBtn").addEventListener("click", () => {
            zoom = 1;
            posX = 50;
            posY = 50;
            renderFrameState();
          });
          document.getElementById("frameCancelTopBtn").addEventListener("click", () => finish(null));
          document.getElementById("frameCancelBtn").addEventListener("click", () => finish(null));
          applyBtn.addEventListener("click", () => {
            finish(formatFramedImageUrl(initial.baseUrl, { zoom, posX, posY }));
          });
        });
      }

      let dragSourceIdx = null;

      function renderImagePreviews() {
        const previewHost = document.getElementById("prodImagePreviews");
        if (!previewHost) return;
        if (modalImages.length === 0) {
          previewHost.innerHTML = `<div class="col-span-full py-4 text-center text-[11px] text-[#6E534F] border border-dashed border-border rounded-lg">No images added yet. Upload at least 1 product photo.</div>`;
          return;
        }
        previewHost.innerHTML = modalImages
          .map((url, idx) => {
            const frameMeta = parseImageFrame(url);
            return `
              <div data-img-tile="${idx}" draggable="true" class="relative rounded-lg overflow-hidden border ${idx === 0 ? "border-primary ring-2 ring-primary/40" : "border-border"} bg-white flex flex-col">
                <div class="relative w-full h-24 overflow-hidden bg-[#E4D5C5]">
                  <img src="${escapeHtml(url)}" alt="Preview ${idx + 1}" class="w-full h-full object-cover pointer-events-none" ${getImageFrameAttrs(url)}>
                  <span class="absolute top-1 left-1 px-1.5 py-0.5 rounded ${idx === 0 ? "bg-primary text-primary-foreground" : "bg-[#32191D]/80 text-[#EEE2D4]"} text-[9px] font-bold uppercase shadow-sm">
                    #${idx + 1}${idx === 0 ? " · Cover" : ""}
                  </span>
                  ${frameMeta.hasCustomFrame ? `<span class="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#EEE2D4]/95 text-[#32191D] border border-border text-[9px] font-mono font-bold shadow-sm">${frameMeta.zoom.toFixed(1)}x</span>` : ""}
                </div>
                <div class="flex flex-col gap-1.5 px-2 py-1.5 bg-[#EEE2D4] border-t border-border">
                  <div class="flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1">
                      <button type="button" data-img-move="${idx}:-1" ${idx === 0 ? "disabled" : ""} title="Move left" aria-label="Move image ${idx + 1} earlier" class="w-6 h-5 rounded border border-border bg-white text-[11px] font-bold text-[#32191D] hover:bg-surface-hover disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center">‹</button>
                      <button type="button" data-img-move="${idx}:1" ${idx === modalImages.length - 1 ? "disabled" : ""} title="Move right" aria-label="Move image ${idx + 1} later" class="w-6 h-5 rounded border border-border bg-white text-[11px] font-bold text-[#32191D] hover:bg-surface-hover disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center">›</button>
                    </div>
                    ${idx !== 0 ? `<button type="button" data-img-cover="${idx}" title="Move to #1 Cover" class="text-[10px] font-semibold text-primary hover:underline cursor-pointer">Set Cover</button>` : `<span class="text-[10px] font-medium text-[#6E534F]">Primary</span>`}
                  </div>
                  <div class="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                    <button type="button" data-img-edit="${idx}" class="text-[11px] font-semibold text-[#471D1F] hover:underline cursor-pointer">Edit</button>
                    <button type="button" data-img-remove="${idx}" class="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer">Remove</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join("");

        previewHost.querySelectorAll("[data-img-tile]").forEach((tile) => {
          tile.addEventListener("dragstart", (e) => {
            dragSourceIdx = Number(tile.dataset.imgTile);
            tile.classList.add("opacity-50");
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(dragSourceIdx));
            }
          });
          tile.addEventListener("dragend", () => {
            tile.classList.remove("opacity-50");
            dragSourceIdx = null;
          });
          tile.addEventListener("dragover", (e) => {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          });
          tile.addEventListener("drop", (e) => {
            e.preventDefault();
            const targetIdx = Number(tile.dataset.imgTile);
            if (
              Number.isInteger(dragSourceIdx) &&
              Number.isInteger(targetIdx) &&
              dragSourceIdx !== targetIdx &&
              dragSourceIdx >= 0 &&
              dragSourceIdx < modalImages.length &&
              targetIdx >= 0 &&
              targetIdx < modalImages.length
            ) {
              const [moved] = modalImages.splice(dragSourceIdx, 1);
              modalImages.splice(targetIdx, 0, moved);
              dragSourceIdx = null;
              renderImagePreviews();
            }
          });
        });

        previewHost.querySelectorAll("[data-img-move]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const [idxStr, deltaStr] = String(btn.dataset.imgMove || "").split(":");
            const idx = Number(idxStr);
            const targetIdx = idx + Number(deltaStr);
            if (
              Number.isInteger(idx) &&
              Number.isInteger(targetIdx) &&
              idx >= 0 &&
              idx < modalImages.length &&
              targetIdx >= 0 &&
              targetIdx < modalImages.length
            ) {
              const [moved] = modalImages.splice(idx, 1);
              modalImages.splice(targetIdx, 0, moved);
              renderImagePreviews();
            }
          });
        });

        previewHost.querySelectorAll("[data-img-cover]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.imgCover);
            if (idx > 0 && idx < modalImages.length) {
              const [chosen] = modalImages.splice(idx, 1);
              modalImages.unshift(chosen);
              renderImagePreviews();
            }
          });
        });

        previewHost.querySelectorAll("[data-img-edit]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.imgEdit);
            const currentUrl = modalImages[idx];
            if (!currentUrl) return;
            const updatedUrl = await openImageFrameModal(currentUrl);
            if (!updatedUrl) return;
            modalImages[idx] = updatedUrl;
            renderImagePreviews();
            const statusEl = document.getElementById("prodImageUploadStatus");
            if (statusEl) {
              statusEl.textContent = `Updated framing for image #${idx + 1}. Click Save to apply to website.`;
              statusEl.classList.remove("hidden");
            }
          });
        });

        previewHost.querySelectorAll("[data-img-remove]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.imgRemove);
            const [removedUrl] = modalImages.splice(idx, 1);
            if (removedUrl && extractStorageObjectPath(removedUrl)) {
              pendingDeleteUrls.push(removedUrl);
            }
            renderImagePreviews();
          });
        });
      }
      renderImagePreviews();

      document.getElementById("prodImageFilesInput").addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const statusEl = document.getElementById("prodImageUploadStatus");
        statusEl.textContent = `Uploading ${files.length} image(s) to Supabase Storage...`;
        statusEl.classList.remove("hidden");

        try {
          for (const file of files) {
            const url = await supabaseAdminUploadProductImage(
              session.access_token,
              file,
              slugInput.value.trim() || nameInput.value.trim() || "product"
            );
            modalImages.push(url);
            sessionUploadedUrls.push(url);
          }
          renderImagePreviews();
          statusEl.textContent = `Uploaded ${files.length} image(s). Reorder arrows or click Edit on any image to zoom/reframe.`;
        } catch (err) {
          statusEl.textContent = err.message;
        } finally {
          e.target.value = "";
        }
      });

      document.getElementById("prodImageUrlAddBtn").addEventListener("click", () => {
        const urlInput = document.getElementById("prodImageUrlAddInput");
        const val = urlInput.value.trim();
        if (!val) return;
        const safe = sanitizeImageUrl(val);
        if (!isCspAllowedImageUrl(val) || (safe === FALLBACK_PRODUCT_IMAGE && !val.startsWith(FALLBACK_PRODUCT_IMAGE) && !val.startsWith("/assets/eyeconic-logo.jpg"))) {
          showToast("Only Supabase Storage (inolzqwmaewoqmocyynt.supabase.co), cdn.xpress.site, or /assets/... image URLs are allowed by site CSP.");
          return;
        }
        modalImages.push(safe);
        urlInput.value = "";
        renderImagePreviews();
      });

      async function closeModal(discardUploads = true) {
        host.innerHTML = "";
        if (discardUploads && sessionUploadedUrls.length > 0) {
          const uniqueOrphans = Array.from(new Set(sessionUploadedUrls));
          for (const orphanUrl of uniqueOrphans) {
            await supabaseAdminDeleteStorageImage(session.access_token, orphanUrl);
          }
        }
      }

      document.getElementById("closeProductModalBtn").addEventListener("click", () => closeModal(true));
      document.getElementById("cancelProductModalBtn").addEventListener("click", () => closeModal(true));

      document.getElementById("productCrudForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const errBox = document.getElementById("prodModalError");
        const saveBtn = document.getElementById("saveProductModalBtn");
        errBox.classList.add("hidden");

        const name = nameInput.value.trim();
        const slug = slugifyName(slugInput.value.trim() || name);
        const price = Number(document.getElementById("prodPriceInput").value);
        const origRaw = document.getElementById("prodOrigPriceInput").value.trim();
        const original_price = origRaw && Number(origRaw) > price ? Number(origRaw) : null;
        const stock = Math.max(0, Math.floor(Number(document.getElementById("prodStockInput").value)));
        const primary_category = document.getElementById("prodPrimaryCatSelect").value;
        const audienceEl = document.querySelector('input[name="prodAudience"]:checked');
        const audience = audienceEl ? audienceEl.value : "women";

        if (!name || !slug || !Number.isFinite(price) || price <= 0) {
          errBox.textContent = "Please provide a valid name, slug, and positive price.";
          errBox.classList.remove("hidden");
          return;
        }
        if (modalImages.length === 0) {
          errBox.textContent = "Please upload or add at least one product image.";
          errBox.classList.remove("hidden");
          return;
        }

        const payload = {
          slug,
          name,
          description: document.getElementById("prodDescInput").value.trim(),
          price,
          original_price,
          stock,
          primary_category,
          extra_categories: Array.from(selectedExtras),
          audience,
          themes: Array.from(selectedThemes),
          images: modalImages,
          material: document.getElementById("prodMaterialInput").value.trim(),
          sizing: document.getElementById("prodSizingInput").value.trim(),
          is_new: document.getElementById("prodIsNewInput").checked,
          is_active: document.getElementById("prodIsActiveInput").checked
        };

        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";
        try {
          const saved = await supabaseAdminSaveProduct(session.access_token, payload, isEdit ? product.id : null);
          for (const remUrl of pendingDeleteUrls) {
            await supabaseAdminDeleteStorageImage(session.access_token, remUrl);
          }
          if (saved) {
            if (isEdit) {
              adminState.products = adminState.products.map((p) => (p.id === saved.id ? saved : p));
            } else {
              adminState.products.unshift(saved);
            }
          } else {
            adminState.products = await supabaseAdminFetchProducts(session.access_token);
          }
          closeModal(false);
          renderInventoryTab();
          fetchLiveCatalog(true).catch(() => {});
          showToast(isEdit ? `Updated "${name}"` : `Created "${name}"`);
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove("hidden");
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? "Save Changes" : "Create Product";
        }
      });
    }

    // --- Tab 2: Orders & Tracking ---
    function renderOrdersTab() {
      const container = document.getElementById("adminTabContent");
      if (!container) return;

      const orders = adminState.orders;
      const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
      const preparingCount = orders.filter((o) => {
        const st = String(o.status || "").toLowerCase();
        return st.includes("preparing") || st.includes("confirmed");
      }).length;
      const shippedCount = orders.filter((o) => {
        const st = String(o.status || "").toLowerCase();
        return st.includes("shipped") || st.includes("delivered");
      }).length;

      const filteredOrders = orders.filter((o) => {
        if (adminState.orderSearch) {
          const q = adminState.orderSearch.toLowerCase();
          const match =
            String(o.order_id || "").toLowerCase().includes(q) ||
            String(o.customer_name || "").toLowerCase().includes(q) ||
            String(o.email || "").toLowerCase().includes(q) ||
            String(o.phone || "").toLowerCase().includes(q) ||
            String(o.tracking_id || "").toLowerCase().includes(q);
          if (!match) return false;
        }
        const st = String(o.status || "").toLowerCase();
        if (adminState.orderStatusFilter === "preparing" && !(st.includes("preparing") || st.includes("confirmed"))) return false;
        if (adminState.orderStatusFilter === "packed" && !st.includes("packed")) return false;
        if (adminState.orderStatusFilter === "shipped" && !st.includes("shipped")) return false;
        if (adminState.orderStatusFilter === "delivered" && !st.includes("delivered")) return false;
        if (adminState.orderStatusFilter === "cancelled" && !st.includes("cancelled")) return false;
        return true;
      });

      const statusFilters = [
        { key: "all", label: "All" },
        { key: "preparing", label: "Preparing / Confirmed" },
        { key: "packed", label: "Packed" },
        { key: "shipped", label: "Shipped" },
        { key: "delivered", label: "Delivered" },
        { key: "cancelled", label: "Cancelled" }
      ];

      container.innerHTML = `
        <div class="space-y-5">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Total Orders</p>
              <p class="text-2xl font-bold text-[#32191D] mt-1">${orders.length}</p>
            </div>
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Total Sales</p>
              <p class="text-2xl font-bold text-[#471D1F] mt-1">₹${formatINR(totalRevenue)}</p>
            </div>
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Preparing Dispatch</p>
              <p class="text-2xl font-bold text-amber-700 mt-1">${preparingCount}</p>
            </div>
            <div class="p-4 rounded-xl bg-[#EEE2D4] border border-border">
              <p class="text-[11px] uppercase tracking-wider text-[#6E534F]">Shipped / Delivered</p>
              <p class="text-2xl font-bold text-green-700 mt-1">${shippedCount}</p>
            </div>
          </div>

          <div class="bg-[#EEE2D4] border border-border rounded-xl p-4 space-y-3">
            <input type="text" id="orderSearchInput" value="${escapeHtml(adminState.orderSearch)}" placeholder="Search by Order ID, Customer Name, Email, Phone, or Tracking ID..." class="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
            <div class="flex flex-wrap gap-1.5">
              ${statusFilters
                .map(
                  (sf) =>
                    `<button type="button" data-order-status-filter="${sf.key}" class="px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${adminState.orderStatusFilter === sf.key ? "bg-primary text-primary-foreground font-semibold" : "bg-[#FAF5EF] text-[#32191D] border border-border hover:bg-[#D7C6B4]"}">${sf.label}</button>`
                )
                .join("")}
            </div>
          </div>

          ${
            filteredOrders.length === 0
              ? `<p class="text-center py-10 text-[#471D1F] bg-[#EEE2D4] rounded-xl border border-border">No matching orders found.</p>`
              : `<div class="space-y-4">
                  ${filteredOrders
                    .map((order) => {
                      const itemsList = Array.isArray(order.items) ? order.items : [];
                      const dateStr = order.created_at ? new Date(order.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";
                      const statusList = ORDER_STATUS_OPTIONS.includes(order.status) ? ORDER_STATUS_OPTIONS : [order.status, ...ORDER_STATUS_OPTIONS].filter(Boolean);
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
                            ${itemsList.length > 0 ? itemsList.map((it) => `<p>• ${it.qty} × <strong>${escapeHtml(it.name || it.slug)}</strong> ${it.lineTotal || it.price ? `(₹${formatINR(it.lineTotal || it.price * it.qty)})` : ""}</p>`).join("") : `<p class="text-[#6E534F]">Items recorded on Razorpay receipt</p>`}
                          </div>
                          <div class="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t border-border/70 items-center">
                            <select data-admin-status class="md:col-span-4 px-3 py-2 rounded bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                              ${statusList.map((st) => `<option value="${escapeHtml(st)}" ${order.status === st ? "selected" : ""}>${escapeHtml(st)}</option>`).join("")}
                            </select>
                            <input type="text" data-admin-tracking-id value="${escapeHtml(order.tracking_id || "")}" placeholder="Tracking ID (e.g. EK123456789IN)" class="md:col-span-3 px-3 py-2 rounded bg-[#FAF5EF] border border-border text-xs text-[#32191D] font-mono">
                            <input type="text" data-admin-tracking-note value="${escapeHtml(order.tracking_note || "")}" placeholder="Tracking / Dispatch Note (optional)" class="md:col-span-3 px-3 py-2 rounded bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                            <div class="md:col-span-2 flex items-center justify-end gap-1.5">
                              <button type="button" data-admin-save="${escapeHtml(order.id)}" class="flex-1 px-3 py-2 rounded bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer">
                                Save
                              </button>
                              <button type="button" data-admin-delete="${escapeHtml(order.id)}" data-admin-order-id="${escapeHtml(order.order_id)}" class="px-2.5 py-2 rounded border border-red-300 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold cursor-pointer transition-colors" title="Delete Order">
                                <i class="fas fa-trash-alt"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </div>
      `;

      document.getElementById("orderSearchInput").addEventListener("input", (e) => {
        adminState.orderSearch = e.target.value;
        renderOrdersTab();
        const inp = document.getElementById("orderSearchInput");
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      });

      container.querySelectorAll("[data-order-status-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          adminState.orderStatusFilter = btn.dataset.orderStatusFilter;
          renderOrdersTab();
        });
      });

      container.querySelectorAll("[data-admin-save]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const rowId = btn.dataset.adminSave;
          const card = btn.closest("[data-admin-order-row]");
          const status = card.querySelector("[data-admin-status]").value;
          const tracking_id = card.querySelector("[data-admin-tracking-id]").value.trim();
          const tracking_note = card.querySelector("[data-admin-tracking-note]").value.trim();
          btn.disabled = true;
          btn.textContent = "Saving...";
          try {
            await supabaseAdminUpdateOrder(session.access_token, rowId, { status, tracking_id, tracking_note });
            const target = adminState.orders.find((o) => o.id === rowId);
            if (target) {
              target.status = status;
              target.tracking_id = tracking_id || null;
              target.tracking_note = tracking_note || null;
            }
            showToast("Order status & tracking updated in Supabase");
          } catch (err) {
            showToast(err.message);
          } finally {
            btn.disabled = false;
            btn.textContent = "Save";
          }
        });
      });

      container.querySelectorAll("[data-admin-delete]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const rowId = btn.dataset.adminDelete;
          const orderCode = btn.dataset.adminOrderId || "this order";
          if (!window.confirm(`Delete order ${orderCode} permanently from Supabase?`)) return;
          btn.disabled = true;
          try {
            await supabaseAdminDeleteOrder(session.access_token, rowId);
            adminState.orders = adminState.orders.filter((o) => o.id !== rowId);
            showToast(`Deleted order ${orderCode}`);
            renderOrdersTab();
          } catch (err) {
            showToast(err.message);
            btn.disabled = false;
          }
        });
      });
    }

    // --- Tab 3: Support Tickets Inbox ---
    function renderTicketsTab() {
      const container = document.getElementById("adminTabContent");
      if (!container) return;

      const tickets = adminState.tickets;
      const filteredTickets = tickets.filter((t) => {
        if (adminState.ticketStatusFilter !== "all" && t.status !== adminState.ticketStatusFilter) return false;
        if (adminState.ticketSearch) {
          const q = adminState.ticketSearch.toLowerCase();
          const hit =
            String(t.ticket_id || "").toLowerCase().includes(q) ||
            String(t.customer_name || "").toLowerCase().includes(q) ||
            String(t.email || "").toLowerCase().includes(q) ||
            String(t.order_id || "").toLowerCase().includes(q) ||
            String(t.subject || "").toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      });

      const selectedTicket =
        filteredTickets.find((t) => t.id === adminState.selectedTicketId) ||
        tickets.find((t) => t.id === adminState.selectedTicketId) ||
        filteredTickets[0] ||
        null;
      if (selectedTicket) adminState.selectedTicketId = selectedTicket.id;

      const statusBadgeClass = (st) => {
        if (st === "resolved") return "bg-green-100 text-green-800 border-green-300";
        if (st === "in_progress") return "bg-amber-100 text-amber-800 border-amber-300";
        return "bg-red-100 text-red-800 border-red-300";
      };

      const CANNED_REPLIES = [
        {
          label: "Dispatch & Tracking",
          text: "Hi! Your Eyeconic order is packed and will be dispatched via India Post within 2–3 working days. Once picked up, your India Post tracking ID will appear on our Track Order modal."
        },
        {
          label: "Request Unboxing Video",
          text: "Hi! To process a damaged or wrong-item claim under our 24-hour policy, please share an uncut 360-degree parcel opening/unboxing video clearly showing the shipping label and issue."
        },
        {
          label: "Sizing & Care",
          text: "Hi! Most promise and tulip rings feature an adjustable comfort band. Please keep your piece dry and away from direct perfume or sanitizer sprays for lasting shine."
        },
        {
          label: "Resolved Closing",
          text: "Thank you for contacting Eyeconic Care! We're glad this is resolved. Feel free to reply anytime if you need further assistance."
        }
      ];

      container.innerHTML = `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 bg-[#EEE2D4] border border-border rounded-xl p-4">
            <div class="flex flex-wrap gap-1.5">
              ${[
                { k: "all", l: `All (${tickets.length})` },
                { k: "open", l: `Open (${tickets.filter((t) => t.status === "open").length})` },
                { k: "in_progress", l: `In Progress (${tickets.filter((t) => t.status === "in_progress").length})` },
                { k: "resolved", l: `Resolved (${tickets.filter((t) => t.status === "resolved").length})` }
              ]
                .map(
                  (f) =>
                    `<button type="button" data-ticket-filter="${f.k}" class="px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${adminState.ticketStatusFilter === f.k ? "bg-primary text-primary-foreground font-semibold" : "bg-[#FAF5EF] text-[#32191D] border border-border"}">${f.l}</button>`
                )
                .join("")}
            </div>
            <input type="text" id="ticketSearchInput" value="${escapeHtml(adminState.ticketSearch)}" placeholder="Search ticket ID, email, order ID..." class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D] min-w-[240px]">
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <!-- Left Ticket List -->
            <div class="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
              ${
                filteredTickets.length === 0
                  ? `<div class="rounded-xl bg-[#EEE2D4] border border-border p-8 text-center text-xs text-[#6E534F]">No support tickets match your filter.</div>`
                  : filteredTickets
                      .map((t) => {
                        const isSelected = selectedTicket && t.id === selectedTicket.id;
                        const dateStr = t.updated_at ? new Date(t.updated_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "";
                        return `
                          <button type="button" data-select-ticket="${escapeHtml(t.id)}" class="w-full text-left rounded-xl p-4 border transition-all cursor-pointer ${isSelected ? "bg-[#FAF5EF] border-primary ring-2 ring-primary/30 shadow-sm" : "bg-[#EEE2D4] border-border hover:bg-[#FAF5EF]"}">
                            <div class="flex items-center justify-between gap-2 mb-1">
                              <span class="font-mono font-bold text-xs text-[#471D1F]">${escapeHtml(t.ticket_id)}</span>
                              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${statusBadgeClass(t.status)}">${escapeHtml(String(t.status || "open").replace("_", " "))}</span>
                            </div>
                            <p class="font-semibold text-sm text-[#32191D] truncate">${escapeHtml(t.subject)}</p>
                            <p class="text-xs text-[#471D1F] truncate mt-0.5">${escapeHtml(t.customer_name)} · ${escapeHtml(t.email)}</p>
                            <div class="flex items-center justify-between gap-2 mt-2 text-[11px] text-[#6E534F]">
                              <span>${escapeHtml(t.category || "General Query")}${t.order_id ? ` · ${escapeHtml(t.order_id)}` : ""}</span>
                              <span>${escapeHtml(dateStr)}</span>
                            </div>
                          </button>
                        `;
                      })
                      .join("")
              }
            </div>

            <!-- Right Conversation Thread & Reply Composer -->
            <div class="lg:col-span-7 rounded-xl bg-[#EEE2D4] border border-border p-5">
              ${
                !selectedTicket
                  ? `<div class="py-16 text-center text-xs text-[#6E534F]">Select a ticket on the left to view the conversation and reply.</div>`
                  : (() => {
                      const msgs = Array.isArray(selectedTicket.messages) ? selectedTicket.messages : [];
                      return `
                        <div class="space-y-4">
                          <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-border">
                            <div>
                              <div class="flex items-center gap-2 flex-wrap">
                                <span class="font-mono font-bold text-sm text-[#471D1F]">${escapeHtml(selectedTicket.ticket_id)}</span>
                                <span class="px-2 py-0.5 rounded bg-[#D7C6B4] text-[10px] font-semibold text-[#32191D]">${escapeHtml(selectedTicket.category || "General Query")}</span>
                                ${selectedTicket.order_id ? `<button type="button" data-jump-order="${escapeHtml(selectedTicket.order_id)}" class="px-2 py-0.5 rounded bg-primary/10 text-[#471D1F] text-[10px] font-mono font-semibold hover:underline cursor-pointer">Order: ${escapeHtml(selectedTicket.order_id)}</button>` : ""}
                              </div>
                              <h3 class="font-semibold text-base text-[#32191D] mt-1">${escapeHtml(selectedTicket.subject)}</h3>
                              <p class="text-xs text-[#6E534F]">${escapeHtml(selectedTicket.customer_name)} &lt;${escapeHtml(selectedTicket.email)}&gt;</p>
                            </div>
                            <div>
                              <label class="block text-[10px] uppercase tracking-wider text-[#6E534F] mb-1">Ticket Status</label>
                              <select id="ticketDetailStatusSelect" class="px-3 py-1.5 rounded-lg bg-[#FAF5EF] border border-border text-xs font-semibold text-[#32191D]">
                                <option value="open" ${selectedTicket.status === "open" ? "selected" : ""}>Open</option>
                                <option value="in_progress" ${selectedTicket.status === "in_progress" ? "selected" : ""}>In Progress</option>
                                <option value="resolved" ${selectedTicket.status === "resolved" ? "selected" : ""}>Resolved</option>
                              </select>
                            </div>
                          </div>

                          <!-- Thread Messages -->
                          <div class="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                            ${
                              msgs.length === 0
                                ? `<p class="text-xs text-[#6E534F]">No messages recorded.</p>`
                                : msgs
                                    .map((m) => {
                                      const isAdmin = m.sender === "admin";
                                      const time = m.created_at ? new Date(m.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";
                                      return `
                                        <div class="rounded-xl p-3.5 border ${isAdmin ? "bg-[#32191D] text-[#EEE2D4] border-[#471D1F] ml-4" : "bg-[#FAF5EF] text-[#32191D] border-border mr-4"}">
                                          <div class="flex items-center justify-between gap-2 mb-1 text-[11px] ${isAdmin ? "text-[#D7C6B4]" : "text-[#6E534F]"}">
                                            <span class="font-semibold">${escapeHtml(m.sender_name || (isAdmin ? "Eyeconic Support" : selectedTicket.customer_name))}</span>
                                            <span>${escapeHtml(time)}</span>
                                          </div>
                                          <p class="text-xs whitespace-pre-wrap leading-relaxed">${escapeHtml(m.body || "")}</p>
                                        </div>
                                      `;
                                    })
                                    .join("")
                            }
                          </div>

                          <!-- Canned Replies + Composer -->
                          <form id="ticketReplyForm" class="pt-3 border-t border-border space-y-3">
                            <div>
                              <span class="block text-[10px] uppercase tracking-wider text-[#6E534F] mb-1.5">Canned Replies</span>
                              <div class="flex flex-wrap gap-1.5">
                                ${CANNED_REPLIES.map(
                                  (cr, i) => `<button type="button" data-canned-reply="${i}" class="px-2.5 py-1 rounded-full bg-[#FAF5EF] border border-border hover:bg-[#D7C6B4] text-[11px] text-[#32191D] cursor-pointer">${escapeHtml(cr.label)}</button>`
                                ).join("")}
                              </div>
                            </div>

                            <textarea id="ticketReplyTextarea" rows="3" required maxlength="3000" placeholder="Write your reply to ${escapeHtml(selectedTicket.customer_name)}..." class="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D] focus:outline-none focus:border-primary"></textarea>

                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <select id="ticketReplyNextStatus" class="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs text-[#32191D]">
                                <option value="in_progress" ${selectedTicket.status === "open" || selectedTicket.status === "in_progress" ? "selected" : ""}>Set Status: In Progress</option>
                                <option value="resolved" ${selectedTicket.status === "resolved" ? "selected" : ""}>Set Status: Resolved</option>
                                <option value="open">Keep Status: Open</option>
                              </select>
                              <button type="submit" id="ticketReplySubmitBtn" class="px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer">
                                <i class="fas fa-paper-plane mr-1.5"></i> Send Reply &amp; Email Customer
                              </button>
                            </div>
                          </form>
                        </div>
                      `;
                    })()
              }
            </div>
          </div>
        </div>
      `;

      container.querySelectorAll("[data-ticket-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          adminState.ticketStatusFilter = btn.dataset.ticketFilter;
          renderTicketsTab();
        });
      });

      document.getElementById("ticketSearchInput").addEventListener("input", (e) => {
        adminState.ticketSearch = e.target.value;
        renderTicketsTab();
        const inp = document.getElementById("ticketSearchInput");
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      });

      container.querySelectorAll("[data-select-ticket]").forEach((btn) => {
        btn.addEventListener("click", () => {
          adminState.selectedTicketId = btn.dataset.selectTicket;
          renderTicketsTab();
        });
      });

      container.querySelectorAll("[data-jump-order]").forEach((btn) => {
        btn.addEventListener("click", () => {
          adminState.orderSearch = btn.dataset.jumpOrder;
          adminState.orderStatusFilter = "all";
          adminState.activeTab = "orders";
          updateTabButtons();
          renderActiveAdminTab();
        });
      });

      if (selectedTicket) {
        const statusSel = document.getElementById("ticketDetailStatusSelect");
        if (statusSel) {
          statusSel.addEventListener("change", async (e) => {
            const nextStatus = e.target.value;
            try {
              await supabaseAdminUpdateTicketStatus(session.access_token, selectedTicket.id, nextStatus);
              selectedTicket.status = nextStatus;
              updateOpenTicketBadge();
              renderTicketsTab();
              showToast(`Ticket ${selectedTicket.ticket_id} marked ${nextStatus.replace("_", " ")}`);
            } catch (err) {
              showToast(err.message);
            }
          });
        }

        const replyTextarea = document.getElementById("ticketReplyTextarea");
        container.querySelectorAll("[data-canned-reply]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.cannedReply);
            if (CANNED_REPLIES[idx] && replyTextarea) {
              replyTextarea.value = CANNED_REPLIES[idx].text;
              replyTextarea.focus();
            }
          });
        });

        const replyForm = document.getElementById("ticketReplyForm");
        if (replyForm) {
          replyForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const sendBtn = document.getElementById("ticketReplySubmitBtn");
            const replyMessage = replyTextarea.value.trim();
            const nextStatus = document.getElementById("ticketReplyNextStatus").value;
            if (replyMessage.length < 2) return;

            sendBtn.disabled = true;
            sendBtn.textContent = "Sending...";
            try {
              const res = await supabaseAdminSendTicketReply(session.access_token, selectedTicket.id, replyMessage, nextStatus);
              if (res.ticket) {
                adminState.tickets = adminState.tickets.map((t) => (t.id === res.ticket.id ? res.ticket : t));
              }
              updateOpenTicketBadge();
              renderTicketsTab();
              showToast(res.emailSent ? "Reply saved & customer emailed!" : (res.emailWarning || "Reply saved (Resend email not configured)"));
            } catch (err) {
              showToast(err.message);
              sendBtn.disabled = false;
              sendBtn.innerHTML = '<i class="fas fa-paper-plane mr-1.5"></i> Send Reply &amp; Email Customer';
            }
          });
        }
      }
    }

    // --- Tab 4: Recommendation Preview Lab ---
    function renderRecLabTab() {
      const container = document.getElementById("adminTabContent");
      if (!container) return;

      const allProds = adminState.products;
      if (allProds.length === 0) {
        container.innerHTML = `<div class="p-8 text-center text-xs text-[#471D1F] bg-[#EEE2D4] rounded-xl border border-border">Add or seed products in Inventory to preview recommendation scoring.</div>`;
        return;
      }

      const currentProd = allProds.find((p) => p.slug === adminState.recPreviewSlug) || allProds[0];
      adminState.recPreviewSlug = currentProd.slug;

      const allEvaluated = allProds
        .filter((p) => p.slug !== currentProd.slug)
        .map((candidate) => ({ candidate, ...scoreRecommendation(currentProd, candidate) }));

      const recommended = allEvaluated
        .filter((e) => e.eligible)
        .sort((a, b) => b.score - a.score || b.matchedThemes.length - a.matchedThemes.length || b.candidate.stock - a.candidate.stock)
        .slice(0, 8);

      const excluded = allEvaluated.filter((e) => !e.eligible).slice(0, 12);

      container.innerHTML = `
        <div class="space-y-5">
          <div class="bg-[#EEE2D4] border border-border rounded-xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 class="font-urbanist font-semibold text-lg text-[#32191D]">Recommendation Preview Lab</h2>
                <p class="text-xs text-[#6E534F]">Inspect 100-pt scoring (Jaccard themes max 35, synergy/category max 25, audience gate max 15, price fit ±60% max 15, finish/stock max 10).</p>
              </div>
              <div class="min-w-[260px] flex-1 max-w-md">
                <label class="block text-[10px] uppercase tracking-wider text-[#6E534F] mb-1">Select Source Product</label>
                <select id="recLabProductSelect" class="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-border text-xs font-medium text-[#32191D]">
                  ${allProds
                    .map(
                      (p) =>
                        `<option value="${escapeHtml(p.slug)}" ${p.slug === currentProd.slug ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(getCoreCategoryName(p.primaryCategory))} · ${escapeHtml(getAudienceLabel(p.audience))} · ₹${p.price})</option>`
                    )
                    .join("")}
                </select>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-[#FAF5EF] border border-border">
              <div class="w-16 h-20 rounded overflow-hidden bg-[#E4D5C5] shrink-0">
                <img src="${escapeHtml(currentProd.image)}" alt="${escapeHtml(currentProd.name)}" class="w-full h-full object-cover" ${getImageFrameAttrs(currentProd.image)}>
              </div>
              <div class="space-y-1">
                <p class="font-semibold text-sm text-[#32191D]">${escapeHtml(currentProd.name)}</p>
                <div class="flex flex-wrap gap-1.5 text-[11px]">
                  <span class="px-2 py-0.5 rounded bg-[#D7C6B4] font-semibold">${escapeHtml(getCoreCategoryName(currentProd.primaryCategory))}</span>
                  <span class="px-2 py-0.5 rounded bg-primary text-primary-foreground font-semibold">${escapeHtml(getAudienceLabel(currentProd.audience))}</span>
                  <span class="px-2 py-0.5 rounded bg-white border border-border font-semibold">₹${formatINR(currentProd.price)}</span>
                  <span class="px-2 py-0.5 rounded bg-white border border-border">Stock: ${currentProd.stock}</span>
                </div>
                <div class="flex flex-wrap gap-1 pt-0.5">
                  ${(currentProd.themes || []).length > 0 ? currentProd.themes.map((t) => `<span class="px-2 py-0.5 rounded-full bg-[#EEE2D4] border border-border text-[10px] font-medium">${escapeHtml(t)}</span>`).join("") : `<span class="text-[11px] text-amber-700">No themes assigned — add themes in Inventory to sharpen matches!</span>`}
                </div>
              </div>
            </div>
          </div>

          <div class="space-y-3">
            <h3 class="font-semibold text-sm text-[#32191D]">Top Ranked Recommendations (Top 4 Appear on Product Page)</h3>
            ${
              recommended.length === 0
                ? `<div class="rounded-xl bg-[#EEE2D4] border border-border p-6 text-xs text-[#6E534F]">No compatible in-stock recommendations found.</div>`
                : `<div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    ${recommended
                      .map(
                        (entry, idx) => `
                          <div class="rounded-xl bg-[#EEE2D4] border ${idx < 4 ? "border-primary ring-1 ring-primary/25" : "border-border"} p-4 flex gap-3.5 items-start">
                            <div class="w-16 h-20 rounded-lg overflow-hidden bg-[#E4D5C5] shrink-0">
                              <img src="${escapeHtml(entry.candidate.image)}" alt="${escapeHtml(entry.candidate.name)}" class="w-full h-full object-cover" ${getImageFrameAttrs(entry.candidate.image)}>
                            </div>
                            <div class="min-w-0 flex-1 space-y-1.5">
                              <div class="flex items-start justify-between gap-2">
                                <p class="font-semibold text-xs text-[#32191D] line-clamp-1">#${idx + 1} · ${escapeHtml(entry.candidate.name)}</p>
                                <span class="shrink-0 px-2 py-0.5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold">${entry.score} pts</span>
                              </div>
                              <p class="text-[11px] text-[#6E534F]">${escapeHtml(getCoreCategoryName(entry.candidate.primaryCategory))} · ${escapeHtml(getAudienceLabel(entry.candidate.audience))} · ₹${formatINR(entry.candidate.price)} · Stock ${entry.candidate.stock}</p>
                              <div class="flex flex-wrap gap-1">
                                ${entry.reasons.map((r) => `<span class="px-2 py-0.5 rounded bg-[#FAF5EF] border border-border text-[10px] text-[#471D1F]">${escapeHtml(r)}</span>`).join("")}
                              </div>
                            </div>
                          </div>
                        `
                      )
                      .join("")}
                  </div>`
            }
          </div>

          ${
            excluded.length > 0
              ? `<details class="rounded-xl bg-[#EEE2D4] border border-border p-4 text-xs">
                  <summary class="font-semibold text-[#32191D] cursor-pointer">Excluded Candidates Sample (${excluded.length} shown)</summary>
                  <div class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    ${excluded
                      .map(
                        (ex) => `
                          <div class="p-2.5 rounded-lg bg-[#FAF5EF] border border-border flex items-center justify-between gap-2">
                            <span class="truncate font-medium text-[#32191D]">${escapeHtml(ex.candidate.name)}</span>
                            <span class="shrink-0 text-[10px] text-red-700 font-medium">${escapeHtml(ex.reasons[0] || "Excluded")}</span>
                          </div>
                        `
                      )
                      .join("")}
                  </div>
                </details>`
              : ""
          }
        </div>
      `;

      document.getElementById("recLabProductSelect").addEventListener("change", (e) => {
        adminState.recPreviewSlug = e.target.value;
        renderRecLabTab();
      });
    }

    function renderActiveAdminTab() {
      if (adminState.activeTab === "inventory") renderInventoryTab();
      else if (adminState.activeTab === "orders") renderOrdersTab();
      else if (adminState.activeTab === "tickets") renderTicketsTab();
      else renderRecLabTab();
    }

    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adminState.activeTab = btn.dataset.adminTab;
        updateTabButtons();
        renderActiveAdminTab();
      });
    });

    document.getElementById("adminRefreshBtn").addEventListener("click", async () => {
      const btn = document.getElementById("adminRefreshBtn");
      btn.disabled = true;
      try {
        await loadAllAdminData();
        renderActiveAdminTab();
        showToast("Synced Inventory, Orders & Tickets");
      } catch (err) {
        showToast(err.message);
      } finally {
        if (document.body.contains(btn)) btn.disabled = false;
      }
    });

    document.getElementById("adminLogoutBtn").addEventListener("click", async () => {
      await supabaseAdminSignOut(session.access_token);
      renderAdmin();
    });

    if (window._eyeconicAdminTimer) {
      clearInterval(window._eyeconicAdminTimer);
      window._eyeconicAdminTimer = null;
    }

    updateTabButtons();
    try {
      await loadAllAdminData();
      renderActiveAdminTab();
    } catch (err) {
      const contentEl = document.getElementById("adminTabContent");
      if (contentEl) {
        contentEl.innerHTML = `<div class="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  function renderResetPassword(accessToken) {
    document.title = "Reset Password | Eyeconic";
    setActiveNav("");
    appMain.innerHTML = `
      <section class="bg-background py-12 md:py-16">
        <div class="max-w-md mx-auto px-4">
          <div class="bg-[#D7C6B4] border border-border rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
            <div class="text-center space-y-1">
              <h1 class="font-urbanist font-semibold text-2xl text-[#32191D]">Set New Password</h1>
              <p class="text-xs font-ibm-plex-sans text-[#6E534F]">Enter your new password (at least 8 characters).</p>
            </div>
            <form id="customerResetPassForm" class="space-y-3.5">
              <div>
                <label for="resetNewPass" class="block text-xs font-ibm-plex-sans font-medium text-[#32191D] mb-1">New Password</label>
                <input type="password" id="resetNewPass" required minlength="8" maxlength="128" autocomplete="new-password" class="w-full px-3.5 py-2.5 text-sm font-ibm-plex-sans text-[#32191D] bg-[#FAF5EF] border border-border rounded-lg focus:outline-none focus:border-primary">
              </div>
              <p id="resetPassError" class="hidden text-xs font-ibm-plex-sans text-red-700 bg-red-50 border border-red-200 rounded p-2.5"></p>
              <button type="submit" id="resetPassSubmitBtn" class="w-full h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer">
                Update Password
              </button>
            </form>
          </div>
        </div>
      </section>
    `;
    document.getElementById("customerResetPassForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("resetPassError");
      const btn = document.getElementById("resetPassSubmitBtn");
      const nextPass = document.getElementById("resetNewPass").value;
      errBox.classList.add("hidden");
      if (nextPass.length < 8) {
        errBox.textContent = "Password must be at least 8 characters long.";
        errBox.classList.remove("hidden");
        return;
      }
      btn.disabled = true;
      btn.textContent = "Updating...";
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${accessToken}`
          },
          body: JSON.stringify({ password: nextPass })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.msg || data.message || "Could not update password");
        }
        showToast("Password updated! Please sign in.");
        navigateTo("/login");
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Update Password";
      }
    });
  }

  // --- Router ---
  async function renderRoute() {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(String(url.hash || "").replace(/^#/, ""));
    if (hashParams.get("type") === "recovery" && hashParams.get("access_token")) {
      renderResetPassword(hashParams.get("access_token"));
      return;
    }
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const currentQuery = path === "/products" ? url.searchParams.get("q") || "" : "";
    const desktopInput = document.getElementById("searchInput");
    const mobileInput = document.getElementById("mobileSearchInput");
    if (desktopInput && desktopInput.value !== currentQuery) desktopInput.value = currentQuery;
    if (mobileInput && mobileInput.value !== currentQuery) mobileInput.value = currentQuery;

    if (path === "/login") {
      await renderLogin(url.searchParams);
      return;
    }
    if (path === "/signup") {
      await renderSignup(url.searchParams);
      return;
    }
    if (path === "/account") {
      await renderAccount();
      return;
    }
    if (path === "/contact") {
      renderContact();
      return;
    }
    if (path === "/admin") {
      renderAdmin(url.searchParams);
      return;
    }
    if (policies[path.slice(1)]) {
      renderPolicy(path.slice(1));
      return;
    }

    if (!catalogLoaded) {
      renderLoadingState(path);
      await ensureCatalogLoaded();
    }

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
    } else {
      renderNotFound();
    }
  }

  // --- Live Search Suggestions ---
  function setupSearch(inputEl, dropdownEl, listEl, viewAllEl, formEl) {
    if (!inputEl || !dropdownEl || !listEl || !viewAllEl || !formEl) return;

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
      const matches = getCatalogProducts()
        .filter(
          (p) =>
            p.name.toLowerCase().includes(lower) ||
            p.primaryCategory.toLowerCase().includes(lower) ||
            (p.themes || []).some((t) => t.toLowerCase().includes(lower))
        )
        .slice(0, 6);

      viewAllEl.setAttribute("href", `/products?q=${encodeURIComponent(q)}`);

      if (matches.length === 0) {
        listEl.innerHTML = `<div class="px-4 py-3 text-xs font-ibm-plex-sans text-subtle">No products found for "${escapeHtml(q)}"</div>`;
      } else {
        listEl.innerHTML = matches
          .map(
            (p) => `
              <a href="/products/${encodeURIComponent(p.slug)}" data-link class="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface transition-colors">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-11 h-11 rounded overflow-hidden bg-[#E4D5C5] shrink-0">
                    <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="w-full h-full object-cover" ${getImageFrameAttrs(p.image)}>
                  </div>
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
        ${remoteOrder.tracking_id ? `<p class="text-[11px] font-mono">India Post Tracking ID: <strong>${escapeHtml(remoteOrder.tracking_id)}</strong></p>` : ""}
        ${remoteOrder.tracking_note ? `<p class="text-[11px]">Note: ${escapeHtml(remoteOrder.tracking_note)}</p>` : ""}
        <p class="text-[11px]">Order Total: ₹${formatINR(remoteOrder.total)}</p>
      `;
      return;
    }

    trackStatusBox.className = "rounded-lg p-3.5 text-xs font-ibm-plex-sans bg-amber-50 text-amber-800 border border-amber-200";
    trackStatusBox.textContent = `No order found matching ID "${orderId}" and ${contact}. Please verify your confirmation details.`;
    trackStatusBox.classList.remove("hidden");
  });

  // --- Link, Quick-Add, Account Sign-Out & Wishlist Interception ---
  document.addEventListener("click", (e) => {
    const logoutBtn = e.target.closest("[data-customer-logout]");
    if (logoutBtn) {
      e.preventDefault();
      closeMobileMenu();
      customerSignOut();
      return;
    }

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
    const desktopSugg = document.getElementById("searchSuggestions");
    const mobileSugg = document.getElementById("mobileSearchSuggestions");
    if (desktopSugg) desktopSugg.classList.add("hidden");
    if (mobileSugg) mobileSugg.classList.add("hidden");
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

  const hadWarmCatalogCache = hydrateCatalogFromCache();
  if (hadWarmCatalogCache) {
    fetchLiveCatalog(false);
  } else {
    ensureCatalogLoaded();
  }
  updateCartBadges();
  updateWishlistBadges();
  updateHeaderAccountUI();
  getValidCustomerSession().then((s) => {
    if (s) hydrateCustomerProfileUsername(s.access_token, s.user_id);
  });
  renderRoute();
})();
