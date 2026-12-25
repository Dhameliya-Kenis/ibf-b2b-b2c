"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/components/providers";
import { formatPaise } from "@/lib/core/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

export function CartDrawer() {
  const { summary, drawerOpen, setDrawerOpen, setItemQuantity, loading } =
    useCart();

  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <SheetContent className="flex flex-col p-0">
        <div className="border-b border-[#E2E0D8] px-4 sm:px-6 py-4 sm:py-5 pr-12">
          <div className="flex items-center justify-between">
            <SheetTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5" />
              IBF Supply Bag
            </SheetTitle>
            {summary?.pricingMode === "B2B_WHOLESALE" ? (
              <Badge variant="forest">Wholesale Pricing</Badge>
            ) : (
              <Badge variant="stone">B2C Retail</Badge>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          {!summary || summary.lines.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-[#1A1A1A]">
                Your supply bag is empty
              </p>
              <p className="mt-1 text-xs text-[#5C6460]">
                Browse 1L, 5L, 10L &amp; 20L cloth wash, dishwash, and surface liquids.
              </p>
              <Link href="/products" onClick={() => setDrawerOpen(false)}>
                <Button className="mt-4" size="sm">
                  Browse Liquids
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {summary.lines.map((line) => (
                <div
                  key={line.variantId}
                  className="rounded-sm border border-[#E2E0D8] bg-white p-3.5"
                >
                  <div className="flex gap-3">
                    <img
                      src={line.imageUrl || "/images/products/real/pink-5l-1.jpg"}
                      alt={line.productTitle}
                      className="h-20 w-16 shrink-0 rounded-sm border border-[#E2E0D8] bg-white object-contain p-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${line.productSlug}`}
                          onClick={() => setDrawerOpen(false)}
                          className="truncate text-sm font-bold text-[#1A1A1A] hover:underline"
                        >
                          {line.productTitle}
                        </Link>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void setItemQuantity(line.variantId, 0)}
                          className="text-[#5C6460] hover:text-[#C85A32] cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5C6460]">
                        {line.variantLabel} •{" "}
                        <span className="font-mono">{line.sku}</span>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#1A1A1A]">
                          {formatPaise(line.effectiveUnitPricePaise)} / pack
                        </span>
                        {line.isWholesalePrice && (
                          <Badge variant="forest" className="text-[10px]">
                            {line.appliedTierLabel}
                          </Badge>
                        )}
                      </div>

                      {!line.retailLimitMet && (
                        <div className="mt-2 flex items-center gap-1.5 rounded-sm bg-[#C85A32]/10 px-2 py-1 text-[11px] font-medium text-[#C85A32]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Retail limit is {line.effectiveRetailMaxQty} packs
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void setItemQuantity(
                                line.variantId,
                                line.effectiveRetailMaxQty
                              )
                            }
                            className="ml-auto font-bold underline cursor-pointer"
                          >
                            Set {line.effectiveRetailMaxQty}
                          </button>
                        </div>
                      )}

                      {summary.pricingMode === "B2B_WHOLESALE" &&
                        !line.isWholesalePrice &&
                        line.effectiveMoq > 1 && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-sm bg-[#F3F1EA] px-2 py-1 text-[11px] text-[#5C6460]">
                            <span>
                              Add {line.effectiveMoq - line.quantity} more for
                              wholesale pricing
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

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-sm border border-[#E2E0D8]">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              void setItemQuantity(
                                line.variantId,
                                Math.max(0, line.quantity - 1)
                              )
                            }
                            className="flex h-8 w-8 items-center justify-center text-[#1A1A1A] hover:bg-[#F3F1EA] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-3 font-mono text-xs font-semibold tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            disabled={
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
                            className="flex h-8 w-8 items-center justify-center text-[#1A1A1A] hover:bg-[#F3F1EA] disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="font-mono text-sm font-bold tabular-nums text-[#1A1A1A]">
                          {formatPaise(line.lineSubtotalPaise)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {summary && summary.lines.length > 0 && (
          <div className="border-t border-[#E2E0D8] bg-white px-6 py-5 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#5C6460]">
                <span>Subtotal ({summary.itemCount} packs)</span>
                <span className="font-mono tabular-nums text-[#1A1A1A]">
                  {formatPaise(summary.subtotalPaise)}
                </span>
              </div>
              {summary.totalSavingsPaise > 0 && (
                <div className="flex justify-between text-[#2B4C3F] font-medium">
                  <span>B2B Volume Savings</span>
                  <span className="font-mono tabular-nums">
                    -{formatPaise(summary.totalSavingsPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#5C6460]">
                <span>
                  Estimated GST (
                  {summary.taxType === "INTRA_STATE" ? "CGST+SGST" : "IGST"})
                </span>
                <span className="font-mono tabular-nums text-[#1A1A1A]">
                  {formatPaise(summary.totalTaxPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E2E0D8] pt-2 text-base font-bold text-[#1A1A1A]">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">
                  {formatPaise(summary.grandTotalPaise)}
                </span>
              </div>
            </div>

            <Link
              href="/cart"
              onClick={() => setDrawerOpen(false)}
              className="block"
            >
              <Button className="w-full" size="lg" disabled={loading}>
                {loading ? "Syncing Bag..." : "Review Bag & Checkout"}
              </Button>
            </Link>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
