
"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import ProductPurchaseModal from "../components/ProductPurchaseModal";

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

function BrandExperience({ brands }: { brands: any[] }) {
  const [activeBrand, setActiveBrand] = useState(0);
  const [activeProduct, setActiveProduct] = useState(0);
  const [previewPair, setPreviewPair] = useState<number[]>([0]);
  const rotationDecks = useRef<Record<string, number[]>>({});
  const previousBrandPairs = useRef<Record<string, string>>({});
  const [userPaused, setUserPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const paused = userPaused || isHovered || !pageVisible;
  const [showProducts, setShowProducts] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const brand = brands[activeBrand];
  const productCount = brand ? Math.min(2, brand.products.length) : 0;
  const product = brand?.products[previewPair[activeProduct] ?? 0];

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState === "visible");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    const picker = pickerRef.current;
    if (!picker || !brand) return;
    const active = picker.querySelector<HTMLElement>("[aria-selected='true']");
    if (!active) return;
    const pickerRect = picker.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const activeLeftInStrip = picker.scrollLeft + activeRect.left - pickerRect.left;
    const targetLeft = activeLeftInStrip - (picker.clientWidth - active.offsetWidth) / 2;
    picker.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [activeBrand, brand?.id]);

  useEffect(() => {
    if (!brand || brand.products.length === 0) {
      setShowProducts(false);
      return;
    }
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
  }, [activeBrand, brand?.id, brand?.products?.length]);

  useEffect(() => {
    if (paused || !brand || brands.length < 2) return;
    const cycleDuration = 3000 + productCount * 6000;
    const timer = window.setTimeout(() => {
      setActiveBrand((current) => (current + 1) % brands.length);
    }, cycleDuration);
    return () => window.clearTimeout(timer);
  }, [activeBrand, brands.length, brand?.id, productCount, paused]);

  useEffect(() => {
    if (paused || !showProducts || productCount < 2) return;
    const timer = window.setInterval(() => {
      setActiveProduct((current) => (current + 1) % productCount);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [activeBrand, paused, showProducts, productCount]);

  useEffect(() => {
    if (!showProducts || !brand || productCount < 2) return;
    const next = brand.products[previewPair[(activeProduct + 1) % productCount] ?? 0];
    if (!next?.image) return;
    const preloadImage = new window.Image();
    preloadImage.decoding = "async";
    preloadImage.src = next.image;
  }, [activeBrand, activeProduct, brand, previewPair, productCount, showProducts]);

  const chooseBrand = (index: number) => {
    setActiveBrand(index);
    setUserPaused(true);
  };

  const changeProduct = (direction: number) => {
    if (productCount < 2) return;
    setActiveProduct((current) => (current + direction + productCount) % productCount);
  };

  if (!brand || brands.length === 0) return null;

  return (
    <section id="brands" className="brand-experience bg-white" onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
      <div className="brand-picker-wrap">
        <div className="brand-picker-heading"><span>THE DISTRICT DIRECTORY</span><span>MEET THE BRANDS</span></div>
        <div className="brand-picker" ref={pickerRef} role="tablist" aria-label="Choose a brand">
          {brands.map((item, index) => (
            <button key={item.id} type="button" role="tab" aria-selected={activeBrand === index} onClick={() => chooseBrand(index)} className={`brand-picker-item ${activeBrand === index ? "is-active" : ""}`}>
              {item.logoUrl ? <img src={item.logoUrl} alt="" className="brand-picker-mark brand-picker-logo" loading="lazy" /> : <span className="brand-picker-mark">{item.initials}</span>}
              <span className="brand-picker-name">{item.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={`brand-feature ${showProducts ? "is-revealed" : "is-intro"}`}>
        <div className="brand-feature-copy">
          <p className="brand-feature-eyebrow">BRAND SPOTLIGHT · {String(activeBrand + 1).padStart(2, "0")}</p>
          <div key={brand.id} className="brand-feature-identity">
            {brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} className="brand-feature-monogram brand-feature-logo" /> : <span className="brand-feature-monogram">{brand.initials}</span>}
            <div><h2>{brand.name}</h2>{brand.description && <p>{brand.description}</p>}</div>
          </div>
          <div className="brand-feature-product-copy" aria-live="polite">
            <span>IN THE SPOTLIGHT</span>
            {showProducts && product ? <><h3 key={`${brand.id}-${product.id}`}>{product.name}</h3><strong>{product.price}</strong></> : <p className="brand-feature-loading">THE BRAND. THE IDENTITY. THE COLLECTION.</p>}
          </div>
          <div className="brand-feature-controls">
            <button type="button" onClick={() => changeProduct(-1)} aria-label="Previous product" disabled={!showProducts || productCount < 2}>←</button>
            {productCount > 1 && <div className="brand-feature-dots" aria-label={`Preview image ${activeProduct + 1} of ${productCount}`}>
              {previewPair.map((productIndex, index) => <button key={brand.products[productIndex]?.id ?? index} type="button" onClick={() => setActiveProduct(index)} aria-label={`Show ${brand.products[productIndex]?.name ?? "product"}`} aria-current={activeProduct === index ? "true" : undefined} className={activeProduct === index ? "is-active" : ""} disabled={!showProducts} />)}
            </div>}
            <button type="button" onClick={() => changeProduct(1)} aria-label="Next product" disabled={!showProducts || productCount < 2}>→</button>
            <button type="button" className="brand-feature-play" onClick={() => setUserPaused((value) => !value)}>{paused ? "PLAY" : "PAUSE"}</button>
          </div>
          <p className="brand-feature-count">{productCount ? `${String(activeProduct + 1).padStart(2, "0")} / ${String(productCount).padStart(2, "0")}` : "NO PRODUCTS"}</p>
        </div>
        <div className="brand-feature-product-pair" aria-label={`Featured products from ${brand.name}`}>
          {(previewPair.length ? previewPair : [0]).slice(0, 2).map((productIndex) => {
            const item = brand.products[productIndex];
            if (!item) return null;
            return <Link key={item.id} href={`/products/${item.id}`} className="brand-feature-product-tile">
              <div className="brand-feature-product-image">{item.image ? <img src={item.image} alt={item.name} loading="lazy" /> : <span>IMAGE COMING SOON</span>}</div>
              <div className="flex items-start justify-between gap-3 pt-3"><strong>{item.name}</strong><span>{item.price}</span></div>
              <span className="mt-2 inline-block text-[8px] font-black uppercase tracking-widest underline underline-offset-4">Explore piece ↗</span>
            </Link>;
          })}
          {!brand.products.length && <div className="brand-feature-brand-card">{brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} /> : <span>{brand.initials}</span>}<strong>{brand.name}</strong>{brand.description && <small>{brand.description}</small>}</div>}
        </div>
        <div className="brand-feature-visual">
          <div className="brand-feature-image-frame">
            {showProducts && product ? (product.image ? <img key={product.image} src={product.image} alt={product.name} decoding="async" fetchPriority="high" /> : <div className="brand-feature-brand-card"><strong>{product.name}</strong><small>Product image not provided</small></div>) : <div key={brand.id} className="brand-feature-brand-card">{brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} /> : <span>{brand.initials}</span>}<strong>{brand.name}</strong>{brand.description && <small>{brand.description}</small>}</div>}
            {showProducts && product && <><span className="brand-feature-image-label">THE LATEST FROM {brand.name}</span><span className="brand-feature-image-index">{String(activeProduct + 1).padStart(2, "0")}</span></>}
          </div>
          {showProducts && product && <div className="brand-feature-under-image"><span>{product.name}</span><span>{product.price}</span></div>}
        </div>
      </div>
    </section>
  );
}

function CampaignCard({ campaign, featured = false }: { campaign: any; featured?: boolean }) {
  const href = campaign.destination_url || "#brands";
  const storeName = campaign.store?.name;
  return (
    <a href={href} className={`group relative flex min-h-[220px] overflow-hidden ${featured ? "min-h-[330px] bg-black text-white sm:min-h-[440px] md:min-h-[520px]" : "bg-neutral-100 text-black sm:min-h-[250px]"}`}>
      {campaign.image_url && <img src={campaign.image_url} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" loading="lazy" />}
      {campaign.image_url && <div className="absolute inset-0 bg-black/45" />}
      <div className={`relative z-10 flex w-full flex-col justify-between p-5 sm:p-8 ${campaign.image_url ? "text-white" : ""}`}>
        <span className="text-[8px] font-bold uppercase tracking-[0.17em]">{String(campaign.campaign_type || "campaign").replace(/_/g, " ")}</span>
        <div>
          {storeName && <p className="mb-2 text-[9px] font-bold uppercase tracking-widest opacity-70">{storeName}</p>}
          <h3 className={`max-w-xl font-black uppercase leading-[0.9] tracking-[-0.06em] ${featured ? "text-4xl sm:text-6xl" : "text-2xl sm:text-3xl"}`}>{campaign.title}</h3>
          {campaign.subtitle && <p className="mt-3 max-w-md text-xs opacity-75">{campaign.subtitle}</p>}
          {campaign.description && featured && <p className="mt-2 max-w-md text-xs opacity-75">{campaign.description}</p>}
          <span className="mt-5 inline-flex border-b border-current pb-2 text-[9px] font-bold uppercase tracking-[0.17em]">Explore campaign <span className="ml-4 text-base">→</span></span>
        </div>
      </div>
    </a>
  );
}

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("Everything");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [hasSellerWorkspace, setHasSellerWorkspace] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [liveProducts, setLiveProducts] = useState<any[]>([]);
  const [liveBrands, setLiveBrands] = useState<any[]>([]);
  const [liveCampaigns, setLiveCampaigns] = useState<any[]>([]);
  const [liveOutfits, setLiveOutfits] = useState<any[]>([]);
  const [liveCategories, setLiveCategories] = useState<string[]>([]);
  const [cartItems, setCartItems] = useState<any[]>([]);
  const [cartSubtotalCents, setCartSubtotalCents] = useState(0);
  const [cartError, setCartError] = useState("");
  const [purchaseProduct, setPurchaseProduct] = useState<any | null>(null);
  const [cartLoading, setCartLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/workspace-access", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => { if (active) setHasSellerWorkspace(result?.seller === true); })
      .catch(() => { if (active) setHasSellerWorkspace(false); });
    return () => { active = false; };
  }, []);
  const applyCart = (result: any) => {
    setCartItems(Array.isArray(result.items) ? result.items : []);
    setCartSubtotalCents(Number.isSafeInteger(result.subtotalCents) ? result.subtotalCents : 0);
  };

  const loadCart = async () => {
    const response = await fetch("/api/cart", { cache: "no-store" });
    if (response.status === 401) { setCartItems([]); setCartSubtotalCents(0); return false; }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Unable to load your bag.");
    applyCart(result);
    return true;
  };

  useEffect(() => {
    let active = true;
    const initialiseCart = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const resume = params.get("resumeBag") === "1";
        const signedIn = await loadCart();
        if (resume && signedIn) {
          const pendingRaw = window.localStorage.getItem("fit-district-pending-add");
          if (pendingRaw) {
            const pending = JSON.parse(pendingRaw) as { productId: string; variantId: string; quantity: number };
            const response = await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pending) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error ?? "Your saved selection could not be added.");
            window.localStorage.removeItem("fit-district-pending-add");
            if (active) applyCart(result);
          }
          window.history.replaceState({}, "", window.location.pathname + window.location.hash);
        }
      } catch (cause) {
        if (active) setCartError(cause instanceof Error ? cause.message : "Unable to load your bag.");
      } finally {
        if (active) setCartLoading(false);
      }
    };
    void initialiseCart();
    return () => { active = false; };
    // Cart is loaded once on page entry; actions refresh it explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addToBag = async (product: any, variantId: string, quantity: number) => {
    if (product.type !== "PRODUCT" || product.pricingMode !== "fixed" || product.currency !== "USD") return;
    const payload = { productId: product.id, variantId, quantity };
    const response = await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (response.status === 401) {
      window.localStorage.setItem("fit-district-pending-add", JSON.stringify(payload));
      window.location.href = `/login?mode=signup&next=${encodeURIComponent("/?resumeBag=1")}`;
      return;
    }
    if (!response.ok) throw new Error(result.error ?? "Unable to add this item.");
    applyCart(result);
    setCartError("");
  };

  const removeFromBag = async (id: string) => {
    const response = await fetch(`/api/cart?itemId=${encodeURIComponent(id)}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Unable to remove this item.");
    applyCart(result);
  };

  const updateCartQuantity = async (id: string, quantity: number) => {
    const response = await fetch("/api/cart", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId: id, quantity }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Unable to update quantity.");
    applyCart(result);
  };

  const bagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    let cancelled = false;
    const loadMarketplaceContent = async () => {
      try {
        const { createClient } = await import("../lib/supabase/client");
        const supabase = createClient();
        const [storesResult, productsResult, campaignsResult, outfitsResult, categoriesResult] = await Promise.all([
          supabase.from("seller_stores").select("id,name,slug,description,logo_url,status").eq("status", "approved").order("name", { ascending: true }),
          supabase.from("products").select("id,store_id,name,description,price_cents,pricing_mode,currency,status,created_at,seller_stores!inner(id,name,slug,logo_url,status),product_images(image_url,alt_text,is_primary,display_order),categories(name)").eq("status", "published").eq("seller_stores.status", "approved").order("created_at", { ascending: false }).limit(96),
          supabase.from("brand_campaigns").select("id,store_id,title,subtitle,description,image_url,mobile_image_url,destination_url,campaign_type,display_order,starts_at,ends_at,seller_stores(name,slug,logo_url,status)").eq("status", "active").order("display_order", { ascending: true }).limit(12),
          supabase.from("outfits").select("id,title,description,cover_image_url,published_at,creator_profiles!inner(display_name,status)").eq("status", "published").order("published_at", { ascending: false }).limit(48),
          supabase.from("categories").select("name").eq("is_active", true).order("display_order", { ascending: true })
        ]);
        if (storesResult.error) throw storesResult.error;
        if (productsResult.error) throw productsResult.error;
        if (campaignsResult.error) throw campaignsResult.error;
        if (outfitsResult.error) throw outfitsResult.error;
        if (categoriesResult.error) throw categoriesResult.error;

        const mappedProducts = (productsResult.data || []).map((row: any) => {
          const store = Array.isArray(row.seller_stores) ? row.seller_stores[0] : row.seller_stores;
          const images = [...(row.product_images || [])].sort((a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order);
          const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
          const pricingMode = row.pricing_mode === "on_request" ? "on_request" : "fixed";
          const currency = row.currency === "BWP" ? "BWP" : "USD";
          const price = pricingMode === "on_request"
            ? "Price on request"
            : new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code" }).format(Number(row.price_cents) / 100);
          return { id: row.id, storeId: row.store_id, name: row.name, seller: store?.name || "", category: category?.name || "Clothing", type: "PRODUCT", price, pricingMode, currency, canPurchase: pricingMode === "fixed" && currency === "USD", image: images[0]?.image_url || null, description: row.description };
        });

        const productsByStore = new Map<string, any[]>();
        for (const product of mappedProducts) {
          const list = productsByStore.get(product.storeId) || [];
          list.push(product);
          productsByStore.set(product.storeId, list);
        }

        const mappedBrands = (storesResult.data || []).map((store: any) => ({
          id: store.id, name: store.name, slug: store.slug, description: store.description || "", logoUrl: store.logo_url || null,
          initials: String(store.name || "").trim().split(/\s+/).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase(),
          products: productsByStore.get(store.id) || []
        })).filter((store: any) => store.products.length > 0);

        const mappedCampaigns = (campaignsResult.data || [])
          .filter((campaign: any) => !campaign.store_id || (Array.isArray(campaign.seller_stores) ? campaign.seller_stores[0]?.status === "approved" : campaign.seller_stores?.status === "approved"))
          .map((campaign: any) => ({ ...campaign, store: Array.isArray(campaign.seller_stores) ? campaign.seller_stores[0] : campaign.seller_stores }));

        const mappedOutfits = (outfitsResult.data || []).map((row: any) => {
          const creator = Array.isArray(row.creator_profiles) ? row.creator_profiles[0] : row.creator_profiles;
          return {
            id: row.id,
            name: row.title,
            creatorName: creator?.display_name || "FIT DISTRICT CREATOR",
            category: "Outfits",
            image: row.cover_image_url || null,
            description: row.description || "",
            publishedAt: row.published_at,
          };
        });

        if (!cancelled) {
          setLiveProducts(mappedProducts);
          setLiveBrands(mappedBrands);
          setLiveCampaigns(mappedCampaigns);
          setLiveOutfits(mappedOutfits);
          setLiveCategories((categoriesResult.data || []).map((category: any) => category.name));
        }
      } catch (error) {
        console.error("Could not load live marketplace content", error);
      }
    };
    void loadMarketplaceContent();
    return () => { cancelled = true; };
  }, []);

  const catalogProducts = liveProducts;
  const filteredOutfits = useMemo(() => {
    const query = search.trim().toLowerCase();
    return liveOutfits.filter((outfit) =>
      !query ||
      outfit.name.toLowerCase().includes(query) ||
      outfit.creatorName.toLowerCase().includes(query) ||
      outfit.description.toLowerCase().includes(query)
    );
  }, [search, liveOutfits]);
  const categoryOptions = ["Everything", ...liveCategories];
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
  }, [activeCategory, search, selectedBrand, liveProducts, liveOutfits]);

  return (
    <main id="home" className="min-h-screen overflow-hidden bg-white text-black">
      {/* TOP ANNOUNCEMENT */}
      <div className="bg-black px-4 py-2 text-center text-[9px] font-semibold uppercase tracking-[0.18em] text-white sm:text-[10px]">
        Discover. Explore. Find your fit.
      </div>

      {/* EDITORIAL HERO — SINGLE CAMPAIGN IMAGE, NO THUMBNAIL STRIP */}
      <section aria-label="FIT DISTRICT editorial campaign" className="bg-[#111] px-3 pb-3 pt-3 text-white sm:px-5 sm:pb-5">
        <div className="mx-auto max-w-[1500px]">
          <div className="mb-3 overflow-hidden bg-[#f3f3f3] px-2 py-1 text-center text-black sm:mb-5 sm:px-4 sm:py-2">
            <a href="#home" className="block whitespace-nowrap text-[clamp(2.4rem,11.8vw,10rem)] font-black uppercase leading-[0.82] tracking-[-0.085em]" aria-label="FIT DISTRICT home">FIT DISTRICT</a>
          </div>
          <div className="relative isolate min-h-[430px] overflow-hidden bg-neutral-900 sm:min-h-[560px] lg:min-h-[760px] xl:min-h-[820px]">
            <img src="/images/fit-district-hero.webp" alt="Streetwear editorial campaign" className="absolute inset-0 -z-20 h-full w-full object-cover object-[44%_38%] lg:object-[44%_16%]" fetchPriority="high" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/15 to-black/10" />
            <div className="absolute inset-0 -z-10 bg-black/10 mix-blend-multiply" />
            <div className="absolute left-4 top-4 right-4 flex items-center justify-between text-[8px] font-bold uppercase tracking-[0.2em] text-white/85 sm:left-7 sm:right-7 sm:top-7 sm:text-[10px]">
              <span>FIT DISTRICT® / ZW</span><span>INDEPENDENT FASHION CULTURE</span>
            </div>
            <div className="absolute bottom-5 left-4 right-4 flex flex-col justify-between gap-8 sm:bottom-9 sm:left-7 sm:right-7 lg:bottom-12 lg:left-10 lg:right-10 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.24em] text-white/75 sm:text-[10px]">A NEW UNIFORM / A NEW PERSPECTIVE</p>
                <h1 className="text-[clamp(2.8rem,8vw,7.8rem)] font-black uppercase leading-[0.82] tracking-[-0.075em]">BUILT FROM<br />THE DISTRICT.</h1>
              </div>
              <div className="flex items-end justify-between gap-5 lg:max-w-[330px] lg:pb-1">
                <p className="max-w-[230px] text-[9px] leading-[1.6] text-white/80 sm:text-[10px]">Independent labels. Individual expression. The people and pieces shaping the culture.</p>
                <a href="#brands" className="shrink-0 border-b border-white pb-2 text-[9px] font-bold uppercase tracking-[0.16em]">Explore ↓</a>
              </div>
            </div>
          </div>
        </div>
      </section>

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
            {hasSellerWorkspace && <Link href="/seller" className="transition hover:opacity-50">Seller Studio</Link>}
          </nav>

          <div className="flex items-center gap-4 sm:gap-5">
            <a href="#discover" aria-label="Search">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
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
                strokeWidth="2.2"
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
                strokeWidth="2.2"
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
              <a href="#shop" onClick={() => setMenuOpen(false)}>
                Shop
              </a>
              {hasSellerWorkspace && <Link href="/seller" onClick={() => setMenuOpen(false)}>Seller Studio</Link>}
            </div>
          </nav>
        )}
      </header>

      {/* BRAND LOGO CAROUSEL — DIRECTLY UNDER HEADER */}
      <BrandExperience brands={liveBrands} />

      {/* OUTFIT INSPIRATION — BELOW THE BRAND LOGOS AND SLIDESHOW */}
      <section className="mx-auto max-w-[1500px] px-4 pb-10 pt-8 sm:px-7 lg:px-12">
        <div className="mb-4 mt-2 flex items-end justify-between gap-4">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-neutral-500">OUTFIT INSPIRATION</p>
            <p className="mt-1 text-xs text-neutral-500">Real looks from the creators shaping the district.</p>
          </div>
          <span className="shrink-0 text-[9px] font-black uppercase tracking-widest text-neutral-400">{String(filteredOutfits.length).padStart(2, "0")} LOOKS</span>
        </div>

        {filteredOutfits.length > 0 ? (
          <div className="fd-inspiration-grid">
            {filteredOutfits.map((outfit: any, index: number) => (
              <a
                key={outfit.id}
                href={`/inspiration/${outfit.id}`}
                className="fd-inspiration-card"
                aria-label={`View ${outfit.name} by ${outfit.creatorName}`}
              >
                <div className={`fd-inspiration-image fd-inspiration-image-${index % 4}`}>
                  {outfit.image ? (
                    <img src={outfit.image} alt={outfit.name} loading="lazy" />
                  ) : (
                    <div className="fd-inspiration-placeholder">FIT DISTRICT / STYLE JOURNAL</div>
                  )}
                  <span className="fd-inspiration-open" aria-hidden="true">↗</span>
                </div>
                <div className="fd-inspiration-caption">
                  <div className="min-w-0">
                    <h3>{outfit.name}</h3>
                    <p>{outfit.creatorName}</p>
                  </div>
                  <span aria-hidden="true">↗</span>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className="border-y border-neutral-200 py-10 text-center">
            <p className="text-sm font-black uppercase">No looks found.</p>
            <p className="mt-2 text-xs text-neutral-500">Try another search to explore the district.</p>
          </div>
        )}

      </section>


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

      {/* LIVE BRAND CAMPAIGNS */}
      {liveCampaigns.length > 0 && (
        <section className="mx-auto max-w-[1500px] px-4 pb-12 sm:px-7 lg:px-12">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-neutral-500">ON THE DISTRICT</p>
            <p className="text-[9px] text-neutral-400">{String(liveCampaigns.length).padStart(2, "0")} ACTIVE</p>
          </div>
          <div className="grid gap-3 md:grid-cols-[1.65fr_1fr]">
            <CampaignCard campaign={liveCampaigns[0]} featured />
            {liveCampaigns.length > 1 && <div className="grid grid-cols-2 gap-3 md:grid-cols-1">{liveCampaigns.slice(1, 3).map((campaign: any) => <CampaignCard key={campaign.id} campaign={campaign} />)}</div>}
          </div>
        </section>
      )}

      {/* DISCOVERY */}
      <section
        id="discover"
        className="mx-auto max-w-[1500px] px-4 py-12 sm:px-7 sm:py-16 lg:px-12"
      >
        <div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-[9px] font-black uppercase tracking-[0.24em] text-neutral-500">
              THE DISTRICT / STYLE JOURNAL
            </p>
            <h2 className="text-3xl font-black uppercase tracking-[-0.075em] sm:text-5xl">
              STYLE IS EVERYWHERE.
            </h2>
          </div>

          <div className="flex w-full items-center gap-3 border-b border-black pb-2 sm:max-w-[270px]">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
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

        <div className="mb-7 mt-14 flex items-center justify-between gap-4 border-t border-black pt-6">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-neutral-500">SHOP THE DISTRICT</p>
            <h3 className="mt-1 text-2xl font-black uppercase tracking-[-0.06em] sm:text-3xl">PIECES WORTH FINDING.</h3>
          </div>
          <span className="text-[9px] font-black uppercase tracking-widest text-neutral-400">{String(filteredProducts.length).padStart(2, "0")} ITEMS</span>
        </div>

        <div className="mb-7 flex snap-x gap-2 overflow-x-auto pb-2">
          {categoryOptions.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`shrink-0 border px-4 py-2.5 text-[9px] font-black uppercase tracking-[0.12em] transition ${
                activeCategory === category
                  ? "border-black bg-black text-white"
                  : "border-neutral-300 bg-white hover:border-black"
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="mb-3 flex items-center justify-between"><p className="text-[9px] font-black uppercase tracking-widest text-neutral-500">APPROVED BRAND COLLECTIONS</p><a href="/sell" className="text-[9px] font-black uppercase tracking-widest underline underline-offset-4">Sell with us ↗</a></div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-7 xl:grid-cols-4">
          {filteredProducts.map((product) => (
            <article key={product.id} className="group min-w-0">
              <Link href={`/products/${product.id}`} className="block" aria-label={`View ${product.name}`}>
                <div className="fd-product-card-image relative aspect-[4/5] overflow-hidden bg-[#f3f2ef] sm:aspect-[5/6]">
                  {product.image ? <img src={product.image} alt={product.name} loading="lazy" className="h-full w-full object-contain p-2 sm:p-3 transition duration-500 group-hover:scale-[1.025]" /> : <div className="flex h-full w-full items-center justify-center px-3 text-center text-[9px] font-bold uppercase tracking-widest text-neutral-400">Image not provided</div>}
                  <span className="absolute left-2 top-2 bg-white/95 px-2 py-1.5 text-[7px] font-bold uppercase tracking-widest sm:left-3 sm:top-3 sm:text-[8px]">
                    {product.type}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2 pt-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-bold sm:text-sm">{product.name}</h3>
                    <p className="mt-1 truncate text-[8px] uppercase tracking-wider text-neutral-500 sm:text-[9px]">{product.seller}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold sm:text-xs">{product.price}</span>
                </div>
                <span className="mt-2 inline-block text-[8px] font-black uppercase tracking-widest underline underline-offset-4">View piece ↗</span>
              </Link>
                {product.type === "PRODUCT" && product.canPurchase && <button type="button" onClick={() => setPurchaseProduct(product)} className="mt-3 w-full border border-black px-3 py-3 text-[8px] font-bold uppercase tracking-widest transition hover:bg-black hover:text-white">Choose size & colour</button>}
                {product.type === "PRODUCT" && !product.canPurchase && <p className="mt-3 border border-neutral-200 px-3 py-3 text-center text-[8px] font-bold uppercase tracking-widest text-neutral-500">{product.pricingMode === "on_request" ? "Price on request" : "Catalogue only · BWP"}</p>}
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

      {/* CUSTOMER CART */}
      <section id="bag" className="mx-auto max-w-[1500px] px-4 py-12 sm:px-7 lg:px-12">
        <div className="flex items-end justify-between border-b border-black pb-3">
          <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">YOUR PICKS</p><h2 className="mt-1 text-2xl font-black uppercase">THE BAG ({bagCount})</h2></div>
        </div>
        {cartError && <p role="alert" className="mt-4 border border-red-200 p-3 text-xs text-red-700">{cartError}</p>}
        {cartLoading ? <p className="py-8 text-sm text-neutral-500">Loading your bag...</p> : cartItems.length===0 ? <p className="py-8 text-sm text-neutral-500">Your bag is waiting for something good. Choose a size and colour to get started.</p> : <div className="mt-5 space-y-5">
          {cartItems.map((item) => <div key={item.id} className="flex items-center gap-3 border-b border-neutral-200 pb-4 sm:gap-4">
            {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-20 w-16 shrink-0 bg-neutral-100 object-cover"/> : <div className="h-20 w-16 shrink-0 bg-neutral-100"/>}
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{item.productName}</p><p className="mt-1 text-[9px] uppercase text-neutral-500">{item.sellerName} · {item.size} · {item.colour}</p><p className="mt-1 text-xs font-bold">{item.unitPriceCents !== null ? `USD ${(item.unitPriceCents/100).toFixed(2)} each` : "Price unavailable"}</p>
              {!item.purchasable && <p className="mt-1 text-[9px] text-red-700">{item.unavailableReason}</p>}
              <div className="mt-2 flex items-center gap-3"><label className="text-[8px] font-bold uppercase">Qty <select aria-label={`Quantity for ${item.productName}`} value={item.quantity} onChange={(event) => void updateCartQuantity(item.id, Number(event.target.value)).catch((cause: unknown) => setCartError(cause instanceof Error ? cause.message : "Could not update quantity."))} className="ml-1 border border-neutral-300 bg-white p-1 text-xs">{Array.from({length:Math.max(1,item.quantity,Math.min(25,item.availableQuantity))},(_,i)=>i+1).map((value)=><option key={value} value={value}>{value}</option>)}</select></label><button onClick={() => void removeFromBag(item.id).catch((cause: unknown) => setCartError(cause instanceof Error ? cause.message : "Could not remove item."))} className="text-[8px] font-bold uppercase underline">Remove</button></div>
            </div>
            <p className="shrink-0 text-xs font-black">{item.lineTotalCents !== null ? `USD ${(item.lineTotalCents/100).toFixed(2)}` : "—"}</p>
          </div>)}
          <div className="flex items-center justify-between"><span className="text-[9px] font-bold uppercase tracking-widest">Current subtotal</span><strong className="text-lg">USD {(cartSubtotalCents/100).toFixed(2)}</strong></div>
          {cartItems.some((item) => !item.purchasable) && <p className="text-[9px] leading-5 text-red-700">Some items need attention before checkout. Remove unavailable items or adjust quantities.</p>}
          <a href={cartItems.every((item) => item.purchasable) ? "/checkout" : undefined} aria-disabled={!cartItems.every((item) => item.purchasable)} className={`inline-flex px-6 py-4 text-[9px] font-bold uppercase tracking-widest text-white ${cartItems.every((item) => item.purchasable) ? "bg-black" : "cursor-not-allowed bg-neutral-400"}`}>Continue to checkout</a>
        </div>}
      </section>
      {purchaseProduct && <ProductPurchaseModal productId={purchaseProduct.id} productName={purchaseProduct.name} onClose={() => setPurchaseProduct(null)} onAdd={(variantId, quantity) => addToBag(purchaseProduct, variantId, quantity)} />}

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
          { label: "Home", href: "#home", icon: "home" },
          { label: "Brands", href: "#brands", icon: "brands" },
          { label: "Discover", href: "#discover", icon: "discover" },
          { label: "Shop", href: "#shop", icon: "shop" },
        ].map((item) => (
          <a
            key={item.label}
            href={item.href}
            className="flex flex-col items-center gap-0.5 py-1 text-black"
          >
            <span className="fd-bottom-nav-icon" aria-hidden="true">
              {item.icon === "home" && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 10 8.5-7 8.5 7v10.5H3.5V10Z"/><path d="M9 20.5v-6h6v6"/></svg>}
              {item.icon === "brands" && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7M12 8.5v7"/></svg>}
              {item.icon === "discover" && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5M8.5 10.8h4.6M10.8 8.5v4.6"/></svg>}
              {item.icon === "shop" && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.5h16l-1.2 12H5.2L4 8.5Z"/><path d="M8.5 9V6a3.5 3.5 0 0 1 7 0v3"/></svg>}
            </span>
            <span className="text-[9px] font-black uppercase tracking-[0.12em]">
              {item.label}
            </span>
          </a>
        ))}
      </nav>

      <div className="h-14 md:hidden" />
    </main>
  );
}