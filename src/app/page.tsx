import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  getCachedActiveProducts,
  getCachedCategories,
} from "@/lib/server/catalog-cache";
import { getAuthContext } from "@/lib/server/auth";
import { isWholesaleEligible } from "@/lib/core/pricing";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import {
  HeroShowcase,
  type HeroSlideItem,
} from "@/components/storefront/HeroShowcase";
import { ProductCard } from "@/components/storefront/ProductCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthContext();
  const isWholesaleActive = user
    ? isWholesaleEligible(user.role, user.b2bStatus)
    : false;

  const [categories, allProducts] = await Promise.all([
    getCachedCategories(),
    getCachedActiveProducts(),
  ]);

  const cardProducts = allProducts.slice(0, 8);

  const selectedHeroProducts = allProducts.filter((p) => p.showInHero).slice(0, 4);
  const heroSourceProducts =
    selectedHeroProducts.length > 0
      ? selectedHeroProducts
      : allProducts.slice(0, 4);

  const heroSlides: HeroSlideItem[] = heroSourceProducts.map((match) => {
    const minPrice = match.variants.reduce((min, v) => {
      const val = isWholesaleActive
        ? v.b2bPriceOverridePaise ?? match.b2bBasePricePaise
        : v.b2cPriceOverridePaise ?? match.b2cPricePaise;
      return Math.min(min, val);
    }, isWholesaleActive ? match.b2bBasePricePaise : match.b2cPricePaise);

    const sizes = match.variants
      .map((v) => v.size || v.packSize)
      .filter((s): s is string => Boolean(s));
    const packBadge =
      sizes.length === 0
        ? "Sealed Pack"
        : sizes.length === 1
          ? sizes[0]!
          : `${sizes[0]} – ${sizes[sizes.length - 1]}`;
    const shortLabel =
      match.title.replace(/^IBF\s+/i, "").trim() || match.title;

    return {
      slug: match.slug,
      title: match.title,
      shortLabel,
      packBadge,
      imageUrl:
        match.images[0]?.url || "/images/products/real/pink-5l-1.jpg",
      pricePaise: minPrice,
      categoryName: match.category.name,
    };
  });

  return (
    <StorefrontShell>
      <HeroShowcase
        slides={heroSlides}
        isWholesaleActive={isWholesaleActive}
      />

      {/* Categories Strip */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/products?category=${cat.slug}`}
              className="group flex items-center justify-between rounded-sm border border-[#E2E0D8] bg-white p-5 transition hover:border-[#1A1A1A]"
            >
              <div>
                <h2 className="text-base font-bold text-[#1A1A1A] group-hover:text-[#2B4C3F]">
                  {cat.name}
                </h2>
                <p className="mt-1 text-xs text-[#5C6460] line-clamp-1">
                  {cat.description}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#5C6460] transition-transform group-hover:translate-x-1 group-hover:text-[#1A1A1A]" />
            </Link>
          ))}
        </div>
      </section>

      {/* Product Grid */}
      <section className="border-t border-[#E2E0D8] bg-[#FAF9F6] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-extrabold text-[#1A1A1A]">
              Products
            </h2>
            <Link
              href="/products"
              className="text-sm font-semibold text-[#1A1A1A] underline underline-offset-4 hover:text-[#2B4C3F]"
            >
              View All
            </Link>
          </div>

          {cardProducts.length === 0 ? (
            <div className="mt-7 rounded-sm border border-[#E2E0D8] bg-white p-8 text-center">
              <p className="text-base font-bold text-[#1A1A1A]">
                No products published yet
              </p>
              <p className="mt-1 text-xs sm:text-sm text-[#5C6460]">
                Products added from the Admin Catalog will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-7 grid grid-cols-2 gap-3.5 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
              {cardProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isWholesaleActive={isWholesaleActive}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </StorefrontShell>
  );
}
