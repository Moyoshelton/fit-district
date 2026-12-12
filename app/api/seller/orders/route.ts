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
    return Response.json({ stores: [], orders: [] });
  }

  const storeIds = stores.map((store) => store.id);
  const { data: sellerOrders, error } = await supabase
    .from("seller_orders")
    .select(
      "id,order_id,store_id,seller_order_number,status,subtotal_cents,orders!inner(id,order_number,status,currency,shipping_address,created_at),seller_order_items(order_items(id,product_name,sku,selected_size,selected_colour,quantity,unit_price_cents,line_total_cents)),seller_order_status_events(id,from_status,to_status,note,created_at)",
    )
    .in("store_id", storeIds);

  if (error) {
    return Response.json({ error: "Unable to load seller orders. Please try again." }, { status: 500 });
  }

  const storeNames = new Map(stores.map((store) => [store.id, store.name]));
  const orders = (sellerOrders ?? []).map((sellerOrder) => {
    const relatedOrder = Array.isArray(sellerOrder.orders) ? sellerOrder.orders[0] : sellerOrder.orders;
    const itemLinks = Array.isArray(sellerOrder.seller_order_items) ? sellerOrder.seller_order_items : [];
    const items = itemLinks.flatMap((link) => {
      const item = Array.isArray(link.order_items) ? link.order_items[0] : link.order_items;
      return item ? [item] : [];
    });

    return {
      id: sellerOrder.id,
      sellerOrderNumber: sellerOrder.seller_order_number,
      status: sellerOrder.status,
      subtotalCents: sellerOrder.subtotal_cents,
      storeId: sellerOrder.store_id,
      storeName: storeNames.get(sellerOrder.store_id) ?? "Your store",
      order: relatedOrder ? {
        id: relatedOrder.id,
        orderNumber: relatedOrder.order_number,
        status: relatedOrder.status,
        currency: relatedOrder.currency,
        shippingAddress: relatedOrder.shipping_address,
        createdAt: relatedOrder.created_at,
      } : null,
      items,
      statusHistory: Array.isArray(sellerOrder.seller_order_status_events) ? sellerOrder.seller_order_status_events : [],
    };
  });

  orders.sort((a, b) => {
    const aDate = a.order?.createdAt ? new Date(a.order.createdAt).getTime() : 0;
    const bDate = b.order?.createdAt ? new Date(b.order.createdAt).getTime() : 0;
    return bDate - aDate;
  });

  return Response.json({ stores, orders });
}
