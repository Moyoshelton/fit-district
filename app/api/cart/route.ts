import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { availableVariantStock, isPurchasableProduct, isSelectableVariant, validateCartQuantity } from "../../../lib/cart/validation";


async function getUserCart(client: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: existing, error: readError } = await client
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) throw new Error("Unable to load your shopping bag.");
  if (existing) return existing.id as string;

  const { data: created, error: createError } = await client
    .from("carts")
    .insert({ user_id: userId, currency: "USD" })
    .select("id")
    .single();
  if (created) return created.id as string;

  // A simultaneous first request may have created the unique user cart.
  const { data: raced, error: retryError } = await client
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (raced) return raced.id as string;
  throw new Error(createError?.message || retryError?.message || "Unable to create your shopping bag.");
}

async function readCart(client: Awaited<ReturnType<typeof createClient>>, cartId: string) {
  const { data: rows, error } = await client
    .from("cart_items")
    .select("id,product_id,variant_id,quantity,added_at")
    .eq("cart_id", cartId)
    .order("added_at", { ascending: false });
  if (error) throw new Error("Unable to load your shopping bag.");
  const items = rows ?? [];
  if (items.length === 0) return { items: [], subtotalCents: 0, currency: "USD" };

  const productIds = [...new Set(items.map((item) => item.product_id))];
  const variantIds = [...new Set(items.map((item) => item.variant_id))];
  const [{ data: products, error: productsError }, { data: variants, error: variantsError }] = await Promise.all([
    client.from("products").select("id,name,price_cents,pricing_mode,currency,status,store_id,seller_stores(name,status),product_images(image_url,is_primary,display_order)").in("id", productIds),
    client.from("product_variants").select("id,product_id,size,colour,price_cents,is_active,inventory(quantity_on_hand,quantity_reserved)").in("id", variantIds),
  ]);
  if (productsError || variantsError) throw new Error("Unable to load product details for your bag.");

  const productMap = new Map((products ?? []).map((product) => [product.id, product] as const));
  const variantMap = new Map((variants ?? []).map((variant) => [variant.id, variant] as const));
  let subtotalCents = 0;
  const result = items.map((item) => {
    const product = productMap.get(item.product_id);
    const variant = variantMap.get(item.variant_id);
    const inventoryRows = Array.isArray(variant?.inventory) ? variant.inventory : variant?.inventory ? [variant.inventory] : [];
    const inventory = inventoryRows[0];
    const available = inventory ? availableVariantStock(inventory.quantity_on_hand, inventory.quantity_reserved) : 0;
    const images = [...((product?.product_images ?? []) as { image_url: string; is_primary: boolean; display_order: number }[])].sort((a,b) => Number(b.is_primary)-Number(a.is_primary) || a.display_order-b.display_order);
    const store = Array.isArray(product?.seller_stores) ? product?.seller_stores[0] : product?.seller_stores;
    const unitPriceCents = variant?.price_cents ?? product?.price_cents ?? null;
    const purchasable = Boolean(
      product && variant && isPurchasableProduct({ status: product.status, pricing_mode: product.pricing_mode, currency: product.currency }) && store?.status === "approved" &&
      isSelectableVariant({ is_active: variant.is_active, price_cents: unitPriceCents, availableQuantity: available }) && available >= item.quantity
    );
    if (purchasable && unitPriceCents !== null) subtotalCents += unitPriceCents * item.quantity;
    return {
      id: item.id,
      productId: item.product_id,
      variantId: item.variant_id,
      quantity: item.quantity,
      productName: product?.name ?? "Unavailable product",
      sellerName: store?.name ?? "",
      size: variant?.size ?? "",
      colour: variant?.colour ?? "",
      unitPriceCents,
      lineTotalCents: unitPriceCents !== null ? unitPriceCents * item.quantity : null,
      availableQuantity: available,
      imageUrl: images[0]?.image_url ?? null,
      currency: product?.currency ?? null,
      pricingMode: product?.pricing_mode ?? null,
      purchasable,
      unavailableReason: !product || !variant || product.status !== "published" || store?.status !== "approved"
        ? "This product is no longer available."
        : product.currency !== "USD" || product.pricing_mode !== "fixed"
          ? "Only fixed-price USD products can be purchased."
          : !variant.is_active
            ? "This variant is no longer available."
            : !inventory || inventory.quantity_on_hand - inventory.quantity_reserved < item.quantity
              ? "There is not enough stock for this quantity."
              : null,
    };
  });
  return { items: result, subtotalCents, currency: "USD" };
}

export async function GET() {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  try {
    const cartId = await getUserCart(client, user.id);
    return NextResponse.json(await readCart(client, cartId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load your bag." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let input: { productId?: unknown; variantId?: unknown; quantity?: unknown };
  try { input = await request.json(); } catch { return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 }); }
  const quantity = validateCartQuantity(input.quantity ?? 1);
  if (typeof input.productId !== "string" || typeof input.variantId !== "string" || quantity === null) {
    return NextResponse.json({ error: "Choose a valid product variant and quantity (1–25)." }, { status: 400 });
  }

  const { data: product, error: productError } = await client
    .from("products")
    .select("id,status,price_cents,pricing_mode,currency,seller_stores!inner(status)")
    .eq("id", input.productId)
    .eq("status", "published")
    .eq("seller_stores.status", "approved")
    .maybeSingle();
  if (productError || !product) return NextResponse.json({ error: "This product is no longer available." }, { status: 404 });
  if (!isPurchasableProduct({ status: product.status, pricing_mode: product.pricing_mode, currency: product.currency })) {
    return NextResponse.json({ error: "Only fixed-price USD products can be added to your shopping bag." }, { status: 400 });
  }

  const { data: variant, error: variantError } = await client
    .from("product_variants")
    .select("id,product_id,is_active,price_cents,inventory(quantity_on_hand,quantity_reserved)")
    .eq("id", input.variantId)
    .eq("product_id", product.id)
    .eq("is_active", true)
    .maybeSingle();
  if (variantError || !variant) return NextResponse.json({ error: "That size and colour combination is unavailable." }, { status: 404 });
  const inventoryRows = Array.isArray(variant.inventory) ? variant.inventory : variant.inventory ? [variant.inventory] : [];
  const inventory = inventoryRows[0];
  const available = inventory ? availableVariantStock(inventory.quantity_on_hand, inventory.quantity_reserved) : 0;
  if (available < quantity) return NextResponse.json({ error: "That variant does not have enough stock.", availableQuantity: Math.max(0, available) }, { status: 409 });

  const cartId = await getUserCart(client, user.id);
  const { data: current, error: currentError } = await client
    .from("cart_items")
    .select("id,quantity")
    .eq("cart_id", cartId)
    .eq("variant_id", variant.id)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: "Unable to update your shopping bag." }, { status: 500 });
  const nextQuantity = (current?.quantity ?? 0) + quantity;
  if (nextQuantity > 25) return NextResponse.json({ error: "A maximum of 25 units per variant is allowed." }, { status: 400 });
  if (nextQuantity > available) return NextResponse.json({ error: "There is not enough stock for that quantity.", availableQuantity: Math.max(0, available) }, { status: 409 });

  const { error: saveError } = await client.from("cart_items").upsert(
    { cart_id: cartId, product_id: product.id, variant_id: variant.id, quantity: nextQuantity, updated_at: new Date().toISOString() },
    { onConflict: "cart_id,variant_id" },
  );
  if (saveError) return NextResponse.json({ error: "Unable to add this variant to your shopping bag." }, { status: 500 });
  return NextResponse.json(await readCart(client, cartId), { status: 200 });
}

export async function PATCH(request: Request) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  let input: { itemId?: unknown; quantity?: unknown };
  try { input = await request.json(); } catch { return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 }); }
  const quantity = validateCartQuantity(input.quantity);
  if (typeof input.itemId !== "string" || quantity === null) return NextResponse.json({ error: "A valid cart item and quantity (1–25) are required." }, { status: 400 });
  const cartId = await getUserCart(client, user.id);
  const { data: item, error: itemError } = await client.from("cart_items").select("id,variant_id").eq("id", input.itemId).eq("cart_id", cartId).maybeSingle();
  if (itemError || !item) return NextResponse.json({ error: "Cart item not found." }, { status: 404 });
  const { data: variant } = await client.from("product_variants").select("inventory(quantity_on_hand,quantity_reserved)").eq("id", item.variant_id).maybeSingle();
  const rows = Array.isArray(variant?.inventory) ? variant.inventory : variant?.inventory ? [variant.inventory] : [];
  const available = rows[0] ? availableVariantStock(rows[0].quantity_on_hand, rows[0].quantity_reserved) : 0;
  if (quantity > available) return NextResponse.json({ error: "There is not enough stock for that quantity.", availableQuantity: Math.max(0, available) }, { status: 409 });
  const { error } = await client.from("cart_items").update({ quantity, updated_at: new Date().toISOString() }).eq("id", item.id).eq("cart_id", cartId);
  if (error) return NextResponse.json({ error: "Unable to update this cart item." }, { status: 500 });
  return NextResponse.json(await readCart(client, cartId));
}

export async function DELETE(request: Request) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const itemId = new URL(request.url).searchParams.get("itemId");
  if (!itemId) return NextResponse.json({ error: "Cart item ID is required." }, { status: 400 });
  const cartId = await getUserCart(client, user.id);
  const { error } = await client.from("cart_items").delete().eq("id", itemId).eq("cart_id", cartId);
  if (error) return NextResponse.json({ error: "Unable to remove this item." }, { status: 500 });
  return NextResponse.json(await readCart(client, cartId));
}
