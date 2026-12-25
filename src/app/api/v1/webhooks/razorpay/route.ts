import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import {
  invalidateAdminOrdersCache,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { verifyRazorpayWebhookSignature } from "@/lib/server/razorpay";
import {
  confirmOrderReservations,
  deductUnreservedOrderStock,
  releaseOrderReservations,
} from "@/lib/server/inventory";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
  };
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid Razorpay webhook signature" },
      { status: 401 }
    );
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = parsed.event ?? "unknown";
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id ?? null;
  const razorpayPaymentId = paymentEntity?.id ?? null;

  const eventId =
    req.headers.get("x-razorpay-event-id")?.trim() ||
    `${eventType}:${razorpayOrderId ?? "none"}:${razorpayPaymentId ?? "none"}`;

  // Idempotent webhook deduplication
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { eventId },
  });
  if (existingEvent) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.webhookEvent.create({
          data: {
            provider: "razorpay",
            eventId,
            eventType,
            payloadJson: parsed as unknown as Prisma.InputJsonValue,
          },
        });

        if (!razorpayOrderId) return;

        const order = await tx.order.findUnique({
          where: { razorpayOrderId },
          include: { items: true, reservations: true },
        });
        if (!order) return;

        if (eventType === "payment.captured" || eventType === "order.paid") {
          if (order.paymentStatus !== "CAPTURED" && order.status !== "PAID") {
            const hasHeld = order.reservations.some((r) => r.status === "HELD");
            if (hasHeld) {
              await confirmOrderReservations(tx, order.id);
            } else {
              await deductUnreservedOrderStock(tx, order.items);
            }
          }
          await tx.order.update({
            where: { id: order.id },
            data: {
              status:
                order.status === "PENDING_PAYMENT" || order.status === "EXPIRED"
                  ? "PAID"
                  : order.status,
              paymentStatus: "CAPTURED",
              razorpayPaymentId: razorpayPaymentId ?? order.razorpayPaymentId,
              webhookVerified: true,
              paidAt: order.paidAt ?? new Date(),
            },
          });

          const cart = await tx.cart.findUnique({
            where: { userId: order.userId },
          });
          if (cart) {
            await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          }
        } else if (eventType === "payment.failed") {
          if (order.status === "PENDING_PAYMENT") {
            await releaseOrderReservations(tx, order.id, "RELEASED");
            await tx.order.update({
              where: { id: order.id },
              data: {
                status: "CANCELLED",
                paymentStatus: "FAILED",
                webhookVerified: true,
              },
            });
          }
        }
      },
      { maxWait: 10_000, timeout: 25_000 }
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    throw err;
  }

  invalidateCatalogCache();
  invalidateAdminOrdersCache();
  return NextResponse.json({ received: true });
}
