import { createClient } from "../../../../../../lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ sellerOrderId: string }> }) {
  const { sellerOrderId } = await context.params;
  if (!UUID.test(sellerOrderId)) return Response.json({ error: "Seller order ID is invalid." }, { status: 400 });

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return Response.json({ error: "Request body is too large." }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "A JSON object is required." }, { status: 400 });
  }
  const input = body as { status?: unknown; note?: unknown };
  if (!["processing", "shipped", "delivered", "cancelled"].includes(String(input.status))) {
    return Response.json({ error: "Status must be processing, shipped, delivered or cancelled." }, { status: 400 });
  }
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 1000) return Response.json({ error: "Fulfilment note is too long." }, { status: 400 });

  const { data, error } = await supabase.rpc("update_seller_order_fulfilment", {
    p_seller_order_id: sellerOrderId,
    p_next_status: input.status,
    p_note: note || null,
  });
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "55000" ? 409 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Fulfilment update failed." }, { status });
  }
  return Response.json(data);
}
