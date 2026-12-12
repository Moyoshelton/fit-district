"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Payout = { id: string; amount_cents: number; currency: string; status: string; request_note: string | null; created_at: string; seller_stores: { name: string } | { name: string }[] | null };

const money = (cents: number, currency: string) => `${currency} ${(cents / 100).toFixed(2)}`;

export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/payouts", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login?next=/admin/payouts"; return; }
      if (!response.ok) throw new Error(result.error ?? "Unable to load payout requests.");
      setPayouts(result.payouts ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load payouts."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function update(payout: Payout, status: "approved" | "processing" | "paid" | "rejected") {
    let providerReference = "";
    if (status === "paid") {
      providerReference = window.prompt("Enter the completed transfer reference:")?.trim() ?? "";
      if (!providerReference) return;
    }
    setBusyId(payout.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/admin/payouts/${payout.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, providerReference }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Payout update failed.");
      setNotice(`Payout moved to ${status}.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Payout update failed."); }
    finally { setBusyId(null); }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><div className="flex gap-4"><Link href="/admin/seller-applications" className="text-[9px] font-bold uppercase underline">Seller applications</Link><Link href="/admin/settlements" className="text-[9px] font-bold uppercase underline">Settlements</Link><Link href="/admin/finance" className="text-[9px] font-bold uppercase underline">Finance settings</Link></div></div>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Platform administration</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Payout queue.</h1>
        <p className="mt-2 text-sm text-neutral-600">Mark a payout as paid only after the external transfer has actually completed and its reference is available.</p>
        {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading payout queue...</p> : payouts.length === 0 ? <p className="mt-7 border border-neutral-200 bg-white p-6 text-sm text-neutral-600">No payout requests.</p> : (
          <div className="mt-7 space-y-3">{payouts.map((payout) => {
            const store = Array.isArray(payout.seller_stores) ? payout.seller_stores[0] : payout.seller_stores;
            return <article key={payout.id} className="border border-neutral-200 bg-white p-5">
              <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-sm font-black uppercase">{store?.name ?? "Seller store"}</h2><p className="mt-1 text-xs">{money(payout.amount_cents, payout.currency)}</p><p className="mt-1 text-[9px] text-neutral-500">{new Date(payout.created_at).toLocaleString()} · {payout.id}</p>{payout.request_note && <p className="mt-2 text-xs text-neutral-600">{payout.request_note}</p>}</div><span className="text-[9px] font-bold uppercase">{payout.status}</span></div>
              <div className="mt-4 flex flex-wrap gap-2">
                {payout.status === "pending" && <><button disabled={busyId !== null} onClick={() => void update(payout, "approved")} className="bg-black px-4 py-3 text-[9px] font-bold uppercase text-white disabled:opacity-40">Approve</button><button disabled={busyId !== null} onClick={() => void update(payout, "rejected")} className="border border-red-700 px-4 py-3 text-[9px] font-bold uppercase text-red-700 disabled:opacity-40">Reject</button></>}
                {payout.status === "approved" && <><button disabled={busyId !== null} onClick={() => void update(payout, "processing")} className="bg-black px-4 py-3 text-[9px] font-bold uppercase text-white disabled:opacity-40">Mark processing</button><button disabled={busyId !== null} onClick={() => void update(payout, "rejected")} className="border border-red-700 px-4 py-3 text-[9px] font-bold uppercase text-red-700 disabled:opacity-40">Reject</button></>}
                {payout.status === "processing" && <><button disabled={busyId !== null} onClick={() => void update(payout, "paid")} className="bg-black px-4 py-3 text-[9px] font-bold uppercase text-white disabled:opacity-40">Confirm transfer paid</button><button disabled={busyId !== null} onClick={() => void update(payout, "rejected")} className="border border-red-700 px-4 py-3 text-[9px] font-bold uppercase text-red-700 disabled:opacity-40">Reject</button></>}
              </div>
            </article>;
          })}</div>
        )}
      </div>
    </main>
  );
}
