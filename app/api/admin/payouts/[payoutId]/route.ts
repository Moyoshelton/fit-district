import { createAdminClient } from "../../../../../lib/supabase/admin";
import { createClient } from "../../../../../lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ payoutId: string }> }) {
  const { payoutId } = await context.params;
  if (!UUID.test(payoutId)) return Response.json({ error: "Payout ID is invalid." }, { status: 400 });

  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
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
  const input = body as { status?: unknown; providerReference?: unknown };
  if (!["approved", "processing", "paid", "rejected"].includes(String(input.status))) {
    return Response.json({ error: "Unsupported payout status." }, { status: 400 });
  }
  const reference = typeof input.providerReference === "string" ? input.providerReference.trim() : "";
  if (input.status === "paid" && (!reference || reference.length > 160)) {
    return Response.json({ error: "A payout provider reference is required before marking it paid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("admin_update_seller_payout", {
    p_payout_request_id: payoutId,
    p_admin_user_id: user.id,
    p_next_status: input.status,
    p_provider_reference: input.status === "paid" ? reference : null,
  });
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "55000" ? 409 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Payout update failed." }, { status });
  }
  return Response.json(data);
}
