import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidateCatalogCache } from "@/lib/server/catalog-cache";
import { bulkProductActionSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function POST(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = bulkProductActionSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const statusMap = {
    PUBLISH: "ACTIVE",
    ARCHIVE: "ARCHIVED",
    DRAFT: "DRAFT",
  } as const;

  const targetStatus = statusMap[parsed.data.action];
  const result = await prisma.product.updateMany({
    where: { id: { in: parsed.data.productIds } },
    data: { status: targetStatus },
  });

  invalidateCatalogCache();
  return NextResponse.json({ updatedCount: result.count, status: targetStatus });
}
