import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { invalidateAuthUserCache } from "@/lib/server/auth";
import { invalidateAdminB2BCache } from "@/lib/server/catalog-cache";
import { b2bOnboardingSchema } from "@/lib/core/schemas";
import { INDIAN_STATES, extractStateCodeFromGstin } from "@/lib/core/format";
import { jsonError, requireAuth, zodErrorResponse } from "@/lib/server/api-helpers";

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = b2bOnboardingSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const data = parsed.data;
  const gstStateCode = extractStateCodeFromGstin(data.gstin);
  if (!gstStateCode) {
    return jsonError("Invalid GSTIN state prefix", 422);
  }

  const existingGstin = await prisma.b2BProfile.findFirst({
    where: {
      gstin: data.gstin,
      NOT: { userId: auth.user.id },
    },
  });
  if (existingGstin) {
    return jsonError("This GSTIN is already registered to another business account.", 409);
  }

  const billing = data.billingAddress;
  const shipping = data.shippingSameAsBilling
    ? { ...billing, type: "SHIPPING" as const, label: "Primary Shipping" }
    : data.shippingAddress ?? { ...billing, type: "SHIPPING" as const };

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: auth.user.id },
      data: {
        role: auth.user.role === "ADMIN" ? "ADMIN" : "BUSINESS_B2B",
        b2bStatus: "PENDING",
      },
    });

    const profile = await tx.b2BProfile.upsert({
      where: { userId: auth.user.id },
      create: {
        userId: auth.user.id,
        companyName: data.companyName,
        gstin: data.gstin,
        stateCode: gstStateCode,
        contactName: data.contactName,
        contactPhone: data.contactPhone,
      },
      update: {
        companyName: data.companyName,
        gstin: data.gstin,
        stateCode: gstStateCode,
        contactName: data.contactName,
        contactPhone: data.contactPhone,
        reviewNotes: null,
        reviewedAt: null,
      },
    });

    await tx.address.updateMany({
      where: { userId: auth.user.id, type: "BILLING" },
      data: { isDefault: false },
    });

    await tx.address.create({
      data: {
        userId: auth.user.id,
        label: billing.label || "Registered Billing",
        type: "BILLING",
        fullName: billing.fullName,
        phone: billing.phone,
        line1: billing.line1,
        line2: billing.line2 ?? null,
        city: billing.city,
        stateCode: billing.stateCode,
        stateName: INDIAN_STATES[billing.stateCode] ?? billing.stateCode,
        postalCode: billing.postalCode,
        country: "India",
        isDefault: true,
      },
    });

    await tx.address.updateMany({
      where: { userId: auth.user.id, type: "SHIPPING" },
      data: { isDefault: false },
    });

    await tx.address.create({
      data: {
        userId: auth.user.id,
        label: shipping.label || "Warehouse / Shipping",
        type: "SHIPPING",
        fullName: shipping.fullName,
        phone: shipping.phone,
        line1: shipping.line1,
        line2: shipping.line2 ?? null,
        city: shipping.city,
        stateCode: shipping.stateCode,
        stateName: INDIAN_STATES[shipping.stateCode] ?? shipping.stateCode,
        postalCode: shipping.postalCode,
        country: "India",
        isDefault: true,
      },
    });

    return { user, profile };
  });

  invalidateAuthUserCache(auth.user.id);
  invalidateAdminB2BCache();

  return NextResponse.json(
    {
      message:
        "B2B wholesale application submitted. Wholesale pricing activates once verified by our team.",
      b2bStatus: updated.user.b2bStatus,
      profile: updated.profile,
    },
    { status: 201 }
  );
}
