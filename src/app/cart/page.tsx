"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  Lock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
} from "lucide-react";
import { useCart } from "@/components/providers";
import { INDIAN_STATES, formatPaiseStrict } from "@/lib/core/format";
import { addressSchema, extractZodFieldErrors } from "@/lib/core/schemas";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface SavedAddress {
  id: string;
  label: string;
  type: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  stateName: string;
  stateCode: string;
  postalCode: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export default function CartCheckoutPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { summary, storeSettings, setItemQuantity, refreshCart, loading } =
    useCart();
  const razorpayEnabled = storeSettings?.razorpayEnabled ?? true;

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("27");
  const [postalCode, setPostalCode] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `idem_${Date.now()}_${Math.random().toString(36).slice(2)}`
  );
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [sandboxPayment, setSandboxPayment] = useState<{
    orderId: string;
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);

  useEffect(() => {
    void refreshCart(
      storeSettings && !storeSettings.razorpayEnabled
        ? storeSettings.stateCode
        : undefined
    );
  }, [refreshCart, storeSettings?.razorpayEnabled, storeSettings?.stateCode]);

  useEffect(() => {
    if (status === "authenticated" && razorpayEnabled) {
      fetch("/api/v1/addresses")
        .then((r) => r.json())
        .then((d: { addresses?: SavedAddress[] }) => {
          const list = d.addresses ?? [];
          setAddresses(list);
          if (list[0]) {
            setSelectedAddressId(list[0].id);
            void refreshCart(list[0].stateCode);
          }
        });
    }
  }, [status, refreshCart, razorpayEnabled]);

  function handleAddressChange(nextId: string) {
    setSelectedAddressId(nextId);
    setFieldErrors({});
    setCheckoutError(null);
    const found = addresses.find((a) => a.id === nextId);
    if (found) {
      void refreshCart(found.stateCode);
    } else {
      void refreshCart(stateCode);
    }
  }

  function handleStateChange(nextCode: string) {
    setStateCode(nextCode);
    if (selectedAddressId === "new") {
      void refreshCart(nextCode);
    }
  }

  async function verifyAndRedirect(payload: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    const res = await fetch("/api/v1/checkout/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { verified?: boolean; error?: string };
    if (!res.ok || !data.verified) {
      setCheckoutError(data.error || "Payment signature verification failed.");
      setProcessing(false);
      return;
    }
    await refreshCart();
    router.push(`/orders/${payload.orderId}/invoice`);
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!session) {
      router.push("/login?callbackUrl=/cart");
      return;
    }

    setCheckoutError(null);
    setFieldErrors({});

    let shippingPayload: Record<string, unknown>;
    if (!razorpayEnabled) {
      shippingPayload = {
        notes: notes || undefined,
      };
    } else if (selectedAddressId !== "new") {
      shippingPayload = {
        shippingAddressId: selectedAddressId,
        notes: notes || undefined,
      };
    } else {
      const parsedAddr = addressSchema.safeParse({
        label: "Checkout Shipping",
        type: "SHIPPING",
        fullName,
        phone,
        line1,
        city,
        stateCode,
        postalCode,
        country: "India",
      });
      if (!parsedAddr.success) {
        const { message, fieldErrors: fe } = extractZodFieldErrors(
          parsedAddr.error
        );
        setFieldErrors(fe);
        setCheckoutError(message);
        return;
      }
      shippingPayload = {
        shippingAddress: parsedAddr.data,
        notes: notes || undefined,
      };
    }

    setProcessing(true);

    try {
      const res = await fetch("/api/v1/checkout/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(shippingPayload),
      });

      const data = (await res.json()) as {
        error?: string;
        fieldErrors?: Record<string, string>;
        paymentMode?: string;
        order?: { id: string; orderNumber: string };
        razorpay?: {
          orderId: string;
          amountPaise: number;
          currency: string;
          keyId: string;
          testMode: boolean;
        };
      };

      if (!res.ok || !data.order) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setCheckoutError(data.error || "Unable to initiate checkout");
        setProcessing(false);
        return;
      }

      if (data.paymentMode === "STORE_PICKUP" || !data.razorpay) {
        await refreshCart();
        router.push(`/orders/${data.order.id}/slip`);
        return;
      }

      if (data.razorpay.testMode) {
        setSandboxPayment({
          orderId: data.order.id,
          orderNumber: data.order.orderNumber,
          razorpayOrderId: data.razorpay.orderId,
          amountPaise: data.razorpay.amountPaise,
        });
        setProcessing(false);
        return;
      }

      await new Promise<void>((resolve, reject) => {
        if (window.Razorpay) return resolve();
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Failed to load Razorpay SDK"));
        document.body.appendChild(script);
      });

      const rzp = new window.Razorpay!({
        key: data.razorpay.keyId,
        amount: data.razorpay.amountPaise,
        currency: data.razorpay.currency,
        name: "Ilentine Beltin Filtec (IBF)",
        description: `Order ${data.order.orderNumber}`,
        order_id: data.razorpay.orderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          await verifyAndRedirect({
            orderId: data.order!.id,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
        },
        modal: {
          ondismiss: () => setProcessing(false),
        },
        theme: { color: "#1A1A1A" },
      });
      rzp.open();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Checkout failed unexpectedly"
      );
      setProcessing(false);
    }
  }

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E0D8] pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#2B4C3F]">
              Unified B2C &amp; B2B Supply Bag
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-[#1A1A1A]">
              Bag &amp; GST Checkout
            </h1>
          </div>
          {summary && (
            <Badge
              variant={
                summary.pricingMode === "B2B_WHOLESALE" ? "forest" : "stone"
              }
            >
              {summary.pricingMode === "B2B_WHOLESALE"
                ? "B2B Tiered Wholesale Active"
                : "B2C Retail Pricing"}
            </Badge>
          )}
        </div>

        {!summary || summary.lines.length === 0 ? (
          <div className="py-20 text-center">
            <h2 className="text-xl font-bold text-[#1A1A1A]">
              Your supply bag is empty
            </h2>
            <p className="mt-1 text-sm text-[#5C6460]">
              Add 1L, 5L, 10L, or 20L cloth wash and dishwash packs to calculate
              GST and checkout.
            </p>
            <Link href="/products">
              <Button className="mt-5">Browse IBF Liquids</Button>
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left: Line Items + Address */}
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-4">
                {summary.lines.map((line) => (
                  <div
                    key={line.variantId}
                    className="flex flex-col gap-4 rounded-sm border border-[#E2E0D8] bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <img
                      src={
                        line.imageUrl ||
                        "/images/products/real/pink-5l-1.jpg"
                      }
                      alt={line.productTitle}
                      className="h-24 w-20 shrink-0 rounded-sm border border-[#E2E0D8] bg-white object-contain p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/products/${line.productSlug}`}
                            className="text-base font-bold text-[#1A1A1A] hover:text-[#2B4C3F] break-words"
                          >
                            {line.productTitle}
                          </Link>
                          <p className="text-xs text-[#5C6460]">
                            {line.variantLabel} •{" "}
                            <span className="font-mono">{line.sku}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void setItemQuantity(line.variantId, 0)}
                          className="shrink-0 p-1 text-[#5C6460] hover:text-[#C85A32] cursor-pointer"
                          aria-label={`Remove ${line.productTitle}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold tabular-nums">
                          {formatPaiseStrict(line.effectiveUnitPricePaise)} / pack
                        </span>
                        <Badge variant="stone" className="text-[10px]">
                          {line.appliedTierLabel}
                        </Badge>
                        <span className="font-mono text-[11px] text-[#5C6460]">
                          GST {line.gst.gstRatePercent}%
                        </span>
                      </div>

                      {!line.retailLimitMet && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-sm bg-[#C85A32]/10 px-2.5 py-1.5 text-xs font-medium text-[#C85A32]">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 flex-1">
                            Retail limit is {line.effectiveRetailMaxQty} packs for
                            this item.
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void setItemQuantity(
                                line.variantId,
                                line.effectiveRetailMaxQty
                              )
                            }
                            className="ml-auto shrink-0 underline font-bold cursor-pointer"
                          >
                            Set to {line.effectiveRetailMaxQty}
                          </button>
                        </div>
                      )}

                      {summary.pricingMode === "B2B_WHOLESALE" &&
                        !line.isWholesalePrice &&
                        line.effectiveMoq > 1 && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-sm bg-[#F3F1EA] px-2.5 py-1.5 text-xs text-[#5C6460]">
                            <span className="min-w-0 flex-1">
                              Retail rate active. Order {line.effectiveMoq}+ packs
                              to unlock wholesale tiers.
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void setItemQuantity(
                                  line.variantId,
                                  line.effectiveMoq
                                )
                              }
                              className="font-semibold text-[#2B4C3F] underline cursor-pointer shrink-0"
                            >
                              Set {line.effectiveMoq}
                            </button>
                          </div>
                        )}

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-sm border border-[#E2E0D8]">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              void setItemQuantity(
                                line.variantId,
                                Math.max(0, line.quantity - 1)
                              )
                            }
                            className="px-2.5 py-1 hover:bg-[#F3F1EA] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-3 font-mono text-xs font-bold tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={
                              loading ||
                              line.quantity >=
                                (summary.pricingMode === "B2C_RETAIL"
                                  ? Math.min(
                                      line.availableStock,
                                      line.effectiveRetailMaxQty
                                    )
                                  : line.availableStock)
                            }
                            onClick={() =>
                              void setItemQuantity(
                                line.variantId,
                                line.quantity + 1
                              )
                            }
                            className="px-2.5 py-1 hover:bg-[#F3F1EA] disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="font-mono text-sm font-bold tabular-nums">
                          {formatPaiseStrict(line.lineSubtotalPaise)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Shipping Address Form */}
              <form
                id="checkout-form"
                noValidate
                onSubmit={handleCheckout}
                className="rounded-sm border border-[#E2E0D8] bg-white p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#1A1A1A]">
                    {razorpayEnabled ? (
                      <>
                        <MapPin className="h-4 w-4 text-[#2B4C3F]" />
                        Delivery Destination (Determines CGST/SGST vs. IGST)
                      </>
                    ) : (
                      <>
                        <Store className="h-4 w-4 text-[#2B4C3F]" />
                        Store Pickup &amp; Pay at Counter
                      </>
                    )}
                  </h2>
                  {!session && (
                    <Link
                      href="/login?callbackUrl=/cart"
                      className="text-xs font-bold text-[#2B4C3F] underline"
                    >
                      Sign in to checkout →
                    </Link>
                  )}
                </div>

                {!razorpayEnabled ? (
                  <div className="rounded-sm border border-[#2B4C3F]/30 bg-[#F3F1EA] p-4 space-y-2 text-xs">
                    <p className="font-bold text-[#2B4C3F]">
                      No delivery address required — collect your order in store
                    </p>
                    <p className="text-[#1A1A1A] leading-relaxed">
                      Place your order now to generate a unique{" "}
                      <strong>Order ID</strong> and raw pickup slip. Visit the
                      IBF store below within{" "}
                      <strong>
                        {storeSettings?.pickupWindowDays ?? 7} days
                      </strong>{" "}
                      to pay at the counter and collect your products:
                    </p>
                    <div className="rounded-sm border border-[#E2E0D8] bg-white p-3">
                      {storeSettings ? (
                        <>
                          <p className="font-bold text-[#1A1A1A]">
                            {storeSettings.legalName}
                          </p>
                          <p className="mt-0.5 text-[#5C6460]">
                            {storeSettings.address || "Shop address configured in Store Settings"}
                          </p>
                        </>
                      ) : (
                        <p className="text-[#5C6460]">
                          Loading store pickup details...
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                {addresses.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {addresses.map((addr) => (
                      <label
                        key={addr.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-sm border p-3 text-xs ${
                          selectedAddressId === addr.id
                            ? "border-[#1A1A1A] bg-[#F3F1EA]"
                            : "border-[#E2E0D8]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="addressId"
                          checked={selectedAddressId === addr.id}
                          onChange={() => handleAddressChange(addr.id)}
                          className="mt-0.5 accent-[#1A1A1A]"
                        />
                        <div>
                          <div className="font-bold text-[#1A1A1A]">
                            {addr.label} ({addr.stateCode})
                          </div>
                          <div className="text-[#5C6460]">
                            {addr.line1}, {addr.city}, {addr.stateName} -{" "}
                            {addr.postalCode}
                          </div>
                        </div>
                      </label>
                    ))}
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-sm border p-3 text-xs font-semibold ${
                        selectedAddressId === "new"
                          ? "border-[#1A1A1A] bg-[#F3F1EA]"
                          : "border-[#E2E0D8]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="addressId"
                        checked={selectedAddressId === "new"}
                        onChange={() => handleAddressChange("new")}
                        className="accent-[#1A1A1A]"
                      />
                      + Ship to a different address
                    </label>
                  </div>
                )}

                {selectedAddressId === "new" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
                    <FormField
                      label="Recipient Name"
                      required
                      error={fieldErrors.fullName}
                    >
                      <Input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Maya Kulkarni"
                        className={inputErrorClass(Boolean(fieldErrors.fullName))}
                      />
                    </FormField>

                    <FormField
                      label="10-Digit Mobile"
                      required
                      error={fieldErrors.phone}
                    >
                      <Input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="9811144556"
                        className={inputErrorClass(Boolean(fieldErrors.phone))}
                      />
                    </FormField>

                    <FormField
                      label="Street Address"
                      required
                      error={fieldErrors.line1}
                      className="sm:col-span-2"
                    >
                      <Input
                        value={line1}
                        onChange={(e) => setLine1(e.target.value)}
                        placeholder="Plot 14, Industrial Estate"
                        className={inputErrorClass(Boolean(fieldErrors.line1))}
                      />
                    </FormField>

                    <FormField
                      label="City"
                      required
                      error={fieldErrors.city}
                    >
                      <Input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Pune"
                        className={inputErrorClass(Boolean(fieldErrors.city))}
                      />
                    </FormField>

                    <FormField
                      label="State"
                      required
                      error={fieldErrors.stateCode}
                    >
                      <select
                        value={stateCode}
                        onChange={(e) => handleStateChange(e.target.value)}
                        className="flex h-10 w-full rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm"
                      >
                        {Object.entries(INDIAN_STATES).map(([code, name]) => (
                          <option key={code} value={code}>
                            {name} ({code})
                          </option>
                        ))}
                      </select>
                    </FormField>

                    <FormField
                      label="6-Digit PIN Code"
                      required
                      error={fieldErrors.postalCode}
                    >
                      <Input
                        maxLength={6}
                        value={postalCode}
                        onChange={(e) =>
                          setPostalCode(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="411004"
                        className={`font-mono ${inputErrorClass(
                          Boolean(fieldErrors.postalCode)
                        )}`}
                      />
                    </FormField>
                  </div>
                )}
                  </>
                )}

                <FormField
                  label="Dispatch / PO Reference Note (Optional)"
                  error={fieldErrors.notes}
                >
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="PO-2026-114 or unloading dock timing"
                  />
                </FormField>
              </form>
            </div>

            {/* Right: Server-Verified GST Summary */}
            <div className="lg:col-span-5">
              <div className="sticky top-24 rounded-sm border border-[#E2E0D8] bg-white p-4 sm:p-6 space-y-5">
                <h2 className="text-lg font-bold text-[#1A1A1A]">
                  Server-Verified Order Summary
                </h2>

                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between text-[#5C6460]">
                    <span>Taxable Subtotal</span>
                    <span className="font-mono tabular-nums text-[#1A1A1A]">
                      {formatPaiseStrict(summary.subtotalPaise)}
                    </span>
                  </div>
                  {summary.totalSavingsPaise > 0 && (
                    <div className="flex justify-between font-medium text-[#2B4C3F]">
                      <span>Wholesale Tier Discount</span>
                      <span className="font-mono tabular-nums">
                        -{formatPaiseStrict(summary.totalSavingsPaise)}
                      </span>
                    </div>
                  )}

                  <div className="border-t border-[#E2E0D8] pt-2.5 space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#5C6460]">
                      <span>
                        GST Supply Type (IBF {summary.sellerStateCode} → Buyer{" "}
                        {summary.buyerStateCode})
                      </span>
                      <span className="font-mono font-semibold text-[#1A1A1A]">
                        {summary.taxType === "INTRA_STATE"
                          ? "Intra-State"
                          : "Inter-State"}
                      </span>
                    </div>

                    {summary.taxType === "INTRA_STATE" ? (
                      <>
                        <div className="flex justify-between text-[#5C6460]">
                          <span>CGST</span>
                          <span className="font-mono tabular-nums text-[#1A1A1A]">
                            {formatPaiseStrict(summary.cgstTotalPaise)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#5C6460]">
                          <span>SGST</span>
                          <span className="font-mono tabular-nums text-[#1A1A1A]">
                            {formatPaiseStrict(summary.sgstTotalPaise)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between text-[#5C6460]">
                        <span>IGST</span>
                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                          {formatPaiseStrict(summary.igstTotalPaise)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between border-t border-[#E2E0D8] pt-3 text-lg font-extrabold text-[#1A1A1A]">
                    <span>Grand Total (INR)</span>
                    <span className="font-mono tabular-nums">
                      {formatPaiseStrict(summary.grandTotalPaise)}
                    </span>
                  </div>
                </div>

                {!summary.canCheckout && (
                  <div className="rounded-sm border border-[#C85A32]/30 bg-[#C85A32]/10 p-3 text-xs text-[#C85A32] space-y-1">
                    {summary.blockingReasons.map((reason, idx) => (
                      <p key={idx}>• {reason}</p>
                    ))}
                  </div>
                )}

                {checkoutError && (
                  <div className="rounded-sm bg-[#C85A32]/10 p-3 text-xs font-semibold text-[#C85A32]">
                    {checkoutError}
                  </div>
                )}

                {sandboxPayment ? (
                  <div className="rounded-sm border border-[#2B4C3F] bg-[#2B4C3F]/8 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#2B4C3F]">
                      <ShieldCheck className="h-4 w-4" />
                      Razorpay Sandbox Ready ({sandboxPayment.orderNumber})
                    </div>
                    <p className="text-xs text-[#5C6460]">
                      Stock is atomically locked for 15 minutes under{" "}
                      <span className="font-mono">
                        {sandboxPayment.razorpayOrderId}
                      </span>
                      . Complete test payment verification to confirm your order
                      and generate the GST invoice.
                    </p>
                    <Button
                      type="button"
                      variant="forest"
                      className="w-full"
                      onClick={() =>
                        void verifyAndRedirect({
                          orderId: sandboxPayment.orderId,
                          razorpayOrderId: sandboxPayment.razorpayOrderId,
                          razorpayPaymentId: `pay_dev_${Date.now()}`,
                          razorpaySignature: "DEV_TEST_SIGNATURE",
                        })
                      }
                    >
                      Confirm Sandbox Payment (
                      {formatPaiseStrict(sandboxPayment.amountPaise)})
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="submit"
                    form="checkout-form"
                    size="lg"
                    className="w-full"
                    disabled={!summary.canCheckout || processing}
                  >
                    {razorpayEnabled ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <Store className="h-4 w-4" />
                    )}
                    {!session
                      ? "Sign In to Checkout"
                      : processing
                        ? razorpayEnabled
                          ? "Locking Stock & Initializing Razorpay..."
                          : "Generating Pickup Order ID..."
                        : razorpayEnabled
                          ? `Pay ${formatPaiseStrict(
                              summary.grandTotalPaise
                            )} via Razorpay`
                          : `Place Store Pickup Order (${formatPaiseStrict(
                              summary.grandTotalPaise
                            )})`}
                  </Button>
                )}

                <p className="text-[11px] text-[#5C6460]">
                  {razorpayEnabled
                    ? "Includes GST tax invoice generated upon payment confirmation."
                    : "Final GST tax invoice unlocks after you pay & collect at the IBF store within 7 days."}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </StorefrontShell>
  );
}
