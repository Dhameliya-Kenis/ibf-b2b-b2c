import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import {
  getCachedAdminCatalogData,
  getCachedStoreConfig,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { productUpsertSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const categoryId = searchParams.get("categoryId")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";

  const data = await getCachedAdminCatalogData();
  const filteredProducts = data.products.filter((p) => {
    if (categoryId && p.categoryId !== categoryId) return false;
    if (
      status &&
      ["ACTIVE", "DRAFT", "ARCHIVED"].includes(status) &&
      p.status !== status
    ) {
      return false;
    }
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.variants.some((v) => v.sku.toLowerCase().includes(q))
    );
  });

  return NextResponse.json({
    defaultGstRate: data.defaultGstRate,
    categories: data.categories,
    products: filteredProducts,
    stats: {
      ...data.stats,
      totalProducts: filteredProducts.length,
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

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
  const existingSlug = await prisma.product.findUnique({
    where: { slug: d.slug },
  });
  if (existingSlug) {
    return jsonError(`A product with slug "${d.slug}" already exists.`, 409);
  }

  const skus = d.variants.map((v) => v.sku.toUpperCase());
  const existingSkus = await prisma.productVariant.findMany({
    where: { sku: { in: skus } },
    select: { sku: true },
  });
  if (existingSkus.length > 0) {
    return jsonError(
      `Duplicate SKU(s): ${existingSkus.map((s) => s.sku).join(", ")}`,
      409
    );
  }

  const hasPrimary = d.images.some((img) => img.isPrimary);
  const storeConfig = await getCachedStoreConfig();

  if (d.showInHero) {
    const heroCount = await prisma.product.count({
      where: { showInHero: true },
    });
    if (heroCount >= 4) {
      return jsonError(
        "Maximum 4 products can be featured on the main dashboard hero. Uncheck another product first.",
        422,
        { fieldErrors: { showInHero: "Maximum 4 hero products allowed" } }
      );
    }
  }

  const product = await prisma.product.create({
    data: {
      title: d.title,
      slug: d.slug,
      subtitle: d.subtitle ?? null,
      description: d.description,
      categoryId: d.categoryId,
      status: d.status,
      showInHero: Boolean(d.showInHero),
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
      variants: {
        create: d.variants.map((v) => ({
          sku: v.sku.toUpperCase(),
          size: v.size ?? null,
          color: v.color ?? null,
          packSize: v.packSize ?? null,
          stock: v.stock,
          b2cPriceOverridePaise: v.b2cPriceOverridePaise ?? null,
          b2bPriceOverridePaise: v.b2bPriceOverridePaise ?? null,
          retailMaxQtyOverride: v.retailMaxQtyOverride ?? null,
          moqOverride: v.moqOverride ?? null,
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
      variants: true,
      b2bTiers: { orderBy: { minQty: "asc" } },
    },
  });

  invalidateCatalogCache();
  return NextResponse.json({ product }, { status: 201 });
}
