import { prisma } from "./prisma";
import {
  getCachedStoreConfig,
  invalidateAdminOrdersCache,
} from "./catalog-cache";

export const STORE_PICKUP_WINDOW_DAYS = 7;
export const STORE_PICKUP_WINDOW_MS =
  STORE_PICKUP_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export async function getShopPickupDetails() {
  const config = await getCachedStoreConfig();
  const legalName =
    process.env.SELLER_LEGAL_NAME || "Ilentine Beltin Filtec";
  const gstin = process.env.SELLER_GSTIN || "27AABCI1234F1Z5";
  const stateCode = process.env.WAREHOUSE_STATE_CODE || "27";
  const address =
    config.shopPickupAddress?.trim() ||
    process.env.SELLER_ADDRESS ||
    "Plot 18, Industrial Formulation Park, Maharashtra 411001";

  return {
    legalName,
    gstin,
    stateCode,
    address,
    razorpayEnabled: config.razorpayEnabled,
    pickupWindowDays: STORE_PICKUP_WINDOW_DAYS,
  };
}

export function isStorePickupExpired(order: {
  paymentMode: string;
  paymentStatus: string;
  status: string;
  createdAt: Date;
  expiresAt?: Date | null;
}): boolean {
  if (order.paymentMode !== "STORE_PICKUP") return false;
  if (order.paymentStatus !== "PENDING") return false;
  if (order.status === "DISCARDED") return true;
  if (order.status !== "PENDING_PAYMENT" && order.status !== "PROCESSING") {
    return false;
  }
  const now = Date.now();
  const cutoff = order.expiresAt
    ? new Date(order.expiresAt).getTime()
    : new Date(order.createdAt).getTime() + STORE_PICKUP_WINDOW_MS;
  return now >= cutoff;
}

/**
 * Transitions unpaid Store Pickup orders older than 7 days to DISCARDED so both
 * Admin and Customer views consistently reflect expired counter-pickup orders.
 */
export async function discardExpiredPickupOrders(): Promise<number> {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - STORE_PICKUP_WINDOW_MS);

  const result = await prisma.order.updateMany({
    where: {
      paymentMode: "STORE_PICKUP",
      paymentStatus: "PENDING",
      status: { in: ["PENDING_PAYMENT", "PROCESSING"] },
      OR: [
        { expiresAt: { lt: now } },
        { expiresAt: null, createdAt: { lt: sevenDaysAgo } },
      ],
    },
    data: {
      status: "DISCARDED",
    },
  });

  if (result.count > 0) {
    invalidateAdminOrdersCache();
  }

  return result.count;
}
