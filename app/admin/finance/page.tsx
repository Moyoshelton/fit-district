"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Settings = { commission_bps: number; is_configured: boolean; updated_at: string | null };

export default function AdminFinancePage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [basisPoints, setBasisPoints] = useState("0");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/finance/commission", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login?next=/admin/finance"; return; }
      if (!response.ok) throw new Error(result.error ?? "Unable to load finance settings.");
      setSettings(result.settings ?? null);
      setBasisPoints(String(result.settings?.commission_bps ?? 0));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load finance settings."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function save() {
    const value = Number(basisPoints);
    if (!Number.isInteger(value) || value < 0 || value > 10000) { setError("Enter an integer from 0 to 10000 basis points."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/finance/commission", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commissionBps: value }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Commission settings could not be saved.");
      setNotice("Platform commission settings saved.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save commission settings."); }
    finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><Link href="/admin/seller-applications" className="text-[9px] font-bold uppercase underline">Seller applications</Link></div>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Platform administration</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Finance settings.</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-600">Set the platform commission used when delivered seller orders are added to the financial ledger. The value is stored in basis points: 100 bps = 1%.</p>
        {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading settings...</p> : (
          <section className="mt-7 border border-neutral-200 bg-white p-6">
            <p className="text-[9px] font-bold uppercase text-neutral-500">Current configuration</p>
            <p className="mt-2 text-3xl font-black">{settings?.is_configured ? `${(settings.commission_bps / 100).toFixed(2)}%` : "Not configured"}</p>
            <p className="mt-2 text-xs text-neutral-600">{settings?.is_configured ? `Updated ${settings.updated_at ? new Date(settings.updated_at).toLocaleString() : "previously"}` : "Seller earnings cannot be settled until a rate is configured."}</p>
            <label className="mt-6 block text-[9px] font-bold uppercase">Commission (basis points)
              <input type="number" min="0" max="10000" step="1" value={basisPoints} onChange={(event) => setBasisPoints(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm normal-case" />
            </label>
            <p className="mt-2 text-[10px] text-neutral-500">Example: 500 = 5%. Choose the commercial rate approved by the business. No rate is preselected by this system.</p>
            <button type="button" disabled={busy} onClick={() => void save()} className="mt-5 bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">{busy ? "Saving..." : "Save commission rate"}</button>
          </section>
        )}
        <div className="mt-5 flex gap-4 text-[9px] font-bold uppercase underline"><Link href="/admin/settlements">Seller settlements</Link><Link href="/admin/payouts">Payout queue</Link></div>
      </div>
    </main>
  );
}
