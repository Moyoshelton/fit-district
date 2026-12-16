"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function ResetPasswordPage() {
  const supabase = useMemo(() => createClient(), []);
  const [accountEmail, setAccountEmail] = useState("");
  const [checkingAccount, setCheckingAccount] = useState(true);
  const [hasAccountSession, setHasAccountSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    let active = true;
    async function identifyAccount() {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (!error && data.user?.email) {
        setAccountEmail(data.user.email);
        setHasAccountSession(true);
      } else {
        setHasAccountSession(false);
        setMessage("This password-reset link is missing, expired, or no longer valid. Return to sign in and request a new link for the account you want to recover.");
      }
      setCheckingAccount(false);
    }
    void identifyAccount();
    return () => { active = false; };
  }, [supabase]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!hasAccountSession) {
      setMessage("Request a new password-reset link from the sign-in page for the account you want to recover.");
      return;
    }
    if (password.length < 12) {
      setMessage("Use at least 12 characters for your new password.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setComplete(true);
      setMessage(`The password for ${accountEmail} has been updated. You can now sign in with your new password.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The reset link may have expired. Request a new one and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-white px-4 py-10 text-black">
    <div className="mx-auto max-w-md">
      <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT ↗</Link>
      <div className="mt-12 border border-neutral-200 p-6 sm:p-8">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">ACCOUNT SECURITY</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-tight">SET A NEW PASSWORD.</h1>
        {checkingAccount ? <p className="mt-3 text-sm text-neutral-600">Verifying the account from your reset link...</p> : hasAccountSession ? <>
          <p className="mt-3 text-sm text-neutral-600">You are resetting the password for this FIT DISTRICT account:</p>
          <p className="mt-2 border border-neutral-200 bg-neutral-50 px-3 py-3 text-sm font-semibold">{accountEmail}</p>
        </> : <p className="mt-3 text-sm text-neutral-600">No account has been selected for password recovery.</p>}
        {!checkingAccount && hasAccountSession && !complete && <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-[10px] font-bold uppercase tracking-wider">New password<input required minLength={12} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>
          <label className="block text-[10px] font-bold uppercase tracking-wider">Confirm new password<input required minLength={12} type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>
          <button disabled={busy} className="w-full bg-black px-4 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Updating..." : "Update password"}</button>
        </form>}
        {message && <p role="status" aria-live="polite" className="mt-4 text-xs text-neutral-600">{message}</p>}
        {complete && <Link href="/login" className="mt-5 inline-block bg-black px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white">Return to sign in</Link>}
        {!complete && <Link href="/login" className="mt-5 inline-block text-[10px] font-bold uppercase underline">Back to sign in</Link>}
      </div>
    </div>
  </main>;
}
