import { createAdminClient } from "../../../../../lib/supabase/admin";
import { createClient } from "../../../../../lib/supabase/server";

export async function POST(request: Request) {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return Response.json({ error: "Request body is too large." }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "A JSON object is required." }, { status: 400 });
  }
  const value = (body as { commissionBps?: unknown }).commissionBps;
  if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 10000) {
    return Response.json({ error: "Commission must be an integer from 0 to 10000 basis points." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("configure_platform_commission", {
    p_admin_user_id: user.id,
    p_commission_bps: value,
  });
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Commission configuration failed." }, { status });
  }
  return Response.json(data);
}
