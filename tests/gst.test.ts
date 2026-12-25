import { describe, expect, it } from "vitest";
import { calculateGstBreakdown } from "@/lib/core/gst";
import { extractStateCodeFromGstin, isValidGstin } from "@/lib/core/format";

describe("GST & GSTIN Engine", () => {
  it("splits GST equally into CGST + SGST for intra-state orders", () => {
    const res = calculateGstBreakdown({
      taxableAmountPaise: 100000,
      gstRatePercent: 12,
      sellerStateCode: "27",
      buyerStateCode: "27",
    });

    expect(res.taxType).toBe("INTRA_STATE");
    expect(res.cgstRatePercent).toBe(6);
    expect(res.sgstRatePercent).toBe(6);
    expect(res.igstRatePercent).toBe(0);
    expect(res.cgstPaise).toBe(6000);
    expect(res.sgstPaise).toBe(6000);
    expect(res.totalTaxPaise).toBe(12000);
    expect(res.grandTotalPaise).toBe(112000);
  });

  it("handles odd paise tax totals cleanly so cgst + sgst equals totalTaxPaise", () => {
    const res = calculateGstBreakdown({
      taxableAmountPaise: 101,
      gstRatePercent: 5,
      sellerStateCode: "27",
      buyerStateCode: "27",
    });

    expect(res.totalTaxPaise).toBe(5);
    expect(res.cgstPaise + res.sgstPaise).toBe(res.totalTaxPaise);
    expect(res.grandTotalPaise).toBe(106);
  });

  it("charges full IGST for inter-state orders", () => {
    const res = calculateGstBreakdown({
      taxableAmountPaise: 250000,
      gstRatePercent: 18,
      sellerStateCode: "27",
      buyerStateCode: "29",
    });

    expect(res.taxType).toBe("INTER_STATE");
    expect(res.cgstPaise).toBe(0);
    expect(res.sgstPaise).toBe(0);
    expect(res.igstPaise).toBe(45000);
    expect(res.grandTotalPaise).toBe(295000);
  });

  it("validates 15-character GSTIN format and state code", () => {
    expect(isValidGstin("27AABCU9603R1ZM")).toBe(true);
    expect(extractStateCodeFromGstin("29AABCU9603R1ZM")).toBe("29");
    expect(isValidGstin("99AABCU9603R1ZM")).toBe(false);
    expect(isValidGstin("INVALID")).toBe(false);
  });
});
