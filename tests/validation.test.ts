import { describe, expect, it } from "vitest";
import {
  addressSchema,
  adminOrderUpdateSchema,
  b2bOnboardingSchema,
  extractZodFieldErrors,
  productUpsertSchema,
  registerSchema,
  storeConfigUpdateSchema,
} from "@/lib/core/schemas";
import { formatPaiseInWords } from "@/lib/core/format";

describe("Strict Input Validation & Field Error Extraction", () => {
  it("rejects numeric names, weak passwords, and invalid Indian phones on registration", () => {
    const res = registerSchema.safeParse({
      name: "12345",
      email: "bad-email",
      password: "password",
      phone: "12345",
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      const { fieldErrors } = extractZodFieldErrors(res.error);
      expect(fieldErrors.name).toBeDefined();
      expect(fieldErrors.email).toBeDefined();
      expect(fieldErrors.password).toBeDefined();
      expect(fieldErrors.phone).toBeDefined();
    }
  });

  it("enforces city letters, 6-digit PIN code, and valid 10-digit Indian mobile on addresses", () => {
    const bad = addressSchema.safeParse({
      label: "Warehouse",
      type: "SHIPPING",
      fullName: "Rohan Verma",
      phone: "5123456789", // cannot start with 5 in India
      line1: "Plot 12, MIDC",
      city: "Pune123",
      stateCode: "27",
      postalCode: "012345", // cannot start with 0
      country: "India",
    });

    expect(bad.success).toBe(false);
    if (!bad.success) {
      const { fieldErrors } = extractZodFieldErrors(bad.error);
      expect(fieldErrors.phone).toBeDefined();
      expect(fieldErrors.city).toBeDefined();
      expect(fieldErrors.postalCode).toBeDefined();
    }
  });

  it("enforces GSTIN state prefix matching billing address state", () => {
    const mismatch = b2bOnboardingSchema.safeParse({
      companyName: "Sapphire Hospitality LLP",
      gstin: "29AABCS4412F1Z3", // Karnataka (29)
      contactName: "Rohan Verma",
      contactPhone: "9876522334",
      billingAddress: {
        label: "HQ",
        type: "BILLING",
        fullName: "Sapphire Hospitality LLP",
        phone: "9876522334",
        line1: "Suite 304, Ballard Estate",
        city: "Mumbai",
        stateCode: "27", // Maharashtra (27) mismatch!
        postalCode: "400001",
        country: "India",
      },
      shippingSameAsBilling: true,
    });

    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      const { fieldErrors } = extractZodFieldErrors(mismatch.error);
      expect(fieldErrors["billingAddress.stateCode"]).toContain("29");
    }
  });

  it("rejects inverted B2B > B2C pricing, unsafe image URLs, and invalid HSN on products", () => {
    const badProduct = productUpsertSchema.safeParse({
      title: "IBF Cloth Wash",
      slug: "ibf-cloth-wash",
      description: "Concentrated cloth washing liquid for bulk laundries.",
      categoryId: "cat_1",
      status: "ACTIVE",
      b2cPricePaise: 50000,
      b2bBasePricePaise: 70000, // invalid: B2B > B2C
      gstRatePercent: 18,
      retailMaxQty: 0, // invalid: must be >= 1
      moq: 5,
      hsnCode: "123", // invalid: must be 4/6/8 digits
      images: [{ url: "javascript:alert(1)", altText: "Bad", isPrimary: true }],
      variants: [{ sku: "IBF-1", packSize: "5L", stock: 10 }],
      b2bTiers: [],
    });

    expect(badProduct.success).toBe(false);
    if (!badProduct.success) {
      const { fieldErrors } = extractZodFieldErrors(badProduct.error);
      expect(fieldErrors.b2bBasePricePaise).toBeDefined();
      expect(fieldErrors.retailMaxQty).toBeDefined();
      expect(fieldErrors.hsnCode).toBeDefined();
      expect(fieldErrors["images.0.url"]).toBeDefined();
    }
  });

  it("requires carrier and tracking number when marking order SHIPPED", () => {
    const badShip = adminOrderUpdateSchema.safeParse({
      fulfillmentStatus: "SHIPPED",
      carrierName: "",
      trackingNumber: "",
    });
    expect(badShip.success).toBe(false);
  });

  it("validates global StoreConfig GST rate, Razorpay mode toggle, authority signature URL, and formats invoice amount in Indian words", () => {
    expect(
      storeConfigUpdateSchema.safeParse({
        defaultGstRate: 18,
        razorpayEnabled: false,
        shopPickupAddress: "Shop 4, IBF Hub, Pune 411001",
        authoritySignatureUrl: "/uploads/sig-ibf.png",
      }).success
    ).toBe(true);
    expect(
      adminOrderUpdateSchema.safeParse({ action: "MARK_PAID" }).success
    ).toBe(true);
    expect(
      storeConfigUpdateSchema.safeParse({
        defaultGstRate: 18,
        authoritySignatureUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);
    expect(storeConfigUpdateSchema.safeParse({ defaultGstRate: 35 }).success).toBe(false);
    expect(storeConfigUpdateSchema.safeParse({ defaultGstRate: -1 }).success).toBe(false);
    expect(formatPaiseInWords(807120)).toBe(
      "Eight Thousand Seventy One Rupees and Twenty Paise Only"
    );
  });
});
