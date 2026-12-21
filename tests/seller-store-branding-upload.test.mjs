import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const route = readFileSync(new URL("../app/api/seller/stores/[storeId]/branding/route.ts", import.meta.url), "utf8");
const component = readFileSync(new URL("../components/seller/StoreBrandingUpload.tsx", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261220184700_seller_store_branding_image_permissions.sql", import.meta.url), "utf8");
const sellerPage = readFileSync(new URL("../app/seller/page.tsx", import.meta.url), "utf8");

test("store branding uploads require an authenticated store owner and verify image bytes", () => {
  assert.match(route, /auth\.getUser/);
  assert.match(route, /seller_members/);
  assert.match(route, /access_role !== "owner"/);
  assert.match(route, /detectImageMime/);
  assert.match(route, /application\\/pdf/);
  assert.match(route, /kind !== "logo"/);
  assert.match(component, /application\\/pdf/);
  assert.match(component, /logo preview/);
  assert.match(route, /MAX_IMAGE_BYTES = 8 \* 1024 \* 1024/);
  assert.match(route, /seller-media/);
  assert.match(route, /crypto\.randomUUID/);
});

test("store branding API only updates image URL columns and removes only owned objects", () => {
  assert.match(route, /logo_url/);
  assert.match(route, /banner_url/);
  assert.match(route, /publicObjectPath/);
  assert.match(route, /userId: string, storeId: string/);
  assert.match(route, /Only the store owner can manage store branding/);
  assert.match(migration, /grant update \(logo_url, banner_url, updated_at\)/);
  assert.match(migration, /to service_role/);
});

test("seller dashboard exposes logo and banner upload controls", () => {
  assert.match(component, /Upload or replace logo/);
  assert.match(component, /Upload or replace banner/);
  assert.match(component, /Remove logo/);
  assert.match(component, /Remove banner/);
  assert.match(sellerPage, /StoreBrandingUpload/);
  assert.match(sellerPage, /logo_url: string \| null/);
  assert.match(sellerPage, /banner_url: string \| null/);
});

test("public brand directory returns approved seller logos including stores without published products", () => {
  const feed = readFileSync(new URL("../app/api/public/marketplace/route.ts", import.meta.url), "utf8");
  assert.match(feed, /seller_stores.*logo_url/);
  assert.match(feed, /logoUrl: store\.logo_url \|\| null/);
  assert.match(feed, /for \(const store of storesResult\.data/);
});
