import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidatePoliciesCache } from "@/lib/server/catalog-cache";
import { policyUpdateSchema } from "@/lib/core/schemas";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function PUT(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { slug } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = policyUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const policy = await prisma.policyPage.upsert({
    where: { slug },
    create: {
      slug,
      title: parsed.data.title,
      content: parsed.data.content,
      updatedBy: auth.user.email,
    },
    update: {
      title: parsed.data.title,
      content: parsed.data.content,
      updatedBy: auth.user.email,
    },
  });

  invalidatePoliciesCache();
  return NextResponse.json({ policy });
}
