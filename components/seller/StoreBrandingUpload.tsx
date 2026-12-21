"use client";

import { useState } from "react";

type StoreBranding = { id: string; name: string; logo_url: string | null; banner_url: string | null };
type Props = { store: StoreBranding; onUpdated: (store: StoreBranding) => void };

export default function StoreBrandingUpload({ store, onUpdated }: Props) {
  const [busy, setBusy] = useState<"logo" | "banner" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function upload(kind: "logo" | "banner", file?: File) {
    if (!file) return;
    setBusy(kind); setError(""); setNotice("");
    try {
      const form = new FormData();
      form.set("kind", kind); form.set("file", file);
      const response = await fetch(`/api/seller/stores/${store.id}/branding`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Image upload failed.");
      onUpdated({ ...store, ...result.store });
      setNotice(kind === "logo" ? "Store logo updated." : "Store banner updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed.");
    } finally { setBusy(null); }
  }

  async function remove(kind: "logo" | "banner") {
    if (!window.confirm(`Remove this store ${kind}?`)) return;
    setBusy(kind); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/seller/stores/${store.id}/branding`, {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Image could not be removed.");
      onUpdated({ ...store, ...result.store });
      setNotice(result.warning ?? (kind === "logo" ? "Store logo removed." : "Store banner removed."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image could not be removed.");
    } finally { setBusy(null); }
  }

  return (
    <section className="mt-5 border border-neutral-200 bg-white p-5">
      <div>
        <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Store identity</p>
        <h2 className="mt-1 text-sm font-black uppercase">Logo & banner images</h2>
        <p className="mt-1 text-xs text-neutral-500">Logo: PDF, JPG, PNG or WebP · Banner: JPG, PNG or WebP · maximum 8 MB each.</p>
      </div>
      {notice && <p role="status" className="mt-3 text-xs text-green-700">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-[9px] font-bold uppercase tracking-wider">Brand logo</p>
          <div className="flex h-36 items-center justify-center overflow-hidden border border-neutral-200 bg-neutral-50 p-3">
            {store.logo_url ? (store.logo_url.toLowerCase().split("?")[0].endsWith(".pdf") ? <iframe title={`${store.name} logo preview`} src={`${store.logo_url}#toolbar=0&navpanes=0&scrollbar=0&page=1&view=FitH`} className="h-full w-full border-0" /> : <img src={store.logo_url} alt={`${store.name} logo`} className="max-h-full max-w-full object-contain" />) : <span className="text-xs text-neutral-400">No logo uploaded</span>}
          </div>
          <label className="mt-3 block text-[9px] font-bold uppercase">Upload or replace logo
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy !== null} onChange={(event) => { void upload("logo", event.target.files?.[0]); event.target.value = ""; }} className="mt-2 block w-full text-xs font-normal normal-case" />
          </label>
          {store.logo_url && <button type="button" disabled={busy !== null} onClick={() => void remove("logo")} className="mt-2 text-[9px] font-bold uppercase text-red-700 underline disabled:opacity-40">Remove logo</button>}
        </div>
        <div>
          <p className="mb-2 text-[9px] font-bold uppercase tracking-wider">Store banner</p>
          <div className="flex aspect-[16/7] items-center justify-center overflow-hidden border border-neutral-200 bg-neutral-50">
            {store.banner_url ? <img src={store.banner_url} alt={`${store.name} banner`} className="h-full w-full object-cover" /> : <span className="text-xs text-neutral-400">No banner uploaded</span>}
          </div>
          <label className="mt-3 block text-[9px] font-bold uppercase">Upload or replace banner
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy !== null} onChange={(event) => { void upload("banner", event.target.files?.[0]); event.target.value = ""; }} className="mt-2 block w-full text-xs font-normal normal-case" />
          </label>
          {store.banner_url && <button type="button" disabled={busy !== null} onClick={() => void remove("banner")} className="mt-2 text-[9px] font-bold uppercase text-red-700 underline disabled:opacity-40">Remove banner</button>}
        </div>
      </div>
      {busy && <p className="mt-3 text-[9px] text-neutral-500">Saving {busy}...</p>}
    </section>
  );
}
