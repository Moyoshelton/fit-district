import { createClient } from "../../../../lib/supabase/server";
import { parseSellerProductInput, toSellerProductRpcPayload } from "../../../../lib/catalogue/validation";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function rpcStatus(code?: string) {
  if (code === "42501") return 403;
  if (code === "22023") return 400;
  if (code === "P0002") return 404;
  if (code === "P0001" || code === "23505") return 409;
  return 500;
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("seller_members")
    .select("store_id,access_role,seller_stores!inner(id,name,slug,status,logo_url,banner_url)")
    .eq("user_id", user.id);

  if (membershipError) {
    return Response.json({ error: "Could not load seller store access." }, { status: 500 });
  }

  const stores = (memberships ?? []).map((membership) => {
    const relatedStore = membership.seller_stores;
    const store = Array.isArray(relatedStore) ? relatedStore[0] : relatedStore;
    return store ? { ...store, accessRole: membership.access_role } : null;
  }).filter((store): store is NonNullable<typeof store> => store !== null);

  const storeIds = stores.map((store) => store.id);
  if (storeIds.length === 0) {
    return Response.json({ stores: [], categories: [], products: [] });
  }

  const requestedStoreId = new URL(request.url).searchParams.get("storeId");
  if (requestedStoreId && !UUID_PATTERN.test(requestedStoreId)) {
    return Response.json({ error: "storeId is invalid." }, { status: 400 });
  }
  if (requestedStoreId && !storeIds.includes(requestedStoreId)) {
    return Response.json({ error: "You do not have access to this store." }, { status: 403 });
  }

  const productQuery = supabase
    .from("products")
    .select("id,store_id,category_id,name,slug,description,brand_name,sku,price_cents,compare_at_price_cents,pricing_mode,currency,status,rejection_reason,created_at,updated_at,product_variants(id,size,colour,price_cents,is_active,inventory(quantity_on_hand,quantity_reserved)),product_images(id,image_url,alt_text,display_order,is_primary),categories(name)")
    .in("store_id", requestedStoreId ? [requestedStoreId] : storeIds)
    .order("created_at", { ascending: false })
    .limit(200);

  const [{ data: products, error: productsError }, { data: categories, error: categoriesError }] = await Promise.all([
    productQuery,
    supabase.from("categories").select("id,name,slug").eq("is_active", true).order("display_order"),
  ]);

  if (productsError || categoriesError) {
    return Response.json({ error: "Could not load the seller catalogue." }, { status: 500 });
  }

  return Response.json({
    stores,
    categories: categories ?? [],
    products: products ?? [],
    checkoutCurrencies: ["USD"],
    catalogueCurrencies: ["USD", "BWP"],
  });
}

export async function POST(request: Request) {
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
    p_product_id: null,
    p_product: rpcPayload.product,
    p_variants: rpcPayload.variants,
  });

  if (error || !data) {
    return Response.json(
      { error: error?.message ?? "Could not create product." },
      { status: rpcStatus(error?.code) },
    );
  }

  return Response.json({ productId: data, status: "draft" }, { status: 201 });
}
