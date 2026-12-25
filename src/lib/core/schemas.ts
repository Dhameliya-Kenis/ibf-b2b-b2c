import { z, type ZodError } from "zod";
import {
  CITY_NAME_REGEX,
  COMPANY_NAME_REGEX,
  HSN_REGEX,
  INDIAN_STATES,
  PERSON_NAME_REGEX,
  PIN_CODE_REGEX,
  SKU_REGEX,
  SLUG_REGEX,
  STRONG_PASSWORD_REGEX,
  extractStateCodeFromGstin,
  formatIndianPhone,
  isSafeImageUrl,
  isValidGstin,
  isValidIndianPhone,
} from "./format";

export function extractZodFieldErrors(error: ZodError): {
  message: string;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  const firstMsg = error.issues[0]?.message || "Please fix highlighted fields";
  return { message: firstMsg, fieldErrors };
}

const strictPersonName = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be under 100 characters")
  .regex(
    PERSON_NAME_REGEX,
    "Name must start with a letter and contain only letters, spaces, dots, or hyphens"
  );

const strictPhoneRequired = z
  .string()
  .trim()
  .refine(
    isValidIndianPhone,
    "Enter a valid 10-digit Indian mobile number (starts with 6–9)"
  )
  .transform(formatIndianPhone);

const strictPhoneOptional = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : undefined))
  .refine(
    (val) => val === undefined || isValidIndianPhone(val),
    "Enter a valid 10-digit Indian mobile number (starts with 6–9)"
  )
  .transform((val) => (val ? formatIndianPhone(val) : undefined));

export const registerSchema = z.object({
  name: strictPersonName,
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(160)
    .toLowerCase(),
  password: z
    .string()
    .regex(
      STRONG_PASSWORD_REGEX,
      "Password must be 8+ characters with uppercase, lowercase, and a number (no spaces)"
    ),
  phone: strictPhoneOptional,
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const addressSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, "Address label is required (e.g. Home, Plant, Warehouse)")
    .max(60)
    .default("Primary"),
  type: z.enum(["SHIPPING", "BILLING"]).default("SHIPPING"),
  fullName: strictPersonName,
  phone: strictPhoneRequired,
  line1: z
    .string()
    .trim()
    .min(5, "Street/building address must be at least 5 characters")
    .max(200, "Address line 1 is too long"),
  line2: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  city: z
    .string()
    .trim()
    .min(2, "City name is required")
    .max(100)
    .regex(CITY_NAME_REGEX, "City name must contain only letters and spaces"),
  stateCode: z
    .string()
    .trim()
    .refine(
      (code) => Boolean(INDIAN_STATES[code]),
      "Select a valid Indian state"
    ),
  postalCode: z
    .string()
    .trim()
    .regex(PIN_CODE_REGEX, "Enter a valid 6-digit Indian PIN code"),
  country: z.literal("India").default("India"),
  isDefault: z.boolean().optional().default(false),
});

export const b2bOnboardingSchema = z
  .object({
    companyName: z
      .string()
      .trim()
      .min(2, "Legal company name is required")
      .max(160)
      .regex(
        COMPANY_NAME_REGEX,
        "Enter a valid legal company name (must contain letters)"
      ),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        isValidGstin,
        "Enter a valid 15-character Indian GSTIN (e.g. 27AABCI1234F1Z5)"
      ),
    contactName: strictPersonName,
    contactPhone: strictPhoneRequired,
    billingAddress: addressSchema.extend({
      type: z.literal("BILLING").default("BILLING"),
      fullName: z
        .string()
        .trim()
        .min(2, "Billing entity name is required")
        .max(160)
        .regex(COMPANY_NAME_REGEX, "Enter a valid billing name"),
    }),
    shippingSameAsBilling: z.boolean().default(true),
    shippingAddress: addressSchema
      .extend({ type: z.literal("SHIPPING").default("SHIPPING") })
      .optional(),
  })
  .superRefine((data, ctx) => {
    const gstState = extractStateCodeFromGstin(data.gstin);
    if (gstState && data.billingAddress.stateCode !== gstState) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Billing state (${data.billingAddress.stateCode}) must match GSTIN state prefix (${gstState})`,
        path: ["billingAddress", "stateCode"],
      });
    }
    if (!data.shippingSameAsBilling && !data.shippingAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Shipping address details are required",
        path: ["shippingAddress", "line1"],
      });
    }
  });

export const productImageInputSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Image URL or uploaded path is required")
    .refine(
      isSafeImageUrl,
      "Image URL must be an uploaded path (/uploads/..., /images/...) or http(s):// URL"
    ),
  altText: z
    .string()
    .trim()
    .min(2, "Alt text is required (min 2 characters)")
    .max(200),
  isPrimary: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

export const productVariantInputSchema = z
  .object({
    id: z.string().optional(),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "SKU must be at least 3 characters")
      .max(64)
      .regex(
        SKU_REGEX,
        "SKU must use only uppercase letters, numbers, and hyphens (e.g. IBF-CWL-5L)"
      ),
    size: z
      .string()
      .trim()
      .max(40)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    color: z
      .string()
      .trim()
      .max(40)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    packSize: z
      .string()
      .trim()
      .max(40)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    stock: z
      .number()
      .int("Stock must be a whole number")
      .min(0, "Stock cannot be negative")
      .max(100000, "Stock cannot exceed 100,000"),
    b2cPriceOverridePaise: z
      .number()
      .int()
      .min(100, "Variant B2C price must be at least ₹1")
      .max(100_000_000)
      .optional()
      .nullable(),
    b2bPriceOverridePaise: z
      .number()
      .int()
      .min(100, "Variant B2B price must be at least ₹1")
      .max(100_000_000)
      .optional()
      .nullable(),
    retailMaxQtyOverride: z
      .number()
      .int()
      .min(1, "Max retail qty must be at least 1")
      .max(1000)
      .optional()
      .nullable(),
    moqOverride: z.number().int().min(1).max(10000).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (!v.size && !v.color && !v.packSize) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Specify at least Pack Size, Volume/Size, or Fragrance/Variant",
        path: ["packSize"],
      });
    }
    if (
      v.b2cPriceOverridePaise != null &&
      v.b2bPriceOverridePaise != null &&
      v.b2bPriceOverridePaise > v.b2cPriceOverridePaise
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Variant B2B base price cannot exceed B2C retail price",
        path: ["b2bPriceOverridePaise"],
      });
    }
  });

export const b2bPriceTierInputSchema = z.object({
  id: z.string().optional(),
  minQty: z.number().int().min(1, "Min quantity must be at least 1").max(100000),
  maxQty: z.number().int().min(1).max(100000).nullable(),
  unitPricePaise: z
    .number()
    .int()
    .min(100, "Tier unit price must be at least ₹1")
    .max(100_000_000),
  discountPercent: z
    .number()
    .min(0, "Discount % cannot be negative")
    .max(90, "Discount % cannot exceed 90%")
    .optional()
    .nullable(),
  label: z.string().trim().max(80).optional().nullable(),
});

export const productUpsertSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Product title must be at least 3 characters")
      .max(160),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Slug must be at least 3 characters")
      .max(180)
      .regex(
        SLUG_REGEX,
        "Slug must use only lowercase letters, numbers, and hyphens"
      ),
    subtitle: z.string().trim().max(220).optional().nullable(),
    description: z
      .string()
      .trim()
      .min(15, "Description must be at least 15 characters")
      .max(4000),
    categoryId: z.string().trim().min(1, "Category is required"),
    status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]).default("DRAFT"),
    showInHero: z.boolean().optional().default(false),
    b2cPricePaise: z
      .number()
      .int()
      .min(100, "B2C price must be at least ₹1")
      .max(100_000_000),
    b2bBasePricePaise: z
      .number()
      .int()
      .min(100, "B2B base price must be at least ₹1")
      .max(100_000_000),
    gstRatePercent: z.number().min(0).max(28).default(18),
    retailMaxQty: z
      .number()
      .int()
      .min(1, "Max retail qty must be at least 1")
      .max(1000)
      .default(4),
    moq: z.number().int().min(1, "MOQ must be at least 1").max(10000).default(5),
    hsnCode: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null))
      .refine(
        (v) => v === null || HSN_REGEX.test(v),
        "HSN code must be 4, 6, or 8 digits (e.g. 34029011)"
      ),
    sustainabilityNote: z.string().trim().max(300).optional().nullable(),
    materialsSpec: z.string().trim().max(2000).optional().nullable(),
    careSpec: z.string().trim().max(2000).optional().nullable(),
    originSpec: z.string().trim().max(1000).optional().nullable(),
    images: z
      .array(productImageInputSchema)
      .min(1, "At least one product image is required")
      .max(10),
    variants: z
      .array(productVariantInputSchema)
      .min(1, "At least one pack/variant is required")
      .max(40),
    b2bTiers: z.array(b2bPriceTierInputSchema).max(10).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.b2bBasePricePaise > data.b2cPricePaise) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Base B2B price cannot be higher than B2C retail price",
        path: ["b2bBasePricePaise"],
      });
    }

    const seenSkus = new Set<string>();
    data.variants.forEach((v, idx) => {
      const upper = v.sku.toUpperCase();
      if (seenSkus.has(upper)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate SKU "${upper}" inside variants`,
          path: ["variants", idx, "sku"],
        });
      }
      seenSkus.add(upper);
    });

    const sorted = [...data.b2bTiers].sort((a, b) => a.minQty - b.minQty);
    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i]!;
      if (current.maxQty !== null && current.maxQty < current.minQty) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Tier starting at ${current.minQty} has Max Qty less than Min Qty`,
          path: ["b2bTiers", i, "maxQty"],
        });
      }
      const next = sorted[i + 1];
      if (next) {
        if (current.maxQty === null || next.minQty <= current.maxQty) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Overlapping B2B tier range near Min Qty ${next.minQty}`,
            path: ["b2bTiers", i + 1, "minQty"],
          });
        }
      }
    }
  });

export const quickEditProductSchema = z
  .object({
    b2cPricePaise: z.number().int().min(100).max(100_000_000).optional(),
    b2bBasePricePaise: z.number().int().min(100).max(100_000_000).optional(),
    retailMaxQty: z.number().int().min(1).max(1000).optional(),
    moq: z.number().int().min(1).max(10000).optional(),
    status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]).optional(),
    showInHero: z.boolean().optional(),
    variantStockUpdates: z
      .array(
        z.object({
          variantId: z.string().min(1),
          stock: z.number().int().min(0).max(100000),
        })
      )
      .optional(),
  })
  .superRefine((d, ctx) => {
    if (
      d.b2cPricePaise !== undefined &&
      d.b2bBasePricePaise !== undefined &&
      d.b2bBasePricePaise > d.b2cPricePaise
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "B2B base price cannot exceed B2C retail price",
        path: ["b2bBasePricePaise"],
      });
    }
  });

export const bulkProductActionSchema = z.object({
  productIds: z.array(z.string().min(1)).min(1),
  action: z.enum(["PUBLISH", "ARCHIVE", "DRAFT"]),
});

export const cartItemMutationSchema = z.object({
  variantId: z.string().min(1, "Variant selection is required"),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(0, "Quantity cannot be negative")
    .max(10000, "Maximum 10,000 units per line item"),
});

export const checkoutCreateOrderSchema = z.object({
  shippingAddressId: z.string().min(1).optional(),
  shippingAddress: addressSchema.optional(),
  billingAddress: addressSchema.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const checkoutVerifySchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const quoteInquirySchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
  requestedQty: z
    .number()
    .int("Quantity must be a whole number")
    .min(5, "Bulk quote minimum is 5 units")
    .max(100000),
  targetPriceInr: z
    .number()
    .positive("Target price must be greater than ₹0")
    .max(1000000)
    .optional()
    .nullable(),
  companyName: z
    .string()
    .trim()
    .min(2, "Company / organization name is required")
    .max(160)
    .regex(COMPANY_NAME_REGEX, "Enter a valid company name"),
  contactEmail: z
    .string()
    .trim()
    .email("Enter a valid business email")
    .toLowerCase(),
  contactPhone: strictPhoneOptional,
  notes: z.string().trim().max(2000).optional(),
});

export const adminOrderUpdateSchema = z
  .object({
    action: z.enum(["MARK_PAID"]).optional(),
    fulfillmentStatus: z
      .enum(["UNFULFILLED", "PACKED", "SHIPPED", "DELIVERED"])
      .optional(),
    trackingNumber: z
      .string()
      .trim()
      .max(120)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    carrierName: z
      .string()
      .trim()
      .max(120)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((d, ctx) => {
    if (d.action === "MARK_PAID") return;
    if (d.trackingNumber && !d.carrierName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Carrier name is required when a tracking number is entered",
        path: ["carrierName"],
      });
    }
    if (
      (d.fulfillmentStatus === "SHIPPED" ||
        d.fulfillmentStatus === "DELIVERED") &&
      !d.trackingNumber
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Tracking / AWB number is required when marking an order ${d.fulfillmentStatus}`,
        path: ["trackingNumber"],
      });
    }
  });

export const adminB2BDecisionSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const policyUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Policy title must be at least 3 characters")
    .max(160),
  content: z
    .string()
    .trim()
    .min(30, "Policy content must be at least 30 characters"),
});

export const storeConfigUpdateSchema = z.object({
  defaultGstRate: z.coerce
    .number()
    .int("GST rate must be a whole number percentage")
    .min(0, "GST rate cannot be negative")
    .max(28, "GST rate cannot exceed 28%"),
  razorpayEnabled: z.boolean().default(true),
  shopPickupAddress: z
    .string()
    .trim()
    .max(400, "Shop pickup address must be under 400 characters")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  authoritySignatureUrl: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || isSafeImageUrl(v),
      "Upload a valid PNG, JPG, WEBP, or SVG signature image"
    ),
});
