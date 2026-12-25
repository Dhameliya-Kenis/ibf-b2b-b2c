export type UserRole = "CUSTOMER_B2C" | "BUSINESS_B2B" | "ADMIN";

export type B2BApprovalStatus = "NONE" | "PENDING" | "APPROVED" | "REJECTED";

export type ProductStatus = "ACTIVE" | "DRAFT" | "ARCHIVED";

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentStatus = "PENDING" | "CAPTURED" | "FAILED" | "REFUNDED";

export type FulfillmentStatus =
  | "UNFULFILLED"
  | "PACKED"
  | "SHIPPED"
  | "DELIVERED";

export type TaxType = "INTRA_STATE" | "INTER_STATE";

export interface PricingTier {
  id?: string;
  minQty: number;
  maxQty: number | null;
  unitPricePaise: number;
  discountPercent?: number | null;
  label?: string | null;
}

export interface GstBreakdown {
  taxType: TaxType;
  gstRatePercent: number;
  cgstRatePercent: number;
  sgstRatePercent: number;
  igstRatePercent: number;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  grandTotalPaise: number;
}

export interface CartCalculationLineInput {
  cartItemId?: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  variantId: string;
  variantLabel: string;
  sku: string;
  imageUrl?: string | null;
  quantity: number;
  availableStock: number;
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  variantB2cPriceOverridePaise?: number | null;
  variantB2bPriceOverridePaise?: number | null;
  productMoq: number;
  variantMoq?: number | null;
  productRetailMaxQty: number;
  variantRetailMaxQty?: number | null;
  gstRatePercent: number;
  tiers: PricingTier[];
}

export interface PricedCartLine {
  cartItemId?: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  variantId: string;
  variantLabel: string;
  sku: string;
  imageUrl?: string | null;
  quantity: number;
  availableStock: number;
  retailUnitPricePaise: number;
  effectiveUnitPricePaise: number;
  appliedTierLabel: string;
  isWholesalePrice: boolean;
  effectiveMoq: number;
  effectiveRetailMaxQty: number;
  moqMet: boolean;
  moqShortfall: number;
  retailLimitMet: boolean;
  stockMet: boolean;
  lineSubtotalPaise: number;
  lineSavingsPaise: number;
  gst: GstBreakdown;
}

export interface CartSummary {
  pricingMode: "B2C_RETAIL" | "B2B_WHOLESALE";
  sellerStateCode: string;
  buyerStateCode: string;
  taxType: TaxType;
  lines: PricedCartLine[];
  itemCount: number;
  subtotalPaise: number;
  retailSubtotalPaise: number;
  totalSavingsPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  totalTaxPaise: number;
  grandTotalPaise: number;
  canCheckout: boolean;
  blockingReasons: string[];
}

export interface AddressSnapshot {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  stateName: string;
  stateCode: string;
  postalCode: string;
  country: string;
}
