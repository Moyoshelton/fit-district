import { Buffer } from "node:buffer";
import { createClient } from "../../../../../../lib/supabase/server";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function detectImageMime(bytes: Buffer): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  const { productId } = await context.params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > MAX_IMAGE_BYTES + 65_536) {
    return Response.json({ error: "Product images must be 5 MB or smaller." }, { status: 413 });
  }

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id,store_id")
    .eq("id", productId)
    .maybeSingle();

  if (productError || !product) {
    return Response.json({ error: "Product not found in your catalogue." }, { status: 404 });
  }

  const { data: membership, error: membershipError } = await supabase
    .from("seller_members")
    .select("store_id")
    .eq("store_id", product.store_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    return Response.json({ error: "You do not have access to this product." }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Select a product image to upload." }, { status: 400 });
  }
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "Product images must be between 1 byte and 5 MB." }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectImageMime(bytes);
  if (!detectedMime || detectedMime !== file.type || !MIME_EXTENSIONS[detectedMime]) {
    return Response.json({ error: "Only genuine JPG, PNG and WebP images are accepted." }, { status: 415 });
  }

  const path = `${product.store_id}/${product.id}/${crypto.randomUUID()}.${MIME_EXTENSIONS[detectedMime]}`;
  const { error: uploadError } = await supabase.storage
    .from("product-media")
    .upload(path, bytes, {
      contentType: detectedMime,
      cacheControl: "31536000",
      upsert: false,
    });

  if (uploadError) {
    return Response.json({ error: "Image upload failed. Check the product-media storage policy." }, { status: 400 });
  }

  const { count, error: countError } = await supabase
    .from("product_images")
    .select("id", { count: "exact", head: true })
    .eq("product_id", product.id);

  if (countError) {
    await supabase.storage.from("product-media").remove([path]);
    return Response.json({ error: "Could not inspect the product's existing images." }, { status: 500 });
  }
  if ((count ?? 0) >= 10) {
    await supabase.storage.from("product-media").remove([path]);
    return Response.json({ error: "A product can have at most 10 images." }, { status: 409 });
  }

  const { data: currentPrimary, error: currentPrimaryError } = await supabase
    .from("product_images")
    .select("id")
    .eq("product_id", product.id)
    .eq("is_primary", true)
    .maybeSingle();

  if (currentPrimaryError) {
    await supabase.storage.from("product-media").remove([path]);
    return Response.json({ error: "Could not inspect the current primary image." }, { status: 500 });
  }

  const requestedPrimary = formData.get("isPrimary") === "true";
  const isPrimary = requestedPrimary || (count ?? 0) === 0 || !currentPrimary;
  const altTextValue = formData.get("altText");
  const altText = typeof altTextValue === "string" ? altTextValue.trim().slice(0, 180) : "";
  const { data: image, error: imageError } = await supabase
    .from("product_images")
    .insert({
      product_id: product.id,
      image_url: supabase.storage.from("product-media").getPublicUrl(path).data.publicUrl,
      alt_text: altText || null,
      display_order: count ?? 0,
      is_primary: false,
    })
    .select("id,image_url,alt_text,display_order,is_primary")
    .single();

  if (imageError || !image) {
    await supabase.storage.from("product-media").remove([path]);
    if (imageError?.code === "23514") {
      return Response.json({ error: "A product can have at most 10 images." }, { status: 409 });
    }
    return Response.json({ error: "Image metadata could not be saved." }, { status: 500 });
  }

  let responseImage = image;
  if (isPrimary) {
    const { error: resetPrimaryError } = await supabase
      .from("product_images")
      .update({ is_primary: false })
      .eq("product_id", product.id);

    if (resetPrimaryError) {
      await supabase.from("product_images").delete().eq("id", image.id).eq("product_id", product.id);
      await supabase.storage.from("product-media").remove([path]);
      return Response.json({ error: "Could not update the product's primary image." }, { status: 500 });
    }

    const { data: selectedImage, error: selectPrimaryError } = await supabase
      .from("product_images")
      .update({ is_primary: true })
      .eq("id", image.id)
      .eq("product_id", product.id)
      .select("id,image_url,alt_text,display_order,is_primary")
      .single();

    if (selectPrimaryError || !selectedImage) {
      if (currentPrimary?.id) {
        await supabase
          .from("product_images")
          .update({ is_primary: true })
          .eq("id", currentPrimary.id)
          .eq("product_id", product.id);
      }
      await supabase.from("product_images").delete().eq("id", image.id).eq("product_id", product.id);
      await supabase.storage.from("product-media").remove([path]);
      return Response.json({ error: "The image was uploaded but could not be made primary. The previous primary image was restored." }, { status: 500 });
    }

    responseImage = selectedImage;
  }

  return Response.json({ image: responseImage }, { status: 201 });
}
