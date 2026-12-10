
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
      { name: "Street Sneakers", price: "$65", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1000&q=85" },
      { name: "Everyday Bag", price: "$32", image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=1000&q=85" },
    ],
  },
  {
    id: "brand-two",
    name: "BRAND TWO",
    initials: "B2",
    description: "New looks. No rules.",
    products: [
      { name: "Classic Sneakers", price: "$65", image: "https://images.unsplash.com/photo-1495555961986-6d4c1ecb7be3?w=1000&q=85" },
      { name: "Minimal Tee", price: "$28", image: "https://images.unsplash.com/photo-1583743814966-8936f37f4678?w=1000&q=85" },
      { name: "Crossbody Bag", price: "$38", image: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=1000&q=85" },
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


function BrandShowcase({
  brand,
  index,
}: {
  brand: (typeof brands)[number];
  index: number;
}) {
  const [active, setActive] = useState(0);
  const [showProducts, setShowProducts] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.25 }
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || paused || !showProducts) return;
    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % brand.products.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [visible, paused, showProducts, brand.products.length]);

  useEffect(() => {
    if (!visible || showProducts) return;
    const timer = window.setTimeout(() => setShowProducts(true), 1500);
    return () => window.clearTimeout(timer);
  }, [visible, showProducts]);

  const next = () => {
    setShowProducts(true);
    setActive((current) => (current + 1) % brand.products.length);
  };

  const previous = () => {
    setShowProducts(true);
    setActive((current) => (current - 1 + brand.products.length) % brand.products.length);
  };

  const currentProduct = brand.products[active];

  return (
    <section
      ref={sectionRef}
      id={brand.id}
      className="brand-showcase scroll-mt-24 border-b border-neutral-200"
      onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
      onTouchEnd={(event) => {
        if (touchStart.current === null) return;
        const difference = event.changedTouches[0].clientX - touchStart.current;
        if (Math.abs(difference) > 45) difference < 0 ? next() : previous();
        touchStart.current = null;
      }}
    >
      <div className="grid min-h-[430px] md:min-h-[560px] md:grid-cols-[0.85fr_1.15fr]">
        <div className="relative flex min-h-[230px] flex-col justify-between overflow-hidden bg-neutral-100 p-6 sm:p-10 md:min-h-[560px]">
          <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-neutral-500">
            DISTRICT BRAND / 0{index + 1}
          </span>
          <div className={`brand-intro-content ${showProducts ? "brand-intro-exit" : ""}`}>
            <div className="mb-6 flex h-24 w-24 items-center justify-center border-[3px] border-black sm:h-32 sm:w-32">
              <span className="text-4xl font-black tracking-tighter sm:text-5xl">{brand.initials}</span>
            </div>
            <h3 className="text-4xl font-black uppercase leading-[0.9] tracking-[-0.07em] sm:text-6xl">{brand.name}</h3>
            <p className="mt-3 max-w-xs text-xs text-neutral-500">{brand.description}</p>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-bold uppercase tracking-widest">INDEPENDENT FASHION</span>
            <a href="#shop" className="text-[9px] font-bold uppercase underline underline-offset-4">Visit store ↗</a>
          </div>
        </div>

        <div
          className="group relative min-h-[330px] overflow-hidden bg-neutral-200 md:min-h-[560px]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {!showProducts ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black text-white">
              <div className="text-center">
                <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-white/50">PRESENTING</p>
                <h3 className="mt-3 text-4xl font-black uppercase tracking-[-0.07em] sm:text-6xl">{brand.name}</h3>
                <div className="mx-auto mt-6 h-[2px] w-12 bg-white" />
              </div>
            </div>
          ) : (
            <>
              <img key={currentProduct.image} src={currentProduct.image} alt={currentProduct.name} className="brand-product-image absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/10" />
              <div className="absolute left-5 top-5 text-[9px] font-bold uppercase tracking-widest text-white">{brand.name} / COLLECTION</div>
              <div className="absolute bottom-6 left-5 right-5 flex items-end justify-between text-white sm:bottom-9 sm:left-9 sm:right-9">
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-white/70">{currentProduct.price}</p>
                  <h4 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-4xl">{currentProduct.name}</h4>
                </div>
                <div className="flex gap-2">
                  <button onClick={previous} aria-label="Previous product" className="flex h-10 w-10 items-center justify-center border border-white/60 text-lg transition hover:bg-white hover:text-black">←</button>
                  <button onClick={next} aria-label="Next product" className="flex h-10 w-10 items-center justify-center border border-white/60 text-lg transition hover:bg-white hover:text-black">→</button>
                </div>
              </div>
              <div className="absolute right-5 top-5 flex gap-1.5">
                {brand.products.map((product, productIndex) => (
                  <button key={product.name} onClick={() => setActive(productIndex)} aria-label={`Show product ${productIndex + 1}`} className={`h-1.5 rounded-full transition-all ${active === productIndex ? "w-7 bg-white" : "w-2 bg-white/50"}`} />
                ))}
              </div>
              <button onClick={() => setPaused((value) => !value)} className="absolute bottom-3 right-5 text-[8px] font-bold uppercase tracking-widest text-white/80">
                {paused ? "Play slideshow" : "Pause slideshow"}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("Everything");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory =
        activeCategory === "Everything" ||
        product.category === activeCategory;

      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.seller.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search]);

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

            <a href="#account" aria-label="Account">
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

            <a href="#bag" aria-label="Shopping bag">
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
              <a href="#discover" onClick={() => setMenuOpen(false)}>
                Discover
              </a>
              <a href="#shop" onClick={() => setMenuOpen(false)}>
                Shop
              </a>
            </div>
          </nav>
        )}
      </header>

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

      {/* BRAND DIRECTORY AND SHOWCASES */}
      <section id="brands" className="bg-white">
        <div className="mx-auto max-w-[1500px] px-4 pb-8 pt-10 sm:px-7 sm:pt-14 lg:px-12">
          <div className="mb-6">
            <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-neutral-500">THE PEOPLE BEHIND THE FIT</p>
            <h2 className="text-3xl font-black uppercase tracking-[-0.07em] sm:text-5xl">MEET THE BRANDS.</h2>
            <p className="mt-2 text-xs text-neutral-500">Find your favourites. Discover something new.</p>
          </div>
          <div className="brand-rail -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {brands.map((brand) => (
              <a key={brand.id} href={`#${brand.id}`} className="flex min-w-[112px] snap-start flex-col items-center gap-3 border border-neutral-200 bg-white p-3 transition hover:border-black sm:min-w-[140px] sm:p-4">
                <span className="flex h-16 w-16 items-center justify-center border-2 border-black text-xl font-black tracking-tighter sm:h-20 sm:w-20 sm:text-2xl">{brand.initials}</span>
                <span className="text-center text-[8px] font-bold uppercase tracking-wider sm:text-[9px]">{brand.name}</span>
                <span className="text-[8px] uppercase tracking-widest text-neutral-400">Explore ↗</span>
              </a>
            ))}
          </div>
          <p className="mt-2 text-[8px] uppercase tracking-widest text-neutral-400">Swipe to explore brands →</p>
        </div>
        <div>
          {brands.map((brand, index) => <BrandShowcase key={brand.id} brand={brand} index={index} />)}
        </div>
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

        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
          {filteredProducts.map((product) => (
            <article key={product.id} className="group min-w-0">
              <a href="#shop" className="block">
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
              </a>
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
              }}
              className="mt-4 text-[10px] font-bold uppercase underline underline-offset-4"
            >
              Clear filters
            </button>
          </div>
        )}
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
