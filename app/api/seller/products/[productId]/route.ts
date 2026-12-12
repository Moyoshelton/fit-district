import { createClient } from "../../../../../lib/supabase/server";
import { parseSellerProductInput, toSellerProductRpcPayload } from "../../../../../lib/catalogue/validation";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function rpcStatus(code?: string) {
  if (code === "42501") return 403;
  if (code === "22023") return 400;
  if (code === "P0002") return 404;
  if (code === "P0001" || code === "23505") return 409;
  return 500;
}

export async function PATCH(
  request: Request,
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

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 65_536) {
    return Response.json({ error: "Request body is too large." }, { status: 413 });
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 65_536) return Response.json({ error: "Request body is too large." }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const parsed = parseSellerProductInput(body);
  if (!parsed.success) return Response.json({ error: parsed.error }, { status: 400 });

  const rpcPayload = toSellerProductRpcPayload(parsed.data);
  const { data, error } = await supabase.rpc("save_seller_product", {
    p_store_id: parsed.data.storeId,
    p_product_id: productId,
    p_product: rpcPayload.product,
    p_variants: rpcPayload.variants,
  });

  if (error || !data) {
    return Response.json(
      { error: error?.message ?? "Could not update product." },
      { status: rpcStatus(error?.code) },
    );
  }

  const { data: product, error: readError } = await supabase
    .from("products")
    .select("id,status,rejection_reason,pricing_mode,currency,price_cents")
    .eq("id", productId)
    .single();

  if (readError || !product) {
    return Response.json({ productId: data, message: "Product saved; refresh to reload its current review status." });
  }

  return Response.json({ product });
}
