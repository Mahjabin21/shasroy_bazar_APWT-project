import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { MarketPriceReference } from './entities/market-price-reference.entity.js';
import { DiscountRule } from './entities/discount-rule.entity.js';
import { PricingCalculation } from './entities/pricing-calculation.entity.js';
import { CreateMarketPriceDto } from './dto/create-market-price.dto.js';
import { CreateDiscountRuleDto } from './dto/create-discount-rule.dto.js';

export const MIN_DISCOUNT_PERCENT = 70;
export const MAX_DISCOUNT_PERCENT = 80;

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
  ) {}

  // Platform default when no rule has been configured yet
  // (SRE illustrative band 70-80%; 75% is the midpoint - approval pending, D-06)
  private defaultPercent() {
    const value = Number(process.env.DEFAULT_DISCOUNT_PERCENT ?? 75);
    return Math.min(MAX_DISCOUNT_PERCENT, Math.max(MIN_DISCOUNT_PERCENT, value));
  }

  // Two admins saving the same price or rule at once wait for each other,
  // so only one of them stays active. The lock ends with the transaction.
  private async lockKey(manager: EntityManager, key: string) {
    await manager.query('select pg_advisory_xact_lock(hashtext($1))', [key.toLowerCase()]);
  }

  // ----- admin: market price references (FR-23) -----
  async addMarketPrice(dto: CreateMarketPriceDto, adminId: number) {
    const category = dto.category.trim();
    const unit = dto.unit.trim();
    // an empty product name means: every product of this category and unit
    const productName = dto.productName?.trim() || null;

    return this.referenceRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPriceReference);
      await this.lockKey(manager, `market-price:${category}|${productName ?? ''}|${unit}`);

      // keep only one active reference for the same category/product/unit
      const existing = await repo
        .createQueryBuilder('r')
        .where('LOWER(r.category) = LOWER(:category)', { category })
        .andWhere('LOWER(r.unit) = LOWER(:unit)', { unit })
        .andWhere(
          productName
            ? 'LOWER(r.productName) = LOWER(:productName)'
            : 'r.productName IS NULL',
          { productName },
        )
        .andWhere('r.isActive = true')
        .getMany();
      for (const old of existing) {
        old.isActive = false;
        await repo.save(old);
      }

      const reference = await repo.save(
        repo.create({
          category,
          productName,
          unit,
          marketPrice: dto.marketPrice.toFixed(2),
          isActive: true,
          updatedByAdminId: adminId ?? null,
        }),
      );
      return { message: 'Market price reference saved', reference };
    });
  }

  async listMarketPrices() {
    return this.referenceRepo.find({
      where: { isActive: true },
      order: { category: 'ASC' },
    });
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
  private async findRule(category: string) {
    const categoryRule = await this.ruleRepo
      .createQueryBuilder('r')
      .where('LOWER(r.category) = LOWER(:category)', { category })
      .andWhere('r.isActive = true')
      .orderBy('r.ruleId', 'DESC')
      .getOne();
    if (categoryRule) return categoryRule;

    return this.ruleRepo.findOne({
      where: { category: IsNull(), isActive: true },
      order: { ruleId: 'DESC' },
    });
  }

  async getDiscount(category: string) {
    const rule = await this.findRule(category);
    const percent = rule ? Number(rule.discountPercent) : this.defaultPercent();
    if (percent < MIN_DISCOUNT_PERCENT || percent > MAX_DISCOUNT_PERCENT) {
      // FR-26 exception flow: outside the approved band -> block
      throw new BadRequestException(
        'Configured discount is outside the approved 70%-80% band. Pricing is on hold.',
      );
    }
    return { percent, ruleId: rule?.ruleId ?? null };
  }

  private async findReference(category: string, productName: string, unit: string) {
    const exact = await this.referenceRepo
      .createQueryBuilder('r')
      .where('LOWER(r.category) = LOWER(:category)', { category })
      .andWhere('LOWER(r.unit) = LOWER(:unit)', { unit })
      .andWhere('LOWER(r.productName) = LOWER(:productName)', { productName })
      .andWhere('r.isActive = true')
      .orderBy('r.referenceId', 'DESC')
      .getOne();
    if (exact) return exact;

    return this.referenceRepo
      .createQueryBuilder('r')
      .where('LOWER(r.category) = LOWER(:category)', { category })
      .andWhere('LOWER(r.unit) = LOWER(:unit)', { unit })
      .andWhere('r.productName IS NULL')
      .andWhere('r.isActive = true')
      .orderBy('r.referenceId', 'DESC')
      .getOne();
  }

  // FR-24/25: the system - not the merchant - calculates the selling price.
  // Reference price = admin market-price reference for the product/category
  // and unit; when none exists, the merchant's declared original (regular)
  // price is used as the market reference (recorded as such for audit).
  async calculateListingPrice(input: {
    category: string;
    productName: string;
    unit: string;
    merchantOriginalPrice: number;
  }): Promise<PriceResult> {
    const reference = await this.findReference(input.category, input.productName, input.unit);
    const referencePrice = reference
      ? Number(reference.marketPrice)
      : Number(input.merchantOriginalPrice);

    if (!Number.isFinite(referencePrice) || referencePrice <= 0) {
      throw new BadRequestException(
        'No market price reference available. Pricing is on hold.',
      );
    }

    const { percent, ruleId } = await this.getDiscount(input.category);
    const price = Math.round(referencePrice * (100 - percent)) / 100;
    if (price <= 0) {
      throw new BadRequestException('The price is too low. The selling price would be 0.');
    }

    return {
      systemPrice: price.toFixed(2),
      referencePrice: referencePrice.toFixed(2),
      referenceSource: reference ? 'MARKET_REFERENCE' : 'MERCHANT_ORIGINAL_PRICE',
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
    return rows;
  }
}
