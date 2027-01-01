import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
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
import { OrdersService } from './../src/orders/orders.service.js';
import { PaymentEntity } from './../src/payment/entities/payment.entity.js';
import { Product, ProductModerationStatus } from './../src/products/entities/product.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// NFR09: two customers must never buy the same last unit.
// Real HTTP requests and a real database, sent at the same moment.
// Some tests repeat the race 10 times, so a slower computer gets 30 seconds for each.
describe('Buying the last unit at the same time (e2e)', { timeout: 30000 }, () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let zone: ServiceZone;
  let merchant: Merchant;
  let merchantToken: string;
  let customers: { userId: number; token: string }[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  type Item = { listing_id?: number; bundle_id?: number; quantity: number };

  const send = (method: 'post' | 'patch', path: string, token: string, body: object) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(body);
  const order = (customer: number, items: Item[]) =>
    send('post', '/orders/place-order', customers[customer].token, { zone_id: zone.zoneId, items });
  const statuses = (answers: { status: number }[]) => answers.map((a) => a.status).sort((a, b) => a - b);

  const addUser = () => {
    next += 1;
    return db.manager.save(User, {
      fullName: 'Race Tester', mobileNumber: `014${next}`, email: `r${next}@race.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true, selectedZone: zone,
    });
  };
  const addProduct = (stock: number) =>
    db.manager.save(Product, {
      productName: 'Race Milk', category: 'Dairy', quantityAvailable: stock, unit: 'litre', expiryPhotoUrl: 'https://example.com/label.jpg',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), systemPrice: '25.00', merchantOriginalPrice: '95.00',
      moderationStatus: ProductModerationStatus.APPROVED, merchantId: merchant.merchantId,
    });
  const addBundle = async (listingIds: number[]) => {
    const bundle = await db.manager.save(ProductBundle, { bundleName: 'Race Pack', bundlePrice: '40.00', merchantId: merchant.merchantId });
    for (const listingId of listingIds) {
      await db.manager.save(BundleItem, { bundleId: bundle.bundleId, listingId, quantity: '1' });
    }
    return bundle.bundleId;
  };

  const stock = async (listingId: number) => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);
  // the stock history must tell the same story as the stock itself
  const history = async (listingId: number) =>
    (await db.manager.findBy(InventoryAdjustment, { listingId })).reduce((sum, row) => sum + Number(row.quantityChange), 0);
  const soldUnits = async (listingId: number) =>
    (await db.manager.findBy(OrderItemEntity, { listing_id: listingId })).reduce((sum, row) => sum + row.quantity, 0);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    next += 1;
    admin = await db.manager.save(Administrator, { fullName: 'Race Admin', email: `a${next}@race.test`, passwordHash: 'not-a-real-hash', roleTier: 'super' });
    zone = await db.manager.save(ServiceZone, { zoneName: 'Race Zone', boundaryDefinition: 'Test only', createdByAdmin: admin });
    const owner = await addUser();
    merchant = await db.manager.save(Merchant, {
      businessName: 'Race Store', businessCategory: 'Grocery', contactPerson: 'Race Owner', contactPhone: owner.mobileNumber, status: 'approved', user: owner,
    });
    await db.manager.save(MerchantZone, { merchantId: merchant.merchantId, zoneId: zone.zoneId });
    merchantToken = jwt.sign({ sub: owner.userId, merchantId: merchant.merchantId, role: 'merchant', accountType: 'merchant' });
    for (let i = 0; i < 20; i++) {
      const user = await addUser();
      customers.push({ userId: user.userId, token: jwt.sign({ sub: user.userId, mobileNumber: user.mobileNumber, role: 'user', accountType: 'user' }) });
    }
  });

  // deletes only what this file created
  afterAll(async () => {
    const orders = await db.manager.findBy(OrderEntity, { zone_id: zone.zoneId });
    const orderIds = orders.map((o) => o.order_id);
    await db.manager.delete(Notification, { relatedOrderId: In(orderIds) });
    await db.manager.delete(PaymentEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderItemEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderEntity, { order_id: In(orderIds) });
    await db.manager.delete(InventoryAdjustment, { merchantId: merchant.merchantId });
    await db.manager.delete(ProductBundle, { merchantId: merchant.merchantId });
    await db.manager.delete(Product, { merchantId: merchant.merchantId });
    await db.manager.delete(Merchant, { merchantId: merchant.merchantId });
    await db.manager.delete(User, { email: Like('%@race.test') });
    await db.manager.delete(ServiceZone, { zoneId: zone.zoneId });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
  });

  it('two customers, one unit: one order, and a clear message for the other', async () => {
    for (let round = 0; round < 10; round++) {
      const { listingId } = await addProduct(1);
      const answers = await Promise.all([0, 1].map((c) => order(c, [{ listing_id: listingId, quantity: 1 }])));
      expect(statuses(answers)).toEqual([201, 400]);
      expect(answers.find((a) => a.status === 400)!.body.message).toContain('Insufficient stock for Race Milk');
      expect(await stock(listingId)).toBe(0);
      expect(await soldUnits(listingId)).toBe(1);
      expect(await history(listingId)).toBe(-1);
    }
  });

  it('20 customers, one unit: only one gets it', async () => {
    const { listingId } = await addProduct(1);
    const answers = await Promise.all(customers.map((_, c) => order(c, [{ listing_id: listingId, quantity: 1 }])));
    expect(answers.filter((a) => a.status === 201)).toHaveLength(1);
    expect(answers.filter((a) => a.status === 400)).toHaveLength(19);
    expect(await stock(listingId)).toBe(0);
    expect(await soldUnits(listingId)).toBe(1);
  });

  it('20 customers want 2 each of 7 units: 3 orders, 1 unit stays', async () => {
    const { listingId } = await addProduct(7);
    const answers = await Promise.all(customers.map((_, c) => order(c, [{ listing_id: listingId, quantity: 2 }])));
    expect(answers.filter((a) => a.status === 201)).toHaveLength(3);
    expect(answers.filter((a) => a.status === 400)).toHaveLength(17);
    expect(await stock(listingId)).toBe(1);
    expect(await history(listingId)).toBe(-6);
  });

  it('one customer pressing the button 10 times also gets only the one unit', async () => {
    const { listingId } = await addProduct(1);
    const answers = await Promise.all(Array.from({ length: 10 }, () => order(0, [{ listing_id: listingId, quantity: 1 }])));
    expect(answers.filter((a) => a.status === 201)).toHaveLength(1);
    expect(await stock(listingId)).toBe(0);
  });

  it('the last unit is wanted alone and inside a bundle: only one of them gets it', async () => {
    for (let round = 0; round < 10; round++) {
      const milk = (await addProduct(1)).listingId;
      const bread = (await addProduct(5)).listingId;
      const bundleId = await addBundle([milk, bread]);
      const answers = await Promise.all([order(0, [{ listing_id: milk, quantity: 1 }]), order(1, [{ bundle_id: bundleId, quantity: 1 }])]);
      expect(statuses(answers)).toEqual([201, 400]);
      expect(await stock(milk)).toBe(0);
      // a refused bundle must not keep the bread
      expect(await stock(bread)).toBe(answers[1].status === 201 ? 4 : 5);
    }
  });

  it('two customers with the same products in opposite order both get an answer, no server error', async () => {
    for (let round = 0; round < 10; round++) {
      const milk = { listing_id: (await addProduct(10)).listingId, quantity: 1 };
      const bread = { listing_id: (await addProduct(10)).listingId, quantity: 1 };
      const answers = await Promise.all(Array.from({ length: 10 }, (_, c) => order(c, c % 2 === 0 ? [milk, bread] : [bread, milk])));
      expect(statuses(answers)).toEqual(Array(10).fill(201));
      expect(await stock(milk.listing_id)).toBe(0);
      expect(await stock(bread.listing_id)).toBe(0);
    }
  });

  it('bundles with the same products in opposite order also work together', async () => {
    for (let round = 0; round < 10; round++) {
      const milk = (await addProduct(10)).listingId;
      const bread = (await addProduct(10)).listingId;
      const bundleId = await addBundle([milk, bread]);
      const products = [bread, milk].map((id) => ({ listing_id: id, quantity: 1 }));
      const answers = await Promise.all(Array.from({ length: 10 }, (_, c) => order(c, c % 2 === 0 ? [{ bundle_id: bundleId, quantity: 1 }] : products)));
      expect(statuses(answers)).toEqual(Array(10).fill(201));
      expect(await stock(milk)).toBe(0);
      expect(await stock(bread)).toBe(0);
    }
  });

  it('cancelled orders give their stock back while others are buying', async () => {
    for (let round = 0; round < 10; round++) {
      const milk = { listing_id: (await addProduct(10)).listingId, quantity: 1 };
      const bread = { listing_id: (await addProduct(10)).listingId, quantity: 1 };
      const old = await Promise.all([0, 1, 2, 3, 4].map((c) => order(c, [bread, milk])));
      const answers = await Promise.all([
        ...old.map((o) => send('patch', `/orders/update-status/${o.body.order_id}`, merchantToken, { order_status: 'Cancelled' })),
        ...[5, 6, 7, 8, 9].map((c) => order(c, [milk, bread])),
      ]);
      expect(statuses(answers)).toEqual([...Array(5).fill(200), ...Array(5).fill(201)]);
      expect(await stock(milk.listing_id)).toBe(5);
      expect(await stock(bread.listing_id)).toBe(5);
      expect(await history(milk.listing_id)).toBe(-5);
    }
  });

  it('an unpaid last unit goes back once after the hold time, then one new customer gets it', async () => {
    const { listingId } = await addProduct(1);
    const first = await order(0, [{ listing_id: listingId, quantity: 1 }]).expect(201);
    await order(1, [{ listing_id: listingId, quantity: 1 }]).expect(400);

    // the hold ends; two clean-ups and a late payment arrive together
    await db.manager.update(OrderEntity, { order_id: first.body.order_id }, { reservation_expires_at: new Date(Date.now() - 1000) });
    const orders = app.get(OrdersService);
    const pay = { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: randomUUID() };
    const [payment] = await Promise.all([
      send('post', `/payments/orders/${first.body.order_id}/simulate`, customers[0].token, pay),
      orders.releaseExpiredReservations(),
      orders.releaseExpiredReservations(),
    ]);
    expect(payment.status).toBe(409);
    expect(await stock(listingId)).toBe(1);

    const answers = await Promise.all([1, 2].map((c) => order(c, [{ listing_id: listingId, quantity: 1 }])));
    expect(statuses(answers)).toEqual([201, 400]);
    expect(await stock(listingId)).toBe(0);
  });
});
