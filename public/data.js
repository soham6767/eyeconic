const EYECONIC_DATA = (() => {
  const CDN_BASE = "https://cdn.xpress.site/6a05cec8e6a230b809cfbbda/";

  // 9 mandatory core categories stored in Supabase public.products.primary_category
  const coreCategories = [
    {
      slug: "rings",
      name: "Rings",
      subtitle: "Adjustable promise rings, tulip rings & statement styles",
      image: CDN_BASE + "6a068e4acf23dc0548027f1a"
    },
    {
      slug: "necklace",
      name: "Necklace",
      subtitle: "Delicate chains, layered necklaces & promise pieces",
      image: CDN_BASE + "6a068ebbcf23dc0548027f1f"
    },
    {
      slug: "pendant",
      name: "Pendant",
      subtitle: "Minimalist, Y2K & cross pendants crafted for everyday shine",
      image: CDN_BASE + "6b0ad28aceb2e44458dffa0e"
    },
    {
      slug: "charms",
      name: "Charms",
      subtitle: "Bag charms, claw clips, organiser boxes & curated keepsakes",
      image: CDN_BASE + "6ad0bf29c4aef003f1bc60d3"
    },
    {
      slug: "ear-rings",
      name: "Earrings",
      subtitle: "Dainty hoops, classic studs & statement earrings",
      image: CDN_BASE + "6a068f25cf23dc0548027f21"
    },
    {
      slug: "bracelets",
      name: "Bracelets",
      subtitle: "Tulip bracelets, tennis chains, anklets, bangles & steel cuffs",
      image: CDN_BASE + "6a0e9f94246270f64eceff2d"
    },
    {
      slug: "nose-ring",
      name: "Nose Rings",
      subtitle: "Minimalist stainless steel nose rings & piercings",
      image: CDN_BASE + "6a5e02cb7e07639d2a8d820a"
    },
    {
      slug: "waist-chain",
      name: "Waist Chains",
      subtitle: "Sleek stainless steel snake & layered waist chains",
      image: CDN_BASE + "6a575eaee20a515271fd525a"
    },
    {
      slug: "hamper",
      name: "Hampers",
      subtitle: "Curated multi-piece stainless steel jewellery gift hampers",
      image: CDN_BASE + "6a60558e7db84e638708c216"
    }
  ];

  // Official storefront themes (20 total) for filtering, admin tagging & recommendation scoring
  const themes = [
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
  ];

  // Extra collections & specialty sub-collections preserved via extra_categories
  const extraCollections = [
    {
      slug: "bestsellers",
      name: "Best Selling",
      subtitle: "Customer-favorite rings, necklaces, bracelets & men's picks from Eyeconic",
      image: CDN_BASE + "6affdb971d24408c921dfed0"
    },
    {
      slug: "under-199",
      name: "Under ₹199",
      subtitle: "Everyday steals priced ₹199 & under",
      image: CDN_BASE + "6b0e746718f832d44fc92575"
    },
    {
      slug: "tulip-bracelets",
      name: "Tulip Bracelets",
      subtitle: "Delicate tulip bracelets for everyday elegance",
      image: CDN_BASE + "6a05d19fcf23dc05480278eb"
    },
    {
      slug: "anklets",
      name: "Anklets",
      subtitle: "Anti-tarnish stainless steel anklet pairs",
      image: CDN_BASE + "6a35388e4d85613be0fbe06b"
    },
    {
      slug: "hair-accessories",
      name: "Hair Accessories",
      subtitle: "Claw clips, Korean scrunchies & hair clips",
      image: CDN_BASE + "6a3cc70c85193beb9991e5ae"
    },
    {
      slug: "gift-box",
      name: "Gift Box",
      subtitle: "Ring boxes & mini gift hamper boxes",
      image: CDN_BASE + "6a21b09546b03bc94ca5b6e6"
    },
    {
      slug: "bangles",
      name: "Bangles",
      subtitle: "Charm bangles & resin bangle sets",
      image: CDN_BASE + "6a0e9fc7b5277638b2f1276f"
    },
    {
      slug: "jewellery-box",
      name: "Jewellery Box",
      subtitle: "Travel ring & jewellery organiser boxes",
      image: CDN_BASE + "6a0d7b584d52b65e69a45aa7"
    },
    {
      slug: "bag-charm-keychain",
      name: "Bag Charm & Keychain",
      subtitle: "Playful Y2K bag charms & keychains",
      image: CDN_BASE + "6ad0bf29c4aef003f1bc60d3"
    },
    {
      slug: "arm-cuff",
      name: "Arm Cuff",
      subtitle: "Sculpted statement arm cuffs",
      image: CDN_BASE + "6b07c51b7ed9164f7e7ed315"
    }
  ];

  const categories = [
    ...coreCategories,
    extraCollections.find((c) => c.slug === "under-199"),
    extraCollections.find((c) => c.slug === "tulip-bracelets"),
    extraCollections.find((c) => c.slug === "anklets"),
    extraCollections.find((c) => c.slug === "jewellery-box"),
    extraCollections.find((c) => c.slug === "bangles"),
    extraCollections.find((c) => c.slug === "hair-accessories")
  ].filter(Boolean);

  const mensCollectionCategory = {
    slug: "mens-accessories",
    audience: "men",
    name: "Men's Collection",
    subtitle: "Minimalist rings, chains, pendants & bracelets crafted for men (includes Unisex)",
    image: CDN_BASE + "6aec1ab3ee9459daeccf333d"
  };

  const womensCollectionCategory = {
    slug: "womens-collection",
    audience: "women",
    name: "Women's Collection",
    subtitle: "Delicate rings, tulip bracelets, earrings & necklaces for women (includes Unisex)",
    image: CDN_BASE + "6a068ebbcf23dc0548027f1f"
  };

  const mensSubcategories = [
    {
      slug: "mens-bracelets",
      primaryCategory: "bracelets",
      audience: "men",
      name: "Bracelets",
      fullName: "Men's Bracelets",
      subtitle: "Stainless steel chains & beaded wristwear for men",
      image: CDN_BASE + "6aec1ab3ee9459daeccf333d"
    },
    {
      slug: "mens-rings",
      primaryCategory: "rings",
      audience: "men",
      name: "Rings",
      fullName: "Men's Rings",
      subtitle: "Statement, promise & Y2K rings for men",
      image: CDN_BASE + "6b0e746718f832d44fc92575"
    },
    {
      slug: "mens-earrings",
      primaryCategory: "ear-rings",
      audience: "men",
      name: "Earrings",
      fullName: "Men's Earrings",
      subtitle: "Minimalist studs & cross earrings for men",
      image: CDN_BASE + "6ab926815b139d364396fb35"
    },
    {
      slug: "mens-neck-pieces",
      primaryCategory: "pendant",
      audience: "men",
      name: "Pendants & Chains",
      fullName: "Men's Pendants & Chains",
      subtitle: "Silver chains, layered necklaces & bold pendants",
      image: CDN_BASE + "6b0ad28aceb2e44458dffa0e"
    }
  ];

  // Navbar driven by the 9 core categories plus Best Selling and Men/Women audience views
  const navItems = [
    { key: "home", label: "Home", href: "/" },
    { key: "bestsellers", label: "Best Selling", href: "/products?category=bestsellers" },
    { key: "rings", label: "Rings", href: "/products?category=rings" },
    { key: "necklace", label: "Necklace", href: "/products?category=necklace" },
    { key: "pendant", label: "Pendant", href: "/products?category=pendant" },
    { key: "charms", label: "Charms", href: "/products?category=charms" },
    { key: "ear-rings", label: "Earrings", href: "/products?category=ear-rings" },
    { key: "bracelets", label: "Bracelets", href: "/products?category=bracelets" },
    { key: "nose-ring", label: "Nose Rings", href: "/products?category=nose-ring" },
    { key: "waist-chain", label: "Waist Chains", href: "/products?category=waist-chain" },
    { key: "hamper", label: "Hampers", href: "/products?category=hamper" },
    { key: "women", label: "Women", href: "/products?audience=women" },
    { key: "men", label: "Men", href: "/products?audience=men" }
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
      id: "under199",
      label: "Under ₹199 Steals",
      slugs: ["rhinestone-bracelet-pink-stone", "y2k-bow-earring", "angel-heart-y2k-pendant"]
    },
    {
      id: "party",
      label: "Party Sparkle",
      slugs: ["honeybee-promise-necklace", "pink-teardrop-dainty-hanging-hoop", "rhinestone-bracelet-white-stone"]
    }
  ];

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
    coreCategories,
    extraCollections,
    themes,
    categories,
    mensCollectionCategory,
    womensCollectionCategory,
    mensSubcategories,
    products: [],
    policies
  };
})();

if (typeof window !== "undefined") {
  window.EYECONIC_DATA = EYECONIC_DATA;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = EYECONIC_DATA;
}
