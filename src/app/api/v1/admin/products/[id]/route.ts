import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import {
  getCachedStoreConfig,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { productUpsertSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: true,
      images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: { orderBy: { createdAt: "asc" } },
      b2bTiers: { orderBy: { minQty: "asc" } },
    },
  });

  if (!product) return jsonError("Product not found", 404);
  return NextResponse.json({ product });
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = productUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const d = parsed.data;
  const existing = await prisma.product.findUnique({
    where: { id },
    include: { variants: true },
  });
  if (!existing) return jsonError("Product not found", 404);

  const slugConflict = await prisma.product.findFirst({
    where: { slug: d.slug, NOT: { id } },
  });
  if (slugConflict) {
    return jsonError(`Slug "${d.slug}" is already used by another product.`, 409);
  }

  const incomingSkus = d.variants.map((v) => v.sku.toUpperCase());
  const crossProductSkuConflict = await prisma.productVariant.findFirst({
    where: { sku: { in: incomingSkus }, NOT: { productId: id } },
    select: { sku: true },
  });
  if (crossProductSkuConflict) {
    return jsonError(
      `SKU "${crossProductSkuConflict.sku}" is already assigned to another product.`,
      409
    );
  }

  const hasPrimary = d.images.some((img) => img.isPrimary);
  const storeConfig = await getCachedStoreConfig();

  if (d.showInHero && !existing.showInHero) {
    const heroCount = await prisma.product.count({
      where: { showInHero: true, NOT: { id } },
    });
    if (heroCount >= 4) {
      return jsonError(
        "Maximum 4 products can be featured on the main dashboard hero. Uncheck another product first.",
        422,
        { fieldErrors: { showInHero: "Maximum 4 hero products allowed" } }
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.productImage.deleteMany({ where: { productId: id } });
    await tx.b2BPriceTier.deleteMany({ where: { productId: id } });

    const keepVariantIds = new Set<string>();
    for (const v of d.variants) {
      const normalizedSku = v.sku.toUpperCase();
      if (v.id) {
        keepVariantIds.add(v.id);
        await tx.productVariant.update({
          where: { id: v.id },
          data: {
            sku: normalizedSku,
            size: v.size ?? null,
            color: v.color ?? null,
            packSize: v.packSize ?? null,
            stock: v.stock,
            b2cPriceOverridePaise: v.b2cPriceOverridePaise ?? null,
            b2bPriceOverridePaise: v.b2bPriceOverridePaise ?? null,
            retailMaxQtyOverride: v.retailMaxQtyOverride ?? null,
            moqOverride: v.moqOverride ?? null,
          },
        });
      } else {
        const createdV = await tx.productVariant.upsert({
          where: { sku: normalizedSku },
          create: {
            productId: id,
            sku: normalizedSku,
            size: v.size ?? null,
            color: v.color ?? null,
            packSize: v.packSize ?? null,
            stock: v.stock,
            b2cPriceOverridePaise: v.b2cPriceOverridePaise ?? null,
            b2bPriceOverridePaise: v.b2bPriceOverridePaise ?? null,
            retailMaxQtyOverride: v.retailMaxQtyOverride ?? null,
            moqOverride: v.moqOverride ?? null,
          },
          update: {
            size: v.size ?? null,
            color: v.color ?? null,
            packSize: v.packSize ?? null,
            stock: v.stock,
            b2cPriceOverridePaise: v.b2cPriceOverridePaise ?? null,
            b2bPriceOverridePaise: v.b2bPriceOverridePaise ?? null,
            retailMaxQtyOverride: v.retailMaxQtyOverride ?? null,
            moqOverride: v.moqOverride ?? null,
          },
        });
        keepVariantIds.add(createdV.id);
      }
    }

    const toRemove = existing.variants
      .filter((v) => !keepVariantIds.has(v.id) && v.reservedStock === 0)
      .map((v) => v.id);
    if (toRemove.length > 0) {
      await tx.productVariant.deleteMany({
        where: { id: { in: toRemove } },
      });
    }

    return tx.product.update({
      where: { id },
      data: {
        title: d.title,
        slug: d.slug,
        subtitle: d.subtitle ?? null,
        description: d.description,
        categoryId: d.categoryId,
        status: d.status,
        ...(d.showInHero !== undefined ? { showInHero: d.showInHero } : {}),
        b2cPricePaise: d.b2cPricePaise,
        b2bBasePricePaise: d.b2bBasePricePaise,
        gstRatePercent: storeConfig.defaultGstRate,
        retailMaxQty: d.retailMaxQty,
        moq: d.moq,
        hsnCode: d.hsnCode ?? null,
        sustainabilityNote: d.sustainabilityNote ?? null,
        materialsSpec: d.materialsSpec ?? null,
        careSpec: d.careSpec ?? null,
        originSpec: d.originSpec ?? null,
        images: {
          create: d.images.map((img, idx) => ({
            url: img.url,
            altText: img.altText,
            isPrimary: hasPrimary ? img.isPrimary : idx === 0,
            sortOrder: idx,
          })),
        },
        b2bTiers: {
          create: d.b2bTiers.map((t) => ({
            minQty: t.minQty,
            maxQty: t.maxQty,
            unitPricePaise: t.unitPricePaise,
            discountPercent: t.discountPercent ?? null,
            label: t.label ?? null,
          })),
        },
      },
      include: {
        category: true,
        images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
        variants: { orderBy: { createdAt: "asc" } },
        b2bTiers: { orderBy: { minQty: "asc" } },
      },
    });
  }, { maxWait: 10_000, timeout: 25_000 });

  invalidateCatalogCache();
  return NextResponse.json({ product: updated });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  await prisma.product.update({
    where: { id },
    data: { status: "ARCHIVED" },
  });

  invalidateCatalogCache();
  return NextResponse.json({ archived: true });
}
