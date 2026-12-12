import { createAdminClient } from "../../../../../../lib/supabase/admin";
import { createClient } from "../../../../../../lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  const { productId } = await context.params;
  if (!UUID_PATTERN.test(productId)) {
    return Response.json({ error: "Product ID is invalid." }, { status: 400 });
  }

  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 4096) {
    return Response.json({ error: "Request body is too large." }, { status: 413 });
  }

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
  const rejectionReason = typeof input.rejectionReason === "string" ? input.rejectionReason.trim() : "";
  if (input.decision === "reject" && (rejectionReason.length < 1 || rejectionReason.length > 1000)) {
    return Response.json({ error: "A rejection reason of 1–1000 characters is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("review_seller_product", {
    p_product_id: productId,
    p_admin_user_id: user.id,
    p_decision: input.decision,
    p_rejection_reason: input.decision === "reject" ? rejectionReason : null,
  });

  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "P0001" ? 409 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Product review could not be completed." }, { status });
  }

  return Response.json(data);
}
