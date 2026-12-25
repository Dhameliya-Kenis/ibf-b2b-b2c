import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { jsonError, requireAuth } from "@/lib/server/api-helpers";
import { discardExpiredPickupOrders } from "@/lib/server/order-utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  await discardExpiredPickupOrders();

  const { id } = await context.params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true,
      user: { select: { name: true, email: true } },
    },
  });

  if (!order) {
    return jsonError("Order not found", 404);
  }

  if (order.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return jsonError("Forbidden", 403);
  }

  return NextResponse.json({ order });
}
