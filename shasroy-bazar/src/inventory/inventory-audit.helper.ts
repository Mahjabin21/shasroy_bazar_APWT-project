import { EntityManager } from 'typeorm';
import { InventoryAdjustment } from './entities/inventory-adjustment.entity.js';

// FR-18: record every inventory-affecting event (reservation, cancellation,
// no-show, donation...) with the event that triggered it.
// Must be called inside the same transaction that changes the stock.
export async function recordInventoryEvent(
  manager: EntityManager,
  listingId: number,
  merchantId: number,
  quantityChange: number,
  reason: string,
  note?: string,
) {
  const repo = manager.getRepository(InventoryAdjustment);
  await repo.save(
    repo.create({
      listingId,
      merchantId,
      quantityChange: quantityChange.toFixed(2),
      reason: reason.slice(0, 30),
      note: note ?? null,
    }),
  );
}
