import { createAdminClient } from "../../../../../lib/supabase/admin";
import { createClient } from "../../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: adminUser, error: adminError } = await admin
    .from("platform_admins").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (adminError || !adminUser) return Response.json({ error: "Platform administrator access required." }, { status: 403 });

  const { data, error } = await admin.from("seller_applications")
    .select("id,user_id,business_name,description,contact_email,contact_phone,status,rejection_reason,created_at")
    .eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  if (error) return Response.json({ error: "Unable to load seller applications." }, { status: 503 });
  return Response.json({ applications: data ?? [] });
}
