import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { Administrator } from '../administrator/entities/administrator.entity.js';
import { todayInDhaka } from '../common/today.js';
import { NotificationService } from '../notification/notification.service.js';
import { Product, ProductListingStatus } from '../products/entities/product.entity.js';
import { MarketPriceReference, PriceSourceType } from './entities/market-price-reference.entity.js';
import { DiscountRule } from './entities/discount-rule.entity.js';
import { PricingCalculation } from './entities/pricing-calculation.entity.js';
import { CreateMarketPriceDto } from './dto/create-market-price.dto.js';
import { CreateDiscountRuleDto } from './dto/create-discount-rule.dto.js';
import { ImportPriceListDto } from './dto/import-price-list.dto.js';
import { middlePrice, priceKey, readPriceList } from './price-list.js';

export const MIN_DISCOUNT_PERCENT = 70;
export const MAX_DISCOUNT_PERCENT = 80;
// D-05: an imported price is old after 7 days, and a larger change than 30% is confirmed twice
export const MAX_PRICE_AGE_DAYS = 7;
export const MAX_CHANGE_PERCENT = 30;

type NewPrice = {
  line: number;
  category: string;
  productName: string | null;
  unit: string;
  marketPrice: number;
  lowestPrice: number | null;
  highestPrice: number | null;
};

type PriceSource = {
  sourceType: PriceSourceType;
  sourceName: string;
  priceDate: string;
  adminId: number;
};

export type PriceChange = {
  line: number;
  category: string;
  productName: string | null;
  unit: string;
  lastPrice: number;
  newPrice: number;
  changePercent: number;
};

export type PriceResult = {
  systemPrice: string;
  referencePrice: string;
  referenceSource: string;
  referenceId: number | null;
  discountPercent: string;
  discountRuleId: number | null;
};

@Injectable()
export class PricingService {
  constructor(
    @InjectRepository(MarketPriceReference)
    private readonly referenceRepo: Repository<MarketPriceReference>,
    @InjectRepository(DiscountRule)
    private readonly ruleRepo: Repository<DiscountRule>,
    @InjectRepository(PricingCalculation)
    private readonly calculationRepo: Repository<PricingCalculation>,
    private readonly notificationService: NotificationService,
  ) {}

  // Platform default when no rule has been configured yet
  // (SRE illustrative band 70-80%; 75% is the midpoint - approval pending, D-06)
  private defaultPercent() {
    const value = Number(process.env.DEFAULT_DISCOUNT_PERCENT ?? 75);
    return Math.min(MAX_DISCOUNT_PERCENT, Math.max(MIN_DISCOUNT_PERCENT, value));
  }

  // Two admins saving the same rule at once wait for each other,
  // so only one of them stays active. The lock ends with the transaction.
  private async lockKey(manager: EntityManager, key: string) {
    await manager.query('select pg_advisory_xact_lock(hashtext($1))', [key.toLowerCase()]);
  }

  // Prices change one at a time. A new listing waits for the change, and the change waits for
  // the listing, so a listing never stays on hold when its price was added at the same moment.
  async waitForPriceChanges(manager: EntityManager) {
    await manager.query("select pg_advisory_xact_lock_shared(hashtext('market-prices'))");
  }

  // ----- admin: market price references (FR-23, D-05) -----
  async addMarketPrice(dto: CreateMarketPriceDto, adminId: number) {
    const priceDate = dto.priceDate ?? todayInDhaka();
    this.checkPriceDate(priceDate);

    const { saved, pricedListings } = await this.savePrices(
      [
        {
          line: 1,
          category: dto.category,
          // an empty product name means: every product of this category and unit
          productName: dto.productName || null,
          unit: dto.unit,
          marketPrice: dto.marketPrice,
          lowestPrice: null,
          highestPrice: null,
        },
      ],
      { sourceType: PriceSourceType.ADMIN, sourceName: dto.sourceName || 'Added by an admin', priceDate, adminId },
      dto.confirmedLastPrice === undefined ? [] : [{ line: 1, lastPrice: dto.confirmedLastPrice }],
    );
    return { message: 'Market price reference saved', reference: saved[0], pricedListings };
  }

  async importPriceList(dto: ImportPriceListDto, adminId: number) {
    this.checkPriceDate(dto.priceDate);
    const rows = readPriceList(dto.csv).map((row) => ({
      ...row,
      marketPrice: middlePrice(row.lowestPrice, row.highestPrice),
    }));

    const { saved, skipped, pricedListings } = await this.savePrices(
      rows,
      { sourceType: PriceSourceType.PRICE_LIST, sourceName: dto.sourceName, priceDate: dto.priceDate, adminId },
      dto.confirmedChanges ?? [],
    );
    return { message: 'Price list imported', saved: saved.length, skipped, pricedListings };
  }

  private checkPriceDate(priceDate: string) {
    if (priceDate > todayInDhaka()) {
      throw new BadRequestException('The price date cannot be in the future.');
    }
  }

  // Saves all prices or none of them
  private async savePrices(rows: NewPrice[], source: PriceSource, confirmed: { line: number; lastPrice: number }[]) {
    const result = await this.referenceRepo.manager.transaction(async (manager) => {
      // two admins saving at once wait for each other, so every product has one active price
      await manager.query("select pg_advisory_xact_lock(hashtext('market-prices'))");

      const repo = manager.getRepository(MarketPriceReference);
      const active = new Map<string, MarketPriceReference>();
      for (const old of await repo.find({ where: { isActive: true } })) {
        active.set(priceKey(old.category, old.productName, old.unit), old);
      }
      const lastOf = (row: NewPrice) => active.get(priceKey(row.category, row.productName, row.unit));

      // an old list never replaces a newer price
      const isNewer = (row: NewPrice) => (lastOf(row)?.priceDate ?? '') > source.priceDate;
      const skipped = source.sourceType === PriceSourceType.PRICE_LIST ? rows.filter(isNewer) : [];
      const toSave = rows.filter((row) => !skipped.includes(row));

      this.checkLargeChanges(toSave, lastOf, confirmed);

      const replaced = toSave.map((row) => lastOf(row)?.referenceId).filter((id) => id !== undefined);
      if (replaced.length > 0) {
        await repo.update({ referenceId: In(replaced) }, { isActive: false });
      }

      const saved = await repo.save(
        toSave.map((row) =>
          repo.create({
            category: row.category,
            productName: row.productName,
            unit: row.unit,
            marketPrice: row.marketPrice.toFixed(2),
            lowestPrice: row.lowestPrice?.toFixed(2) ?? null,
            highestPrice: row.highestPrice?.toFixed(2) ?? null,
            sourceType: source.sourceType,
            sourceName: source.sourceName,
            priceDate: source.priceDate,
            isActive: true,
            updatedByAdminId: source.adminId ?? null,
          }),
        ),
      );
      const priced = await this.priceHeldListings(manager, toSave);
      return { saved, skipped: skipped.map((row) => row.productName), priced };
    });

    for (const listing of result.priced) {
      await this.notificationService.notifyMerchant(
        listing.merchantId,
        'PRODUCT_PRICED',
        'Product has a price',
        `Your product listing "${listing.productName}" is no longer on hold. System price: Tk ${listing.systemPrice}. An administrator reviews it next.`,
        listing.listingId,
      );
    }
    return { saved: result.saved, skipped: result.skipped, pricedListings: result.priced.length };
  }

  // D-05: a change of more than 30% from the last price needs a second confirmation.
  // The admin confirms the last price they saw, so a price that changed again is asked again.
  private checkLargeChanges(
    rows: NewPrice[],
    lastOf: (row: NewPrice) => MarketPriceReference | undefined,
    confirmed: { line: number; lastPrice: number }[],
  ) {
    const changes: PriceChange[] = [];
    for (const row of rows) {
      const last = Number(lastOf(row)?.marketPrice ?? 0);
      const isLarge = last > 0 && Math.round(Math.abs(row.marketPrice - last) * 100) * 100 > Math.round(last * 100) * MAX_CHANGE_PERCENT;
      if (isLarge && !confirmed.some((c) => c.line === row.line && c.lastPrice === last)) {
        changes.push({
          line: row.line,
          category: row.category,
          productName: row.productName,
          unit: row.unit,
          lastPrice: last,
          newPrice: row.marketPrice,
          changePercent: Math.round(((row.marketPrice - last) / last) * 100),
        });
      }
    }
    if (changes.length > 0) {
      throw new ConflictException({
        message: `A price changes by more than ${MAX_CHANGE_PERCENT}%. Check it and confirm. Nothing was saved yet.`,
        needsConfirmation: true,
        changes,
      });
    }
  }

  // FR-23: listings that were waiting for one of these prices get their price now
  private async priceHeldListings(manager: EntityManager, prices: NewPrice[]) {
    const keys = new Set(prices.map((p) => priceKey(p.category, p.productName, p.unit)));
    const repo = manager.getRepository(Product);
    const held = await repo.find({
      where: { systemPrice: IsNull(), listingStatus: Not(ProductListingStatus.REMOVED) },
      order: { listingId: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    const priced: Product[] = [];

    for (const listing of held) {
      const waits =
        keys.has(priceKey(listing.category, listing.productName, listing.unit)) ||
        keys.has(priceKey(listing.category, null, listing.unit));
      if (!waits) {
        continue;
      }
      const price = await this.calculateListingPrice(
        { category: listing.category, productName: listing.productName, unit: listing.unit, mrp: null },
        manager,
      );
      if (price) {
        listing.systemPrice = price.systemPrice;
        await repo.update({ listingId: listing.listingId }, { systemPrice: price.systemPrice });
        await this.recordCalculation({ listingId: listing.listingId }, price, manager);
        priced.push(listing);
      }
    }
    return priced;
  }

  // D-05: an imported price older than 7 days is old and an admin should check it
  private isOld(reference: MarketPriceReference) {
    return reference.sourceType === PriceSourceType.PRICE_LIST && reference.priceDate < todayInDhaka(MAX_PRICE_AGE_DAYS);
  }

  async listMarketPrices() {
    const references = await this.referenceRepo.find({
      where: { isActive: true },
      order: { category: 'ASC', productName: 'ASC', referenceId: 'ASC' },
    });
    const admins = await this.referenceRepo.manager.getRepository(Administrator).find({
      select: { adminId: true, fullName: true },
    });
    return references.map((r) =>
      Object.assign(r, {
        isOld: this.isOld(r),
        approvedBy: admins.find((a) => a.adminId === r.updatedByAdminId)?.fullName ?? null,
      }),
    );
  }

  // ----- admin: discount rules (FR-24 / FR-26) -----
  async addDiscountRule(dto: CreateDiscountRuleDto, adminId: number) {
    const percent = Number(dto.discountPercent);
    if (percent < MIN_DISCOUNT_PERCENT || percent > MAX_DISCOUNT_PERCENT) {
      throw new BadRequestException(
        `Discount must be between ${MIN_DISCOUNT_PERCENT}% and ${MAX_DISCOUNT_PERCENT}%`,
      );
    }
    const category = dto.category?.trim() || null;

    return this.ruleRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(DiscountRule);
      await this.lockKey(manager, `discount-rule:${category ?? ''}`);

      const active = await repo
        .createQueryBuilder('r')
        .where(category ? 'LOWER(r.category) = LOWER(:category)' : 'r.category IS NULL', { category })
        .andWhere('r.isActive = true')
        .getMany();
      for (const old of active) {
        old.isActive = false;
        await repo.save(old);
      }

      const rule = await repo.save(
        repo.create({
          category,
          discountPercent: percent.toFixed(2),
          isActive: true,
          createdByAdminId: adminId ?? null,
        }),
      );
      return { message: 'Discount rule saved', rule };
    });
  }

  async listDiscountRules() {
    return {
      defaultPercentWhenNoRule: this.defaultPercent(),
      rules: await this.ruleRepo.find({
        where: { isActive: true },
        order: { ruleId: 'ASC' },
      }),
    };
  }

  // ----- pricing engine -----
  // "manager" keeps every read inside the transaction of the caller
  private async findRule(category: string, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(DiscountRule) : this.ruleRepo;
    const categoryRule = await repo
      .createQueryBuilder('r')
      .where('LOWER(r.category) = LOWER(:category)', { category })
      .andWhere('r.isActive = true')
      .orderBy('r.ruleId', 'DESC')
      .getOne();
    if (categoryRule) return categoryRule;

    return repo.findOne({
      where: { category: IsNull(), isActive: true },
      order: { ruleId: 'DESC' },
    });
  }

  async getDiscount(category: string, manager?: EntityManager) {
    const rule = await this.findRule(category, manager);
    const percent = rule ? Number(rule.discountPercent) : this.defaultPercent();
    if (percent < MIN_DISCOUNT_PERCENT || percent > MAX_DISCOUNT_PERCENT) {
      // FR-26 exception flow: outside the approved band -> block
      throw new BadRequestException(
        'Configured discount is outside the approved 70%-80% band. Pricing is on hold.',
      );
    }
    return { percent, ruleId: rule?.ruleId ?? null };
  }

  private async findReference(category: string, productName: string, unit: string, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(MarketPriceReference) : this.referenceRepo;
    const exact = await repo
      .createQueryBuilder('r')
      .where('LOWER(r.category) = LOWER(:category)', { category })
      .andWhere('LOWER(r.unit) = LOWER(:unit)', { unit })
      .andWhere('LOWER(r.productName) = LOWER(:productName)', { productName })
      .andWhere('r.isActive = true')
      .orderBy('r.referenceId', 'DESC')
      .getOne();
    if (exact) return exact;

    return repo
      .createQueryBuilder('r')
      .where('LOWER(r.category) = LOWER(:category)', { category })
      .andWhere('LOWER(r.unit) = LOWER(:unit)', { unit })
      .andWhere('r.productName IS NULL')
      .andWhere('r.isActive = true')
      .orderBy('r.referenceId', 'DESC')
      .getOne();
  }

  // FR-24/25: the system - not the merchant - calculates the selling price.
  // D-05: the first source with a price is used: 1. the MRP printed on the pack,
  // 2. the market price that an admin imported or added. The merchant's own price is never used.
  // No price found: the answer is null and the listing stays on hold (FR-23).
  async calculateListingPrice(
    input: {
      category: string;
      productName: string;
      unit: string;
      mrp: number | null;
    },
    manager?: EntityManager,
  ): Promise<PriceResult | null> {
    const reference = input.mrp === null
      ? await this.findReference(input.category, input.productName, input.unit, manager)
      : null;
    if (input.mrp === null && !reference) {
      return null;
    }
    const referencePrice = Number(reference ? reference.marketPrice : input.mrp);

    const { percent, ruleId } = await this.getDiscount(input.category, manager);
    const price = Math.round(referencePrice * (100 - percent)) / 100;
    if (price <= 0) {
      throw new BadRequestException('The price is too low. The selling price would be 0.');
    }

    return {
      systemPrice: price.toFixed(2),
      referencePrice: referencePrice.toFixed(2),
      referenceSource: reference ? 'MARKET_REFERENCE' : 'MRP',
      referenceId: reference?.referenceId ?? null,
      discountPercent: percent.toFixed(2),
      discountRuleId: ruleId,
    };
  }

  async recordCalculation(
    target: { listingId?: number; bundleId?: number },
    result: PriceResult,
    manager?: EntityManager,
  ) {
    const repo = manager
      ? manager.getRepository(PricingCalculation)
      : this.calculationRepo;
    return repo.save(
      repo.create({
        listingId: target.listingId ?? null,
        bundleId: target.bundleId ?? null,
        referenceSource: result.referenceSource,
        referenceId: result.referenceId,
        referencePrice: result.referencePrice,
        discountRuleId: result.discountRuleId,
        discountPercent: result.discountPercent,
        calculatedPrice: result.systemPrice,
      }),
    );
  }

  async getCalculations(listingId: number) {
    const rows = await this.calculationRepo.find({
      where: { listingId },
      order: { calculationId: 'DESC' },
    });
    if (rows.length === 0) {
      throw new NotFoundException('No pricing calculation found for this listing');
    }

    // the market price behind each calculation, with its source and date
    const references = await this.referenceRepo.find({
      where: { referenceId: In(rows.map((r) => r.referenceId).filter((id) => id !== null)) },
    });
    return rows.map((row) => {
      const reference = references.find((r) => r.referenceId === row.referenceId);
      return Object.assign(row, {
        reference: reference
          ? { sourceName: reference.sourceName, priceDate: reference.priceDate, isOld: this.isOld(reference) }
          : null,
      });
    });
  }
}
