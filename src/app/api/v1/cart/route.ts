import { NextResponse } from "next/server";
import { getAuthContext, getOrCreateGuestToken } from "@/lib/server/auth";
import {
  computeCartSummaryForOwner,
  resolveCartOwner,
} from "@/lib/server/cart-service";
import { getShopPickupDetails } from "@/lib/server/order-utils";
import { prisma } from "@/lib/server/prisma";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const stateCode = searchParams.get("stateCode");

  let user = await getAuthContext(req);
  if (user) {
    const { loadFreshAuthUser } = await import("@/lib/server/auth");
    const fresh = await loadFreshAuthUser(user.id);
    if (!fresh) user = null;
  }
  const guestToken = await getOrCreateGuestToken();

  const [{ summary }, storeSettings] = await Promise.all([
    computeCartSummaryForOwner({
      user,
      guestToken,
      buyerStateCodeOverride: stateCode,
    }),
    getShopPickupDetails(),
  ]);

  return NextResponse.json({ summary, storeSettings });
}

export async function DELETE(req: Request) {
  let user = await getAuthContext(req);
  if (user) {
    const { loadFreshAuthUser } = await import("@/lib/server/auth");
    const fresh = await loadFreshAuthUser(user.id);
    if (!fresh) user = null;
  }
  const guestToken = await getOrCreateGuestToken();

  const cart = await resolveCartOwner({
    user,
    guestToken,
    createIfMissing: false,
  });

  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  }

  const { summary } = await computeCartSummaryForOwner({ user, guestToken });
  return NextResponse.json({ summary });
}
