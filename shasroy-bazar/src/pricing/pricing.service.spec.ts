import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PricingService } from './pricing.service.js';

// Minimal query-builder stub: getOne() returns the queued values in order
function qbRepo(getOneResults: any[], findOneResult: any = null) {
  const queue = [...getOneResults];
  const qb: any = {
    where: () => qb,
    andWhere: () => qb,
    orderBy: () => qb,
    getOne: async () => queue.shift() ?? null,
    getMany: async () => [],
  };
  return {
    createQueryBuilder: () => qb,
    findOne: async () => findOneResult,
    save: async (x: any) => x,
    create: (x: any) => x,
  };
}

describe('PricingService (FR-23..FR-26)', () => {
  it('uses the admin market reference and category rule', async () => {
    const refRepo = qbRepo([{ referenceId: 1, marketPrice: '200.00' }]);
    const ruleRepo = qbRepo([{ ruleId: 9, discountPercent: '75.00' }]);
    const svc = new PricingService(refRepo as any, ruleRepo as any, qbRepo([]) as any, {} as any);
    const r = await svc.calculateListingPrice({ category: 'Bakery', productName: 'Croissant', unit: 'pcs', mrp: null });
    expect(r?.systemPrice).toBe('50.00');
    expect(r?.referenceSource).toBe('MARKET_REFERENCE');
    expect(r?.discountRuleId).toBe(9);
  });

  it('uses the price printed on the pack first, with the 75% default', async () => {
    const refRepo = qbRepo([{ referenceId: 1, marketPrice: '200.00' }]);
    const svc = new PricingService(refRepo as any, qbRepo([], null) as any, qbRepo([]) as any, {} as any);
    const r = await svc.calculateListingPrice({ category: 'Grocery', productName: 'Rice', unit: 'bag', mrp: 400 });
    expect(r?.systemPrice).toBe('100.00');
    expect(r?.referenceSource).toBe('MRP');
    expect(r?.referenceId).toBeNull();
    expect(Number(r?.discountPercent)).toBe(75);
  });

  it('gives no price when no source has one, so the listing waits (FR-23)', async () => {
    const svc = new PricingService(qbRepo([]) as any, qbRepo([], null) as any, qbRepo([]) as any, {} as any);
    expect(await svc.calculateListingPrice({ category: 'Grocery', productName: 'Rice', unit: 'bag', mrp: null })).toBeNull();
  });

  it('result is always inside the 70-80% band', async () => {
    for (const pct of ['70.00', '72.50', '80.00']) {
      const svc = new PricingService(qbRepo([]) as any, qbRepo([{ ruleId: 1, discountPercent: pct }]) as any, qbRepo([]) as any, {} as any);
      const r = await svc.calculateListingPrice({ category: 'X', productName: 'Y', unit: 'u', mrp: 100 });
      const discount = 1 - Number(r?.systemPrice) / 100;
      expect(discount).toBeGreaterThanOrEqual(0.7);
      expect(discount).toBeLessThanOrEqual(0.8);
    }
  });

  it('blocks pricing when a stored rule is outside the band', async () => {
    const svc = new PricingService(qbRepo([]) as any, qbRepo([{ ruleId: 1, discountPercent: '50.00' }]) as any, qbRepo([]) as any, {} as any);
    await expect(svc.calculateListingPrice({ category: 'X', productName: 'Y', unit: 'u', mrp: 100 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects admin discount rules outside 70-80%', async () => {
    const svc = new PricingService(qbRepo([]) as any, qbRepo([]) as any, qbRepo([]) as any, {} as any);
    await expect(svc.addDiscountRule({ discountPercent: 60 } as any, 1)).rejects.toBeInstanceOf(BadRequestException);
  });
});
