"use client";

import Link from "next/link";
import { createClient } from "../../../lib/supabase/client";
import { useEffect, useState } from "react";

type Store = { id: string; name: string; ledgerBalanceCents: number; reservedPayoutCents: number; availableCents: number };
type LedgerEntry = { id: string; store_id: string; entry_type: string; amount_cents: number; currency: string; created_at: string };
type Payout = { id: string; store_id: string; amount_cents: number; currency: string; status: string; provider_reference: string | null; created_at: string };

const money = (cents: number, currency = "USD") => `${currency} ${(cents / 100).toFixed(2)}`;

export default function SellerFinancePage() {
  const supabase = createClient();

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert("Could not sign out. Please try again.");
      return;
    }
    window.location.assign("/");
  }

  const [stores, setStores] = useState<Store[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [storeId, setStoreId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/seller/finance", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login?next=/seller/finance"; return; }
      if (!response.ok) throw new Error(result.error ?? "Unable to load seller finance.");
      setStores(result.balances ?? []);
      setLedger(result.ledger ?? []);
      setPayouts(result.payouts ?? []);
      setStoreId((current) => result.balances?.some((store: Store) => store.id === current) ? current : result.balances?.[0]?.id ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load seller finance.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  const selected = stores.find((store) => store.id === storeId);
  const selectedLedger = ledger.filter((entry) => entry.store_id === storeId);
  const selectedPayouts = payouts.filter((entry) => entry.store_id === storeId);

  async function requestPayout() {
    if (!selected) return;
    const amountCents = Math.round(Number(amount) * 100);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) { setError("Enter a valid payout amount."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/seller/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, amountCents, note }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Payout request failed.");
      setAmount(""); setNote(""); setNotice("Payout request submitted for administrator review.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payout request failed.");
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <div className="flex items-center gap-4"><Link href="/seller" className="text-[9px] font-bold uppercase tracking-widest underline">Back to store</Link><button type="button" onClick={signOut} className="text-[9px] font-bold uppercase tracking-widest underline">Sign out</button></div>
        </div>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Seller workspace</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Finance.</h1>
        <p className="mt-2 max-w-2xl text-sm text-neutral-600">Your USD ledger, reserved payout requests and available balance. Payouts are reviewed and recorded by the FIT DISTRICT team.</p>
        {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading finance records...</p> : stores.length === 0 ? (
          <p className="mt-7 border border-neutral-200 bg-white p-6 text-sm text-neutral-600">No approved seller store is linked to this account.</p>
        ) : (
          <>
            {stores.length > 1 && <label className="mt-6 block max-w-sm text-[9px] font-bold uppercase">Store
              <select value={storeId} onChange={(event) => setStoreId(event.target.value)} className="mt-2 w-full border border-neutral-300 bg-white p-3 text-sm normal-case">
                {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
            </label>}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <article className="border border-neutral-200 bg-white p-5"><p className="text-[9px] font-bold uppercase text-neutral-500">Ledger balance</p><p className="mt-2 text-2xl font-black">{money(selected?.ledgerBalanceCents ?? 0)}</p></article>
              <article className="border border-neutral-200 bg-white p-5"><p className="text-[9px] font-bold uppercase text-neutral-500">Reserved payouts</p><p className="mt-2 text-2xl font-black">{money(selected?.reservedPayoutCents ?? 0)}</p></article>
              <article className="border border-neutral-200 bg-white p-5"><p className="text-[9px] font-bold uppercase text-neutral-500">Available balance</p><p className="mt-2 text-2xl font-black">{money(selected?.availableCents ?? 0)}</p></article>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
              <section className="border border-neutral-200 bg-white p-5">
                <h2 className="text-sm font-black uppercase">Request payout</h2>
                <p className="mt-2 text-xs leading-5 text-neutral-600">Requests reserve the amount until approved, rejected or paid. A transfer is not made automatically by this request.</p>
                <label className="mt-4 block text-[9px] font-bold uppercase">Amount (USD)
                  <input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm normal-case" />
                </label>
                <label className="mt-3 block text-[9px] font-bold uppercase">Note (optional)
                  <textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                </label>
                <button type="button" disabled={busy || !selected || (selected.availableCents ?? 0) <= 0} onClick={() => void requestPayout()} className="mt-4 w-full bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">{busy ? "Submitting..." : "Submit payout request"}</button>
              </section>
              <section className="border border-neutral-200 bg-white p-5">
                <h2 className="text-sm font-black uppercase">Payout history</h2>
                <div className="mt-4 space-y-3">
                  {selectedPayouts.length === 0 && <p className="text-sm text-neutral-500">No payout requests yet.</p>}
                  {selectedPayouts.map((payout) => <article key={payout.id} className="flex flex-wrap justify-between gap-3 border-b border-neutral-100 pb-3">
                    <div><p className="text-xs font-bold">{money(payout.amount_cents, payout.currency)}</p><p className="mt-1 text-[9px] text-neutral-500">{new Date(payout.created_at).toLocaleString()}</p>{payout.provider_reference && <p className="mt-1 text-[9px] text-neutral-500">Reference: {payout.provider_reference}</p>}</div>
                    <span className="text-[9px] font-bold uppercase">{payout.status}</span>
                  </article>)}
                </div>
              </section>
            </div>
            <section className="mt-6 border border-neutral-200 bg-white p-5">
              <h2 className="text-sm font-black uppercase">Ledger activity</h2>
              <div className="mt-4 space-y-3">
                {selectedLedger.length === 0 && <p className="text-sm text-neutral-500">No earnings or adjustments have been recorded.</p>}
                {selectedLedger.map((entry) => <article key={entry.id} className="flex flex-wrap justify-between gap-3 border-b border-neutral-100 pb-3">
                  <div><p className="text-xs font-bold uppercase">{entry.entry_type.replace(/_/g, " ")}</p><p className="mt-1 text-[9px] text-neutral-500">{new Date(entry.created_at).toLocaleString()}</p></div>
                  <strong className={entry.amount_cents < 0 ? "text-sm text-red-700" : "text-sm"}>{entry.amount_cents > 0 ? "+" : ""}{money(entry.amount_cents, entry.currency)}</strong>
                </article>)}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
