"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function LoginPage() {
  const supabase = createClient();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: (() => { const requestedNext = new URLSearchParams(window.location.search).get("next"); const nextPath = requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\") ? requestedNext : "/seller"; const callback = new URL("/auth/callback", window.location.origin); callback.searchParams.set("next", nextPath); return callback.toString(); })() } });
        if (error) throw error;
        if (data.user && data.session) {
          const { error: profileError } = await supabase.from("profiles").upsert({
            id: data.user.id,
            full_name: name,
            email,
          });
          if (profileError) throw profileError;
        }
        setMessage(
          data.session
            ? "Account created. You can now sign in."
            : "Account created. Check your email to confirm your account, then sign in."
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const requestedNext = new URLSearchParams(window.location.search).get("next");
        const nextPath =
          requestedNext &&
          requestedNext.startsWith("/") &&
          !requestedNext.startsWith("//") &&
          !requestedNext.includes("\\")
            ? requestedNext
            : "/";
        window.location.href = nextPath;
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-white px-4 py-10 text-black">
    <div className="mx-auto max-w-md">
      <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT ↗</Link>
      <div className="mt-12 border border-neutral-200 p-6 sm:p-8">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">YOUR DISTRICT ACCESS</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-tight">{mode === "login" ? "WELCOME BACK." : "JOIN THE DISTRICT."}</h1>
        <div className="mt-6 flex border-b border-neutral-200 text-xs font-bold uppercase">
          <button type="button" onClick={() => setMode("login")} className={`px-4 py-3 ${mode === "login" ? "border-b-2 border-black" : "text-neutral-400"}`}>Sign in</button>
          <button type="button" onClick={() => setMode("signup")} className={`px-4 py-3 ${mode === "signup" ? "border-b-2 border-black" : "text-neutral-400"}`}>Create account</button>
        </div>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "signup" && <label className="block text-[10px] font-bold uppercase tracking-wider">Full name<input required value={name} onChange={e=>setName(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>}
          <label className="block text-[10px] font-bold uppercase tracking-wider">Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>
          <label className="block text-[10px] font-bold uppercase tracking-wider">Password<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>
          <button disabled={busy} className="w-full bg-black px-4 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {message && <p role="status" className="mt-4 text-xs text-neutral-600">{message}</p>}
      </div>
      <p className="mt-5 text-center text-xs text-neutral-500">Want to sell on FIT DISTRICT? <Link href="/sell" className="font-bold text-black underline">Apply as a seller</Link></p>
    </div>
  </main>;
}
