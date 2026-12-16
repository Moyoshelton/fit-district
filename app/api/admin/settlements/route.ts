import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: adminUser } = await admin.from("platform_admins")
    .select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!adminUser) return Response.json({ error: "Platform administrator access required." }, { status: 403 });

  const { data: rows, error } = await admin.from("seller_orders")
    .select("id,store_id,seller_order_number,subtotal_cents,status,updated_at,seller_stores(name),orders!inner(order_number,currency,payments(status))")
    .eq("status", "delivered").order("updated_at", { ascending: true }).limit(200);
  if (error) return Response.json({ error: "Unable to load delivered seller orders." }, { status: 503 });

  const delivered = (rows ?? []).map((row) => {
    const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    const payments = order && Array.isArray(order.payments) ? order.payments : [];
    const store = Array.isArray(row.seller_stores) ? row.seller_stores[0] : row.seller_stores;
    return {
      id: row.id, storeId: row.store_id, storeName: store?.name ?? "Seller store",
      sellerOrderNumber: row.seller_order_number, orderNumber: order?.order_number ?? "Order",
      subtotalCents: row.subtotal_cents, currency: order?.currency ?? "USD",
      hasSuccessfulPayment: payments.some((payment) => payment.status === "succeeded"),
      updatedAt: row.updated_at,
    };
  }).filter((row) => row.hasSuccessfulPayment && row.currency === "USD");

  if (delivered.length === 0) return Response.json({ settlements: [] });
  const { data: entries, error: ledgerError } = await admin.from("seller_financial_ledger")
    .select("seller_order_id,entry_type").in("seller_order_id", delivered.map((row) => row.id));
  if (ledgerError) return Response.json({ error: "Unable to verify seller ledger entries." }, { status: 503 });

  const settledIds = new Set((entries ?? []).filter((entry) => entry.entry_type === "sale_credit").map((entry) => entry.seller_order_id));
  return Response.json({ settlements: delivered.map((row) => ({ ...row, settled: settledIds.has(row.id) })) });
}
