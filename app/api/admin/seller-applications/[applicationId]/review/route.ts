import { createAdminClient } from "../../../../../../lib/supabase/admin";
import { createClient } from "../../../../../../lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request, context: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await context.params;
  if (!UUID.test(applicationId)) return Response.json({ error: "Application ID is invalid." }, { status: 400 });

  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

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
  const input = body as { decision?: unknown; rejectionReason?: unknown };
  if (input.decision !== "approve" && input.decision !== "reject") {
    return Response.json({ error: "Decision must be approve or reject." }, { status: 400 });
  }
  const reason = typeof input.rejectionReason === "string" ? input.rejectionReason.trim() : "";
  if (input.decision === "reject" && (!reason || reason.length > 1000)) {
    return Response.json({ error: "A rejection reason of 1–1000 characters is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (input.decision === "approve") {
    const { data: application, error: applicationError } = await admin
      .from("seller_applications")
      .select("id,user_id,status")
      .eq("id", applicationId)
      .maybeSingle();

    if (applicationError) return Response.json({ error: "Unable to verify the seller application." }, { status: 503 });
    if (!application || application.status !== "pending") {
      return Response.json({ error: "Only pending seller applications can be approved." }, { status: 409 });
    }

    const { data: sellerResult, error: sellerError } = await admin.auth.admin.getUserById(application.user_id);
    if (sellerError || !sellerResult.user || sellerResult.user.deleted_at) {
      return Response.json({ error: "The seller's Supabase Auth account could not be verified." }, { status: 409 });
    }
    if (!sellerResult.user.email_confirmed_at) {
      return Response.json({ error: "The seller must confirm their email address before approval." }, { status: 409 });
    }
  }

  const { data, error } = await admin.rpc("review_seller_application", {
    p_application_id: applicationId,
    p_admin_user_id: user.id,
    p_decision: input.decision,
    p_rejection_reason: input.decision === "reject" ? reason : null,
  });
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "P0001" ? 409 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Application review failed." }, { status });
  }
  return Response.json(data);
}
