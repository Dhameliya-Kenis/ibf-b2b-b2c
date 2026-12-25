"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, FileText, ReceiptText, Search, ShieldCheck, Store } from "lucide-react";
import { formatPaiseStrict } from "@/lib/core/format";
import {
  adminOrderUpdateSchema,
  extractZodFieldErrors,
} from "@/lib/core/schemas";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface AdminOrder {
  id: string;
  orderNumber: string;
  pricingMode: string;
  paymentMode: string;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: "UNFULFILLED" | "PACKED" | "SHIPPED" | "DELIVERED";
  webhookVerified: boolean;
  razorpaySignatureVerified: boolean;
  grandTotalPaise: number;
  buyerCompanyName: string | null;
  buyerGstin: string | null;
  trackingNumber: string | null;
  carrierName: string | null;
  expiresAt: string | null;
  createdAt: string;
  user: { name: string; email: string };
  items: Array<{
    id: string;
    productTitle: string;
    sku: string;
    quantity: number;
  }>;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        fulfillmentStatus: AdminOrder["fulfillmentStatus"];
        carrierName: string;
        trackingNumber: string;
      }
    >
  >({});
  const [rowErrors, setRowErrors] = useState<
    Record<string, { message: string; fieldErrors: Record<string, string> }>
  >({});
  const [savedOrderId, setSavedOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/orders", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { orders: AdminOrder[] };
      setOrders(data.orders);
      const next: typeof drafts = {};
      for (const o of data.orders) {
        next[o.id] = {
          fulfillmentStatus: o.fulfillmentStatus,
          carrierName: o.carrierName || "",
          trackingNumber: o.trackingNumber || "",
        };
      }
      setDrafts(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function saveOrder(orderId: string) {
    const d = drafts[orderId];
    if (!d) return;

    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[orderId];
      return copy;
    });

    const parsed = adminOrderUpdateSchema.safeParse({
      fulfillmentStatus: d.fulfillmentStatus,
      carrierName: d.carrierName || null,
      trackingNumber: d.trackingNumber || null,
    });

    if (!parsed.success) {
      const { message, fieldErrors } = extractZodFieldErrors(parsed.error);
      setRowErrors((prev) => ({
        ...prev,
        [orderId]: { message, fieldErrors },
      }));
      return;
    }

    const res = await fetch(`/api/v1/admin/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });

    if (!res.ok) {
      const err = (await res.json()) as {
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      setRowErrors((prev) => ({
        ...prev,
        [orderId]: {
          message: err.error || "Update failed",
          fieldErrors: err.fieldErrors || {},
        },
      }));
      return;
    }

    setSavedOrderId(orderId);
    setTimeout(() => setSavedOrderId(null), 2000);
    await loadOrders();
  }

  async function markOrderAsPaid(orderId: string) {
    setMarkingPaidId(orderId);
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[orderId];
      return copy;
    });
    try {
      const res = await fetch(`/api/v1/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_PAID" }),
      });
      if (!res.ok) {
        const err = (await res.json()) as {
          error?: string;
          fieldErrors?: Record<string, string>;
        };
        setRowErrors((prev) => ({
          ...prev,
          [orderId]: {
            message: err.error || "Could not mark order as paid",
            fieldErrors: err.fieldErrors || {},
          },
        }));
        await loadOrders();
        return;
      }
      setSavedOrderId(orderId);
      setTimeout(() => setSavedOrderId(null), 2500);
      await loadOrders();
    } finally {
      setMarkingPaidId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredOrders = normalizedQuery
    ? orders.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(normalizedQuery) ||
          o.user.name.toLowerCase().includes(normalizedQuery) ||
          o.user.email.toLowerCase().includes(normalizedQuery) ||
          (o.buyerCompanyName || "").toLowerCase().includes(normalizedQuery) ||
          (o.buyerGstin || "").toLowerCase().includes(normalizedQuery)
      )
    : orders;

  return (
    <AdminShell
      title="Orders & GST Fulfillment"
      subtitle="Confirm store pickup Order IDs to mark paid & deduct inventory, monitor Razorpay verification, and issue GST tax invoices."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E2E0D8] bg-white p-3.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#5C6460]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Order ID (e.g. IBF-2026-...), buyer name, email, or GSTIN..."
              className="pl-9 text-xs"
            />
          </div>
          <span className="font-mono text-xs text-[#5C6460]">
            Showing {filteredOrders.length} of {orders.length} orders
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-[#5C6460]">Loading orders...</p>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-sm border border-[#E2E0D8] bg-white p-8 text-center text-sm text-[#5C6460]">
            No matching orders found.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const d = drafts[order.id] ?? {
              fulfillmentStatus: order.fulfillmentStatus,
              carrierName: order.carrierName || "",
              trackingNumber: order.trackingNumber || "",
            };
            const rowErr = rowErrors[order.id];
            const isPaid =
              order.paymentStatus === "CAPTURED" || order.status === "PAID";
            const isDiscarded = order.status === "DISCARDED";
            const isStorePickup = order.paymentMode === "STORE_PICKUP";

            return (
              <div
                key={order.id}
                className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold">
                        {order.orderNumber}
                      </span>
                      <Badge
                        variant={
                          order.pricingMode === "B2B_WHOLESALE"
                            ? "forest"
                            : "stone"
                        }
                      >
                        {order.pricingMode}
                      </Badge>
                      {isStorePickup && (
                        <Badge variant="stone" className="gap-1">
                          <Store className="h-3 w-3" />
                          Store Pickup
                        </Badge>
                      )}
                      <Badge
                        variant={
                          isPaid
                            ? "forest"
                            : isDiscarded
                              ? "stone"
                              : "terracotta"
                        }
                      >
                        {isDiscarded ? "DISCARDED (7D EXPIRED)" : order.paymentStatus}
                      </Badge>
                      {(order.webhookVerified ||
                        order.razorpaySignatureVerified) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2B4C3F]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {order.webhookVerified
                            ? "Webhook Verified"
                            : "Signature Verified"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#5C6460]">
                      Buyer:{" "}
                      <strong>
                        {order.buyerCompanyName || order.user.name}
                      </strong>{" "}
                      ({order.user.email})
                      {order.buyerGstin && (
                        <span className="ml-2 font-mono">
                          GSTIN: {order.buyerGstin}
                        </span>
                      )}
                      {isStorePickup && !isPaid && !isDiscarded && order.expiresAt && (
                        <span className="ml-2 font-semibold text-[#C85A32]">
                          • Pickup deadline:{" "}
                          {new Date(order.expiresAt).toLocaleDateString("en-IN", {
                            dateStyle: "medium",
                          })}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-extrabold tabular-nums mr-1">
                      {formatPaiseStrict(order.grandTotalPaise)}
                    </span>
                    {!isPaid && !isDiscarded && (
                      <Button
                        size="sm"
                        variant="forest"
                        disabled={markingPaidId === order.id}
                        onClick={() => void markOrderAsPaid(order.id)}
                        className="gap-1.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {markingPaidId === order.id
                          ? "Updating Stock..."
                          : "Mark as Paid"}
                      </Button>
                    )}
                    {isStorePickup && !isDiscarded && (
                      <Link href={`/orders/${order.id}/slip`}>
                        <Button variant="outline" size="sm" className="gap-1.5">
                          <ReceiptText className="h-3.5 w-3.5" />
                          Pickup Slip
                        </Button>
                      </Link>
                    )}
                    <Link href={`/orders/${order.id}/invoice`}>
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <FileText className="h-3.5 w-3.5" />
                        GST Invoice
                      </Button>
                    </Link>
                  </div>
                </div>

                <div className="text-xs text-[#5C6460]">
                  {order.items
                    .map((i) => `${i.productTitle} (${i.sku}) × ${i.quantity}`)
                    .join(" • ")}
                </div>

                {!isDiscarded && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <select
                    value={d.fulfillmentStatus}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [order.id]: {
                          ...d,
                          fulfillmentStatus: e.target
                            .value as AdminOrder["fulfillmentStatus"],
                        },
                      }))
                    }
                    className="h-9 rounded-sm border border-[#E2E0D8] bg-white px-2.5 text-xs font-semibold"
                  >
                    <option value="UNFULFILLED">UNFULFILLED</option>
                    <option value="PACKED">PACKED</option>
                    <option value="SHIPPED">SHIPPED</option>
                    <option value="DELIVERED">DELIVERED</option>
                  </select>
                  <Input
                    value={d.carrierName}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [order.id]: { ...d, carrierName: e.target.value },
                      }))
                    }
                    placeholder="Carrier (e.g. Safexpress)"
                    className={`h-9 w-44 text-xs ${inputErrorClass(
                      Boolean(rowErr?.fieldErrors.carrierName)
                    )}`}
                  />
                  <Input
                    value={d.trackingNumber}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [order.id]: { ...d, trackingNumber: e.target.value },
                      }))
                    }
                    placeholder="Tracking / AWB Number"
                    className={`h-9 w-52 font-mono text-xs ${inputErrorClass(
                      Boolean(rowErr?.fieldErrors.trackingNumber)
                    )}`}
                  />
                  <Button
                    size="sm"
                    variant="forest"
                    onClick={() => void saveOrder(order.id)}
                    className="h-9 gap-1"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Update Tracking
                  </Button>
                  {savedOrderId === order.id && (
                    <span className="text-xs font-semibold text-[#2B4C3F]">
                      Saved!
                    </span>
                  )}
                </div>
                )}

                {rowErr && (
                  <p className="text-xs font-semibold text-[#C85A32]">
                    {rowErr.message}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </AdminShell>
  );
}
