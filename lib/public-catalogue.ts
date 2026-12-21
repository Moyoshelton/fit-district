import { createAdminClient } from "./supabase/admin";

export async function getPublicProduct(productId: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select("id,name,description,price_cents,pricing_mode,currency,created_at,store_id,seller_stores!inner(name,slug,logo_url,status),product_images(id,image_url,alt_text,display_order,is_primary),categories(name)")
    .eq("id", productId)
    .eq("status", "published")
    .eq("seller_stores.status", "approved")
    .maybeSingle();

  if (error) {
    console.error("Public product lookup failed", error);
    return null;
  }
  return data;
}

export async function getPublicBrandProducts(slug: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select("id,name,description,price_cents,pricing_mode,currency,created_at,store_id,seller_stores!inner(name,slug,logo_url,status),product_images(id,image_url,alt_text,display_order,is_primary),categories(name)")
    .eq("status", "published")
    .eq("seller_stores.status", "approved")
    .eq("seller_stores.slug", slug)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Public brand catalogue lookup failed", error);
    return [];
  }
  return data ?? [];
}

export function relation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export function publicPrice(product: { pricing_mode?: string | null; price_cents?: number | null; currency?: string | null }) {
  if (product.pricing_mode === "on_request" || product.price_cents == null) return "Price on request";
  const currency = product.currency === "BWP" ? "BWP" : "USD";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code" }).format(Number(product.price_cents) / 100);
}
