"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

export default function AccountSettingsPage() {
  const supabase = createClient();

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert("Could not sign out. Please try again.");
      return;
    }
    window.location.assign("/");
  }

  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [currentEmail, setCurrentEmail] = useState("");
  const [nextEmail, setNextEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !user) {
        router.replace("/login?next=/account/settings");
        return;
      }
      setCurrentEmail(user.email ?? "");
      setLoading(false);
      if (new URLSearchParams(window.location.search).get("email") === "updated") {
        setMessage("Your email address has been updated and confirmed.");
      }
    }
    void loadAccount();
    return () => { active = false; };
  }, [router, supabase]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const normalizedEmail = nextEmail.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (normalizedEmail === currentEmail.toLowerCase()) {
      setError("That is already your current email address.");
      return;
    }
    setBusy(true);
    try {
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", "/account/settings?email=updated");
      const { error: updateError } = await supabase.auth.updateUser(
        { email: normalizedEmail },
        { emailRedirectTo: callback.toString() },
      );
      if (updateError) throw updateError;
      setMessage("Confirmation email sent. Your current email stays active until the change is confirmed. Follow the confirmation email(s) sent by Supabase to finish the update.");
      setNextEmail("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not request an email change. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-white px-4 py-8 text-black">
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><div className="flex items-center gap-4"><Link href="/account/orders" className="text-[9px] font-bold uppercase tracking-widest underline">Order history</Link><button type="button" onClick={signOut} className="text-[9px] font-bold uppercase tracking-widest underline">Sign out</button></div></div>
      <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Your account</p>
      <h1 className="mt-2 text-4xl font-black uppercase tracking-tight">Account settings.</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-600">Keep your account details current. You can update the email address used to sign in as your business or account changes over time.</p>
      {loading ? <p className="mt-8 text-sm text-neutral-500">Loading account...</p> : <section className="mt-8 max-w-xl border border-neutral-200 p-6 sm:p-8">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Sign-in email</p>
        <p className="mt-2 break-all text-base font-bold">{currentEmail}</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-[10px] font-bold uppercase tracking-wider">New email address
            <input required type="email" autoComplete="email" value={nextEmail} onChange={(event) => setNextEmail(event.target.value)} placeholder="name@example.com" className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" />
          </label>
          <button type="submit" disabled={busy || !nextEmail.trim()} className="w-full bg-black px-4 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Sending confirmation..." : "Change email address"}</button>
        </form>
        {message && <p role="status" aria-live="polite" className="mt-4 border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">{message}</p>}
        {error && <p role="alert" aria-live="polite" className="mt-4 border border-red-200 p-4 text-sm text-red-700">{error}</p>}
        <div className="mt-6 border-t border-neutral-200 pt-5 text-xs leading-5 text-neutral-500">
          <p>For security, Supabase must verify the email change before the new address becomes your sign-in email. Your existing email remains active until confirmation is complete.</p>
          <p className="mt-2">Changing your email does not transfer account ownership or administrator permissions. Do not share your password when handing over the business; create a separate verified account for the new owner and assign access through platform administration.</p>
        </div>
      </section>}
    </div>
  </main>;
}
