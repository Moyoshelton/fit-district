
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const brands = [
  {
    id: "brand-one",
    name: "BRAND ONE",
    initials: "B1",
    description: "Everyday pieces. Different energy.",
    products: [
      { name: "Essential Tee", price: "$25", image: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=1000&q=85" },
      { name: "Street Sneakers", price: "$65", image: "https://images.unsplash.com/photo-1522897355400-c4fdec73d979?auto=format&fit=crop&fm=jpg&q=85&w=1200" },
      { name: "Everyday Bag", price: "$32", image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=1000&q=85" },
      { name: "Relaxed Streetwear", price: "$42", image: "https://images.unsplash.com/photo-1523398002811-999ca8dec234?w=1000&q=85" },
      { name: "Weekend Fit", price: "$48", image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1000&q=85" },
      { name: "Everyday Layers", price: "$36", image: "https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=1000&q=85" },
    ],
  },
  {
    id: "brand-two",
    name: "BRAND TWO",
    initials: "B2",
    description: "New looks. No rules.",
    products: [
      { name: "Classic Sneakers", price: "$65", image: "https://images.unsplash.com/photo-1771919383240-d0a30993fc38?auto=format&fit=crop&fm=jpg&q=85&w=1200" },
      { name: "Minimal Tee", price: "$28", image: "https://images.unsplash.com/photo-1698961854563-ba2ad6e17dc5?auto=format&fit=crop&fm=jpg&q=85&w=1200" },
      { name: "Crossbody Bag", price: "$38", image: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=1000&q=85" },
      { name: "Casual Outfit", price: "$45", image: "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=1000&q=85" },
      { name: "Graphic Streetwear", price: "$34", image: "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=1000&q=85" },
      { name: "Daily Essentials", price: "$30", image: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=1000&q=85" },
    ],
  },
  {
    id: "brand-three",
    name: "BRAND THREE",
    initials: "B3",
    description: "Made to stand apart.",
    products: [
      { name: "Streetwear Collection", price: "$38", image: "https://images.unsplash.com/photo-1523398002811-999ca8dec234?w=1000&q=85" },
      { name: "Everyday Trainers", price: "$58", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1000&q=85" },
      { name: "Essential Accessories", price: "$22", image: "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=1000&q=85" },
      { name: "Modern Layers", price: "$44", image: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=1000&q=85" },
      { name: "Weekend Street Fit", price: "$52", image: "https://images.unsplash.com/photo-1509631179647-0177331693ae?w=1000&q=85" },
      { name: "Statement Look", price: "$40", image: "https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?w=1000&q=85" },
    ],
  },
  {
    id: "brand-four",
    name: "BRAND FOUR",
    initials: "B4",
    description: "Your next favourite fit.",
    products: [
      { name: "Daily Essentials", price: "$30", image: "https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=1000&q=85" },
      { name: "Classic Footwear", price: "$55", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1000&q=85" },
      { name: "Carry All", price: "$35", image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=1000&q=85" },
      { name: "Urban Collection", price: "$46", image: "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=1000&q=85" },
      { name: "Fresh Fit", price: "$39", image: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=1000&q=85" },
      { name: "Layered Look", price: "$43", image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1000&q=85" },
    ],
  },
];

const campaigns = [
  {
    label: "FEATURED BRAND",
    name: "BRAND ONE",
    headline: "YOUR STYLE.\nYOUR RULES.",
    sub: "Discover the latest collection.",
    theme: "bg-black text-white",
    decoration: "01",
  },
  {
    label: "NEW COLLECTION",
    name: "BRAND TWO",
    headline: "FRESH FITS.\nNEW ENERGY.",
    sub: "Explore what's new.",
    theme: "bg-neutral-100 text-black",
    decoration: "02",
  },
  {
    label: "BRAND SPOTLIGHT",
    name: "BRAND THREE",
    headline: "STAND OUT.\nBE YOURSELF.",
    sub: "Meet the independent brands.",
    theme: "bg-neutral-800 text-white",
    decoration: "03",
  },
];

const products = [
  {
    id: 1,
    name: "Everyday Essentials",
    seller: "BRAND ONE",
    category: "Clothing",
    type: "PRODUCT",
    price: "$25.00",
    image:
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=700&q=85",
  },
  {
    id: 2,
    name: "The Weekend Look",
    seller: "CREATOR COLLECTION",
    category: "Outfits",
    type: "OUTFIT",
    price: "VIEW LOOK",
    image:
      "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=700&q=85",
  },
  {
    id: 3,
    name: "Everyday Sneakers",
    seller: "BRAND TWO",
    category: "Shoes",
    type: "PRODUCT",
    price: "$65.00",
    image:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=700&q=85",
  },
  {
    id: 4,
    name: "The Essential Bag",
    seller: "BRAND THREE",
    category: "Accessories",
    type: "PRODUCT",
    price: "$32.00",
    image:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=700&q=85",
  },
  {
    id: 5,
    name: "Casual Collection",
    seller: "CREATOR COLLECTION",
    category: "Outfits",
    type: "OUTFIT",
    price: "VIEW LOOK",
    image:
      "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=700&q=85",
  },
  {
    id: 6,
    name: "Classic Streetwear",
    seller: "BRAND FOUR",
    category: "Clothing",
    type: "PRODUCT",
    price: "$38.00",
    image:
      "https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=700&q=85",
  },
];

const categories = [
  "Everything",
  "Outfits",
  "Clothing",
  "Shoes",
  "Accessories",
];

function BrandLogo() {
  return (
    <a
      href="#home"
      aria-label="FIT DISTRICT home"
      className="group inline-flex items-center gap-1"
    >
      <span className="relative px-3 py-2">
        <span className="absolute left-0 top-0 h-3 w-3 border-l-[3px] border-t-[3px] border-black" />
        <span className="absolute right-0 top-0 h-3 w-3 border-r-[3px] border-t-[3px] border-black" />
        <span className="absolute bottom-0 left-0 h-3 w-3 border-b-[3px] border-l-[3px] border-black" />
        <span className="absolute bottom-0 right-0 h-3 w-3 border-b-[3px] border-r-[3px] border-black" />
        <span className="whitespace-nowrap text-[17px] font-black tracking-[-1.2px] sm:text-xl">
          FIT DISTRICT
        </span>
      </span>
    </a>
  );
}


function shuffleProducts<T,>(items: T[]) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function pickBrandPreviewPair(brandId: string, itemCount: number, decks: { current: Record<string, number[]> }) {
  if (itemCount < 2) return [0, 0];
  let deck = decks.current[brandId] || [];
  if (deck.length < 2) {
    deck = Array.from({ length: itemCount }, (_, index) => index);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  const pair = deck.slice(0, 2);
  decks.current[brandId] = deck.slice(2);
  return pair;
}

function BrandExperience() {
  const [activeBrand, setActiveBrand] = useState(0);
  const [activeProduct, setActiveProduct] = useState(0);
  const [previewPair, setPreviewPair] = useState([0, 1]);
  const rotationDecks = useRef<Record<string, number[]>>({});
  const previousBrandPairs = useRef<Record<string, string>>({});
  const [userPaused, setUserPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const paused = userPaused || isHovered || !pageVisible;
  const [showProducts, setShowProducts] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const brand = brands[activeBrand];
  const product = brand.products[previewPair[activeProduct] ?? 0];

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState === "visible");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    const picker = pickerRef.current;
    if (!picker) return;
    const active = picker.querySelector<HTMLElement>("[aria-selected='true']");
    if (!active) return;

    // Centre the selected brand inside the horizontal strip itself.
    // scrollIntoView can move the page instead of the carousel on mobile.
    const pickerRect = picker.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const activeLeftInStrip = picker.scrollLeft + activeRect.left - pickerRect.left;
    const targetLeft = activeLeftInStrip - (picker.clientWidth - active.offsetWidth) / 2;
    picker.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [activeBrand]);

  useEffect(() => {
    setActiveProduct(0);
    const nextPair = pickBrandPreviewPair(brand.id, brand.products.length, rotationDecks);
    const key = nextPair.join(":");
    const previous = previousBrandPairs.current[brand.id];
    if (key === previous && brand.products.length > 2) {
      rotationDecks.current[brand.id] = [];
      const reshuffled = pickBrandPreviewPair(brand.id, brand.products.length, rotationDecks);
      nextPair.splice(0, nextPair.length, ...reshuffled);
    }
    previousBrandPairs.current[brand.id] = nextPair.join(":");
    setPreviewPair(nextPair);
    setShowProducts(false);
    const reveal = window.setTimeout(() => setShowProducts(true), 3000);
    return () => window.clearTimeout(reveal);
  }, [activeBrand, brand.id, brand.products.length]);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      // Progress through the directory in its natural left-to-right order.
      setActiveBrand((current) => (current + 1) % brands.length);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    if (paused || !showProducts) return;
    const timer = window.setInterval(() => {
      setActiveProduct((current) => (current + 1) % 2);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [activeBrand, paused, showProducts, brand.products.length]);

  useEffect(() => {
    if (!showProducts) return;
    const next = brand.products[previewPair[(activeProduct + 1) % 2] ?? 0];
    const preloadImage = new window.Image();
    preloadImage.decoding = "async";
    preloadImage.src = next.image;
  }, [activeBrand, activeProduct, brand.products, previewPair, showProducts]);



  const chooseBrand = (index: number) => {
    setActiveBrand(index);
    setUserPaused(true);
  };

  const changeProduct = (direction: number) => {
    setActiveProduct((current) => (current + direction + 2) % 2);
  };

  return (
    <section id="brands" className="brand-experience bg-white" onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
      <div className="brand-picker-wrap">
        <div className="brand-picker-heading">
          <span>THE DISTRICT DIRECTORY</span>
          <span>MEET THE BRANDS</span>
        </div>
        <div className="brand-picker" ref={pickerRef} role="tablist" aria-label="Choose a brand">
          {brands.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeBrand === index}
              onClick={() => chooseBrand(index)}
              className={`brand-picker-item ${activeBrand === index ? "is-active" : ""}`}
            >
              <span className="brand-picker-mark">{item.initials}</span>
              <span className="brand-picker-name">{item.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={`brand-feature ${showProducts ? "is-revealed" : "is-intro"}`}>
        <div className="brand-feature-copy">
          <p className="brand-feature-eyebrow">BRAND SPOTLIGHT · {String(activeBrand + 1).padStart(2, "0")}</p>
          <div key={brand.id} className="brand-feature-identity">
            <span className="brand-feature-monogram">{brand.initials}</span>
            <div>
              <h2>{brand.name}</h2>
              <p>{brand.description}</p>
            </div>
          </div>
          <div className="brand-feature-product-copy" aria-live="polite">
            <span>IN THE SPOTLIGHT</span>
            {showProducts ? <><h3 key={`${brand.id}-${product.name}`}>{product.name}</h3><strong>{product.price}</strong></> : <p className="brand-feature-loading">THE BRAND. THE IDENTITY. THE COLLECTION.</p>}
          </div>
          <div className="brand-feature-controls">
            <button type="button" onClick={() => changeProduct(-1)} aria-label="Previous product" disabled={!showProducts}>←</button>
            <div className="brand-feature-dots" aria-label={`Preview image ${activeProduct + 1} of 2`}>
              {previewPair.map((productIndex, index) => (
                <button key={brand.products[productIndex]?.name ?? index} type="button" onClick={() => setActiveProduct(index)} aria-label={`Show ${brand.products[productIndex]?.name ?? "preview"}`} aria-current={activeProduct === index ? "true" : undefined} className={activeProduct === index ? "is-active" : ""} disabled={!showProducts} />
              ))}
            </div>
            <button type="button" onClick={() => changeProduct(1)} aria-label="Next product" disabled={!showProducts}>→</button>
            <button type="button" className="brand-feature-play" onClick={() => setUserPaused((value) => !value)}>{paused ? "PLAY" : "PAUSE"}</button>
          </div>
          <p className="brand-feature-count">{String(activeProduct + 1).padStart(2, "0")} / 02</p>
        </div>
        <div className="brand-feature-visual">
          <div className="brand-feature-image-frame">
            {showProducts ? <img key={product.image} src={product.image} alt={product.name} decoding="async" fetchPriority="high" /> : <div key={brand.id} className="brand-feature-brand-card"><span>{brand.initials}</span><strong>{brand.name}</strong><small>{brand.description}</small></div>}
            {showProducts && <><span className="brand-feature-image-label">THE LATEST FROM {brand.name}</span><span className="brand-feature-image-index">{String(activeProduct + 1).padStart(2, "0")}</span></>}
          </div>
          {showProducts && <div className="brand-feature-under-image"><span>{product.name}</span><span>{product.price}</span></div>}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("Everything");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [liveProducts, setLiveProducts] = useState<any[]>([]);
  const [bag, setBag] = useState<any[]>([]);

  useEffect(() => {
    try { setBag(JSON.parse(window.localStorage.getItem("fit-district-bag") || "[]")); } catch { setBag([]); }
  }, []);

  const addToBag = (product: any) => {
    const next = [...bag];
    const found = next.find((item) => item.id === product.id);
    if (found) found.quantity += 1;
    else next.push({ ...product, quantity: 1 });
    setBag(next);
    window.localStorage.setItem("fit-district-bag", JSON.stringify(next));
  };

  const removeFromBag = (id: string | number) => {
    const next = bag.filter((item) => item.id !== id);
    setBag(next);
    window.localStorage.setItem("fit-district-bag", JSON.stringify(next));
  };

  const bagCount = bag.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const loadLiveProducts = async () => {
      try {
        const { createClient } = await import("../lib/supabase/client");
        const supabase = createClient();
        const { data, error } = await supabase
          .from("products")
          .select("id,name,description,price_cents,brand_name,seller_stores!inner(name,status),product_images(image_url,is_primary,display_order),categories(name)")
          .eq("status", "published")
          .eq("seller_stores.status", "approved")
          .order("created_at", { ascending: false })
          .limit(48);
        if (error) throw error;
        const mapped = (data || []).map((row: any) => {
          const store = Array.isArray(row.seller_stores) ? row.seller_stores[0] : row.seller_stores;
          const images = [...(row.product_images || [])].sort((a: any,b: any) => Number(b.is_primary)-Number(a.is_primary) || a.display_order-b.display_order);
          const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
          return { id: row.id, name: row.name, seller: store?.name || row.brand_name || "LOCAL BRAND", category: category?.name || "Clothing", type: "PRODUCT", price: `${(row.price_cents / 100).toFixed(2)}`, image: images[0]?.image_url || "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=700&q=85", description: row.description };
        });
        setLiveProducts(mapped);
      } catch (error) { console.error("Could not load live catalogue", error); }
    };
    void loadLiveProducts();
  }, []);

  const catalogProducts = liveProducts.length ? liveProducts : products;
  const filteredProducts = useMemo(() => {
    return catalogProducts.filter((product) => {
      const matchesCategory =
        activeCategory === "Everything" ||
        product.category === activeCategory;

      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.seller.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query);

      const matchesBrand = !selectedBrand || product.seller === selectedBrand;
      return matchesCategory && matchesSearch && matchesBrand;
    });
  }, [activeCategory, search, selectedBrand, liveProducts]);

  return (
    <main id="home" className="min-h-screen overflow-hidden bg-white text-black">
      {/* TOP ANNOUNCEMENT */}
      <div className="bg-black px-4 py-2 text-center text-[9px] font-semibold uppercase tracking-[0.18em] text-white sm:text-[10px]">
        Discover. Explore. Find your fit.
      </div>

      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-neutral-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-[1500px] items-center justify-between px-4 sm:px-7 lg:px-12">
          <BrandLogo />

          <nav className="hidden items-center gap-8 text-[10px] font-bold uppercase tracking-[0.16em] md:flex">
            <a href="#brands" className="transition hover:opacity-50">
              Brands
            </a>
            <a href="/creator" className="transition hover:opacity-50">Creators</a>
            <a href="#discover" className="transition hover:opacity-50">
              Discover
            </a>
            <a href="#shop" className="transition hover:opacity-50">
              Shop
            </a>
          </nav>

          <div className="flex items-center gap-4 sm:gap-5">
            <a href="#discover" aria-label="Search">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m16 16 4 4" />
              </svg>
            </a>

            <a href="/login" aria-label="Account">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
              </svg>
            </a>

            <a href="#bag" aria-label={`Shopping bag, ${bagCount} items`} className="relative">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path d="M5 8h14l1 13H4L5 8Z" />
                <path d="M9 9V6a3 3 0 0 1 6 0v3" />
              </svg>
              {bagCount > 0 && <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[8px] font-bold text-white">{bagCount}</span>}
            </a>

            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center md:hidden"
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <span className="text-2xl">{menuOpen ? "×" : "☰"}</span>
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="border-t border-neutral-200 bg-white px-5 py-5 md:hidden">
            <div className="flex flex-col gap-5 text-xs font-bold uppercase tracking-widest">
              <a href="#brands" onClick={() => setMenuOpen(false)}>
                Brands
              </a>
              <a href="/creator" onClick={() => setMenuOpen(false)}>Creators</a>
              <a href="#discover" onClick={() => setMenuOpen(false)}>
                Discover
              </a>
              <a href="/seller" onClick={() => setMenuOpen(false)}>
                Shop
              </a>
            </div>
          </nav>
        )}
      </header>

      {/* BRAND LOGO CAROUSEL — DIRECTLY UNDER HEADER */}
      <BrandExperience />

      {/* INTRODUCTION */}
      <section className="mx-auto max-w-[1500px] px-4 pb-7 pt-9 sm:px-7 sm:pt-12 lg:px-12 lg:pt-16">
        <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.22em] text-neutral-500 sm:text-[10px]">
          DISCOVER YOUR STYLE
        </p>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <h1 className="max-w-4xl text-[clamp(2.2rem,5.2vw,4.8rem)] font-black uppercase leading-[0.92] tracking-[-0.065em]">
  FIND YOUR FIT.
  <br />
  MAKE IT YOURS.
</h1>

          <p className="max-w-[210px] text-xs leading-5 text-neutral-500 sm:text-right">
            Discover brands, fresh styles and independent fashion.
          </p>
        </div>
      </section>

      {/* BRAND CAMPAIGNS */}
      <section className="mx-auto max-w-[1500px] px-4 pb-12 sm:px-7 lg:px-12">
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-neutral-500">
            ON THE DISTRICT
          </p>
          <p className="text-[9px] text-neutral-400">01 — 03</p>
        </div>

        <div className="grid gap-3 md:grid-cols-[1.65fr_1fr]">
          <a
            href="#brands"
            className="group relative flex min-h-[330px] overflow-hidden bg-black text-white sm:min-h-[440px] md:min-h-[520px]"
          >
            <div className="absolute -right-10 top-10 h-64 w-64 rounded-full border border-white/20 transition duration-700 group-hover:scale-125 sm:h-96 sm:w-96" />
            <div className="absolute -right-3 top-24 h-48 w-48 rounded-full border border-white/15 sm:h-72 sm:w-72" />
            <div className="absolute bottom-0 right-0 select-none text-[150px] font-black leading-none tracking-tighter text-white/[0.06] sm:text-[230px]">
              01
            </div>

            <div className="relative z-10 flex w-full flex-col justify-between p-6 sm:p-9">
              <div>
                <span className="inline-block border border-white/50 px-3 py-2 text-[8px] font-bold uppercase tracking-[0.17em]">
                  FEATURED BRAND
                </span>
              </div>

              <div>
                <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
                  BRAND ONE
                </p>
                <h2 className="max-w-xl text-5xl font-black uppercase leading-[0.86] tracking-[-0.07em] sm:text-7xl">
                  YOUR STYLE.
                  <br />
                  YOUR RULES.
                </h2>
                <p className="mt-4 text-xs text-white/65">
                  Discover the latest collection.
                </p>
                <span className="mt-7 inline-flex border-b border-white pb-2 text-[9px] font-bold uppercase tracking-[0.17em]">
                  Explore brand <span className="ml-4 text-base">→</span>
                </span>
              </div>
            </div>
          </a>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
            {campaigns.slice(1).map((campaign) => (
              <a
                href="#brands"
                key={campaign.decoration}
                className={`group relative flex min-h-[210px] overflow-hidden ${campaign.theme} sm:min-h-[250px] md:min-h-0`}
              >
                <div className="absolute -right-7 -top-8 h-40 w-40 rounded-full border border-current/20 transition duration-700 group-hover:scale-125 sm:h-56 sm:w-56" />
                <div className="absolute bottom-0 right-2 text-[100px] font-black leading-none tracking-tighter opacity-[0.06] sm:text-[150px]">
                  {campaign.decoration}
                </div>

                <div className="relative z-10 flex w-full flex-col justify-between p-4 sm:p-7">
                  <span className="text-[7px] font-bold uppercase tracking-[0.16em] sm:text-[9px]">
                    {campaign.label}
                  </span>
                  <div>
                    <p className="mb-2 text-[8px] font-bold uppercase tracking-widest opacity-60">
                      {campaign.name}
                    </p>
                    <h3 className="whitespace-pre-line text-xl font-black uppercase leading-[0.9] tracking-[-0.06em] sm:text-3xl">
                      {campaign.headline}
                    </h3>
                    <p className="mt-3 text-[9px] opacity-65">
                      {campaign.sub}
                    </p>
                    <span className="mt-3 inline-block text-xs">↗</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>

        <p className="mt-3 text-[9px] text-neutral-400">
          Campaign graphics are temporary placeholders for participating
          brands&apos; real advertising.
        </p>
      </section>

      {/* DISCOVERY */}
      <section
        id="discover"
        className="mx-auto max-w-[1500px] px-4 py-12 sm:px-7 sm:py-16 lg:px-12"
      >
        <div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-neutral-500">
              A LITTLE INSPIRATION
            </p>
            <h2 className="text-3xl font-black uppercase tracking-[-0.065em] sm:text-5xl">
              FIND SOMETHING YOU LIKE.
            </h2>
          </div>

          <div className="flex w-full items-center gap-3 border-b border-black pb-2 sm:max-w-[270px]">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products, styles, brands..."
              aria-label="Search products and outfits"
              className="w-full bg-transparent text-xs outline-none placeholder:text-neutral-400"
            />
          </div>
        </div>

        <div className="mb-7 flex snap-x gap-2 overflow-x-auto pb-2">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`shrink-0 rounded-full border px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider transition ${
                activeCategory === category
                  ? "border-black bg-black text-white"
                  : "border-neutral-300 bg-white hover:border-black"
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="mb-3 flex items-center justify-between"><p className="text-[9px] font-bold uppercase tracking-widest text-neutral-400">{liveProducts.length ? "LIVE FROM APPROVED STORES" : "DEMO PICKS · SAMPLE CATALOGUE"}</p><a href="/sell" className="text-[9px] font-bold uppercase tracking-widest underline">Sell with us</a></div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
          {filteredProducts.map((product) => (
            <article key={product.id} className="group min-w-0">
              <div className="block">
                <div className="relative aspect-[3/4] overflow-hidden bg-neutral-100">
                  <img
                    src={product.image}
                    alt={product.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                  <span className="absolute left-2 top-2 bg-white px-2 py-1.5 text-[7px] font-bold uppercase tracking-widest sm:left-3 sm:top-3 sm:text-[8px]">
                    {product.type}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2 pt-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[11px] font-bold sm:text-sm">
                      {product.name}
                    </h3>
                    <p className="mt-1 truncate text-[8px] uppercase tracking-wider text-neutral-500 sm:text-[9px]">
                      {product.seller}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold sm:text-xs">
                    {product.price}
                  </span>
                </div>
              </div>
                <button type="button" onClick={() => addToBag(product)} className="mt-3 w-full border border-black px-3 py-3 text-[8px] font-bold uppercase tracking-widest transition hover:bg-black hover:text-white">Add to bag</button>
            </article>
          ))}
        </div>

        {filteredProducts.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-sm font-bold">Nothing found just yet.</p>
            <p className="mt-2 text-xs text-neutral-500">
              Try another search or category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setActiveCategory("Everything");
                setSelectedBrand(null);
              }}
              className="mt-4 text-[10px] font-bold uppercase underline underline-offset-4"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* BAG */}
      <section id="bag" className="mx-auto max-w-[1500px] px-4 py-12 sm:px-7 lg:px-12">
        <div className="flex items-end justify-between border-b border-black pb-3">
          <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">YOUR PICKS</p><h2 className="mt-1 text-2xl font-black uppercase">THE BAG ({bagCount})</h2></div>
          {bag.length>0 && <button onClick={()=>{setBag([]);window.localStorage.removeItem("fit-district-bag");}} className="text-[9px] font-bold uppercase underline">Clear bag</button>}
        </div>
        {bag.length===0 ? <p className="py-8 text-sm text-neutral-500">Your bag is waiting for something good.</p> : <div className="mt-5 space-y-4">
          {bag.map(item=><div key={item.id} className="flex items-center gap-4 border-b border-neutral-200 pb-4">
            <img src={item.image} alt="" className="h-20 w-16 object-cover bg-neutral-100"/>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{item.name}</p><p className="mt-1 text-[9px] uppercase text-neutral-500">{item.seller} · Qty {item.quantity}</p><p className="mt-1 text-xs font-bold">{item.price}</p></div>
            <button onClick={()=>removeFromBag(item.id)} className="text-[9px] font-bold uppercase underline">Remove</button>
          </div>)}
          <p className="text-[9px] leading-5 text-neutral-500">Demo bag only. Live payment and order placement will be enabled after a Zimbabwe-compatible payment provider is connected.</p>
          <a href="/login?next=/checkout" className="inline-flex bg-black px-6 py-4 text-[9px] font-bold uppercase tracking-widest text-white">Continue</a>
        </div>}
      </section>

      {/* SHOPPING CTA */}
      <section
        id="shop"
        className="bg-black px-5 py-16 text-center text-white sm:py-24"
      >
        <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.22em] text-white/50">
          YOUR STYLE STARTS HERE
        </p>
        <h2 className="text-4xl font-black uppercase leading-[0.9] tracking-[-0.07em] sm:text-6xl">
          FIND THE PIECES.
          <br />
          OWN THE LOOK.
        </h2>
        <a
          href="#discover"
          className="mt-7 inline-flex bg-white px-7 py-4 text-[9px] font-bold uppercase tracking-[0.17em] text-black transition hover:bg-neutral-200"
        >
          Explore the district →
        </a>
      </section>

      {/* FOOTER */}
      <footer className="bg-white px-5 py-9 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <BrandLogo />
            <p className="mt-3 text-[9px] uppercase tracking-[0.15em] text-neutral-500">
              Independent fashion. Your way.
            </p>
          </div>

          <div className="flex flex-wrap gap-5 text-[9px] font-bold uppercase tracking-widest">
            <a href="#brands">Brands</a>
            <a href="#discover">Discover</a>
            <a href="#shop">Shop</a>
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-[1500px] border-t border-neutral-200 pt-5 text-[8px] uppercase tracking-widest text-neutral-400">
          © 2026 FIT DISTRICT
        </div>
      </footer>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-neutral-200 bg-white/95 py-2 backdrop-blur-md md:hidden">
        {[
          { label: "Home", href: "#home", icon: "⌂" },
          { label: "Brands", href: "#brands", icon: "◇" },
          { label: "Discover", href: "#discover", icon: "⌕" },
          { label: "Shop", href: "#shop", icon: "□" },
        ].map((item) => (
          <a
            key={item.label}
            href={item.href}
            className="flex flex-col items-center gap-0.5 py-1 text-black"
          >
            <span className="text-xl leading-6">{item.icon}</span>
            <span className="text-[8px] font-bold uppercase tracking-wider">
              {item.label}
            </span>
          </a>
        ))}
      </nav>

      <div className="h-14 md:hidden" />
    </main>
  );
}
