import type { MetadataRoute } from "next";

const siteUrl = "https://fitdistrict.synexistech.co.zw";

export default function sitemap(): MetadataRoute.Sitemap {
  // At present, individual product and inspiration detail routes redirect
  // anonymous visitors to sign-in. They are intentionally excluded until
  // those pages become publicly viewable and independently indexable.
  return [
    {
      url: siteUrl,
      changeFrequency: "daily",
      priority: 1,
    },
  ];
}
