import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { data: memberships, error: membershipError } = await supabase
    .from("seller_members").select("store_id,seller_stores!inner(id,name,status)").eq("user_id", user.id);
  if (membershipError) return Response.json({ error: "Unable to verify seller access." }, { status: 503 });

  const stores = (memberships ?? []).flatMap((membership) => {
    const related = membership.seller_stores;
    const store = Array.isArray(related) ? related[0] : related;
    return store?.status === "approved" ? [{ id: store.id, name: store.name }] : [];
  });
  if (!stores.length) return Response.json({ stores: [], ledger: [], payouts: [], balances: [] });

  const storeIds = stores.map((store) => store.id);
  const [ledgerResult, payoutResult] = await Promise.all([
    supabase.from("seller_financial_ledger")
      .select("id,store_id,seller_order_id,entry_type,amount_cents,currency,metadata,created_at")
      .in("store_id", storeIds).order("created_at", { ascending: false }).limit(250),
    supabase.from("seller_payout_requests")
      .select("id,store_id,amount_cents,currency,status,request_note,provider_reference,created_at,updated_at")
      .in("store_id", storeIds).order("created_at", { ascending: false }).limit(100),
  ]);
  if (ledgerResult.error || payoutResult.error) {
    return Response.json({ error: "Seller finance records are not available. Confirm the finance migration is installed." }, { status: 503 });
  }

  const balances = stores.map((store) => {
    const ledger = ledgerResult.data ?? [];
    const payouts = payoutResult.data ?? [];
    const credits = ledger.filter((entry) => entry.store_id === store.id).reduce((sum, entry) => sum + Number(entry.amount_cents), 0);
    const reserved = payouts.filter((entry) => entry.store_id === store.id && ["pending", "approved", "processing"].includes(entry.status))
      .reduce((sum, entry) => sum + Number(entry.amount_cents), 0);
    return { ...store, ledgerBalanceCents: credits, reservedPayoutCents: reserved, availableCents: credits - reserved };
  });
  return Response.json({ stores, ledger: ledgerResult.data ?? [], payouts: payoutResult.data ?? [], balances });
}
