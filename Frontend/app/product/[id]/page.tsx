import React from "react";
import { notFound } from "next/navigation";
import { db, getCachedProductById, getCachedProductRatingSummary } from "@/lib/db/store";
import ProductDetailClientView from "@/components/product/ProductDetailClientView";

interface ProductDetailPageProps {
  params: {
    id: string;
  };
}

export async function generateMetadata({ params }: ProductDetailPageProps) {
  try {
    const product = await getCachedProductById(params.id);
    if (product) {
      const origin = "https://shopyatelier.vercel.app";
      const productUrl = `${origin}/product/${encodeURIComponent(product.id)}`;
      const rawImage = Array.isArray(product.images) ? product.images[0] : undefined;
      const image = rawImage
        ? String(rawImage).startsWith("http")
          ? String(rawImage)
          : `${origin}${String(rawImage).startsWith("/") ? "" : "/"}${rawImage}`
        : undefined;
      return {
        title: product.name,
        description: `View ${product.name} at SHOPY.`,
        alternates: { canonical: productUrl },
        openGraph: {
          title: product.name,
          description: `View ${product.name} at SHOPY.`,
          url: productUrl,
          type: "website",
          images: image
            ? [{ url: image, alt: product.name }]
            : [{ url: `${origin}/Main.png`, width: 768, height: 768, alt: "SHOPY" }],
        },
        twitter: {
          card: "summary_large_image",
          title: product.name,
          description: `View ${product.name} at SHOPY.`,
          images: image ? [image] : [`${origin}/Main.png`],
        },
      };
    }
  } catch {}
  return { title: "Product" };
}

export const dynamicParams = true;
// Public catalog page: 5-minute ISR. Reviews are SSR-hydrated; no user-specific data in RSC.
export const revalidate = 300;

export function generateStaticParams() {
  return [
    { id: "cashmere-peak-lapel-blazer" },
    { id: "pure-mulberry-silk-trench-coat" },
    { id: "heritage-grain-weekender-duffle" },
    { id: "belgian-loafer-french-calfskin" },
    { id: "prod_001" },
    { id: "prod_002" },
    { id: "prod_003" },
    { id: "prod_004" },
  ];
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  let product: any = null;

  try {
    product = await getCachedProductById(params.id);
  } catch {}

  if (!product) {
    notFound();
  }

  let ratingSummary: {
    averageRating: number;
    reviewCount: number;
    distribution?: { 5: number; 4: number; 3: number; 2: number; 1: number };
  } = { averageRating: 0, reviewCount: 0 };
  let relatedProducts: any[] = [];
  let initialReviews: any[] = [];

  try {
    const [summary, dbRelated, reviewsRes] = await Promise.all([
      getCachedProductRatingSummary(product.id).catch(() => null),
      db.getProducts({ category: product.category }).catch(() => []),
      db.getReviews({ productId: product.id, status: "approved", limit: 20 }).catch(() => []),
    ]);

    if (summary) {
      ratingSummary = {
        averageRating: summary.averageRating,
        reviewCount: summary.reviewCount,
        distribution: summary.distribution,
      };
    }

    initialReviews = reviewsRes || [];

    relatedProducts = (dbRelated || [])
      .filter((p) => p.id !== product.id)
      .slice(0, 4);
  } catch {}

  return (
    <ProductDetailClientView
      product={product}
      relatedProducts={relatedProducts}
      initialRatingSummary={ratingSummary}
      initialReviews={initialReviews}
    />
  );
}
