import { z } from "zod";
import { HSN_REGEX, SKU_REGEX, SLUG_REGEX, rupeesToPaise, slugify } from "./format";

export const CSV_HEADERS = [
  "slug",
  "title",
  "categorySlug",
  "status",
  "b2cPriceInr",
  "b2bBasePriceInr",
  "gstRatePercent",
  "retailMaxQty",
  "moq",
  "hsnCode",
  "sku",
  "packSize",
  "size",
  "color",
  "stock",
  "sustainabilityNote",
] as const;

export const REQUIRED_CSV_COLUMNS = [
  "slug",
  "title",
  "categorySlug",
  "status",
  "b2cPriceInr",
  "b2bBasePriceInr",
  "retailMaxQty",
  "moq",
  "sku",
  "packSize",
  "stock",
] as const;

export interface ParsedCatalogCsvRow {
  slug: string;
  title: string;
  categorySlug: string;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  gstRatePercent: number | null;
  retailMaxQty: number;
  moq: number;
  hsnCode: string | null;
  sku: string;
  packSize: string;
  size: string | null;
  color: string | null;
  stock: number;
  sustainabilityNote: string | null;
}

const requiredNonEmpty = (field: string) =>
  z.string().trim().min(1, `${field} is required`);

const requiredNumberField = (
  field: string,
  opts: { min: number; max: number; integer?: boolean }
) =>
  z
    .string()
    .trim()
    .min(1, `${field} is required`)
    .transform((v, ctx) => {
      const num = Number(v);
      if (!Number.isFinite(num)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${field} must be a valid number`,
        });
        return z.NEVER;
      }
      if (opts.integer && !Number.isInteger(num)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${field} must be a whole number`,
        });
        return z.NEVER;
      }
      if (num < opts.min || num > opts.max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${field} must be between ${opts.min} and ${opts.max}`,
        });
        return z.NEVER;
      }
      return num;
    });

const csvRowSchema = z
  .object({
    slug: requiredNonEmpty("slug")
      .min(3, "slug must be at least 3 characters")
      .regex(SLUG_REGEX, "slug must be lowercase letters, numbers, and hyphens"),
    title: requiredNonEmpty("title").min(
      3,
      "title must be at least 3 characters"
    ),
    categorySlug: requiredNonEmpty("categorySlug")
      .min(2, "categorySlug must be at least 2 characters")
      .regex(SLUG_REGEX, "categorySlug must be lowercase hyphenated"),
    status: z
      .string()
      .trim()
      .min(1, "status is required (ACTIVE, DRAFT, or ARCHIVED)")
      .transform((v) => v.toUpperCase())
      .pipe(
        z.enum(["ACTIVE", "DRAFT", "ARCHIVED"], {
          message: "status must be ACTIVE, DRAFT, or ARCHIVED",
        })
      ),
    b2cPriceInr: requiredNumberField("b2cPriceInr", { min: 1, max: 1_000_000 }),
    b2bBasePriceInr: requiredNumberField("b2bBasePriceInr", {
      min: 1,
      max: 1_000_000,
    }),
    gstRatePercent: z
      .string()
      .trim()
      .optional()
      .default("")
      .transform((v, ctx) => {
        if (!v) return null;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > 28) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "gstRatePercent must be a whole number between 0 and 28",
          });
          return z.NEVER;
        }
        return n;
      }),
    retailMaxQty: requiredNumberField("retailMaxQty", {
      min: 1,
      max: 1000,
      integer: true,
    }),
    moq: requiredNumberField("moq", { min: 1, max: 10000, integer: true }),
    hsnCode: z.string().trim().optional().default(""),
    sku: requiredNonEmpty("sku")
      .toUpperCase()
      .min(3, "sku must be at least 3 characters")
      .regex(SKU_REGEX, "sku must use uppercase letters, numbers, and hyphens"),
    packSize: requiredNonEmpty("packSize").max(60),
    size: z.string().trim().optional().default(""),
    color: z.string().trim().optional().default(""),
    stock: requiredNumberField("stock", { min: 0, max: 100000, integer: true }),
    sustainabilityNote: z.string().trim().optional().default(""),
  })
  .superRefine((d, ctx) => {
    if (d.b2bBasePriceInr > d.b2cPriceInr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "b2bBasePriceInr cannot exceed b2cPriceInr",
        path: ["b2bBasePriceInr"],
      });
    }
    if (d.hsnCode && !HSN_REGEX.test(d.hsnCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "hsnCode must be 4, 6, or 8 digits",
        path: ["hsnCode"],
      });
    }
  });

export function escapeCsvCell(
  value: string | number | null | undefined
): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCatalogCsvTemplate(): string {
  const sampleRows = [
    [
      "ibf-cloth-wash-liquid",
      "IBF Pro-Enzyme Cloth Washing Liquid",
      "laundry-care",
      "ACTIVE",
      "890",
      "710",
      "18",
      "4",
      "5",
      "34029011",
      "IBF-TMPL-5L",
      "5 Liter Jerrycan",
      "5L",
      "Fresh Alpine",
      "120",
      "Biodegradable plant-derived surfactants, phosphate-free",
    ],
    [
      "ibf-cloth-wash-liquid",
      "IBF Pro-Enzyme Cloth Washing Liquid",
      "laundry-care",
      "ACTIVE",
      "1650",
      "1320",
      "18",
      "3",
      "4",
      "34029011",
      "IBF-TMPL-10L",
      "10 Liter Jerrycan",
      "10L",
      "Fresh Alpine",
      "85",
      "Biodegradable plant-derived surfactants, phosphate-free",
    ],
    [
      "ibf-cloth-wash-liquid",
      "IBF Pro-Enzyme Cloth Washing Liquid",
      "laundry-care",
      "ACTIVE",
      "3100",
      "2480",
      "18",
      "1",
      "2",
      "34029011",
      "IBF-TMPL-20L",
      "20 Liter Commercial Drum",
      "20L",
      "Fresh Alpine",
      "40",
      "Biodegradable plant-derived surfactants, phosphate-free",
    ],
  ];
  return [
    CSV_HEADERS.join(","),
    ...sampleRows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\n");
}

export function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCatalogRawObjects(
  rawHeaders: string[],
  rawRows: Array<{ rowNumber: number; values: Record<string, string> }>
): {
  rows: ParsedCatalogCsvRow[];
  errors: string[];
} {
  const headers = rawHeaders.map((h) => h.trim());
  const missingHeaders = REQUIRED_CSV_COLUMNS.filter(
    (col) => !headers.includes(col)
  );
  if (missingHeaders.length > 0) {
    return {
      rows: [],
      errors: [
        `Missing required column header(s): ${missingHeaders.join(", ")}`,
      ],
    };
  }

  if (rawRows.length === 0) {
    return {
      rows: [],
      errors: ["File must contain at least one product data row."],
    };
  }

  const rows: ParsedCatalogCsvRow[] = [];
  const errors: string[] = [];
  const seenSkus = new Map<string, number>();

  for (const item of rawRows) {
    const rawObj: Record<string, string> = {};
    headers.forEach((h) => {
      if (!h) return;
      rawObj[h] = String(item.values[h] ?? "").trim();
    });

    const rowLabel =
      rawObj.title || rawObj.slug || rawObj.sku;
    const rowPrefix = rowLabel
      ? `Row ${item.rowNumber} (${rowLabel})`
      : `Row ${item.rowNumber}`;

    const parsed = csvRowSchema.safeParse(rawObj);
    if (!parsed.success) {
      errors.push(
        `${rowPrefix}: ${parsed.error.issues
          .map((e) => e.message)
          .join("; ")}`
      );
      continue;
    }

    const d = parsed.data;
    const upperSku = d.sku.toUpperCase();
    const firstRow = seenSkus.get(upperSku);
    if (firstRow !== undefined) {
      errors.push(
        `${rowPrefix}: Duplicate SKU "${upperSku}" (already present on row ${firstRow})`
      );
      continue;
    }
    seenSkus.set(upperSku, item.rowNumber);

    rows.push({
      slug: slugify(d.slug),
      title: d.title,
      categorySlug: slugify(d.categorySlug),
      status: d.status,
      b2cPricePaise: rupeesToPaise(d.b2cPriceInr),
      b2bBasePricePaise: rupeesToPaise(d.b2bBasePriceInr),
      gstRatePercent: d.gstRatePercent,
      retailMaxQty: d.retailMaxQty,
      moq: d.moq,
      hsnCode: d.hsnCode || null,
      sku: upperSku,
      packSize: d.packSize,
      size: d.size || null,
      color: d.color || null,
      stock: d.stock,
      sustainabilityNote: d.sustainabilityNote || null,
    });
  }

  return { rows, errors };
}

export function parseCatalogCsv(csvText: string): {
  rows: ParsedCatalogCsvRow[];
  errors: string[];
} {
  const cleanText = csvText.replace(/^\uFEFF/, "");
  const lines = cleanText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      rows: [],
      errors: ["File must contain a header row and at least one product data row."],
    };
  }

  const headers = splitCsvLine(lines[0]!).map((h) => h.trim());
  const rawRows: Array<{ rowNumber: number; values: Record<string, string> }> =
    [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]!);
    const values: Record<string, string> = {};
    headers.forEach((h, idx) => {
      values[h] = cells[idx] ?? "";
    });
    rawRows.push({ rowNumber: i + 1, values });
  }

  return parseCatalogRawObjects(headers, rawRows);
}
