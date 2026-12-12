import { NextResponse } from "next/server";
import { createClient } from "../../../../../../lib/supabase/server";
import { availableVariantStock, isPurchasableProduct, isSelectableVariant } from "../../../../../../lib/cart/validation";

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
  if (!isPurchasableProduct({ status: product.status, pricing_mode: product.pricing_mode, currency: product.currency })) {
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
    const stock = rows[0] ? availableVariantStock(rows[0].quantity_on_hand, rows[0].quantity_reserved) : 0;
    const priceCents = variant.price_cents ?? product.price_cents;
    return {
      id: variant.id,
      size: variant.size,
      colour: variant.colour,
      priceCents,
      availableQuantity: stock,
      available: isSelectableVariant({ is_active: variant.is_active, price_cents: priceCents, availableQuantity: stock }),
    };
  });
  return NextResponse.json({ product: { id: product.id, name: product.name, basePriceCents: product.price_cents }, variants: availableVariants });
}
