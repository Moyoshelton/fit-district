"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type PlatformUser = {
  id: string;
  email: string | null;
  emailVerified: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  fullName: string | null;
  roles: string[];
  platformAdmin: boolean;
  isAllowlisted: boolean;
  stores: Array<{ id: string; name: string; status: string; accessRole: string }>;
  sellerApplication: { business_name: string; status: string; application_status: string } | null;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      if (response.status === 401) { window.location.href = "/login?next=/admin/users"; return; }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to load users.");
      setUsers(result.users ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function setAdminAccess(user: PlatformUser, isActive: boolean) {
    const action = isActive ? "grant administrator access to" : "remove administrator access from";
    if (!window.confirm(`Are you sure you want to ${action} ${user.email ?? user.id}?`)) return;
    setBusyId(user.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, isActive }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Administrator access could not be changed.");
      setNotice(isActive ? "Administrator access granted." : "Administrator access removed.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Administrator access could not be changed.");
    } finally {
      setBusyId(null);
    }
  }

  return <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><Link href="/admin" className="text-[9px] font-bold uppercase underline">Admin dashboard</Link></div>
      <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Synexis platform administration</p>
      <h1 className="mt-2 text-4xl font-black uppercase">Platform users.</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Review registered accounts, verified email status, seller roles and administrator access. Only verified accounts on the Synexis allowlist can be promoted.</p>
      {notice && <p role="status" className="mt-5 border border-emerald-200 bg-white p-4 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="mt-5 border border-red-200 bg-white p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="mt-8 text-sm text-neutral-500">Loading platform users...</p> : <div className="mt-7 overflow-x-auto border border-neutral-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-neutral-100 uppercase"><tr><th className="p-4">Account</th><th className="p-4">Email status</th><th className="p-4">Roles</th><th className="p-4">Last sign-in</th><th className="p-4">Platform access</th></tr></thead>
          <tbody>{users.map((user) => {
            return <tr key={user.id} className="border-t border-neutral-100">
              <td className="p-4"><strong>{user.fullName ?? "Unnamed user"}</strong><p className="mt-1 text-neutral-500">{user.email ?? "No email"}</p></td>
              <td className="p-4">{user.emailVerified ? "Verified" : "Unverified"}</td>
              <td className="p-4">{user.roles.length ? user.roles.join(", ") : "customer"}{user.stores.length > 0 && <p className="mt-1 text-neutral-500">{user.stores.map((store) => `${store.name} (${store.accessRole})`).join(", ")}</p>}{user.sellerApplication && <p className="mt-1 text-neutral-500">Application: {user.sellerApplication.status}</p>}</td>
              <td className="p-4">{user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString() : "Never"}</td>
              <td className="p-4">
                <span className={user.platformAdmin ? "font-bold text-emerald-700" : "text-neutral-500"}>{user.platformAdmin ? "Administrator" : "Standard access"}</span>
                {user.isAllowlisted && user.emailVerified && <button type="button" disabled={busyId !== null} onClick={() => void setAdminAccess(user, !user.platformAdmin)} className="ml-3 underline disabled:opacity-40">{busyId === user.id ? "Saving..." : user.platformAdmin ? "Revoke" : "Grant"}</button>}
              </td>
            </tr>;
          })}</tbody>
        </table>
        {users.length === 0 && <p className="p-6 text-sm text-neutral-500">No registered accounts found.</p>}
      </div>}
      <p className="mt-4 text-[10px] text-neutral-500">Administrator changes are recorded in the platform audit log. Seller roles are not changed by administrator promotion.</p>
    </div>
  </main>;
}
