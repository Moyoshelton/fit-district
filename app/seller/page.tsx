"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

type Store = { id: string; name: string; status: string; accessRole?: string };
type Category = { id: string; name: string; slug?: string };
type Variant = {
  id?: string;
  size: string;
  colour: string;
  price_cents: number | null;
  is_active: boolean;
  inventory?: { quantity_on_hand: number; quantity_reserved: number } | { quantity_on_hand: number; quantity_reserved: number }[];
};
type Product = {
  id: string;
  store_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_cents: number | null;
  compare_at_price_cents: number | null;
  pricing_mode: "fixed" | "on_request";
  currency: "USD" | "BWP";
  status: string;
  rejection_reason: string | null;
  product_variants: Variant[];
  product_images: { id: string; image_url: string; is_primary: boolean }[];
};
type VariantDraft = { id?: string; size: string; colour: string; price: string; stock: string };

const blankVariant = (): VariantDraft => ({ size: "", colour: "", price: "", stock: "1" });
const moneyToCents = (value: string) => value.trim() === "" ? null : Math.round(Number(value) * 100);
const inventoryFor = (variant: Variant) => Array.isArray(variant.inventory) ? variant.inventory[0] : variant.inventory;

export default function SellerPage() {
  const supabase = createClient();
  const [stores, setStores] = useState<Store[]>([]);
  const [storeId, setStoreId] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [pricingMode, setPricingMode] = useState<"fixed" | "on_request">("fixed");
  const [currency, setCurrency] = useState<"USD" | "BWP">("USD");
  const [price, setPrice] = useState("");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([blankVariant()]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const selectedStore = useMemo(() => stores.find((store) => store.id === storeId) ?? null, [stores, storeId]);

  async function loadCatalogue(preferredStoreId?: string) {
    const response = await fetch("/api/seller/products", { cache: "no-store" });
    if (response.status === 401) {
      window.location.href = "/login?next=/seller";
      return;
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not load your catalogue.");
    const nextStores = (result.stores ?? []) as Store[];
    setStores(nextStores);
    setCategories((result.categories ?? []) as Category[]);
    const nextStoreId = preferredStoreId && nextStores.some((store) => store.id === preferredStoreId)
      ? preferredStoreId
      : storeId && nextStores.some((store) => store.id === storeId)
        ? storeId
        : nextStores[0]?.id ?? "";
    setStoreId(nextStoreId);
    setProducts(((result.products ?? []) as Product[]).filter((product) => !nextStoreId || product.store_id === nextStoreId));
  }

  useEffect(() => {
    void loadCatalogue().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load your store."))
      .finally(() => setLoading(false));
    // Initial session/catalogue load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh(store = storeId) {
    const response = await fetch(`/api/seller/products${store ? `?storeId=${encodeURIComponent(store)}` : ""}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not refresh your catalogue.");
    setProducts((result.products ?? []) as Product[]);
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setDescription("");
    setCategoryId("");
    setPricingMode("fixed");
    setCurrency("USD");
    setPrice("");
    setCompareAtPrice("");
    setVariants([blankVariant()]);
    setPhoto(null);
    const fileInput = document.getElementById("product-photo") as HTMLInputElement | null;
    if (fileInput) fileInput.value = "";
  }

  function editProduct(product: Product) {
    setEditingId(product.id);
    setName(product.name);
    setDescription(product.description ?? "");
    setCategoryId(product.category_id ?? "");
    setPricingMode(product.pricing_mode);
    setCurrency(product.currency);
    setPrice(product.price_cents === null ? "" : (product.price_cents / 100).toFixed(2));
    setCompareAtPrice(product.compare_at_price_cents === null ? "" : (product.compare_at_price_cents / 100).toFixed(2));
    const activeVariants = product.product_variants.filter((variant) => variant.is_active);
    setVariants(activeVariants.map((variant) => {
      const inventory = inventoryFor(variant);
      return {
        id: variant.id,
        size: variant.size,
        colour: variant.colour,
        price: variant.price_cents === null ? "" : (variant.price_cents / 100).toFixed(2),
        stock: String(inventory?.quantity_on_hand ?? 0),
      };
    }));
    setPhoto(null);
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStore) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const body = {
        storeId: selectedStore.id,
        name,
        description: description || null,
        categoryId: categoryId || null,
        pricingMode,
        currency,
        priceCents: pricingMode === "fixed" ? moneyToCents(price) : null,
        compareAtPriceCents: pricingMode === "fixed" ? moneyToCents(compareAtPrice) : null,
        variants: variants.map((variant) => ({
          ...(variant.id ? { id: variant.id } : {}),
          size: variant.size,
          colour: variant.colour,
          priceCents: pricingMode === "fixed" ? moneyToCents(variant.price) : null,
          stock: Number(variant.stock),
        })),
      };
      const response = await fetch(editingId ? `/api/seller/products/${editingId}` : "/api/seller/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Product could not be saved.");

      const productId = editingId ?? result.productId;
      if (photo) {
        const form = new FormData();
        form.set("file", photo);
        form.set("altText", name);
        form.set("isPrimary", "true");
        const imageResponse = await fetch(`/api/seller/products/${productId}/images`, { method: "POST", body: form });
        const imageResult = await imageResponse.json();
        if (!imageResponse.ok) throw new Error(`Product saved, but image upload failed: ${imageResult.error ?? "Please retry the image upload."}`);
      }
      setMessage(editingId ? "Product changes saved. Review status has been updated automatically." : "Product saved as a draft. Submit it for review when ready.");
      resetForm();
      await refresh(selectedStore.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save product.");
    } finally {
      setBusy(false);
    }
  }

  async function submitForReview(productId: string) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/seller/products/${productId}/submit`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Product could not be submitted.");
      setMessage("Product submitted for review. It will appear publicly after approval.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit product.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <button onClick={signOut} className="text-[9px] font-bold uppercase tracking-widest underline">Sign out</button>
        </div>
        <div className="mt-10">
          <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Seller space</p>
          <h1 className="mt-2 text-4xl font-black uppercase">Your store.</h1>
        </div>

        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading your catalogue...</p> : stores.length === 0 ? (
          <div className="mt-6 border border-neutral-200 bg-white p-6">
            <h2 className="font-bold">No approved store linked yet.</h2>
            <p className="mt-2 text-sm text-neutral-600">Submit your seller application. Once the team approves it and links your store, your catalogue tools will appear here.</p>
            <Link href="/sell" className="mt-4 inline-block bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white">Apply to sell</Link>
          </div>
        ) : (
          <>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border border-neutral-200 bg-white p-5">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Selected store</p>
                <h2 className="mt-1 text-lg font-black uppercase">{selectedStore?.name}</h2>
                <p className="mt-1 text-[9px] uppercase tracking-widest text-neutral-500">{selectedStore?.status} · {selectedStore?.accessRole ?? "seller"}</p>
              </div>
              {stores.length > 1 && (
                <select value={storeId} onChange={(event) => { setStoreId(event.target.value); void refresh(event.target.value).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not switch store.")); }} className="border border-neutral-300 bg-white p-3 text-xs">
                  {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
                </select>
              )}
            </div>

            {selectedStore?.status !== "approved" && <p className="mt-4 border border-neutral-200 bg-white p-4 text-sm text-neutral-600">Your store is awaiting approval. Catalogue publishing is unavailable until approval.</p>}
            {message && <p role="status" className="mt-4 border border-neutral-200 bg-white p-3 text-sm">{message}</p>}
            {error && <p role="alert" className="mt-4 border border-red-200 bg-white p-3 text-sm text-red-700">{error}</p>}

            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
              <form onSubmit={saveProduct} className="space-y-4 border border-neutral-200 bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-black uppercase">{editingId ? "Edit product" : "Add a product"}</h2>
                  {editingId && <button type="button" onClick={resetForm} className="text-[9px] font-bold uppercase underline">Cancel edit</button>}
                </div>
                <label className="block text-[9px] font-bold uppercase tracking-wider">Product name
                  <input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                </label>
                <label className="block text-[9px] font-bold uppercase tracking-wider">Description
                  <textarea rows={3} maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                </label>
                <label className="block text-[9px] font-bold uppercase tracking-wider">Category
                  <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="mt-2 w-full border border-neutral-300 bg-white p-3 text-sm font-normal normal-case">
                    <option value="">Choose category</option>
                    {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-[9px] font-bold uppercase tracking-wider">Pricing mode
                    <select value={pricingMode} onChange={(event) => setPricingMode(event.target.value as "fixed" | "on_request")} className="mt-2 w-full border border-neutral-300 bg-white p-3 text-sm font-normal normal-case">
                      <option value="fixed">Fixed price</option><option value="on_request">Price on request</option>
                    </select>
                  </label>
                  <label className="block text-[9px] font-bold uppercase tracking-wider">Currency
                    <select value={currency} onChange={(event) => setCurrency(event.target.value as "USD" | "BWP")} className="mt-2 w-full border border-neutral-300 bg-white p-3 text-sm font-normal normal-case">
                      <option value="USD">USD</option><option value="BWP">BWP</option>
                    </select>
                  </label>
                </div>
                {pricingMode === "fixed" && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-[9px] font-bold uppercase tracking-wider">Price ({currency})
                      <input required min="0.01" step="0.01" type="number" value={price} onChange={(event) => setPrice(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                    </label>
                    <label className="block text-[9px] font-bold uppercase tracking-wider">Compare-at ({currency})
                      <input min="0.01" step="0.01" type="number" value={compareAtPrice} onChange={(event) => setCompareAtPrice(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                    </label>
                  </div>
                )}
                <div className="space-y-3">
                  <div className="flex items-center justify-between"><p className="text-[9px] font-bold uppercase tracking-wider">Size / colour variants</p><button type="button" onClick={() => setVariants((current) => current.length < 50 ? [...current, blankVariant()] : current)} disabled={variants.length >= 50} className="text-[9px] font-bold uppercase underline disabled:opacity-40">Add variant</button></div>
                  {variants.map((variant, index) => (
                    <div key={variant.id ?? index} className="grid grid-cols-2 gap-2 border border-neutral-200 p-3">
                      <label className="text-[8px] font-bold uppercase">Size<input required maxLength={40} value={variant.size} onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, size: event.target.value } : item))} className="mt-1 w-full border border-neutral-300 p-2 text-xs font-normal normal-case" /></label>
                      <label className="text-[8px] font-bold uppercase">Colour<input required maxLength={40} value={variant.colour} onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, colour: event.target.value } : item))} className="mt-1 w-full border border-neutral-300 p-2 text-xs font-normal normal-case" /></label>
                      {pricingMode === "fixed" && <label className="text-[8px] font-bold uppercase">Override price ({currency})<input min="0.01" step="0.01" type="number" value={variant.price} onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, price: event.target.value } : item))} className="mt-1 w-full border border-neutral-300 p-2 text-xs font-normal normal-case" placeholder="Use base price" /></label>}
                      <label className="text-[8px] font-bold uppercase">Stock on hand<input required min="0" max="1000000" step="1" type="number" value={variant.stock} onChange={(event) => setVariants((current) => current.map((item, i) => i === index ? { ...item, stock: event.target.value } : item))} className="mt-1 w-full border border-neutral-300 p-2 text-xs font-normal normal-case" /></label>
                      {variants.length > 1 && <button type="button" onClick={() => setVariants((current) => current.filter((_, i) => i !== index))} className="justify-self-start text-[8px] font-bold uppercase text-red-700 underline">Remove variant</button>}
                    </div>
                  ))}
                </div>
                <label className="block text-[9px] font-bold uppercase tracking-wider">Product photo (optional)
                  <input id="product-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs font-normal normal-case" />
                  <span className="mt-1 block text-[8px] font-normal normal-case text-neutral-500">JPG, PNG or WebP · maximum 5 MB. Existing images are retained when editing.</span>
                </label>
                <button disabled={busy || selectedStore?.status !== "approved"} className="w-full bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">{busy ? "Saving..." : editingId ? "Save changes" : "Save product draft"}</button>
              </form>

              <section className="border border-neutral-200 bg-white p-5">
                <div className="flex items-center justify-between"><h2 className="text-sm font-black uppercase">Your catalogue ({products.length})</h2><button onClick={() => void refresh().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not refresh."))} className="text-[9px] font-bold uppercase underline">Refresh</button></div>
                <div className="mt-4 space-y-4">
                  {products.length === 0 && <p className="text-sm text-neutral-500">No products yet. Add your first design.</p>}
                  {products.map((product) => {
                    const displayPrice = product.pricing_mode === "on_request" ? "Price on request" : `${product.currency} ${((product.price_cents ?? 0) / 100).toFixed(2)}`;
                    return (
                      <article key={product.id} className="flex gap-3 border-b border-neutral-100 pb-4">
                        <div className="h-20 w-16 shrink-0 overflow-hidden bg-neutral-100">{product.product_images?.[0]?.image_url && <img src={product.product_images[0].image_url} alt="" className="h-full w-full object-cover" />}</div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold">{product.name}</p>
                          <p className="mt-1 text-[9px] uppercase text-neutral-500">{displayPrice} · {product.status}</p>
                          {product.rejection_reason && <p className="mt-1 text-[10px] text-red-700">Feedback: {product.rejection_reason}</p>}
                          <p className="mt-1 text-[9px] text-neutral-500">{product.product_variants.filter((variant) => variant.is_active).length} active variants</p>
                          <div className="mt-2 flex flex-wrap gap-3">
                            {product.status !== "archived" && <button onClick={() => editProduct(product)} className="text-[8px] font-bold uppercase underline">Edit</button>}
                            {(product.status === "draft" || product.status === "rejected") && <button disabled={busy || selectedStore?.status !== "approved"} onClick={() => void submitForReview(product.id)} className="text-[8px] font-bold uppercase underline disabled:opacity-40">Submit for review</button>}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
