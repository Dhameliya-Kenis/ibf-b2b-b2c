import React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import {
  getCachedActiveProducts,
  getCachedCategories,
} from "@/lib/server/catalog-cache";
import { getAuthContext } from "@/lib/server/auth";
import { isWholesaleEligible } from "@/lib/core/pricing";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { ProductCard } from "@/components/storefront/ProductCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim().toLowerCase() || "";
  const category = sp.category?.trim() || "";
  const sort = sp.sort?.trim() || "featured";

  const user = await getAuthContext();
  const isWholesaleActive = user
    ? isWholesaleEligible(user.role, user.b2bStatus)
    : false;

  const [categories, allProducts] = await Promise.all([
    getCachedCategories(),
    getCachedActiveProducts(),
  ]);

  const filtered = allProducts.filter((p) => {
    if (category && p.category.slug !== category) return false;
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      (p.subtitle?.toLowerCase().includes(q) ?? false) ||
      p.description.toLowerCase().includes(q) ||
      p.variants.some((v) => v.sku.toLowerCase().includes(q))
    );
  });

  const cardProducts = [...filtered].sort((a, b) => {
    if (sort === "price_asc") return a.b2cPricePaise - b.b2cPricePaise;
    if (sort === "price_desc") return b.b2cPricePaise - a.b2cPricePaise;
    return 0;
  });

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="border-b border-[#E2E0D8] pb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-[#2B4C3F]">
            Ilentine Beltin Filtec (IBF) Catalog
          </p>
          <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <h1 className="text-3xl font-extrabold text-[#1A1A1A] sm:text-4xl">
              {categories.find((c) => c.slug === category)?.name ||
                "All Liquid Formulations"}
            </h1>

            <form
              action="/products"
              method="GET"
              className="flex w-full max-w-md items-center gap-2"
            >
              {category && (
                <input type="hidden" name="category" value={category} />
              )}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C6460]" />
                <Input
                  name="q"
                  defaultValue={sp.q ?? ""}
                  placeholder="Search cloth wash, dishwash, 5L, 20L, SKU..."
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="default">
                Filter
              </Button>
            </form>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/products${sp.q ? `?q=${encodeURIComponent(sp.q)}` : ""}`}
              >
                <Button size="sm" variant={!category ? "default" : "outline"}>
                  All ({cardProducts.length})
                </Button>
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/products?category=${cat.slug}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}
                >
                  <Button
                    size="sm"
                    variant={category === cat.slug ? "default" : "outline"}
                  >
                    {cat.name}
                  </Button>
                </Link>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6460]">
              <span>Sort:</span>
              <Link
                href={`/products?${new URLSearchParams({
                  ...(category ? { category } : {}),
                  ...(sp.q ? { q: sp.q } : {}),
                  sort: "featured",
                }).toString()}`}
                className={sort === "featured" ? "font-bold text-[#1A1A1A]" : ""}
              >
                Featured
              </Link>
              <span>•</span>
              <Link
                href={`/products?${new URLSearchParams({
                  ...(category ? { category } : {}),
                  ...(sp.q ? { q: sp.q } : {}),
                  sort: "price_asc",
                }).toString()}`}
                className={sort === "price_asc" ? "font-bold text-[#1A1A1A]" : ""}
              >
                Price: Low–High
              </Link>
              <span>•</span>
              <Link
                href={`/products?${new URLSearchParams({
                  ...(category ? { category } : {}),
                  ...(sp.q ? { q: sp.q } : {}),
                  sort: "price_desc",
                }).toString()}`}
                className={sort === "price_desc" ? "font-bold text-[#1A1A1A]" : ""}
              >
                Price: High–Low
              </Link>
            </div>
          </div>
        </div>

        {cardProducts.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-lg font-bold text-[#1A1A1A]">
              {allProducts.length === 0
                ? "No products published yet"
                : "No matching liquid products found"}
            </p>
            <p className="mt-1 text-sm text-[#5C6460]">
              {allProducts.length === 0
                ? "New IBF liquid products will appear here once added in Admin."
                : "Try clearing your search filter or browsing another category."}
            </p>
            {allProducts.length > 0 && (
              <Link href="/products">
                <Button className="mt-5" variant="outline">
                  Reset Filters
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-3.5 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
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
    </StorefrontShell>
  );
}
