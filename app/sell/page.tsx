"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function SellPage() {
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [business, setBusiness] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { supabase.auth.getUser().then(({data}) => setUser(data.user)); }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) { window.location.href = "/login?next=/sell"; return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessName: business, description, phone }),
      });
      const result = await response.json();
      if (response.status === 401) {
        window.location.href = "/login?next=/sell";
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Your application could not be submitted.");
      setMessage(result.message ?? "Application submitted. FIT DISTRICT will review your store before it can go live.");
      setBusiness("");
      setDescription("");
      setPhone("");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Your application could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-white px-4 py-10 text-black"><div className="mx-auto max-w-xl">
    <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT ↗</Link>
    <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">SELL ON THE DISTRICT</p>
    <h1 className="mt-2 text-4xl font-black uppercase leading-none tracking-tight">YOUR BRAND.<br/>MORE EYES ON IT.</h1>
    <p className="mt-4 max-w-md text-sm leading-6 text-neutral-600">Apply to bring your clothing brand or store to FIT DISTRICT. Every seller is reviewed before approval.</p>
    <form onSubmit={submit} className="mt-8 space-y-4 border border-neutral-200 p-5 sm:p-7">
      <label className="block text-[10px] font-bold uppercase tracking-wider">Brand or store name<input required minLength={2} maxLength={120} value={business} onChange={e=>setBusiness(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case" /></label>
      <label className="block text-[10px] font-bold uppercase tracking-wider">What do you sell?<textarea required rows={4} minLength={20} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)} className="mt-2 w-full resize-y border border-neutral-300 px-3 py-3 text-sm font-normal normal-case" /></label>
      <label className="block text-[10px] font-bold uppercase tracking-wider">WhatsApp / phone<input required minLength={7} maxLength={32} value={phone} onChange={e=>setPhone(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case" /></label>
      <button disabled={busy} className="w-full bg-black px-4 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Submitting..." : "Submit application"}</button>
      {message && <p role="status" className="text-xs text-neutral-600">{message}</p>}
      {!user && <p className="text-[10px] text-neutral-500">You&apos;ll be asked to sign in before submitting.</p>}
    </form>
  </div></main>;
}
