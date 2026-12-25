import { calculateGstBreakdown } from "./gst";
import type {
  B2BApprovalStatus,
  CartCalculationLineInput,
  CartSummary,
  PricedCartLine,
  PricingTier,
  UserRole,
} from "./types";

export interface ResolveUnitPriceInput {
  role: UserRole;
  b2bStatus: B2BApprovalStatus;
  quantity: number;
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  variantB2cPriceOverridePaise?: number | null;
  variantB2bPriceOverridePaise?: number | null;
  productMoq?: number;
  variantMoq?: number | null;
  tiers: PricingTier[];
}

export interface ResolvedUnitPrice {
  retailUnitPricePaise: number;
  effectiveUnitPricePaise: number;
  appliedTierLabel: string;
  isWholesalePrice: boolean;
}

export function isWholesaleEligible(
  role: UserRole,
  b2bStatus: B2BApprovalStatus
): boolean {
  return role === "BUSINESS_B2B" && b2bStatus === "APPROVED";
}

/**
 * Computes the wholesale tier price for a specific pack-size / variant.
 */
export function computeTierUnitPricePaise(params: {
  tier: PricingTier;
  baseWholesalePaise: number;
  productB2bBasePricePaise: number;
}): number {
  const { tier, baseWholesalePaise, productB2bBasePricePaise } = params;

  if (
    tier.discountPercent !== undefined &&
    tier.discountPercent !== null &&
    Number.isFinite(tier.discountPercent)
  ) {
    const pct = Math.min(90, Math.max(0, tier.discountPercent));
    return Math.max(100, Math.round((baseWholesalePaise * (100 - pct)) / 100));
  }

  if (
    baseWholesalePaise !== productB2bBasePricePaise &&
    productB2bBasePricePaise > 0
  ) {
    const ratio = tier.unitPricePaise / productB2bBasePricePaise;
    return Math.max(100, Math.round(baseWholesalePaise * ratio));
  }

  return tier.unitPricePaise;
}

export function getVariantTierSchedule(params: {
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  variantB2cPriceOverridePaise?: number | null;
  variantB2bPriceOverridePaise?: number | null;
  tiers: PricingTier[];
}): Array<{
  id?: string;
  minQty: number;
  maxQty: number | null;
  label: string;
  unitPricePaise: number;
  savingsPercent: number;
}> {
  const retailUnitPricePaise =
    params.variantB2cPriceOverridePaise ?? params.b2cPricePaise;
  const baseWholesalePaise =
    params.variantB2bPriceOverridePaise ?? params.b2bBasePricePaise;

  return [...params.tiers]
    .sort((a, b) => a.minQty - b.minQty)
    .map((tier) => {
      const unitPricePaise = computeTierUnitPricePaise({
        tier,
        baseWholesalePaise,
        productB2bBasePricePaise: params.b2bBasePricePaise,
      });
      const label =
        tier.label?.trim() ||
        (tier.maxQty === null
          ? `${tier.minQty}+ units`
          : `${tier.minQty}–${tier.maxQty} units`);
      const savingsPercent =
        retailUnitPricePaise > 0
          ? Math.max(
              0,
              Math.round(
                ((retailUnitPricePaise - unitPricePaise) /
                  retailUnitPricePaise) *
                  100
              )
            )
          : 0;
      return {
        id: tier.id,
        minQty: tier.minQty,
        maxQty: tier.maxQty,
        label,
        unitPricePaise,
        savingsPercent,
      };
    });
}

/**
 * Resolves the effective unit price in paise:
 * - B2C / pending buyers: always pay Retail Price.
 * - Approved B2B buyers:
 *   - Ordering retail quantity (< effectiveMoq): pays Retail Price.
 *   - Ordering bulk quantity (>= effectiveMoq): gets Wholesale Base / Tier Price.
 */
export function resolveEffectiveUnitPricePaise(
  input: ResolveUnitPriceInput
): ResolvedUnitPrice {
  const retailUnitPricePaise =
    input.variantB2cPriceOverridePaise ?? input.b2cPricePaise;

  if (!isWholesaleEligible(input.role, input.b2bStatus)) {
    return {
      retailUnitPricePaise,
      effectiveUnitPricePaise: retailUnitPricePaise,
      appliedTierLabel: "Standard Retail",
      isWholesalePrice: false,
    };
  }

  const effectiveMoq = Math.max(1, input.variantMoq ?? input.productMoq ?? 1);
  if (input.quantity < effectiveMoq) {
    return {
      retailUnitPricePaise,
      effectiveUnitPricePaise: retailUnitPricePaise,
      appliedTierLabel: `Retail Qty (Wholesale at ${effectiveMoq}+)`,
      isWholesalePrice: false,
    };
  }

  const baseWholesalePaise =
    input.variantB2bPriceOverridePaise ?? input.b2bBasePricePaise;

  const sortedTiers = [...input.tiers].sort((a, b) => a.minQty - b.minQty);

  let matchedTier: PricingTier | undefined;
  for (const tier of sortedTiers) {
    const withinLower = input.quantity >= tier.minQty;
    const withinUpper = tier.maxQty === null || input.quantity <= tier.maxQty;
    if (withinLower && withinUpper) {
      matchedTier = tier;
      break;
    }
  }

  if (!matchedTier && sortedTiers.length > 0) {
    const eligibleTiers = sortedTiers.filter((t) => input.quantity >= t.minQty);
    matchedTier = eligibleTiers[eligibleTiers.length - 1];
  }

  if (matchedTier) {
    const rangeLabel =
      matchedTier.label?.trim() ||
      (matchedTier.maxQty === null
        ? `${matchedTier.minQty}+ units`
        : `${matchedTier.minQty}–${matchedTier.maxQty} units`);

    const unitPricePaise = computeTierUnitPricePaise({
      tier: matchedTier,
      baseWholesalePaise,
      productB2bBasePricePaise: input.b2bBasePricePaise,
    });

    return {
      retailUnitPricePaise,
      effectiveUnitPricePaise: unitPricePaise,
      appliedTierLabel: `Wholesale (${rangeLabel})`,
      isWholesalePrice: true,
    };
  }

  return {
    retailUnitPricePaise,
    effectiveUnitPricePaise: baseWholesalePaise,
    appliedTierLabel: "Wholesale Base",
    isWholesalePrice: true,
  };
}

/**
 * Evaluates B2C retail cap vs B2B dual (retail + bulk) rights:
 * - B2C / unapproved buyers: can ONLY order retail quantities (1 .. effectiveRetailMaxQty).
 * - Approved B2B buyers: can order BOTH retail (< MOQ at retail price) and bulk (>= MOQ at wholesale price).
 */
export function evaluateQuantityPolicy(params: {
  role: UserRole;
  b2bStatus: B2BApprovalStatus;
  quantity: number;
  productMoq: number;
  variantMoq?: number | null;
  productRetailMaxQty: number;
  variantRetailMaxQty?: number | null;
}): {
  effectiveMoq: number;
  effectiveRetailMaxQty: number;
  retailLimitMet: boolean;
  moqMet: boolean;
  shortfall: number;
} {
  const effectiveMoq = Math.max(1, params.variantMoq ?? params.productMoq);
  const effectiveRetailMaxQty = Math.max(
    1,
    params.variantRetailMaxQty ?? params.productRetailMaxQty
  );

  if (!isWholesaleEligible(params.role, params.b2bStatus)) {
    const retailLimitMet =
      params.quantity >= 1 && params.quantity <= effectiveRetailMaxQty;
    return {
      effectiveMoq,
      effectiveRetailMaxQty,
      retailLimitMet,
      moqMet: true,
      shortfall: 0,
    };
  }

  // Approved B2B buyers are permitted both retail (< MOQ) and bulk (>= MOQ)
  return {
    effectiveMoq,
    effectiveRetailMaxQty,
    retailLimitMet: true,
    moqMet: true,
    shortfall: 0,
  };
}

export function calculateCartSummary(params: {
  lines: CartCalculationLineInput[];
  role: UserRole;
  b2bStatus: B2BApprovalStatus;
  sellerStateCode: string;
  buyerStateCode: string;
}): CartSummary {
  const wholesale = isWholesaleEligible(params.role, params.b2bStatus);
  const blockingReasons: string[] = [];

  const pricedLines: PricedCartLine[] = params.lines.map((line) => {
    const qty = Math.max(0, Math.floor(line.quantity));
    const resolved = resolveEffectiveUnitPricePaise({
      role: params.role,
      b2bStatus: params.b2bStatus,
      quantity: qty,
      b2cPricePaise: line.b2cPricePaise,
      b2bBasePricePaise: line.b2bBasePricePaise,
      variantB2cPriceOverridePaise: line.variantB2cPriceOverridePaise,
      variantB2bPriceOverridePaise: line.variantB2bPriceOverridePaise,
      productMoq: line.productMoq,
      variantMoq: line.variantMoq,
      tiers: line.tiers,
    });

    const policy = evaluateQuantityPolicy({
      role: params.role,
      b2bStatus: params.b2bStatus,
      quantity: qty,
      productMoq: line.productMoq,
      variantMoq: line.variantMoq,
      productRetailMaxQty: line.productRetailMaxQty,
      variantRetailMaxQty: line.variantRetailMaxQty,
    });

    const stockMet = qty > 0 && qty <= line.availableStock;
    const lineSubtotalPaise = resolved.effectiveUnitPricePaise * qty;
    const retailLineTotalPaise = resolved.retailUnitPricePaise * qty;
    const lineSavingsPaise = Math.max(
      0,
      retailLineTotalPaise - lineSubtotalPaise
    );

    const gst = calculateGstBreakdown({
      taxableAmountPaise: lineSubtotalPaise,
      gstRatePercent: line.gstRatePercent,
      sellerStateCode: params.sellerStateCode,
      buyerStateCode: params.buyerStateCode,
    });

    if (!policy.retailLimitMet) {
      blockingReasons.push(
        `${line.productTitle} (${line.sku}) retail orders are limited to max ${policy.effectiveRetailMaxQty} packs. Use a B2B Wholesale account for bulk orders.`
      );
    }
    if (!stockMet) {
      blockingReasons.push(
        `${line.productTitle} (${line.sku}) only has ${line.availableStock} units available.`
      );
    }

    return {
      cartItemId: line.cartItemId,
      productId: line.productId,
      productSlug: line.productSlug,
      productTitle: line.productTitle,
      variantId: line.variantId,
      variantLabel: line.variantLabel,
      sku: line.sku,
      imageUrl: line.imageUrl ?? null,
      quantity: qty,
      availableStock: line.availableStock,
      retailUnitPricePaise: resolved.retailUnitPricePaise,
      effectiveUnitPricePaise: resolved.effectiveUnitPricePaise,
      appliedTierLabel: resolved.appliedTierLabel,
      isWholesalePrice: resolved.isWholesalePrice,
      effectiveMoq: policy.effectiveMoq,
      effectiveRetailMaxQty: policy.effectiveRetailMaxQty,
      moqMet: policy.moqMet,
      moqShortfall: policy.shortfall,
      retailLimitMet: policy.retailLimitMet,
      stockMet,
      lineSubtotalPaise,
      lineSavingsPaise,
      gst,
    };
  });

  if (pricedLines.length === 0) {
    blockingReasons.push("Cart is empty.");
  }

  const itemCount = pricedLines.reduce((acc, l) => acc + l.quantity, 0);
  const subtotalPaise = pricedLines.reduce(
    (acc, l) => acc + l.lineSubtotalPaise,
    0
  );
  const retailSubtotalPaise = pricedLines.reduce(
    (acc, l) => acc + l.retailUnitPricePaise * l.quantity,
    0
  );
  const totalSavingsPaise = Math.max(0, retailSubtotalPaise - subtotalPaise);
  const cgstTotalPaise = pricedLines.reduce(
    (acc, l) => acc + l.gst.cgstPaise,
    0
  );
  const sgstTotalPaise = pricedLines.reduce(
    (acc, l) => acc + l.gst.sgstPaise,
    0
  );
  const igstTotalPaise = pricedLines.reduce(
    (acc, l) => acc + l.gst.igstPaise,
    0
  );
  const totalTaxPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;
  const grandTotalPaise = subtotalPaise + totalTaxPaise;

  const taxType =
    params.sellerStateCode.trim() === params.buyerStateCode.trim()
      ? "INTRA_STATE"
      : "INTER_STATE";

  return {
    pricingMode: wholesale ? "B2B_WHOLESALE" : "B2C_RETAIL",
    sellerStateCode: params.sellerStateCode,
    buyerStateCode: params.buyerStateCode,
    taxType,
    lines: pricedLines,
    itemCount,
    subtotalPaise,
    retailSubtotalPaise,
    totalSavingsPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    totalTaxPaise,
    grandTotalPaise,
    canCheckout: pricedLines.length > 0 && blockingReasons.length === 0,
    blockingReasons,
  };
}
