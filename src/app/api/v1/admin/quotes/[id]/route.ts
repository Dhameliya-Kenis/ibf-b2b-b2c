import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { invalidateAdminQuotesCache } from "@/lib/server/catalog-cache";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

const quoteUpdateSchema = z.object({
  status: z.enum(["OPEN", "RESPONDED", "CLOSED"]),
  adminResponse: z.string().trim().max(2000).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = quoteUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const quote = await prisma.quoteInquiry.update({
    where: { id },
    data: {
      status: parsed.data.status,
      adminResponse: parsed.data.adminResponse ?? null,
    },
    include: { product: { select: { id: true, title: true, slug: true } } },
  });

  invalidateAdminQuotesCache();
  return NextResponse.json({ quote });
}
