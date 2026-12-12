"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Product = {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  price_cents: number | null;
  pricing_mode: string;
  currency: string;
  status: string;
  created_at: string;
  seller_stores: { id: string; name: string; slug: string } | { id: string; name: string; slug: string }[] | null;
  categories: { name: string } | { name: string }[] | null;
  product_images: { id: string; image_url: string; alt_text: string | null; display_order: number; is_primary: boolean }[];
  product_variants: {
    id: string;
    size: string | null;
    colour: string | null;
    price_cents: number | null;
    is_active: boolean;
    inventory: { quantity_on_hand: number; quantity_reserved: number } | { quantity_on_hand: number; quantity_reserved: number }[] | null;
  }[];
};

const money = (amount: number | null, currency: string) =>
  amount === null ? "Price on request" : `${currency} ${(amount / 100).toFixed(2)}`;

function first<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

export default function AdminProductReviewPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [rejectingProductId, setRejectingProductId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/admin/products", { cache: "no-store" });
        const result = await response.json();
        if (response.status === 401) {
          window.location.href = `/login?next=${encodeURIComponent("/admin/products")}`;
          return;
        }
        if (response.status === 403) throw new Error("Platform administrator access is required.");
        if (!response.ok) throw new Error(result.error ?? "Unable to load the review queue.");
        if (active) setProducts(result.products ?? []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load the review queue.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function reviewProduct(product: Product, decision: "approve" | "reject") {
    const reason = rejectionReason.trim();
    if (decision === "reject" && !reason) {
      setError("Add a clear rejection reason before rejecting this product.");
      return;
    }
    setBusyProductId(product.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/products/${product.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          rejectionReason: decision === "reject" ? reason : undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Product review could not be completed.");
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setRejectingProductId(null);
      setRejectionReason("");
      setNotice(decision === "approve" ? `${product.name} approved and published.` : `${product.name} returned to the seller with feedback.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Product review could not be completed.");
    } finally {
      setBusyProductId(null);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <nav className="flex gap-4 text-[9px] font-bold uppercase tracking-widest">
            <span className="underline">Product review</span>
            <Link href="/admin/refunds" className="underline">Refunds</Link>
          </nav>
        </div>
        <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Seller operations</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Product review queue.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Review seller submissions before they become visible in the public catalogue. Rejections require actionable feedback for the seller.</p>

        {error && <p role="alert" className="mt-6 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-6 border border-green-200 bg-white p-4 text-sm text-green-700">{notice}</p>}

        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading products awaiting review...</p> :
          products.length === 0 ? (
            <div className="mt-8 border border-neutral-200 bg-white p-8">
              <h2 className="text-lg font-black uppercase">Queue clear.</h2>
              <p className="mt-2 text-sm text-neutral-500">There are no seller products awaiting review.</p>
            </div>
          ) : (
            <div className="mt-8 space-y-5">
              {products.map((product) => {
                const store = first(product.seller_stores);
                const category = first(product.categories);
                const images = [...(product.product_images ?? [])].sort((a, b) =>
                  Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order
                );
                const rejecting = rejectingProductId === product.id;
                const variants = (product.product_variants ?? []).filter((variant) => variant.is_active);
                return (
                  <article key={product.id} className="border border-neutral-200 bg-white p-4 sm:p-6">
                    <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                        {images.slice(0, 4).map((image) => (
                          <div key={image.id} className="relative aspect-square overflow-hidden bg-neutral-100">
                            <img src={image.image_url} alt={image.alt_text ?? product.name} className="h-full w-full object-cover" />
                            {image.is_primary && <span className="absolute left-2 top-2 bg-black px-2 py-1 text-[8px] font-bold uppercase text-white">Primary</span>}
                          </div>
                        ))}
                        {images.length === 0 && <div className="col-span-2 flex aspect-square items-center justify-center bg-neutral-100 text-xs text-neutral-500">No product images</div>}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">{store?.name ?? "Unknown store"} · {category?.name ?? "Uncategorised"}</p>
                            <h2 className="mt-2 text-xl font-black uppercase">{product.name}</h2>
                            <p className="mt-1 text-[9px] text-neutral-500">SKU: {product.sku ?? "Not supplied"} · Submitted {new Date(product.created_at).toLocaleDateString()}</p>
                          </div>
                          <p className="text-sm font-black">{money(product.price_cents, product.currency)}</p>
                        </div>
                        {product.description && <p className="mt-4 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-neutral-600">{product.description}</p>}
                        <div className="mt-4 flex flex-wrap gap-2 text-[9px] font-bold uppercase">
                          <span className="border border-neutral-200 px-3 py-2">{product.pricing_mode.replace(/_/g, " ")}</span>
                          <span className="border border-neutral-200 px-3 py-2">{variants.length} active variants</span>
                          <span className="border border-neutral-200 px-3 py-2">{images.length} images</span>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {variants.map((variant) => {
                            const inventory = first(variant.inventory);
                            const available = Math.max(0, (inventory?.quantity_on_hand ?? 0) - (inventory?.quantity_reserved ?? 0));
                            return <span key={variant.id} className="border border-neutral-100 bg-neutral-50 px-2 py-2 text-[9px] text-neutral-600">{variant.size ?? "One size"} · {variant.colour ?? "Standard"} · {available} available</span>;
                          })}
                        </div>
                        <div className="mt-6 flex flex-wrap gap-3 border-t border-neutral-100 pt-4">
                          <button type="button" disabled={busyProductId !== null} onClick={() => void reviewProduct(product, "approve")} className="bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">
                            {busyProductId === product.id ? "Saving..." : "Approve & publish"}
                          </button>
                          <button type="button" disabled={busyProductId !== null} onClick={() => { setRejectingProductId(rejecting ? null : product.id); setRejectionReason(""); setError(""); }} className="border border-neutral-300 px-5 py-3 text-[9px] font-bold uppercase tracking-widest disabled:opacity-40">
                            {rejecting ? "Cancel rejection" : "Reject with feedback"}
                          </button>
                        </div>
                        {rejecting && (
                          <div className="mt-4 border border-neutral-200 bg-neutral-50 p-4">
                            <label className="block text-[9px] font-bold uppercase tracking-wider">Reason for rejection
                              <textarea rows={3} maxLength={1000} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Explain what needs to change before this product can be published." className="mt-2 w-full border border-neutral-300 bg-white p-3 text-sm font-normal normal-case" />
                            </label>
                            <div className="mt-3 flex items-center justify-between gap-3">
                              <span className="text-[9px] text-neutral-500">{rejectionReason.trim().length}/1000 characters</span>
                              <button type="button" disabled={busyProductId !== null || rejectionReason.trim().length === 0} onClick={() => void reviewProduct(product, "reject")} className="bg-red-700 px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">Confirm rejection</button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
      </div>
    </main>
  );
}
