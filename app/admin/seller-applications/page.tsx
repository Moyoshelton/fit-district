"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Application = {
  id: string; business_name: string; description: string; contact_email: string | null;
  contact_phone: string; status: string; created_at: string;
};

export default function AdminSellerApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/seller-applications", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login?next=/admin/seller-applications"; return; }
      if (!response.ok) throw new Error(result.error ?? "Unable to load applications.");
      setApplications(result.applications ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load applications."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function review(application: Application, decision: "approve" | "reject") {
    let rejectionReason = "";
    if (decision === "reject") {
      rejectionReason = window.prompt("Enter the reason for rejecting this application:")?.trim() ?? "";
      if (!rejectionReason) return;
    }
    setBusyId(application.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/admin/seller-applications/${application.id}/review`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rejectionReason }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Application review failed.");
      setNotice(decision === "approve" ? `${application.business_name} approved and store provisioned.` : `${application.business_name} rejected with feedback.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Application review failed."); }
    finally { setBusyId(null); }
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><Link href="/seller" className="text-[9px] font-bold uppercase underline">Seller workspace</Link></div>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Platform administration</p>
        <h1 className="mt-2 text-4xl font-black uppercase">Seller applications.</h1>
        <div className="mt-4 flex flex-wrap gap-4 text-[9px] font-bold uppercase underline"><Link href="/admin/settlements">Seller settlements</Link><Link href="/admin/payouts">Payout queue</Link><Link href="/admin/finance">Finance settings</Link></div>
        {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-neutral-500">Loading applications...</p> : applications.length === 0 ? (
          <p className="mt-7 border border-neutral-200 bg-white p-6 text-sm text-neutral-600">No pending seller applications.</p>
        ) : <div className="mt-7 space-y-3">{applications.map((application) => <article key={application.id} className="border border-neutral-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-black uppercase">{application.business_name}</h2><p className="mt-1 text-[9px] text-neutral-500">{application.contact_email ?? "No email"} · {application.contact_phone} · {new Date(application.created_at).toLocaleString()}</p></div><span className="text-[9px] font-bold uppercase">{application.status}</span></div>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-neutral-700">{application.description}</p>
          <div className="mt-5 flex gap-3"><button type="button" disabled={busyId !== null} onClick={() => void review(application, "approve")} className="bg-black px-4 py-3 text-[9px] font-bold uppercase text-white disabled:opacity-40">{busyId === application.id ? "Working..." : "Approve and create store"}</button><button type="button" disabled={busyId !== null} onClick={() => void review(application, "reject")} className="border border-red-700 px-4 py-3 text-[9px] font-bold uppercase text-red-700 disabled:opacity-40">Reject</button></div>
        </article>)}</div>}
      </div>
    </main>
  );
}
