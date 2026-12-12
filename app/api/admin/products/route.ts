import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: adminUser, error: adminError } = await admin
    .from("platform_admins")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (adminError || !adminUser) {
    return Response.json({ error: "Platform administrator access required." }, { status: 403 });
  }

  const { data: products, error } = await admin
    .from("products")
    .select("id,store_id,name,description,sku,price_cents,compare_at_price_cents,pricing_mode,currency,status,created_at,seller_stores!inner(id,name,slug),categories(name),product_images(id,image_url,alt_text,display_order,is_primary),product_variants(id,size,colour,price_cents,is_active,inventory(quantity_on_hand,quantity_reserved))")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);

  if (error) {
    return Response.json({ error: "Unable to load products awaiting review." }, { status: 503 });
  }

  return Response.json({ products: products ?? [] });
}
