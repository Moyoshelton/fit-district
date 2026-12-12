import { createClient } from "../../../../../../lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  _request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  const { productId } = await context.params;
  if (!UUID_PATTERN.test(productId)) {
    return Response.json({ error: "Product ID is invalid." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("submit_seller_product_for_review", {
    p_product_id: productId,
  });

  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.code === "P0001" ? 409 : 500;
    return Response.json({ error: error?.message ?? "Could not submit this product for review." }, { status });
  }

  return Response.json({ productId: data, status: "pending" });
}
