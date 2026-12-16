"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Application = {
  id: string;
  user_id: string;
  business_name: string;
  description: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: "pending" | "approved" | "rejected" | "suspended" | string;
  rejection_reason: string | null;
  created_at: string;
  seller: {
    userId: string;
    email: string | null;
    emailVerified: boolean;
    accountExists: boolean;
    fullName: string | null;
    lastSignInAt: string | null;
  };
  store: { id: string; name: string; status: string; slug: string } | null;
};

type Status = "pending" | "approved" | "rejected" | "suspended" | "all";
type Counts = Record<Status, number>;

const filters: Status[] = ["pending", "approved", "rejected", "suspended", "all"];

export default function AdminSellerApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [counts, setCounts] = useState<Counts>({ pending: 0, approved: 0, rejected: 0, suspended: 0, all: 0 });
  const [status, setStatus] = useState<Status>("pending");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (selectedStatus: Status = status) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/seller-applications?status=${selectedStatus}`, { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login?next=/admin/seller-applications"; return; }
      if (response.status === 403) throw new Error("This account does not have platform administrator access.");
      if (!response.ok) throw new Error(result.error ?? "Unable to load applications.");
      setApplications(result.applications ?? []);
      setCounts(result.counts ?? { pending: 0, approved: 0, rejected: 0, suspended: 0, all: 0 });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load applications.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(status); }, [load, status]);

  async function review(application: Application, decision: "approve" | "reject") {
    let rejectionReason = "";
    if (decision === "reject") {
      rejectionReason = window.prompt("Enter the reason for rejecting this application:")?.trim() ?? "";
      if (!rejectionReason) return;
    }
    if (decision === "approve" && !application.seller.emailVerified) {
      setError("The seller must confirm their email address before approval.");
      return;
    }
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/seller-applications/${application.id}/review`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rejectionReason }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Application review failed.");
      setNotice(decision === "approve"
        ? `${application.business_name} approved and seller store provisioned.`
        : `${application.business_name} rejected with feedback.`);
      await load(status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Application review failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><Link href="/admin" className="text-[9px] font-bold uppercase underline">Admin dashboard</Link></div>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Platform administration</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Seller verification.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Verify the seller&apos;s registered account and application before approving a store. Decisions are checked by the server and recorded in the audit log.</p>
        <div className="mt-6 flex flex-wrap gap-2" aria-label="Filter seller applications">
          {filters.map((filter) => (
            <button key={filter} type="button" onClick={() => setStatus(filter)} aria-pressed={status === filter}
              className={`border px-4 py-3 text-[9px] font-bold uppercase ${status === filter ? "border-black bg-black text-white" : "border-neutral-300 bg-white text-neutral-700"}`}>
              {filter} ({counts[filter]})
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-[9px] font-bold uppercase underline"><Link href="/admin/users">Platform users</Link><Link href="/admin/settlements">Seller settlements</Link><Link href="/admin/payouts">Payout queue</Link></div>
        {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading applications...</p> : applications.length === 0 ? (
          <p className="mt-7 border border-neutral-200 bg-white p-6 text-sm text-neutral-600">No {status === "all" ? "" : status + " "}seller applications found.</p>
        ) : <div className="mt-7 space-y-3">{applications.map((application) => (
          <article key={application.id} className="border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-black uppercase">{application.business_name}</h2>
                <p className="mt-1 text-[10px] text-neutral-500">Submitted {new Date(application.created_at).toLocaleString()}</p>
              </div>
              <span className="border border-neutral-200 px-3 py-2 text-[9px] font-bold uppercase">{application.status}</span>
            </div>
            <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <div className="bg-neutral-50 p-3">
                <p className="text-[9px] font-bold uppercase text-neutral-500">Seller account</p>
                <p className="mt-1 font-semibold">{application.seller.fullName ?? "Name not provided"}</p>
                <p className="mt-1">{application.seller.email ?? "No registered email"}</p>
                <p className={`mt-2 text-[9px] font-bold uppercase ${application.seller.emailVerified ? "text-emerald-700" : "text-amber-700"}`}>
                  {application.seller.accountExists ? application.seller.emailVerified ? "Email verified" : "Email not verified" : "Auth account missing"}
                </p>
                <p className="mt-1 text-[9px] text-neutral-500">User ID: {application.seller.userId}</p>
              </div>
              <div className="bg-neutral-50 p-3">
                <p className="text-[9px] font-bold uppercase text-neutral-500">Contact details</p>
                <p className="mt-1">{application.contact_email ?? "No contact email"}</p>
                <p className="mt-1">{application.contact_phone ?? "No contact phone"}</p>
                {application.store && <p className="mt-2">Store: {application.store.name} · {application.store.status}</p>}
              </div>
            </div>
            {application.description && <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-neutral-700">{application.description}</p>}
            {application.rejection_reason && <p className="mt-3 border-l-2 border-red-400 pl-3 text-xs text-red-700">Rejection reason: {application.rejection_reason}</p>}
            {application.status === "pending" && <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" disabled={busyId !== null || !application.seller.accountExists || !application.seller.emailVerified}
                onClick={() => void review(application, "approve")}
                title={!application.seller.accountExists ? "Seller Auth account is missing" : !application.seller.emailVerified ? "Seller must verify their email first" : "Approve application"}
                className="bg-black px-4 py-3 text-[9px] font-bold uppercase text-white disabled:opacity-40">
                {busyId === application.id ? "Working..." : "Verify & approve seller"}
              </button>
              <button type="button" disabled={busyId !== null} onClick={() => void review(application, "reject")}
                className="border border-red-700 px-4 py-3 text-[9px] font-bold uppercase text-red-700 disabled:opacity-40">Reject application</button>
            </div>}
          </article>
        ))}</div>}
      </div>
    </main>
  );
}
