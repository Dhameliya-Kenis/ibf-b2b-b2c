import type { GstBreakdown, TaxType } from "./types";

export interface CalculateGstInput {
  taxableAmountPaise: number;
  gstRatePercent: number;
  sellerStateCode: string;
  buyerStateCode: string;
}

/**
 * Pure GST tax calculator supporting Indian Intra-State (CGST + SGST)
 * and Inter-State (IGST) invoicing rules in integer paise.
 */
export function calculateGstBreakdown(input: CalculateGstInput): GstBreakdown {
  const taxable = Math.max(0, Math.round(input.taxableAmountPaise));
  const rate = Math.max(0, input.gstRatePercent);

  const sellerCode = input.sellerStateCode.trim();
  const buyerCode = input.buyerStateCode.trim();
  const taxType: TaxType =
    sellerCode.length > 0 && sellerCode === buyerCode
      ? "INTRA_STATE"
      : "INTER_STATE";

  const totalTaxPaise = Math.round((taxable * rate) / 100);

  if (taxType === "INTRA_STATE") {
    const cgstPaise = Math.floor(totalTaxPaise / 2);
    const sgstPaise = totalTaxPaise - cgstPaise;
    const halfRate = rate / 2;

    return {
      taxType,
      gstRatePercent: rate,
      cgstRatePercent: halfRate,
      sgstRatePercent: halfRate,
      igstRatePercent: 0,
      taxableAmountPaise: taxable,
      cgstPaise,
      sgstPaise,
      igstPaise: 0,
      totalTaxPaise,
      grandTotalPaise: taxable + totalTaxPaise,
    };
  }

  return {
    taxType,
    gstRatePercent: rate,
    cgstRatePercent: 0,
    sgstRatePercent: 0,
    igstRatePercent: rate,
    taxableAmountPaise: taxable,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: totalTaxPaise,
    totalTaxPaise,
    grandTotalPaise: taxable + totalTaxPaise,
  };
}
