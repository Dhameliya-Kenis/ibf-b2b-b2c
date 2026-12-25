import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, FileText, Package, ReceiptText, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/server/prisma";
import { getAuthContext } from "@/lib/server/auth";
import { formatPaiseStrict } from "@/lib/core/format";
import { discardExpiredPickupOrders } from "@/lib/server/order-utils";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { AccountAddressesClient } from "@/components/storefront/AccountAddressesClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getAuthContext();
  if (!user) {
    redirect("/login?callbackUrl=/account");
  }

  await discardExpiredPickupOrders();

  const [dbUser, orders, quotes] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      include: {
        b2bProfile: true,
        addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
      },
    }),
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    }),
    prisma.quoteInquiry.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { product: { select: { title: true, slug: true } } },
    }),
  ]);

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E0D8] pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#2B4C3F]">
              IBF Buyer Account
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-[#1A1A1A]">
              {dbUser?.name}
            </h1>
            <p className="text-sm text-[#5C6460]">{dbUser?.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                user.b2bStatus === "APPROVED"
                  ? "forest"
                  : user.b2bStatus === "PENDING"
                    ? "terracotta"
                    : "stone"
              }
            >
              {user.role} {user.b2bStatus !== "NONE" ? `• ${user.b2bStatus}` : ""}
            </Badge>
            {user.role === "CUSTOMER_B2C" && (
              <Link href="/b2b">
                <Button variant="outline" size="sm">
                  <Building2 className="h-3.5 w-3.5" />
                  Upgrade to B2B Wholesale
                </Button>
              </Link>
            )}
          </div>
        </div>

        {dbUser?.b2bProfile && (
          <div className="rounded-sm border border-[#E2E0D8] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#5C6460]">
                Registered Business Profile
              </p>
              <p className="mt-1 text-base font-bold text-[#1A1A1A]">
                {dbUser.b2bProfile.companyName}
              </p>
              <p className="font-mono text-xs text-[#5C6460]">
                GSTIN: {dbUser.b2bProfile.gstin} • State Code:{" "}
                {dbUser.b2bProfile.stateCode}
              </p>
            </div>
            {user.b2bStatus === "APPROVED" && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2B4C3F]">
                <ShieldCheck className="h-4 w-4" />
                Volume Tiers Unlocked
              </span>
            )}
          </div>
        )}

        <AccountAddressesClient initialAddresses={dbUser?.addresses ?? []} />

        <section>
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#1A1A1A]">
            <Package className="h-5 w-5 text-[#2B4C3F]" />
            Order History &amp; GST Invoices
          </h2>
          {orders.length === 0 ? (
            <div className="mt-4 rounded-sm border border-[#E2E0D8] bg-white p-6 text-sm text-[#5C6460]">
              No orders placed yet.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {orders.map((order) => {
                const isPaid =
                  order.paymentStatus === "CAPTURED" &&
                  order.status !== "DISCARDED";
                const isDiscarded = order.status === "DISCARDED";
                const isPendingPickup =
                  order.paymentMode === "STORE_PICKUP" &&
                  !isPaid &&
                  !isDiscarded;

                return (
                <div
                  key={order.id}
                  className="rounded-sm border border-[#E2E0D8] bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
                    <div>
                      <span className="font-mono text-sm font-bold text-[#1A1A1A]">
                        {order.orderNumber}
                      </span>
                      <span className="ml-3 text-xs text-[#5C6460]">
                        {new Date(order.createdAt).toLocaleDateString("en-IN", {
                          dateStyle: "medium",
                        })}
                      </span>
                      {order.paymentMode === "STORE_PICKUP" && (
                        <span className="ml-2 text-[11px] font-semibold text-[#5C6460]">
                          • Store Pickup
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          isPaid
                            ? "forest"
                            : isDiscarded
                              ? "stone"
                              : "terracotta"
                        }
                      >
                        {isPendingPickup ? "PENDING PICKUP" : order.status}
                      </Badge>
                      {!isDiscarded && (
                        <Badge variant="stone">{order.fulfillmentStatus}</Badge>
                      )}
                      {isPaid && (
                        <Link href={`/orders/${order.id}/invoice`}>
                          <Button size="sm" variant="outline" className="gap-1.5">
                            <FileText className="h-3.5 w-3.5" />
                            GST Invoice
                          </Button>
                        </Link>
                      )}
                      {isPendingPickup && (
                        <Link href={`/orders/${order.id}/slip`}>
                          <Button size="sm" variant="forest" className="gap-1.5">
                            <ReceiptText className="h-3.5 w-3.5" />
                            Raw Pickup Slip
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                  {isPendingPickup && order.expiresAt && (
                    <p className="mt-2 text-[11px] text-[#5C6460]">
                      Visit IBF store by{" "}
                      <strong>
                        {new Date(order.expiresAt).toLocaleDateString("en-IN", {
                          dateStyle: "medium",
                        })}
                      </strong>{" "}
                      with Order ID{" "}
                      <span className="font-mono font-semibold text-[#1A1A1A]">
                        {order.orderNumber}
                      </span>{" "}
                      to pay &amp; unlock your final GST invoice.
                    </p>
                  )}
                  {isDiscarded && (
                    <p className="mt-2 text-[11px] font-medium text-[#C85A32]">
                      Discarded — store pickup was not completed within 7 days.
                    </p>
                  )}
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 text-xs text-[#5C6460]">
                    <div className="min-w-0 break-words">
                      {order.items
                        .map((i) => `${i.productTitle} (${i.sku}) × ${i.quantity}`)
                        .join(", ")}
                    </div>
                    <div className="font-mono text-sm font-bold text-[#1A1A1A] tabular-nums">
                      {formatPaiseStrict(order.grandTotalPaise)}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>

        {quotes.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-[#1A1A1A]">
              Bulk Quote Inquiries
            </h2>
            <div className="mt-4 space-y-3">
              {quotes.map((q) => (
                <div
                  key={q.id}
                  className="rounded-sm border border-[#E2E0D8] bg-white p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/products/${q.product.slug}`}
                      className="font-bold hover:underline"
                    >
                      {q.product.title} — {q.requestedQty} packs
                    </Link>
                    <Badge variant="stone">{q.status}</Badge>
                  </div>
                  {q.adminResponse && (
                    <p className="mt-2 rounded-sm bg-[#2B4C3F]/8 p-2.5 text-xs text-[#2B4C3F]">
                      <strong>IBF Wholesale Response:</strong> {q.adminResponse}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </StorefrontShell>
  );
}
