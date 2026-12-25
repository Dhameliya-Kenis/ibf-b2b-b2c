import { NextResponse } from "next/server";
import { getCachedAdminOrders } from "@/lib/server/catalog-cache";
import { requireRole } from "@/lib/server/api-helpers";
import { discardExpiredPickupOrders } from "@/lib/server/order-utils";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  await discardExpiredPickupOrders();
  const orders = await getCachedAdminOrders();
  return NextResponse.json({ orders });
}
