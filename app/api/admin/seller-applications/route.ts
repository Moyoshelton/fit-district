import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

const STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
type ApplicationStatus = typeof STATUSES[number];

export async function GET(request: Request) {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: adminUser, error: adminError } = await admin
    .from("platform_admins").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (adminError || !adminUser) return Response.json({ error: "Platform administrator access required." }, { status: 403 });

  const url = new URL(request.url);
  const requestedStatus = url.searchParams.get("status") ?? "pending";
  if (requestedStatus !== "all" && !STATUSES.includes(requestedStatus as ApplicationStatus)) {
    return Response.json({ error: "Status must be pending, approved, rejected, suspended or all." }, { status: 400 });
  }

  const { data: applications, error } = await admin.from("seller_applications")
    .select("id,user_id,business_name,description,contact_email,contact_phone,status,application_status,rejection_reason,store_id,reviewed_by,reviewed_at,created_at")
    .order("created_at", { ascending: false }).limit(300);
  if (error) return Response.json({ error: "Unable to load seller applications." }, { status: 503 });

  const rows = applications ?? [];
  const userIds = [...new Set(rows.map((application) => application.user_id))];
  const storeIds = [...new Set(rows.map((application) => application.store_id).filter((id): id is string => Boolean(id)))];

  const [profilesResult, storesResult, authResults] = await Promise.all([
    userIds.length
      ? admin.from("profiles").select("id,full_name,email").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
    storeIds.length
      ? admin.from("seller_stores").select("id,name,status,slug").in("id", storeIds)
      : Promise.resolve({ data: [], error: null }),
    Promise.all(userIds.map(async (userId) => {
      const result = await admin.auth.admin.getUserById(userId);
      return { userId, user: result.data.user, error: result.error };
    })),
  ]);

  if (profilesResult.error || storesResult.error || authResults.some((result) => result.error && result.error.status !== 404)) {
    return Response.json({ error: "Unable to verify seller account and store records." }, { status: 503 });
  }

  const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));
  const stores = new Map((storesResult.data ?? []).map((store) => [store.id, store]));
  const authUsers = new Map(authResults.map((result) => [result.userId, result.user]));

  const enriched = rows.map((application) => {
    const authUser = authUsers.get(application.user_id);
    const profile = profiles.get(application.user_id);
    const store = application.store_id ? stores.get(application.store_id) ?? null : null;
    return {
      ...application,
      seller: {
        userId: application.user_id,
        email: authUser?.email ?? profile?.email ?? null,
        emailVerified: Boolean(authUser?.email_confirmed_at),
        accountExists: Boolean(authUser && !authUser.deleted_at),
        fullName: profile?.full_name ?? authUser?.user_metadata?.full_name ?? null,
        lastSignInAt: authUser?.last_sign_in_at ?? null,
      },
      store,
    };
  });

  const counts = Object.fromEntries([
    ...STATUSES.map((status) => [status, rows.filter((application) => application.status === status).length]),
    ["all", rows.length],
  ]);
  const filtered = requestedStatus === "all"
    ? enriched
    : enriched.filter((application) => application.status === requestedStatus);

  return Response.json({ applications: filtered, counts, selectedStatus: requestedStatus });
}
