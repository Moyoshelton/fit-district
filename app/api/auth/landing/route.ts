import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: adminRecord, error: adminError } = await admin
      .from("platform_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (!adminError && adminRecord) return Response.json({ destination: "/admin" });
    if (adminError) return Response.json({ error: "Unable to resolve account access." }, { status: 503 });
  } catch {
    // Preview deployments may intentionally omit the server-only service-role key.
    // Seller routing can still be resolved safely from the user's own membership RLS.
  }

  const { data: memberships, error: membershipError } = await session
    .from("seller_members")
    .select("store_id")
    .eq("user_id", user.id)
    .limit(1);

  if (membershipError) {
    return Response.json({ error: "Unable to resolve seller access." }, { status: 503 });
  }
  return Response.json({ destination: memberships?.length ? "/seller" : "/" });
}
