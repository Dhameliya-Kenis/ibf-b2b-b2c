import { NextResponse } from "next/server";
import {
  getCachedActiveProducts,
  getCachedCategories,
} from "@/lib/server/catalog-cache";
import { getAuthContext } from "@/lib/server/auth";
import { isWholesaleEligible } from "@/lib/core/pricing";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const category = searchParams.get("category")?.trim() || "";
  const sort = searchParams.get("sort")?.trim() || "featured";

  const user = await getAuthContext(req);
  const wholesale = user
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

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "price_asc") return a.b2cPricePaise - b.b2cPricePaise;
    if (sort === "price_desc") return b.b2cPricePaise - a.b2cPricePaise;
    return 0;
  });

  return NextResponse.json({
    pricingMode: wholesale ? "B2B_WHOLESALE" : "B2C_RETAIL",
    categories,
    products: sorted,
  });
}
