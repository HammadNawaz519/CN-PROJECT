import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductCard from "@/components/product/ProductCard";
import { db, getCachedCategoryBySlug } from "@/lib/db/store";

interface CategoryPageProps {
  params: {
    category: string;
  };
}

export async function generateMetadata({ params }: CategoryPageProps) {
  try {
    const found = await getCachedCategoryBySlug(params.category);
    if (found) {
      return { title: found.name };
    }
  } catch {}
  return { title: params.category.toUpperCase() };
}

export const dynamicParams = true;
// Public catalog page: 5-minute ISR. Product data is Redis-cached at db layer.
export const revalidate = 300;

export function generateStaticParams() {
  return [
    { category: "men" },
    { category: "women" },
    { category: "accessories" },
    { category: "footwear" },
  ];
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const [categoryRes, dbProductsRes] = await Promise.all([
    getCachedCategoryBySlug(params.category).catch(() => null),
    db.getProducts({ category: params.category }).catch(() => []),
  ]);

  if (!categoryRes) {
    notFound();
  }
  const category = {
    id: categoryRes.id,
    name: categoryRes.name,
    slug: categoryRes.slug,
    tagline: categoryRes.tagline || `Editorial collection of ${categoryRes.name.toLowerCase()}`,
    image: categoryRes.image,
    description: categoryRes.description || `Curated ${categoryRes.name.toLowerCase()} for the contemporary wardrobe.`,
    aspectRatio: (categoryRes.aspectRatio as any) || "tall",
  };

  let categoryProducts: any[] = dbProductsRes || [];

  return (
    <div className="pt-20 pb-20 bg-[#F4F4F2] text-[#495464]">
      {/* Category Header — editorial style matching the Collections overview */}
      <div className="w-full flex items-center justify-center overflow-hidden mb-8 py-8 sm:py-10 border-b border-[#BBBFCA]/30">
        <div className="relative z-10 text-center px-6 max-w-4xl mx-auto">
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-medium tracking-tight text-[#495464]">
            {category.name}
          </h1>
          <p className="text-xs text-[#495464]/70 tracking-wider uppercase mt-3 max-w-md mx-auto">
            {category.tagline || category.description || `Editorial collection of ${String(category.name).toLowerCase()}`}
          </p>
        </div>
      </div>

      {/* Products Grid */}
      <div className="max-w-[1720px] mx-auto px-6 lg:px-12">
        <div className="flex items-center justify-between pb-4 mb-8 border-b border-[#BBBFCA]/30">
          <span className="text-xs uppercase tracking-widest text-[#495464]/70">
            {categoryProducts.length} {categoryProducts.length === 1 ? "Piece" : "Pieces"} available
          </span>
          <Link
            href="/products"
            className="text-xs uppercase tracking-widest text-[#495464] hover:opacity-70 transition-opacity"
          >
            View Entire Archive →
          </Link>
        </div>

        {categoryProducts.length > 0 ? (
          <div className="stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2">
            {categoryProducts.map((product, idx) => (
              <ProductCard key={product.id} product={product} priority={idx < 4} aspectClass="aspect-[2/3]" />
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <h3 className="font-serif text-2xl text-[#495464] mb-2">Upcoming Collection</h3>
            <p className="text-xs text-[#495464]/60 tracking-wider uppercase">
              New atelier pieces in this category are being prepared for release.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
