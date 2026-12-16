import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

async function requirePlatformAdmin() {
  const session = await createClient();
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) return { user: null, admin: null, response: Response.json({ error: "Authentication required." }, { status: 401 }) };

  const admin = createAdminClient();
  const { data: record, error: adminError } = await admin
    .from("platform_admins")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (adminError || !record) {
    return { user: null, admin: null, response: Response.json({ error: "Platform administrator access required." }, { status: 403 }) };
  }
  return { user, admin, response: null };
}

export async function GET() {
  const access = await requirePlatformAdmin();
  if (access.response) return access.response;

  const admin = createAdminClient();
  const { data: userPage, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) return Response.json({ error: "Unable to load platform users." }, { status: 503 });

  const users = userPage.users ?? [];
  const ids = users.map((user) => user.id);
  if (ids.length === 0) return Response.json({ users: [] });

  const [profiles, roles, platformAdmins, allowlist, memberships, applications] = await Promise.all([
    admin.from("profiles").select("id,full_name,email").in("id", ids),
    admin.from("user_roles").select("user_id,role").in("user_id", ids),
    admin.from("platform_admins").select("id,user_id,is_active,created_at").in("user_id", ids),
    admin.from("platform_admin_email_allowlist").select("email"),
    admin.from("seller_members").select("user_id,store_id,access_role").in("user_id", ids),
    admin.from("seller_applications").select("user_id,business_name,status,application_status").in("user_id", ids),
  ]);

  if (profiles.error || roles.error || platformAdmins.error || allowlist.error || memberships.error || applications.error) {
    return Response.json({ error: "Unable to load platform user permissions." }, { status: 503 });
  }

  const profileById = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
  const rolesById = new Map<string, string[]>();
  for (const role of roles.data ?? []) {
    rolesById.set(role.user_id, [...(rolesById.get(role.user_id) ?? []), role.role]);
  }
  const adminById = new Map((platformAdmins.data ?? []).map((record) => [record.user_id, record]));
  const allowlistedEmails = new Set((allowlist.data ?? []).map((entry) => entry.email));

  const storeIds = [...new Set((memberships.data ?? []).map((membership) => membership.store_id))];
  const { data: stores, error: storesError } = storeIds.length
    ? await admin.from("seller_stores").select("id,name,slug,status").in("id", storeIds)
    : { data: [], error: null };
  if (storesError) return Response.json({ error: "Unable to load registered seller stores." }, { status: 503 });

  const storesById = new Map((stores ?? []).map((store) => [store.id, store]));
  const membershipsByUser = new Map<string, Array<{ id: string; name: string; slug: string; status: string; accessRole: string }>>();
  for (const membership of memberships.data ?? []) {
    const store = storesById.get(membership.store_id);
    if (!store) continue;
    membershipsByUser.set(membership.user_id, [
      ...(membershipsByUser.get(membership.user_id) ?? []),
      { ...store, accessRole: membership.access_role },
    ]);
  }
  const applicationByUser = new Map((applications.data ?? []).map((application) => [application.user_id, application]));

  return Response.json({
    users: users.map((user) => {
      const adminRecord = adminById.get(user.id);
      return {
        id: user.id,
        email: user.email,
        emailVerified: Boolean(user.email_confirmed_at),
        createdAt: user.created_at,
        lastSignInAt: user.last_sign_in_at,
        fullName: profileById.get(user.id)?.full_name ?? user.user_metadata?.full_name ?? null,
        roles: rolesById.get(user.id) ?? [],
        platformAdmin: Boolean(adminRecord?.is_active),
        isAllowlisted: Boolean(user.email && allowlistedEmails.has(user.email.toLowerCase())),
        stores: membershipsByUser.get(user.id) ?? [],
        sellerApplication: applicationByUser.get(user.id) ?? null,
        platformAdminRecordId: adminRecord?.id ?? null,
      };
    }).sort((a, b) => (a.email ?? "").localeCompare(b.email ?? "")),
  });
}

export async function PATCH(request: Request) {
  const access = await requirePlatformAdmin();
  if (access.response) return access.response;
  if (!access.user) return Response.json({ error: "Authentication required." }, { status: 401 });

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

  const input = body as { userId?: unknown; isActive?: unknown };
  if (
    typeof input.userId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.userId) ||
    typeof input.isActive !== "boolean"
  ) {
    return Response.json({ error: "A valid userId and isActive boolean are required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("set_allowlisted_platform_admin_access", {
    p_actor_user_id: access.user.id,
    p_target_user_id: input.userId,
    p_is_active: input.isActive,
  });

  if (error || !data) {
    const status = error?.code === "42501" ? 403
      : error?.code === "P0002" ? 404
      : error?.code === "22023" ? 400
      : 503;
    return Response.json({ error: error?.message ?? "Administrator access could not be changed." }, { status });
  }
  return Response.json(data);
}
