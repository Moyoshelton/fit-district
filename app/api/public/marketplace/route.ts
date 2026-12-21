import { createAdminClient } from "../../../../lib/supabase/admin";

// Public read-only storefront feed. Never expose the service-role key to the client.
export async function GET() {
  try {
    const supabase = createAdminClient();
    const [productsResult, outfitsResult, categoriesResult, storesResult] = await Promise.all([
      supabase.from("products")
        .select("id,store_id,name,description,brand_name,price_cents,pricing_mode,currency,status,created_at,seller_stores!inner(id,name,slug,status),product_images(id,image_url,alt_text,display_order,is_primary),categories(name)")
        .eq("status", "published")
        .eq("seller_stores.status", "approved")
        .order("created_at", { ascending: false })
        .limit(96),
      supabase.from("outfits")
        .select("id,title,description,cover_image_url,published_at,creator_profiles!inner(display_name,username,status)")
        .eq("status", "published")
        .eq("creator_profiles.status", "approved")
        .order("published_at", { ascending: false })
        .limit(48),
      supabase.from("categories").select("name").eq("is_active", true).order("display_order", { ascending: true }),
      supabase.from("seller_stores").select("id,name,slug,logo_url,banner_url,status").eq("status", "approved").order("name", { ascending: true }),
    ]);

    if (productsResult.error) console.error("Public product catalogue query failed", productsResult.error);
    if (outfitsResult.error) console.error("Public outfit inspiration query failed", outfitsResult.error);
    if (categoriesResult.error) console.error("Public category query failed", categoriesResult.error);
    if (storesResult.error) console.error("Public approved brand query failed", storesResult.error);

    if (productsResult.error && outfitsResult.error) {
      return Response.json({ error: "The public marketplace feed is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    const products = (productsResult.data ?? []).map((row: any) => {
      const store = Array.isArray(row.seller_stores) ? row.seller_stores[0] : row.seller_stores;
      const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
      const images = [...(row.product_images ?? [])].sort((a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order);
      const currency = row.currency === "BWP" ? "BWP" : "USD";
      const pricingMode = row.pricing_mode === "on_request" ? "on_request" : "fixed";
      const price = pricingMode === "on_request" || row.price_cents == null
        ? "Price on request"
        : new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code" }).format(Number(row.price_cents) / 100);
      return { id: row.id, storeId: row.store_id, storeSlug: store?.slug || null, name: row.name, seller: store?.name || row.brand_name || "", category: category?.name || "Clothing", type: "PRODUCT", price, pricingMode, currency, canPurchase: pricingMode === "fixed" && currency === "USD", image: images[0]?.image_url || null, description: row.description || "" };
    });

    const storesById = new Map<string, any>();
    for (const store of storesResult.data ?? []) {
      const name = store.name || "FIT DISTRICT";
      storesById.set(store.id, { id: store.id, slug: store.slug || null, name,
        initials: String(name).trim().split(/\s+/).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase(),
        logoUrl: store.logo_url || null, bannerUrl: store.banner_url || null, description: "", products: [] });
    }
    for (const product of products) {
      const current = storesById.get(product.storeId);
      if (current) current.products.push(product);
    }

    const outfits = (outfitsResult.data ?? []).map((row: any) => {
      const creator = Array.isArray(row.creator_profiles) ? row.creator_profiles[0] : row.creator_profiles;
      return { id: row.id, name: row.title, creatorName: creator?.display_name || "FIT DISTRICT CREATOR", category: "Outfits", image: row.cover_image_url || null, description: row.description || "", publishedAt: row.published_at };
    });

    return Response.json({
      products,
      stores: Array.from(storesById.values()),
      outfits,
      campaigns: [],
      categories: categoriesResult.data ?? [],
      diagnostics: { productsAvailable: !productsResult.error, outfitsAvailable: !outfitsResult.error },
    }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("Public marketplace feed unavailable", error);
    return Response.json({ error: "The public marketplace feed is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
