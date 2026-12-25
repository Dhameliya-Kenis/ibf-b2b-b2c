import { describe, expect, it } from "vitest";
import { generateCatalogCsvTemplate, parseCatalogCsv } from "@/lib/core/csv";

describe("IBF Catalog CSV Parser", () => {
  it("parses generated multi-pack template (5L, 10L, 20L) cleanly", () => {
    const template = generateCatalogCsvTemplate();
    const { rows, errors } = parseCatalogCsv(template);

    expect(errors).toEqual([]);
    expect(rows).toHaveLength(3);
    expect(rows[0]?.slug).toBe("ibf-cloth-wash-liquid");
    expect(rows[0]?.sku).toBe("IBF-TMPL-5L");
    expect(rows[0]?.retailMaxQty).toBe(4);
    expect(rows[1]?.sku).toBe("IBF-TMPL-10L");
    expect(rows[2]?.sku).toBe("IBF-TMPL-20L");
    expect(rows[2]?.retailMaxQty).toBe(1);
    expect(rows[2]?.b2cPricePaise).toBe(310000);
    expect(rows[2]?.hsnCode).toBe("34029011");
  });

  it("reports validation errors for every invalid row without silently defaulting missing required fields", () => {
    const badCsv = [
      "slug,title,categorySlug,status,b2cPriceInr,b2bBasePriceInr,gstRatePercent,retailMaxQty,moq,hsnCode,sku,packSize,size,color,stock,sustainabilityNote",
      // Row 2: empty title, B2B > B2C, invalid HSN, empty stock
      "bad-item-1,,laundry-care,ACTIVE,500,600,18,4,5,ABC,IBF-SKU-1,5L,5L,Fresh,,Note",
      // Row 3: missing packSize, missing moq, empty retailMaxQty
      "bad-item-2,IBF Wash 2,laundry-care,ACTIVE,900,700,18,,,,IBF-SKU-2,,10L,Lemon,25,Note",
    ].join("\n");

    const { rows, errors } = parseCatalogCsv(badCsv);
    expect(rows).toHaveLength(0);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("Row 2");
    expect(errors[0]).toContain("title is required");
    expect(errors[0]).toContain("stock is required");
    expect(errors[1]).toContain("Row 3");
    expect(errors[1]).toContain("retailMaxQty is required");
    expect(errors[1]).toContain("moq is required");
    expect(errors[1]).toContain("packSize is required");
  });

  it("rejects CSV missing required header columns", () => {
    const missingHeaderCsv = [
      "slug,title,categorySlug,status,b2cPriceInr,b2bBasePriceInr,sku",
      "ibf-test,IBF Test,laundry-care,ACTIVE,900,700,IBF-TST-5L",
    ].join("\n");

    const { rows, errors } = parseCatalogCsv(missingHeaderCsv);
    expect(rows).toHaveLength(0);
    expect(errors[0]).toContain("Missing required column header(s)");
    expect(errors[0]).toContain("stock");
  });
});
