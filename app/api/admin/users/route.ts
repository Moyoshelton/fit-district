import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

const DEFAULT_ADMIN_PERMISSIONS = [
  ["users.read", "View registered platform users and their roles."],
  ["admins.manage", "Manage allowlisted platform administrator access."],
  ["seller_applications.review", "Approve or reject seller applications."],
  ["stores.read", "View registered seller stores and memberships."],
  ["audit.read", "View platform administrative audit history."],
] as const;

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

  const [profiles, roles, platformAdmins, allowlist] = await Promise.all([
    admin.from("profiles").select("id,full_name,email").in("id", ids),
    admin.from("user_roles").select("user_id,role").in("user_id", ids),
    admin.from("platform_admins").select("id,user_id,is_active,created_at").in("user_id", ids),
    admin.from("platform_admin_email_allowlist").select("email"),
  ]);

  if (profiles.error || roles.error || platformAdmins.error || allowlist.error) {
    return Response.json({ error: "Unable to load platform user permissions." }, { status: 503 });
  }

  const profileById = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
  const rolesById = new Map<string, string[]>();
  for (const role of roles.data ?? []) {
    rolesById.set(role.user_id, [...(rolesById.get(role.user_id) ?? []), role.role]);
  }
  const adminById = new Map((platformAdmins.data ?? []).map((record) => [record.user_id, record]));
  const allowlistedEmails = new Set((allowlist.data ?? []).map((entry) => entry.email));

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
  if (typeof input.userId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.userId) || typeof input.isActive !== "boolean") {
    return Response.json({ error: "A valid userId and isActive boolean are required." }, { status: 400 });
  }
  if (input.userId === access.user.id && input.isActive === false) {
    return Response.json({ error: "You cannot deactivate your own administrator account." }, { status: 409 });
  }

  const admin = createAdminClient();
  const { data: targetResult, error: targetError } = await admin.auth.admin.getUserById(input.userId);
  const target = targetResult?.user;
  if (targetError || !target || target.deleted_at || !target.email) {
    return Response.json({ error: "The target Auth user does not exist or is unavailable." }, { status: 404 });
  }

  if (input.isActive) {
    if (!target.email_confirmed_at) {
      return Response.json({ error: "The target account must have a verified email before administrator access can be granted." }, { status: 409 });
    }
    const { data: allowed, error: allowlistError } = await admin
      .from("platform_admin_email_allowlist")
      .select("email")
      .eq("email", target.email.toLowerCase())
      .maybeSingle();
    if (allowlistError || !allowed) {
      return Response.json({ error: "Only verified accounts on the Synexis administrator allowlist can be promoted." }, { status: 403 });
    }

    const { data: adminRecord, error: upsertError } = await admin
      .from("platform_admins")
      .upsert({ user_id: target.id, assigned_by: access.user.id, is_active: true }, { onConflict: "user_id" })
      .select("id")
      .single();
    if (upsertError || !adminRecord) return Response.json({ error: "Administrator access could not be granted." }, { status: 503 });

    const permissionRows = DEFAULT_ADMIN_PERMISSIONS.map(([permission_key, description]) => ({ permission_key, description }));
    const { error: permissionSeedError } = await admin.from("admin_permissions").upsert(permissionRows, { onConflict: "permission_key", ignoreDuplicates: true });
    if (permissionSeedError) return Response.json({ error: "Administrator permissions could not be initialized." }, { status: 503 });
    const { data: permissions, error: permissionReadError } = await admin
      .from("admin_permissions").select("id,permission_key").in("permission_key", DEFAULT_ADMIN_PERMISSIONS.map(([key]) => key));
    if (permissionReadError) return Response.json({ error: "Administrator permissions could not be loaded." }, { status: 503 });
    const assignments = (permissions ?? []).map((permission) => ({
      admin_id: adminRecord.id,
      permission_id: permission.id,
      granted_by: access.user!.id,
    }));
    if (assignments.length) {
      const { error: assignmentError } = await admin.from("admin_user_permissions").upsert(assignments, { onConflict: "admin_id,permission_id", ignoreDuplicates: true });
      if (assignmentError) return Response.json({ error: "Administrator permissions could not be assigned." }, { status: 503 });
    }

    await admin.from("admin_audit_logs").insert({
      admin_user_id: access.user.id,
      action: "platform_admin_activated",
      entity_type: "platform_admin",
      entity_id: adminRecord.id,
      new_values: { user_id: target.id, email: target.email.toLowerCase(), is_active: true },
    });
    return Response.json({ userId: target.id, isActive: true });
  }

  const { data: existing, error: existingError } = await admin
    .from("platform_admins").select("id,is_active").eq("user_id", target.id).maybeSingle();
  if (existingError || !existing) return Response.json({ error: "The target user is not a platform administrator." }, { status: 404 });
  if (!existing.is_active) return Response.json({ userId: target.id, isActive: false });

  const { error: updateError } = await admin
    .from("platform_admins").update({ is_active: false }).eq("id", existing.id);
  if (updateError) return Response.json({ error: "Administrator access could not be revoked." }, { status: 503 });

  await admin.from("admin_audit_logs").insert({
    admin_user_id: access.user.id,
    action: "platform_admin_deactivated",
    entity_type: "platform_admin",
    entity_id: existing.id,
    old_values: { user_id: target.id, email: target.email.toLowerCase(), is_active: true },
    new_values: { user_id: target.id, email: target.email.toLowerCase(), is_active: false },
  });
  return Response.json({ userId: target.id, isActive: false });
}
