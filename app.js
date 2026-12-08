(() => {
  const { categories, mensCollectionCategory, products, policies } = window.EYECONIC_DATA;
  const CART_STORAGE_KEY = "eyeconic_cart_v1";
  const ORDERS_STORAGE_KEY = "eyeconic_orders_v1";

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

  function getCategoryBySlug(slug) {
    if (mensCollectionCategory && slug === mensCollectionCategory.slug) {
      return mensCollectionCategory;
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
      const bar = el.querySelector(".nav-active-bar");
      if (el.dataset.navKey === key) {
        el.classList.add("font-medium", "text-foreground");
        if (bar) bar.classList.remove("hidden");
      } else {
        el.classList.remove("font-medium", "text-foreground");
        if (bar) bar.classList.add("hidden");
      }
    });
    document.querySelectorAll("[data-mobile-nav-key]").forEach((el) => {
      const bar = el.querySelector(".mobile-nav-bar");
      if (el.dataset.mobileNavKey === key) {
        el.classList.add("font-medium", "text-foreground");
        if (bar) bar.classList.remove("hidden");
      } else {
        el.classList.remove("font-medium", "text-foreground");
        if (bar) bar.classList.add("hidden");
      }
    });
  }

  // --- Product Card Component ---
  function renderProductCard(product) {
    const hasDiscount = product.originalPrice && product.originalPrice > product.price;
    const discountBadge = hasDiscount
      ? `<span class="bg-red-600 text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1.5 lg:px-2 py-1">${product.discountPercent}% OFF</span>`
      : "";

    const priceOrStockHtml = product.inStock
      ? `<div class="flex items-center gap-2 flex-wrap" data-product-price-row>
           <span class="product-price-current font-inter font-normal text-[12.5px] text-black">₹<span>${formatINR(product.price)}</span></span>
           ${hasDiscount ? `<span class="product-price-original text-[12.5px] line-through font-urbanist font-normal" style="color: #6E6E6E;">₹${formatINR(product.originalPrice)}</span>` : ""}
         </div>`
      : `<div class="flex items-end" data-product-out-of-stock>
           <span class="font-ibm-plex-sans font-medium text-[12.5px] leading-[1.25rem] uppercase" style="color: #C31616;">OUT OF STOCK</span>
         </div>`;

    return `
      <a href="/products/${encodeURIComponent(product.slug)}" data-link class="product-card block group rounded-[4px] border border-transparent hover:border-gray-100">
        <div class="relative overflow-hidden bg-[#EDEDED]">
          <div class="relative w-full aspect-[3/4] overflow-hidden product-image-container">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" class="product-image absolute inset-0 w-full h-full object-cover">
          </div>
          <div class="absolute top-2 left-2 flex flex-wrap gap-1.5 max-w-[calc(100%-1rem)] font-ibm-plex-sans font-semibold" data-product-badges>
            ${discountBadge}
          </div>
        </div>
        <div class="pt-2.5 pl-2 pb-3 pr-3 lg:pt-4 lg:pl-2 lg:pb-[13px] lg:pr-[25px] flex flex-col">
          <h3 class="font-ibm-plex-sans font-medium text-foreground text-sm lg:text-[14px] mb-1 leading-tight line-clamp-1">${escapeHtml(product.name)}</h3>
          <div class="mt-auto min-h-[1.25rem] flex items-end">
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
            <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block relative rounded-[8px] border border-gray-200 overflow-hidden hover:shadow-md transition-shadow duration-200 h-[450px]">
              <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300">
              <div class="absolute inset-x-0 bottom-0 min-h-[200px] flex flex-col justify-end items-center text-center px-5 pb-6" style="background: linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, rgba(0, 0, 0, 0.85) 40%, rgba(0, 0, 0, 0.5) 70%, transparent 100%);">
                <h3 class="text-white text-[20px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(cat.name)}</h3>
                ${cat.subtitle ? `<p class="text-white/90 text-[13px] font-ibm-plex-sans font-normal mt-1 line-clamp-2">${escapeHtml(cat.subtitle)}</p>` : ""}
              </div>
            </a>
          </div>
        `
      )
      .join("");

    const mobileCards = categories
      .map(
        (cat) => `
          <a href="/products?category=${encodeURIComponent(cat.slug)}" data-link class="group block w-full relative rounded-[8px] border border-gray-200 overflow-hidden aspect-[3/4]">
            <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
            <div class="absolute inset-x-0 bottom-0 min-h-[110px] flex flex-col justify-end items-center text-center px-3 pb-4" style="background: linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, rgba(0, 0, 0, 0.78) 45%, rgba(0, 0, 0, 0.4) 75%, transparent 100%);">
              <h3 class="text-white text-[15px] sm:text-[18px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(cat.name)}</h3>
            </div>
          </a>
        `
      )
      .join("");

    const mensCount = products.filter((p) => p.categories.includes("mens-accessories")).length;

    appMain.innerHTML = `
      <section class="bg-background py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <h2 class="font-urbanist font-medium text-[25px] md:text-[35px] lg:text-[36px] xl:text-[40px] text-center lg:text-left text-foreground mb-6 md:mb-8 tracking-[-0.02em]">Featured Categories</h2>

          <!-- Desktop Swiper Carousel -->
          <div class="hidden lg:block relative">
            <div class="swiper categories-carousel">
              <div class="swiper-wrapper">
                ${desktopSlides}
              </div>
            </div>
            <button type="button" aria-label="Previous categories" class="categories-carousel-prev absolute left-0 top-1/2 -translate-y-1/2 -translate-x-5 z-10 w-12 h-12 rounded-full bg-white border border-gray-200 shadow-lg flex items-center justify-center text-gray-700 hover:text-primary cursor-pointer">
              <i class="fas fa-chevron-left text-sm"></i>
            </button>
            <button type="button" aria-label="Next categories" class="categories-carousel-next absolute right-0 top-1/2 -translate-y-1/2 translate-x-5 z-10 w-12 h-12 rounded-full bg-white border border-gray-200 shadow-lg flex items-center justify-center text-gray-700 hover:text-primary cursor-pointer">
              <i class="fas fa-chevron-right text-sm"></i>
            </button>
          </div>

          <!-- Mobile & Tablet 2-Column Grid (tight spacing between columns) -->
          <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:hidden">
            ${mobileCards}
          </div>
        </div>
      </section>

      <!-- Separate Men's Collection Section (Category Card matching Featured Categories) -->
      <section class="bg-background py-8 md:py-12 border-t border-border">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <h2 class="font-urbanist font-medium text-[25px] md:text-[35px] lg:text-[36px] xl:text-[40px] text-center lg:text-left text-foreground mb-6 md:mb-8 tracking-[-0.02em]">Men's Collection</h2>

          <!-- Desktop Card (matches carousel card size) -->
          <div class="hidden lg:block">
            <a href="/products?category=mens-accessories" data-link class="group block relative w-[360px] h-[450px] rounded-[8px] border border-gray-200 overflow-hidden hover:shadow-md transition-shadow duration-200">
              <img src="${escapeHtml(mensCollectionCategory.image)}" alt="${escapeHtml(mensCollectionCategory.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300">
              <div class="absolute inset-x-0 bottom-0 min-h-[200px] flex flex-col justify-end items-center text-center px-5 pb-6" style="background: linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, rgba(0, 0, 0, 0.85) 40%, rgba(0, 0, 0, 0.5) 70%, transparent 100%);">
                <h3 class="text-white text-[20px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(mensCollectionCategory.name)}</h3>
                <p class="text-white/90 text-[13px] font-ibm-plex-sans font-normal mt-1 line-clamp-2">${escapeHtml(mensCollectionCategory.subtitle)} (${mensCount} items)</p>
              </div>
            </a>
          </div>

          <!-- Mobile & Tablet Card (matches 2-column grid card size) -->
          <div class="grid grid-cols-2 gap-2.5 sm:gap-3 lg:hidden">
            <a href="/products?category=mens-accessories" data-link class="group block w-full relative rounded-[8px] border border-gray-200 overflow-hidden aspect-[3/4]">
              <img src="${escapeHtml(mensCollectionCategory.image)}" alt="${escapeHtml(mensCollectionCategory.name)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
              <div class="absolute inset-x-0 bottom-0 min-h-[110px] flex flex-col justify-end items-center text-center px-3 pb-4" style="background: linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, rgba(0, 0, 0, 0.78) 45%, rgba(0, 0, 0, 0.4) 75%, transparent 100%);">
                <h3 class="text-white text-[15px] sm:text-[18px] font-ibm-plex-sans font-semibold leading-snug">${escapeHtml(mensCollectionCategory.name)}</h3>
              </div>
            </a>
          </div>
        </div>
      </section>
    `;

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
  }

  // --- Products Listing View ---
  function renderProductsListing(searchParams) {
    const categorySlug = searchParams.get("category") || "";
    const query = (searchParams.get("q") || "").trim();
    const category = getCategoryBySlug(categorySlug);

    let titleText = "All Products";
    let subtitleText = "";
    if (query) {
      titleText = `Search: "${query}"`;
      subtitleText = "Matching jewelry and accessories from Eyeconic";
    } else if (category) {
      titleText = category.name;
      subtitleText = category.subtitle || "";
    }

    document.title = `${titleText} | Eyeconic`;

    if (categorySlug === "rings") setActiveNav("rings");
    else if (categorySlug === "necklaces") setActiveNav("necklaces");
    else if (categorySlug === "bracelets") setActiveNav("bracelets");
    else if (categorySlug === "mens-accessories") setActiveNav("mens-accessories");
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

    appMain.innerHTML = `
      <section class="bg-background py-8 md:py-12">
        <div class="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12">
          <!-- Category Header -->
          <div class="text-center mb-10 md:mb-12">
            <h1 class="font-urbanist font-medium text-[32px] md:text-[42px] text-foreground tracking-[-0.02em]">${escapeHtml(titleText)}</h1>
            ${subtitleText ? `<p class="font-ibm-plex-sans text-[14px] md:text-[15px] text-muted mt-2">${escapeHtml(subtitleText)}</p>` : ""}
          </div>

          <div class="flex flex-col lg:flex-row gap-8 items-start">
            <!-- Mobile Filter Button -->
            <div class="w-full flex items-center justify-between lg:hidden mb-2">
              <button id="toggleMobileFilters" class="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm font-ibm-plex-sans bg-white">
                <i class="fas fa-sliders-h text-xs"></i> Filter
              </button>
              <span id="mobileResultCount" class="text-xs font-ibm-plex-sans text-subtle"></span>
            </div>

            <!-- Left Filter Sidebar -->
            <aside id="filterSidebar" class="hidden lg:block w-full lg:w-72 shrink-0 bg-[#FAFAFA] border border-border p-6 rounded-sm">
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
                <p id="listingSummaryText" class="text-[13px] font-ibm-plex-sans text-muted">Showing all products${category ? ` on ${escapeHtml(category.name)}` : ""}</p>
                <div class="relative">
                  <select id="sortSelect" data-sort-select class="appearance-none bg-white border border-border rounded-[7px] px-4 py-2 pr-9 text-[13px] font-ibm-plex-sans text-foreground focus:outline-none focus:border-primary cursor-pointer">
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

              <div id="emptyListingState" class="hidden text-center py-16 border border-border rounded-lg bg-[#FAFAFA]">
                <i class="fas fa-search text-2xl text-subtle mb-3"></i>
                <h3 class="font-ibm-plex-sans font-medium text-base text-foreground">No products found</h3>
                <p class="font-ibm-plex-sans text-xs text-subtle mt-1 mb-4">Try clearing your filters or browsing another category.</p>
                <button id="resetEmptyFiltersBtn" class="px-4 py-2 rounded-lg border border-border bg-white text-xs font-ibm-plex-sans font-medium hover:bg-surface-hover cursor-pointer">Reset Filters</button>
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
        gridEl.innerHTML = "";
        emptyEl.classList.remove("hidden");
      } else {
        emptyEl.classList.add("hidden");
        gridEl.innerHTML = list.map(renderProductCard).join("");
      }
      const label = category ? `Showing ${list.length} product${list.length === 1 ? "" : "s"} on ${category.name}` : `Showing ${list.length} product${list.length === 1 ? "" : "s"}`;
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

    if (product.categories.includes("rings")) setActiveNav("rings");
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
          <nav class="flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-subtle mb-6 overflow-x-auto whitespace-nowrap">
            <a href="/" data-link class="hover:text-foreground">Home</a>
            <span>/</span>
            <a href="/products?category=${encodeURIComponent(primaryCat.slug)}" data-link class="hover:text-foreground">${escapeHtml(primaryCat.name)}</a>
            <span>/</span>
            <span class="text-foreground font-medium truncate max-w-[260px] sm:max-w-md">${escapeHtml(product.name)}</span>
          </nav>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <!-- Left Image Gallery -->
            <div class="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
              <!-- Thumbnails -->
              <div class="flex sm:flex-col gap-3 shrink-0">
                ${(product.images && product.images.length ? product.images : [product.image])
                  .map(
                    (imgUrl, idx) => `
                      <button type="button" data-pdp-thumb="${escapeHtml(imgUrl)}" class="w-16 h-16 rounded border-2 ${idx === 0 ? "border-foreground" : "border-transparent hover:border-gray-300"} overflow-hidden bg-[#EDEDED] cursor-pointer transition-colors">
                        <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(product.name)} ${idx + 1}" class="w-full h-full object-cover">
                      </button>
                    `
                  )
                  .join("")}
              </div>

              <!-- Main Product Image -->
              <div class="relative flex-1 bg-[#EDEDED] rounded-sm overflow-hidden aspect-square sm:aspect-[4/4.3]">
                <img id="pdpMainImage" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover">
                <button type="button" id="shareProductBtn" aria-label="Share product" class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white shadow-md flex items-center justify-center text-foreground hover:text-primary cursor-pointer transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path>
                    <polyline points="16 6 12 2 8 6"></polyline>
                    <line x1="12" y1="2" x2="12" y2="15"></line>
                  </svg>
                </button>
              </div>
            </div>

            <!-- Right Product Info & Actions -->
            <div class="lg:col-span-5 space-y-5">
              ${product.isNew || product.isOnSale ? `
                <div class="flex items-center gap-2">
                  ${product.isNew ? `<span class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-gray-900 text-white rounded-sm">NEW!</span>` : ""}
                  ${product.isOnSale ? `<span class="px-2.5 py-0.5 text-[11px] font-ibm-plex-sans font-semibold uppercase bg-red-600 text-white rounded-sm">SALE</span>` : ""}
                </div>
              ` : ""}

              <div>
                <h1 class="text-[23px] lg:text-[27px] xl:text-[25px] font-normal text-black font-ibm-plex-sans leading-snug">${escapeHtml(product.name)}</h1>

                <div class="flex items-center justify-between gap-4 mt-3 pb-5 border-b border-border">
                  <div class="flex items-baseline gap-2.5 flex-wrap">
                    <span class="text-xl md:text-2xl font-ibm-plex-sans font-medium text-foreground">₹ ${formatINR(product.price)}</span>
                    ${hasDiscount ? `<span class="text-sm line-through text-subtle font-ibm-plex-sans">₹${formatINR(product.originalPrice)}</span>` : ""}
                    ${hasDiscount ? `<span class="bg-red-600 text-white text-[11px] font-ibm-plex-sans font-semibold px-2 py-0.5 uppercase">${product.discountPercent}% OFF</span>` : ""}
                  </div>

                  <div class="flex items-center gap-1.5 text-xs font-ibm-plex-sans font-medium ${product.inStock ? "text-green-600" : "text-[#C31616]"}">
                    <span class="w-2 h-2 rounded-full ${product.inStock ? "bg-green-600" : "bg-[#C31616]"}"></span>
                    <span>${product.inStock ? "In Stock" : "Out of Stock"}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 text-[13px] font-ibm-plex-sans text-foreground">
                <i class="fas fa-lock text-subtle"></i>
                <span>Secure Payment</span>
              </div>

              <!-- Quantity + Add to Cart -->
              <div class="flex items-stretch gap-3 pt-1">
                <div class="inline-flex items-center border border-border rounded-[4px] h-12 bg-white">
                  <button type="button" id="pdpQtyDec" class="w-10 h-full flex items-center justify-center text-muted hover:bg-surface-hover disabled:opacity-40 cursor-pointer" ${!product.inStock ? "disabled" : ""}>−</button>
                  <span id="pdpQtyValue" class="w-10 text-center text-sm font-ibm-plex-sans font-medium">1</span>
                  <button type="button" id="pdpQtyInc" class="w-10 h-full flex items-center justify-center text-muted hover:bg-surface-hover disabled:opacity-40 cursor-pointer" ${!product.inStock ? "disabled" : ""}>+</button>
                </div>

                ${product.inStock ? `
                  <button type="button" id="pdpAddToCartBtn" class="flex-1 h-12 border border-border-strong rounded-[4px] bg-white hover:bg-surface-hover text-foreground text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors">
                    <i class="fas fa-shopping-bag text-xs"></i>
                    <span>ADD TO CART</span>
                  </button>
                ` : `
                  <button type="button" disabled class="flex-1 h-12 rounded-[4px] bg-[#E5E7EB] text-gray-500 text-xs font-ibm-plex-sans font-medium cursor-not-allowed">
                    Out of Stock
                  </button>
                `}
              </div>

              <!-- Buy Now Button -->
              ${product.inStock ? `
                <button type="button" id="pdpBuyNowBtn" class="w-full h-12 rounded-[4px] bg-primary hover:bg-primary/90 text-white text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors">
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
          <div class="mt-16 pt-12 border-t border-border">
            <h2 class="font-urbanist font-medium text-2xl md:text-3xl text-foreground mb-8">You May Also Like</h2>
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
          b.classList.remove("border-foreground");
          b.classList.add("border-transparent");
        });
        btn.classList.remove("border-transparent");
        btn.classList.add("border-foreground");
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
            <a href="/" data-link class="inline-flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-muted hover:text-foreground mb-4">
              <i class="fas fa-chevron-left text-[10px]"></i>
              <span>Continue shopping</span>
            </a>

            <h1 class="font-ibm-plex-sans font-semibold text-[28px] md:text-[32px] text-foreground">My Cart</h1>
            <div class="border-b border-border" data-cart-page-header-divider></div>

            <div class="py-20 flex flex-col items-center justify-center text-center">
              <div class="w-20 h-20 rounded-full border border-border flex items-center justify-center text-subtle mb-5">
                <i class="fas fa-shopping-cart text-2xl"></i>
              </div>
              <h2 class="font-ibm-plex-sans font-medium text-lg text-foreground mb-1">Your cart is empty</h2>
              <p class="font-ibm-plex-sans text-[13px] text-subtle mb-6">Add items to your cart to continue.</p>
              <a href="/products" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] border border-border bg-white hover:bg-surface-hover text-[13px] font-ibm-plex-sans font-semibold text-foreground transition-colors">
                Browse products
              </a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.qty, 0);

    const rowsHtml = cart
      .map(
        ({ product, qty }) => `
          <div class="flex gap-4 py-5 border-b border-border items-center" data-cart-item>
            <a href="/products/${encodeURIComponent(product.slug)}" data-link class="w-20 h-24 shrink-0 rounded overflow-hidden bg-[#EDEDED]">
              <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover">
            </a>
            <div class="flex-1 min-w-0">
              <a href="/products/${encodeURIComponent(product.slug)}" data-link class="font-ibm-plex-sans font-medium text-sm text-foreground hover:text-primary line-clamp-2" data-cart-item-name>${escapeHtml(product.name)}</a>
              <p class="text-xs font-ibm-plex-sans text-subtle mt-1">₹${formatINR(product.price)} each</p>
              <div class="flex items-center gap-3 mt-3">
                <div class="inline-flex items-center border border-border rounded h-8 bg-white">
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
          <a href="/" data-link class="inline-flex items-center gap-2 text-xs md:text-[13px] font-ibm-plex-sans text-muted hover:text-foreground mb-4">
            <i class="fas fa-chevron-left text-[10px]"></i>
            <span>Continue shopping</span>
          </a>

          <h1 class="font-ibm-plex-sans font-semibold text-[28px] md:text-[32px] text-foreground">My Cart</h1>
          <div class="border-b border-border" data-cart-page-header-divider></div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6 items-start">
            <div class="lg:col-span-8">
              ${rowsHtml}
            </div>

            <div class="lg:col-span-4 bg-[#FAFAFA] border border-border rounded-lg p-6 space-y-4">
              <h2 class="font-ibm-plex-sans font-semibold text-base text-foreground">Order Summary</h2>
              <div class="space-y-2 text-sm font-ibm-plex-sans">
                <div class="flex justify-between text-muted">
                  <span>Subtotal</span>
                  <span>₹${formatINR(subtotal)}</span>
                </div>
                <div class="flex justify-between text-muted">
                  <span>Shipping (India Post)</span>
                  <span>Calculated at checkout</span>
                </div>
                <div class="border-t border-border pt-3 flex justify-between font-semibold text-foreground text-base">
                  <span>Total</span>
                  <span>₹${formatINR(subtotal)}</span>
                </div>
              </div>

              <form id="checkoutForm" class="space-y-3 pt-2 border-t border-border">
                <p class="text-xs font-ibm-plex-sans font-medium text-foreground">Express Order Details</p>
                <input type="text" id="checkoutName" required placeholder="Full Name" class="w-full px-3 py-2 text-xs font-ibm-plex-sans bg-white border border-border rounded focus:outline-none focus:border-primary">
                <input type="email" id="checkoutEmail" required placeholder="Email Address" class="w-full px-3 py-2 text-xs font-ibm-plex-sans bg-white border border-border rounded focus:outline-none focus:border-primary">
                <input type="tel" id="checkoutPhone" required placeholder="Phone Number" class="w-full px-3 py-2 text-xs font-ibm-plex-sans bg-white border border-border rounded focus:outline-none focus:border-primary">
                <textarea id="checkoutAddress" required rows="2" placeholder="Full Shipping Address & PIN Code" class="w-full px-3 py-2 text-xs font-ibm-plex-sans bg-white border border-border rounded focus:outline-none focus:border-primary"></textarea>
                <button type="submit" class="w-full h-11 rounded bg-primary hover:bg-primary/90 text-white text-xs font-ibm-plex-sans font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                  Place Order • ₹${formatINR(subtotal)}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    `;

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
        total: subtotal,
        status: "Order Confirmed — Preparing for Dispatch (2–3 working days)",
        createdAt: new Date().toISOString()
      });
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
      saveCart([]);

      appMain.innerHTML = `
        <section class="bg-background py-16">
          <div class="max-w-lg mx-auto px-4 text-center">
            <div class="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto mb-4">
              <i class="fas fa-check text-2xl"></i>
            </div>
            <h1 class="font-urbanist font-semibold text-2xl md:text-3xl text-foreground mb-2">Order Confirmed!</h1>
            <p class="font-ibm-plex-sans text-sm text-muted mb-4">Thank you for shopping with Eyeconic, ${escapeHtml(name)}.</p>
            <div class="bg-[#FAFAFA] border border-border rounded-lg p-4 text-left text-xs font-ibm-plex-sans space-y-1.5 mb-6">
              <p><span class="text-subtle">Order ID:</span> <strong class="text-foreground">${orderId}</strong></p>
              <p><span class="text-subtle">Email:</span> ${escapeHtml(email)}</p>
              <p><span class="text-subtle">Total Paid:</span> ₹${formatINR(subtotal)}</p>
              <p><span class="text-subtle">Dispatch:</span> Within 2–3 working days via India Post</p>
            </div>
            <a href="/" data-link class="inline-flex items-center justify-center px-6 py-2.5 rounded-[7px] bg-primary text-white text-xs font-ibm-plex-sans font-semibold hover:bg-primary/90">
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
            <div class="flex-1 w-full lg:max-w-3xl">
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
        <h1 class="font-urbanist font-semibold text-3xl text-foreground mb-2">Page Not Found</h1>
        <p class="font-ibm-plex-sans text-sm text-subtle mb-6">The page you are looking for does not exist.</p>
        <a href="/" data-link class="inline-flex px-6 py-2.5 rounded-[7px] bg-primary text-white text-xs font-ibm-plex-sans font-semibold">Back to Home</a>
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
              <a href="/products/${encodeURIComponent(p.slug)}" data-link class="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#FAFAFA] transition-colors">
                <div class="flex items-center gap-3 min-w-0">
                  <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="w-11 h-11 rounded object-cover bg-[#EDEDED] shrink-0">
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
    trackModeEmail.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium bg-primary text-white transition-colors cursor-pointer";
    trackModePhone.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium text-muted hover:text-foreground transition-colors cursor-pointer";
    trackEmailWrap.classList.remove("hidden");
    trackPhoneWrap.classList.add("hidden");
  });

  trackModePhone.addEventListener("click", () => {
    trackMode = "phone";
    trackModePhone.className = "py-2 rounded-md text-xs font-ibm-plex-sans font-medium bg-primary text-white transition-colors cursor-pointer";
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
