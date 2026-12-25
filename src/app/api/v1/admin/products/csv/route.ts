import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/server/prisma";
import {
  getCachedStoreConfig,
  invalidateCatalogCache,
} from "@/lib/server/catalog-cache";
import {
  CSV_HEADERS,
  escapeCsvCell,
  generateCatalogCsvTemplate,
  parseCatalogCsv,
  parseCatalogRawObjects,
  splitCsvLine,
} from "@/lib/core/csv";
import { jsonError, requireRole } from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const templateParam = searchParams.get("template");
  if (templateParam === "1") {
    const csv = generateCatalogCsvTemplate();
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ibf-catalog-template.csv"',
      },
    });
  }
  if (templateParam === "xlsx") {
    const csv = generateCatalogCsvTemplate();
    const sheetRows = csv
      .split("\n")
      .map((line) => splitCsvLine(line));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, "IBF Catalog");
    const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new NextResponse(new Uint8Array(xlsxBuf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="ibf-catalog-template.xlsx"',
      },
    });
  }

  const [products, storeConfig] = await Promise.all([
    prisma.product.findMany({
      include: { category: true, variants: true },
      orderBy: { createdAt: "desc" },
    }),
    getCachedStoreConfig(),
  ]);

  const lines: string[] = [CSV_HEADERS.join(",")];
  for (const p of products) {
    for (const v of p.variants) {
      const b2cPaise = v.b2cPriceOverridePaise ?? p.b2cPricePaise;
      const b2bPaise = v.b2bPriceOverridePaise ?? p.b2bBasePricePaise;
      lines.push(
        [
          p.slug,
          p.title,
          p.category.slug,
          p.status,
          (b2cPaise / 100).toFixed(2),
          (b2bPaise / 100).toFixed(2),
          storeConfig.defaultGstRate,
          v.retailMaxQtyOverride ?? p.retailMaxQty,
          v.moqOverride ?? p.moq,
          p.hsnCode ?? "",
          v.sku,
          v.packSize ?? "",
          v.size ?? "",
          v.color ?? "",
          v.stock,
          p.sustainabilityNote ?? "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ibf-catalog-export.csv"',
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const contentType = req.headers.get("content-type") || "";
  let rows: ReturnType<typeof parseCatalogCsv>["rows"] = [];
  let errors: string[] = [];

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return jsonError("Please upload a .csv or Excel (.xlsx / .xls) file.", 400);
    }
    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls");
    const isCsv = lowerName.endsWith(".csv");

    if (!isExcel && !isCsv) {
      return jsonError(
        "Unsupported file type. Upload a .csv, .xlsx, or .xls file.",
        415
      );
    }

    if (isExcel) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const wb = XLSX.read(buffer, { type: "buffer" });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        return jsonError("Uploaded Excel workbook contains no sheets.", 422, {
          errors: ["Excel workbook contains no sheets."],
        });
      }
      const ws = wb.Sheets[firstSheetName]!;
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: false,
        defval: "",
      });
      if (matrix.length < 2) {
        return jsonError(
          "Excel sheet must contain a header row and at least one product data row.",
          422,
          {
            errors: [
              "Excel sheet must contain a header row and at least one product data row.",
            ],
          }
        );
      }
      const headers = (matrix[0] ?? []).map((cell) => String(cell ?? "").trim());
      const rawRows: Array<{
        rowNumber: number;
        values: Record<string, string>;
      }> = [];
      for (let r = 1; r < matrix.length; r++) {
        const rowArr = matrix[r] ?? [];
        const hasAnyValue = rowArr.some((c) => String(c ?? "").trim() !== "");
        if (!hasAnyValue) continue;
        const values: Record<string, string> = {};
        headers.forEach((h, colIdx) => {
          if (!h) return;
          values[h] = String(rowArr[colIdx] ?? "").trim();
        });
        rawRows.push({ rowNumber: r + 1, values });
      }
      ({ rows, errors } = parseCatalogRawObjects(headers, rawRows));
    } else {
      const csvText = await file.text();
      ({ rows, errors } = parseCatalogCsv(csvText));
    }
  } else {
    let csvText = "";
    if (contentType.includes("application/json")) {
      const body = (await req.json()) as { csvText?: string };
      csvText = body.csvText ?? "";
    } else {
      csvText = await req.text();
    }
    ({ rows, errors } = parseCatalogCsv(csvText));
  }

  if (errors.length > 0) {
    return jsonError(
      `Import rejected: ${errors.length} validation issue(s) found. No products were added or updated in the database.`,
      422,
      { errors }
    );
  }

  const [categories, storeConfig] = await Promise.all([
    prisma.category.findMany(),
    getCachedStoreConfig(),
  ]);
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  const upsertedProductIds = new Set<string>();
  let upsertedVariants = 0;

  try {
    await prisma.$transaction(
      async (tx) => {
        for (const row of rows) {
        let categoryId = categoryBySlug.get(row.categorySlug);
        if (!categoryId) {
          const createdCat = await tx.category.create({
            data: {
              name: row.categorySlug
                .split("-")
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(" "),
              slug: row.categorySlug,
            },
          });
          categoryId = createdCat.id;
          categoryBySlug.set(row.categorySlug, categoryId);
        }

        const existingProduct = await tx.product.findUnique({
          where: { slug: row.slug },
        });

        let productId: string;
        if (existingProduct) {
          const updated = await tx.product.update({
            where: { id: existingProduct.id },
            data: {
              title: row.title,
              categoryId,
              status: row.status,
              gstRatePercent: storeConfig.defaultGstRate,
              ...(row.hsnCode ? { hsnCode: row.hsnCode } : {}),
              ...(row.sustainabilityNote
                ? { sustainabilityNote: row.sustainabilityNote }
                : {}),
            },
          });
          productId = updated.id;
        } else {
          const created = await tx.product.create({
            data: {
              slug: row.slug,
              title: row.title,
              description: `${row.title} formulated and supplied by Ilentine Beltin Filtec (IBF).`,
              categoryId,
              status: row.status,
              b2cPricePaise: row.b2cPricePaise,
              b2bBasePricePaise: row.b2bBasePricePaise,
              gstRatePercent: storeConfig.defaultGstRate,
              retailMaxQty: row.retailMaxQty,
              moq: row.moq,
              hsnCode: row.hsnCode,
              sustainabilityNote: row.sustainabilityNote,
              images: {
                create: [
                  {
                    url: "/images/products/real/pink-5l-1.jpg",
                    altText: row.title,
                    isPrimary: true,
                    sortOrder: 0,
                  },
                ],
              },
            },
          });
          productId = created.id;
        }
        upsertedProductIds.add(productId);

        const existingSkuOwner = await tx.productVariant.findUnique({
          where: { sku: row.sku },
          select: { productId: true },
        });
        if (existingSkuOwner && existingSkuOwner.productId !== productId) {
          throw new Error(
            `SKU "${row.sku}" already belongs to another product slug.`
          );
        }

        await tx.productVariant.upsert({
          where: { sku: row.sku },
          create: {
            productId,
            sku: row.sku,
            packSize: row.packSize,
            size: row.size,
            color: row.color,
            stock: row.stock,
            b2cPriceOverridePaise: row.b2cPricePaise,
            b2bPriceOverridePaise: row.b2bBasePricePaise,
            retailMaxQtyOverride: row.retailMaxQty,
            moqOverride: row.moq,
          },
          update: {
            packSize: row.packSize,
            size: row.size,
            color: row.color,
            stock: row.stock,
            b2cPriceOverridePaise: row.b2cPricePaise,
            b2bPriceOverridePaise: row.b2bBasePricePaise,
            retailMaxQtyOverride: row.retailMaxQty,
            moqOverride: row.moq,
          },
        });
        upsertedVariants++;
        }
      },
      { maxWait: 10_000, timeout: 25_000 }
    );
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to import catalog",
      422
    );
  }

  invalidateCatalogCache();
  return NextResponse.json({
    importedRows: rows.length,
    upsertedProducts: upsertedProductIds.size,
    upsertedVariants,
  });
}
