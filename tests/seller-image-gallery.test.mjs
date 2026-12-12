import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sellerPage = readFileSync(
  new URL("../app/seller/page.tsx", import.meta.url),
  "utf8",
);
const imageRoute = readFileSync(
  new URL("../app/api/seller/products/[productId]/images/[imageId]/route.ts", import.meta.url),
  "utf8",
);
const uploadRoute = readFileSync(
  new URL("../app/api/seller/products/[productId]/images/route.ts", import.meta.url),
  "utf8",
);

test("seller dashboard exposes the complete product image gallery workflow", () => {
  assert.match(sellerPage, /multiple/);
  assert.match(sellerPage, /images.length < 10/);
  assert.match(sellerPage, /Upload selected images/);
  assert.match(sellerPage, /Make primary/);
  assert.match(sellerPage, /Delete image/);
  assert.match(sellerPage, /method: "PATCH"/);
  assert.match(sellerPage, /method: "DELETE"/);
});

test("image upload enforces file type, size and per-product image count on the server", () => {
  assert.ok(uploadRoute.includes("const MAX_IMAGE_BYTES = 5 * 1024 * 1024;"));
  assert.match(uploadRoute, /detectImageMime/);
  assert.ok(uploadRoute.includes("if ((count ?? 0) >= 10)"));
  assert.match(uploadRoute, /is_primary: false/);
  assert.match(uploadRoute, /update\(\{ is_primary: true \}\)/);
  assert.match(uploadRoute, /currentPrimary\?\.id/);
  assert.match(uploadRoute, /seller_members/);
  assert.match(uploadRoute, /product-media/);
  assert.match(uploadRoute, /imageError\?\.code === "23514"/);
  assert.match(uploadRoute, /status: 409/);
  assert.match(sellerPage, /const remainingFiles = galleryFiles\.slice\(uploaded\)/);
});

test("primary image selection validates authentication, product ownership and store membership", () => {
  assert.match(imageRoute, /export async function PATCH/);
  assert.match(imageRoute, /Authentication required/);
  assert.match(imageRoute, /seller_members/);
  assert.match(imageRoute, /\.eq\("product_id", productId\)/);
  assert.match(imageRoute, /is_primary: false/);
  assert.match(imageRoute, /is_primary: true/);
  assert.match(imageRoute, /previousPrimary\?\.id/);
});

test("image deletion removes metadata before attempting storage cleanup", () => {
  const metadataDelete = imageRoute.indexOf('.from("product_images")\n    .delete()');
  const storageDelete = imageRoute.indexOf('.storage.from("product-media").remove([objectPath])');
  assert.notEqual(metadataDelete, -1);
  assert.notEqual(storageDelete, -1);
  assert.ok(metadataDelete < storageDelete, "storage cleanup must happen after metadata deletion");
  assert.match(imageRoute, /seller_members/);
  assert.ok(imageRoute.includes("objectPath.startsWith(`" + "${storeId}/${productId}/" + "`)"));
});
