import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: adminUser } = await admin.from("platform_admins")
    .select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!adminUser) return Response.json({ error: "Platform administrator access required." }, { status: 403 });

  const { data, error } = await admin.from("seller_payout_requests")
    .select("id,store_id,requested_by,amount_cents,currency,status,request_note,provider_reference,created_at,updated_at,seller_stores(name,slug)")
    .order("created_at", { ascending: true }).limit(200);
  if (error) return Response.json({ error: "Unable to load payout requests." }, { status: 503 });
  return Response.json({ payouts: data ?? [] });
}
