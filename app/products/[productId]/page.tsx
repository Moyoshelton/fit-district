import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductDetailClient from "../../../components/ProductDetailClient";
import { createClient } from "../../../lib/supabase/server";
import { getPublicProduct, publicPrice, relation } from "../../../lib/public-catalogue";

export const instant = false;

const siteUrl = "https://fitdistrict.synexistech.co.zw";
type Props = { params: Promise<{ productId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { productId } = await params;
  const product = await getPublicProduct(productId);
  if (!product) return { title: "Piece unavailable", robots: { index: false, follow: true } };
  const store = relation(product.seller_stores);
  const description = (product.description || `Discover ${product.name} from ${store?.name || "an independent Zimbabwean fashion brand"} on FIT DISTRICT.`).slice(0, 160);
  return {
    title: `${product.name} by ${store?.name || "FIT DISTRICT"}`,
    description,
    alternates: { canonical: `/products/${product.id}` },
    openGraph: {
      type: "website",
      title: `${product.name} | FIT DISTRICT`,
      description,
      url: `${siteUrl}/products/${product.id}`,
      images: (product.product_images ?? []).slice(0, 1).map((image: { image_url: string }) => ({ url: image.image_url, alt: product.name })),
    },
    twitter: { card: "summary_large_image", title: product.name, description },
  };
}

export default async function ProductDetailPage({ params }: Props) {
  const { productId } = await params;
  const product = await getPublicProduct(productId);
  if (!product) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) return <ProductDetailClient productId={productId} />;

  const store = relation(product.seller_stores);
  const category = relation(product.categories);
  const images = [...(product.product_images ?? [])].sort((a: { is_primary?: boolean; display_order?: number | null }, b: { is_primary?: boolean; display_order?: number | null }) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)) || (a.display_order ?? 0) - (b.display_order ?? 0));
  const image = images[0];
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || `A piece from ${store?.name || "FIT DISTRICT"}.`,
    image: images.map((item: { image_url: string }) => item.image_url),
    brand: { "@type": "Brand", name: store?.name || "FIT DISTRICT" },
    category: category?.name || "Clothing",
    url: `${siteUrl}/products/${product.id}`,
    ...(product.pricing_mode !== "on_request" && product.price_cents != null ? {
      offers: {
        "@type": "Offer",
        priceCurrency: product.currency === "BWP" ? "BWP" : "USD",
        price: (Number(product.price_cents) / 100).toFixed(2),
        url: `${siteUrl}/products/${product.id}`,
      },
    } : {}),
  };

  return (
    <main className="fd-product-detail min-h-screen bg-white text-neutral-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <header className="border-b border-neutral-200 px-5 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="text-sm font-black tracking-tight">FIT DISTRICT</Link>
          <Link href="/#shop" className="text-xs font-bold uppercase tracking-widest underline">Explore the marketplace</Link>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:grid-cols-2 md:py-16">
        <div className="fd-product-gallery-main relative aspect-[4/5] overflow-hidden bg-neutral-100">
          {image?.image_url ? <Image src={image.image_url} alt={image.alt_text || product.name} fill priority unoptimized sizes="(max-width: 768px) 100vw, 50vw" className="object-contain p-5" /> : <div className="grid h-full place-items-center text-xs uppercase tracking-widest text-neutral-400">Image coming soon</div>}
        </div>
        <section className="self-center">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-neutral-500">{category?.name || "Independent fashion"}</p>
          <h1 className="mt-4 text-4xl font-black uppercase leading-none tracking-tight md:text-6xl">{product.name}</h1>
          {store?.slug && <Link href={`/brands/${store.slug}`} className="mt-5 inline-block text-sm font-bold underline underline-offset-4">{store.name}</Link>}
          <p className="mt-7 text-2xl font-black">{publicPrice(product)}</p>
          <div className="mt-7 border-y border-neutral-200 py-6">
            <h2 className="text-xs font-black uppercase tracking-widest">About this piece</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-neutral-600">{product.description || "Discover this piece from an independent Zimbabwean fashion label on FIT DISTRICT."}</p>
          </div>
          <Link href={`/login?mode=signup&next=${encodeURIComponent(`/products/${product.id}`)}`} className="mt-7 inline-flex w-full justify-center bg-black px-6 py-5 text-xs font-black uppercase tracking-widest text-white">Sign in to shop this piece</Link>
          <p className="mt-4 text-xs leading-6 text-neutral-500">Create an account or sign in to check available options and continue to checkout.</p>
        </section>
      </div>
    </main>
  );
}
