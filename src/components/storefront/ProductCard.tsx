"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { formatPaise } from "@/lib/core/format";
import { computeTierUnitPricePaise } from "@/lib/core/pricing";
import type { PricingTier } from "@/lib/core/types";
import { useCart } from "@/components/providers";
import { Button } from "@/components/ui/button";

export interface ProductCardData {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  moq: number;
  sustainabilityNote?: string | null;
  category: { name: string; slug: string };
  images: Array<{ url: string; altText: string; isPrimary: boolean }>;
  variants: Array<{
    id: string;
    sku: string;
    size?: string | null;
    packSize?: string | null;
    availableStock: number;
    b2cPriceOverridePaise?: number | null;
    b2bPriceOverridePaise?: number | null;
    moqOverride?: number | null;
  }>;
  b2bTiers: PricingTier[];
}

export function ProductCard({
  product,
  isWholesaleActive = false,
}: {
  product: ProductCardData;
  isWholesaleActive?: boolean;
}) {
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const galleryImages = useMemo(() => {
    const imgs = [...product.images].sort(
      (a, b) => Number(b.isPrimary) - Number(a.isPrimary)
    );
    return imgs.length > 0
      ? imgs
      : [
          {
            url: "/images/products/real/pink-5l-1.jpg",
            altText: product.title,
            isPrimary: true,
          },
        ];
  }, [product.images, product.title]);

  const primaryImg = galleryImages[0];

  useEffect(() => {
    if (!hovered || galleryImages.length <= 1) {
      setActiveIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % galleryImages.length);
    }, 2000);
    return () => clearInterval(timer);
  }, [hovered, galleryImages.length]);

  const defaultVariant =
    product.variants.find(
      (v) => v.availableStock > 0 && v.size?.includes("5")
    ) ??
    product.variants.find((v) => v.availableStock > 0) ??
    product.variants[0];

  const minB2cPrice = product.variants.reduce((min, v) => {
    const p = v.b2cPriceOverridePaise ?? product.b2cPricePaise;
    return Math.min(min, p);
  }, product.b2cPricePaise);

  const minB2bBase = product.variants.reduce((min, v) => {
    const p = v.b2bPriceOverridePaise ?? product.b2bBasePricePaise;
    return Math.min(min, p);
  }, product.b2bBasePricePaise);

  const lowestTierPrice =
    product.b2bTiers.length > 0
      ? Math.min(
          ...product.b2bTiers.map((t) =>
            computeTierUnitPricePaise({
              tier: t,
              baseWholesalePaise: minB2bBase,
              productB2bBasePricePaise: product.b2bBasePricePaise,
            })
          )
        )
      : minB2bBase;

  const packBadges = product.variants
    .map((v) => v.size || v.packSize)
    .filter((x): x is string => Boolean(x));

  const quickAddQty = isWholesaleActive
    ? defaultVariant?.moqOverride ?? product.moq
    : 1;

  async function handleQuickAdd(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!defaultVariant || adding) return;
    setAdding(true);
    setErrMsg(null);
    const unitPrice = isWholesaleActive
      ? defaultVariant.b2bPriceOverridePaise ?? product.b2bBasePricePaise
      : defaultVariant.b2cPriceOverridePaise ?? product.b2cPricePaise;
    const res = await addToCart(defaultVariant.id, quickAddQty, {
      productId: product.id,
      productSlug: product.slug,
      productTitle: product.title,
      variantLabel: defaultVariant.packSize || defaultVariant.size || defaultVariant.sku,
      sku: defaultVariant.sku,
      imageUrl: primaryImg?.url ?? null,
      unitPricePaise: unitPrice,
      availableStock: defaultVariant.availableStock,
    });
    setAdding(false);
    if (!res.ok) {
      if (!res.requiresAuth) {
        setErrMsg(res.error || "Unable to add");
      }
      return;
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  }

  return (
    <article className="group flex flex-col min-w-0">
      <Link
        href={`/products/${product.slug}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => {
          setHovered(false);
          setActiveIdx(0);
        }}
        className="relative aspect-[4/5] overflow-hidden rounded-sm border border-[#E2E0D8] bg-white block"
      >
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeIdx * 100}%)` }}
        >
          {galleryImages.map((img, idx) => (
            <div
              key={`${img.url}-${idx}`}
              className="h-full w-full shrink-0 flex items-center justify-center p-2 bg-white"
            >
              <img
                src={img.url}
                alt={img.altText || product.title}
                loading={idx === 0 ? "eager" : "lazy"}
                className="h-full w-full object-contain"
              />
            </div>
          ))}
        </div>

        {galleryImages.length > 1 && (
          <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#1A1A1A]/55 px-2 py-1 backdrop-blur-[2px]">
            {galleryImages.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeIdx ? "w-3 bg-white" : "w-1.5 bg-white/55"
                }`}
              />
            ))}
          </div>
        )}
      </Link>

      <div className="mt-3 flex flex-1 flex-col justify-between gap-2.5">
        <div>
          <Link
            href={`/products/${product.slug}`}
            className="text-xs sm:text-sm font-bold text-[#1A1A1A] hover:text-[#2B4C3F] line-clamp-2 sm:line-clamp-1 leading-snug"
          >
            {product.title}
          </Link>
          {packBadges.length > 0 && (
            <p className="mt-0.5 truncate font-mono text-[10px] sm:text-[11px] text-[#5C6460]">
              {packBadges.join(" • ")}
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-[#E2E0D8]/70 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            {isWholesaleActive ? (
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-[#2B4C3F]">
                  From {formatPaise(lowestTierPrice)}
                </span>
                <span className="font-mono text-[11px] sm:text-xs text-[#5C6460] line-through tabular-nums">
                  {formatPaise(minB2cPrice)}
                </span>
              </div>
            ) : (
              <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-[#1A1A1A]">
                From {formatPaise(minB2cPrice)}
              </span>
            )}
          </div>

          {defaultVariant && (
            <Button
              type="button"
              size="sm"
              variant={added ? "forest" : "default"}
              disabled={adding || defaultVariant.availableStock <= 0}
              onClick={handleQuickAdd}
              className="w-full h-auto min-h-9 px-2 py-1.5 text-[11px] sm:text-xs leading-tight whitespace-normal"
            >
              {adding ? (
                "Adding..."
              ) : added ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Added to Bag
                </>
              ) : defaultVariant.availableStock <= 0 ? (
                "Out of Stock"
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  {isWholesaleActive
                    ? `Quick Add ${quickAddQty} (${defaultVariant.size || "Pack"})`
                    : `Quick Add (${defaultVariant.size || "Pack"})`}
                </>
              )}
            </Button>
          )}

          {errMsg && (
            <p className="text-[11px] font-semibold text-[#C85A32]">{errMsg}</p>
          )}
        </div>
      </div>
    </article>
  );
}
