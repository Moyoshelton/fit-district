import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function GET(_request: Request, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  const client = await createClient();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { data: order, error } = await client.from("orders")
    .select("id,order_number,status,payment_method,currency,subtotal_cents,delivery_cents,discount_cents,total_cents,shipping_address,placed_at,created_at,order_items(id,product_name,sku,selected_size,selected_colour,unit_price_cents,quantity,line_total_cents),payments(status,created_at),seller_orders(id,seller_order_number,status,shipments(id,carrier_name,tracking_number,tracking_url,status,estimated_delivery_at,dispatched_at,delivered_at,updated_at),fulfilment_events(id,event_type,description,location,created_at))")
    .eq("id", orderId).eq("user_id", user.id).maybeSingle();
  if (error || !order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const payments = Array.isArray(order.payments) ? [...order.payments].sort((a,b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) : [];
  return NextResponse.json({ order: {
    id: order.id, orderNumber: order.order_number, status: order.status, paymentMethod: order.payment_method, currency: order.currency,
    subtotalCents: order.subtotal_cents, deliveryCents: order.delivery_cents, discountCents: order.discount_cents,
    totalCents: order.total_cents, shippingAddress: order.shipping_address, placedAt: order.placed_at ?? order.created_at,
    paymentStatus: payments.at(-1)?.status ?? "not_started", items: order.order_items ?? [], sellerOrders: (order.seller_orders ?? []).map((sellerOrder) => ({ ...sellerOrder, shipments: sellerOrder.shipments ?? [], events: [...(sellerOrder.fulfilment_events ?? [])].sort((a,b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) })),
  }});
}
