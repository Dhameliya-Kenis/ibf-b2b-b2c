import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import {
  invalidateAdminOrdersCache,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { checkoutVerifySchema } from "@/lib/core/schemas";
import { jsonError, requireAuth, zodErrorResponse } from "@/lib/server/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";
import {
  InsufficientStockError,
  confirmOrderReservations,
  deductUnreservedOrderStock,
} from "@/lib/server/inventory";
import {
  isSandboxPaymentAllowed,
  verifyRazorpayCheckoutSignature,
} from "@/lib/server/razorpay";

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit({
    key: `checkout:verify:${auth.user.id}:${ip}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return jsonError("Rate limit exceeded", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = checkoutVerifySchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const d = parsed.data;
  const order = await prisma.order.findFirst({
    where: {
      id: d.orderId,
      userId: auth.user.id,
      razorpayOrderId: d.razorpayOrderId,
    },
  });

  if (!order) {
    return jsonError("Order not found", 404);
  }

  if (order.status === "PAID" || order.paymentStatus === "CAPTURED") {
    return NextResponse.json({ verified: true, order });
  }

  if (
    order.status === "CANCELLED" ||
    order.status === "DISCARDED"
  ) {
    return jsonError(
      `Order ${order.orderNumber} is ${order.status.toLowerCase()} and cannot be paid.`,
      409
    );
  }

  const sandboxAllowed = isSandboxPaymentAllowed();
  const devSandboxAccepted =
    sandboxAllowed &&
    Boolean(order.razorpayOrderId?.startsWith("order_dev_")) &&
    d.razorpaySignature === "DEV_TEST_SIGNATURE";

  const signatureOk =
    devSandboxAccepted ||
    verifyRazorpayCheckoutSignature({
      razorpayOrderId: d.razorpayOrderId,
      razorpayPaymentId: d.razorpayPaymentId,
      razorpaySignature: d.razorpaySignature,
    });

  if (!signatureOk) {
    return jsonError("Invalid Razorpay payment signature", 400);
  }

  let updatedOrder;
  try {
    updatedOrder = await prisma.$transaction(
      async (tx) => {
        const freshOrder = await tx.order.findUnique({
          where: { id: order.id },
          include: { items: true, reservations: true },
        });
        if (!freshOrder) {
          throw new Error("Order disappeared");
        }
        if (
          freshOrder.status === "PAID" ||
          freshOrder.paymentStatus === "CAPTURED"
        ) {
          return freshOrder;
        }

        const hasHeld = freshOrder.reservations.some(
          (r) => r.status === "HELD"
        );
        if (hasHeld) {
          await confirmOrderReservations(tx, order.id);
        } else {
          // If 15-min reservation hold already expired prior to verification,
          // verify stock & deduct atomically instead of allowing an unbacked order.
          await deductUnreservedOrderStock(tx, freshOrder.items);
        }

        const paid = await tx.order.update({
          where: { id: order.id },
          data: {
            status: "PAID",
            paymentStatus: "CAPTURED",
            razorpayPaymentId: d.razorpayPaymentId,
            razorpaySignatureVerified: true,
            paidAt: new Date(),
          },
          include: { items: true },
        });

        const cart = await tx.cart.findUnique({ where: { userId: auth.user.id } });
        if (cart) {
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        }

        return paid;
      },
      { maxWait: 10_000, timeout: 25_000 }
    );
  } catch (err) {
    if (err instanceof InsufficientStockError) {
      return jsonError(err.message, 409, {
        variantId: err.variantId,
        sku: err.sku,
        available: err.available,
        requested: err.requested,
      });
    }
    throw err;
  }

  invalidateCatalogCache();
  invalidateAdminOrdersCache();
  return NextResponse.json({ verified: true, order: updatedOrder });
}
