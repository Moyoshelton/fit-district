import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("seller_members")
    .select("store_id,seller_stores!inner(id,name,status)")
    .eq("user_id", user.id);

  if (membershipError) {
    return Response.json({ error: "Could not verify seller store access." }, { status: 500 });
  }

  const stores = (memberships ?? []).flatMap((membership) => {
    const related = membership.seller_stores;
    const store = Array.isArray(related) ? related[0] : related;
    return store?.status === "approved" ? [{ id: store.id, name: store.name }] : [];
  });

  if (stores.length === 0) {
    return Response.json({ stores: [], sales: [], totals: { orderCount: 0, grossSalesCents: 0 } });
  }

  const { data: sellerOrders, error } = await supabase
    .from("seller_orders")
    .select("id,store_id,seller_order_number,subtotal_cents,orders!inner(order_number,status,currency,created_at)")
    .in("store_id", stores.map((store) => store.id))
    .eq("orders.status", "confirmed")
    .eq("orders.currency", "USD");

  if (error) {
    return Response.json({ error: "Unable to load confirmed sales." }, { status: 500 });
  }

  const storeNames = new Map(stores.map((store) => [store.id, store.name]));
  const sales = (sellerOrders ?? []).map((sellerOrder) => {
    const related = Array.isArray(sellerOrder.orders) ? sellerOrder.orders[0] : sellerOrder.orders;
    return {
      id: sellerOrder.id,
      storeId: sellerOrder.store_id,
      storeName: storeNames.get(sellerOrder.store_id) ?? "Your store",
      sellerOrderNumber: sellerOrder.seller_order_number,
      orderNumber: related?.order_number ?? "Order",
      grossSalesCents: sellerOrder.subtotal_cents,
      confirmedAt: related?.created_at ?? null,
    };
  }).sort((a, b) => {
    const aDate = a.confirmedAt ? new Date(a.confirmedAt).getTime() : 0;
    const bDate = b.confirmedAt ? new Date(b.confirmedAt).getTime() : 0;
    return bDate - aDate;
  });

  return Response.json({
    stores,
    sales,
    totals: {
      orderCount: sales.length,
      grossSalesCents: sales.reduce((total, sale) => total + sale.grossSalesCents, 0),
    },
    basis: "Confirmed seller-order value before refunds, platform fees, delivery adjustments or payouts.",
  });
}
