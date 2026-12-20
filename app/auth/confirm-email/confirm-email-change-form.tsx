"use client";

import { useState } from "react";

type Props = {
  tokenHash: string;
  valid: boolean;
};

export default function ConfirmEmailChangeForm({ tokenHash, valid }: Props) {
  const [submitting, setSubmitting] = useState(false);

  if (!valid) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-5 py-12 text-black">
        <section className="w-full max-w-md border border-neutral-200 p-7 sm:p-9">
          <p className="text-[10px] font-black uppercase tracking-[.22em]">FIT DISTRICT</p>
          <h1 className="mt-8 text-3xl font-black uppercase tracking-tight">Link unavailable</h1>
          <p className="mt-4 text-sm leading-6 text-neutral-600">
            This confirmation link is incomplete or invalid. Request a fresh email change from your account settings.
          </p>
          <a href="/account/settings" className="mt-8 inline-flex bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-widest text-white">
            Return to account settings
          </a>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-5 py-12 text-black">
      <section className="w-full max-w-md border border-neutral-200 p-7 sm:p-9">
        <p className="text-[10px] font-black uppercase tracking-[.22em]">FIT DISTRICT</p>
        <p className="mt-10 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">Account security</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-tight">Confirm your new email.</h1>
        <p className="mt-4 text-sm leading-6 text-neutral-600">
          Press the button below to confirm the email address change requested for your account. The confirmation is only submitted when you press the button.
        </p>
        <form
          action="/auth/callback"
          method="get"
          onSubmit={() => setSubmitting(true)}
          className="mt-8"
        >
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value="email_change" />
          <input type="hidden" name="next" value="/account/settings?email=updated" />
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-widest text-white disabled:opacity-60"
          >
            {submitting ? "Confirming..." : "Confirm email change"}
          </button>
        </form>
        <p className="mt-5 text-xs leading-5 text-neutral-500">
          If you did not request this change, you can close this page. Do not share this confirmation link with anyone.
        </p>
      </section>
    </main>
  );
}
