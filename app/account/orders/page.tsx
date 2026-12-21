"use client";

import Link from "next/link";
import { createClient } from "../../../lib/supabase/client";
import { useEffect, useState } from "react";

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  currency: string;
  subtotalCents: number;
  deliveryCents: number;
  discountCents: number;
  totalCents: number;
  placedAt: string;
  paymentStatus: string;
};

const money = (cents: number, currency: string) => `${currency} ${(cents / 100).toFixed(2)}`;

export default function CustomerOrderHistoryPage() {
  const supabase = createClient();

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert("Could not sign out. Please try again.");
      return;
    }
    window.location.assign("/");
  }

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/account/orders", { cache: "no-store" });
        const result = await response.json();
        if (response.status === 401) {
          window.location.href = "/login?next=/account/orders";
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "Unable to load your orders.");
        if (active) setOrders(result.orders ?? []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load your orders.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-black">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <div className="flex items-center gap-4"><Link href="/account/settings" className="text-[9px] font-bold uppercase tracking-widest underline">Account settings</Link><Link href="/" className="text-[9px] font-bold uppercase tracking-widest underline">Continue shopping</Link><button type="button" onClick={signOut} className="text-[9px] font-bold uppercase tracking-widest underline">Sign out</button></div>
        </div>
        <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Your account</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Order history.</h1>
        <p className="mt-3 text-sm text-neutral-600">Your latest 50 orders and payment statuses.</p>

        {error && <p role="alert" className="mt-6 border border-red-200 p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading your orders...</p> : orders.length === 0 ? (
          <div className="mt-8 border border-neutral-200 p-7">
            <h2 className="text-lg font-black uppercase">No orders yet.</h2>
            <p className="mt-2 text-sm text-neutral-600">When you place an order, you will be able to track it here.</p>
            <Link href="/" className="mt-4 inline-block bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white">Explore the district</Link>
          </div>
        ) : (
          <div className="mt-7 space-y-3">
            {orders.map((order) => (
              <article key={order.id} className="flex flex-wrap items-center justify-between gap-4 border border-neutral-200 p-5">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">{order.orderNumber}</p>
                  <p className="mt-1 text-xs font-bold uppercase">{order.status.replace(/_/g, " ")}</p>
                  <p className="mt-1 text-[9px] text-neutral-500">{new Date(order.placedAt).toLocaleString()} · Payment: {order.paymentStatus.replace(/_/g, " ")}</p>
                </div>
                <div className="flex items-center gap-4">
                  <strong className="text-sm">{money(order.totalCents, order.currency)}</strong>
                  <Link href={`/orders/${order.id}`} className="border border-black px-4 py-3 text-[9px] font-bold uppercase tracking-widest">View order</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
