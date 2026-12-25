import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidateCatalogCache } from "@/lib/server/catalog-cache";
import { jsonError, requireRole } from "@/lib/server/api-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const source = await prisma.product.findUnique({
    where: { id },
    include: { images: true, variants: true, b2bTiers: true },
  });
  if (!source) return jsonError("Product not found", 404);

  const suffix = crypto.randomBytes(2).toString("hex");
  const duplicated = await prisma.product.create({
    data: {
      title: `${source.title} (Copy)`,
      slug: `${source.slug}-copy-${suffix}`,
      subtitle: source.subtitle,
      description: source.description,
      categoryId: source.categoryId,
      status: "DRAFT",
      showInHero: false,
      b2cPricePaise: source.b2cPricePaise,
      b2bBasePricePaise: source.b2bBasePricePaise,
      gstRatePercent: source.gstRatePercent,
      retailMaxQty: source.retailMaxQty,
      moq: source.moq,
      hsnCode: source.hsnCode,
      sustainabilityNote: source.sustainabilityNote,
      materialsSpec: source.materialsSpec,
      careSpec: source.careSpec,
      originSpec: source.originSpec,
      images: {
        create: source.images.map((img) => ({
          url: img.url,
          altText: img.altText,
          isPrimary: img.isPrimary,
          sortOrder: img.sortOrder,
        })),
      },
      variants: {
        create: source.variants.map((v, idx) => ({
          sku: `${v.sku}-COPY-${suffix.toUpperCase()}-${idx + 1}`,
          size: v.size,
          color: v.color,
          packSize: v.packSize,
          stock: v.stock,
          b2cPriceOverridePaise: v.b2cPriceOverridePaise,
          b2bPriceOverridePaise: v.b2bPriceOverridePaise,
          retailMaxQtyOverride: v.retailMaxQtyOverride,
          moqOverride: v.moqOverride,
        })),
      },
      b2bTiers: {
        create: source.b2bTiers.map((t) => ({
          minQty: t.minQty,
          maxQty: t.maxQty,
          unitPricePaise: t.unitPricePaise,
          discountPercent: t.discountPercent,
          label: t.label,
        })),
      },
    },
    include: {
      category: true,
      images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: true,
      b2bTiers: { orderBy: { minQty: "asc" } },
    },
  });

  invalidateCatalogCache();
  return NextResponse.json({ product: duplicated }, { status: 201 });
}
