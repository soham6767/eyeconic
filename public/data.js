const EYECONIC_DATA = (() => {
  const CDN_BASE = "https://cdn.xpress.site/6a05cec8e6a230b809cfbbda/";

  const categories = [
    {
      slug: "under-99",
      name: "Under 99/-",
      subtitle: "Everyday steals starting at ₹45",
      image: CDN_BASE + "6b0e746718f832d44fc92575"
    },
    {
      slug: "bracelets",
      name: "Tulip Bracelets",
      subtitle: "Delicate bracelets for everyday elegance",
      image: CDN_BASE + "6a05d19fcf23dc05480278eb"
    },
    {
      slug: "necklaces",
      name: "Necklaces",
      subtitle: "Beautiful necklaces to enhance your style",
      image: CDN_BASE + "6a068ebbcf23dc0548027f1f"
    },
    {
      slug: "rings",
      name: "Rings",
      subtitle: "Elegant rings to celebrate special moments",
      image: CDN_BASE + "6a068e4acf23dc0548027f1a"
    },
    {
      slug: "earrings",
      name: "Earrings",
      subtitle: "",
      image: CDN_BASE + "6a068f25cf23dc0548027f21"
    },
    {
      slug: "bracelets-1",
      name: "Bracelets",
      subtitle: "",
      image: CDN_BASE + "6a0e9f94246270f64eceff2d"
    },
    {
      slug: "anklets",
      name: "Anklets",
      subtitle: "",
      image: CDN_BASE + "6a35388e4d85613be0fbe06b"
    },
    {
      slug: "hair-accessories",
      name: "Hair accessories",
      subtitle: "",
      image: CDN_BASE + "6a3cc70c85193beb9991e5ae"
    },
    {
      slug: "gift-box",
      name: "Gift box",
      subtitle: "",
      image: CDN_BASE + "6a21b09546b03bc94ca5b6e6"
    },
    {
      slug: "bangles",
      name: "Bangles",
      subtitle: "",
      image: CDN_BASE + "6a0e9fc7b5277638b2f1276f"
    },
    {
      slug: "jewellery-box",
      name: "Jewellery box",
      subtitle: "",
      image: CDN_BASE + "6a0d7b584d52b65e69a45aa7"
    },
    {
      slug: "nose-ring",
      name: "Nose ring",
      subtitle: "",
      image: CDN_BASE + "6a5e02cb7e07639d2a8d820a"
    },
    {
      slug: "waist-chain",
      name: "Waist chain",
      subtitle: "",
      image: CDN_BASE + "6a575eaee20a515271fd525a"
    },
    {
      slug: "customised-hampers",
      name: "Customised hampers",
      subtitle: "",
      image: CDN_BASE + "6a60558e7db84e638708c216"
    },
    {
      slug: "bag-charm-keychain",
      name: "Bag charm & keychain",
      subtitle: "",
      image: CDN_BASE + "6ad0bf29c4aef003f1bc60d3"
    },
    {
      slug: "arm-cuff",
      name: "Arm cuff",
      subtitle: "",
      image: CDN_BASE + "6b07c51b7ed9164f7e7ed315"
    }
  ];

  const mensCollectionCategory = {
    slug: "mens-accessories",
    name: "Men's Collection",
    subtitle: "Minimalist rings, chains, and bracelets crafted for men",
    image: CDN_BASE + "6aec1ab3ee9459daeccf333d"
  };

  const mensSubcategories = [
    {
      slug: "mens-bracelets",
      name: "Bracelets",
      fullName: "Men's Bracelets",
      subtitle: "Stainless steel chains & beaded wristwear for men",
      image: CDN_BASE + "6aec1ab3ee9459daeccf333d"
    },
    {
      slug: "mens-rings",
      name: "Rings",
      fullName: "Men's Rings",
      subtitle: "Statement, promise & Y2K rings for men",
      image: CDN_BASE + "6b0e746718f832d44fc92575"
    },
    {
      slug: "mens-earrings",
      name: "Earrings",
      fullName: "Men's Earrings",
      subtitle: "Minimalist studs & cross earrings for men",
      image: CDN_BASE + "6ab926815b139d364396fb35"
    },
    {
      slug: "mens-neck-pieces",
      name: "Neck Pieces",
      fullName: "Men's Neck Pieces",
      subtitle: "Silver chains, layered necklaces & bold pendants",
      image: CDN_BASE + "6b0ad28aceb2e44458dffa0e"
    }
  ];

  const navItems = [
    { key: "home", label: "Home", href: "/" },
    { key: "bestsellers", label: "Best Selling", href: "/products?category=bestsellers" },
    { key: "rings", label: "Rings", href: "/products?category=rings" },
    { key: "necklaces", label: "Necklaces", href: "/products?category=necklaces" },
    { key: "bracelets", label: "Bracelets", href: "/products?category=bracelets" },
    { key: "earrings", label: "Earrings", href: "/products?category=earrings" },
    { key: "jewellery-box", label: "Jewellery Box", href: "/products?category=jewellery-box" },
    { key: "mens-accessories", label: "Men's Collection", href: "/products?category=mens-accessories" }
  ];

  const bundleVibes = [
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

  // Raw product entries grouped by category so products belonging to multiple categories inherit all of them
  const rawByCategory = {
    "under-99": [
      { id: "6a3cc6bee6033bb21e81a1d6", img: "6a3cc6b097ec0c6932fcd440", inStock: true, isNew: false, isOnSale: false, name: "Rectangular claw clip ice blue", orig: null, price: 45, qty: 10, slug: "rectangular-claw-clip-ice-blue", disc: 0 },
      { id: "6a3cc6aae6033bb21e81a1d5", img: "6a3cc69685193beb9991e59b", inStock: true, isNew: false, isOnSale: false, name: "Rectangular claw clip grey", orig: null, price: 45, qty: 10, slug: "rectangular-claw-clip-grey", disc: 0 },
      { id: "6a3cc67897ec0c6932fcd43b", img: "6a3cc65a85193beb9991e596", inStock: true, isNew: false, isOnSale: false, name: "Rectangular claw clip purple", orig: null, price: 45, qty: 10, slug: "rectangular-claw-clip-purple", disc: 0 },
      { id: "6a3cc65385193beb9991e594", img: "6a3cc63e97ec0c6932fcd439", inStock: true, isNew: false, isOnSale: false, name: "Pink claw clip", orig: null, price: 45, qty: 10, slug: "pink-claw-clip", disc: 0 },
      { id: "6a3cc63697ec0c6932fcd438", img: "6a3cc62297ec0c6932fcd436", inStock: true, isNew: false, isOnSale: false, name: "Ice blue claw clip", orig: null, price: 45, qty: 10, slug: "ice-blue-claw-clip", disc: 0 },
      { id: "6a3cc51097ec0c6932fcd429", img: "6a3cc50285193beb9991e587", inStock: true, isNew: false, isOnSale: false, name: "Korean scrunchie (d)", orig: null, price: 55, qty: 16, slug: "korean-scrunchie-d", disc: 0 },
      { id: "6a3cc4f797ec0c6932fcd428", img: "6a3cc4e3e6033bb21e81a1cd", inStock: true, isNew: false, isOnSale: false, name: "Korean scrunchie (c)", orig: null, price: 55, qty: 20, slug: "korean-scrunchie-c", disc: 0 },
      { id: "6a3cc493e6033bb21e81a1c7", img: "6a3cc47b85193beb9991e57e", inStock: true, isNew: false, isOnSale: false, name: "Korean scrunchie (b)", orig: null, price: 55, qty: 18, slug: "korean-scrunchie-b", disc: 0 }
    ],
    "bracelets": [
      { id: "6a22cd25bb486064bf6b86e6", img: "6a22cd16bb486064bf6b86e4", inStock: true, isNew: false, isOnSale: false, name: "Dark blue tulip bracelet", orig: null, price: 299, qty: 10, slug: "dark-blue-tulip-bracelet", disc: 0 },
      { id: "6a09bc30246270f64ecedce1", img: "6a09bc0c246270f64ecedcdf", inStock: true, isNew: false, isOnSale: false, name: "White bow bracelet", orig: 699, price: 399, qty: 10, slug: "white-bow-bracelet", disc: 43 },
      { id: "6a05cfaae6a230b809cfbc09", img: "6a05cf9ccf23dc05480278cb", inStock: true, isNew: false, isOnSale: false, name: "Pink tulip bracelet", orig: 699, price: 299, qty: 10, slug: "pink-tulip-bracelet", disc: 57 },
      { id: "6a05cecee6a230b809cfbbf9", img: "6a05d1f0e6a230b809cfbc36", inStock: true, isNew: false, isOnSale: false, name: "Blue tulip bracelet", orig: null, price: 299, qty: 10, slug: "sample-product-3", disc: 0 },
      { id: "6a05cecce6a230b809cfbbef", img: "6a05d3ddcf23dc0548027914", inStock: true, isNew: true, isOnSale: true, name: "Purple pink white mix tulip bracelet", orig: 699, price: 299, qty: 10, slug: "sample-product-2", disc: 57 }
    ],
    "necklaces": [
      { id: "6b0ad54604a53ea51ebd4769", img: "6b0ad52d2e964982b724327e", inStock: true, isNew: false, isOnSale: false, name: "Gold dolphin pendant", orig: null, price: 249, qty: 10, slug: "gold-dolphin-pendant-1", disc: 0 },
      { id: "6b0ad2a44d78a09f61cb2ff1", img: "6b0ad28aceb2e44458dffa0e", inStock: true, isNew: false, isOnSale: false, name: "Silver dolphin pendant", orig: null, price: 249, qty: 2, slug: "silver-dolphin-pendant", disc: 0 },
      { id: "6b08fbb4605b2ba035f23c1a", img: "6b08fb4ee06d73bb92c6cc3a", inStock: true, isNew: false, isOnSale: false, name: "Cross Necklace", orig: null, price: 249, qty: 10, slug: "cross-necklace", disc: 0 },
      { id: "6affdba41d24408c921dfed2", img: "6affdb971d24408c921dfed0", inStock: true, isNew: false, isOnSale: false, name: "Star promise necklace", orig: 299, price: 199, qty: 23, slug: "star-promise-necklace", disc: 33 },
      { id: "6affdb6d1d24408c921dfecf", img: "6affdb631d24408c921dfece", inStock: true, isNew: false, isOnSale: false, name: "Honeybee promise necklace", orig: 299, price: 199, qty: 4, slug: "honeybee-promise-necklace", disc: 33 },
      { id: "6affdb461d24408c921dfecc", img: "6affdb3924ab0a95dd8c8e81", inStock: true, isNew: false, isOnSale: false, name: "Heart promise necklace", orig: 299, price: 199, qty: 40, slug: "heart-promise-necklace", disc: 33 },
      { id: "6affdb2b24ab0a95dd8c8e80", img: "6affdb091d24408c921dfecb", inStock: true, isNew: false, isOnSale: false, name: "Pearl promise necklace", orig: 299, price: 199, qty: 1, slug: "pearl-promise-necklace", disc: 33 },
      { id: "6affdaf424ab0a95dd8c8e7d", img: "6affda825eaf053411d719a8", inStock: true, isNew: false, isOnSale: false, name: "White butterfly promise necklace", orig: 299, price: 199, qty: 44, slug: "white-butterfly-promise-necklace", disc: 33 }
    ],
    "rings": [
      { id: "6b0e747692fcab1a4e0e9721", img: "6b0e746718f832d44fc92575", inStock: true, isNew: true, isOnSale: false, name: "Red stone promise ring", orig: null, price: 99, qty: 4, slug: "red-stone-promise-ring", disc: 0 },
      { id: "6b0a60048ac1386c4c358e39", img: "6b0a5e9e8ac1386c4c358e2d", inStock: true, isNew: false, isOnSale: false, name: "Pink tulip ring (adjustable)", orig: null, price: 249, qty: 10, slug: "pink-tulip-ring-adjustable", disc: 0 },
      { id: "6b0a5ff78ac1386c4c358e38", img: "6b0a5ea88ac1386c4c358e2e", inStock: true, isNew: false, isOnSale: false, name: "Red tulip ring (adjustable)", orig: null, price: 249, qty: 10, slug: "red-tulip-ring-adjustable", disc: 0 },
      { id: "6afd1ef6820b53ce330edfb9", img: "6afd1ec959305ae8898ed920", inStock: true, isNew: false, isOnSale: false, name: "Single stone promise ring", orig: null, price: 99, qty: 10, slug: "single-stone-promise-ring", disc: 0 },
      { id: "6acf010c1f52893657d48db0", img: "6acf00d57a9c239f69316a49", inStock: true, isNew: false, isOnSale: false, name: "Oval stone promise ring", orig: null, price: 99, qty: 10, slug: "oval-stone-ring-and-stone-ring-combo", disc: 0 },
      { id: "6acf004ed97d78843adf71d9", img: "6acf003996db127ff08aaa48", inStock: true, isNew: false, isOnSale: false, name: "Bow statement ring (Size 7)", orig: null, price: 99, qty: 10, slug: "bow-ring-and-stone-ring-combo-d-size-7", disc: 0 },
      { id: "6acf0016a6173410e477bf8c", img: "6acf0001d252984a0b66699f", inStock: true, isNew: false, isOnSale: false, name: "Medium heart ring and stone ring combo size 7", orig: null, price: 199, qty: 10, slug: "medium-heart-ring-and-stone-ring-combo-size-7", disc: 0 },
      { id: "6aceff9e1f52893657d48dad", img: "6aceff87d252984a0b66699e", inStock: true, isNew: false, isOnSale: false, name: "Bunny ring and stone ring combo size 7", orig: null, price: 199, qty: 10, slug: "bunny-ring-and-stone-ring-combo-size-7", disc: 0 },
      { id: "6aceff30d252984a0b66699b", img: "6aceff1dd252984a0b66699a", inStock: true, isNew: false, isOnSale: false, name: "Bow ring and stone ring combo (c) size 7", orig: null, price: 199, qty: 10, slug: "bow-ring-and-stone-ring-combo-c-size-7", disc: 0 }
    ],
    "earrings": [
      { id: "6b0a5fa73793751ced070d60", img: "6b0a5ec13793751ced070d5e", inStock: true, isNew: false, isOnSale: false, name: "Pink teardrop dainty hanging hoop", orig: null, price: 299, qty: 1, slug: "pink-teardrop-dainty-hanging-hoop", disc: 0 },
      { id: "6b0a5f8b8ac1386c4c358e33", img: "6b0a5ec3ceb2e44458dff5e8", inStock: true, isNew: false, isOnSale: false, name: "White clover dainty hanging hoop", orig: null, price: 299, qty: 1, slug: "white-clover-dainty-hanging-hoop", disc: 0 },
      { id: "6af45e43e4d2b2aab44a4a0f", img: "6af45e487126c87394c223b6", inStock: true, isNew: false, isOnSale: false, name: "Y2k bow earring", orig: null, price: 89, qty: 8, slug: "y2k-bow-earring", disc: 0 },
      { id: "6acc71930be99f943cc68234", img: "6acc7184f5982a6569565557", inStock: true, isNew: false, isOnSale: false, name: "Classic Pearl Stud Piercing", orig: null, price: 299, qty: 10, slug: "piercing-h", disc: 0 },
      { id: "6acc705ead4397bf4bea2f35", img: "6acc704ef5982a6569565556", inStock: true, isNew: false, isOnSale: false, name: "Twisted Cuff Stud Piercing", orig: null, price: 299, qty: 10, slug: "piercing-g", disc: 0 },
      { id: "6acc6f83fce7eea794f20f9d", img: "6acc6f680be99f943cc6822e", inStock: true, isNew: false, isOnSale: false, name: "Crystal Drop Helix Piercing", orig: null, price: 299, qty: 10, slug: "piercing-f", disc: 0 },
      { id: "6acc6f160be99f943cc6822c", img: "6acc6f050be99f943cc6822a", inStock: true, isNew: false, isOnSale: false, name: "Dainty Gold Hoop Piercing", orig: null, price: 299, qty: 10, slug: "piercing-e", disc: 0 },
      { id: "6acc6eecf5982a6569565552", img: "6acc6ed0be8faa0dcfc826ba", inStock: true, isNew: false, isOnSale: false, name: "Minimal Silver Stud Piercing", orig: null, price: 299, qty: 1, slug: "piercing-d", disc: 0 }
    ],
    "bracelets-1": [
      { id: "6b090889f190994eb0c28bed", img: "6b09085702316d7ea7c51781", inStock: true, isNew: true, isOnSale: false, name: "Lily charm bracelet", orig: null, price: 89, qty: 18, slug: "lily-charm-bracelet", disc: 0 },
      { id: "6a951a430fc66fe0aeb14805", img: "6a951a284dc527ba6528feb1", inStock: true, isNew: false, isOnSale: false, name: "Flower chain bracelet", orig: null, price: 349, qty: 10, slug: "flower-chain-bracelet", disc: 0 },
      { id: "6a9519fe4dc527ba6528feae", img: "6a9519e40fc66fe0aeb14800", inStock: true, isNew: false, isOnSale: false, name: "Small stone chain bracelet", orig: null, price: 299, qty: 1, slug: "small-stone-chain-bracelet", disc: 0 },
      { id: "6a9519cb04841578349aa9a6", img: "6a9519a70fc66fe0aeb147fc", inStock: true, isNew: false, isOnSale: false, name: "Triangle chain bracelet", orig: null, price: 299, qty: 1, slug: "triangle-chain-bracelet", disc: 0 },
      { id: "6a95198d4dc527ba6528fea6", img: "6a9519730fc66fe0aeb147fa", inStock: true, isNew: false, isOnSale: false, name: "Pink and white mix tennis bracelet", orig: null, price: 349, qty: 1, slug: "pink-and-white-mix-tennis-bracelet", disc: 0 },
      { id: "6a95195204841578349aa998", img: "6a9519390fc66fe0aeb147f5", inStock: true, isNew: false, isOnSale: false, name: "White tennis bracelet", orig: null, price: 349, qty: 2, slug: "white-tennis-bracelet", disc: 0 },
      { id: "6a5726868e05e9e0431bb4bd", img: "6a5726768e05e9e0431bb4b9", inStock: true, isNew: false, isOnSale: false, name: "Rhinestone bracelet white stone", orig: null, price: 49, qty: 8, slug: "rhinestone-bracelet-white-stone", disc: 0 },
      { id: "6a5726698e05e9e0431bb4b7", img: "6a572656c32841362f395149", inStock: true, isNew: false, isOnSale: false, name: "Rhinestone bracelet pink stone", orig: null, price: 49, qty: 10, slug: "rhinestone-bracelet-pink-stone", disc: 0 },
      { id: "6aec1aa5ee9459daeccf333c_item", img: "6aec1aa5ee9459daeccf333c", inStock: true, isNew: false, isOnSale: false, name: "Star double layer stainless steel bracelet", orig: null, price: 199, qty: 2, slug: "star-double-layer-stainless-steel-bracelet", disc: 0 }
    ],
    "anklets": [
      { id: "6a758f4affc75ed224fb7f0b", img: "6a758f3b9bbeb07801966e14", inStock: true, isNew: false, isOnSale: false, name: "Single stone stainless steel anklet ( pair)", orig: null, price: 399, qty: 1, slug: "single-stone-stainless-steel-anklet-pair", disc: 0 },
      { id: "6a758f25ffc75ed224fb7f06", img: "6a758f0d9bbeb07801966e06", inStock: true, isNew: false, isOnSale: false, name: "Clover stone stainless steel anklet ( pair)", orig: null, price: 499, qty: 1, slug: "clover-stone-stainless-steel-anklet-pair", disc: 0 },
      { id: "6a758ef53b99d42d6e9db70d", img: "6a758ee53b99d42d6e9db706", inStock: true, isNew: false, isOnSale: false, name: "Snake chain white flower stainless steel anklet ( pair)", orig: null, price: 499, qty: 1, slug: "snake-chain-white-flower-stainless-steel-anklet-pair", disc: 0 },
      { id: "6a758eaf3b99d42d6e9db6f8", img: "6a758e94ffc75ed224fb7ee6", inStock: true, isNew: false, isOnSale: false, name: "Flower stainless steel anklet ( pair)", orig: null, price: 499, qty: 1, slug: "flower-stainless-steel-anklet-pair-1", disc: 0 },
      { id: "6a758e739bbeb07801966def", img: "6a758e559bbeb07801966de2", inStock: true, isNew: false, isOnSale: false, name: "Oval stone stainless steel anklet ( pair)", orig: null, price: 499, qty: 10, slug: "oval-stone-stainless-steel-anklet-pair", disc: 0 },
      { id: "6a377e6e4d85613be0fbece1", img: "6a758d71ffc75ed224fb7ead", inStock: true, isNew: false, isOnSale: false, name: "Square round anklets stainless steel ( pair )", orig: null, price: 499, qty: 1, slug: "square-round-anklets-stainless-steel-pair", disc: 0 },
      { id: "6a377e5523d644bad6f84e95", img: "6a758d94ffc75ed224fb7eb3", inStock: true, isNew: false, isOnSale: false, name: "Flower anklets stainless steel ( pair )", orig: null, price: 499, qty: 1, slug: "flower-anklets-stainless-steel-pair", disc: 0 },
      { id: "6a377e3e3f1f1e327e90fd66", img: "6a758dcc3b99d42d6e9db6cf", inStock: true, isNew: false, isOnSale: false, name: "Stone heart anklets stainless steel ( pair )", orig: null, price: 499, qty: 1, slug: "stone-heart-anklets-stainless-steel-pair", disc: 0 }
    ],
    "hair-accessories": [
      { id: "6af2aaf57126c87394c2169a", img: "6af2aad67126c87394c21699", inStock: true, isNew: false, isOnSale: false, name: "Hello kitty and miffy hair clip combo", orig: null, price: 99, qty: 5, slug: "hello-kitty-and-miffy-hair-clip-combo", disc: 0 },
      { id: "6a3cc6bee6033bb21e81a1d6", img: "6a3cc6b097ec0c6932fcd440", inStock: true, isNew: false, isOnSale: false, name: "Rectangular claw clip ice blue", orig: null, price: 45, qty: 10, slug: "rectangular-claw-clip-ice-blue", disc: 0 },
      { id: "6a3cc6aae6033bb21e81a1d5", img: "6a3cc69685193beb9991e59b", inStock: true, isNew: false, isOnSale: false, name: "Rectangular claw clip grey", orig: null, price: 45, qty: 10, slug: "rectangular-claw-clip-grey", disc: 0 },
      { id: "6a3cc67897ec0c6932fcd43b", img: "6a3cc65a85193beb9991e596", inStock: true, isNew: false, isOnSale: false, name: "Rectangular claw clip purple", orig: null, price: 45, qty: 10, slug: "rectangular-claw-clip-purple", disc: 0 },
      { id: "6a3cc65385193beb9991e594", img: "6a3cc63e97ec0c6932fcd439", inStock: true, isNew: false, isOnSale: false, name: "Pink claw clip", orig: null, price: 45, qty: 10, slug: "pink-claw-clip", disc: 0 },
      { id: "6a3cc63697ec0c6932fcd438", img: "6a3cc62297ec0c6932fcd436", inStock: true, isNew: false, isOnSale: false, name: "Ice blue claw clip", orig: null, price: 45, qty: 10, slug: "ice-blue-claw-clip", disc: 0 },
      { id: "6a3cc51097ec0c6932fcd429", img: "6a3cc50285193beb9991e587", inStock: true, isNew: false, isOnSale: false, name: "Korean scrunchie (d)", orig: null, price: 55, qty: 16, slug: "korean-scrunchie-d", disc: 0 },
      { id: "6a3cc4f797ec0c6932fcd428", img: "6a3cc4e3e6033bb21e81a1cd", inStock: true, isNew: false, isOnSale: false, name: "Korean scrunchie (c)", orig: null, price: 55, qty: 20, slug: "korean-scrunchie-c", disc: 0 }
    ],
    "gift-box": [
      { id: "6a3924e923d644bad6f85d2b", img: "6a3924d74d85613be0fbfb98", inStock: true, isNew: false, isOnSale: false, name: "Mini white hamper box", orig: null, price: 50, qty: 10, slug: "mini-white-hamper-box", disc: 0 },
      { id: "6a3924d123d644bad6f85d2a", img: "6a3924bd3f1f1e327e910cf1", inStock: true, isNew: false, isOnSale: false, name: "Mini pink hamper box", orig: null, price: 50, qty: 10, slug: "mini-pink-hamper-box", disc: 0 },
      { id: "6a21b046d476f19e4b6a823d", img: "6a21b03146b03bc94ca5b6e0", inStock: true, isNew: false, isOnSale: false, name: "Purple ring box", orig: null, price: 49, qty: 10, slug: "purple-ring-box", disc: 0 },
      { id: "6a21b02446b03bc94ca5b6df", img: "6a21b01446b03bc94ca5b6dd", inStock: true, isNew: false, isOnSale: false, name: "Blue ring box", orig: null, price: 49, qty: 10, slug: "blue-ring-box", disc: 0 },
      { id: "6a21b006bb486064bf6b7fa3", img: "6a21aff2bb486064bf6b7fa1", inStock: true, isNew: false, isOnSale: false, name: "Red ring box", orig: null, price: 49, qty: 10, slug: "red-ring-box", disc: 0 },
      { id: "6a21afe8bb486064bf6b7fa0", img: "6a21afd246b03bc94ca5b6d9", inStock: true, isNew: false, isOnSale: false, name: "White ring box", orig: null, price: 49, qty: 10, slug: "white-ring-box", disc: 0 },
      { id: "6a3924b63f1f1e327e910cf0", img: "6a39246e23d644bad6f85d22", inStock: true, isNew: false, isOnSale: false, name: "Blue mini hamper box", orig: null, price: 50, qty: 10, slug: "blue-mini-hamper", disc: 0 },
      { id: "6a21b066bb486064bf6b7fa6", img: "6a21b04e46b03bc94ca5b6e4", inStock: true, isNew: false, isOnSale: false, name: "Ivory ring box", orig: null, price: 49, qty: 10, slug: "ivory-ring-box", disc: 0 }
    ],
    "bangles": [
      { id: "6aad18cdc0d66e4aa9ff2472", img: "6aad1898c0e6d6300e477466", inStock: true, isNew: false, isOnSale: false, name: "Multicolour hear charm bangle", orig: null, price: 459, qty: 2, slug: "multicolour-hear-charm-bangle", disc: 0 },
      { id: "6aad188b03e238e4cde6304b", img: "6aad185c03e238e4cde63048", inStock: true, isNew: false, isOnSale: false, name: "Pink white heart charm bangle", orig: null, price: 459, qty: 2, slug: "pink-white-heart-charm-bracelet", disc: 0 },
      { id: "6a92b33f4dc527ba6528e1ad", img: "6a92b32a0fc66fe0aeb129d8", inStock: true, isNew: false, isOnSale: false, name: "Wooden bangle set", orig: null, price: 299, qty: 1, slug: "wooden-bangle-set", disc: 0 },
      { id: "6a92b3050fc66fe0aeb129d7", img: "6a92b2df04841578349a8b22", inStock: true, isNew: false, isOnSale: false, name: "Pinkish resin bangle set", orig: null, price: 349, qty: 1, slug: "pinkish-resin-bangle-set", disc: 0 },
      { id: "6a92b2bb0fc66fe0aeb129d4", img: "6a92b2a604841578349a8b1f", inStock: true, isNew: false, isOnSale: false, name: "Olive green resin bangle set", orig: null, price: 349, qty: 1, slug: "olive-green-resin-bangle-set", disc: 0 }
    ],
    "jewellery-box": [
      { id: "6b0a58328ac1386c4c358dd1", img: "6b0a555a8ac1386c4c358daa", inStock: true, isNew: false, isOnSale: false, name: "Red ring organiser box", orig: null, price: 149, qty: 2, slug: "red-ring-organiser-box", disc: 0 },
      { id: "6b0a58248ac1386c4c358dd0", img: "6b0a55648ac1386c4c358dab", inStock: true, isNew: false, isOnSale: false, name: "Off white ring organiser box", orig: null, price: 149, qty: 1, slug: "off-white-ring-organiser-box", disc: 0 },
      { id: "6b0a580a8ac1386c4c358dcd", img: "6b0a55798ac1386c4c358dad", inStock: true, isNew: false, isOnSale: false, name: "Pink ring organiser box", orig: null, price: 149, qty: 2, slug: "pink-ring-organiser-box", disc: 0 },
      { id: "6b0a57f7ceb2e44458dff599", img: "6b0a5592ceb2e44458dff57b", inStock: true, isNew: false, isOnSale: false, name: "Royal lavender ring organiser box", orig: null, price: 149, qty: 2, slug: "royal-lavender-ring-organiser-box", disc: 0 },
      { id: "6b0a57e6ceb2e44458dff597", img: "6b0a576a1478b827e23206bf", inStock: true, isNew: false, isOnSale: false, name: "Black ring organiser box", orig: null, price: 149, qty: 2, slug: "black-ring-organiser-box", disc: 0 }
    ],
    "nose-ring": [
      { id: "6ac7225d9f73d067733164d1", img: "6ac7223358a7dad0f5de8484", inStock: true, isNew: false, isOnSale: false, name: "Nose piercing (1x2.6mm) stainless steel", orig: 299, price: 199, qty: 10, slug: "nose-piercing-1x26mm-stainless-steel", disc: 33 },
      { id: "6a4766ace9bd5a42e266a1ff", img: "6a47669fe9bd5a42e266a1fd", inStock: true, isNew: false, isOnSale: false, name: "Nose piercing (g)", orig: null, price: 149, qty: 10, slug: "nose-piercing-g", disc: 0 },
      { id: "6a47666e96cc7a46000e7634", img: "6a47666296cc7a46000e7632", inStock: true, isNew: false, isOnSale: false, name: "Nose piercing (e)", orig: null, price: 149, qty: 1, slug: "nose-piercing-e", disc: 0 },
      { id: "6a47665c96cc7a46000e7631", img: "6a476652e9bd5a42e266a1f5", inStock: true, isNew: false, isOnSale: false, name: "Nose piercing (d)", orig: null, price: 149, qty: 1, slug: "nose-piercing-d", disc: 0 },
      { id: "6a47663b96cc7a46000e762f", img: "6a47663096cc7a46000e762d", inStock: true, isNew: false, isOnSale: false, name: "Nose piercing (b)", orig: null, price: 149, qty: 10, slug: "nose-piercing-b", disc: 0 }
    ],
    "waist-chain": [
      { id: "6a575e87ae34c523172ff66c", img: "6a575e753102eda7467e97c2", inStock: true, isNew: false, isOnSale: false, name: "Snake chain stainless steel waist chain", orig: null, price: 299, qty: 10, slug: "snake-chain-stainless-steel-waist-chain", disc: 0 }
    ],
    "mens-accessories": [
      { id: "6b0e747692fcab1a4e0e9721", img: "6b0e746718f832d44fc92575", inStock: true, isNew: false, isOnSale: false, name: "Red stone promise ring", orig: null, price: 99, qty: 4, slug: "red-stone-promise-ring", disc: 0 },
      { id: "6b0d0b75076d8ba85fd7f157", img: "6b0d0b660de004a6705efcf0", inStock: true, isNew: false, isOnSale: false, name: "Bead and chain bracelet (b)", orig: null, price: 199, qty: 1, slug: "bead-and-chain-bracelet-b", disc: 0 },
      { id: "6b0d0b5c0a8c4d0d430727e5", img: "6b0d0b19076d8ba85fd7f156", inStock: true, isNew: false, isOnSale: false, name: "Bead and chain bracelet (a)", orig: null, price: 199, qty: 2, slug: "bead-and-chain-bracelet-a", disc: 0 },
      { id: "6b0ad2a44d78a09f61cb2ff1", img: "6b0ad28aceb2e44458dffa0e", inStock: true, isNew: false, isOnSale: false, name: "Silver dolphin pendant", orig: null, price: 249, qty: 2, slug: "silver-dolphin-pendant", disc: 0 },
      { id: "6aec1acab3e538664f5ea634", img: "6aec1ab3ee9459daeccf333d", inStock: true, isNew: false, isOnSale: false, name: "Cross  stainless steel bracelet", orig: null, price: 199, qty: 10, slug: "cross-stainless-steel-bracelet", disc: 0 },
      { id: "6aec1aad32cb1b265d221784", img: "6aec1aa5ee9459daeccf333c", inStock: true, isNew: false, isOnSale: false, name: "Star double layer stainless steel bracelet", orig: null, price: 199, qty: 1, slug: "star-double-layer-stainless-steel-bracelet", disc: 0 },
      { id: "6aec1a9e32cb1b265d221783", img: "6aec1a93c67145533b2b2edc", inStock: true, isNew: false, isOnSale: false, name: "Evil eye double layer stainless steel bracelet", orig: null, price: 199, qty: 10, slug: "evil-eye-double-layer-stainless-steel-bracelet", disc: 0 },
      { id: "6aec1a8db3e538664f5ea632", img: "6aec1a73c67145533b2b2edb", inStock: true, isNew: false, isOnSale: false, name: "Cross double layer stainless steel bracelet", orig: null, price: 199, qty: 2, slug: "cross-double-layer-stainless-steel-bracelet", disc: 0 },
      { id: "6ac62c49d369fcb93b6618ab", img: "6ac62c39f182b587b2b8e8a3", inStock: true, isNew: false, isOnSale: false, name: "Y2k Sword ring adjustable", orig: null, price: 150, qty: 10, slug: "y2k-sword-ring-adjustable", disc: 0 },
      { id: "6ac62c2cc616d4be368c173d", img: "6ac62c0ff182b587b2b8e8a2", inStock: true, isNew: false, isOnSale: false, name: "Adjustable y2k single red stone cross ring", orig: null, price: 150, qty: 10, slug: "adjustable-y2k-single-red-stone-cross-ring", disc: 0 },
      { id: "6abe5d478db99ec0a9d05184", img: "6abe5d30d293ed3c5424ed9a", inStock: true, isNew: false, isOnSale: false, name: "Detailed cross pendant only", orig: null, price: 49, qty: 2, slug: "detailed-cross-pendant-only", disc: 0 },
      { id: "6abe579e088c5ee75fda1789", imgs: [CDN_BASE + "6abe577e0cb0b1e449b5b3e4", CDN_BASE + "6abe577f5ac33c2129036dd6", CDN_BASE + "6abe578164f49d33de3833f3"], inStock: true, isNew: false, isOnSale: false, name: "Unisex sun pendant only( 1 piece )", orig: null, price: 69, qty: 9, slug: "unisex-sun-pendant-only", disc: 0 },
      { id: "6abe4d5f40f25de48b5726d7", imgs: [CDN_BASE + "6abe4d3cd293ed3c5424ed66", CDN_BASE + "6abe4d025d74f616355267b2"], inStock: true, isNew: false, isOnSale: false, name: "Couple snake chain bracelet combo snake chain", orig: null, price: 199, qty: 4, slug: "couple-snake-chain-bracelet-combo-snake-chain", disc: 0 },
      { id: "6ab926d37b86bf0f2a2782c7", imgs: [CDN_BASE + "6ab926815b139d364396fb35", CDN_BASE + "6ab92682349ebd96e71c02f3"], inStock: true, isNew: false, isOnSale: false, name: "Men’s stud earring", orig: null, price: 49, qty: 10, slug: "mens-stud-earring", disc: 0 },
      { id: "6aae4e93c0e6d6300e478361", img: "6aae4e89c0d66e4aa9ff3415", inStock: true, isNew: false, isOnSale: false, name: "Cross pendant only (e)", orig: null, price: 99, qty: 1, slug: "cross-pendant-only-e", disc: 0 },
      { id: "6aae4e71c0d66e4aa9ff3413", img: "6aae4e6703e238e4cde6400e", inStock: true, isNew: false, isOnSale: false, name: "Cross pendant only (c)", orig: null, price: 99, qty: 10, slug: "cross-pendant-only-c", disc: 0 },
      { id: "6aae4e4a03e238e4cde6400a", img: "6aae4e3bc0d66e4aa9ff3408", inStock: true, isNew: false, isOnSale: false, name: "Cross pendant only (a)", orig: null, price: 99, qty: 1, slug: "cross-pendant-only-a", disc: 0 },
      { id: "6aae4e33c0d66e4aa9ff3407", img: "6aae4e21c0d66e4aa9ff3406", inStock: true, isNew: false, isOnSale: false, name: "Y2k cross layered chain", orig: null, price: 299, qty: 10, slug: "y2k-cross-layered-chain", disc: 0 },
      { id: "6aae4dfec0e6d6300e478354", img: "6aae4df3c0d66e4aa9ff3401", inStock: true, isNew: false, isOnSale: false, name: "New y2k adjustable ring (e)", orig: null, price: 150, qty: 1, slug: "new-y2k-adjustable-ring-e", disc: 0 },
      { id: "6aae4de803e238e4cde63ffe", img: "6aae4dde03e238e4cde63ffd", inStock: true, isNew: false, isOnSale: false, name: "New y2k adjustable ring (d)", orig: null, price: 150, qty: 3, slug: "new-y2k-adjustable-ring-d", disc: 0 },
      { id: "6aae4dd403e238e4cde63ffc", img: "6aae4dc9c0e6d6300e478351", inStock: true, isNew: false, isOnSale: false, name: "New y2k adjustable ring (c)", orig: null, price: 150, qty: 10, slug: "new-y2k-adjustable-ring-c", disc: 0 },
      { id: "6aae4dc1c0e6d6300e478350", img: "6aae4db2c0e6d6300e47834d", inStock: true, isNew: false, isOnSale: false, name: "New y2k adjustable ring (b)", orig: null, price: 150, qty: 3, slug: "new-y2k-adjustable-ring-b", disc: 0 },
      { id: "6aae4dabc0d66e4aa9ff33f6", img: "6aae4d8ec0e6d6300e478348", inStock: true, isNew: false, isOnSale: false, name: "New y2k adjustable ring (a)", orig: null, price: 150, qty: 1, slug: "new-y2k-adjustable-ring-a", disc: 0 },
      { id: "6aae4d5703e238e4cde63ff0", img: "6aae4d4603e238e4cde63fef", inStock: true, isNew: false, isOnSale: false, name: "Gold snake chain", orig: null, price: 149, qty: 1, slug: "gold-snake-chain", disc: 0 },
      { id: "6aae4d37c0d66e4aa9ff33e9", img: "6aae4d27c0d66e4aa9ff33e5", inStock: true, isNew: false, isOnSale: false, name: "Card pendant", orig: null, price: 199, qty: 10, slug: "card-pendant", disc: 0 },
      { id: "6a9574c9141105565f67fe73", img: "6a9574b2dec422928521664e", inStock: true, isNew: false, isOnSale: false, name: "Y2k star ring (non-adjustable)", orig: null, price: 99, qty: 3, slug: "y2k-star-ring-nonadjustable", disc: 0 },
      { id: "6a9574ab02aca0fb16fc3ba4", img: "6a95746e02aca0fb16fc3ba1", inStock: true, isNew: false, isOnSale: false, name: "Adjustable y2k metal ring adjustable", orig: null, price: 99, qty: 4, slug: "adjustable-y2k-metal-ring-adjustable", disc: 0 },
      { id: "6a93f43f4dc527ba6528f1b8", img: "6a93f42c04841578349a9af6", inStock: true, isNew: false, isOnSale: false, name: "Cross Y2K pendant", orig: null, price: 49, qty: 9, slug: "cross-y2k-pendant", disc: 0 },
      { id: "6a93f41b0fc66fe0aeb13a0d", img: "6a93f3fc0fc66fe0aeb13a0b", inStock: true, isNew: false, isOnSale: false, name: "Black stone cross Y2K pendant", orig: null, price: 99, qty: 10, slug: "black-stone-cross-y2k-pendant", disc: 0 },
      { id: "6a93f3f704841578349a9af4", img: "6a93f3ec0fc66fe0aeb13a0a", inStock: true, isNew: false, isOnSale: false, name: "Angel heart Y2K pendant", orig: null, price: 99, qty: 3, slug: "angel-heart-y2k-pendant", disc: 0 },
      { id: "6a93f3db04841578349a9af2", img: "6a93f3c904841578349a9af1", inStock: true, isNew: false, isOnSale: false, name: "Spider Y2K pendant", orig: null, price: 119, qty: 4, slug: "spider-y2k-pendant", disc: 0 },
      { id: "6a7814413ad43c62193cfb99", imgs: [CDN_BASE + "6a78142bc035fac922b2ad8d", CDN_BASE + "6a78142e3ad43c62193cfb94"], inStock: true, isNew: false, isOnSale: false, name: "Unisex italian bracelet", orig: null, price: 149, qty: 10, slug: "unisex-italian-bracelet", disc: 0 },
      { id: "6a7812e89a0c517251bbf364", imgs: [CDN_BASE + "6a7812d8c035fac922b2ad5d", CDN_BASE + "6a7812dc9a0c517251bbf361"], inStock: true, isNew: false, isOnSale: false, name: "Spider unisex necklace", orig: null, price: 199, qty: 10, slug: "spiderman-unisex-necklace", disc: 0 },
      { id: "6a780f9e9a0c517251bbf2b2", img: "6a780f8b9a0c517251bbf2ac", inStock: true, isNew: false, isOnSale: false, name: "adjustable unisex ring (c)", orig: null, price: 150, qty: 10, slug: "adjustable-unisex-ring-c", disc: 0 },
      { id: "6a780f769a0c517251bbf2a6", img: "6a780f5f9a0c517251bbf2a0", inStock: true, isNew: false, isOnSale: false, name: "adjustable unisex ring (b)", orig: null, price: 150, qty: 10, slug: "adjustable-unisex-ring-b", disc: 0 },
      { id: "6a780f549a0c517251bbf29c", img: "6a780f3bc035fac922b2ac63", inStock: true, isNew: false, isOnSale: false, name: "adjustable unisex ring (a)", orig: null, price: 150, qty: 10, slug: "adjustable-unisex-ring-a", disc: 0 },
      { id: "6a780dffc035fac922b2ac29", img: "6a780ddbc035fac922b2ac20", inStock: true, isNew: false, isOnSale: false, name: "Spider adjustable unisex ring", orig: null, price: 150, qty: 1, slug: "spider-adjustable-unisex-ring", disc: 0 },
      { id: "6a5a502b2a85a2c139d60dcc", img: "6a5a501f4c773136b9059889", inStock: true, isNew: false, isOnSale: false, name: "Stainless steel ring (f) size : 19", orig: null, price: 99, qty: 10, slug: "stainless-steel-ring-f-size-19", disc: 0 },
      { id: "6a5a4f389006cf731f381099", img: "6a5a4f284c773136b9059836", inStock: true, isNew: false, isOnSale: false, name: "Stainless steel ring (b) size : 17", orig: null, price: 99, qty: 10, slug: "stainless-steel-ring-b-size-17", disc: 0 },
      { id: "6a5a36a74c773136b9059305", img: "6a5a36654c773136b90592f9", inStock: true, isNew: false, isOnSale: false, name: "Cross pendant", orig: null, price: 199, qty: 1, slug: "cross-pendant", disc: 0 },
      { id: "6a58fa478a84234c60f4ad77", img: "6a58f9fed493dc552c8872ab", inStock: true, isNew: false, isOnSale: false, name: "Silver cross stainless pendant", orig: null, price: 169, qty: 1, slug: "silver-cross-stainless-pendant", disc: 0 },
      { id: "6a58cfd59f3cfb8ac04aa63b", img: "6a58cf9abbfeafb7eeb38c6b", inStock: true, isNew: false, isOnSale: false, name: "Silver snake chain stainless steel", orig: null, price: 99, qty: 10, slug: "silver-snake-chain-stainless-steel", disc: 0 },
      { id: "6a58cf219f3cfb8ac04aa614", img: "6a58cf0cae422912259f7931", inStock: true, isNew: false, isOnSale: false, name: "Atlas stainless steel bracelet", orig: null, price: 199, qty: 10, slug: "atlas-stainless-steel-bracelet", disc: 0 },
      { id: "6a58cefcae422912259f7930", img: "6a58cea2ae422912259f7918", inStock: true, isNew: false, isOnSale: false, name: "Noir stainless steel bracelet", orig: null, price: 199, qty: 10, slug: "noir-stainless-steel-bracelet", disc: 0 },
      { id: "6a7813829a0c517251bbf37b", img: "6a78136cc035fac922b2ad73", inStock: true, isNew: false, isOnSale: false, name: "Owl unisex adjustable ring", orig: null, price: 99, qty: 3, slug: "owl-unisex-non-adjustable-ring", disc: 0 },
      { id: "6a780f029a0c517251bbf27c", img: "6a780ee9c035fac922b2ac52", inStock: true, isNew: false, isOnSale: false, name: "Coffin unisex non adjustable ring", orig: null, price: 99, qty: 4, slug: "coffin-unisex-ring", disc: 0 },
      { id: "6a5c7164d3ca04e9cc319f91", img: "6a5c711ad3ca04e9cc319f84", inStock: true, isNew: false, isOnSale: false, name: "Cross earring (a)", orig: null, price: 59, qty: 10, slug: "cross-earring", disc: 0 },
      { id: "6a5a4e7a2a85a2c139d60d4f", img: "6a5a4e1e9006cf731f38105d", inStock: true, isNew: false, isOnSale: false, name: "Stainless steel ring (a) size : 20", orig: null, price: 99, qty: 10, slug: "stand-steel-ring-a-size-20", disc: 0 }
    ],
    "customised-hampers": [
      { id: "6a6051ede10882b9cbe4b230", img: "6a605290b0a02ca037477d30", inStock: true, isNew: false, isOnSale: false, name: "13 products hamper ( Random customisation , all stainless steel jewellery) [ 1 Tulip Bracelet , 2 Necklaces , 3 Rings , 1 Ring Box , 1 Bracelet , 1 Pair of Earrings , 2 Scrunchies , 1 Claw Clip , 1 Free Gift ]", orig: 2500, price: 1999, qty: 3, slug: "13-products-hamper-random-customisation-all-stainless-steel-jewellery", disc: 20 }
    ],
    "bag-charm-keychain": [
      { id: "6adc3acdd9db6de01f4713a7", img: "6adc3ab686ac0654c0a556c3", inStock: true, isNew: false, isOnSale: false, name: "Diet coke charm/", orig: null, price: 99, qty: 8, slug: "diet-coke-charm", disc: 0 },
      { id: "6ad0bef01e35483837fd014c", img: "6ae48f94bf1f51e02371a8f6", inStock: true, isNew: false, isOnSale: false, name: "Monster Bag charm", orig: null, price: 99, qty: 2, slug: "monster-bag-charm", disc: 0 }
    ],
    "arm-cuff": [
      { id: "6b07c4dccdb1ae8279963f26", img: "6b07c487146023037eacd96b", inStock: true, isNew: false, isOnSale: false, name: "Arm cuff (c)", orig: null, price: 249, qty: 1, slug: "arm-cuff-c", disc: 0 },
      { id: "6b07c4ceba537f14eb973627", img: "6b07c489ce9a37832e8f2ab6", inStock: true, isNew: false, isOnSale: false, name: "Arm cuff (b)", orig: null, price: 249, qty: 1, slug: "arm-cuff-b", disc: 0 },
      { id: "6b07c4aeba537f14eb973625", img: "6b07c48b146023037eacd96c", inStock: true, isNew: false, isOnSale: false, name: "Arm cuff (a)", orig: null, price: 249, qty: 1, slug: "arm-cuff-a", disc: 0 }
    ]
  };

  // Deduplicate products by slug while accumulating all category memberships & creation index
  const productMap = new Map();
  let orderIndex = 0;

  Object.entries(rawByCategory).forEach(([catSlug, items]) => {
    items.forEach((item) => {
      if (!productMap.has(item.slug)) {
          const images = Array.isArray(item.imgs) && item.imgs.length > 0 ? item.imgs : [CDN_BASE + item.img];
          productMap.set(item.slug, {
          id: item.id,
          slug: item.slug,
          name: item.name,
          price: item.price,
          originalPrice: item.orig,
          discountPercent: item.disc || (item.orig ? Math.round(((item.orig - item.price) / item.orig) * 100) : 0),
          inStock: item.inStock,
          qty: item.qty,
          isNew: Boolean(item.isNew),
          isOnSale: Boolean(item.isOnSale),
          image: images[0],
          images,
          categories: [catSlug],
          primaryCategory: catSlug,
          brand: "Eyeconic",
          rating: item.inStock ? 4.8 : 4.5,
          orderIndex: orderIndex++
        });
      } else {
        const existing = productMap.get(item.slug);
        if (!existing.categories.includes(catSlug)) {
          existing.categories.push(catSlug);
        }
        // Prefer non-"under-99" as primaryCategory for breadcrumb clarity when available
        if (existing.primaryCategory === "under-99" && catSlug !== "under-99") {
          existing.primaryCategory = catSlug;
        }
      }
    });
  });

  const products = Array.from(productMap.values());

  // Enrich product details & fix category precedence
  products.forEach((p) => {
    const lower = p.name.toLowerCase();
    p.material = lower.includes("stainless")
      ? "316L Anti-Tarnish Stainless Steel"
      : p.primaryCategory === "jewellery-box" || p.primaryCategory === "gift-box"
        ? "Structured Faux-Leather & Velvet Lining"
        : p.primaryCategory === "hair-accessories"
          ? "Durable Acrylic / Soft Satin Blend"
          : "Skin-Friendly Alloy & Anti-Tarnish Finish";

    const sizeMatch = p.name.match(/size\s*:?\s*(\d+)/i);
    if (sizeMatch) {
      p.sizing = `Standard Size ${sizeMatch[1]}`;
    } else if (lower.includes("non adjustable") || lower.includes("non-adjustable")) {
      p.sizing = "Fixed Non-Adjustable Fit";
    } else if (lower.includes("adjustable") || p.primaryCategory === "rings" || p.primaryCategory === "bracelets" || p.primaryCategory === "bracelets-1") {
      p.sizing = "Adjustable Free Size (Comfort Fit)";
    } else if (p.primaryCategory === "necklaces") {
      p.sizing = "Standard Everyday Chain Length (~45 cm)";
    } else {
      p.sizing = "Standard Everyday Fit";
    }

    p.description = `${p.name} crafted for effortless daily wear and gifting. Lightweight, photogenic finish designed to pair seamlessly with casual or festive outfits.`;
    p.careNote = "Keep dry after wear, avoid direct spray of perfumes/sanitizers, and store in an airtight zip pouch or Eyeconic ring organiser box.";

    if (!p.categories.includes("mens-accessories")) return;
    let subSlug = "mens-neck-pieces";
    if (lower.includes("earring")) {
      subSlug = "mens-earrings";
    } else if (lower.includes("bracelet")) {
      subSlug = "mens-bracelets";
    } else if (lower.includes("ring")) {
      subSlug = "mens-rings";
    }
    p.mensSubcategory = subSlug;
    if (!p.categories.includes(subSlug)) {
      p.categories.push(subSlug);
    }
  });

  const policies = {
    "privacy-policy": {
      title: "Privacy Policy | Eyeconic",
      heading: "Privacy Policy",
      paragraphs: [
        "Eyeconic respects your privacy and collects only the information necessary to fulfill and deliver your jewellery orders accurately.",
        "When you place an order, we collect your Full Name, Email Address, Mobile Number, and Shipping Address (Street, City, State, and 6-digit PIN Code) strictly for dispatch via India Post and order status updates.",
        "Online payments are processed directly through Razorpay's encrypted payment gateway. Eyeconic never stores your UPI PIN, card numbers, CVV, or banking passwords on our servers.",
        "Your cart items and saved wishlist preferences are stored locally in your browser's localStorage for convenience. Order records are securely stored in Supabase with restricted access controls.",
        "We never sell or rent customer details to third parties. For privacy requests, data corrections, or deletion inquiries, please reach out via our Contact & Support page (/contact)."
      ]
    },
    "terms-and-conditions": {
      title: "Terms & Conditions | Eyeconic",
      heading: "Terms & Conditions",
      paragraphs: [
        "By browsing or purchasing from Eyeconic, you agree to these Terms & Conditions. All product prices are listed in Indian Rupees (INR) inclusive of applicable taxes.",
        "Orders are confirmed only after successful online payment verification via Razorpay. In the rare event of a stock discrepancy after payment, our support team will contact you promptly for an alternative or full refund.",
        "Please double-check your mobile number, street address, and 6-digit Indian PIN code before paying, as India Post parcels are dispatched exactly to the submitted details.",
        "All Eyeconic product photography, branding, descriptions, and bundle designs remain the property of Eyeconic and may not be reproduced commercially without permission.",
        "Eyeconic is not liable for indirect postal delays outside reasonable dispatch timelines. Disputes are governed by the laws of India."
      ]
    },
    "refund-policy": {
      title: "Refund, Return & Cancellation Policy | Eyeconic",
      heading: "Refund, Return & Cancellation Policy",
      paragraphs: [
        "All orders are non-refundable and non-returnable unless an item arrives physically damaged or incorrect.",
        "An uncut, continuous 360-degree parcel opening/unboxing video showing the shipping label clearly is mandatory for any damage or missing-item claim.",
        "No opening video = No replacement or refund.",
        "Please submit your claim within 24 hours of India Post delivery via our Contact & Support page (/contact) along with your Order ID and unboxing proof."
      ],
      sections: [
        {
          subheading: "Returned / Unreceived Parcels",
          paragraphs: [
            "If a parcel is returned to us because the recipient was unavailable, did not respond to delivery calls, provided an incorrect PIN/address, or refused acceptance, no refund will be issued.",
            "Such orders can be reshipped once the customer covers the additional India Post reshipment fee."
          ]
        },
        {
          subheading: "Order Cancellation",
          paragraphs: [
            "Because orders enter dispatch preparation quickly, orders cannot be cancelled once payment is confirmed. Please review cart items, ring sizes, and your PIN code carefully before completing payment."
          ]
        }
      ]
    },
    "shipping-policy": {
      title: "Shipping Policy | Eyeconic",
      heading: "Shipping Policy",
      paragraphs: [
        "We offer FREE standard pan-India shipping on all orders — zero hidden delivery charges at checkout.",
        "Orders are quality-checked, packed safely, and dispatched within 2–3 working days from payment confirmation.",
        "We ship nationwide through India Post. Typical delivery takes 5–6 working days after dispatch depending on your PIN code and postal serviceability.",
        "Currently we accept Prepaid Online Payments only (UPI, GPay, PhonePe, Paytm, Cards, and NetBanking via Razorpay). Cash on Delivery (COD) is not available at this time.",
        "You can check your live dispatch and tracking status anytime using the Track Order button in the top header with your Order ID."
      ]
    },
    about: {
      title: "About Eyeconic | Everyday Anti-Tarnish Jewellery",
      heading: "About Eyeconic",
      paragraphs: [
        "Eyeconic was built with one goal: making minimal, statement, and Y2K-inspired everyday jewellery accessible across India starting at just ₹45.",
        "From adjustable promise rings and tulip bracelets to men's stainless steel chains and curated 3-piece gifting bundles, every piece is handpicked and quality-checked before dispatch.",
        "We ship pan-India via India Post with secure server-verified Razorpay checkout and responsive post-order support via our Contact page (/contact)."
      ]
    },
    faq: {
      title: "FAQs | Eyeconic Support",
      heading: "Frequently Asked Questions",
      paragraphs: [
        "Find quick answers below. Still need help? Reach our support team anytime on the Contact & Support page (/contact)."
      ],
      sections: [
        {
          subheading: "How long does delivery take & what are shipping charges?",
          paragraphs: [
            "Shipping is 100% FREE across India. Orders are dispatched within 2–3 working days and typically arrive in 5–6 working days via India Post."
          ]
        },
        {
          subheading: "Are rings adjustable?",
          paragraphs: [
            "Most promise and tulip rings feature an adjustable free-size band unless a specific size (such as Size 7, 17, 19, or 20) or non-adjustable note is mentioned on the product page."
          ]
        },
        {
          subheading: "How do direct checkout discounts & bundle offers work?",
          paragraphs: [
            "Orders above ₹499 automatically receive 10% OFF (EYE10), and orders above ₹799 automatically receive 15% OFF (EYE15). Curated 3-piece bundles also unlock a 10% bundle discount automatically in your cart!"
          ]
        },
        {
          subheading: "Is Cash on Delivery (COD) available?",
          paragraphs: [
            "No, we currently support secure prepaid online payments via Razorpay (UPI, Cards, NetBanking, and Wallets)."
          ]
        }
      ]
    }
  };

  return {
    brandName: "Eyeconic",
    navItems,
    bundleVibes,
    categories,
    mensCollectionCategory,
    mensSubcategories,
    products,
    policies
  };
})();

if (typeof window !== "undefined") {
  window.EYECONIC_DATA = EYECONIC_DATA;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = EYECONIC_DATA;
}
