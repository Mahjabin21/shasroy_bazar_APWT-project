
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  LessThanOrEqual,
  MoreThan,
  Repository,
  In,
} from 'typeorm';

import { PurchaseLimitEntity } from './entities/purchase-limit.entity.js';
import { PurchaseLimitTrackingEntity } from './entities/purchase-limit-tracking.entity.js';
import { SetPurchaseLimitDto } from './dto/set-purchase-limit.dto.js';

import { ProductBundle } from '../bundles/entities/product-bundle.entity.js';
import { BundleItem } from '../bundles/entities/bundle-item.entity.js';
import { Product } from '../products/entities/product.entity.js';

@Injectable()
export class PurchaseLimitsService {
  constructor(
    @InjectRepository(PurchaseLimitEntity)
    private readonly limitRepo: Repository<PurchaseLimitEntity>,

    @InjectRepository(PurchaseLimitTrackingEntity)
    private readonly trackingRepo: Repository<PurchaseLimitTrackingEntity>,
  ) {}

  isValidTrackingPeriod(
    periodStart: Date,
    periodEnd: Date,
  ): boolean {
    if (
      !(periodStart instanceof Date) ||
      !(periodEnd instanceof Date)
    ) {
      return false;
    }

    if (
      Number.isNaN(periodStart.getTime()) ||
      Number.isNaN(periodEnd.getTime())
    ) {
      return false;
    }

    return periodEnd.getTime() > periodStart.getTime();
  }

  async setLimit(
    dto: SetPurchaseLimitDto,
  ): Promise<PurchaseLimitEntity> {
    return await this.limitRepo.manager.transaction(async (manager) => {
      const limitRepo = manager.getRepository(PurchaseLimitEntity);

      // FR-34: a limit can only be set for an existing product listing.
      // The product is locked, so two limits saved at once for one product
      // go one by one, and the second one changes the first.
      const listing = await manager.findOne(Product, {
        where: { listingId: dto.listing_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!listing) {
        throw new NotFoundException(
          `Product listing ${dto.listing_id} not found`,
        );
      }

      const existing = await limitRepo.findOne({
        where: { listing_id: dto.listing_id },
      });

      if (existing) {
        existing.max_quantity = dto.max_quantity;
        existing.period_type =
          dto.period_type ?? existing.period_type;

        return await limitRepo.save(existing);
      }

      const newLimit = limitRepo.create({
        listing_id: dto.listing_id,
        max_quantity: dto.max_quantity,
        period_type: dto.period_type ?? 'daily',
      });
      return await limitRepo.save(newLimit);
    });
  }

  // With the product name, because a sold-out or hidden product is not in the
  // product list that the admin page loads.
  async getAllLimits(): Promise<(PurchaseLimitEntity & { product_name: string })[]> {
    const limits = await this.limitRepo.find({
      order: { purchase_limit_id: 'DESC' },
    });
    const products = await this.limitRepo.manager.find(Product, {
      select: { listingId: true, productName: true },
      where: { listingId: In(limits.map((limit) => limit.listing_id)) },
    });
    const names = new Map(products.map((p) => [p.listingId, p.productName]));

    return limits.map((limit) =>
      Object.assign(limit, {
        product_name: names.get(limit.listing_id) ?? `Listing #${limit.listing_id}`,
      }),
    );
  }

  async getLimitByListing(
    listingId: number,
  ): Promise<PurchaseLimitEntity> {
    const limit = await this.limitRepo.findOne({
      where: { listing_id: listingId },
    });

    if (!limit) {
      throw new NotFoundException(
        `Purchase limit for listing ${listingId} not found`,
      );
    }
    return limit;
  }

  async deleteLimit(id: number): Promise<string> {
    const result = (await this.limitRepo.delete(id)).affected;

    if (result != null && result > 0) {
      return `Purchase limit deleted with id ${id}`;
    }

    throw new NotFoundException(
      `Purchase limit with id ${id} not found`,
    );
  }

  async getUserTracking(
    userId: number,
  ): Promise<PurchaseLimitTrackingEntity[]> {
    return await this.trackingRepo.find({
      where: { user_id: userId },
      order: { period_start: 'DESC' },
    });
  }

  // Expand direct products and bundles into product quantities.
  async calculateProductQuantities(
    manager: EntityManager,
    items: {
      listing_id?: number;
      bundle_id?: number;
      quantity: number;
    }[],
  ): Promise<Map<number, number>> {
    const quantities = new Map<number, number>();

    for (const item of items) {
      if (
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        throw new BadRequestException(
          'Order quantity must be a positive whole number.',
        );
      }

      if (item.listing_id !== undefined) {
        this.addQuantity(
          quantities,
          item.listing_id,
          item.quantity,
        );

        continue;
      }

      if (item.bundle_id !== undefined) {
        const bundle = await manager.getRepository(ProductBundle).findOne({
          where: { bundleId: item.bundle_id },
        });

        if (!bundle) {
          throw new NotFoundException(
            `Bundle ${item.bundle_id} not found.`,
          );
        }

        const bundleItems = await manager.getRepository(BundleItem).find({
          where: { bundleId: item.bundle_id },
        });

        if (bundleItems.length === 0) {
          throw new BadRequestException(
            `Bundle ${item.bundle_id} contains no products.`,
          );
        }

        for (const bundleItem of bundleItems) {
          const componentQuantity = Number(
            bundleItem.quantity,
          );

          if (
            !Number.isInteger(componentQuantity) ||
            componentQuantity <= 0
          ) {
            throw new BadRequestException(
              `Invalid component quantity in bundle ${item.bundle_id}.`,
            );
          }

          this.addQuantity(
            quantities,
            bundleItem.listingId,
            componentQuantity * item.quantity,
          );
        }

        continue;
      }

      throw new BadRequestException(
        'Each order item must contain a listing_id or bundle_id.',
      );
    }

    return quantities;
  }

  // FR-34: run this and recordPurchases() in the transaction that places the
  // order, after the products are locked. Two orders of one customer for the
  // same product then go one by one, and the second one sees the first.
  async checkPurchaseLimits(
    manager: EntityManager,
    userId: number,
    items: {
      listing_id?: number;
      bundle_id?: number;
      quantity: number;
    }[],
  ): Promise<void> {
    const quantities =
      await this.calculateProductQuantities(manager, items);

    for (const [listingId, quantity] of quantities) {
      const limit = await manager.getRepository(PurchaseLimitEntity).findOne({
        where: { listing_id: listingId },
      });
      if (!limit) {
        continue;
      }

      const tracking = await this.findActiveTracking(
        manager,
        userId,
        limit,
      );

      const alreadyBought = tracking
        ? tracking.purchase_count
        : 0;

      if (alreadyBought + quantity > limit.max_quantity) {
        throw new BadRequestException(
          `Purchase limit exceeded for listing ${listingId}. ` +
          `Limit is ${limit.max_quantity} per ${limit.period_type} period, ` +
          `already purchased ${alreadyBought}, requested ${quantity}`,
        );
      }
    }
  }

  async recordPurchases(
    manager: EntityManager,
    userId: number,
    items: {
      listing_id?: number;
      bundle_id?: number;
      quantity: number;
    }[],
  ): Promise<void> {
    const trackingRepo = manager.getRepository(PurchaseLimitTrackingEntity);
    const quantities =
      await this.calculateProductQuantities(manager, items);

    for (const [listingId, quantity] of quantities) {
      const limit = await manager.getRepository(PurchaseLimitEntity).findOne({
        where: { listing_id: listingId },
      });
      if (!limit) {
        continue;
      }

      const tracking = await this.findActiveTracking(
        manager,
        userId,
        limit,
      );

      if (tracking) {
        tracking.purchase_count += quantity;
        await trackingRepo.save(tracking);
        continue;
      }

      const periodStart = new Date();
      const periodEnd = this.getPeriodEnd(
        periodStart,
        limit.period_type,
      );

      if (
        !this.isValidTrackingPeriod(
          periodStart,
          periodEnd,
        )
      ) {
        throw new BadRequestException(
          'Invalid purchase limit period',
        );
      }

      const newTracking = trackingRepo.create({
        user_id: userId,
        listing_id: listingId,
        period_type: limit.period_type,
        purchase_count: quantity,
        period_start: periodStart,
        period_end: periodEnd,
      });
      await trackingRepo.save(newTracking);
    }
  }

  private addQuantity(
    quantities: Map<number, number>,
    listingId: number,
    quantity: number,
  ): void {
    quantities.set(
      listingId,
      (quantities.get(listingId) ?? 0) + quantity,
    );
  }

  private async findActiveTracking(
    manager: EntityManager,
    userId: number,
    limit: PurchaseLimitEntity,
  ): Promise<PurchaseLimitTrackingEntity | null> {
    const now = new Date();
    return await manager.getRepository(PurchaseLimitTrackingEntity).findOne({
      where: {
        user_id: userId,
        listing_id: limit.listing_id,
        period_type: limit.period_type,
        period_start: LessThanOrEqual(now),
        period_end: MoreThan(now),
      },
    });
  }

  private getPeriodEnd(
    start: Date,
    periodType: string,
  ): Date {
    const end = new Date(start);

    if (periodType === 'weekly') {
      end.setDate(end.getDate() + 7);
    } else if (periodType === 'monthly') {
      end.setMonth(end.getMonth() + 1);
    } else {
      end.setDate(end.getDate() + 1);
    }
    return end;
  }
}
