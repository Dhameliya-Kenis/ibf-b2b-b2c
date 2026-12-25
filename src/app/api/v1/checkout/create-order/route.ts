import crypto from "crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import {
  invalidateAdminOrdersCache,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { checkoutCreateOrderSchema } from "@/lib/core/schemas";
import { INDIAN_STATES } from "@/lib/core/format";
import type { AddressSnapshot } from "@/lib/core/types";
import {
  jsonError,
  requireAuth,
  zodErrorResponse,
} from "@/lib/server/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";
import { computeCartSummaryForOwner } from "@/lib/server/cart-service";
import {
  InsufficientStockError,
  createPrismaInventoryAdapter,
  reserveStockAtomically,
} from "@/lib/server/inventory";
import {
  STORE_PICKUP_WINDOW_MS,
  getShopPickupDetails,
} from "@/lib/server/order-utils";
import {
  getRazorpayClient,
  isRazorpayConfigured,
  isSandboxPaymentAllowed,
} from "@/lib/server/razorpay";

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit({
    key: `checkout:create:${auth.user.id}:${ip}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return jsonError(
      "Too many checkout requests. Please wait a moment and try again.",
      429
    );
  }

  const idempotencyKey =
    req.headers.get("idempotency-key")?.trim() ||
    req.headers.get("x-idempotency-key")?.trim();

  if (!idempotencyKey || idempotencyKey.length < 8) {
    return jsonError(
      "Idempotency-Key header (min 8 chars) is required for safe checkout.",
      400
    );
  }

  const shop = await getShopPickupDetails();

  // Idempotent replay check: return existing order if already created with this key
  const existingOrder = await prisma.order.findUnique({
    where: { idempotencyKey },
    include: { items: true },
  });

  if (existingOrder) {
    if (existingOrder.userId !== auth.user.id) {
      return jsonError("Idempotency key conflict", 409);
    }
    if (existingOrder.paymentMode === "STORE_PICKUP") {
      return NextResponse.json({
        idempotentReplay: true,
        paymentMode: "STORE_PICKUP",
        order: existingOrder,
        pickupShop: {
          name: shop.legalName,
          address: shop.address,
          expiresAt: existingOrder.expiresAt,
        },
      });
    }
    return NextResponse.json({
      idempotentReplay: true,
      paymentMode: "ONLINE",
      order: existingOrder,
      razorpay: {
        orderId: existingOrder.razorpayOrderId,
        amountPaise: existingOrder.grandTotalPaise,
        currency: "INR",
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_sandbox",
        testMode: !isRazorpayConfigured(),
      },
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = checkoutCreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const data = parsed.data;
  const isStorePickup = !shop.razorpayEnabled;

  if (!isStorePickup && !isRazorpayConfigured() && !isSandboxPaymentAllowed()) {
    return jsonError(
      "Online Razorpay credentials are not configured yet. Switch Razorpay Online Payment Mode OFF in Admin Settings to accept Store Pickup orders, or configure live Razorpay keys.",
      503
    );
  }

  let shippingSnapshot: AddressSnapshot | null = null;
  let billingSnapshot: AddressSnapshot | null = null;

  if (isStorePickup) {
    const dbBuyer = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { phone: true },
    });
    shippingSnapshot = {
      fullName: `${auth.user.name} (In-Store Pickup)`,
      phone: dbBuyer?.phone || "In-Store Counter",
      line1: shop.address,
      line2: "Self-Pickup at IBF Store Counter",
      city: "In-Store Pickup",
      stateName: INDIAN_STATES[shop.stateCode] ?? shop.stateCode,
      stateCode: shop.stateCode,
      postalCode: "000000",
      country: "India",
    };

    const defaultBilling = await prisma.address.findFirst({
      where: { userId: auth.user.id, type: "BILLING" },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    billingSnapshot = defaultBilling
      ? {
          fullName: defaultBilling.fullName,
          phone: defaultBilling.phone,
          line1: defaultBilling.line1,
          line2: defaultBilling.line2,
          city: defaultBilling.city,
          stateName: defaultBilling.stateName,
          stateCode: defaultBilling.stateCode,
          postalCode: defaultBilling.postalCode,
          country: defaultBilling.country,
        }
      : shippingSnapshot;
  } else {
    if (data.shippingAddressId) {
      const saved = await prisma.address.findFirst({
        where: { id: data.shippingAddressId, userId: auth.user.id },
      });
      if (!saved) {
        return jsonError("Selected shipping address not found", 404);
      }
      shippingSnapshot = {
        fullName: saved.fullName,
        phone: saved.phone,
        line1: saved.line1,
        line2: saved.line2,
        city: saved.city,
        stateName: saved.stateName,
        stateCode: saved.stateCode,
        postalCode: saved.postalCode,
        country: saved.country,
      };
    } else if (data.shippingAddress) {
      const sa = data.shippingAddress;
      shippingSnapshot = {
        fullName: sa.fullName,
        phone: sa.phone,
        line1: sa.line1,
        line2: sa.line2 ?? null,
        city: sa.city,
        stateName: INDIAN_STATES[sa.stateCode] ?? sa.stateCode,
        stateCode: sa.stateCode,
        postalCode: sa.postalCode,
        country: sa.country,
      };
    } else {
      const defaultShipping = await prisma.address.findFirst({
        where: { userId: auth.user.id },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      });
      if (defaultShipping) {
        shippingSnapshot = {
          fullName: defaultShipping.fullName,
          phone: defaultShipping.phone,
          line1: defaultShipping.line1,
          line2: defaultShipping.line2,
          city: defaultShipping.city,
          stateName: defaultShipping.stateName,
          stateCode: defaultShipping.stateCode,
          postalCode: defaultShipping.postalCode,
          country: defaultShipping.country,
        };
      }
    }

    if (!shippingSnapshot) {
      return jsonError("A valid shipping address is required to checkout.", 422);
    }

    if (data.billingAddress) {
      const ba = data.billingAddress;
      billingSnapshot = {
        fullName: ba.fullName,
        phone: ba.phone,
        line1: ba.line1,
        line2: ba.line2 ?? null,
        city: ba.city,
        stateName: INDIAN_STATES[ba.stateCode] ?? ba.stateCode,
        stateCode: ba.stateCode,
        postalCode: ba.postalCode,
        country: ba.country,
      };
    } else {
      const defaultBilling = await prisma.address.findFirst({
        where: { userId: auth.user.id, type: "BILLING" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      });
      billingSnapshot = defaultBilling
        ? {
            fullName: defaultBilling.fullName,
            phone: defaultBilling.phone,
            line1: defaultBilling.line1,
            line2: defaultBilling.line2,
            city: defaultBilling.city,
            stateName: defaultBilling.stateName,
            stateCode: defaultBilling.stateCode,
            postalCode: defaultBilling.postalCode,
            country: defaultBilling.country,
          }
        : shippingSnapshot;
    }
  }

  // Server-side recalculation of all unit prices, tiers, MOQ, and GST
  const { summary } = await computeCartSummaryForOwner({
    user: auth.user,
    guestToken: null,
    buyerStateCodeOverride: shippingSnapshot.stateCode,
  });

  if (!summary.canCheckout) {
    return jsonError(
      summary.blockingReasons[0] ?? "Cart cannot proceed to checkout",
      422,
      { blockingReasons: summary.blockingReasons }
    );
  }

  const now = new Date();
  const holdDurationMs = 15 * 60 * 1000;
  const expectedExpiresAt = isStorePickup
    ? new Date(now.getTime() + STORE_PICKUP_WINDOW_MS)
    : new Date(now.getTime() + holdDurationMs);

  let createdOrder: Prisma.OrderGetPayload<{ include: { items: true } }> | null =
    null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const orderNumber = `IBF-${now.getFullYear()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    try {
      createdOrder = await prisma.$transaction(
        async (tx) => {
          const order = await tx.order.create({
            data: {
              orderNumber,
              userId: auth.user.id,
              pricingMode: summary.pricingMode,
              paymentMode: isStorePickup ? "STORE_PICKUP" : "ONLINE",
              status: "PENDING_PAYMENT",
              paymentStatus: "PENDING",
              fulfillmentStatus: "UNFULFILLED",
              idempotencyKey,
              sellerStateCode: summary.sellerStateCode,
              buyerStateCode: summary.buyerStateCode,
              taxType: summary.taxType,
              subtotalPaise: summary.subtotalPaise,
              discountSavingsPaise: summary.totalSavingsPaise,
              cgstPaise: summary.cgstTotalPaise,
              sgstPaise: summary.sgstTotalPaise,
              igstPaise: summary.igstTotalPaise,
              totalTaxPaise: summary.totalTaxPaise,
              grandTotalPaise: summary.grandTotalPaise,
              buyerCompanyName: auth.user.companyName ?? null,
              buyerGstin: auth.user.gstin ?? null,
              shippingAddressJson:
                shippingSnapshot as unknown as Prisma.InputJsonValue,
              billingAddressJson:
                billingSnapshot as unknown as Prisma.InputJsonValue,
              notes: data.notes ?? null,
              expiresAt: expectedExpiresAt,
              items: {
                create: summary.lines.map((line) => ({
                  productId: line.productId,
                  variantId: line.variantId,
                  productTitle: line.productTitle,
                  variantLabel: line.variantLabel,
                  sku: line.sku,
                  quantity: line.quantity,
                  unitPricePaise: line.effectiveUnitPricePaise,
                  retailUnitPricePaise: line.retailUnitPricePaise,
                  appliedTierLabel: line.appliedTierLabel,
                  gstRatePercent: line.gst.gstRatePercent,
                  cgstPaise: line.gst.cgstPaise,
                  sgstPaise: line.gst.sgstPaise,
                  igstPaise: line.gst.igstPaise,
                  lineSubtotalPaise: line.lineSubtotalPaise,
                  lineTotalPaise: line.gst.grandTotalPaise,
                })),
              },
            },
            include: { items: true },
          });

          if (isStorePickup) {
            // Inventory is NOT modified yet for Store Pickup orders — stock is
            // only deducted when Admin confirms payment ("Mark as Paid").
            const cart = await tx.cart.findUnique({
              where: { userId: auth.user.id },
            });
            if (cart) {
              await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
            }
          } else {
            await reserveStockAtomically({
              adapter: createPrismaInventoryAdapter(tx),
              orderId: order.id,
              items: summary.lines.map((l) => ({
                variantId: l.variantId,
                quantity: l.quantity,
              })),
              now,
              holdDurationMs,
            });
          }

          return order;
        },
        {
          maxWait: 10_000,
          timeout: 25_000,
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        }
      );
      break;
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        return jsonError(err.message, 409, {
          variantId: err.variantId,
          sku: err.sku,
          available: err.available,
          requested: err.requested,
        });
      }
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const target = Array.isArray(err.meta?.target)
          ? err.meta.target.join(",")
          : String(err.meta?.target ?? "");
        if (target.includes("orderNumber") && attempt < 2) {
          continue;
        }
        if (target.includes("idempotencyKey")) {
          return jsonError("Concurrent checkout already in progress.", 409);
        }
      }
      throw err;
    }
  }

  if (!createdOrder) {
    return jsonError("Could not allocate a unique order number. Please retry.", 500);
  }

  if (isStorePickup) {
    invalidateAdminOrdersCache();
    return NextResponse.json(
      {
        paymentMode: "STORE_PICKUP",
        order: createdOrder,
        pickupShop: {
          name: shop.legalName,
          address: shop.address,
          expiresAt: createdOrder.expiresAt,
        },
      },
      { status: 201 }
    );
  }

  // Create Razorpay order outside DB lock so we never hold row locks over HTTP calls
  const razorpay = getRazorpayClient();
  let razorpayOrderId = `order_dev_${createdOrder.id.slice(-12)}`;

  if (razorpay) {
    try {
      const rzpOrder = await razorpay.orders.create({
        amount: createdOrder.grandTotalPaise,
        currency: "INR",
        receipt: createdOrder.orderNumber,
        notes: {
          orderId: createdOrder.id,
          pricingMode: createdOrder.pricingMode,
        },
      });
      razorpayOrderId = rzpOrder.id;
    } catch (err) {
      // Release held stock cleanly if Razorpay order creation fails
      await prisma.$transaction(async (tx) => {
        const { releaseOrderReservations } = await import(
          "@/lib/server/inventory"
        );
        await releaseOrderReservations(tx, createdOrder.id, "RELEASED");
        await tx.order.update({
          where: { id: createdOrder.id },
          data: { status: "CANCELLED", paymentStatus: "FAILED" },
        });
      });
      console.error("Razorpay order creation failed:", err);
      return jsonError("Payment gateway failed to initialize order.", 502);
    }
  }

  const finalOrder = await prisma.order.update({
    where: { id: createdOrder.id },
    data: { razorpayOrderId },
    include: { items: true },
  });

  invalidateCatalogCache();
  invalidateAdminOrdersCache();

  return NextResponse.json(
    {
      order: finalOrder,
      razorpay: {
        orderId: razorpayOrderId,
        amountPaise: finalOrder.grandTotalPaise,
        currency: "INR",
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_sandbox",
        testMode: !razorpay,
      },
    },
    { status: 201 }
  );
}
