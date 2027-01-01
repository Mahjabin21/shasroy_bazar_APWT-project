import { EntityManager, In } from 'typeorm';
import { OrderEntity } from './entities/order.entity.js';
import { OrderItemEntity } from './entities/order-item.entity.js';
import { Product } from '../products/entities/product.entity.js';
import { ProductBundle } from '../bundles/entities/product-bundle.entity.js';
import { BundleItem } from '../bundles/entities/bundle-item.entity.js';
import { Notification } from '../notification/entities/notification.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { recordInventoryEvent } from '../inventory/inventory-audit.helper.js';
import { openStore } from '../common/open-store.js';

// The merchant who owns an order (all items of one order belong to one
// merchant - enforced when the order is placed).
export async function getOrderMerchantId(
  manager: EntityManager,
  orderId: number,
): Promise<number | null> {
  const items = await manager
    .getRepository(OrderItemEntity)
    .find({ where: { order_id: orderId } });

  for (const item of items) {
    if (item.listing_id !== null) {
      const product = await manager
        .getRepository(Product)
        .findOne({ where: { listingId: item.listing_id } });
      if (product) return product.merchantId;
    }
    if (item.bundle_id !== null) {
      const bundle = await manager
        .getRepository(ProductBundle)
        .findOne({ where: { bundleId: item.bundle_id } });
      if (bundle) return bundle.merchantId;
    }
  }
  return null;
}

// FR-13: a suspended store, or a store whose owner is blocked, can no longer
// hand over an order, so the customer must not pay for it.
export async function isOrderStoreOpen(
  manager: EntityManager,
  orderId: number,
): Promise<boolean> {
  const merchantId = await getOrderMerchantId(manager, orderId);
  if (merchantId === null) return false;

  return manager
    .getRepository(Merchant)
    .exists({ where: { merchantId, ...openStore } });
}

// FR-18: return the reserved quantity of an order to available stock and
// write an inventory audit row for each listing.
export async function restoreOrderStock(
  manager: EntityManager,
  orderId: number,
  reason: string,
) {
  const productRepo = manager.getRepository(Product);
  const items = await manager
    .getRepository(OrderItemEntity)
    .find({ where: { order_id: orderId } });

  const stockToRestore = new Map<number, number>();
  for (const item of items) {
    if (item.listing_id !== null) {
      stockToRestore.set(
        item.listing_id,
        (stockToRestore.get(item.listing_id) ?? 0) + item.quantity,
      );
    }
    if (item.bundle_id !== null) {
      const bundleItems = await manager
        .getRepository(BundleItem)
        .find({ where: { bundleId: item.bundle_id } });
      for (const bundleItem of bundleItems) {
        const quantity = Number(bundleItem.quantity) * item.quantity;
        stockToRestore.set(
          bundleItem.listingId,
          (stockToRestore.get(bundleItem.listingId) ?? 0) + quantity,
        );
      }
    }
  }

  // NFR09: same lock order as placing an order (lowest id first), so a
  // cancellation and a new order cannot block each other.
  const sortedStock = [...stockToRestore].sort((a, b) => a[0] - b[0]);
  for (const [listingId, quantity] of sortedStock) {
    const product = await productRepo.findOne({
      where: { listingId },
      lock: { mode: 'pessimistic_write' },
    });
    if (product) {
      product.quantityAvailable = Number(product.quantityAvailable) + quantity;
      await productRepo.save(product);
      await recordInventoryEvent(
        manager,
        listingId,
        product.merchantId,
        quantity,
        reason,
        `Order #${orderId}`,
      );
    }
  }
}

// FR-46: cancel an unpaid order whose reservation has expired and release
// its stock. The order row must already be locked by the caller.
export async function releaseExpiredReservation(
  manager: EntityManager,
  order: OrderEntity,
) {
  await restoreOrderStock(manager, order.order_id, 'RESERVATION_EXPIRED');
  order.order_status = 'Cancelled';
  order.pickup_code = null;
  await manager.getRepository(OrderEntity).save(order);

  const notificationRepo = manager.getRepository(Notification);
  await notificationRepo.save(
    notificationRepo.create({
      type: 'ORDER_EXPIRED',
      title: 'Reservation expired',
      message: `Your order #${order.order_id} was cancelled because payment was not completed before the reservation expired.`,
      user: { userId: order.user_id } as User,
      relatedOrderId: order.order_id,
    }),
  );
}

// FR-44: only the customer may see the pickup code, not an administrator.
export function hidePickupCodes(orders: OrderEntity[]): OrderEntity[] {
  for (const order of orders) {
    order.pickup_code = null;
  }
  return orders;
}

// Fill in the product or bundle name of every order item, so that the
// order screens can show names instead of ids.
export async function addItemNames(
  manager: EntityManager,
  orders: OrderEntity[],
): Promise<OrderEntity[]> {
  const items = orders.flatMap((order) => order.items);
  const listingIds = items.flatMap((item) => item.listing_id ?? []);
  const bundleIds = items.flatMap((item) => item.bundle_id ?? []);

  const products = await manager
    .getRepository(Product)
    .find({ where: { listingId: In(listingIds) } });
  const bundles = await manager
    .getRepository(ProductBundle)
    .find({ where: { bundleId: In(bundleIds) } });

  for (const item of items) {
    if (item.listing_id !== null) {
      const product = products.find((p) => p.listingId === item.listing_id);
      item.item_name = product?.productName ?? `Product #${item.listing_id}`;
    } else {
      const bundle = bundles.find((b) => b.bundleId === item.bundle_id);
      item.item_name = bundle?.bundleName ?? `Bundle #${item.bundle_id}`;
    }
  }

  return orders;
}
