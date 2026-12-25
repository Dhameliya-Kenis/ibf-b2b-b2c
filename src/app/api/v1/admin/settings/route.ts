import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import {
  getCachedStoreConfig,
  invalidateStoreConfigCache,
} from "@/lib/server/catalog-cache";
import { storeConfigUpdateSchema } from "@/lib/core/schemas";
import { emitStoreConfigUpdated } from "@/lib/server/store-events";
import {
  jsonError,
  requireRole,
  zodErrorResponse,
} from "@/lib/server/api-helpers";

export async function GET(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  const settings = await getCachedStoreConfig();
  return NextResponse.json({ settings });
}

export async function PUT(req: Request) {
  const auth = await requireRole(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = storeConfigUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const {
    defaultGstRate,
    razorpayEnabled,
    shopPickupAddress,
    authoritySignatureUrl,
  } = parsed.data;

  const settings = await prisma.$transaction(async (tx) => {
    const cfg = await tx.storeConfig.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        defaultGstRate,
        razorpayEnabled,
        ...(shopPickupAddress !== undefined ? { shopPickupAddress } : {}),
        ...(authoritySignatureUrl !== undefined
          ? { authoritySignatureUrl }
          : {}),
        updatedBy: auth.user.email,
      },
      update: {
        defaultGstRate,
        razorpayEnabled,
        ...(shopPickupAddress !== undefined ? { shopPickupAddress } : {}),
        ...(authoritySignatureUrl !== undefined
          ? { authoritySignatureUrl }
          : {}),
        updatedBy: auth.user.email,
      },
    });

    // Keep all catalog products aligned to the single global GST rate
    await tx.product.updateMany({
      data: { gstRatePercent: defaultGstRate },
    });

    return cfg;
  });

  invalidateStoreConfigCache();
  emitStoreConfigUpdated(settings.updatedAt.toISOString());
  return NextResponse.json({ settings });
}
