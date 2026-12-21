"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import StoreBrandingUpload from "../../components/seller/StoreBrandingUpload";

type Store = { id: string; name: string; status: string; logo_url: string | null; banner_url: string | null; accessRole?: string };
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
  product_images: { id: string; image_url: string; alt_text?: string | null; display_order?: number; is_primary: boolean }[];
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
  const [galleryOpenProductId, setGalleryOpenProductId] = useState<string | null>(null);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [galleryNotice, setGalleryNotice] = useState("");
  const [galleryError, setGalleryError] = useState("");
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

  async function uploadGalleryImages(product: Product) {
    const remaining = Math.max(0, 10 - (product.product_images?.length ?? 0));
    if (galleryFiles.length === 0) return;
    if (galleryFiles.length > remaining) {
      setGalleryError(`You can add only ${remaining} more image(s) to this product.`);
      return;
    }
    setGalleryBusy(true);
    setGalleryNotice("");
    setGalleryError("");
    let uploaded = 0;
    try {
      for (const file of galleryFiles) {
        const form = new FormData();
        form.set("file", file);
        form.set("altText", product.name);
        form.set("isPrimary", String((product.product_images?.length ?? 0) === 0 && uploaded === 0));
        const response = await fetch(`/api/seller/products/${product.id}/images`, { method: "POST", body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "An image could not be uploaded.");
        uploaded += 1;
      }
      setGalleryNotice(`${uploaded} image(s) uploaded successfully.`);
      setGalleryFiles([]);
      const input = document.getElementById(`gallery-${product.id}`) as HTMLInputElement | null;
      if (input) input.value = "";
      await refresh(product.store_id);
    } catch (cause) {
      const remainingFiles = galleryFiles.slice(uploaded);
      setGalleryFiles(remainingFiles);
      const input = document.getElementById(`gallery-${product.id}`) as HTMLInputElement | null;
      if (input) input.value = "";
      const detail = cause instanceof Error ? cause.message : "Upload failed.";
      setGalleryError(
        uploaded === galleryFiles.length
          ? `${uploaded} image(s) uploaded, but the catalogue could not refresh. ${detail}`
          : `${uploaded} of ${galleryFiles.length} image(s) uploaded. The remaining ${remainingFiles.length} file(s) are still selected. ${detail}`
      );
      if (uploaded > 0) await refresh(product.store_id).catch(() => undefined);
    } finally {
      setGalleryBusy(false);
    }
  }

  async function makePrimaryImage(product: Product, imageId: string) {
    setGalleryBusy(true);
    setGalleryNotice("");
    setGalleryError("");
    try {
      const response = await fetch(`/api/seller/products/${product.id}/images/${imageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPrimary: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update the primary image.");
      setGalleryNotice("Primary product image updated.");
      await refresh(product.store_id);
    } catch (cause) {
      setGalleryError(cause instanceof Error ? cause.message : "Could not update the primary image.");
    } finally {
      setGalleryBusy(false);
    }
  }

  async function deleteGalleryImage(product: Product, imageId: string) {
    if (!window.confirm("Delete this product image? This cannot be undone.")) return;
    setGalleryBusy(true);
    setGalleryNotice("");
    setGalleryError("");
    try {
      const response = await fetch(`/api/seller/products/${product.id}/images/${imageId}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not delete the product image.");
      setGalleryNotice(result.warning ?? "Product image deleted.");
      await refresh(product.store_id);
    } catch (cause) {
      setGalleryError(cause instanceof Error ? cause.message : "Could not delete the product image.");
    } finally {
      setGalleryBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <main className="fd-seller-dashboard min-h-screen bg-[#f5f4f1] px-4 py-6 text-black sm:px-6 sm:py-9">
      <div className="mx-auto max-w-6xl">
        <div className="fd-seller-topbar flex items-center justify-between">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <nav aria-label="Seller workspace" className="fd-seller-nav"><Link href="/">Browse marketplace</Link><Link href="/seller/orders">Order desk</Link><Link href="/seller/sales">Sales</Link><Link href="/seller/finance">Finance</Link><button type="button" onClick={signOut}>Sign out</button></nav>
        </div>
        <div className="fd-seller-heading mt-8 sm:mt-12">
          <p className="text-[9px] font-black uppercase tracking-[.24em] text-neutral-500">FIT DISTRICT / SELLER STUDIO</p>
          <h1 className="mt-2 text-4xl font-black uppercase tracking-[-.075em] sm:text-6xl">Your store.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-500">Manage your collection, product presentation and orders from one workspace.</p>
        </div>

        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading your catalogue...</p> : stores.length === 0 ? (
          <div className="mt-6 border border-neutral-200 bg-white p-6">
            <h2 className="font-bold">No approved store linked yet.</h2>
            <p className="mt-2 text-sm text-neutral-600">Submit your seller application. Once the team approves it and links your store, your catalogue tools will appear here.</p>
            <Link href="/sell" className="mt-4 inline-block bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white">Apply to sell</Link>
          </div>
        ) : (
          <>
            <div className="fd-seller-store-panel mt-7 flex flex-wrap items-center justify-between gap-4 border border-neutral-200 bg-white p-5 sm:p-7">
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

            {selectedStore?.accessRole === "owner" ? (
              <StoreBrandingUpload
                store={selectedStore}
                onUpdated={(updated) => setStores((current) => current.map((store) => store.id === updated.id ? { ...store, logo_url: updated.logo_url, banner_url: updated.banner_url } : store))}
              />
            ) : (
              <p className="mt-5 border border-neutral-200 bg-white p-4 text-xs text-neutral-500">Only the store owner can update brand identity images.</p>
            )}

            <div className="fd-seller-metrics mt-4 grid grid-cols-3 gap-2 sm:gap-4">
              <div className="border border-neutral-200 bg-white p-3 sm:p-5"><p className="text-[8px] font-black uppercase tracking-widest text-neutral-500 sm:text-[9px]">Catalogue</p><p className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{products.length}</p><p className="mt-1 text-[8px] uppercase tracking-wider text-neutral-400">Total pieces</p></div>
              <div className="border border-neutral-200 bg-white p-3 sm:p-5"><p className="text-[8px] font-black uppercase tracking-widest text-neutral-500 sm:text-[9px]">Published</p><p className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{products.filter((item) => item.status === "published").length}</p><p className="mt-1 text-[8px] uppercase tracking-wider text-neutral-400">Live on district</p></div>
              <div className="border border-neutral-200 bg-white p-3 sm:p-5"><p className="text-[8px] font-black uppercase tracking-widest text-neutral-500 sm:text-[9px]">In review</p><p className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{products.filter((item) => item.status === "submitted" || item.status === "pending_review").length}</p><p className="mt-1 text-[8px] uppercase tracking-wider text-neutral-400">Awaiting approval</p></div>
            </div>

            {selectedStore?.status !== "approved" && <p className="mt-4 border border-neutral-200 bg-white p-4 text-sm text-neutral-600">Your store is awaiting approval. Catalogue publishing is unavailable until approval.</p>}
            {message && <p role="status" className="mt-4 border border-neutral-200 bg-white p-3 text-sm">{message}</p>}
            {error && <p role="alert" className="mt-4 border border-red-200 bg-white p-3 text-sm text-red-700">{error}</p>}

            <div className="fd-seller-workspace mt-7 grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)]">
              <form onSubmit={saveProduct} className="fd-seller-panel space-y-4 border border-neutral-200 bg-white p-5 sm:p-7">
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

              <section className="fd-seller-panel border border-neutral-200 bg-white p-5 sm:p-7">
                <div className="flex items-center justify-between"><h2 className="text-sm font-black uppercase">Your catalogue ({products.length})</h2><button onClick={() => void refresh().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not refresh."))} className="text-[9px] font-bold uppercase underline">Refresh</button></div>
                <div className="mt-4 space-y-4">
                  {products.length === 0 && <p className="text-sm text-neutral-500">No products yet. Add your first design.</p>}
                  {products.map((product) => {
                    const displayPrice = product.pricing_mode === "on_request" ? "Price on request" : `${product.currency} ${((product.price_cents ?? 0) / 100).toFixed(2)}`;
                    const images = [...(product.product_images ?? [])].sort((a, b) =>
                      Number(b.is_primary) - Number(a.is_primary) || (a.display_order ?? 0) - (b.display_order ?? 0)
                    );
                    const galleryOpen = galleryOpenProductId === product.id;
                    return (
                      <article key={product.id} className="fd-seller-product-row border-b border-neutral-100 pb-5">
                        <div className="flex gap-3">
                          <div className="h-28 w-24 shrink-0 overflow-hidden bg-neutral-100 sm:h-32 sm:w-28">
                            {images[0]?.image_url && <img src={images[0].image_url} alt={images[0].alt_text ?? product.name} className="h-full w-full object-contain p-2" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold">{product.name}</p>
                            <p className="mt-1 text-[9px] uppercase text-neutral-500">{displayPrice} · {product.status}</p>
                            {product.rejection_reason && <p className="mt-1 text-[10px] text-red-700">Feedback: {product.rejection_reason}</p>}
                            <p className="mt-1 text-[9px] text-neutral-500">{product.product_variants.filter((variant) => variant.is_active).length} active variants · {images.length}/10 images</p>
                            <div className="mt-2 flex flex-wrap gap-3">
                              {product.status === "published" && <Link href={`/products/${product.id}`} className="text-[8px] font-bold uppercase underline">View live page ↗</Link>}
                              {product.status !== "archived" && <button onClick={() => editProduct(product)} className="text-[8px] font-bold uppercase underline">Edit</button>}
                              {(product.status === "draft" || product.status === "rejected") && <button disabled={busy || selectedStore?.status !== "approved"} onClick={() => void submitForReview(product.id)} className="text-[8px] font-bold uppercase underline disabled:opacity-40">Submit for review</button>}
                              <button type="button" onClick={() => { setGalleryOpenProductId(galleryOpen ? null : product.id); setGalleryFiles([]); setGalleryNotice(""); setGalleryError(""); }} className="text-[8px] font-bold uppercase underline">
                                {galleryOpen ? "Close image gallery" : "Manage images"}
                              </button>
                            </div>
                          </div>
                        </div>
                        {galleryOpen && (
                          <div className="mt-4 border border-neutral-200 bg-neutral-50 p-3">
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-[9px] font-black uppercase tracking-wider">Product image gallery</p>
                              <span className="text-[8px] text-neutral-500">{images.length} of 10 images</span>
                            </div>
                            {galleryNotice && <p role="status" className="mt-3 text-xs text-green-700">{galleryNotice}</p>}
                            {galleryError && <p role="alert" className="mt-3 text-xs text-red-700">{galleryError}</p>}
                            {images.length > 0 ? (
                              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                {images.map((image) => (
                                  <div key={image.id} className="overflow-hidden border border-neutral-200 bg-white">
                                    <div className="relative aspect-square bg-neutral-100">
                                      <img src={image.image_url} alt={image.alt_text ?? product.name} className="h-full w-full object-cover" />
                                      {image.is_primary && <span className="absolute left-2 top-2 bg-black px-2 py-1 text-[8px] font-bold uppercase text-white">Primary</span>}
                                    </div>
                                    <div className="space-y-2 p-2">
                                      {!image.is_primary && <button type="button" disabled={galleryBusy} onClick={() => void makePrimaryImage(product, image.id)} className="block text-left text-[8px] font-bold uppercase underline disabled:opacity-40">Make primary</button>}
                                      <button type="button" disabled={galleryBusy} onClick={() => void deleteGalleryImage(product, image.id)} className="block text-left text-[8px] font-bold uppercase text-red-700 underline disabled:opacity-40">Delete image</button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : <p className="mt-3 text-xs text-neutral-500">No images uploaded yet. Add the first product image below.</p>}
                            {images.length < 10 && (
                              <div className="mt-4 border-t border-neutral-200 pt-3">
                                <label className="block text-[8px] font-bold uppercase tracking-wider">Add images
                                  <input
                                    id={`gallery-${product.id}`}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    disabled={galleryBusy}
                                    onChange={(event) => setGalleryFiles(Array.from(event.target.files ?? []))}
                                    className="mt-2 block w-full text-xs font-normal normal-case"
                                  />
                                </label>
                                <p className="mt-1 text-[8px] text-neutral-500">JPG, PNG or WebP · up to 5 MB each · maximum 10 images per product.</p>
                                {galleryFiles.length > 0 && <p className="mt-2 text-[9px] text-neutral-600">{galleryFiles.length} file(s) selected.</p>}
                                <button type="button" disabled={galleryBusy || galleryFiles.length === 0 || selectedStore?.status !== "approved"} onClick={() => void uploadGalleryImages(product)} className="mt-3 bg-black px-4 py-3 text-[8px] font-bold uppercase tracking-widest text-white disabled:opacity-40">
                                  {galleryBusy ? "Working..." : "Upload selected images"}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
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
