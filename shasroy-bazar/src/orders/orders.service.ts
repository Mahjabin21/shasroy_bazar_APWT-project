import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomInt } from 'crypto';

import { OrderEntity } from './entities/order.entity.js';
import { OrderItemEntity } from './entities/order-item.entity.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';

import {
  Product,
  ProductListingStatus,
} from '../products/entities/product.entity.js';

import {
  ProductBundle,
  BundleStatus,
} from '../bundles/entities/product-bundle.entity.js';

import { BundleItem } from '../bundles/entities/bundle-item.entity.js';
import { ConfirmPickupDto } from './dto/confirm-pickup.dto.js';
import { ServiceZone } from '../service-zones/entities/service-zone.entity.js';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';

import { Notification } from '../notification/entities/notification.entity.js';
import { User } from '../users/entities/user.entity.js';

import { PurchaseLimitsService } from '../purchase-limits/purchase-limits.service.js';
import { Cron, CronExpression } from '@nestjs/schedule';
import { In, LessThan } from 'typeorm';
import { ProductModerationStatus } from '../products/entities/product.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { recordInventoryEvent } from '../inventory/inventory-audit.helper.js';
import {
  getOrderMerchantId,
  releaseExpiredReservation,
  restoreOrderStock,
  addItemNames,
} from './order-helpers.js';
import { openStore } from '../common/open-store.js';
import { todayInDhaka } from '../common/today.js';

// FR-45: statuses a merchant may move an order to, by current status.
// 'Confirmed' is only set by a verified payment; 'Picked Up' only by the
// pickup-code handover.
const MERCHANT_TRANSITIONS: Record<string, string[]> = {
  'Pending Payment': ['Cancelled'],
  Confirmed: ['Preparing', 'Cancelled'],
  Preparing: ['Ready for Pickup', 'Cancelled'],
  'Ready for Pickup': ['No Show', 'Cancelled'],
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,

    @InjectRepository(OrderItemEntity)
    private readonly orderItemRepo: Repository<OrderItemEntity>,

    private readonly dataSource: DataSource,

    private readonly purchaseLimitsService: PurchaseLimitsService,
  ) {}

  // 1. Place a new order
  async placeOrder(userId: number, dto: CreateOrderDto): Promise<OrderEntity> {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('At least one order item is required');
    }

    // FR-02: only eKYC-verified customers can purchase
    // FR-06 / FR-07: orders are placed in the customer's selected zone
    const customer = await this.dataSource.getRepository(User).findOne({
      where: { userId },
      relations: { selectedZone: true },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    if (customer.ekycStatus !== 'verified') {
      throw new ForbiddenException(
        'Complete eKYC verification before placing an order',
      );
    }
    if (!customer.selectedZone) {
      throw new BadRequestException(
        'Please select a service zone before placing an order',
      );
    }
    if (customer.selectedZone.zoneId !== dto.zone_id) {
      throw new BadRequestException(
        'Orders can only be placed in your selected service zone',
      );
    }

    return this.dataSource.transaction(
      async (manager) => {
        const productRepo = manager.getRepository(Product);
        const bundleRepo = manager.getRepository(ProductBundle);
        const bundleItemRepo = manager.getRepository(BundleItem);
        const orderRepo = manager.getRepository(OrderEntity);
        const itemRepo = manager.getRepository(OrderItemEntity);

        // Check service zone.
        const zone = await manager.getRepository(ServiceZone).findOne({
          where: { zoneId: dto.zone_id },
        });

        if (!zone) {
          throw new NotFoundException(`Service zone ${dto.zone_id} not found`);
        }

        if (zone.zoneStatus !== 'active') {
          throw new BadRequestException('This service zone is inactive');
        }

        const merchantZoneRepo = manager.getRepository(MerchantZone);

        let totalPaisa = 0;
        let orderMerchantId: number | null = null;

        // Store order items before saving them.
        const orderItems: Array<{
          listing_id: number | null;
          bundle_id: number | null;
          quantity: number;
          unit_price: number;
        }> = [];

        // Combine required stock for repeated products.
        const stockRequirements = new Map<number, number>();

        // Keep loaded products to avoid loading the same product repeatedly.
        const loadedProducts = new Map<number, Product>();

        // Validate that all order items belong to one merchant.
        const checkMerchant = (merchantId: number) => {
          if (orderMerchantId === null) {
            orderMerchantId = merchantId;
          } else if (orderMerchantId !== merchantId) {
            throw new BadRequestException(
              'All products and bundles in one order must belong to the same merchant.',
            );
          }
        };

        // Add required stock for a product.
        const addStockRequirement = (listingId: number, quantity: number) => {
          stockRequirements.set(
            listingId,
            (stockRequirements.get(listingId) ?? 0) + quantity,
          );
        };

        // Validate and load a product.
        const getValidatedProduct = async (
          listingId: number,
        ): Promise<Product> => {
          let product = loadedProducts.get(listingId);

          if (!product) {
            const foundProduct = await productRepo.findOne({
              where: { listingId },
              lock: { mode: 'pessimistic_write' },
            });

            if (!foundProduct) {
              throw new NotFoundException(`Product ${listingId} not found`);
            }

            product = foundProduct;
            loadedProducts.set(listingId, product);
          }

          if (
            product.listingStatus !== ProductListingStatus.ACTIVE ||
            product.moderationStatus !== ProductModerationStatus.APPROVED
          ) {
            throw new BadRequestException(
              `${product.productName} is not active`,
            );
          }

          // FR-13: products of non-approved (e.g. suspended) merchants cannot be sold.
          // A store whose owner's account is blocked is closed too
          const owner = await manager.getRepository(Merchant).findOne({
            where: { merchantId: product.merchantId, ...openStore },
          });
          if (!owner) {
            throw new BadRequestException(
              `${product.productName} is not available`,
            );
          }

          // Check product expiry date.
          const today = todayInDhaka();

          if (product.expiryDate < today) {
            throw new BadRequestException(
              `${product.productName} has expired and cannot be ordered`,
            );
          }

          // FR-07: Check merchant's service zone.
          const sellsInZone = await merchantZoneRepo.findOne({
            where: {
              merchantId: product.merchantId,
              zoneId: dto.zone_id,
            },
          });

          // FR-09: listing-level zones, when set, must include this zone
          const listingZones: Array<{ zone_id: number }> = await manager.query(
            'SELECT zone_id FROM listing_zone WHERE listing_id = $1',
            [product.listingId],
          );
          if (
            !sellsInZone ||
            (listingZones.length > 0 &&
              !listingZones.some((z) => Number(z.zone_id) === dto.zone_id))
          ) {
            throw new BadRequestException(
              `${product.productName} is not available in the selected zone`,
            );
          }

          return product;
        };

        // NFR09: lock every bundle, then every product, always from the lowest id.
        // Two customers with the same products in a different order then wait in
        // one line, instead of blocking each other (a database deadlock).
        const bundleIds = dto.items.flatMap((item) => item.bundle_id ?? []);
        await bundleRepo.find({
          where: { bundleId: In(bundleIds) },
          order: { bundleId: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });
        const bundleProducts = await bundleItemRepo.find({
          where: { bundleId: In(bundleIds) },
        });
        const listingIds = dto.items
          .flatMap((item) => item.listing_id ?? [])
          .concat(bundleProducts.map((item) => item.listingId));
        await productRepo.find({
          where: { listingId: In(listingIds) },
          order: { listingId: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });

        // FR-34: Check purchase limits for products and bundle components.
        // The products are locked now, so orders sent together cannot pass the limit.
        await this.purchaseLimitsService.checkPurchaseLimits(manager, userId, dto.items);

        // Process each order item.
        for (const item of dto.items) {
          if (!Number.isInteger(item.quantity) || item.quantity < 1) {
            throw new BadRequestException(
              'Quantity must be a positive integer',
            );
          }

          // CASE 1: Individual product
          if (item.listing_id !== undefined) {
            const product = await getValidatedProduct(item.listing_id);

            checkMerchant(product.merchantId);

            const price = Number(product.systemPrice);

            if (!Number.isFinite(price) || price < 0) {
              throw new BadRequestException(
                `Invalid price for ${product.productName}`,
              );
            }

            totalPaisa += Math.round(price * 100) * item.quantity;

            addStockRequirement(product.listingId, item.quantity);

            orderItems.push({
              listing_id: product.listingId,
              bundle_id: null,
              quantity: item.quantity,
              unit_price: price,
            });

            continue;
          }

          // CASE 2: Product bundle
          if (item.bundle_id !== undefined) {
            const bundle = await bundleRepo.findOne({
              where: {
                bundleId: item.bundle_id,
              },
              lock: { mode: 'pessimistic_write' },
            });

            if (!bundle) {
              throw new NotFoundException(`Bundle ${item.bundle_id} not found`);
            }

            if (bundle.bundleStatus !== BundleStatus.ACTIVE) {
              throw new BadRequestException(
                `${bundle.bundleName} is inactive and cannot be ordered`,
              );
            }

            checkMerchant(bundle.merchantId);

            // Get products inside the bundle.
            const bundleItems = await bundleItemRepo.find({
              where: {
                bundleId: bundle.bundleId,
              },
            });

            if (bundleItems.length === 0) {
              throw new BadRequestException(
                `${bundle.bundleName} contains no products`,
              );
            }

            // Use the saved server-side bundle price.
            const bundlePrice = Number(bundle.bundlePrice);

            if (!Number.isFinite(bundlePrice) || bundlePrice < 0) {
              throw new BadRequestException(
                `Invalid price for bundle ${bundle.bundleName}`,
              );
            }

            totalPaisa += Math.round(bundlePrice * 100) * item.quantity;

            // Validate every product inside the bundle.
            for (const bundleItem of bundleItems) {
              const componentQuantity = Number(bundleItem.quantity);

              if (
                !Number.isInteger(componentQuantity) ||
                componentQuantity < 1
              ) {
                throw new BadRequestException(
                  `Invalid product quantity in bundle ${bundle.bundleName}`,
                );
              }

              const product = await getValidatedProduct(bundleItem.listingId);

              // A bundle must contain products from its own merchant.
              if (product.merchantId !== bundle.merchantId) {
                throw new BadRequestException(
                  `A product in bundle ${bundle.bundleName} does not belong to its merchant`,
                );
              }

              // Example:
              // 2 bundles x 3 apples per bundle = 6 apples.
              addStockRequirement(
                product.listingId,
                componentQuantity * item.quantity,
              );
            }

            orderItems.push({
              listing_id: null,
              bundle_id: bundle.bundleId,
              quantity: item.quantity,
              unit_price: bundlePrice,
            });

            continue;
          }

          throw new BadRequestException(
            'Each order item must contain either listing_id or bundle_id',
          );
        }

        // Reserve stock after calculating all requirements.
        // This prevents duplicate stock deductions.
        for (const [listingId, requiredQuantity] of stockRequirements) {
          const product = loadedProducts.get(listingId);

          if (!product) {
            throw new NotFoundException(
              `Product listing ${listingId} not found`,
            );
          }

          const availableStock = Number(product.quantityAvailable);

          if (availableStock < requiredQuantity) {
            throw new BadRequestException(
              `Insufficient stock for ${product.productName}. ` +
                `Available: ${availableStock}, Required: ${requiredQuantity}`,
            );
          }

          product.quantityAvailable = availableStock - requiredQuantity;

          await productRepo.save(product);
        }

        // Generate pickup details.
        const pickupCode = String(randomInt(100000, 1000000));

        // FR-33 / FR-46: reservation hold time (configurable, default 120 min)
        const holdMinutes = Number(process.env.RESERVATION_HOLD_MINUTES ?? 120);
        const reservationExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);

        // Create order.
        const order = orderRepo.create({
          order_status: 'Pending Payment',
          pickup_code: pickupCode,
          reservation_expires_at: reservationExpiresAt,
          total_amount: (totalPaisa / 100).toFixed(2),
          user_id: userId,
          zone_id: dto.zone_id,
          fulfillment_type: 'pickup',
        });

        const savedOrder = await orderRepo.save(order);

        // FR-18: audit the reserved quantities
        for (const [listingId, requiredQuantity] of stockRequirements) {
          const reserved = loadedProducts.get(listingId);
          await recordInventoryEvent(
            manager,
            listingId,
            reserved?.merchantId ?? 0,
            -requiredQuantity,
            'ORDER_RESERVED',
            `Order #${savedOrder.order_id}`,
          );
        }

        // Save individual product and bundle order items.
        const savedOrderItems = orderItems.map((item) =>
          itemRepo.create({
            order_id: savedOrder.order_id,
            listing_id: item.listing_id,
            bundle_id: item.bundle_id,
            quantity: item.quantity,
            unit_price: item.unit_price.toFixed(2),
          }),
        );

        await itemRepo.save(savedOrderItems);

        // FR-35: count the purchase together with the order, or not at all.
        await this.purchaseLimitsService.recordPurchases(manager, userId, dto.items);

        // FR-71: Notify customer and merchant that an order was placed.
        const notificationRepo = manager.getRepository(Notification);

        // Customer notification
        await notificationRepo.save(
          notificationRepo.create({
            type: 'ORDER_PLACED',
            title: 'Order Placed Successfully',
            message:
              `Your order #${savedOrder.order_id} was placed. ` +
              `Total: ${savedOrder.total_amount} BDT. Please complete payment.`,
            user: { userId } as User,
            relatedOrderId: savedOrder.order_id,
          }),
        );

        // Merchant notification
        if (orderMerchantId !== null) {
          await notificationRepo.save(
            notificationRepo.create({
              type: 'NEW_ORDER',
              title: 'New Order Received',
              message:
                `You have received a new order #${savedOrder.order_id}. ` +
                `Order total: ${savedOrder.total_amount} BDT.`,
              merchantId: orderMerchantId,
              relatedOrderId: savedOrder.order_id,
            }),
          );
        }

        return orderRepo.findOneOrFail({
          where: {
            order_id: savedOrder.order_id,
          },
          relations: {
            items: true,
          },
        });
      },
    );
  }

  // 2. Get all orders
  async getAllOrders(): Promise<OrderEntity[]> {
    const orders = await this.orderRepo.find({
      relations: {
        items: true,
      },
      order: {
        order_id: 'DESC',
      },
    });

    return addItemNames(this.dataSource.manager, orders);
  }

  // 3. Get orders belonging to a user
  async getOrdersByUser(userId: number): Promise<OrderEntity[]> {
    const orders = await this.orderRepo.find({
      where: {
        user_id: userId,
      },
      relations: {
        items: true,
      },
      order: {
        order_id: 'DESC',
      },
    });

    return addItemNames(this.dataSource.manager, orders);
  }

  // 4. Get a single order by ID
  async getOrderById(
    id: number,
    requester?: {
      role: string;
      userId?: number;
    },
  ): Promise<OrderEntity> {
    const order = await this.orderRepo.findOne({
      where: {
        order_id: id,
      },
      relations: {
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with id ${id} not found`);
    }

    if (requester?.role === 'user' && order.user_id !== requester.userId) {
      throw new ForbiddenException('You can only view your own orders');
    }

    await addItemNames(this.dataSource.manager, [order]);

    return order;
  }

  // 5. Update order status
  async updateOrderStatus(
    id: number,
    dto: UpdateOrderStatusDto,
    merchantId?: number,
  ): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(OrderEntity);

      const order = await orderRepo.findOne({
        where: {
          order_id: id,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!order) {
        throw new NotFoundException(`Order with id ${id} not found`);
      }

      // FR-45: a merchant can only manage orders for its own products
      if (merchantId !== undefined) {
        const ownerId = await getOrderMerchantId(manager, id);
        if (ownerId !== merchantId) {
          throw new ForbiddenException(
            'You can only update orders for your own products',
          );
        }
      }

      const finalStatuses = ['Cancelled', 'Picked Up', 'No Show'];
      if (finalStatuses.includes(order.order_status)) {
        throw new BadRequestException(
          `Order ${id} is already ${order.order_status}`,
        );
      }

      if (dto.order_status === 'Picked Up') {
        throw new BadRequestException(
          'Pickup completion must be confirmed by the merchant using the pickup code',
        );
      }

      // FR-45 / FR-49: only valid transitions; Confirmed comes from payment
      const allowed = MERCHANT_TRANSITIONS[order.order_status] ?? [];
      if (!allowed.includes(dto.order_status)) {
        throw new BadRequestException(
          `Cannot change order status from ${order.order_status} to ${dto.order_status}`,
        );
      }

      if (dto.order_status === 'Cancelled' || dto.order_status === 'No Show') {
        // FR-18: return reserved stock with an audit row
        await restoreOrderStock(
          manager,
          id,
          dto.order_status === 'No Show' ? 'ORDER_NO_SHOW' : 'ORDER_CANCELLED',
        );

        order.pickup_code = null;

        if (dto.order_status === 'No Show') {
          order.no_show_at = new Date();
        }
      }

      order.order_status = dto.order_status;
      await orderRepo.save(order);

      const notificationRepo = manager.getRepository(Notification);

      await notificationRepo.save(
        notificationRepo.create({
          type: 'ORDER_STATUS',
          title: 'Order Status Updated',
          message: `Your order #${id} is now ${dto.order_status}.`,
          user: {
            userId: order.user_id,
          } as User,
          relatedOrderId: id,
        }),
      );

      return `Order status updated to ${dto.order_status} for order ${id}`;
    });
  }

  // FR-32 / FR-45: orders that contain the merchant's products or bundles
  async getMerchantOrders(merchantId: number): Promise<OrderEntity[]> {
    const orders = await this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'items')
      .where(
        `EXISTS (
          SELECT 1 FROM "Order_Item" oi
          LEFT JOIN product_listing pl ON pl.listing_id = oi.listing_id
          LEFT JOIN product_bundle pb ON pb.bundle_id = oi.bundle_id
          WHERE oi.order_id = "order".order_id
            AND (pl.merchant_id = :merchantId OR pb.merchant_id = :merchantId)
        )`,
        { merchantId },
      )
      .orderBy('order.order_id', 'DESC')
      .getMany();

    // FR-44: only the customer may see the code. The merchant has to ask for it
    // at handover, so it must not be part of the merchant's order list.
    for (const order of orders) {
      order.pickup_code = null;
    }

    return addItemNames(this.dataSource.manager, orders);
  }

  // FR-43 / FR-44: pickup location, instructions and code for the customer
  async getPickupInfo(orderId: number, userId: number) {
    const order = await this.orderRepo.findOne({
      where: { order_id: orderId },
    });
    if (!order || order.user_id !== userId) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    const merchantId = await getOrderMerchantId(this.dataSource.manager, orderId);
    const merchant = merchantId
      ? await this.dataSource
          .getRepository(Merchant)
          .findOne({ where: { merchantId } })
      : null;
    const zone = await this.dataSource
      .getRepository(ServiceZone)
      .findOne({ where: { zoneId: order.zone_id } });

    // The code is shown only once the order is paid and not yet collected
    const showCode = ['Confirmed', 'Preparing', 'Ready for Pickup'].includes(
      order.order_status,
    );

    return {
      order_id: order.order_id,
      order_status: order.order_status,
      fulfillment_type: order.fulfillment_type ?? 'pickup',
      pickup_code: showCode ? order.pickup_code : null,
      reservation_expires_at: order.reservation_expires_at,
      zone: zone ? { zoneId: zone.zoneId, zoneName: zone.zoneName } : null,
      merchant: merchant
        ? {
            merchantId: merchant.merchantId,
            businessName: merchant.businessName,
            contactPhone: merchant.contactPhone,
            pickupAddress: merchant.pickupAddress,
            pickupInstructions: merchant.pickupInstructions,
          }
        : null,
      instructions:
        'Go to the pickup address when the order is Ready for Pickup and show your pickup code to the merchant.',
    };
  }

  // FR-46: cancel unpaid orders whose reservation has expired and release stock.
  // Runs automatically every 5 minutes and can be triggered by an administrator.
  @Cron(CronExpression.EVERY_5_MINUTES)
  async releaseExpiredReservations() {
    const expired = await this.orderRepo.find({
      where: {
        order_status: 'Pending Payment',
        reservation_expires_at: LessThan(new Date()),
      },
    });

    let released = 0;
    for (const candidate of expired) {
      await this.dataSource.transaction(async (manager) => {
        const order = await manager.getRepository(OrderEntity).findOne({
          where: { order_id: candidate.order_id },
          lock: { mode: 'pessimistic_write' },
        });
        if (
          order &&
          order.order_status === 'Pending Payment' &&
          order.reservation_expires_at &&
          new Date(order.reservation_expires_at) < new Date()
        ) {
          await releaseExpiredReservation(manager, order);
          released++;
        }
      });
    }

    return {
      message: 'Expired reservations released',
      checked: expired.length,
      released,
    };
  }


  // 6. Merchant confirms the customer's physical collection using the pickup code.
  async confirmPickup(
    orderId: number,
    merchantId: number,
    dto: ConfirmPickupDto,
  ): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(OrderEntity);
      const itemRepo = manager.getRepository(OrderItemEntity);
      const productRepo = manager.getRepository(Product);
      const bundleRepo = manager.getRepository(ProductBundle);

      const order = await orderRepo.findOne({
        where: { order_id: orderId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        throw new NotFoundException(`Order ${orderId} not found`);
      }

      const items = await itemRepo.find({
        where: { order_id: orderId },
      });

      if (items.length === 0) {
        throw new BadRequestException('This order has no items');
      }

      // Every product and bundle in an order must belong to the merchant
      // who is confirming the handover. This comes before the code is compared,
      // so the answer never tells another store whether a code is right.
      for (const item of items) {
        if (item.listing_id !== null) {
          const product = await productRepo.findOne({
            where: { listingId: item.listing_id },
          });

          if (!product || product.merchantId !== merchantId) {
            throw new ForbiddenException(
              'You are not authorized to confirm pickup for this order',
            );
          }
        } else if (item.bundle_id !== null) {
          const bundle = await bundleRepo.findOne({
            where: { bundleId: item.bundle_id },
          });

          if (!bundle || bundle.merchantId !== merchantId) {
            throw new ForbiddenException(
              'You are not authorized to confirm pickup for this order',
            );
          }
        }
      }

      if (order.order_status !== 'Ready for Pickup') {
        throw new BadRequestException(
          'Only orders marked Ready for Pickup can be collected',
        );
      }

      if (!order.pickup_code || order.pickup_code !== dto.pickup_code) {
        throw new BadRequestException('Invalid or expired pickup code');
      }

      order.order_status = 'Picked Up';
      order.pickup_time = new Date();
      order.merchant_handover_at = new Date();
      order.pickup_code = null;

      await orderRepo.save(order);

      // Notify customer that pickup was completed.
      const notificationRepo = manager.getRepository(Notification);

      await notificationRepo.save(
        notificationRepo.create({
          type: 'ORDER_PICKED_UP',
          title: 'Order Collected Successfully',
          message: `Your order #${orderId} has been collected successfully.`,
          user: { userId: order.user_id } as User,
          relatedOrderId: orderId,
        }),
      );

      return `Pickup confirmed successfully for order ${orderId}`;
    });
  }
}
