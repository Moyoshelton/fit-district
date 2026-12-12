"use client";

import { useEffect, useMemo, useState } from "react";

type Variant = { id: string; size: string; colour: string; priceCents: number; availableQuantity: number; available: boolean };
type Props = { productId: string; productName: string; onClose: () => void; onAdd: (variantId: string, quantity: number) => Promise<void> };

export default function ProductPurchaseModal({ productId, productName, onClose, onAdd }: Props) {
  const [variants, setVariants] = useState<Variant[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/catalogue/products/${productId}/variants`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Unable to load available options.");
        if (active) {
          const available = (result.variants ?? []) as Variant[];
          setVariants(available);
          setSelectedId(available.find((variant) => variant.available)?.id ?? "");
        }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load available options."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [productId]);

  const selected = useMemo(() => variants.find((variant) => variant.id === selectedId) ?? null, [variants, selectedId]);
  const sizes = [...new Set(variants.map((variant) => variant.size))];
  const colours = [...new Set(variants.map((variant) => variant.colour))];

  async function add() {
    if (!selected || !selected.available || quantity > selected.availableQuantity) return;
    setBusy(true); setError("");
    try { await onAdd(selected.id, quantity); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to add this variant."); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Choose options for ${productName}`}>
      <div className="w-full max-w-lg bg-white p-5 text-black sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">SELECT YOUR FIT</p><h2 className="mt-1 text-xl font-black uppercase">{productName}</h2></div>
          <button type="button" onClick={onClose} aria-label="Close product options" className="text-2xl leading-none">×</button>
        </div>
        {loading ? <p className="py-8 text-sm text-neutral-500">Checking available sizes and colours...</p> : error && variants.length === 0 ? <p role="alert" className="py-6 text-sm text-red-700">{error}</p> : variants.length === 0 ? <p className="py-6 text-sm text-neutral-500">No active variants are available.</p> : (
          <>
            <p className="mt-6 text-[9px] font-bold uppercase tracking-widest">Available sizes</p>
            <div className="mt-2 flex flex-wrap gap-2">{sizes.map((size) => <span key={size} className="border border-neutral-200 px-3 py-2 text-xs">{size}</span>)}</div>
            <p className="mt-5 text-[9px] font-bold uppercase tracking-widest">Choose size and colour</p>
            <div className="mt-2 grid max-h-52 grid-cols-1 gap-2 overflow-y-auto">
              {variants.map((variant) => <button key={variant.id} type="button" disabled={!variant.available} onClick={() => { setSelectedId(variant.id); setQuantity(1); }} className={`flex items-center justify-between border p-3 text-left text-xs ${selectedId === variant.id ? "border-black bg-neutral-100" : "border-neutral-200"} disabled:cursor-not-allowed disabled:opacity-35`}>
                <span><strong>{variant.size}</strong> · {variant.colour}{!variant.available && <span className="ml-2 text-[9px] uppercase text-neutral-500">Out of stock</span>}</span>
                <span className="font-bold">USD {(variant.priceCents / 100).toFixed(2)}</span>
              </button>)}
            </div>
            {selected && <div className="mt-5 flex items-center justify-between gap-4">
              <div><p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Available: {selected.availableQuantity}</p><p className="mt-1 text-lg font-black">USD {(selected.priceCents / 100).toFixed(2)}</p></div>
              <label className="text-[9px] font-bold uppercase tracking-widest">Quantity<select value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="ml-2 border border-neutral-300 bg-white p-2 text-xs">{Array.from({ length: Math.min(25, selected.availableQuantity) }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            </div>}
            {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
            <button type="button" disabled={!selected?.available || busy} onClick={() => void add()} className="mt-6 w-full bg-black px-5 py-4 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">{busy ? "Adding..." : "Add selected variant to bag"}</button>
          </>
        )}
      </div>
    </div>
  );
}
