import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function GET(_request: Request, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  const client = await createClient();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { data: order, error } = await client.from("orders")
    .select("id,order_number,status,payment_method,currency,subtotal_cents,delivery_cents,discount_cents,total_cents,shipping_address,placed_at,created_at,order_items(id,product_name,sku,selected_size,selected_colour,unit_price_cents,quantity,line_total_cents),payments(status,created_at),seller_orders(shipments(id,status,delivery_method,package_reference,carrier_name,tracking_number,tracking_url,estimated_delivery_at,dispatched_at,delivered_at,pickup_ready_at,collected_at,shipment_events(id,status,public_note,location,created_at)))")
    .eq("id", orderId).eq("user_id", user.id).maybeSingle();
  if (error || !order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const payments = Array.isArray(order.payments) ? [...order.payments].sort((a,b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) : [];
  return NextResponse.json({ order: {
    id: order.id, orderNumber: order.order_number, status: order.status, paymentMethod: order.payment_method, currency: order.currency,
    subtotalCents: order.subtotal_cents, deliveryCents: order.delivery_cents, discountCents: order.discount_cents,
    totalCents: order.total_cents, shippingAddress: order.shipping_address, placedAt: order.placed_at ?? order.created_at,
    paymentStatus: payments.at(-1)?.status ?? "not_started", items: order.order_items ?? [],
    shipments: (order.seller_orders ?? []).flatMap((sellerOrder: { shipments?: { id: string; status: string; delivery_method: string; package_reference: string | null; carrier_name: string | null; tracking_number: string | null; tracking_url: string | null; estimated_delivery_at: string | null; shipment_events?: { id: string; status: string; public_note: string | null; location: string | null; created_at: string }[] }[] }) => (sellerOrder.shipments ?? []).map((shipment: { shipment_events?: { id: string; status: string; public_note: string | null; location: string | null; created_at: string }[] }) => ({ ...shipment, events: (shipment.shipment_events ?? []).map((event: { id: string; status: string; public_note: string | null; location: string | null; created_at: string }) => ({ id: event.id, status: event.status, publicNote: event.public_note, location: event.location, createdAt: event.created_at })) }))),
  }});
}
