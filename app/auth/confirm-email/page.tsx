import ConfirmEmailChangeForm from "./confirm-email-change-form";

type SearchParams = {
  token_hash?: string | string[];
  type?: string | string[];
};

export default async function ConfirmEmailChangePage({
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
