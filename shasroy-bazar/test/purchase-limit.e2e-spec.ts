import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In, Like } from 'typeorm';

import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { AppModule } from './../src/app.module.js';
import { BundleItem } from './../src/bundles/entities/bundle-item.entity.js';
import { ProductBundle } from './../src/bundles/entities/product-bundle.entity.js';
import { InventoryAdjustment } from './../src/inventory/entities/inventory-adjustment.entity.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Notification } from './../src/notification/entities/notification.entity.js';
import { OrderItemEntity } from './../src/orders/entities/order-item.entity.js';
import { OrderEntity } from './../src/orders/entities/order.entity.js';
import { Product, ProductModerationStatus } from './../src/products/entities/product.entity.js';
import { PurchaseLimitTrackingEntity } from './../src/purchase-limits/entities/purchase-limit-tracking.entity.js';
import { PurchaseLimitEntity } from './../src/purchase-limits/entities/purchase-limit.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// FR-34 / FR-35: a customer must never buy more than the limit, also not with many orders at once.
// Real HTTP requests and a real database, sent at the same moment.
describe('Purchase limits (e2e)', { timeout: 30000 }, () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let zone: ServiceZone;
  let merchant: Merchant;
  let customers: { userId: number; token: string }[] = [];
  const listingIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  type Item = { listing_id?: number; bundle_id?: number; quantity: number };

  const order = (customer: number, items: Item[]) =>
    request(app.getHttpServer()).post('/orders/place-order').set('Authorization', `Bearer ${customers[customer].token}`)
      .send({ zone_id: zone.zoneId, items });
  const statuses = (answers: { status: number }[]) => answers.map((a) => a.status).sort((a, b) => a - b);

  const addUser = () => {
    next += 1;
    return db.manager.save(User, {
      fullName: 'Limit Tester', mobileNumber: `015${next}`, email: `l${next}@limit.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true, selectedZone: zone,
    });
  };
  const addProduct = async (stock: number, limit: number) => {
    const { listingId } = await db.manager.save(Product, {
      productName: 'Limit Milk', category: 'Dairy', quantityAvailable: stock, unit: 'litre', expiryPhotoUrl: 'https://example.com/label.jpg',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), systemPrice: '25.00', merchantOriginalPrice: '95.00',
      moderationStatus: ProductModerationStatus.APPROVED, merchantId: merchant.merchantId,
    });
    await db.manager.save(PurchaseLimitEntity, { listing_id: listingId, max_quantity: limit });
    listingIds.push(listingId);
    return listingId;
  };
  const addBundle = async (ids: number[]) => {
    const bundle = await db.manager.save(ProductBundle, { bundleName: 'Limit Pack', bundlePrice: '40.00', merchantId: merchant.merchantId });
    for (const listingId of ids) {
      await db.manager.save(BundleItem, { bundleId: bundle.bundleId, listingId, quantity: '1' });
    }
    return bundle.bundleId;
  };

  const stock = async (listingId: number) => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);
  // what the limit counter says the customer bought
  const counted = async (customer: number, listingId: number) =>
    (await db.manager.findBy(PurchaseLimitTrackingEntity, { user_id: customers[customer].userId, listing_id: listingId }))
      .reduce((sum, row) => sum + row.purchase_count, 0);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    next += 1;
    admin = await db.manager.save(Administrator, { fullName: 'Limit Admin', email: `a${next}@limit.test`, passwordHash: 'not-a-real-hash', roleTier: 'super' });
    zone = await db.manager.save(ServiceZone, { zoneName: 'Limit Zone', boundaryDefinition: 'Test only', createdByAdmin: admin });
    const owner = await addUser();
    merchant = await db.manager.save(Merchant, {
      businessName: 'Limit Store', businessCategory: 'Grocery', contactPerson: 'Limit Owner', contactPhone: owner.mobileNumber, status: 'approved', user: owner,
    });
    await db.manager.save(MerchantZone, { merchantId: merchant.merchantId, zoneId: zone.zoneId });
    for (let i = 0; i < 2; i++) {
      const user = await addUser();
      customers.push({ userId: user.userId, token: jwt.sign({ sub: user.userId, mobileNumber: user.mobileNumber, role: 'user', accountType: 'user' }) });
    }
  });

  // deletes only what this file created
  afterAll(async () => {
    const orders = await db.manager.findBy(OrderEntity, { zone_id: zone.zoneId });
    const orderIds = orders.map((o) => o.order_id);
    await db.manager.delete(Notification, { relatedOrderId: In(orderIds) });
    await db.manager.delete(OrderItemEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderEntity, { order_id: In(orderIds) });
    await db.manager.delete(PurchaseLimitTrackingEntity, { listing_id: In(listingIds) });
    await db.manager.delete(PurchaseLimitEntity, { listing_id: In(listingIds) });
    await db.manager.delete(InventoryAdjustment, { merchantId: merchant.merchantId });
    await db.manager.delete(ProductBundle, { merchantId: merchant.merchantId });
    await db.manager.delete(Product, { merchantId: merchant.merchantId });
    await db.manager.delete(Merchant, { merchantId: merchant.merchantId });
    await db.manager.delete(User, { email: Like('%@limit.test') });
    await db.manager.delete(ServiceZone, { zoneId: zone.zoneId });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
  });

  it('10 orders of one customer at once stay inside the limit, and the counter is right', async () => {
    for (let round = 0; round < 5; round++) {
      const milk = await addProduct(100, 5);
      const answers = await Promise.all(Array.from({ length: 10 }, () => order(0, [{ listing_id: milk, quantity: 2 }])));
      expect(statuses(answers)).toEqual([201, 201, ...Array(8).fill(400)]);
      expect(answers.find((a) => a.status === 400)!.body.message).toContain('Purchase limit exceeded');
      expect(await stock(milk)).toBe(96);
      expect(await counted(0, milk)).toBe(4);
    }
  });

  it('the limit also counts products inside bundles that are ordered at the same moment', async () => {
    for (let round = 0; round < 5; round++) {
      const milk = await addProduct(100, 3);
      const bundleId = await addBundle([milk]);
      const answers = await Promise.all(
        Array.from({ length: 8 }, (_, i) => order(0, [i % 2 === 0 ? { listing_id: milk, quantity: 1 } : { bundle_id: bundleId, quantity: 1 }])),
      );
      expect(statuses(answers)).toEqual([201, 201, 201, ...Array(5).fill(400)]);
      expect(await stock(milk)).toBe(97);
    }
  });

  it('the same product twice in one order is added up', async () => {
    const milk = await addProduct(100, 3);
    await order(0, [{ listing_id: milk, quantity: 2 }, { listing_id: milk, quantity: 2 }]).expect(400);
    expect(await stock(milk)).toBe(100);
  });

  it('every customer has their own limit', async () => {
    const milk = await addProduct(100, 5);
    const answers = await Promise.all([0, 1].map((c) => order(c, [{ listing_id: milk, quantity: 5 }])));
    expect(statuses(answers)).toEqual([201, 201]);
    await order(0, [{ listing_id: milk, quantity: 1 }]).expect(400);
  });

  it('a refused order uses nothing of the limit', async () => {
    const milk = await addProduct(3, 5);
    await order(0, [{ listing_id: milk, quantity: 4 }]).expect(400);
    expect(await counted(0, milk)).toBe(0);
    await order(0, [{ listing_id: milk, quantity: 3 }]).expect(201);
    expect(await counted(0, milk)).toBe(3);
  });
});
