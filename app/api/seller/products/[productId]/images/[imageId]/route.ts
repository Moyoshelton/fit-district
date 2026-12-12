import { createClient } from "../../../../../../../lib/supabase/server";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ productId: string; imageId: string }> },
) {
  const { productId, imageId } = await context.params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: image, error: imageError } = await supabase
    .from("product_images")
    .select("id,product_id,image_url,is_primary,products!inner(store_id)")
    .eq("id", imageId)
    .eq("product_id", productId)
    .maybeSingle();

  if (imageError || !image) {
    return Response.json({ error: "Product image not found." }, { status: 404 });
  }

  const relatedProduct = image.products;
  const product = Array.isArray(relatedProduct) ? relatedProduct[0] : relatedProduct;
  const storeId = product?.store_id;
  if (!storeId) {
    return Response.json({ error: "Product ownership could not be verified." }, { status: 403 });
  }

  const { data: membership, error: membershipError } = await supabase
    .from("seller_members")
    .select("store_id")
    .eq("store_id", storeId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    return Response.json({ error: "You do not have access to this product image." }, { status: 403 });
  }

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) {
    return Response.json({ error: "Storage is not configured." }, { status: 503 });
  }

  let objectPath: string;
  try {
    const imageUrl = new URL(image.image_url);
    const supabaseUrl = new URL(configuredUrl);
    const publicPrefix = "/storage/v1/object/public/product-media/";
    if (imageUrl.origin !== supabaseUrl.origin || !imageUrl.pathname.startsWith(publicPrefix)) {
      return Response.json({ error: "Image does not belong to the product-media bucket." }, { status: 400 });
    }
    objectPath = decodeURIComponent(imageUrl.pathname.slice(publicPrefix.length));
  } catch {
    return Response.json({ error: "Stored image URL is invalid." }, { status: 400 });
  }

  if (
    !objectPath.startsWith(`${storeId}/${productId}/`) ||
    objectPath.split("/").some((part) => part === "." || part === "..")
  ) {
    return Response.json({ error: "Image storage ownership could not be verified." }, { status: 403 });
  }

  const { error: deleteError } = await supabase
    .from("product_images")
    .delete()
    .eq("id", imageId)
    .eq("product_id", productId);

  if (deleteError) {
    return Response.json({ error: "The image record could not be deleted. The stored file was left untouched." }, { status: 500 });
  }

  let warning: string | undefined;
  if (image.is_primary) {
    const { data: nextImage } = await supabase
      .from("product_images")
      .select("id")
      .eq("product_id", productId)
      .order("display_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (nextImage) {
      const { error: promoteError } = await supabase
        .from("product_images")
        .update({ is_primary: true })
        .eq("id", nextImage.id);
      if (promoteError) warning = "The image was deleted, but the next image could not be marked as primary.";
    }
  }

  // Remove the storage object only after its catalogue reference is deleted.
  // A storage failure leaves an orphan object rather than a broken public URL.
  const { error: storageError } = await supabase.storage.from("product-media").remove([objectPath]);
  if (storageError) warning = "The image was removed from the catalogue, but its stored file could not be cleaned up.";

  return Response.json({ deleted: true, imageId, ...(warning ? { warning } : {}) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ productId: string; imageId: string }> },
) {
  const { productId, imageId } = await context.params;
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(productId) || !uuidPattern.test(imageId)) {
    return Response.json({ error: "Product or image ID is invalid." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || (body as { isPrimary?: unknown }).isPrimary !== true) {
    return Response.json({ error: "Only primary-image selection is supported." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: image, error: imageError } = await supabase
    .from("product_images")
    .select("id,product_id,products!inner(store_id)")
    .eq("id", imageId)
    .eq("product_id", productId)
    .maybeSingle();

  if (imageError || !image) {
    return Response.json({ error: "Product image not found." }, { status: 404 });
  }

  const relatedProduct = image.products;
  const product = Array.isArray(relatedProduct) ? relatedProduct[0] : relatedProduct;
  const storeId = product?.store_id;
  if (!storeId) {
    return Response.json({ error: "Product ownership could not be verified." }, { status: 403 });
  }

  const { data: membership, error: membershipError } = await supabase
    .from("seller_members")
    .select("store_id")
    .eq("store_id", storeId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    return Response.json({ error: "You do not have access to this product image." }, { status: 403 });
  }

  const { data: previousPrimary, error: previousPrimaryError } = await supabase
    .from("product_images")
    .select("id")
    .eq("product_id", productId)
    .eq("is_primary", true)
    .maybeSingle();

  if (previousPrimaryError) {
    return Response.json({ error: "Could not inspect the current primary image." }, { status: 500 });
  }

  const { error: clearError } = await supabase
    .from("product_images")
    .update({ is_primary: false })
    .eq("product_id", productId);
  if (clearError) {
    return Response.json({ error: "Could not update the product's primary image." }, { status: 500 });
  }

  const { data: updatedImage, error: updateError } = await supabase
    .from("product_images")
    .update({ is_primary: true })
    .eq("id", imageId)
    .eq("product_id", productId)
    .select("id,image_url,alt_text,display_order,is_primary")
    .single();

  if (updateError || !updatedImage) {
    if (previousPrimary?.id) {
      await supabase
        .from("product_images")
        .update({ is_primary: true })
        .eq("id", previousPrimary.id)
        .eq("product_id", productId);
    }
    return Response.json({ error: "The primary image could not be selected. The previous primary image was restored where possible." }, { status: 500 });
  }

  return Response.json({ image: updatedImage });
}
