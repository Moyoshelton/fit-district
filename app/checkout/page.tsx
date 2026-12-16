"use client";

import Link from "next/link";
import { customerPaymentUiState, resolveCheckoutIdempotencyKey } from "../../lib/cart/validation";
import { useEffect, useState, type FormEvent } from "react";

type CartItem = { id: string; productName: string; sellerName: string; size: string; colour: string; quantity: number; lineTotalCents: number | null; purchasable: boolean; unavailableReason: string | null };
type Order = { order_id: string; order_number: string; checkout_session_id: string; currency: "USD"; subtotal_cents: number; delivery_cents: number; total_cents: number; paymentMethod?: "offline_beta" | "ecocash_eip"; replayed?: boolean };
type PaymentState = "idle" | "starting" | "pending" | "verifying" | "succeeded" | "failed";
const money = (cents: number) => `USD ${(cents / 100).toFixed(2)}`;
const PENDING_ORDER_KEY = "fit-district-pending-order-id";
const PAYMENTS_ENABLED = false; // Online payments are deferred for the controlled beta.

export default function CheckoutPage() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [subtotal, setSubtotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shipping, setShipping] = useState({ full_name: "", phone: "", address_line1: "", address_line2: "", city: "", province: "", postal_code: "", country: "Zimbabwe" });
  const [order, setOrder] = useState<Order | null>(null);
  const [ecoCashNumber, setEcoCashNumber] = useState("");
  const [paymentState, setPaymentState] = useState<PaymentState>("idle");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [verifiedReference, setVerifiedReference] = useState<string | null>(null);
  const [checkoutExpired, setCheckoutExpired] = useState(false);

  async function loadCart() {
    const response = await fetch("/api/cart", { cache: "no-store" });
    if (response.status === 401) { window.location.href = "/login?next=/checkout"; return; }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Unable to load your bag.");
    setItems(result.items ?? []);
    setSubtotal(result.subtotalCents ?? 0);
  }
  useEffect(() => {
    let active = true;
    async function restoreCheckout() {
      const requestedOrderId = new URLSearchParams(window.location.search).get("resumeOrder");
      const savedOrderId = requestedOrderId || window.sessionStorage.getItem(PENDING_ORDER_KEY);
      if (requestedOrderId) window.sessionStorage.setItem(PENDING_ORDER_KEY, requestedOrderId);
      if (savedOrderId) {
        const response = await fetch(`/api/orders/${savedOrderId}`, { cache: "no-store" });
        const result = await response.json();
        if (response.status === 401) {
          window.location.href = `/login?next=${encodeURIComponent(`/checkout?resumeOrder=${savedOrderId}`)}`;
          return;
        }
        if (response.ok && result.order) {
          const saved = result.order;
          if (!active) return;
          setOrder({
            order_id: saved.id,
            order_number: saved.orderNumber,
            checkout_session_id: "",
            currency: saved.currency,
            subtotal_cents: saved.subtotalCents,
            delivery_cents: saved.deliveryCents,
            total_cents: saved.totalCents,
            replayed: true,
          });
          if (saved.status === "cancelled" || saved.status === "expired") {
            setCheckoutExpired(true);
            setPaymentState("failed");
            setPaymentMessage("This checkout session has expired. Return to the shop and add the items again.");
            window.sessionStorage.removeItem(PENDING_ORDER_KEY);
          } else if (saved.paymentMethod === "offline_beta") {
            setPaymentState("idle");
            setPaymentMessage("Your order is placed. During beta, arrange payment and the delivery fee directly with the seller; no online payment is collected.");
          } else if (saved.paymentStatus === "succeeded") {
            setPaymentState("succeeded");
            setPaymentMessage("Your EcoCash payment is confirmed.");
            window.sessionStorage.removeItem(PENDING_ORDER_KEY);
          } else if (saved.paymentStatus === "failed") {
            setPaymentState("failed");
            setPaymentMessage("The last EcoCash attempt failed. You can safely try again.");
          } else if (["pending", "processing"].includes(saved.paymentStatus)) {
            setPaymentState("pending");
            setPaymentMessage("Your payment is still being confirmed. Verify its status before starting another charge.");
          } else {
            setPaymentState("idle");
            setPaymentMessage("Your order is reserved. Complete EcoCash payment to confirm it.");
          }
          return;
        }
        if (response.status !== 404) {
          throw new Error(result.error ?? "Unable to restore your pending order.");
        }
        window.sessionStorage.removeItem(PENDING_ORDER_KEY);
      }
      await loadCart();
    }

    void restoreCheckout()
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load your bag."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try {
      const key = resolveCheckoutIdempotencyKey(window.sessionStorage.getItem("fit-district-checkout-key"), `fd-${crypto.randomUUID()}`);
      window.sessionStorage.setItem("fit-district-checkout-key", key);
      const response = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ shippingAddress: shipping }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "We could not create your order.");
      setOrder({ ...(result as Order), paymentMethod: "offline_beta" });
      window.sessionStorage.setItem(PENDING_ORDER_KEY, result.order_id);
      window.sessionStorage.removeItem("fit-district-checkout-key");
      setPaymentMessage("Your order is placed. During beta, arrange payment and the delivery fee directly with the seller; no online payment is collected.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Checkout could not be completed."); }
  }

  async function verifyPayment() {
    if (!order) return;
    setPaymentState("verifying"); setPaymentMessage("Checking the transaction with EcoCash...");
    try {
      const response = await fetch("/api/payments/ecocash/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.order_id }) });
      const result = await response.json();
      const uiState = customerPaymentUiState(result.status);
      if (uiState === "succeeded" && response.ok) {
        setPaymentState("succeeded"); setVerifiedReference(typeof result.ecocashReference === "string" ? result.ecocashReference : null); setPaymentMessage("Payment verified. Your order is confirmed.");
        window.sessionStorage.removeItem(PENDING_ORDER_KEY);
      } else if (uiState === "failed") {
        setPaymentState("failed"); setPaymentMessage("EcoCash confirmed that this attempt failed. You can safely try again.");
      } else {
        setPaymentState("pending"); setPaymentMessage(result.message ?? "The payment is still being confirmed. Do not start another payment yet.");
      }
    } catch {
      setPaymentState("pending"); setPaymentMessage("We could not verify the payment just now. Your attempt remains unresolved; do not pay again until you verify its status.");
    }
  }

  async function startPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order || !["idle","failed"].includes(paymentState)) return;
    setPaymentState("starting"); setPaymentMessage("Sending a payment request to EcoCash...");
    try {
      const response = await fetch("/api/payments/ecocash", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.order_id, phoneNumber: ecoCashNumber }) });
      const result = await response.json();
      if (response.status === 409 && typeof result.error === "string" && /expired|not payable|closed/i.test(result.error)) { setCheckoutExpired(true); setPaymentState("failed"); setPaymentMessage("This checkout session has expired or closed. No new charge was started. Return to the shop and add the items again."); window.sessionStorage.removeItem(PENDING_ORDER_KEY); return; }
      if (result.status === "failed") { setPaymentState("failed"); setPaymentMessage(result.statusMessage ?? result.error ?? "EcoCash declined this payment. You may retry."); return; }
      if (!response.ok && [400, 404, 429].includes(response.status) && !result.paymentId) {
        setPaymentState("failed");
        setPaymentMessage(result.error ?? "The payment request was rejected before a charge was started. Check the number and try again.");
        return;
      }
      setPaymentState("pending"); setPaymentMessage(result.message ?? "Payment request submitted. Verifying the transaction...");
      await verifyPayment();
    } catch (cause) {
      setPaymentState("pending"); setPaymentMessage(cause instanceof Error ? cause.message : "The payment response was unclear. Verify before retrying.");
    }
  }

  const canPay = paymentState === "idle" || paymentState === "failed";
  const validCart = items.length > 0 && items.every((item) => item.purchasable && item.lineTotalCents !== null);

  return <main className="min-h-screen bg-white px-4 py-8 text-black"><div className="mx-auto max-w-3xl">
    <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
    <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">SECURE CHECKOUT</p><h1 className="mt-2 text-4xl font-black uppercase">ALMOST YOURS.</h1>
    {error && <p role="alert" className="mt-5 border border-red-200 p-3 text-sm text-red-700">{error}</p>}
    {loading ? <p className="py-10 text-sm text-neutral-500">Loading your bag...</p> : !order ? <div className="mt-7 grid gap-7 md:grid-cols-[1.2fr_.8fr]">
      <form onSubmit={placeOrder} className="space-y-4 border border-neutral-200 p-5"><h2 className="text-sm font-black uppercase">Delivery details</h2>
        {([["full_name","Full name","text"],["phone","Phone number","tel"],["address_line1","Street address","text"],["address_line2","Apartment / unit (optional)","text"],["city","City","text"],["province","Province (optional)","text"],["postal_code","Postal code (optional)","text"],["country","Country","text"]] as const).map(([key,label,type]) => <label key={key} className="block text-[9px] font-bold uppercase tracking-wider">{label}<input type={type} required={["full_name","phone","address_line1","city","country"].includes(key)} value={shipping[key]} onChange={(event) => setShipping((current) => ({ ...current, [key]: event.target.value }))} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>)}
        <button disabled={!validCart} className="w-full bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">Create order & continue</button>
        {!validCart && <p className="text-[9px] text-red-700">Your bag is empty or contains unavailable items. Return to your bag to update it.</p>}
      </form>
      <aside className="h-fit border border-neutral-200 p-5"><h2 className="text-sm font-black uppercase">Order summary</h2>
        {items.map((item) => <div key={item.id} className="mt-4 border-b border-neutral-100 pb-3 text-xs"><p className="font-bold">{item.productName}</p><p className="mt-1 text-[9px] text-neutral-500">{item.size} · {item.colour} · Qty {item.quantity}</p><p className="mt-1 font-bold">{item.lineTotalCents === null ? "Unavailable" : money(item.lineTotalCents)}</p></div>)}
        <div className="mt-4 flex justify-between text-xs"><span>Items subtotal</span><strong>{money(subtotal)}</strong></div><p className="mt-3 text-[9px] leading-5 text-neutral-500">During beta, any unconfigured delivery fee is confirmed directly with the seller and is not included in the order total.</p>
      </aside>
    </div> : <div className="mt-7 max-w-xl border border-neutral-200 p-5 sm:p-7">
      <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Order created</p><h2 className="mt-2 text-2xl font-black">{order.order_number}</h2>
      <div className="mt-5 space-y-2 border-y border-neutral-200 py-4 text-xs"><div className="flex justify-between"><span>Items</span><strong>{money(order.subtotal_cents)}</strong></div><div className="flex justify-between"><span>Delivery</span><strong>{order.delivery_cents > 0 ? money(order.delivery_cents) : "To be confirmed"}</strong></div><div className="flex justify-between text-sm"><span className="font-bold">Order total</span><strong>{money(order.total_cents)}</strong></div></div>
      {!PAYMENTS_ENABLED ? (checkoutExpired ? <div className="mt-6"><p role="status" className="font-bold text-red-700">This order is closed.</p><p className="mt-2 text-xs text-neutral-600">Return to the shop to place a new order.</p><Link href="/" className="mt-5 inline-flex bg-black px-5 py-4 text-[9px] font-bold uppercase tracking-widest text-white">Return to shop</Link></div> : <div className="mt-6 border border-neutral-200 p-4"><h3 className="text-sm font-black uppercase">Order placed</h3><p className="mt-2 text-xs leading-6 text-neutral-600">Online payments are not enabled during beta. Contact the seller to confirm delivery arrangements and agree on payment directly. No payment has been collected by FIT DISTRICT.</p><Link href={`/orders/${order.order_id}`} className="mt-5 inline-flex bg-black px-5 py-4 text-[9px] font-bold uppercase tracking-widest text-white">View order status</Link></div>) : paymentState === "succeeded" ? <div className="mt-6"><p role="status" className="font-bold text-green-700">Payment verified successfully.</p>{verifiedReference && <p className="mt-2 text-xs text-neutral-500">EcoCash reference: {verifiedReference}</p>}<Link href={`/orders/${order.order_id}`} className="mt-5 inline-flex bg-black px-5 py-4 text-[9px] font-bold uppercase tracking-widest text-white">View order status</Link></div> : <>
        <h3 className="mt-6 text-sm font-black uppercase">Pay with EcoCash</h3>
        <form onSubmit={startPayment} className="mt-4 space-y-3"><label className="block text-[9px] font-bold uppercase tracking-wider">Zimbabwean EcoCash number<input required type="tel" autoComplete="tel" placeholder="0771234567 or 263771234567" value={ecoCashNumber} onChange={(event) => setEcoCashNumber(event.target.value)} disabled={!canPay} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" /></label><p className="text-[9px] text-neutral-500">You will be charged exactly {money(order.total_cents)}. The amount comes from your server-created order.</p>{canPay && !checkoutExpired && <button className="w-full bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white">Request EcoCash payment</button>}{checkoutExpired && <Link href="/" className="inline-flex w-full justify-center bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white">Return to shop</Link>}</form>
        {(paymentState === "pending" || paymentState === "verifying" || paymentState === "starting") && <button type="button" onClick={() => void verifyPayment()} disabled={paymentState === "verifying" || paymentState === "starting"} className="mt-4 w-full border border-black p-4 text-[9px] font-bold uppercase tracking-widest disabled:opacity-40">{paymentState === "verifying" ? "Verifying..." : "Verify payment status"}</button>}
        {paymentMessage && <p role="status" className="mt-4 text-xs text-neutral-600">{paymentMessage}</p>}
        <p className="mt-5 text-[9px] leading-5 text-neutral-500">Payment is not considered successful until EcoCash verification confirms it. If the result is pending, do not initiate another charge.</p>
        <Link href={`/orders/${order.order_id}`} className="mt-4 inline-block text-[9px] font-bold uppercase underline">View order status and delivery details</Link>
      </>}
    </div>}
    <Link href="/" className="mt-7 inline-block text-[9px] font-bold uppercase underline">Continue browsing</Link>
  </div></main>;
}
