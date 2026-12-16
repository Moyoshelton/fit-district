"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase/client";

function safePath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value;
}

export default function ChangePasswordPage() {
  const supabase = useMemo(() => createClient(), []);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password.length < 12) { setMessage("Use at least 12 characters for your new password."); return; }
    if (password !== confirmPassword) { setMessage("The passwords do not match."); return; }
    setBusy(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Your session has expired. Sign in again to continue.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      // Auth's password-hash trigger removes this row only after the password changes.
      const { data: requirement, error: requirementError } = await supabase
        .from("user_password_change_requirements")
        .select("user_id")
        .maybeSingle();
      if (requirementError) throw requirementError;
      if (requirement) throw new Error("Your password was updated, but the security check has not completed. Please retry.");

      setComplete(true);
      const response = await fetch("/api/auth/landing", { cache: "no-store" });
      const result = await response.json();
      const destination = response.ok && typeof result.destination === "string" ? safePath(result.destination) : null;
      window.location.replace(destination ?? "/");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not update your password. Please try again.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-white px-4 py-10 text-black">
    <div className="mx-auto max-w-md">
      <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT ↗</Link>
      <div className="mt-12 border border-neutral-200 p-6 sm:p-8">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">SYNEXIS ACCOUNT SECURITY</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-tight">CHANGE YOUR PASSWORD.</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-600">Your administrator account requires a new password before you can access FIT DISTRICT. Choose a unique password that you do not use for another account.</p>
        {!complete && <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-[10px] font-bold uppercase tracking-wider">New password
            <input required minLength={12} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" />
          </label>
          <label className="block text-[10px] font-bold uppercase tracking-wider">Confirm new password
            <input required minLength={12} type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" />
          </label>
          <button disabled={busy} className="w-full bg-black px-4 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Updating..." : "Set new password"}</button>
        </form>}
        {message && <p role="alert" aria-live="polite" className="mt-4 text-xs text-red-700">{message}</p>}
        {complete && <p role="status" className="mt-4 text-sm text-neutral-700">Password updated. Redirecting to your workspace...</p>}
        <p className="mt-5 text-[10px] text-neutral-500">You must complete this step before accessing protected pages or APIs.</p>
      </div>
    </div>
  </main>;
}
