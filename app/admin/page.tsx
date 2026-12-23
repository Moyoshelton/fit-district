"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Summary = { users: Array<{ id: string; platformAdmin: boolean }> };

const links = [
  ["/admin/users", "Platform users & administrator access"],
  ["/admin/seller-applications", "Seller applications"],
  ["/admin/products", "Product moderation"],
  ["/admin/logistics", "Delivery & fulfilment operations"],
  ["/admin/payouts", "Seller payouts"],
  ["/admin/settlements", "Seller settlements"],
  ["/admin/refunds", "Refund management"],
  ["/admin/finance", "Finance settings"],
] as const;

export default function AdminDashboardPage() {
  const [status, setStatus] = useState<"loading" | "ready" | "denied" | "error">("loading");
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/users", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) { window.location.href = "/login?next=/admin"; return; }
        if (response.status === 403) { if (active) setStatus("denied"); return; }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Unable to load the admin dashboard.");
        if (active) { setSummary(result); setStatus("ready"); }
      })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, []);

  return <main className="fd-admin-dashboard min-h-screen bg-[#f5f4f1] px-4 py-6 text-black sm:px-6 sm:py-9">
    <div className="mx-auto max-w-5xl">
      <div className="fd-admin-topbar flex items-center justify-between gap-4"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><div className="flex flex-wrap items-center justify-end gap-4"><Link href="/" className="text-[9px] font-bold uppercase underline">Browse marketplace</Link><Link href="/seller" className="text-[9px] font-bold uppercase underline">Seller workspace</Link></div></div>
      <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Synexis platform administration</p>
      <h1 className="mt-2 text-4xl font-black uppercase">Control centre.</h1>
      {status === "loading" && <p className="mt-8 text-sm text-neutral-500">Verifying administrator access...</p>}
      {status === "denied" && <p role="alert" className="mt-8 border border-red-200 bg-white p-5 text-sm text-red-700">This account does not have active platform administrator access.</p>}
      {status === "error" && <p role="alert" className="mt-8 border border-red-200 bg-white p-5 text-sm text-red-700">The administration data could not be loaded. Refresh and try again.</p>}
      {status === "ready" && <>
        <p className="mt-4 text-sm text-neutral-600">{summary?.users.length ?? 0} registered accounts are available in the platform user directory.</p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {links.map(([href, label]) => <Link key={href} href={href} className="border border-neutral-200 bg-white p-5 text-sm font-bold hover:border-black">{label}<span className="float-right">↗</span></Link>)}
        </div>
      </>}
    </div>
  </main>;
}
