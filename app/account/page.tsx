"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

export default function AccountOverviewPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !user) {
        router.replace("/login?next=/account");
        return;
      }
      setEmail(user.email ?? "");
      setLoading(false);
    }
    void loadAccount();
    return () => { active = false; };
  }, [router, supabase]);

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert("Could not sign out. Please try again.");
      return;
    }
    window.location.assign("/");
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-black">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-neutral-200 pb-5">
          <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
          <button type="button" onClick={signOut} className="text-[10px] font-bold uppercase tracking-widest underline underline-offset-4">Sign out</button>
        </header>
        <section className="py-12 sm:py-16">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-neutral-500">Your FIT DISTRICT</p>
          <h1 className="mt-3 text-4xl font-black uppercase tracking-tight sm:text-6xl">My account.</h1>
          {loading ? <p className="mt-5 text-sm text-neutral-500">Loading your account...</p> : <p className="mt-5 text-sm text-neutral-600">Signed in as <span className="font-semibold text-black">{email}</span></p>}
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <Link href="/account/orders" className="group border border-neutral-200 p-6 transition hover:border-black sm:p-8">
              <span className="text-[10px] font-bold uppercase tracking-[.18em] text-neutral-500">01 / Purchases</span>
              <h2 className="mt-5 text-2xl font-black uppercase">Order history</h2>
              <p className="mt-2 text-sm text-neutral-600">View your purchases and check their latest status.</p>
              <span className="mt-8 inline-block text-xs font-bold uppercase tracking-widest underline underline-offset-4">View orders ↗</span>
            </Link>
            <Link href="/account/settings" className="group border border-neutral-200 p-6 transition hover:border-black sm:p-8">
              <span className="text-[10px] font-bold uppercase tracking-[.18em] text-neutral-500">02 / Profile</span>
              <h2 className="mt-5 text-2xl font-black uppercase">Account settings</h2>
              <p className="mt-2 text-sm text-neutral-600">Manage the email address connected to your account.</p>
              <span className="mt-8 inline-block text-xs font-bold uppercase tracking-widest underline underline-offset-4">Manage account ↗</span>
            </Link>
          </div>
          <Link href="/" className="mt-8 inline-flex text-[10px] font-bold uppercase tracking-widest underline underline-offset-4">Continue shopping ↗</Link>
        </section>
      </div>
    </main>
  );
}
