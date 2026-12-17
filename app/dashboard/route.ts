import { NextResponse } from "next/server";
import { createAdminClient } from "../../../lib/supabase/admin";
import { createClient } from "../../../lib/supabase/server";

export async function GET(request: Request) {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  const origin = new URL(request.url).origin;

  if (authError || !user) {
    return NextResponse.redirect(new URL("/login?next=/dashboard", origin));
  }

  try {
    const admin = createAdminClient();
    const { data: adminRecord, error: adminError } = await admin
      .from("platform_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (adminError) {
      return NextResponse.redirect(new URL("/?dashboardError=access", origin));
    }
    if (adminRecord) {
      return NextResponse.redirect(new URL("/admin", origin));
    }
  } catch {
    // Preview deployments may not have the service-role key. Seller access
    // remains RLS-scoped; production fails closed if admin lookup is unavailable.
    if (process.env.VERCEL_ENV !== "preview") {
      return NextResponse.redirect(new URL("/?dashboardError=access", origin));
    }
  }

  const { data: memberships, error: membershipError } = await session
    .from("seller_members")
    .select("store_id")
    .eq("user_id", user.id)
    .limit(1);

  if (membershipError) {
    return NextResponse.redirect(new URL("/?dashboardError=access", origin));
  }

  return NextResponse.redirect(new URL(memberships?.length ? "/seller" : "/", origin));
}
