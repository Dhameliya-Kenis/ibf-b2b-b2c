import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidateAuthUserCache } from "@/lib/server/auth";
import { invalidateAdminB2BCache } from "@/lib/server/catalog-cache";
import { adminB2BDecisionSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { userId } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = adminB2BDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: { b2bProfile: true },
  });
  if (!target || !target.b2bProfile) {
    return jsonError("B2B profile not found for this user", 404);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { b2bStatus: parsed.data.status },
      select: { id: true, email: true, name: true, b2bStatus: true },
    });

    const profile = await tx.b2BProfile.update({
      where: { userId },
      data: {
        reviewNotes: parsed.data.reviewNotes ?? null,
        reviewedAt: new Date(),
        reviewedById: auth.user.id,
      },
    });

    return { ...user, b2bProfile: profile };
  });

  invalidateAuthUserCache(userId);
  invalidateAdminB2BCache();
  return NextResponse.json({ account: updated });
}
