import { describe, expect, it } from "vitest";
import {
  calculateCartSummary,
  evaluateQuantityPolicy,
  getVariantTierSchedule,
  resolveEffectiveUnitPricePaise,
} from "@/lib/core/pricing";
import type { CartCalculationLineInput, PricingTier } from "@/lib/core/types";

const sampleTiers: PricingTier[] = [
  { minQty: 1, maxQty: 9, unitPricePaise: 76000, discountPercent: 0, label: "1–9 packs" },
  { minQty: 10, maxQty: 49, unitPricePaise: 68400, discountPercent: 10, label: "10–49 packs (-10%)" },
  { minQty: 50, maxQty: null, unitPricePaise: 62300, discountPercent: 18, label: "50+ packs (-18%)" },
];

describe("IBF Multi-Pack B2C & B2B Pricing Engine", () => {
  it("uses variant retail price for B2C customers regardless of quantity", () => {
    const res = resolveEffectiveUnitPricePaise({
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
      quantity: 60,
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      variantB2cPriceOverridePaise: 345000, // 20L drum
      variantB2bPriceOverridePaise: 265000,
      tiers: sampleTiers,
    });

    expect(res.isWholesalePrice).toBe(false);
    expect(res.effectiveUnitPricePaise).toBe(345000);
    expect(res.appliedTierLabel).toBe("Standard Retail");
  });

  it("keeps B2C retail price for unapproved (PENDING) B2B buyers", () => {
    const res = resolveEffectiveUnitPricePaise({
      role: "BUSINESS_B2B",
      b2bStatus: "PENDING",
      quantity: 25,
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      tiers: sampleTiers,
    });

    expect(res.isWholesalePrice).toBe(false);
    expect(res.effectiveUnitPricePaise).toBe(98000);
  });

  it("charges retail price to approved B2B buyers ordering below wholesale MOQ, and wholesale/tier above MOQ", () => {
    const b2bRetailSample = resolveEffectiveUnitPricePaise({
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      quantity: 2,
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      productMoq: 5,
      variantMoq: 5,
      tiers: sampleTiers,
    });
    expect(b2bRetailSample.isWholesalePrice).toBe(false);
    expect(b2bRetailSample.effectiveUnitPricePaise).toBe(98000);

    // 5L Jerrycan (B2B base ₹760), 10 units -> 10% off = ₹684
    const pack5L = resolveEffectiveUnitPricePaise({
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      quantity: 10,
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      variantB2cPriceOverridePaise: 98000,
      variantB2bPriceOverridePaise: 76000,
      productMoq: 5,
      variantMoq: 5,
      tiers: sampleTiers,
    });
    expect(pack5L.effectiveUnitPricePaise).toBe(68400);

    // 20L Commercial Drum (B2B base ₹2,650), 10 units -> 10% off = ₹2,385
    const pack20L = resolveEffectiveUnitPricePaise({
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      quantity: 10,
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      variantB2cPriceOverridePaise: 345000,
      variantB2bPriceOverridePaise: 265000,
      productMoq: 5,
      variantMoq: 2,
      tiers: sampleTiers,
    });
    expect(pack20L.effectiveUnitPricePaise).toBe(238500);

    const schedule20L = getVariantTierSchedule({
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      variantB2cPriceOverridePaise: 345000,
      variantB2bPriceOverridePaise: 265000,
      tiers: sampleTiers,
    });
    expect(schedule20L[2]?.unitPricePaise).toBe(217300); // 2650 * 0.82 = 2173
  });

  it("caps B2C retail quantity while allowing B2B buyers both retail and bulk quantities", () => {
    const b2cOk = evaluateQuantityPolicy({
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
      quantity: 4,
      productMoq: 5,
      variantMoq: 5,
      productRetailMaxQty: 4,
      variantRetailMaxQty: 4,
    });
    expect(b2cOk.retailLimitMet).toBe(true);
    expect(b2cOk.effectiveRetailMaxQty).toBe(4);

    const b2cExceeded = evaluateQuantityPolicy({
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
      quantity: 5,
      productMoq: 5,
      variantMoq: 5,
      productRetailMaxQty: 4,
      variantRetailMaxQty: 4,
    });
    expect(b2cExceeded.retailLimitMet).toBe(false);

    const b2bRetailAllowed = evaluateQuantityPolicy({
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      quantity: 1,
      productMoq: 5,
      variantMoq: 5,
      productRetailMaxQty: 4,
      variantRetailMaxQty: 4,
    });
    expect(b2bRetailAllowed.retailLimitMet).toBe(true);
    expect(b2bRetailAllowed.moqMet).toBe(true);

    const b2bBulkAllowed = evaluateQuantityPolicy({
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      quantity: 10,
      productMoq: 5,
      variantMoq: 5,
      productRetailMaxQty: 4,
      variantRetailMaxQty: 4,
    });
    expect(b2bBulkAllowed.retailLimitMet).toBe(true);
    expect(b2bBulkAllowed.moqMet).toBe(true);
  });

  it("recalculates unified cart totals, blocks B2C above retailMaxQty, and calculates 18% GST", () => {
    const baseLine: CartCalculationLineInput = {
      productId: "p1",
      productSlug: "ibf-cloth-wash-pro",
      productTitle: "IBF Pro-Enzyme Cloth Washing Liquid",
      variantId: "v1",
      variantLabel: "5 Liter / Fresh Alpine",
      sku: "IBF-CWL-5L",
      quantity: 10,
      availableStock: 50,
      b2cPricePaise: 98000,
      b2bBasePricePaise: 76000,
      variantB2cPriceOverridePaise: 98000,
      variantB2bPriceOverridePaise: 76000,
      productMoq: 5,
      productRetailMaxQty: 4,
      gstRatePercent: 18,
      tiers: sampleTiers,
    };

    const b2cBlocked = calculateCartSummary({
      lines: [baseLine],
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
      sellerStateCode: "27",
      buyerStateCode: "27",
    });
    expect(b2cBlocked.canCheckout).toBe(false);
    expect(b2cBlocked.lines[0]?.retailLimitMet).toBe(false);

    const summary = calculateCartSummary({
      lines: [baseLine],
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      sellerStateCode: "27",
      buyerStateCode: "27",
    });

    expect(summary.pricingMode).toBe("B2B_WHOLESALE");
    expect(summary.canCheckout).toBe(true);
    expect(summary.subtotalPaise).toBe(684000);
    expect(summary.totalSavingsPaise).toBe(296000);
    expect(summary.taxType).toBe("INTRA_STATE");
    expect(summary.cgstTotalPaise).toBe(61560);
    expect(summary.sgstTotalPaise).toBe(61560);
    expect(summary.igstTotalPaise).toBe(0);
    expect(summary.grandTotalPaise).toBe(807120);
  });
});
