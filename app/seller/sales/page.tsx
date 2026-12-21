"use client";

import Link from "next/link";
import { createClient } from "../../../lib/supabase/client";
import { useEffect, useState } from "react";

type Sale = {
  id: string;
  storeName: string;
  sellerOrderNumber: string;
  orderNumber: string;
  grossSalesCents: number;
  confirmedAt: string | null;
};

const money = (cents: number) => `USD ${(cents / 100).toFixed(2)}`;

export default function SellerSalesPage() {
  const supabase = createClient();

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert("Could not sign out. Please try again.");
      return;
    }
    window.location.assign("/");
  }

  const [sales, setSales] = useState<Sale[]>([]);
  const [grossSales, setGrossSales] = useState(0);
  const [orderCount, setOrderCount] = useState(0);
  const [basis, setBasis] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadSales() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/seller/sales", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) {
        window.location.href = "/login?next=/seller/sales";
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Unable to load sales.");
      setSales(result.sales ?? []);
      setGrossSales(result.totals?.grossSalesCents ?? 0);
      setOrderCount(result.totals?.orderCount ?? 0);
      setBasis(result.basis ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load sales.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadSales(); }, []);

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <div className="flex items-center gap-4"><Link href="/seller" className="text-[9px] font-bold uppercase tracking-widest underline">Back to store</Link><button type="button" onClick={signOut} className="text-[9px] font-bold uppercase tracking-widest underline">Sign out</button></div>
        </div>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Seller workspace</p>
            <h1 className="mt-2 text-4xl font-black uppercase">Sales overview.</h1>
            <p className="mt-2 text-sm text-neutral-600">Confirmed customer orders containing products from your approved store.</p>
          </div>
          <button type="button" onClick={() => void loadSales()} disabled={loading} className="border border-black px-4 py-3 text-[9px] font-bold uppercase tracking-widest disabled:opacity-40">{loading ? "Refreshing..." : "Refresh sales"}</button>
        </div>
        {error && <p role="alert" className="mt-6 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <div className="border border-neutral-200 bg-white p-5">
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Gross confirmed sales</p>
            <p className="mt-2 text-3xl font-black">{money(grossSales)}</p>
          </div>
          <div className="border border-neutral-200 bg-white p-5">
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Confirmed seller orders</p>
            <p className="mt-2 text-3xl font-black">{orderCount}</p>
          </div>
        </div>
        <p className="mt-3 text-[10px] leading-5 text-neutral-500">{basis || "Figures are read-only and are not a payout or withdrawable balance."}</p>
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading sales...</p> : sales.length === 0 ? (
          <div className="mt-7 border border-neutral-200 bg-white p-7">
            <h2 className="text-sm font-black uppercase">No confirmed sales yet</h2>
            <p className="mt-2 text-sm text-neutral-600">Confirmed orders from your approved store will appear here.</p>
          </div>
        ) : (
          <div className="mt-7 overflow-x-auto border border-neutral-200 bg-white">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-[9px] uppercase tracking-widest text-neutral-500">
                <tr><th className="p-4">Seller order</th><th className="p-4">Store</th><th className="p-4">Confirmed</th><th className="p-4 text-right">Gross value</th></tr>
              </thead>
              <tbody>
                {sales.map((sale) => <tr key={sale.id} className="border-b border-neutral-100 last:border-0">
                  <td className="p-4"><strong>{sale.sellerOrderNumber}</strong><p className="mt-1 text-[9px] text-neutral-500">{sale.orderNumber}</p></td>
                  <td className="p-4">{sale.storeName}</td>
                  <td className="p-4">{sale.confirmedAt ? new Date(sale.confirmedAt).toLocaleDateString() : "—"}</td>
                  <td className="p-4 text-right font-bold">{money(sale.grossSalesCents)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
