export const instant = false;

import ProductDetailClient from "../../../components/ProductDetailClient";

export default async function ProductDetailPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  return <ProductDetailClient productId={productId} />;
}
