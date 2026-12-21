import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicBrandProducts, publicPrice, relation } from "../../../lib/public-catalogue";

export const instant = false;

const siteUrl = "https://fitdistrict.synexistech.co.zw";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const products = await getPublicBrandProducts(slug);
  const store = products[0] ? relation(products[0].seller_stores) : null;
  if (!store) return { title: "Brand unavailable", robots: { index: false, follow: true } };
  const description = `Explore ${store.name} on FIT DISTRICT. Discover published clothing, fashion and independent label collections from Zimbabwe.`;
  return {
    title: `${store.name} — Zimbabwean Fashion Brand`,
    description,
    alternates: { canonical: `/brands/${slug}` },
    openGraph: { type: "website", title: `${store.name} | FIT DISTRICT`, description, url: `${siteUrl}/brands/${slug}` },
  };
}

export default async function BrandPage({ params }: Props) {
  const { slug } = await params;
  const products = await getPublicBrandProducts(slug);
  const store = products[0] ? relation(products[0].seller_stores) : null;
  if (!store) notFound();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: store.name,
    url: `${siteUrl}/brands/${slug}`,
    description: `Explore published products from ${store.name} on FIT DISTRICT.`,
  };

  return (
    <main className="min-h-screen bg-white text-neutral-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <header className="border-b border-neutral-200 px-5 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="text-sm font-black tracking-tight">FIT DISTRICT</Link>
          <Link href="/#brands" className="text-xs font-bold uppercase tracking-widest underline">All brands</Link>
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-14">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-neutral-500">Independent Zimbabwean label</p>
        <h1 className="mt-4 text-5xl font-black uppercase leading-none tracking-tight md:text-7xl">{store.name}</h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-neutral-600">Discover published pieces from {store.name}, available through the FIT DISTRICT fashion marketplace.</p>
        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-neutral-500">{products.length} published {products.length === 1 ? "piece" : "pieces"}</p>
      </section>
      <section className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-5 pb-20 md:grid-cols-3 lg:grid-cols-4">
        {products.map((product: any) => {
          const images = [...(product.product_images ?? [])].sort((a: any, b: any) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)) || (a.display_order ?? 0) - (b.display_order ?? 0));
          return (
            <Link key={product.id} href={`/products/${product.id}`} className="group">
              <div className="relative aspect-[4/5] overflow-hidden bg-neutral-100">
                {images[0]?.image_url ? <Image src={images[0].image_url} alt={images[0].alt_text || product.name} fill unoptimized sizes="(max-width: 768px) 50vw, 25vw" className="object-contain p-3 transition-transform duration-500 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center text-[10px] uppercase tracking-widest text-neutral-400">No image</div>}
              </div>
              <h2 className="mt-3 text-sm font-black uppercase">{product.name}</h2>
              <p className="mt-1 text-xs text-neutral-600">{publicPrice(product)}</p>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
