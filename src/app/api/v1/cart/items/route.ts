import crypto from "crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getAuthContext, getOrCreateGuestToken } from "@/lib/server/auth";
import {
  getCachedActiveProducts,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { mutateCartAndComputeSummary } from "@/lib/server/cart-service";
import { prisma } from "@/lib/server/prisma";
import { isWholesaleEligible } from "@/lib/core/pricing";
import { cartItemMutationSchema } from "@/lib/core/schemas";
import { jsonError, zodErrorResponse } from "@/lib/server/api-helpers";

async function handleCartMutation(req: Request, mode: "ADD" | "SET") {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = cartItemMutationSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const { variantId, quantity } = parsed.data;

  // Validate active variant from cached catalog in 0ms; fall back to DB only on cache miss
  const activeProducts = await getCachedActiveProducts();
  let matchedProduct: (typeof activeProducts)[number] | undefined;
  let matchedVariant:
    | (typeof activeProducts)[number]["variants"][number]
    | undefined;
  for (const p of activeProducts) {
    const found = p.variants.find((v) => v.id === variantId);
    if (found) {
      matchedProduct = p;
      matchedVariant = found;
      break;
    }
  }

  let availableStock: number | null = matchedVariant
    ? matchedVariant.availableStock
    : null;
  let effectiveRetailMaxQty = matchedVariant
    ? Math.max(
        1,
        matchedVariant.retailMaxQtyOverride ?? matchedProduct!.retailMaxQty
      )
    : null;

  if (availableStock === null || effectiveRetailMaxQty === null) {
    const dbVar = await prisma.productVariant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        stock: true,
        reservedStock: true,
        retailMaxQtyOverride: true,
        product: { select: { status: true, retailMaxQty: true } },
      },
    });
    if (!dbVar || dbVar.product.status !== "ACTIVE") {
      return jsonError("Product variant not found or unavailable", 404);
    }
    availableStock = Math.max(0, dbVar.stock - dbVar.reservedStock);
    effectiveRetailMaxQty = Math.max(
      1,
      dbVar.retailMaxQtyOverride ?? dbVar.product.retailMaxQty
    );
  }

  if (quantity > 0 && availableStock <= 0) {
    return jsonError("This pack is currently out of stock", 409);
  }

  const user = await getAuthContext(req);
  const canOrderBulk = isWholesaleEligible(
    user?.role ?? "CUSTOMER_B2C",
    user?.b2bStatus ?? "NONE"
  );

  if (!canOrderBulk && quantity > effectiveRetailMaxQty) {
    return jsonError(
      `Retail orders are limited to ${effectiveRetailMaxQty} units for this pack. Sign in with an approved Business (B2B) account for bulk orders.`,
      422
    );
  }

  let guestToken = await getOrCreateGuestToken();
  let shouldSetGuestCookie = false;

  if (!user && !guestToken) {
    guestToken = crypto.randomUUID();
    shouldSetGuestCookie = true;
  }

  try {
    const { summary, staleUser } = await mutateCartAndComputeSummary({
      user,
      guestToken,
      variantId,
      quantity,
      mode,
    });

    if (!canOrderBulk && mode === "ADD") {
      const updatedLine = summary.lines.find((l) => l.variantId === variantId);
      if (updatedLine && !updatedLine.retailLimitMet) {
        const previousQty = Math.max(0, updatedLine.quantity - quantity);
        await mutateCartAndComputeSummary({
          user: staleUser ? null : user,
          guestToken,
          variantId,
          quantity: previousQty,
          mode: "SET",
        });
        return jsonError(
          `Retail orders are limited to ${updatedLine.effectiveRetailMaxQty} units for this pack (${previousQty} already in cart).`,
          422
        );
      }
    }

    if (staleUser && !guestToken) {
      guestToken = crypto.randomUUID();
      shouldSetGuestCookie = true;
    }

    const response = NextResponse.json({ summary });
    if (shouldSetGuestCookie && guestToken) {
      response.cookies.set("ibf_guest_cart", guestToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return response;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2003"
    ) {
      invalidateCatalogCache();
      return jsonError(
        "Product catalog was just updated. Please refresh the page and try again.",
        409
      );
    }
    throw err;
  }
}

export async function POST(req: Request) {
  return handleCartMutation(req, "ADD");
}

export async function PATCH(req: Request) {
  return handleCartMutation(req, "SET");
}
