import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { addressSchema } from "@/lib/core/schemas";
import { INDIAN_STATES } from "@/lib/core/format";
import { jsonError, requireAuth, zodErrorResponse } from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const addresses = await prisma.address.findMany({
    where: { userId: auth.user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ addresses });
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = addressSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const d = parsed.data;

  const address = await prisma.$transaction(async (tx) => {
    if (d.isDefault) {
      await tx.address.updateMany({
        where: { userId: auth.user.id, type: d.type },
        data: { isDefault: false },
      });
    }
    return tx.address.create({
      data: {
        userId: auth.user.id,
        label: d.label,
        type: d.type,
        fullName: d.fullName,
        phone: d.phone,
        line1: d.line1,
        line2: d.line2 ?? null,
        city: d.city,
        stateCode: d.stateCode,
        stateName: INDIAN_STATES[d.stateCode] ?? d.stateCode,
        postalCode: d.postalCode,
        country: d.country,
        isDefault: d.isDefault,
      },
    });
  });

  return NextResponse.json({ address }, { status: 201 });
}
