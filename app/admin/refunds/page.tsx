"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Refund = {
  id: string;
  amount_cents: number;
  reason: string;
  status: string;
  provider_reference: string | null;
  created_at: string;
  processed_at: string | null;
};

type Payment = {
  id: string;
  order_id: string;
  amount_cents: number;
  currency: string;
  status: string;
  provider_reference: string | null;
  created_at: string;
  orders: { order_number: string } | { order_number: string }[] | null;
  refunds: Refund[];
};

const money = (cents: number, currency = "USD") => `${currency} ${(cents / 100).toFixed(2)}`;
function orderNumber(value: Payment["orders"]) {
  const order = Array.isArray(value) ? value[0] : value;
  return order?.order_number ?? "Order";
}
function reservedRefundCents(refunds: Refund[]) {
  return refunds
    .filter((refund) => ["pending", "approved", "processed"].includes(refund.status))
    .reduce((total, refund) => total + refund.amount_cents, 0);
}
function decimalToCents(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

export default function AdminRefundsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadPayments() {
    const response = await fetch("/api/admin/refunds", { cache: "no-store" });
    const result = await response.json();
    if (response.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent("/admin/refunds")}`;
      return;
    }
    if (response.status === 403) throw new Error("Platform administrator access is required.");
    if (!response.ok) throw new Error(result.error ?? "Unable to load payment history.");
    setPayments(result.payments ?? []);
  }

  useEffect(() => {
    let active = true;
    void loadPayments()
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load payment history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function requestRefund(payment: Payment) {
    const amountCents = decimalToCents(amounts[payment.id] ?? "");
    const reason = (reasons[payment.id] ?? "").trim();
    const remaining = Math.max(0, payment.amount_cents - reservedRefundCents(payment.refunds ?? []));
    if (!amountCents || amountCents > remaining || reason.length < 5 || reason.length > 500) {
      setError(`Enter a valid refund amount up to ${money(remaining, payment.currency)} and a 5–500 character reason.`);
      return;
    }
    if (!window.confirm(`Submit a ${money(amountCents, payment.currency)} refund for ${orderNumber(payment.orders)}?`)) return;

    setBusyPaymentId(payment.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: payment.id, amountCents, reason }),
      });
      const result = await response.json();
      if (!response.ok && ![202, 402].includes(response.status)) throw new Error(result.error ?? "Refund request failed.");
      setNotice(
        result.status === "processed"
          ? `Refund processed for ${orderNumber(payment.orders)}.`
          : result.status === "failed"
            ? "EcoCash rejected the refund. The attempt is marked failed."
            : "Refund submitted. Its status will be reconciled with EcoCash."
      );
      setAmounts((current) => ({ ...current, [payment.id]: "" }));
      setReasons((current) => ({ ...current, [payment.id]: "" }));
      await loadPayments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Refund request failed.");
    } finally {
      setBusyPaymentId(null);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <nav className="flex gap-4 text-[9px] font-bold uppercase tracking-widest">
            <Link href="/admin/products" className="underline">Product review</Link>
            <span className="text-neutral-500">Refunds</span>
          </nav>
        </div>
        <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Platform administration</p>
        <h1 className="mt-2 text-4xl font-black uppercase">EcoCash refunds.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Review successful EcoCash payments, inspect refund history and submit partial or full refunds. Every request is validated against the remaining refundable balance on the server.</p>

        {error && <p role="alert" className="mt-6 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-6 border border-green-200 bg-white p-4 text-sm text-green-700">{notice}</p>}

        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading EcoCash payment history...</p> :
          payments.length === 0 ? (
            <div className="mt-8 border border-neutral-200 bg-white p-8">
              <h2 className="text-lg font-black uppercase">No refundable payments.</h2>
              <p className="mt-2 text-sm text-neutral-500">Successful EcoCash payments will appear here.</p>
            </div>
          ) : (
            <div className="mt-8 space-y-5">
              {payments.map((payment) => {
                const refunds = payment.refunds ?? [];
                const reserved = reservedRefundCents(refunds);
                const remaining = Math.max(0, payment.amount_cents - reserved);
                const refundAwaitingConfirmation = refunds.some((refund) => ["pending", "approved"].includes(refund.status));
                const canRefund = ["succeeded", "partially_refunded"].includes(payment.status) && remaining > 0 && !refundAwaitingConfirmation;
                return (
                  <article key={payment.id} className="border border-neutral-200 bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">{orderNumber(payment.orders)}</p>
                        <h2 className="mt-1 text-xl font-black">{money(payment.amount_cents, payment.currency)}</h2>
                        <p className="mt-1 text-[9px] text-neutral-500">Payment {payment.id} · {new Date(payment.created_at).toLocaleString()}</p>
                        {payment.provider_reference && <p className="mt-1 text-[9px] text-neutral-500">EcoCash reference: {payment.provider_reference}</p>}
                      </div>
                      <span className="border border-neutral-300 px-3 py-2 text-[9px] font-bold uppercase">{payment.status.replace(/_/g, " ")}</span>
                    </div>

                    <div className="mt-4 grid gap-3 border-y border-neutral-100 py-4 sm:grid-cols-3">
                      <div><p className="text-[9px] uppercase text-neutral-500">Refunds reserved / processed</p><p className="mt-1 text-sm font-bold">{money(reserved, payment.currency)}</p></div>
                      <div><p className="text-[9px] uppercase text-neutral-500">Remaining refundable</p><p className="mt-1 text-sm font-bold">{money(remaining, payment.currency)}</p></div>
                      <div><p className="text-[9px] uppercase text-neutral-500">Refund records</p><p className="mt-1 text-sm font-bold">{refunds.length}</p></div>
                    </div>

                    {refunds.length > 0 && (
                      <div className="mt-4">
                        <h3 className="text-[9px] font-black uppercase tracking-widest">Refund history</h3>
                        <div className="mt-2 space-y-2">
                          {refunds.map((refund) => (
                            <div key={refund.id} className="flex flex-wrap items-start justify-between gap-3 border border-neutral-100 bg-neutral-50 p-3 text-xs">
                              <div><p className="font-bold">{money(refund.amount_cents, payment.currency)} · {refund.status.replace(/_/g, " ")}</p><p className="mt-1 text-[10px] text-neutral-600">{refund.reason}</p><p className="mt-1 text-[9px] text-neutral-500">{new Date(refund.created_at).toLocaleString()}</p></div>
                              {refund.provider_reference && <span className="text-[9px] text-neutral-500">Ref: {refund.provider_reference}</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {canRefund ? (
                      <div className="mt-5 grid gap-3 border-t border-neutral-100 pt-4 md:grid-cols-[.7fr_1.3fr_auto] md:items-end">
                        <label className="block text-[9px] font-bold uppercase tracking-wider">Refund amount ({payment.currency})
                          <input inputMode="decimal" placeholder="0.00" value={amounts[payment.id] ?? ""} onChange={(event) => setAmounts((current) => ({ ...current, [payment.id]: event.target.value }))} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                        </label>
                        <label className="block text-[9px] font-bold uppercase tracking-wider">Reason
                          <input maxLength={500} placeholder="Reason for refund" value={reasons[payment.id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [payment.id]: event.target.value }))} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case" />
                        </label>
                        <button type="button" disabled={busyPaymentId !== null} onClick={() => void requestRefund(payment)} className="bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">
                          {busyPaymentId === payment.id ? "Submitting..." : "Request refund"}
                        </button>
                      </div>
                    ) : <p className="mt-4 text-[9px] text-neutral-500">{refundAwaitingConfirmation ? "A refund is already awaiting EcoCash confirmation." : "No refundable balance remains or the payment is not eligible for a new refund."}</p>}
                  </article>
                );
              })}
            </div>
          )}
      </div>
    </main>
  );
}
