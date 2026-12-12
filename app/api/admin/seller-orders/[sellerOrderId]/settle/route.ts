import { createAdminClient } from "../../../../../../../lib/supabase/admin";
import { createClient } from "../../../../../../../lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;

export async function POST(_request: Request, context: { params: Promise<{ sellerOrderId: string }> }) {
  const { sellerOrderId } = await context.params;
  if (!UUID.test(sellerOrderId)) return Response.json({ error: "Seller order ID is invalid." }, { status: 400 });

  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("record_seller_order_earning", {
    p_seller_order_id: sellerOrderId,
    p_admin_user_id: user.id,
  });
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "55000" ? 409 : error?.code === "22023" ? 400 : 500;
    return Response.json({ error: error?.message ?? "Seller earning could not be recorded." }, { status });
  }
  return Response.json(data);
}
