import { createAdminClient } from "../../../../lib/supabase/admin";

// Public, read-only storefront feed. The service key is used only server-side and
// every collection is constrained to approved/published marketplace content.
export async function GET() {
  try {
    const supabase = createAdminClient();
    const [storesResult, productsResult, campaignsResult, outfitsResult, categoriesResult] = await Promise.all([
      supabase.from("seller_stores").select("id,name,slug,description,logo_url,status").eq("status", "approved").order("name", { ascending: true }),
      supabase.from("products").select("id,store_id,name,description,price_cents,pricing_mode,currency,status,created_at,seller_stores!inner(id,name,slug,logo_url,status),product_images(image_url,alt_text,is_primary,display_order),categories(name)").eq("status", "published").eq("seller_stores.status", "approved").order("created_at", { ascending: false }).limit(96),
      supabase.from("brand_campaigns").select("id,store_id,title,subtitle,description,image_url,mobile_image_url,destination_url,campaign_type,display_order,starts_at,ends_at,seller_stores(name,slug,logo_url,status)").eq("status", "active").order("display_order", { ascending: true }).limit(12),
      supabase.from("outfits").select("id,title,description,cover_image_url,published_at,creator_profiles!inner(display_name,status)").eq("status", "published").eq("creator_profiles.status", "approved").order("published_at", { ascending: false }).limit(48),
      supabase.from("categories").select("name").eq("is_active", true).order("display_order", { ascending: true }),
    ]);

    const failure = storesResult.error || productsResult.error || campaignsResult.error || outfitsResult.error || categoriesResult.error;
    if (failure) {
      console.error("Public marketplace feed query failed", failure);
      return Response.json({ error: "The marketplace catalogue is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    return Response.json({
      stores: storesResult.data ?? [],
      products: productsResult.data ?? [],
      campaigns: campaignsResult.data ?? [],
      outfits: outfitsResult.data ?? [],
      categories: categoriesResult.data ?? [],
    }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("Public marketplace feed unavailable", error);
    return Response.json({ error: "The marketplace catalogue is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
