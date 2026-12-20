"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ProductPurchaseModal from "./ProductPurchaseModal";

type ProductImage = { id: string; image_url: string; alt_text?: string | null; display_order?: number | null; is_primary?: boolean };
type ProductRecord = {
  id: string; name: string; description: string | null; price_cents: number | null;
  pricing_mode: string; currency: string; store_id: string;
  seller_stores: { name: string; slug: string; logo_url: string | null; status: string } | { name: string; slug: string; logo_url: string | null; status: string }[] | null;
  product_images: ProductImage[] | null;
  categories: { name: string } | { name: string }[] | null;
};

export default function ProductDetailClient({ productId }: { productId: string }) {
  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [purchaseOpen, setPurchaseOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { createClient } = await import("../lib/supabase/client");
        const supabase = createClient();
        const { data, error: queryError } = await supabase
          .from("products")
          .select("id,name,description,price_cents,pricing_mode,currency,store_id,seller_stores!inner(name,slug,logo_url,status),product_images(id,image_url,alt_text,display_order,is_primary),categories(name)")
          .eq("id", productId)
          .eq("status", "published")
          .eq("seller_stores.status", "approved")
          .maybeSingle();
        if (queryError) throw queryError;
        if (!data) throw new Error("This piece is unavailable or is no longer published.");
        if (active) setProduct(data as unknown as ProductRecord);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load this product.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [productId]);

  const store = useMemo(() => Array.isArray(product?.seller_stores) ? product?.seller_stores[0] : product?.seller_stores, [product]);
  const category = useMemo(() => Array.isArray(product?.categories) ? product?.categories[0] : product?.categories, [product]);
  const images = useMemo(() => [...(product?.product_images ?? [])].sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)) || (a.display_order ?? 0) - (b.display_order ?? 0)), [product]);
  const price = product?.pricing_mode === "on_request" ? "Price on request" : product ? new Intl.NumberFormat("en-US", { style: "currency", currency: product.currency === "BWP" ? "BWP" : "USD", currencyDisplay: "code" }).format(Number(product.price_cents ?? 0) / 100) : "";

  async function addToBag(variantId: string, quantity: number) {
    if (!product) return;
    const payload = { productId: product.id, variantId, quantity };
    const response = await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (response.status === 401) {
      window.localStorage.setItem("fit-district-pending-add", JSON.stringify(payload));
      window.location.href = `/login?mode=signup&next=${encodeURIComponent("/?resumeBag=1")}`;
      return;
    }
    if (!response.ok) throw new Error(result.error ?? "Unable to add this item.");
    window.location.href = "/#bag";
  }

  return (
    <main className="fd-product-detail min-h-screen bg-white pb-16 text-black">
      <header className="border-b border-neutral-200 px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
          <Link href="/" className="text-sm font-black tracking-[-.05em]">FIT DISTRICT</Link>
          <Link href="/#shop" className="text-[9px] font-black uppercase tracking-[.16em] underline underline-offset-4">Back to the district</Link>
        </div>
      </header>
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-10">
        <p className="mb-6 text-[9px] font-black uppercase tracking-[.2em] text-neutral-500"><Link href="/">Home</Link> / <span>Shop</span> / Product</p>
        {loading ? <div className="grid gap-8 lg:grid-cols-2"><div className="aspect-[4/5] animate-pulse bg-neutral-100"/><div className="space-y-4"><div className="h-5 w-1/3 bg-neutral-100"/><div className="h-12 w-2/3 bg-neutral-100"/><div className="h-24 bg-neutral-100"/></div></div> : error || !product ? (
          <section className="py-24 text-center"><p className="text-[10px] font-black uppercase tracking-widest text-neutral-500">PRODUCT NOT AVAILABLE</p><h1 className="mt-3 text-3xl font-black uppercase">We couldn&apos;t find this piece.</h1><p className="mt-3 text-sm text-neutral-500">{error}</p><Link href="/#shop" className="mt-7 inline-block bg-black px-6 py-4 text-[9px] font-black uppercase tracking-widest text-white">Continue shopping</Link></section>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(360px,.85fr)] lg:gap-16">
            <section className="min-w-0">
              <div className="fd-product-gallery-main relative overflow-hidden bg-[#f3f2ef]">
                {images[activeImage]?.image_url ? <img src={images[activeImage].image_url} alt={images[activeImage].alt_text ?? product.name} className="h-full w-full object-contain p-3 sm:p-6" /> : <div className="grid h-full place-items-center text-[10px] font-black uppercase tracking-widest text-neutral-400">No product image available</div>}
                {images.length > 1 && <><button type="button" onClick={() => setActiveImage((activeImage - 1 + images.length) % images.length)} aria-label="Previous product image" className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-xl">‹</button><button type="button" onClick={() => setActiveImage((activeImage + 1) % images.length)} aria-label="Next product image" className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-xl">›</button></>}
              </div>
              {images.length > 1 && <div className="mt-3 flex gap-3 overflow-x-auto pb-2">{images.map((image, index) => <button key={image.id} type="button" onClick={() => setActiveImage(index)} aria-label={`View image ${index + 1}`} aria-pressed={activeImage === index} className={`h-24 w-20 shrink-0 overflow-hidden border bg-[#f3f2ef] p-1 sm:h-28 sm:w-24 ${activeImage === index ? "border-black" : "border-neutral-200"}`}><img src={image.image_url} alt={image.alt_text ?? ""} className="h-full w-full object-contain"/></button>)}</div>}
              <p className="mt-3 text-[8px] font-bold uppercase tracking-[.16em] text-neutral-400">{images.length} product {images.length === 1 ? "image" : "images"} · Swipe or select to explore</p>
            </section>
            <section className="fd-product-detail-copy lg:sticky lg:top-8 lg:self-start">
              <p className="text-[9px] font-black uppercase tracking-[.2em] text-neutral-500">{category?.name ?? "THE COLLECTION"}</p>
              <h1 className="mt-3 text-4xl font-black uppercase leading-[.94] tracking-[-.075em] sm:text-5xl">{product.name}</h1>
              <Link href="/#brands" className="mt-4 inline-flex items-center gap-3 text-[10px] font-black uppercase tracking-[.13em]">
                {store?.logo_url ? <img src={store.logo_url} alt="" className="h-10 w-10 rounded-full border border-neutral-200 bg-neutral-100 object-contain p-1"/> : <span className="grid h-10 w-10 place-items-center rounded-full border border-neutral-300 bg-neutral-100">{store?.name?.slice(0,1) ?? "F"}</span>}
                {store?.name ?? "FIT DISTRICT"}
              </Link>
              <p className="fd-product-detail-price mt-7 text-xl font-black">{price}</p>
              <div className="mt-7 border-y border-neutral-200 py-6">
                <p className="text-[9px] font-black uppercase tracking-[.16em]">About this piece</p>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-neutral-600">{product.description || "A piece from the FIT DISTRICT collection."}</p>
              </div>
              {product.pricing_mode === "fixed" && product.currency === "USD" ? <button type="button" onClick={() => setPurchaseOpen(true)} className="mt-7 w-full bg-black px-6 py-5 text-[10px] font-black uppercase tracking-[.16em] text-white transition hover:bg-neutral-800">Choose size & colour · Add to bag</button> : <p className="mt-7 border border-neutral-200 px-5 py-4 text-center text-[9px] font-black uppercase tracking-widest text-neutral-500">{product.pricing_mode === "on_request" ? "Contact seller for pricing" : "Catalogue listing · checkout unavailable"}</p>}
              <p className="mt-4 text-[9px] leading-5 text-neutral-400">Availability and options are confirmed when you select your size and colour.</p>
              <Link href="/#shop" className="mt-8 inline-block text-[9px] font-black uppercase tracking-widest underline underline-offset-4">Continue exploring the district</Link>
            </section>
          </div>
        )}
      </div>
      {purchaseOpen && product && <ProductPurchaseModal productId={product.id} productName={product.name} onClose={() => setPurchaseOpen(false)} onAdd={addToBag}/>}
    </main>
  );
}
