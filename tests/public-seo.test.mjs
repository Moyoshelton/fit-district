import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const catalogue = await readFile(new URL("../lib/public-catalogue.ts", import.meta.url), "utf8");
const productPage = await readFile(new URL("../app/products/[productId]/page.tsx", import.meta.url), "utf8");
const brandPage = await readFile(new URL("../app/brands/[slug]/page.tsx", import.meta.url), "utf8");
const sitemap = await readFile(new URL("../app/sitemap.ts", import.meta.url), "utf8");
const proxy = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");

test("public catalogue helpers return only published products from approved seller stores", () => {
  assert.match(catalogue, /\.eq\("status", "published"\)/);
  assert.match(catalogue, /\.eq\("seller_stores\.status", "approved"\)/);
  assert.match(catalogue, /\.eq\("seller_stores\.slug", slug\)/);
  assert.match(catalogue, /createAdminClient/);
});

test("product pages render public content while preserving the authenticated purchase experience", () => {
  assert.match(productPage, /generateMetadata/);
  assert.match(productPage, /alternates: \{ canonical:/);
  assert.match(productPage, /"@type": "Product"/);
  assert.match(productPage, /if \(user\) return <ProductDetailClient/);
  assert.match(productPage, /Sign in to shop this piece/);
  assert.doesNotMatch(productPage, /redirect\(/);
});

test("brand storefronts have unique metadata, canonical URLs and published product links", () => {
  assert.match(brandPage, /generateMetadata/);
  assert.match(brandPage, /alternates: \{ canonical:/);
  assert.match(brandPage, /"@type": "Store"/);
  assert.match(brandPage, /getPublicBrandProducts/);
  assert.match(brandPage, /\/products\/\$\{product\.id\}/);
});

test("sitemap contains only published products from approved sellers and their public brand pages", () => {
  assert.match(sitemap, /\.eq\("status", "published"\)/);
  assert.match(sitemap, /\.eq\("seller_stores\.status", "approved"\)/);
  assert.match(sitemap, /\/brands\//);
  assert.match(sitemap, /\/products\//);
  assert.match(sitemap, /\/sell/);
});

test("private account and operations routes remain noindex while public product routes are not blocked", () => {
  assert.match(proxy, /"\/seller"/);
  assert.match(proxy, /"\/admin"/);
  assert.match(proxy, /"\/account"/);
  assert.match(proxy, /"\/checkout"/);
  assert.doesNotMatch(proxy, /"\/products"/);
  assert.match(proxy, /X-Robots-Tag/);
});
