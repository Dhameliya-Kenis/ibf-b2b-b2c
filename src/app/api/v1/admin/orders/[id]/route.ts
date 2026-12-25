import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import {
  invalidateAdminOrdersCache,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import { adminOrderUpdateSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";
import {
  InsufficientStockError,
  confirmOrderReservations,
  deductUnreservedOrderStock,
} from "@/lib/server/inventory";
import {
  discardExpiredPickupOrders,
  isStorePickupExpired,
} from "@/lib/server/order-utils";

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

  const parsed = adminOrderUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  await discardExpiredPickupOrders();

  const d = parsed.data;

  if (d.action === "MARK_PAID") {
    try {
      const updated = await prisma.$transaction(
        async (tx) => {
          const existing = await tx.order.findUnique({
            where: { id },
            include: { items: true, reservations: true },
          });
          if (!existing) {
            return { notFound: true as const };
          }
          if (
            existing.status === "DISCARDED" ||
            isStorePickupExpired(existing)
          ) {
            if (existing.status !== "DISCARDED") {
              await tx.order.update({
                where: { id: existing.id },
                data: { status: "DISCARDED" },
              });
            }
            return { discarded: true as const };
          }
          if (existing.status === "CANCELLED" || existing.status === "EXPIRED") {
            return { invalidStatus: existing.status };
          }
          if (existing.paymentStatus === "CAPTURED" || existing.status === "PAID") {
            return { order: existing };
          }

          // Deduct physical inventory ONLY when Admin confirms "Mark as Paid"
          const hasHeld = existing.reservations.some((r) => r.status === "HELD");
          if (hasHeld) {
            await confirmOrderReservations(tx, existing.id);
          } else {
            await deductUnreservedOrderStock(tx, existing.items);
          }

          const paidOrder = await tx.order.update({
            where: { id: existing.id },
            data: {
              status: "PAID",
              paymentStatus: "CAPTURED",
              paidAt: new Date(),
              ...(existing.paymentMode === "STORE_PICKUP"
                ? { fulfillmentStatus: "DELIVERED" }
                : {}),
            },
            include: { items: true, user: { select: { name: true, email: true } } },
          });

          return { order: paidOrder };
        },
        { maxWait: 10_000, timeout: 25_000 }
      );

      if ("notFound" in updated) {
        return jsonError("Order not found", 404);
      }
      if ("discarded" in updated) {
        invalidateAdminOrdersCache();
        return jsonError(
          "This order expired after 7 days without store visit and has been marked as DISCARDED.",
          409
        );
      }
      if ("invalidStatus" in updated) {
        return jsonError(
          `Cannot mark a ${updated.invalidStatus} order as paid.`,
          409
        );
      }

      invalidateCatalogCache();
      invalidateAdminOrdersCache();
      return NextResponse.json({ order: updated.order });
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
  }

  const order = await prisma.order.update({
    where: { id },
    data: {
      ...(d.fulfillmentStatus ? { fulfillmentStatus: d.fulfillmentStatus } : {}),
      ...(d.fulfillmentStatus === "SHIPPED" ? { status: "SHIPPED" } : {}),
      ...(d.fulfillmentStatus === "DELIVERED" ? { status: "DELIVERED" } : {}),
      ...(d.fulfillmentStatus === "PACKED" ? { status: "PROCESSING" } : {}),
      ...(d.trackingNumber !== undefined
        ? { trackingNumber: d.trackingNumber }
        : {}),
      ...(d.carrierName !== undefined ? { carrierName: d.carrierName } : {}),
    },
    include: { items: true, user: { select: { name: true, email: true } } },
  });

  invalidateAdminOrdersCache();
  return NextResponse.json({ order });
}
