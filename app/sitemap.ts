import type { MetadataRoute } from "next";
import { createAdminClient } from "../lib/supabase/admin";

const siteUrl = "https://fitdistrict.synexistech.co.zw";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return [
      { url: siteUrl, changeFrequency: "daily", priority: 1 },
      { url: `${siteUrl}/sell`, changeFrequency: "monthly", priority: 0.7 },
    ];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select("id,created_at,seller_stores!inner(slug,status)")
    .eq("status", "published")
    .eq("seller_stores.status", "approved")
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    console.error("SEO sitemap catalogue query failed", error);
    return [{ url: siteUrl, changeFrequency: "daily", priority: 1 }];
  }

  const products = data ?? [];
  const brandSlugs = Array.from(new Set(products.map((product: any) => {
    const store = Array.isArray(product.seller_stores) ? product.seller_stores[0] : product.seller_stores;
    return typeof store?.slug === "string" ? store.slug : null;
  }).filter((slug): slug is string => Boolean(slug))));

  return [
    { url: siteUrl, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/sell`, changeFrequency: "monthly", priority: 0.7 },
    ...brandSlugs.map((slug) => ({
      url: `${siteUrl}/brands/${encodeURIComponent(slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...products.map((product: any) => ({
      url: `${siteUrl}/products/${product.id}`,
      lastModified: product.created_at ? new Date(product.created_at) : undefined,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
