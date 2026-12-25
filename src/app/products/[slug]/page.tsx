import React from "react";
import { notFound } from "next/navigation";
import { getCachedProductBySlug } from "@/lib/server/catalog-cache";
import { getAuthContext } from "@/lib/server/auth";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { ProductDetailClient } from "@/components/pdp/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [user, product] = await Promise.all([
    getAuthContext(),
    getCachedProductBySlug(slug),
  ]);

  if (!product) {
    notFound();
  }

  return (
    <StorefrontShell>
      <ProductDetailClient
        product={{
          ...product,
          variants: product.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            size: v.size,
            color: v.color,
            packSize: v.packSize,
            availableStock: v.availableStock,
            b2cPriceOverridePaise: v.b2cPriceOverridePaise,
            b2bPriceOverridePaise: v.b2bPriceOverridePaise,
            retailMaxQtyOverride: v.retailMaxQtyOverride,
            moqOverride: v.moqOverride,
          })),
          b2bTiers: product.b2bTiers.map((t) => ({
            id: t.id,
            minQty: t.minQty,
            maxQty: t.maxQty,
            unitPricePaise: t.unitPricePaise,
            discountPercent: t.discountPercent,
            label: t.label,
          })),
        }}
        userRole={user?.role ?? "CUSTOMER_B2C"}
        b2bStatus={user?.b2bStatus ?? "NONE"}
        userEmail={user?.email ?? null}
        userCompany={user?.companyName ?? null}
      />
    </StorefrontShell>
  );
}
