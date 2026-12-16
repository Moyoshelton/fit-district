import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  let adminRecord: { id: string } | null;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("platform_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      return Response.json({ error: "Unable to resolve account access." }, { status: 503 });
    }
    adminRecord = data;
  } catch {
    return Response.json({ error: "Administrator access lookup is temporarily unavailable." }, { status: 503 });
  }

  if (adminRecord) return Response.json({ destination: "/admin" });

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
