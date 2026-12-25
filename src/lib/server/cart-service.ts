import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getCachedActiveProducts } from "./catalog-cache";
import { calculateCartSummary } from "@/lib/core/pricing";
import type {
  B2BApprovalStatus,
  CartCalculationLineInput,
  CartSummary,
  UserRole,
} from "@/lib/core/types";
import type { AuthUser } from "./auth";

import { getSellerEnvConfig } from "@/lib/server/env";

export function getSellerStateCode(): string {
  return getSellerEnvConfig().stateCode;
}

export async function resolveCartOwner(params: {
  user: AuthUser | null;
  guestToken: string | null;
  createIfMissing?: boolean;
}) {
  if (params.user) {
    if (params.createIfMissing) {
      return prisma.cart.upsert({
        where: { userId: params.user.id },
        create: { userId: params.user.id },
        update: {},
      });
    }
    return prisma.cart.findUnique({ where: { userId: params.user.id } });
  }

  if (params.guestToken) {
    if (params.createIfMissing) {
      return prisma.cart.upsert({
        where: { guestToken: params.guestToken },
        create: { guestToken: params.guestToken },
        update: {},
      });
    }
    return prisma.cart.findUnique({
      where: { guestToken: params.guestToken },
    });
  }

  return null;
}

export async function mergeGuestCartIntoUserCart(
  userId: string,
  guestToken: string | null
): Promise<void> {
  if (!guestToken) return;

  const guestCart = await prisma.cart.findUnique({
    where: { guestToken },
    include: { items: true },
  });
  if (!guestCart || guestCart.items.length === 0) return;

  const userCart = await prisma.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  for (const item of guestCart.items) {
    await prisma.cartItem.upsert({
      where: {
        cartId_variantId: {
          cartId: userCart.id,
          variantId: item.variantId,
        },
      },
      create: {
        cartId: userCart.id,
        variantId: item.variantId,
        quantity: item.quantity,
      },
      update: {
        quantity: { increment: item.quantity },
      },
    });
  }

  await prisma.cart.delete({ where: { id: guestCart.id } });
}

function buildCartSummaryFromItems(params: {
  items: Array<{ id: string; variantId: string; quantity: number }>;
  activeProducts: Awaited<ReturnType<typeof getCachedActiveProducts>>;
  role: UserRole;
  b2bStatus: B2BApprovalStatus;
  sellerStateCode: string;
  buyerStateCode: string;
  liveStockMap?: Map<string, number>;
}): CartSummary {
  const variantCatalogMap = new Map<
    string,
    {
      product: (typeof params.activeProducts)[number];
      variant: (typeof params.activeProducts)[number]["variants"][number];
    }
  >();
  for (const p of params.activeProducts) {
    for (const v of p.variants) {
      variantCatalogMap.set(v.id, { product: p, variant: v });
    }
  }

  const lineInputs: CartCalculationLineInput[] = [];
  for (const item of params.items) {
    const entry = variantCatalogMap.get(item.variantId);
    if (!entry) continue;
    const { product: p, variant: v } = entry;
    const labelParts = [v.size, v.color, v.packSize].filter(Boolean);
    const variantLabel =
      labelParts.length > 0 ? labelParts.join(" / ") : v.sku;
    const availableStock = params.liveStockMap?.get(v.id) ?? v.availableStock;

    lineInputs.push({
      cartItemId: item.id,
      productId: p.id,
      productSlug: p.slug,
      productTitle: p.title,
      variantId: v.id,
      variantLabel,
      sku: v.sku,
      imageUrl: p.images[0]?.url ?? null,
      quantity: item.quantity,
      availableStock,
      b2cPricePaise: p.b2cPricePaise,
      b2bBasePricePaise: p.b2bBasePricePaise,
      variantB2cPriceOverridePaise: v.b2cPriceOverridePaise,
      variantB2bPriceOverridePaise: v.b2bPriceOverridePaise,
      productMoq: p.moq,
      variantMoq: v.moqOverride,
      productRetailMaxQty: p.retailMaxQty,
      variantRetailMaxQty: v.retailMaxQtyOverride,
      gstRatePercent: p.gstRatePercent,
      tiers: p.b2bTiers.map((t) => ({
        id: t.id,
        minQty: t.minQty,
        maxQty: t.maxQty,
        unitPricePaise: t.unitPricePaise,
        discountPercent: t.discountPercent,
        label: t.label,
      })),
    });
  }

  return calculateCartSummary({
    lines: lineInputs,
    role: params.role,
    b2bStatus: params.b2bStatus,
    sellerStateCode: params.sellerStateCode,
    buyerStateCode: params.buyerStateCode,
  });
}

/**
 * Single-round-trip PostgreSQL CTE cart mutation + summary computation.
 * Eliminates 5+ sequential DB queries per Quick Add / qty update.
 */
export async function mutateCartAndComputeSummary(params: {
  user: AuthUser | null;
  guestToken: string | null;
  variantId: string;
  quantity: number;
  mode: "ADD" | "SET";
}): Promise<{
  summary: CartSummary;
  staleUser: boolean;
}> {
  const sellerStateCode = getSellerStateCode();
  const activeProducts = await getCachedActiveProducts();

  const newCartId = `crt_${crypto.randomBytes(10).toString("hex")}`;
  const newItemId = `cit_${crypto.randomBytes(10).toString("hex")}`;

  let rows: Array<{ id: string; variantId: string; quantity: number }> = [];
  let effectiveUser = params.user;
  let staleUser = false;

  // Run default address lookup in parallel if user is authenticated
  const addressPromise = effectiveUser
    ? prisma.address.findFirst({
        where: { userId: effectiveUser.id },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        select: { stateCode: true },
      })
    : Promise.resolve(null);

  const runMutation = async (owner: {
    userId: string | null;
    guestToken: string | null;
  }) => {
    if (params.quantity === 0) {
      if (owner.userId) {
        return prisma.$queryRaw<
          Array<{ id: string; variantId: string; quantity: number }>
        >`
          WITH target_cart AS (
            SELECT id FROM "Cart" WHERE "userId" = ${owner.userId}
          ),
          deleted AS (
            DELETE FROM "CartItem"
            WHERE "cartId" IN (SELECT id FROM target_cart)
              AND "variantId" = ${params.variantId}
          )
          SELECT ci.id, ci."variantId", ci.quantity
          FROM "CartItem" ci
          JOIN target_cart tc ON ci."cartId" = tc.id
          WHERE ci."variantId" <> ${params.variantId}
          ORDER BY ci."createdAt" ASC
        `;
      }
      return prisma.$queryRaw<
        Array<{ id: string; variantId: string; quantity: number }>
      >`
        WITH target_cart AS (
          SELECT id FROM "Cart" WHERE "guestToken" = ${owner.guestToken}
        ),
        deleted AS (
          DELETE FROM "CartItem"
          WHERE "cartId" IN (SELECT id FROM target_cart)
            AND "variantId" = ${params.variantId}
        )
        SELECT ci.id, ci."variantId", ci.quantity
        FROM "CartItem" ci
        JOIN target_cart tc ON ci."cartId" = tc.id
        WHERE ci."variantId" <> ${params.variantId}
        ORDER BY ci."createdAt" ASC
      `;
    }

    if (owner.userId) {
      return prisma.$queryRaw<
        Array<{ id: string; variantId: string; quantity: number }>
      >`
        WITH valid_user AS (
          SELECT id FROM "User" WHERE id = ${owner.userId}
        ),
        upsert_cart AS (
          INSERT INTO "Cart" (id, "userId", "createdAt", "updatedAt")
          SELECT ${newCartId}, id, NOW(), NOW() FROM valid_user
          ON CONFLICT ("userId") DO UPDATE SET "updatedAt" = NOW()
          RETURNING id
        ),
        upsert_item AS (
          INSERT INTO "CartItem" (id, "cartId", "variantId", quantity, "createdAt", "updatedAt")
          SELECT ${newItemId}, id, ${params.variantId}, ${params.quantity}, NOW(), NOW()
          FROM upsert_cart
          ON CONFLICT ("cartId", "variantId") DO UPDATE
          SET quantity = CASE
                WHEN ${params.mode} = 'ADD' THEN "CartItem".quantity + EXCLUDED.quantity
                ELSE EXCLUDED.quantity
              END,
              "updatedAt" = NOW()
          RETURNING id, "variantId", quantity, "createdAt"
        )
        SELECT ci.id, ci."variantId", ci.quantity
        FROM "CartItem" ci
        JOIN upsert_cart uc ON ci."cartId" = uc.id
        WHERE ci."variantId" <> ${params.variantId}
        UNION ALL
        SELECT id, "variantId", quantity FROM upsert_item
      `;
    }

    return prisma.$queryRaw<
      Array<{ id: string; variantId: string; quantity: number }>
    >`
      WITH upsert_cart AS (
        INSERT INTO "Cart" (id, "guestToken", "createdAt", "updatedAt")
        VALUES (${newCartId}, ${owner.guestToken}, NOW(), NOW())
        ON CONFLICT ("guestToken") DO UPDATE SET "updatedAt" = NOW()
        RETURNING id
      ),
      upsert_item AS (
        INSERT INTO "CartItem" (id, "cartId", "variantId", quantity, "createdAt", "updatedAt")
        SELECT ${newItemId}, id, ${params.variantId}, ${params.quantity}, NOW(), NOW()
        FROM upsert_cart
        ON CONFLICT ("cartId", "variantId") DO UPDATE
        SET quantity = CASE
              WHEN ${params.mode} = 'ADD' THEN "CartItem".quantity + EXCLUDED.quantity
              ELSE EXCLUDED.quantity
            END,
            "updatedAt" = NOW()
        RETURNING id, "variantId", quantity, "createdAt"
      )
      SELECT ci.id, ci."variantId", ci.quantity
      FROM "CartItem" ci
      JOIN upsert_cart uc ON ci."cartId" = uc.id
      WHERE ci."variantId" <> ${params.variantId}
      UNION ALL
      SELECT id, "variantId", quantity FROM upsert_item
    `;
  };

  if (effectiveUser) {
    const [mutRows, defaultAddress] = await Promise.all([
      runMutation({ userId: effectiveUser.id, guestToken: null }),
      addressPromise,
    ]);

    if (params.quantity > 0 && mutRows.length === 0) {
      // User ID in cookie no longer exists in DB -> fall back cleanly to guest cart
      staleUser = true;
      effectiveUser = null;
      const fallbackToken = params.guestToken || crypto.randomUUID();
      rows = await runMutation({ userId: null, guestToken: fallbackToken });
    } else {
      rows = mutRows;
    }

    const buyerStateCode =
      defaultAddress?.stateCode ||
      effectiveUser?.b2bStateCode ||
      sellerStateCode;

    return {
      staleUser,
      summary: buildCartSummaryFromItems({
        items: rows,
        activeProducts,
        role: effectiveUser?.role ?? "CUSTOMER_B2C",
        b2bStatus: effectiveUser?.b2bStatus ?? "NONE",
        sellerStateCode,
        buyerStateCode,
      }),
    };
  }

  rows = await runMutation({ userId: null, guestToken: params.guestToken! });
  return {
    staleUser: false,
    summary: buildCartSummaryFromItems({
      items: rows,
      activeProducts,
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
      sellerStateCode,
      buyerStateCode: sellerStateCode,
    }),
  };
}

export async function computeCartSummaryForOwner(params: {
  user: AuthUser | null;
  guestToken: string | null;
  buyerStateCodeOverride?: string | null;
}): Promise<{ cartId: string | null; summary: CartSummary }> {
  const sellerStateCode = getSellerStateCode();
  const role: UserRole = params.user?.role ?? "CUSTOMER_B2C";
  const b2bStatus: B2BApprovalStatus = params.user?.b2bStatus ?? "NONE";

  if (!params.user && !params.guestToken) {
    return {
      cartId: null,
      summary: calculateCartSummary({
        lines: [],
        role,
        b2bStatus,
        sellerStateCode,
        buyerStateCode:
          params.buyerStateCodeOverride?.trim() || sellerStateCode,
      }),
    };
  }

  const [cart, defaultAddress, activeProducts] = await Promise.all([
    prisma.cart.findUnique({
      where: params.user
        ? { userId: params.user.id }
        : { guestToken: params.guestToken! },
      include: {
        items: { orderBy: { createdAt: "asc" } },
      },
    }),
    !params.buyerStateCodeOverride && params.user
      ? prisma.address.findFirst({
          where: { userId: params.user.id },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          select: { stateCode: true },
        })
      : Promise.resolve(null),
    getCachedActiveProducts(),
  ]);

  const buyerStateCode =
    params.buyerStateCodeOverride?.trim() ||
    defaultAddress?.stateCode ||
    params.user?.b2bStateCode ||
    sellerStateCode;

  if (!cart || cart.items.length === 0) {
    return {
      cartId: cart?.id ?? null,
      summary: calculateCartSummary({
        lines: [],
        role,
        b2bStatus,
        sellerStateCode,
        buyerStateCode,
      }),
    };
  }

  return {
    cartId: cart.id,
    summary: buildCartSummaryFromItems({
      items: cart.items,
      activeProducts,
      role,
      b2bStatus,
      sellerStateCode,
      buyerStateCode,
    }),
  };
}
