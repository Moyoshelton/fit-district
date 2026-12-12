import { NextResponse } from "next/server";
import { createClient } from "../../../../../../lib/supabase/server";

export async function GET(_request: Request, context: { params: Promise<{ productId: string }> }) {
  const { productId } = await context.params;
  const client = await createClient();
  const { data: product, error: productError } = await client
    .from("products")
    .select("id,name,price_cents,pricing_mode,currency,status,seller_stores!inner(status)")
    .eq("id", productId)
    .eq("status", "published")
    .eq("seller_stores.status", "approved")
    .maybeSingle();
  if (productError || !product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (product.pricing_mode !== "fixed" || product.currency !== "USD") {
    return NextResponse.json({ error: "This product is catalogue-only and cannot be purchased." }, { status: 400 });
  }
  const { data: variants, error } = await client
    .from("product_variants")
    .select("id,size,colour,price_cents,is_active,inventory(quantity_on_hand,quantity_reserved)")
    .eq("product_id", productId)
    .eq("is_active", true)
    .order("size", { ascending: true });
  if (error) return NextResponse.json({ error: "Unable to load product variants." }, { status: 500 });
  const availableVariants = (variants ?? []).map((variant) => {
    const rows = Array.isArray(variant.inventory) ? variant.inventory : variant.inventory ? [variant.inventory] : [];
    const stock = rows[0] ? Math.max(0, rows[0].quantity_on_hand - rows[0].quantity_reserved) : 0;
    return {
      id: variant.id,
      size: variant.size,
      colour: variant.colour,
      priceCents: variant.price_cents ?? product.price_cents,
      availableQuantity: stock,
      available: stock > 0 && (variant.price_cents ?? product.price_cents) > 0,
    };
  });
  return NextResponse.json({ product: { id: product.id, name: product.name, basePriceCents: product.price_cents }, variants: availableVariants });
}
