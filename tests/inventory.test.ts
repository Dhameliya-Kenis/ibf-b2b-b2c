import { describe, expect, it } from "vitest";
import {
  InsufficientStockError,
  reserveStockAtomically,
  type InventoryTxAdapter,
  type LockedVariantRow,
} from "@/lib/server/inventory";

function createInMemoryAdapter(initial: {
  variants: LockedVariantRow[];
  expiredHolds?: Array<{
    id: string;
    orderId: string;
    variantId: string;
    quantity: number;
  }>;
}): {
  adapter: InventoryTxAdapter;
  variants: Map<string, LockedVariantRow>;
  lockedOrder: string[];
  createdHolds: Array<{ orderId: string; variantId: string; quantity: number }>;
  expiredReservationIds: string[];
  expiredOrderIds: string[];
} {
  const variants = new Map(initial.variants.map((v) => [v.id, { ...v }]));
  const lockedOrder: string[] = [];
  const createdHolds: Array<{ orderId: string; variantId: string; quantity: number }> = [];
  const expiredReservationIds: string[] = [];
  const expiredOrderIds: string[] = [];
  let expiredHolds = [...(initial.expiredHolds ?? [])];

  const adapter: InventoryTxAdapter = {
    async lockVariantsForUpdate(variantIds) {
      lockedOrder.push(...variantIds);
      return variantIds
        .map((id) => variants.get(id))
        .filter((v): v is LockedVariantRow => Boolean(v));
    },
    async findExpiredHeldReservations(variantIds) {
      return expiredHolds.filter((h) => variantIds.includes(h.variantId));
    },
    async markReservationsExpired(ids) {
      expiredReservationIds.push(...ids);
      expiredHolds = expiredHolds.filter((h) => !ids.includes(h.id));
    },
    async markOrdersExpired(ids) {
      expiredOrderIds.push(...ids);
    },
    async decrementReservedStock(variantId, qty) {
      const v = variants.get(variantId);
      if (v) v.reservedStock = Math.max(0, v.reservedStock - qty);
    },
    async incrementReservedStock(variantId, qty) {
      const v = variants.get(variantId);
      if (v) v.reservedStock += qty;
    },
    async createHeldReservations(orderId, items) {
      for (const item of items) {
        createdHolds.push({
          orderId,
          variantId: item.variantId,
          quantity: item.quantity,
        });
      }
    },
  };

  return {
    adapter,
    variants,
    lockedOrder,
    createdHolds,
    expiredReservationIds,
    expiredOrderIds,
  };
}

describe("Atomic Inventory Locking & Reservation Engine", () => {
  it("locks variants in sorted ascending ID order and reserves stock", async () => {
    const state = createInMemoryAdapter({
      variants: [
        { id: "var_b", sku: "SKU-B", stock: 10, reservedStock: 2 },
        { id: "var_a", sku: "SKU-A", stock: 15, reservedStock: 0 },
      ],
    });

    await reserveStockAtomically({
      adapter: state.adapter,
      orderId: "ord_1",
      items: [
        { variantId: "var_b", quantity: 3 },
        { variantId: "var_a", quantity: 4 },
      ],
    });

    expect(state.lockedOrder).toEqual(["var_a", "var_b"]);
    expect(state.variants.get("var_a")?.reservedStock).toBe(4);
    expect(state.variants.get("var_b")?.reservedStock).toBe(5);
    expect(state.createdHolds).toHaveLength(2);
  });

  it("prevents overselling when reservedStock consumes available inventory", async () => {
    const state = createInMemoryAdapter({
      variants: [{ id: "var_1", sku: "KST-1", stock: 10, reservedStock: 7 }],
    });

    await expect(
      reserveStockAtomically({
        adapter: state.adapter,
        orderId: "ord_2",
        items: [{ variantId: "var_1", quantity: 4 }],
      })
    ).rejects.toThrow(InsufficientStockError);

    expect(state.variants.get("var_1")?.reservedStock).toBe(7);
  });

  it("releases expired unpaid holds atomically before validating stock", async () => {
    const state = createInMemoryAdapter({
      variants: [{ id: "var_1", sku: "KST-1", stock: 10, reservedStock: 8 }],
      expiredHolds: [
        {
          id: "res_old",
          orderId: "ord_expired",
          variantId: "var_1",
          quantity: 6,
        },
      ],
    });

    await reserveStockAtomically({
      adapter: state.adapter,
      orderId: "ord_new",
      items: [{ variantId: "var_1", quantity: 7 }],
    });

    expect(state.expiredReservationIds).toEqual(["res_old"]);
    expect(state.expiredOrderIds).toEqual(["ord_expired"]);
    // 8 - 6 (expired) + 7 (new) = 9
    expect(state.variants.get("var_1")?.reservedStock).toBe(9);
  });
});
