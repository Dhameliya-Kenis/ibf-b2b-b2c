import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { prisma } from "@/lib/server/prisma";
import { getAuthContext } from "@/lib/server/auth";
import { formatPaiseStrict } from "@/lib/core/format";
import {
  discardExpiredPickupOrders,
  getShopPickupDetails,
} from "@/lib/server/order-utils";
import { PrintInvoiceButton } from "@/components/storefront/PrintInvoiceButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function RawOrderSlipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getAuthContext();
  if (!user) {
    redirect("/login");
  }

  await discardExpiredPickupOrders();

  const { id } = await params;
  const [order, shop] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        user: { select: { name: true, email: true } },
      },
    }),
    getShopPickupDetails(),
  ]);

  if (!order) {
    notFound();
  }

  if (order.userId !== user.id && user.role !== "ADMIN") {
    redirect("/");
  }

  const isPaid = order.paymentStatus === "CAPTURED" || order.status === "PAID";
  const isDiscarded = order.status === "DISCARDED";

  const qrDataUrl = await QRCode.toDataURL(
    `IBF Order #${order.orderNumber} | Total: INR ${(order.grandTotalPaise / 100).toFixed(2)} | Mode: ${order.paymentMode}`,
    { width: 140, margin: 1 }
  );

  const pickupDeadline = order.expiresAt
    ? new Date(order.expiresAt)
    : new Date(new Date(order.createdAt).getTime() + 7 * 24 * 60 * 60 * 1000);

  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 py-8 sm:px-8 print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl print:max-w-none print:w-full">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={user.role === "ADMIN" ? "/admin/orders" : "/account"}
            className="text-sm font-semibold text-[#1A1A1A] underline underline-offset-4"
          >
            ← Back to Orders
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {isPaid && !isDiscarded && (
              <Link href={`/orders/${order.id}/invoice`}>
                <Button variant="forest" size="sm">
                  Download Final Tax Invoice →
                </Button>
              </Link>
            )}
            {!isDiscarded && <PrintInvoiceButton />}
          </div>
        </div>

        <article className="rounded-sm border border-[#E2E0D8] bg-white p-5 sm:p-8 text-[#1A1A1A] shadow-sm print:border-none print:p-0 print:shadow-none space-y-5">
          <div className="flex flex-col sm:flex-row print:flex-row items-start justify-between gap-4 border-b border-[#E2E0D8] pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#5C6460]">
                Raw Order Pickup Slip (Provisional)
              </p>
              <h1 className="mt-1 font-mono text-xl sm:text-2xl font-extrabold text-[#1A1A1A]">
                {order.orderNumber}
              </h1>
              <p className="mt-1 text-xs text-[#5C6460]">
                Placed on{" "}
                {new Date(order.createdAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    isDiscarded
                      ? "terracotta"
                      : isPaid
                        ? "forest"
                        : "terracotta"
                  }
                >
                  {isDiscarded
                    ? "DISCARDED"
                    : isPaid
                      ? "PAID IN STORE"
                      : "PENDING PICKUP & PAYMENT"}
                </Badge>
                <Badge variant="stone">{order.pricingMode}</Badge>
              </div>
            </div>

            <div className="flex flex-row sm:flex-col print:flex-col items-center sm:items-end gap-2">
              <img
                src={qrDataUrl}
                alt={`Order QR ${order.orderNumber}`}
                className="h-20 w-20 rounded-sm border border-[#E2E0D8]"
              />
            </div>
          </div>

          {isDiscarded ? (
            <div className="rounded-sm border border-[#C85A32]/40 bg-[#C85A32]/10 p-4 text-xs leading-relaxed text-[#C85A32]">
              <strong>Order Discarded:</strong> Pickup and payment were not
              completed within 7 days of placing this order. Please place a fresh
              order to purchase these items.
            </div>
          ) : isPaid ? (
            <div className="rounded-sm border border-[#2B4C3F]/30 bg-[#2B4C3F]/10 p-4 text-xs leading-relaxed text-[#2B4C3F]">
              <strong>Payment Confirmed:</strong> This order has been marked as
              Paid at the shop counter and inventory has been updated. Your final
              GST Tax Invoice is ready to download.
            </div>
          ) : (
            <div className="rounded-sm border border-[#2B4C3F]/30 bg-[#F3F1EA] p-4 space-y-1.5 text-xs">
              <p className="font-bold uppercase tracking-wider text-[#2B4C3F]">
                Shop Address for Pickup &amp; Counter Payment
              </p>
              <p className="text-sm font-extrabold text-[#1A1A1A]">
                {shop.legalName}
              </p>
              <p className="text-[#1A1A1A] leading-relaxed">{shop.address}</p>
              <p className="pt-1 font-semibold text-[#C85A32]">
                Valid until:{" "}
                {pickupDeadline.toLocaleDateString("en-IN", {
                  dateStyle: "long",
                })}{" "}
                (7 days from order). Unclaimed orders are automatically
                discarded after 7 days.
              </p>
              <p className="text-[#5C6460]">
                Present Order ID <strong className="font-mono">{order.orderNumber}</strong>{" "}
                at the counter. Final GST Tax Invoice unlocks once payment is
                confirmed.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs border-b border-[#E2E0D8] pb-4">
            <div>
              <p className="font-bold uppercase tracking-wider text-[#5C6460] text-[10px]">
                Customer Details
              </p>
              <p className="mt-1 font-bold text-[#1A1A1A]">
                {order.buyerCompanyName || order.user.name}
              </p>
              <p className="text-[#5C6460]">{order.user.email}</p>
              {order.buyerGstin && (
                <p className="font-mono text-[#1A1A1A]">
                  GSTIN: {order.buyerGstin}
                </p>
              )}
            </div>
            {order.notes && (
              <div>
                <p className="font-bold uppercase tracking-wider text-[#5C6460] text-[10px]">
                  Customer Note
                </p>
                <p className="mt-1 text-[#1A1A1A]">{order.notes}</p>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E0D8] text-left font-bold text-[#5C6460]">
                  <th className="py-2 pr-2">Item</th>
                  <th className="py-2 px-2">Pack / SKU</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 pl-2 text-right">Total (incl. GST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-2 font-semibold text-[#1A1A1A]">
                      {item.productTitle}
                    </td>
                    <td className="py-2.5 px-2 text-[#5C6460]">
                      {item.variantLabel} •{" "}
                      <span className="font-mono">{item.sku}</span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-bold tabular-nums">
                      {formatPaiseStrict(item.lineTotalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#E2E0D8] pt-4 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#5C6460]">
              <span>Taxable Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatPaiseStrict(order.subtotalPaise)}
              </span>
            </div>
            <div className="flex justify-between text-[#5C6460]">
              <span>GST ({order.taxType === "INTRA_STATE" ? "CGST + SGST" : "IGST"})</span>
              <span className="font-mono tabular-nums">
                {formatPaiseStrict(order.totalTaxPaise)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E2E0D8] text-base font-extrabold text-[#1A1A1A]">
              <span>Total Payable {isPaid ? "(Paid)" : "at Shop"}</span>
              <span className="font-mono tabular-nums">
                {formatPaiseStrict(order.grandTotalPaise)}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-[#5C6460] border-t border-dotted border-[#E2E0D8] pt-3">
            Note: This is a provisional raw pickup slip with your Order ID, not a
            final GST Tax Invoice. Final GST Tax Invoice becomes downloadable
            after payment confirmation by IBF staff.
          </p>
        </article>
      </div>
    </div>
  );
}
