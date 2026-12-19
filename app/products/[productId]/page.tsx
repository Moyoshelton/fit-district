import { redirect } from "next/navigation";
import ProductDetailClient from "../../../components/ProductDetailClient";
import { createClient } from "../../../lib/supabase/server";

export const instant = false;

export default async function ProductDetailPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // The storefront remains public; individual product pages require an account.
  if (!user) {
    const next = `/products/${encodeURIComponent(productId)}`;
    redirect(`/login?mode=signup&next=${encodeURIComponent(next)}`);
  }

  return <ProductDetailClient productId={productId} />;
}
