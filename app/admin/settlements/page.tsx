"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Settlement = {
  id: string; storeName: string; sellerOrderNumber: string; orderNumber: string;
  subtotalCents: number; currency: string; settled: boolean; updatedAt: string;
};
const money = (cents: number, currency: string) => `${currency} ${(cents / 100).toFixed(2)}`;

export default function AdminSettlementsPage() {
  const [rows, setRows] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/settlements", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login?next=/admin/settlements"; return; }
      if (!response.ok) throw new Error(result.error ?? "Unable to load settlement queue.");
      setRows(result.settlements ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load settlements."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function settle(row: Settlement) {
    setBusyId(row.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/admin/seller-orders/${row.id}/settle`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Settlement could not be recorded.");
      setNotice(`${row.sellerOrderNumber} earnings recorded: ${money(result.net_earnings_cents, result.currency)} net.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Settlement failed."); }
    finally { setBusyId(null); }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><Link href="/admin/payouts" className="text-[9px] font-bold uppercase underline">Payout queue</Link></div>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Platform administration</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Seller settlements.</h1>
        <p className="mt-2 text-sm text-neutral-600">Record seller earnings only after delivery and confirmed USD payment. The configured commission is applied once per seller order.</p>
        <div className="mt-4 flex flex-wrap gap-4 text-[9px] font-bold uppercase underline"><Link href="/admin/seller-applications">Seller applications</Link><Link href="/admin/finance">Finance settings</Link><Link href="/admin/payouts">Payout queue</Link></div>
        {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading delivered orders...</p> : rows.length === 0 ? <p className="mt-7 border border-neutral-200 bg-white p-6 text-sm text-neutral-600">No eligible delivered seller orders are awaiting settlement.</p> : (
          <div className="mt-7 space-y-3">{rows.map((row) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-4 border border-neutral-200 bg-white p-5">
            <div><h2 className="text-sm font-black uppercase">{row.storeName}</h2><p className="mt-1 text-xs">{row.sellerOrderNumber} · {row.orderNumber}</p><p className="mt-1 text-xs font-bold">{money(row.subtotalCents, row.currency)}</p><p className="mt-1 text-[9px] text-neutral-500">Delivered {new Date(row.updatedAt).toLocaleString()}</p></div>
            {row.settled ? <span className="text-[9px] font-bold uppercase text-emerald-700">Ledger recorded</span> : <button type="button" disabled={busyId !== null} onClick={() => void settle(row)} className="bg-black px-4 py-3 text-[9px] font-bold uppercase text-white disabled:opacity-40">{busyId === row.id ? "Recording..." : "Record seller earnings"}</button>}
          </article>)}</div>
        )}
      </div>
    </main>
  );
}
