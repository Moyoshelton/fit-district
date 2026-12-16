import { createClient } from "../../../../lib/supabase/server";

export async function POST(request: Request) {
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
  const input = body as { storeId?: unknown; amountCents?: unknown; note?: unknown };
  if (typeof input.storeId !== "string" || !/^[0-9a-f-]{36}$/i.test(input.storeId)) {
    return Response.json({ error: "A valid store ID is required." }, { status: 400 });
  }
  if (!Number.isSafeInteger(input.amountCents) || Number(input.amountCents) <= 0) {
    return Response.json({ error: "Payout amount must be a positive integer in cents." }, { status: 400 });
  }
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 1000) return Response.json({ error: "Payout note is too long." }, { status: 400 });

  const { data, error } = await supabase.rpc("request_seller_payout", {
    p_store_id: input.storeId,
    p_amount_cents: input.amountCents,
    p_request_note: note || null,
  });
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "22003" ? 409 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Payout request could not be created." }, { status });
  }
  return Response.json(data, { status: 201 });
}
