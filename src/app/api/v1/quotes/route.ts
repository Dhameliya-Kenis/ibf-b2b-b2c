import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidateAdminQuotesCache } from "@/lib/server/catalog-cache";
import { quoteInquirySchema } from "@/lib/core/schemas";
import { rupeesToPaise } from "@/lib/core/format";
import { jsonError, requireRole, zodErrorResponse } from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["BUSINESS_B2B", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const quotes = await prisma.quoteInquiry.findMany({
    where: { userId: auth.user.id },
    orderBy: { createdAt: "desc" },
    include: { product: { select: { title: true, slug: true } } },
  });

  return NextResponse.json({ quotes });
}

export async function POST(req: Request) {
  const auth = await requireRole(req, ["BUSINESS_B2B", "ADMIN"]);
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = quoteInquirySchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const d = parsed.data;
  const product = await prisma.product.findUnique({
    where: { id: d.productId },
  });
  if (!product) {
    return jsonError("Product not found", 404);
  }

  const quote = await prisma.quoteInquiry.create({
    data: {
      userId: auth.user.id,
      productId: d.productId,
      variantId: d.variantId ?? null,
      companyName: d.companyName,
      contactEmail: d.contactEmail,
      contactPhone: d.contactPhone ?? null,
      requestedQty: d.requestedQty,
      targetPricePaise: d.targetPriceInr ? rupeesToPaise(d.targetPriceInr) : null,
      notes: d.notes ?? null,
    },
  });

  invalidateAdminQuotesCache();
  return NextResponse.json({ quote }, { status: 201 });
}
