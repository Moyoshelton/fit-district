import { Buffer } from "node:buffer";
import { createAdminClient } from "../../../../../../lib/supabase/admin";
import { createClient } from "../../../../../../lib/supabase/server";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
type BrandingKind = "logo" | "banner";

function detectImageMime(bytes: Buffer): string | null {
  if (bytes.length >= 5 && bytes.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function publicObjectPath(url: string | null, supabaseUrl: string, userId: string, storeId: string) {
  if (!url) return null;
  try {
    const imageUrl = new URL(url);
    const base = new URL(supabaseUrl);
    const prefix = "/storage/v1/object/public/seller-media/";
    if (imageUrl.origin !== base.origin || !imageUrl.pathname.startsWith(prefix)) return null;
    const path = decodeURIComponent(imageUrl.pathname.slice(prefix.length));
    if (!path.startsWith(`${userId}/${storeId}/`) || path.split("/").some((part) => part === "." || part === "..")) return null;
    return path;
  } catch {
    return null;
  }
}

export async function POST(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(storeId)) return Response.json({ error: "Store ID is invalid." }, { status: 400 });

  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { data: membership, error: membershipError } = await session
    .from("seller_members").select("store_id,access_role")
    .eq("store_id", storeId).eq("user_id", user.id).maybeSingle();
  if (membershipError || !membership || membership.access_role !== "owner") {
    return Response.json({ error: "Only the store owner can manage store branding." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > MAX_IMAGE_BYTES + 65_536) return Response.json({ error: "Store images must be 8 MB or smaller." }, { status: 413 });

  const form = await request.formData();
  const kind = form.get("kind");
  const file = form.get("file");
  if (kind !== "logo" && kind !== "banner") return Response.json({ error: "Choose a logo or banner image." }, { status: 400 });
  if (!(file instanceof File)) return Response.json({ error: "Select an image to upload." }, { status: 400 });
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES) return Response.json({ error: "Store images must be between 1 byte and 8 MB." }, { status: 413 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = detectImageMime(bytes);
  if (!mime || mime !== file.type || !MIME_EXTENSIONS[mime] || (mime === "application/pdf" && kind !== "logo")) {
    return Response.json({ error: "Logos accept genuine PDF, JPG, PNG or WebP files. Banners accept JPG, PNG or WebP." }, { status: 415 });
  }

  const admin = createAdminClient();
  const { data: store, error: storeError } = await admin.from("seller_stores")
    .select("id,logo_url,banner_url").eq("id", storeId).maybeSingle();
  if (storeError || !store) return Response.json({ error: "Store could not be found." }, { status: 404 });

  const path = `${user.id}/${storeId}/${kind}-${crypto.randomUUID()}.${MIME_EXTENSIONS[mime]}`;
  const { error: uploadError } = await session.storage.from("seller-media").upload(path, bytes, {
    contentType: mime, cacheControl: "31536000", upsert: false,
  });
  if (uploadError) return Response.json({ error: "Image upload failed. Check your seller-media storage access." }, { status: 400 });

  const publicUrl = session.storage.from("seller-media").getPublicUrl(path).data.publicUrl;
  const column = kind === "logo" ? "logo_url" : "banner_url";
  const oldUrl = kind === "logo" ? store.logo_url : store.banner_url;
  const { data: updated, error: updateError } = await admin.from("seller_stores")
    .update({ [column]: publicUrl, updated_at: new Date().toISOString() })
    .eq("id", storeId).select("id,logo_url,banner_url").single();

  if (updateError || !updated) {
    await session.storage.from("seller-media").remove([path]);
    console.error("seller_store_branding_update_failed", { code: updateError?.code ?? "unknown" });
    return Response.json({ error: "The image uploaded, but the store profile could not be updated." }, { status: 500 });
  }

  const oldPath = publicObjectPath(oldUrl, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", user.id, storeId);
  if (oldPath) await session.storage.from("seller-media").remove([oldPath]);

  return Response.json({ store: updated, uploaded: kind }, { status: 200 });
}

export async function DELETE(request: Request, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(storeId)) return Response.json({ error: "Store ID is invalid." }, { status: 400 });

  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { data: membership } = await session.from("seller_members").select("access_role")
    .eq("store_id", storeId).eq("user_id", user.id).maybeSingle();
  if (membership?.access_role !== "owner") return Response.json({ error: "Only the store owner can manage store branding." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "A valid JSON body is required." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !["logo", "banner"].includes(String((body as { kind?: unknown }).kind))) {
    return Response.json({ error: "Choose a logo or banner image." }, { status: 400 });
  }
  const kind = (body as { kind: BrandingKind }).kind;
  const admin = createAdminClient();
  const { data: store, error } = await admin.from("seller_stores").select("id,logo_url,banner_url").eq("id", storeId).maybeSingle();
  if (error || !store) return Response.json({ error: "Store could not be found." }, { status: 404 });

  const column = kind === "logo" ? "logo_url" : "banner_url";
  const oldUrl = kind === "logo" ? store.logo_url : store.banner_url;
  const { data: updated, error: updateError } = await admin.from("seller_stores")
    .update({ [column]: null, updated_at: new Date().toISOString() })
    .eq("id", storeId).select("id,logo_url,banner_url").single();
  if (updateError || !updated) return Response.json({ error: "The store image could not be removed." }, { status: 500 });

  const oldPath = publicObjectPath(oldUrl, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", user.id, storeId);
  if (oldPath) {
    const { error: removeError } = await session.storage.from("seller-media").remove([oldPath]);
    if (removeError) return Response.json({ store: updated, warning: "The image was removed from your store, but its old storage file could not be cleaned up." });
  }
  return Response.json({ store: updated, removed: kind });
}
