import { createAdminClient } from "../../../../../lib/supabase/admin";
import { createClient } from "../../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });
  const admin = createAdminClient();
  const { data: adminUser } = await admin.from("platform_admins")
    .select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!adminUser) return Response.json({ error: "Platform administrator access required." }, { status: 403 });
  const { data, error } = await admin.from("platform_finance_settings")
    .select("commission_bps,is_configured,updated_at").eq("id", true).maybeSingle();
  if (error) return Response.json({ error: "Unable to load finance settings." }, { status: 503 });
  return Response.json({ settings: data });
}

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
