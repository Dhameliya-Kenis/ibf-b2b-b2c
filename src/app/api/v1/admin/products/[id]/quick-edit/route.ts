import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidateCatalogCache } from "@/lib/server/catalog-cache";
import { quickEditProductSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function PATCH(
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

  const parsed = quickEditProductSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const d = parsed.data;
  try {
    const product = await prisma.$transaction(async (tx) => {
      if (d.showInHero === true) {
        const current = await tx.product.findUnique({
          where: { id },
          select: { showInHero: true },
        });
        if (!current) {
          throw new Error("PRODUCT_NOT_FOUND");
        }
        if (!current.showInHero) {
          const heroCount = await tx.product.count({
            where: { showInHero: true, NOT: { id } },
          });
          if (heroCount >= 4) {
            throw new Error("MAX_HERO_LIMIT");
          }
        }
      }

      if (d.variantStockUpdates && d.variantStockUpdates.length > 0) {
        for (const u of d.variantStockUpdates) {
          await tx.productVariant.updateMany({
            where: { id: u.variantId, productId: id },
            data: { stock: u.stock },
          });
        }
      }

      return tx.product.update({
        where: { id },
        data: {
          ...(d.b2cPricePaise !== undefined ? { b2cPricePaise: d.b2cPricePaise } : {}),
          ...(d.b2bBasePricePaise !== undefined
            ? { b2bBasePricePaise: d.b2bBasePricePaise }
            : {}),
          ...(d.retailMaxQty !== undefined ? { retailMaxQty: d.retailMaxQty } : {}),
          ...(d.moq !== undefined ? { moq: d.moq } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.showInHero !== undefined ? { showInHero: d.showInHero } : {}),
        },
        include: {
          category: true,
          images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
          variants: { orderBy: { createdAt: "asc" } },
          b2bTiers: { orderBy: { minQty: "asc" } },
        },
      });
    });

    invalidateCatalogCache();
    return NextResponse.json({ product });
  } catch (err) {
    if (err instanceof Error && err.message === "PRODUCT_NOT_FOUND") {
      return jsonError("Product not found", 404);
    }
    if (err instanceof Error && err.message === "MAX_HERO_LIMIT") {
      return jsonError(
        "Maximum 4 products can be selected for the main dashboard hero. Uncheck another product first.",
        422
      );
    }
    throw err;
  }
}
