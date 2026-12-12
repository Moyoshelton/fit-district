"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type SellerOrder = {
  id: string;
  sellerOrderNumber: string;
  status: string;
  subtotalCents: number;
  storeName: string;
  order: {
    orderNumber: string;
    status: string;
    currency: string;
    shippingAddress: {
      full_name?: string;
      phone?: string;
      address_line1?: string;
      address_line2?: string;
      city?: string;
      province?: string;
      postal_code?: string;
      country?: string;
    };
    createdAt: string;
  } | null;
  items: {
    id: string;
    product_name: string;
    sku: string | null;
    selected_size: string | null;
    selected_colour: string | null;
    quantity: number;
    unit_price_cents: number;
    line_total_cents: number;
  }[];
};

const money = (cents: number, currency: string) => `${currency} ${(cents / 100).toFixed(2)}`;

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  async function loadOrders() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/seller/orders", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) {
        window.location.href = "/login?next=/seller/orders";
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Unable to load seller orders.");
      setOrders(result.orders ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load seller orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadOrders(); }, []);

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <Link href="/seller" className="text-[9px] font-bold uppercase tracking-widest underline">Back to store</Link>
        </div>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Seller workspace</p>
            <h1 className="mt-2 text-4xl font-black uppercase">Order desk.</h1>
            <p className="mt-2 max-w-xl text-sm text-neutral-600">Review orders assigned to your approved store, check customer delivery details and prepare fulfilment.</p>
            <p role="note" className="mt-4 max-w-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Read-only workspace: seller status updates are not enabled yet. Order transitions must be confirmed against the live database rules before fulfilment actions can safely be added.</p>
          </div>
          <button type="button" onClick={() => void loadOrders()} disabled={loading} className="border border-black px-4 py-3 text-[9px] font-bold uppercase tracking-widest disabled:opacity-40">
            {loading ? "Refreshing..." : "Refresh orders"}
          </button>
        </div>

        {error && <p role="alert" className="mt-6 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading your orders...</p> : orders.length === 0 ? (
          <div className="mt-7 border border-neutral-200 bg-white p-7">
            <h2 className="text-sm font-black uppercase">No seller orders yet</h2>
            <p className="mt-2 text-sm text-neutral-600">Orders containing products from your approved store will appear here after checkout.</p>
            <Link href="/seller" className="mt-4 inline-block text-[9px] font-bold uppercase underline">Manage catalogue</Link>
          </div>
        ) : (
          <div className="mt-7 space-y-3">
            {orders.map((order) => {
              const open = expanded === order.id;
              const address = order.order?.shippingAddress;
              return (
                <article key={order.id} className="border border-neutral-200 bg-white">
                  <button type="button" onClick={() => setExpanded(open ? null : order.id)} aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-4 p-5 text-left">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">{order.storeName} · {order.sellerOrderNumber}</p>
                      <h2 className="mt-1 text-lg font-black">{order.order?.orderNumber ?? "Order details unavailable"}</h2>
                      <p className="mt-1 text-[9px] uppercase text-neutral-500">{order.items.length} line item(s) · {order.order?.createdAt ? new Date(order.order.createdAt).toLocaleString() : "Date unavailable"}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm font-black">{money(order.subtotalCents, order.order?.currency ?? "USD")}</p>
                        <p className="mt-1 text-[9px] font-bold uppercase text-neutral-500">Seller order · {order.status.replace(/_/g, " ")}</p>
                      </div>
                      <span aria-hidden="true" className="text-xl">{open ? "−" : "+"}</span>
                    </div>
                  </button>
                  {open && (
                    <div className="grid gap-6 border-t border-neutral-200 p-5 md:grid-cols-[1.2fr_.8fr]">
                      <section>
                        <h3 className="text-[9px] font-black uppercase tracking-widest">Items to fulfil</h3>
                        <div className="mt-3 space-y-3">
                          {order.items.map((item) => (
                            <div key={item.id} className="flex justify-between gap-4 border-b border-neutral-100 pb-3 text-xs">
                              <div>
                                <p className="font-bold">{item.product_name}</p>
                                <p className="mt-1 text-[9px] text-neutral-500">{item.sku ?? "No SKU"} · {item.selected_size ?? "—"} · {item.selected_colour ?? "—"} · Qty {item.quantity}</p>
                              </div>
                              <strong>{money(item.line_total_cents, order.order?.currency ?? "USD")}</strong>
                            </div>
                          ))}
                        </div>
                      </section>
                      <section>
                        <h3 className="text-[9px] font-black uppercase tracking-widest">Delivery destination</h3>
                        {address ? (
                          <div className="mt-3 text-xs leading-6 text-neutral-600">
                            <p className="font-bold text-black">{address.full_name}</p>
                            <p>{address.phone}</p>
                            <p>{address.address_line1} {address.address_line2}</p>
                            <p>{address.city} {address.province} {address.postal_code}</p>
                            <p>{address.country}</p>
                          </div>
                        ) : <p className="mt-3 text-xs text-neutral-500">Delivery details are unavailable.</p>}
                        <p className="mt-5 border border-neutral-200 p-3 text-[10px] leading-5 text-neutral-600">This view is read-only for now. Fulfilment status changes and seller payouts will be enabled only after their database rules are validated.</p>
                      </section>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
