"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function LoginPage() {
  const supabase = createClient();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "signup") setMode("signup");
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        const callback = new URL("/auth/callback", window.location.origin);
        const requestedNext = new URLSearchParams(window.location.search).get("next");
        const nextPath = requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\")
          ? requestedNext
          : "/";
        callback.searchParams.set("next", nextPath);
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name }, emailRedirectTo: callback.toString() },
        });
        if (error) throw error;
        if (data.user && data.session) {
          const { error: profileError } = await supabase.from("profiles").upsert({
            id: data.user.id,
            full_name: name,
            email: email.trim(),
          });
          if (profileError) throw profileError;
        }
        setMessage(data.session
          ? "Account created. You can now sign in."
          : "Account created. Check your email to confirm your account, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        const requestedNext = new URLSearchParams(window.location.search).get("next");
        const nextPath = requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\")
          ? requestedNext
          : null;

        if (nextPath) {
          window.location.href = nextPath;
          return;
        }

        const response = await fetch("/api/auth/landing", { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof result.error === "string"
              ? result.error
              : "We could not determine your account access. Please try again.",
          );
        }
        const destination = result.destination;
        if (
          typeof destination !== "string" ||
          !destination.startsWith("/") ||
          destination.startsWith("//") ||
          destination.includes("\\")
        ) {
          throw new Error("Your account destination could not be verified. Please try again.");
        }

        window.location.href = destination;
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendPasswordReset() {
    if (!email.trim()) {
      setMessage("Enter the email address of the account you want to recover first.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", "/reset-password");
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: callback.toString(),
      });
      if (error) throw error;
      setMessage(`If an account exists for ${email.trim()}, a password-reset link has been sent to that address. Check your inbox and spam folder.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not send the reset email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-white px-4 py-10 text-black">
    <div className="mx-auto max-w-md">
      <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT ↗</Link>
      <div className="mt-12 border border-neutral-200 p-6 sm:p-8">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">YOUR DISTRICT ACCESS</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-tight">{mode === "login" ? "WELCOME BACK." : "JOIN THE DISTRICT."}</h1>
        <div className="mt-6 flex border-b border-neutral-200 text-xs font-bold uppercase">
          <button type="button" onClick={() => { setMode("login"); setMessage(""); }} className={`px-4 py-3 ${mode === "login" ? "border-b-2 border-black" : "text-neutral-400"}`}>Sign in</button>
          <button type="button" onClick={() => { setMode("signup"); setMessage(""); }} className={`px-4 py-3 ${mode === "signup" ? "border-b-2 border-black" : "text-neutral-400"}`}>Create account</button>
        </div>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "signup" && <label className="block text-[10px] font-bold uppercase tracking-wider">Full name<input required value={name} onChange={e => setName(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>}
          <label className="block text-[10px] font-bold uppercase tracking-wider">Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>
          <label className="block text-[10px] font-bold uppercase tracking-wider">Password<input required minLength={mode === "signup" ? 12 : 8} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full border border-neutral-300 px-3 py-3 text-sm font-normal normal-case outline-none focus:border-black" /></label>
          {mode === "signup" && <p className="text-[10px] text-neutral-500">Use at least 12 characters for your password.</p>}
          {mode === "login" && <div className="space-y-1">
            <button type="button" disabled={busy || !email.trim()} onClick={() => void sendPasswordReset()} className="text-[10px] font-bold uppercase underline disabled:opacity-40">Reset password for this email</button>
            <p className="text-[10px] text-neutral-500">Enter the email of the account you cannot access, then use this option.</p>
          </div>}
          <button disabled={busy} className="w-full bg-black px-4 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {message && <p role="status" aria-live="polite" className="mt-4 text-xs text-neutral-600">{message}</p>}
      </div>
      <p className="mt-5 text-center text-xs text-neutral-500">Want to sell on FIT DISTRICT? <Link href="/sell" className="font-bold text-black underline">Apply as a seller</Link></p>
    </div>
  </main>;
}
