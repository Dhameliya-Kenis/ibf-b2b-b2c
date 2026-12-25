import { NextResponse } from "next/server";
import { getCachedProductBySlug } from "@/lib/server/catalog-cache";
import { getAuthContext } from "@/lib/server/auth";
import { isWholesaleEligible } from "@/lib/core/pricing";
import { jsonError } from "@/lib/server/api-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const [user, product] = await Promise.all([
    getAuthContext(req),
    getCachedProductBySlug(slug),
  ]);

  if (!product) {
    return jsonError("Product not found", 404);
  }

  const wholesale = user
    ? isWholesaleEligible(user.role, user.b2bStatus)
    : false;

  return NextResponse.json({
    pricingMode: wholesale ? "B2B_WHOLESALE" : "B2C_RETAIL",
    product,
  });
}
