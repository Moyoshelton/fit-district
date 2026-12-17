"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Order = {
  id: string; orderNumber: string; status: string; currency: string; subtotalCents: number; deliveryCents: number; discountCents: number; totalCents: number;
  shippingAddress: { full_name?: string; phone?: string; address_line1?: string; address_line2?: string; city?: string; province?: string; postal_code?: string; country?: string };
  placedAt: string; paymentStatus: string; paymentMethod: string;
  items: { id: string; product_name: string; selected_size: string | null; selected_colour: string | null; unit_price_cents: number; quantity: number; line_total_cents: number }[];
  shipments: { id: string; status: string; delivery_method: string; package_reference: string | null; carrier_name: string | null; tracking_number: string | null; tracking_url: string | null; estimated_delivery_at: string | null; events: { id: string; status: string; publicNote: string | null; location: string | null; createdAt: string }[] }[];
};
const money = (cents: number, currency: string) => `${currency} ${(cents/100).toFixed(2)}`;

export default function OrderStatusPage({ params }: { params: Promise<{ orderId: string }> }) {
  const [orderId, setOrderId] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  useEffect(() => { let active = true; void params.then((value) => { if (active) setOrderId(value.orderId); }); return () => { active = false; }; }, [params]);
  useEffect(() => {
    if (!orderId) return;
    let active = true;
    fetch(`/api/orders/${orderId}`, { cache: "no-store" }).then(async (response) => {
      const result = await response.json();
      if (response.status === 401) { window.location.href = `/login?next=${encodeURIComponent(`/orders/${orderId}`)}`; return; }
      if (!response.ok) throw new Error(result.error ?? "Unable to load this order.");
      if (active) setOrder(result.order);
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load this order."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderId]);
  async function verifyPayment() {
    if (!orderId || checkingPayment) return;
    setCheckingPayment(true);
    setPaymentMessage("Checking the transaction with EcoCash...");
    try {
      const response = await fetch("/api/payments/ecocash/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const result = await response.json();
      if (response.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(`/orders/${orderId}`)}`;
        return;
      }
      if (result.status === "succeeded" && response.ok) {
        setPaymentMessage("EcoCash confirmed your payment. Your order is confirmed.");
      } else if (result.status === "failed") {
        setPaymentMessage(result.message ?? "EcoCash confirmed that this payment attempt failed. You can safely retry.");
      } else {
        setPaymentMessage(result.message ?? "Payment is still being confirmed. Do not start another charge yet.");
      }

      const refreshed = await fetch(`/api/orders/${orderId}`, { cache: "no-store" });
      const refreshedResult = await refreshed.json();
      if (refreshed.ok && refreshedResult.order) setOrder(refreshedResult.order);
    } catch {
      setPaymentMessage("We could not verify the payment just now. Your attempt remains unresolved; do not pay again until you verify its status.");
    } finally {
      setCheckingPayment(false);
    }
  }

  return <main className="min-h-screen bg-white px-4 py-8 text-black"><div className="mx-auto max-w-2xl">
    <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
    <p className="mt-12 text-[9px] font-bold uppercase tracking-widest text-neutral-500">ORDER STATUS</p><h1 className="mt-2 text-4xl font-black uppercase">YOUR ORDER.</h1>
    {loading && <p className="mt-8 text-sm text-neutral-500">Loading order details...</p>}
    {error && <p role="alert" className="mt-6 border border-red-200 p-4 text-sm text-red-700">{error}</p>}
    {order && <div className="mt-7 border border-neutral-200 p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[9px] uppercase tracking-widest text-neutral-500">Order number</p><h2 className="mt-1 text-2xl font-black">{order.orderNumber}</h2></div><span className="border border-neutral-300 px-3 py-2 text-[9px] font-bold uppercase">{order.status.replace(/_/g," ")}</span></div>
      <div className="mt-6 grid gap-4 border-y border-neutral-200 py-4 sm:grid-cols-2"><div><p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Payment</p><p className="mt-1 text-sm font-bold">{order.paymentMethod === "offline_beta" ? "Arrange directly with seller" : order.paymentStatus.replace(/_/g," ")}</p></div><div><p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Placed</p><p className="mt-1 text-sm">{new Date(order.placedAt).toLocaleString()}</p></div></div>
      {order.paymentMethod === "offline_beta" ? <div className="mt-4 border border-neutral-200 p-4"><p className="text-xs font-bold">Offline beta order.</p><p className="mt-1 text-[10px] leading-5 text-neutral-600">FIT DISTRICT has recorded your order, but has not collected payment. Contact the seller to agree on payment and delivery arrangements.</p></div> : null}
      {order.paymentMethod !== "offline_beta" && (order.paymentStatus === "pending" || order.paymentStatus === "processing") ? (
        <div className="mt-4 border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-bold">Payment is awaiting confirmation.</p>
          <p className="mt-1 text-[10px] text-neutral-600">Verify the original EcoCash attempt before trying another payment.</p>
          <button type="button" onClick={() => void verifyPayment()} disabled={checkingPayment} className="mt-3 bg-black px-4 py-3 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">
            {checkingPayment ? "Checking..." : "Verify EcoCash payment"}
          </button>
          {paymentMessage && <p role="status" className="mt-3 text-xs text-neutral-600">{paymentMessage}</p>}
        </div>
      ) : null}
      {order.paymentMethod !== "offline_beta" && order.status === "pending" && ["not_started", "failed"].includes(order.paymentStatus) ? (
        <div className="mt-4 border border-neutral-200 p-4">
          <p className="text-xs font-bold">No successful payment is recorded.</p>
          <p className="mt-1 text-[10px] text-neutral-600">You can return to checkout to start or retry EcoCash payment for this order.</p>
          <Link href={`/checkout?resumeOrder=${order.id}`} className="mt-3 inline-flex bg-black px-4 py-3 text-[9px] font-bold uppercase tracking-widest text-white">Continue payment</Link>
        </div>
      ) : null}
      <h3 className="mt-7 text-xs font-black uppercase">Delivery tracking</h3>
      {order.shipments?.length ? <div className="mt-3 space-y-4">{order.shipments.map((shipment) => <section key={shipment.id} className="border border-neutral-200 p-4">
        <div className="flex flex-wrap justify-between gap-2"><div><p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Package reference</p><p className="mt-1 text-sm font-black">{shipment.package_reference ?? "Shipment"}</p></div><span className="text-[9px] font-bold uppercase">{shipment.status.replace(/_/g," ")}</span></div>
        <p className="mt-2 text-[10px] text-neutral-600">{shipment.delivery_method.replace(/_/g," ")}{shipment.carrier_name ? " · "+shipment.carrier_name : ""}{shipment.tracking_number ? " · "+shipment.tracking_number : ""}</p>
        {shipment.estimated_delivery_at ? <p className="mt-2 text-[10px] text-neutral-600">Estimated delivery: {new Date(shipment.estimated_delivery_at).toLocaleString()}</p> : null}
        {shipment.tracking_url ? <a href={shipment.tracking_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[9px] font-bold uppercase underline">Open courier tracking</a> : null}
        <ol className="mt-4 space-y-3 border-l border-neutral-300 pl-4">{shipment.events.map((event) => <li key={event.id} className="relative"><p className="text-[10px] font-bold uppercase">{event.status.replace(/_/g," ")}</p>{event.publicNote ? <p className="mt-1 text-[10px] text-neutral-600">{event.publicNote}</p> : null}{event.location ? <p className="text-[9px] text-neutral-500">{event.location}</p> : null}<time className="text-[9px] text-neutral-400">{new Date(event.createdAt).toLocaleString()}</time></li>)}</ol>
      </section>)}</div> : <p className="mt-2 border border-neutral-200 p-4 text-[10px] leading-5 text-neutral-600">Your seller is preparing the order. Tracking details will appear here once FIT DISTRICT or the seller creates a shipment.</p>}
      <h3 className="mt-6 text-xs font-black uppercase">Items</h3>
      {order.items.map((item) => <div key={item.id} className="mt-4 flex justify-between gap-4 border-b border-neutral-100 pb-3 text-xs"><div><p className="font-bold">{item.product_name}</p><p className="mt-1 text-[9px] text-neutral-500">{item.selected_size ?? "—"} · {item.selected_colour ?? "—"} · Qty {item.quantity}</p></div><strong>{money(item.line_total_cents,order.currency)}</strong></div>)}
      <h3 className="mt-6 text-xs font-black uppercase">Delivery</h3><div className="mt-2 text-xs leading-6 text-neutral-600"><p className="font-bold text-black">{order.shippingAddress.full_name}</p><p>{order.shippingAddress.phone}</p><p>{order.shippingAddress.address_line1} {order.shippingAddress.address_line2}</p><p>{order.shippingAddress.city} {order.shippingAddress.province} {order.shippingAddress.postal_code}</p><p>{order.shippingAddress.country}</p></div>
      <div className="mt-6 space-y-2 border-t border-neutral-200 pt-4 text-xs"><div className="flex justify-between"><span>Subtotal</span><span>{money(order.subtotalCents,order.currency)}</span></div><div className="flex justify-between"><span>Delivery</span><span>{money(order.deliveryCents,order.currency)}</span></div><div className="flex justify-between text-sm font-black"><span>Total</span><span>{money(order.totalCents,order.currency)}</span></div></div>
    </div>}
    <div className="mt-7 flex flex-wrap gap-5"><Link href="/" className="text-[9px] font-bold uppercase underline">Back to FIT DISTRICT</Link><Link href="/account/orders" className="text-[9px] font-bold uppercase underline">View all orders</Link></div>
  </div></main>;
}
