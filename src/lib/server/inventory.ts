import { Prisma } from "@prisma/client";

export interface LockedVariantRow {
  id: string;
  sku: string;
  stock: number;
  reservedStock: number;
}

export interface StockReservationRequest {
  variantId: string;
  quantity: number;
}

export class InsufficientStockError extends Error {
  readonly variantId: string;
  readonly sku: string;
  readonly available: number;
  readonly requested: number;

  constructor(params: {
    variantId: string;
    sku: string;
    available: number;
    requested: number;
  }) {
    super(
      `Insufficient stock for SKU ${params.sku}: requested ${params.requested}, available ${params.available}`
    );
    this.name = "InsufficientStockError";
    this.variantId = params.variantId;
    this.sku = params.sku;
    this.available = params.available;
    this.requested = params.requested;
  }
}

export interface InventoryTxAdapter {
  lockVariantsForUpdate: (variantIds: string[]) => Promise<LockedVariantRow[]>;
  findExpiredHeldReservations: (
    variantIds: string[],
    now: Date
  ) => Promise<Array<{ id: string; orderId: string; variantId: string; quantity: number }>>;
  markReservationsExpired: (reservationIds: string[]) => Promise<void>;
  markOrdersExpired: (orderIds: string[]) => Promise<void>;
  decrementReservedStock: (variantId: string, qty: number) => Promise<void>;
  incrementReservedStock: (variantId: string, qty: number) => Promise<void>;
  createHeldReservations: (
    orderId: string,
    items: StockReservationRequest[],
    expiresAt: Date
  ) => Promise<void>;
}

/**
 * Pure transactional reservation coordinator that locks variants in ascending ID
 * order, releases expired unpaid holds, validates available stock, and reserves
 * stock atomically.
 */
export async function reserveStockAtomically(params: {
  adapter: InventoryTxAdapter;
  orderId: string;
  items: StockReservationRequest[];
  now?: Date;
  holdDurationMs?: number;
}): Promise<{ expiresAt: Date }> {
  const now = params.now ?? new Date();
  const holdDurationMs = params.holdDurationMs ?? 15 * 60 * 1000;
  const expiresAt = new Date(now.getTime() + holdDurationMs);

  // Sort variant IDs deterministically to prevent deadlocks across concurrent checkouts.
  const aggregated = new Map<string, number>();
  for (const item of params.items) {
    if (item.quantity <= 0) continue;
    aggregated.set(
      item.variantId,
      (aggregated.get(item.variantId) ?? 0) + item.quantity
    );
  }
  const sortedIds = [...aggregated.keys()].sort();
  if (sortedIds.length === 0) {
    throw new Error("Cannot reserve stock for an empty item list.");
  }

  const lockedRows = await params.adapter.lockVariantsForUpdate(sortedIds);
  const rowMap = new Map(lockedRows.map((r) => [r.id, { ...r }]));

  // Release any expired unpaid holds on the locked variants before checking availability.
  const expiredHolds = await params.adapter.findExpiredHeldReservations(
    sortedIds,
    now
  );

  if (expiredHolds.length > 0) {
    const expiredIds = expiredHolds.map((h) => h.id);
    const expiredOrderIds = [...new Set(expiredHolds.map((h) => h.orderId))];
    const releasedByVariant = new Map<string, number>();

    for (const hold of expiredHolds) {
      releasedByVariant.set(
        hold.variantId,
        (releasedByVariant.get(hold.variantId) ?? 0) + hold.quantity
      );
    }

    await params.adapter.markReservationsExpired(expiredIds);
    await params.adapter.markOrdersExpired(expiredOrderIds);

    for (const [variantId, releasedQty] of releasedByVariant.entries()) {
      await params.adapter.decrementReservedStock(variantId, releasedQty);
      const row = rowMap.get(variantId);
      if (row) {
        row.reservedStock = Math.max(0, row.reservedStock - releasedQty);
      }
    }
  }

  for (const variantId of sortedIds) {
    const requested = aggregated.get(variantId)!;
    const row = rowMap.get(variantId);
    if (!row) {
      throw new Error(`Variant ${variantId} not found.`);
    }
    const available = row.stock - row.reservedStock;
    if (available < requested) {
      throw new InsufficientStockError({
        variantId,
        sku: row.sku,
        available: Math.max(0, available),
        requested,
      });
    }
  }

  const normalizedItems = sortedIds.map((variantId) => ({
    variantId,
    quantity: aggregated.get(variantId)!,
  }));

  for (const item of normalizedItems) {
    await params.adapter.incrementReservedStock(item.variantId, item.quantity);
  }

  await params.adapter.createHeldReservations(
    params.orderId,
    normalizedItems,
    expiresAt
  );

  return { expiresAt };
}

export function createPrismaInventoryAdapter(
  tx: Prisma.TransactionClient
): InventoryTxAdapter {
  return {
    async lockVariantsForUpdate(variantIds: string[]) {
      return tx.$queryRaw<LockedVariantRow[]>`
        SELECT id, sku, stock, "reservedStock"
        FROM "ProductVariant"
        WHERE id IN (${Prisma.join(variantIds)})
        ORDER BY id ASC
        FOR UPDATE
      `;
    },
    async findExpiredHeldReservations(variantIds: string[], now: Date) {
      return tx.inventoryReservation.findMany({
        where: {
          variantId: { in: variantIds },
          status: "HELD",
          expiresAt: { lt: now },
        },
        select: { id: true, orderId: true, variantId: true, quantity: true },
      });
    },
    async markReservationsExpired(reservationIds: string[]) {
      await tx.inventoryReservation.updateMany({
        where: { id: { in: reservationIds } },
        data: { status: "EXPIRED" },
      });
    },
    async markOrdersExpired(orderIds: string[]) {
      await tx.order.updateMany({
        where: {
          id: { in: orderIds },
          status: "PENDING_PAYMENT",
        },
        data: { status: "EXPIRED" },
      });
    },
    async decrementReservedStock(variantId: string, qty: number) {
      await tx.$executeRaw`
        UPDATE "ProductVariant"
        SET "reservedStock" = GREATEST(0, "reservedStock" - ${qty})
        WHERE id = ${variantId}
      `;
    },
    async incrementReservedStock(variantId: string, qty: number) {
      await tx.productVariant.update({
        where: { id: variantId },
        data: { reservedStock: { increment: qty } },
      });
    },
    async createHeldReservations(
      orderId: string,
      items: StockReservationRequest[],
      expiresAt: Date
    ) {
      await tx.inventoryReservation.createMany({
        data: items.map((item) => ({
          orderId,
          variantId: item.variantId,
          quantity: item.quantity,
          status: "HELD",
          expiresAt,
        })),
      });
    },
  };
}

/**
 * Transitions an order's HELD reservations to CONFIRMED and deducts physical stock
 * atomically inside the caller's transaction. Idempotent if already confirmed.
 */
export async function confirmOrderReservations(
  tx: Prisma.TransactionClient,
  orderId: string
): Promise<void> {
  const held = await tx.inventoryReservation.findMany({
    where: { orderId, status: "HELD" },
    orderBy: { variantId: "asc" },
  });

  if (held.length === 0) return;

  const variantIds = [...new Set(held.map((h) => h.variantId))].sort();
  await tx.$queryRaw`
    SELECT id FROM "ProductVariant"
    WHERE id IN (${Prisma.join(variantIds)})
    ORDER BY id ASC
    FOR UPDATE
  `;

  for (const res of held) {
    await tx.$executeRaw`
      UPDATE "ProductVariant"
      SET
        stock = GREATEST(0, stock - ${res.quantity}),
        "reservedStock" = GREATEST(0, "reservedStock" - ${res.quantity})
      WHERE id = ${res.variantId}
    `;
  }

  await tx.inventoryReservation.updateMany({
    where: { id: { in: held.map((h) => h.id) } },
    data: { status: "CONFIRMED" },
  });
}

/**
 * Atomically locks variants in ascending ID order, validates unreserved stock,
 * and deducts physical stock directly (used for Store Pickup "Mark as Paid"
 * or when a prior hold expired before late payment capture).
 */
export async function deductUnreservedOrderStock(
  tx: Prisma.TransactionClient,
  items: Array<{ variantId: string | null; quantity: number }>
): Promise<void> {
  const aggregated = new Map<string, number>();
  for (const item of items) {
    if (!item.variantId || item.quantity <= 0) continue;
    aggregated.set(
      item.variantId,
      (aggregated.get(item.variantId) ?? 0) + item.quantity
    );
  }
  const sortedIds = [...aggregated.keys()].sort();
  if (sortedIds.length === 0) return;

  const lockedRows = await tx.$queryRaw<LockedVariantRow[]>`
    SELECT id, sku, stock, "reservedStock"
    FROM "ProductVariant"
    WHERE id IN (${Prisma.join(sortedIds)})
    ORDER BY id ASC
    FOR UPDATE
  `;
  const rowMap = new Map(lockedRows.map((r) => [r.id, r]));

  for (const variantId of sortedIds) {
    const requested = aggregated.get(variantId)!;
    const row = rowMap.get(variantId);
    if (!row) {
      throw new Error(`Variant ${variantId} not found.`);
    }
    const available = row.stock - row.reservedStock;
    if (available < requested) {
      throw new InsufficientStockError({
        variantId,
        sku: row.sku,
        available: Math.max(0, available),
        requested,
      });
    }
  }

  for (const variantId of sortedIds) {
    const qty = aggregated.get(variantId)!;
    await tx.$executeRaw`
      UPDATE "ProductVariant"
      SET stock = GREATEST(0, stock - ${qty})
      WHERE id = ${variantId}
    `;
  }
}

/**
 * Releases HELD reservations on payment failure / cancellation.
 */
export async function releaseOrderReservations(
  tx: Prisma.TransactionClient,
  orderId: string,
  targetStatus: "RELEASED" | "EXPIRED" = "RELEASED"
): Promise<void> {
  const held = await tx.inventoryReservation.findMany({
    where: { orderId, status: "HELD" },
    orderBy: { variantId: "asc" },
  });

  if (held.length === 0) return;

  const variantIds = [...new Set(held.map((h) => h.variantId))].sort();
  await tx.$queryRaw`
    SELECT id FROM "ProductVariant"
    WHERE id IN (${Prisma.join(variantIds)})
    ORDER BY id ASC
    FOR UPDATE
  `;

  for (const res of held) {
    await tx.$executeRaw`
      UPDATE "ProductVariant"
      SET "reservedStock" = GREATEST(0, "reservedStock" - ${res.quantity})
      WHERE id = ${res.variantId}
    `;
  }

  await tx.inventoryReservation.updateMany({
    where: { id: { in: held.map((h) => h.id) } },
    data: { status: targetStatus },
  });
}
