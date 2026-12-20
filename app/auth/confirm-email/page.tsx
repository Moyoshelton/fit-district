export const instant = false;

import { Suspense } from "react";
import ConfirmEmailChangeForm from "./confirm-email-change-form";

type SearchParams = {
  token_hash?: string | string[];
  type?: string | string[];
};

async function ConfirmEmailChangeContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
  const tokenType = typeof params.type === "string" ? params.type : "";
  const valid =
    tokenType === "email_change" &&
    tokenHash.length >= 20 &&
    tokenHash.length <= 512 &&
    /^[A-Za-z0-9_-]+$/.test(tokenHash);

  return <ConfirmEmailChangeForm tokenHash={valid ? tokenHash : ""} valid={valid} />;
}

function ConfirmationFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-5 py-12 text-black">
      <p className="text-sm font-semibold uppercase tracking-widest">Loading confirmation…</p>
    </main>
  );
}

export default function ConfirmEmailChangePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<ConfirmationFallback />}>
      <ConfirmEmailChangeContent searchParams={searchParams} />
    </Suspense>
  );
}
