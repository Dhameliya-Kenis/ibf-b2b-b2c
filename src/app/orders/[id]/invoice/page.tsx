import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { prisma } from "@/lib/server/prisma";
import { getAuthContext } from "@/lib/server/auth";
import { formatPaiseInWords } from "@/lib/core/format";
import type { AddressSnapshot } from "@/lib/core/types";
import { getSellerEnvConfig } from "@/lib/server/env";
import { discardExpiredPickupOrders } from "@/lib/server/order-utils";
import { PrintInvoiceButton } from "@/components/storefront/PrintInvoiceButton";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

function formatNumberInr(paise: number): string {
  return (paise / 100).toFixed(2);
}

function formatDateDdMmYyyy(value: Date | string): string {
  const d = new Date(value);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export default async function OrderInvoicePage({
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
  const [order, storeConfig] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.storeConfig.findUnique({ where: { id: "default" } }),
  ]);

  if (!order) {
    notFound();
  }

  if (order.userId !== user.id && user.role !== "ADMIN") {
    redirect("/");
  }

  const isPaid = order.paymentStatus === "CAPTURED" && order.status !== "DISCARDED";
  if (user.role !== "ADMIN" && !isPaid) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] px-4 py-12 sm:px-8">
        <div className="mx-auto max-w-lg rounded-sm border border-[#E2E0D8] bg-white p-6 sm:p-8 space-y-4">
          <p className="text-xs font-bold uppercase tracking-widest text-[#C85A32]">
            {order.status === "DISCARDED"
              ? "Order Discarded"
              : "Final Invoice Locked"}
          </p>
          <h1 className="text-xl font-extrabold text-[#1A1A1A]">
            {order.status === "DISCARDED"
              ? `Order ${order.orderNumber} Was Discarded`
              : `Final GST Invoice Available After Payment`}
          </h1>
          <p className="text-sm leading-relaxed text-[#5C6460]">
            {order.status === "DISCARDED"
              ? "This store pickup order expired because pickup and payment were not completed within 7 days."
              : order.paymentMode === "STORE_PICKUP"
                ? `Your store pickup order ${order.orderNumber} is currently pending counter payment. Please visit the IBF shop within 7 days; once marked as Paid by an administrator, your final GST Tax Invoice will unlock here.`
                : `Payment for order ${order.orderNumber} is still pending. Complete payment to download your final GST Tax Invoice.`}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {order.paymentMode === "STORE_PICKUP" &&
              order.status !== "DISCARDED" && (
                <Link href={`/orders/${order.id}/slip`}>
                  <Button variant="forest" size="sm">
                    View Raw Pickup Slip →
                  </Button>
                </Link>
              )}
            <Link href="/account">
              <Button variant="outline" size="sm">
                ← Back to Account &amp; Orders
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const productIds = order.items
    .map((i) => i.productId)
    .filter((pid): pid is string => Boolean(pid));

  const productsMeta =
    productIds.length > 0
      ? await prisma.product.findMany({
          where: { id: { in: productIds } },
          select: {
            id: true,
            hsnCode: true,
            category: { select: { name: true } },
          },
        })
      : [];

  const metaByProductId = new Map(productsMeta.map((p) => [p.id, p]));

  const shipping = order.shippingAddressJson as unknown as AddressSnapshot;
  const billing = order.billingAddressJson as unknown as AddressSnapshot;

  const seller = getSellerEnvConfig();
  const sellerName = seller.legalName || "Ilentine Beltin Filtec";
  const sellerGstin = seller.gstin;
  const sellerPan = sellerGstin.length >= 12 ? sellerGstin.slice(2, 12) : "—";
  const sellerAddress =
    storeConfig?.shopPickupAddress?.trim() || seller.address;

  const qrDataUrl = await QRCode.toDataURL(
    `IBF Tax Invoice | Invoice #${order.orderNumber} | GSTIN: ${sellerGstin} | Date: ${formatDateDdMmYyyy(order.createdAt)} | Grand Total: INR ${formatNumberInr(order.grandTotalPaise)}`,
    { width: 160, margin: 1 }
  );

  const totalQty = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const totalGrossPaise = order.items.reduce(
    (sum, i) => sum + Math.max(i.retailUnitPricePaise * i.quantity, i.lineSubtotalPaise),
    0
  );
  const totalDiscountPaise = order.items.reduce((sum, i) => {
    const gross = Math.max(i.retailUnitPricePaise * i.quantity, i.lineSubtotalPaise);
    return sum + Math.max(0, gross - i.lineSubtotalPaise);
  }, 0);

  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 py-8 sm:px-8 print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto max-w-[820px] print:max-w-none print:w-full">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={user.role === "ADMIN" ? "/admin/orders" : "/account"}
            className="text-sm font-semibold text-[#1A1A1A] underline underline-offset-4"
          >
            ← Back
          </Link>
          <PrintInvoiceButton />
        </div>

        {/* Printable Tax Invoice matching Clean Commerce Format */}
        <article className="bg-white p-4 sm:p-7 text-[#111111] shadow-sm border border-[#E2E0D8] print:border-none print:p-0 print:shadow-none">
          {/* Top Title */}
          <h1 className="text-center text-sm font-bold tracking-wide text-[#111111]">
            Tax Invoice
          </h1>

          {/* Top Seller Info + QR + Boxed Invoice Number */}
          <div className="mt-2 flex flex-col sm:flex-row print:flex-row items-start justify-between gap-4 border-b border-[#111111]/60 pb-3">
            <div className="max-w-lg text-[11px] leading-snug text-[#111111]">
              <p>
                <span className="font-bold">Sold By:</span>{" "}
                <span className="font-bold uppercase">{sellerName}</span>,
              </p>
              <p className="mt-0.5 italic">
                <span className="font-semibold not-italic">
                  Ship-from Address:
                </span>{" "}
                {sellerAddress}
              </p>
              <p className="mt-1">
                <span className="font-bold">GSTIN -</span>{" "}
                <span className="font-mono font-semibold">{sellerGstin}</span>
              </p>
            </div>

            <div className="flex w-full sm:w-auto print:w-auto shrink-0 flex-row sm:flex-col print:flex-col items-center sm:items-end print:items-end justify-between gap-2">
              <img
                src={qrDataUrl}
                alt={`Invoice QR ${order.orderNumber}`}
                className="h-16 w-16 border border-[#E2E0D8] print:border-none"
              />
              <div className="border border-[#111111] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#111111]">
                Invoice Number # {order.orderNumber}
              </div>
            </div>
          </div>

          {/* 4-Column Order Meta, Bill To, Ship To, Advisory */}
          <div className="grid grid-cols-1 gap-4 border-b border-[#111111]/60 py-3 text-[11px] leading-snug sm:grid-cols-12 print:grid-cols-12">
            <div className="space-y-0.5 sm:col-span-3 print:col-span-3">
              <p className="font-bold text-[#111111]">Order ID:</p>
              <p className="font-mono font-bold break-all">{order.orderNumber}</p>
              <p className="pt-1">
                <span className="font-bold">Order Date:</span>{" "}
                <span className="font-mono">
                  {formatDateDdMmYyyy(order.createdAt)}
                </span>
              </p>
              <p>
                <span className="font-bold">Invoice Date:</span>{" "}
                <span className="font-mono">
                  {formatDateDdMmYyyy(order.createdAt)}
                </span>
              </p>
              <p>
                <span className="font-bold">PAN:</span>{" "}
                <span className="font-mono">{sellerPan}</span>
              </p>
              <p>
                <span className="font-bold">Payment:</span>{" "}
                <span className="font-mono">{order.paymentStatus}</span>
              </p>
            </div>

            <div className="space-y-0.5 sm:col-span-3 print:col-span-3">
              <p className="font-bold text-xs text-[#111111]">Bill To</p>
              <p className="font-bold text-[#111111]">
                {order.buyerCompanyName || billing.fullName}
              </p>
              <p>
                {billing.line1}
                {billing.line2 ? `, ${billing.line2}` : ""}
              </p>
              <p>
                {billing.city} {billing.postalCode} {billing.stateName}
              </p>
              {order.buyerGstin && (
                <p className="font-mono text-[10px] font-semibold">
                  GSTIN: {order.buyerGstin}
                </p>
              )}
              <p className="font-mono">Phone: {billing.phone}</p>
            </div>

            <div className="space-y-0.5 sm:col-span-3 print:col-span-3">
              <p className="font-bold text-xs text-[#111111]">Ship To</p>
              <p className="font-bold text-[#111111]">{shipping.fullName}</p>
              <p>
                {shipping.line1}
                {shipping.line2 ? `, ${shipping.line2}` : ""}
              </p>
              <p>
                {shipping.city} {shipping.postalCode} {shipping.stateName}
              </p>
              <p className="font-mono">Phone: {shipping.phone}</p>
              {order.trackingNumber && (
                <p className="font-mono text-[10px]">
                  AWB: {order.carrierName || "Freight"} ({order.trackingNumber})
                </p>
              )}
            </div>

            <div className="flex flex-col justify-between text-[10px] italic text-[#333333] sm:col-span-3 print:col-span-3">
              <p>
                *Keep this invoice and batch packaging label for warranty,
                replacement claims, and GST input tax credit purposes.
              </p>
              <p className="not-italic font-mono text-[10px] text-[#111111]">
                Supply: {order.taxType === "INTRA_STATE" ? "Intra-State" : "Inter-State"}
              </p>
            </div>
          </div>

          <div className="pt-2 pb-1 text-[11px] font-semibold text-[#111111]">
            Total items: {order.items.length}
          </div>

          {/* Horizontal-Rule Itemized Tax Table */}
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 print:overflow-visible print:mx-0 print:px-0">
          <table className="w-full min-w-[620px] sm:min-w-0 border-collapse text-[11px] text-[#111111]">
            <thead>
              <tr className="border-y border-[#111111]/70 text-left font-bold">
                <th className="py-2 pr-2 align-top">Product</th>
                <th className="py-2 px-2 align-top">Title</th>
                <th className="py-2 px-1.5 text-right align-top">Qty</th>
                <th className="py-2 px-1.5 text-right align-top">
                  Gross
                  <br />
                  Amount ₹
                </th>
                <th className="py-2 px-1.5 text-right align-top">
                  Discounts
                  <br />
                  /B2B ₹
                </th>
                <th className="py-2 px-1.5 text-right align-top">
                  Taxable
                  <br />
                  Value ₹
                </th>
                {order.taxType === "INTRA_STATE" ? (
                  <>
                    <th className="py-2 px-1.5 text-right align-top">
                      CGST ₹
                    </th>
                    <th className="py-2 px-1.5 text-right align-top">
                      SGST ₹
                    </th>
                  </>
                ) : (
                  <th className="py-2 px-1.5 text-right align-top">IGST ₹</th>
                )}
                <th className="py-2 pl-2 text-right align-top">Total ₹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111111]/15">
              {order.items.map((item) => {
                const meta = item.productId
                  ? metaByProductId.get(item.productId)
                  : undefined;
                const grossPaise = Math.max(
                  item.retailUnitPricePaise * item.quantity,
                  item.lineSubtotalPaise
                );
                const discountPaise = Math.max(
                  0,
                  grossPaise - item.lineSubtotalPaise
                );
                return (
                  <tr key={item.id} className="align-top">
                    <td className="py-2.5 pr-2 text-[10px] leading-snug">
                      <p className="font-semibold">
                        {meta?.category.name || "Liquid Formulation"}
                      </p>
                      <p className="font-mono">SKU: {item.sku}</p>
                      <p className="font-mono">
                        HSN/SAC: {meta?.hsnCode || "34029011"}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 leading-snug">
                      <p className="font-bold text-[#111111]">
                        {item.productTitle}
                      </p>
                      <p className="text-[10px] text-[#333333]">
                        {item.variantLabel} • {item.appliedTierLabel}
                      </p>
                      <p className="font-mono text-[10px] font-semibold">
                        {order.taxType === "INTRA_STATE"
                          ? `CGST: ${(item.gstRatePercent / 2).toFixed(1)}% | SGST: ${(item.gstRatePercent / 2).toFixed(1)}%`
                          : `IGST: ${item.gstRatePercent.toFixed(1)} %`}
                      </p>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                      {formatNumberInr(grossPaise)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                      {discountPaise > 0
                        ? `-${formatNumberInr(discountPaise)}`
                        : "0.00"}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                      {formatNumberInr(item.lineSubtotalPaise)}
                    </td>
                    {order.taxType === "INTRA_STATE" ? (
                      <>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                          {formatNumberInr(item.cgstPaise)}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                          {formatNumberInr(item.sgstPaise)}
                        </td>
                      </>
                    ) : (
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                        {formatNumberInr(item.igstPaise)}
                      </td>
                    )}
                    <td className="py-2.5 pl-2 text-right font-mono font-bold tabular-nums">
                      {formatNumberInr(item.lineTotalPaise)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-y border-[#111111]/70 font-mono font-bold tabular-nums">
                <td className="py-2 pr-2" />
                <td className="py-2 px-2 text-center font-sans">Total</td>
                <td className="py-2 px-1.5 text-right">{totalQty}</td>
                <td className="py-2 px-1.5 text-right">
                  {formatNumberInr(totalGrossPaise)}
                </td>
                <td className="py-2 px-1.5 text-right">
                  {totalDiscountPaise > 0
                    ? `-${formatNumberInr(totalDiscountPaise)}`
                    : "0.00"}
                </td>
                <td className="py-2 px-1.5 text-right">
                  {formatNumberInr(order.subtotalPaise)}
                </td>
                {order.taxType === "INTRA_STATE" ? (
                  <>
                    <td className="py-2 px-1.5 text-right">
                      {formatNumberInr(order.cgstPaise)}
                    </td>
                    <td className="py-2 px-1.5 text-right">
                      {formatNumberInr(order.sgstPaise)}
                    </td>
                  </>
                ) : (
                  <td className="py-2 px-1.5 text-right">
                    {formatNumberInr(order.igstPaise)}
                  </td>
                )}
                <td className="py-2 pl-2 text-right">
                  {formatNumberInr(order.grandTotalPaise)}
                </td>
              </tr>
            </tfoot>
          </table>
          </div>

          {/* Grand Total + Seller Name + Authority Signature */}
          <div className="mt-4 flex flex-col items-end gap-1 border-b border-[#111111]/60 pb-4">
            <div className="flex items-baseline gap-8 text-base font-bold text-[#111111]">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">
                ₹ {formatNumberInr(order.grandTotalPaise)}
              </span>
            </div>
            <p className="text-[10px] text-[#333333]">
              Amount in words: {formatPaiseInWords(order.grandTotalPaise)}
            </p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#111111]">
              {sellerName}
            </p>
            <div className="mt-1 flex h-16 w-48 items-center justify-center border border-[#CCCCCC] bg-white p-1.5">
              {storeConfig?.authoritySignatureUrl ? (
                <img
                  key={storeConfig.authoritySignatureUrl}
                  src={storeConfig.authoritySignatureUrl}
                  alt="Authorized Signatory Signature"
                  className="max-h-14 max-w-full object-contain"
                />
              ) : (
                <span className="text-[10px] italic text-[#777777]">
                  Digitally Verified
                </span>
              )}
            </div>
            <p className="w-48 text-center text-[11px] font-medium text-[#111111]">
              Authorized Signatory
            </p>
          </div>

          {/* Thank You Badge + Returns Policy + Registered Office + Page Number */}
          <div className="mt-6 flex items-center justify-between text-xs">
            <div className="font-mono text-[10px] text-[#444444]">
              {order.razorpayPaymentId && (
                <span>Payment Ref: {order.razorpayPaymentId}</span>
              )}
            </div>
            <div className="flex items-center gap-2 text-right">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/ibf-logo.png"
                alt="IBF Logo"
                className="h-7 w-auto object-contain"
              />
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-[#111111]">
                  IBF Thank You!
                </p>
                <p className="text-[10px] italic text-[#555555]">
                  for ordering with us
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 border-t border-dotted border-[#555555] pt-2.5 text-[10px] leading-relaxed text-[#222222]">
            <p>
              <span className="font-bold">Returns Policy:</span> At{" "}
              {sellerName} (IBF), every liquid pack is induction-sealed and
              batch-tested before dispatch. For transit leakage or seal damage,
              please share carton &amp; batch photos along with this Tax Invoice
              within 48 hours of delivery for replacement or GST credit note.
            </p>
            <p className="mt-1">
              <span className="italic font-semibold">Regd. office:</span>{" "}
              {sellerName}, {sellerAddress}
            </p>
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-dotted border-[#555555] pt-1.5 text-[10px] text-[#222222]">
            <span>Contact {sellerName} (IBF) • support@ibf.in</span>
            <span className="font-mono font-semibold">
              E. &amp; O.E. &nbsp;|&nbsp; page 1 of 1
            </span>
          </div>
        </article>
      </div>
    </div>
  );
}
