import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: orders, error } = await supabase
    .from("orders")
    .select("id,order_number,status,currency,subtotal_cents,delivery_cents,discount_cents,total_cents,created_at,placed_at,payments(status,created_at)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return Response.json({ error: "Unable to load your order history." }, { status: 500 });
  }

  const history = (orders ?? []).map((order) => {
    const payments = Array.isArray(order.payments) ? [...order.payments] : [];
    payments.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return {
      id: order.id,
      orderNumber: order.order_number,
      status: order.status,
      currency: order.currency,
      subtotalCents: order.subtotal_cents,
      deliveryCents: order.delivery_cents,
      discountCents: order.discount_cents,
      totalCents: order.total_cents,
      placedAt: order.placed_at ?? order.created_at,
      paymentStatus: payments.at(-1)?.status ?? "not_started",
    };
  });

  return Response.json({ orders: history });
}
