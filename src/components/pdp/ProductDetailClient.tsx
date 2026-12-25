"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Minus,
  Plus,
  ShieldCheck,
  ZoomIn,
} from "lucide-react";
import { useCart } from "@/components/providers";
import { formatPaise } from "@/lib/core/format";
import {
  evaluateQuantityPolicy,
  getVariantTierSchedule,
  isWholesaleEligible,
  resolveEffectiveUnitPricePaise,
} from "@/lib/core/pricing";
import { extractZodFieldErrors, quoteInquirySchema } from "@/lib/core/schemas";
import type { B2BApprovalStatus, PricingTier, UserRole } from "@/lib/core/types";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface PdpVariant {
  id: string;
  sku: string;
  size: string | null;
  color: string | null;
  packSize: string | null;
  availableStock: number;
  b2cPriceOverridePaise: number | null;
  b2bPriceOverridePaise: number | null;
  retailMaxQtyOverride: number | null;
  moqOverride: number | null;
}

interface PdpProduct {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string;
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  gstRatePercent: number;
  retailMaxQty: number;
  moq: number;
  hsnCode: string | null;
  sustainabilityNote: string | null;
  materialsSpec: string | null;
  careSpec: string | null;
  originSpec: string | null;
  category: { name: string; slug: string };
  images: Array<{ id: string; url: string; altText: string; isPrimary: boolean }>;
  variants: PdpVariant[];
  b2bTiers: PricingTier[];
}

export function ProductDetailClient({
  product,
  userRole,
  b2bStatus,
  userEmail,
  userCompany,
}: {
  product: PdpProduct;
  userRole: UserRole;
  b2bStatus: B2BApprovalStatus;
  userEmail?: string | null;
  userCompany?: string | null;
}) {
  const { addToCart, loading } = useCart();
  const isB2BAccount = userRole === "BUSINESS_B2B" || userRole === "ADMIN";
  const isApprovedB2B = isWholesaleEligible(userRole, b2bStatus);

  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(
    null
  );
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants[1]?.id || product.variants[0]?.id || ""
  );
  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0]!;

  const effectiveMoq = Math.max(1, selectedVariant.moqOverride ?? product.moq);
  const effectiveRetailMaxQty = Math.max(
    1,
    selectedVariant.retailMaxQtyOverride ?? product.retailMaxQty
  );

  const [quantity, setQuantity] = useState<number>(
    isApprovedB2B ? effectiveMoq : 1
  );
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);

  // Bulk Quote Modal state (B2B-only, pre-filled for 1-click inquiry)
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteCompany, setQuoteCompany] = useState(userCompany || "");
  const [quoteEmail, setQuoteEmail] = useState(userEmail || "");
  const [quotePhone, setQuotePhone] = useState("");
  const [quoteQty, setQuoteQty] = useState(Math.max(25, effectiveMoq * 5));
  const [quoteTargetPrice, setQuoteTargetPrice] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [quoteFieldErrors, setQuoteFieldErrors] = useState<
    Record<string, string>
  >({});
  const [quoteResult, setQuoteResult] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);

  const pricing = useMemo(
    () =>
      resolveEffectiveUnitPricePaise({
        role: userRole,
        b2bStatus,
        quantity,
        b2cPricePaise: product.b2cPricePaise,
        b2bBasePricePaise: product.b2bBasePricePaise,
        variantB2cPriceOverridePaise: selectedVariant.b2cPriceOverridePaise,
        variantB2bPriceOverridePaise: selectedVariant.b2bPriceOverridePaise,
        productMoq: product.moq,
        variantMoq: selectedVariant.moqOverride,
        tiers: product.b2bTiers,
      }),
    [userRole, b2bStatus, quantity, product, selectedVariant]
  );

  const variantTierSchedule = useMemo(
    () =>
      getVariantTierSchedule({
        b2cPricePaise: product.b2cPricePaise,
        b2bBasePricePaise: product.b2bBasePricePaise,
        variantB2cPriceOverridePaise: selectedVariant.b2cPriceOverridePaise,
        variantB2bPriceOverridePaise: selectedVariant.b2bPriceOverridePaise,
        tiers: product.b2bTiers,
      }),
    [product, selectedVariant]
  );

  const qtyPolicy = useMemo(
    () =>
      evaluateQuantityPolicy({
        role: userRole,
        b2bStatus,
        quantity,
        productMoq: product.moq,
        variantMoq: selectedVariant.moqOverride,
        productRetailMaxQty: product.retailMaxQty,
        variantRetailMaxQty: selectedVariant.retailMaxQtyOverride,
      }),
    [
      userRole,
      b2bStatus,
      quantity,
      product.moq,
      product.retailMaxQty,
      selectedVariant.moqOverride,
      selectedVariant.retailMaxQtyOverride,
    ]
  );

  const maxOrderQty = isApprovedB2B
    ? Math.max(1, selectedVariant.availableStock)
    : Math.max(1, Math.min(selectedVariant.availableStock, effectiveRetailMaxQty));

  const activeImage =
    product.images[activeImgIndex] ??
    product.images[0] ?? {
      url: "/images/products/real/pink-5l-1.jpg",
      altText: product.title,
    };

  async function handleAddToBag() {
    setCartFeedback(null);
    if (!Number.isInteger(quantity) || quantity < 1) {
      setCartFeedback("Quantity must be at least 1 pack.");
      return;
    }
    if (quantity > selectedVariant.availableStock) {
      setCartFeedback(
        `Only ${selectedVariant.availableStock} packs available for ${selectedVariant.sku}.`
      );
      return;
    }
    if (!isApprovedB2B && quantity > effectiveRetailMaxQty) {
      setCartFeedback(
        `Retail accounts can order up to ${effectiveRetailMaxQty} packs of this size.`
      );
      return;
    }
    const res = await addToCart(selectedVariant.id, quantity, {
      productId: product.id,
      productSlug: product.slug,
      productTitle: product.title,
      variantLabel:
        selectedVariant.packSize || selectedVariant.size || selectedVariant.sku,
      sku: selectedVariant.sku,
      imageUrl: product.images[0]?.url ?? null,
      unitPricePaise: pricing.effectiveUnitPricePaise,
      availableStock: selectedVariant.availableStock,
    });
    if (!res.ok) {
      if (!res.requiresAuth) {
        setCartFeedback(res.error || "Could not add to bag");
      }
      return;
    }
  }

  async function handleQuoteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQuoteError(null);
    setQuoteFieldErrors({});
    setQuoteResult(null);

    const payload = {
      productId: product.id,
      variantId: selectedVariant.id,
      requestedQty: Number(quoteQty),
      targetPriceInr: quoteTargetPrice ? Number(quoteTargetPrice) : null,
      companyName: quoteCompany,
      contactEmail: quoteEmail,
      contactPhone: quotePhone || undefined,
      notes: quoteNotes || undefined,
    };

    const parsed = quoteInquirySchema.safeParse(payload);
    if (!parsed.success) {
      const { message, fieldErrors } = extractZodFieldErrors(parsed.error);
      setQuoteFieldErrors(fieldErrors);
      setQuoteError(message);
      return;
    }

    setQuoteSubmitting(true);
    try {
      const res = await fetch("/api/v1/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as {
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok) {
        if (data.fieldErrors) setQuoteFieldErrors(data.fieldErrors);
        setQuoteError(data.error || "Failed to submit quote inquiry");
      } else {
        setQuoteResult(
          "Inquiry received by Ilentine Beltin Filtec (IBF). Our wholesale desk will respond with freight & bulk tier pricing."
        );
      }
    } finally {
      setQuoteSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10 sm:px-6 lg:px-8">
      <nav className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6460]">
        <Link href="/" className="hover:text-[#1A1A1A]">
          Home
        </Link>
        <span>/</span>
        <Link
          href={`/products?category=${product.category.slug}`}
          className="hover:text-[#1A1A1A]"
        >
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="font-semibold text-[#1A1A1A]">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:gap-12 lg:grid-cols-12">
        {/* Left: Amazon / Flipkart Style Multi-Image Gallery */}
        <div className="lg:col-span-7">
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            {product.images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1 sm:w-20 sm:shrink-0 sm:flex-col sm:overflow-y-auto sm:max-h-[540px] sm:pb-0">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id ?? idx}
                    type="button"
                    onMouseEnter={() => setActiveImgIndex(idx)}
                    onClick={() => setActiveImgIndex(idx)}
                    className={`h-20 w-16 shrink-0 sm:h-20 sm:w-full overflow-hidden rounded-sm border bg-white p-1 transition cursor-pointer ${
                      idx === activeImgIndex
                        ? "border-[#D93855] ring-2 ring-[#D93855]/30"
                        : "border-[#E2E0D8] opacity-75 hover:opacity-100 hover:border-[#1A1A1A]"
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.altText || `${product.title} view ${idx + 1}`}
                      className="h-full w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}

            <div
              className="group relative flex-1 aspect-[4/5] overflow-hidden rounded-sm border border-[#E2E0D8] bg-white flex items-center justify-center"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                setZoomOrigin({ x, y });
              }}
              onMouseLeave={() => setZoomOrigin(null)}
            >
              <img
                src={activeImage.url}
                alt={activeImage.altText || product.title}
                onClick={() => setLightboxOpen(true)}
                style={
                  zoomOrigin
                    ? {
                        transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        transform: "scale(1.65)",
                      }
                    : undefined
                }
                className="h-full w-full object-contain p-4 transition-transform duration-200 cursor-zoom-in"
              />

              {product.images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous product image"
                    onClick={() =>
                      setActiveImgIndex(
                        (prev) =>
                          (prev - 1 + product.images.length) %
                          product.images.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E2E0D8] bg-white/90 p-2 text-[#1A1A1A] shadow-sm hover:bg-white cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next product image"
                    onClick={() =>
                      setActiveImgIndex(
                        (prev) => (prev + 1) % product.images.length
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E2E0D8] bg-white/90 p-2 text-[#1A1A1A] shadow-sm hover:bg-white cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute bottom-3 left-3 rounded-sm bg-[#1A1A1A]/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {activeImgIndex + 1} / {product.images.length}
                  </span>
                </>
              )}

              <button
                type="button"
                aria-label="Zoom image"
                onClick={() => setLightboxOpen(true)}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-sm border border-[#E2E0D8] bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#1A1A1A] shadow-sm hover:bg-white cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                View Full
              </button>
            </div>
          </div>

          <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
            <DialogContent className="max-w-3xl bg-white">
              <DialogTitle>{product.title}</DialogTitle>
              <div className="relative flex h-[60vh] items-center justify-center rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] p-4">
                <img
                  src={activeImage.url}
                  alt={activeImage.altText || product.title}
                  className="max-h-full max-w-full object-contain"
                />
                {product.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIndex(
                          (prev) =>
                            (prev - 1 + product.images.length) %
                            product.images.length
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E2E0D8] bg-white p-2 shadow cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIndex(
                          (prev) => (prev + 1) % product.images.length
                        )
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E2E0D8] bg-white p-2 shadow cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>
              {product.images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pt-2">
                  {product.images.map((img, idx) => (
                    <button
                      key={img.id ?? idx}
                      type="button"
                      onClick={() => setActiveImgIndex(idx)}
                      className={`h-16 w-14 shrink-0 rounded-sm border bg-white p-1 cursor-pointer ${
                        idx === activeImgIndex
                          ? "border-[#D93855] ring-2 ring-[#D93855]/30"
                          : "border-[#E2E0D8] opacity-75"
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.altText}
                        className="h-full w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>

        {/* Right: Pack Selector & Tier Panel */}
        <div className="lg:col-span-5 space-y-5 sm:space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold text-[#1A1A1A] sm:text-3xl">
              {product.title}
            </h1>
            {product.subtitle && (
              <p className="mt-1.5 text-sm text-[#5C6460]">{product.subtitle}</p>
            )}

            <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-[#E2E0D8] py-3.5 sm:py-4">
              <span className="font-mono text-2xl font-bold tabular-nums text-[#1A1A1A]">
                {formatPaise(pricing.effectiveUnitPricePaise)}
              </span>
              <span className="text-xs text-[#5C6460]">
                / {selectedVariant.packSize || selectedVariant.size || "pack"} •{" "}
                +{product.gstRatePercent}% GST
              </span>
              {pricing.isWholesalePrice && (
                <span className="ml-auto font-mono text-sm text-[#5C6460] line-through tabular-nums">
                  {formatPaise(pricing.retailUnitPricePaise)}
                </span>
              )}
            </div>
          </div>

          {/* Pack Size / Variant Selector */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="font-bold uppercase tracking-wider text-[#1A1A1A]">
                Select Pack Size / Volume
              </span>
              <span className="font-mono text-[11px] sm:text-xs text-[#5C6460]">
                SKU: {selectedVariant.sku} •{" "}
                {selectedVariant.availableStock > 0
                  ? `${selectedVariant.availableStock} packs in stock`
                  : "Out of stock"}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {product.variants.map((v) => {
                const label =
                  v.packSize ||
                  [v.size, v.color].filter(Boolean).join(" • ") ||
                  v.sku;
                const variantPrice = isApprovedB2B
                  ? v.b2bPriceOverridePaise ?? product.b2bBasePricePaise
                  : v.b2cPriceOverridePaise ?? product.b2cPricePaise;
                const active = v.id === selectedVariant.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      const nextMoq = Math.max(1, v.moqOverride ?? product.moq);
                      const nextRetailMax = Math.max(
                        1,
                        v.retailMaxQtyOverride ?? product.retailMaxQty
                      );
                      if (isApprovedB2B) {
                        setQuantity(nextMoq);
                      } else {
                        setQuantity((q) => Math.min(q, nextRetailMax));
                      }
                    }}
                    className={`rounded-sm border px-2.5 sm:px-3 py-2.5 text-left text-xs transition cursor-pointer ${
                      active
                        ? "border-[#1A1A1A] bg-[#1A1A1A] text-[#FAF9F6]"
                        : "border-[#E2E0D8] bg-white text-[#1A1A1A] hover:border-[#1A1A1A]"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-1">
                      <span className="font-bold truncate">{label}</span>
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        {formatPaise(variantPrice)}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-[10px] ${
                        active ? "text-[#FAF9F6]/75" : "text-[#5C6460]"
                      }`}
                    >
                      {v.color ? `${v.color} • ` : ""}
                      {v.availableStock} avail
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Approved B2B: Dual Retail Sample vs Wholesale Bulk Mode Switch */}
          {isApprovedB2B && effectiveMoq > 1 && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(quantity, effectiveMoq))}
                className={`rounded-sm border px-3 py-2 text-left text-xs transition cursor-pointer ${
                  quantity >= effectiveMoq
                    ? "border-[#2B4C3F] bg-[#2B4C3F]/10 font-bold text-[#2B4C3F]"
                    : "border-[#E2E0D8] bg-white text-[#5C6460] hover:border-[#1A1A1A]"
                }`}
              >
                <div>Wholesale Bulk ({effectiveMoq}+ packs)</div>
                <div className="font-mono text-[11px] font-bold">
                  {formatPaise(
                    selectedVariant.b2bPriceOverridePaise ??
                      product.b2bBasePricePaise
                  )}
                  /pack &amp; tiers
                </div>
              </button>
              <button
                type="button"
                onClick={() => setQuantity(1)}
                className={`rounded-sm border px-3 py-2 text-left text-xs transition cursor-pointer ${
                  quantity < effectiveMoq
                    ? "border-[#1A1A1A] bg-[#F3F1EA] font-bold text-[#1A1A1A]"
                    : "border-[#E2E0D8] bg-white text-[#5C6460] hover:border-[#1A1A1A]"
                }`}
              >
                <div>Retail / Trial (1–{effectiveMoq - 1} packs)</div>
                <div className="font-mono text-[11px]">
                  {formatPaise(
                    selectedVariant.b2cPriceOverridePaise ?? product.b2cPricePaise
                  )}
                  /pack
                </div>
              </button>
            </div>
          )}

          {/* Quantity & Add to Bag */}
          <div className="space-y-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <div className="inline-flex h-11 w-full sm:w-auto items-center justify-between sm:justify-start rounded-sm border border-[#E2E0D8] bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-4 sm:px-3 text-[#1A1A1A] hover:bg-[#F3F1EA] h-full cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={maxOrderQty}
                  value={quantity}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isFinite(n) || n < 1) {
                      setQuantity(1);
                      return;
                    }
                    setQuantity(
                      !isApprovedB2B ? Math.min(n, effectiveRetailMaxQty) : n
                    );
                  }}
                  className="w-20 sm:w-16 bg-transparent text-center font-mono text-sm font-bold tabular-nums focus:outline-none"
                />
                <button
                  type="button"
                  disabled={quantity >= maxOrderQty}
                  onClick={() =>
                    setQuantity((q) => Math.min(maxOrderQty, q + 1))
                  }
                  className="px-4 sm:px-3 text-[#1A1A1A] hover:bg-[#F3F1EA] h-full cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <Button
                size="lg"
                className="w-full sm:flex-1"
                disabled={
                  loading ||
                  selectedVariant.availableStock <= 0 ||
                  quantity > selectedVariant.availableStock ||
                  (!isApprovedB2B && !qtyPolicy.retailLimitMet)
                }
                onClick={handleAddToBag}
              >
                {selectedVariant.availableStock <= 0
                  ? "Out of Stock"
                  : `Add to Bag • ${formatPaise(
                      pricing.effectiveUnitPricePaise * quantity
                    )}`}
              </Button>
            </div>

            {!isApprovedB2B && (
              <p className="font-mono text-[11px] text-[#5C6460]">
                Retail quantity limit: 1–{effectiveRetailMaxQty} packs per item.
              </p>
            )}

            {isApprovedB2B && quantity < effectiveMoq && (
              <div className="flex items-center justify-between gap-2 rounded-sm border border-[#E2E0D8] bg-[#F3F1EA] px-3 py-2 text-xs text-[#1A1A1A]">
                <span>
                  Retail pricing active. Add{" "}
                  <strong>{effectiveMoq - quantity} more</strong> ({effectiveMoq}+)
                  to unlock wholesale tiers.
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity(effectiveMoq)}
                  className="font-semibold text-[#2B4C3F] underline cursor-pointer shrink-0"
                >
                  Set {effectiveMoq}
                </button>
              </div>
            )}

            {cartFeedback && (
              <p className="text-xs font-semibold text-[#C85A32]">
                {cartFeedback}
              </p>
            )}
          </div>

          {/* Wholesale Tier Table & 1-Click Bulk Inquiry — B2B accounts only */}
          {isB2BAccount && (
            <div className="rounded-sm border border-[#E2E0D8] bg-white p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1A1A1A]">
                  <Building2 className="h-4 w-4 text-[#2B4C3F]" />
                  {selectedVariant.packSize || selectedVariant.size || "Pack"}{" "}
                  Wholesale Tiers
                </h3>
                <span className="font-mono text-[11px] text-[#5C6460]">
                  Wholesale MOQ {effectiveMoq} packs
                </span>
              </div>

              <table className="mt-3 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E0D8] text-[10px] uppercase tracking-wider text-[#5C6460]">
                    <th className="py-1.5">Quantity</th>
                    <th className="py-1.5 text-right">Per Pack</th>
                    <th className="py-1.5 text-right">Savings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8]/60 font-mono tabular-nums">
                  {effectiveMoq > 1 && (
                    <tr
                      className={
                        !pricing.isWholesalePrice ? "bg-[#F3F1EA] font-bold" : ""
                      }
                    >
                      <td className="py-2 font-sans text-[#1A1A1A]">
                        Retail Qty (1–{effectiveMoq - 1} packs)
                      </td>
                      <td className="py-2 text-right">
                        {formatPaise(pricing.retailUnitPricePaise)}
                      </td>
                      <td className="py-2 text-right text-[#5C6460]">—</td>
                    </tr>
                  )}
                  {variantTierSchedule.map((tier, idx) => {
                    const effectiveMin = Math.max(effectiveMoq, tier.minQty);
                    const isCurrentTier =
                      isApprovedB2B &&
                      pricing.isWholesalePrice &&
                      quantity >= tier.minQty &&
                      (tier.maxQty === null || quantity <= tier.maxQty);
                    return (
                      <tr
                        key={tier.id ?? idx}
                        className={
                          isCurrentTier
                            ? "bg-[#2B4C3F]/10 font-bold text-[#2B4C3F]"
                            : ""
                        }
                      >
                        <td className="py-2 font-sans">
                          {tier.maxQty === null
                            ? `${effectiveMin}+ packs`
                            : `${Math.min(effectiveMin, tier.maxQty)}–${tier.maxQty} packs`}
                          {isCurrentTier && (
                            <span className="ml-1.5 text-[10px] uppercase">
                              (Active)
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-right">
                          {formatPaise(tier.unitPricePaise)}
                        </td>
                        <td className="py-2 text-right text-[#2B4C3F]">
                          {tier.savingsPercent > 0
                            ? `-${tier.savingsPercent}%`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E0D8] pt-3">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B4C3F]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {isApprovedB2B
                    ? "Verified B2B Account"
                    : "B2B Account (Pending Approval)"}
                </span>

                <Dialog
                  open={quoteOpen}
                  onOpenChange={(open) => {
                    setQuoteOpen(open);
                    if (open) {
                      setQuoteResult(null);
                      setQuoteError(null);
                      setQuoteQty(Math.max(effectiveMoq * 5, 25));
                    }
                  }}
                >
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-1.5">
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Bulk Quantity Inquiry
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogTitle>Bulk Quantity Inquiry</DialogTitle>
                    <p className="mt-1 text-xs text-[#5C6460]">
                      Pre-filled for{" "}
                      <strong>
                        {product.title} (
                        {selectedVariant.packSize || selectedVariant.sku})
                      </strong>
                      . Fields marked{" "}
                      <span className="text-[#C85A32] font-bold">*</span> are
                      required.
                    </p>

                    {quoteResult ? (
                      <div className="mt-4 rounded-sm border border-[#2B4C3F]/30 bg-[#2B4C3F]/10 p-4 text-sm text-[#2B4C3F]">
                        <div className="flex items-center gap-2 font-bold">
                          <CheckCircle2 className="h-4 w-4" />
                          Bulk Inquiry Sent
                        </div>
                        <p className="mt-1 text-xs">{quoteResult}</p>
                      </div>
                    ) : (
                      <form
                        noValidate
                        onSubmit={handleQuoteSubmit}
                        className="mt-4 space-y-3"
                      >
                        <FormField
                          label="Company / Business Name"
                          required
                          error={quoteFieldErrors.companyName}
                        >
                          <Input
                            value={quoteCompany}
                            onChange={(e) => setQuoteCompany(e.target.value)}
                            placeholder="Sapphire Hospitality LLP"
                            className={inputErrorClass(
                              Boolean(quoteFieldErrors.companyName)
                            )}
                          />
                        </FormField>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <FormField
                            label="Business Email"
                            required
                            error={quoteFieldErrors.contactEmail}
                          >
                            <Input
                              type="email"
                              value={quoteEmail}
                              onChange={(e) => setQuoteEmail(e.target.value)}
                              placeholder="buyer@company.in"
                              className={inputErrorClass(
                                Boolean(quoteFieldErrors.contactEmail)
                              )}
                            />
                          </FormField>
                          <FormField
                            label="10-Digit Mobile"
                            error={quoteFieldErrors.contactPhone}
                          >
                            <Input
                              value={quotePhone}
                              onChange={(e) => setQuotePhone(e.target.value)}
                              placeholder="9876543210"
                              className={inputErrorClass(
                                Boolean(quoteFieldErrors.contactPhone)
                              )}
                            />
                          </FormField>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <FormField
                            label="Requested Qty (min 5)"
                            required
                            error={quoteFieldErrors.requestedQty}
                          >
                            <Input
                              type="number"
                              min={5}
                              value={quoteQty}
                              onChange={(e) =>
                                setQuoteQty(Number(e.target.value) || 0)
                              }
                              className={`font-mono ${inputErrorClass(
                                Boolean(quoteFieldErrors.requestedQty)
                              )}`}
                            />
                          </FormField>
                          <FormField
                            label="Target Price / Pack (₹)"
                            error={quoteFieldErrors.targetPriceInr}
                          >
                            <Input
                              type="number"
                              value={quoteTargetPrice}
                              onChange={(e) =>
                                setQuoteTargetPrice(e.target.value)
                              }
                              placeholder="Optional"
                              className={`font-mono ${inputErrorClass(
                                Boolean(quoteFieldErrors.targetPriceInr)
                              )}`}
                            />
                          </FormField>
                        </div>

                        <FormField
                          label="Delivery City & Pack Notes"
                          error={quoteFieldErrors.notes}
                        >
                          <Textarea
                            value={quoteNotes}
                            onChange={(e) => setQuoteNotes(e.target.value)}
                            placeholder="e.g. Monthly delivery of 50 x 20L drums to Pune..."
                          />
                        </FormField>

                        {quoteError && (
                          <p className="rounded-sm bg-[#C85A32]/10 px-3 py-2 text-xs font-semibold text-[#C85A32]">
                            {quoteError}
                          </p>
                        )}
                        <Button
                          type="submit"
                          className="w-full"
                          disabled={quoteSubmitting}
                        >
                          {quoteSubmitting
                            ? "Submitting..."
                            : "Submit Bulk Inquiry"}
                        </Button>
                      </form>
                    )}
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          )}

          <p className="text-sm leading-relaxed text-[#1A1A1A]/90">
            {product.description}
          </p>

          <Accordion
            type="multiple"
            defaultValue={["materials"]}
            className="border-t border-[#E2E0D8]"
          >
            {product.materialsSpec && (
              <AccordionItem value="materials">
                <AccordionTrigger>
                  Active Formulation &amp; Chemical Specs
                </AccordionTrigger>
                <AccordionContent>{product.materialsSpec}</AccordionContent>
              </AccordionItem>
            )}
            {product.careSpec && (
              <AccordionItem value="care">
                <AccordionTrigger>
                  Dilution, Dosage &amp; Storage
                </AccordionTrigger>
                <AccordionContent>{product.careSpec}</AccordionContent>
              </AccordionItem>
            )}
            {product.originSpec && (
              <AccordionItem value="origin">
                <AccordionTrigger>
                  Manufacturing &amp; Quality Batching
                </AccordionTrigger>
                <AccordionContent>{product.originSpec}</AccordionContent>
              </AccordionItem>
            )}
          </Accordion>
        </div>
      </div>
    </div>
  );
}
