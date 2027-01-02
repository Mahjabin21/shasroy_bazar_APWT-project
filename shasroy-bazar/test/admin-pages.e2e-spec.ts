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
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { OrderItemEntity } from './../src/orders/entities/order-item.entity.js';
import { OrderEntity } from './../src/orders/entities/order.entity.js';
import { Product, ProductModerationStatus } from './../src/products/entities/product.entity.js';
import { PurchaseLimitEntity } from './../src/purchase-limits/entities/purchase-limit.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// FR-34, FR-44, FR-66 to FR-68: what the admin pages for orders, limits, payments and reports get.
// Real HTTP requests and a real database.
describe('Admin pages: orders, purchase limits, payments and reports (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let zone: ServiceZone;
  let merchant: Merchant;
  let customer: User;
  let bundleId: number;
  const listingIds: number[] = [];
  const tokens: Record<string, string> = {};
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  const send = (method: 'get' | 'post' | 'patch' | 'delete', url: string, who = 'admin') =>
    request(app.getHttpServer())[method](url).set('Authorization', `Bearer ${tokens[who]}`);
  const setLimit = (body: object) => send('post', '/purchase-limits/set-limit').send(body);

  const addUser = () => {
    next += 1;
    return db.manager.save(User, {
      fullName: 'Admin Page Tester', mobileNumber: `015${next}`, email: `p${next}@adminpage.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true, selectedZone: zone,
    });
  };
  const addProduct = async (productName: string, stock = 10) => {
    const { listingId } = await db.manager.save(Product, {
      productName, category: 'Dairy', quantityAvailable: stock, unit: 'litre', expiryPhotoUrl: 'https://example.com/label.jpg',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), systemPrice: '25.00', merchantOriginalPrice: '95.00',
      moderationStatus: ProductModerationStatus.APPROVED, merchantId: merchant.merchantId,
    });
    listingIds.push(listingId);
    return listingId;
  };
  const addOrder = async (order_status: string, item: { listing_id?: number; bundle_id?: number; quantity: number }) => {
    const order = await db.manager.save(OrderEntity, {
      order_status, pickup_code: '456789', total_amount: '25.00', user_id: customer.userId, zone_id: zone.zoneId,
    });
    await db.manager.save(OrderItemEntity, { order_id: order.order_id, unit_price: '25.00', ...item });
    return order.order_id;
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    next += 1;
    admin = await db.manager.save(Administrator, { fullName: 'Page Admin', email: `a${next}@adminpage.test`, passwordHash: 'not-a-real-hash', roleTier: 'super' });
    zone = await db.manager.save(ServiceZone, { zoneName: 'Admin Page Zone', boundaryDefinition: 'Test only', createdByAdmin: admin });
    customer = await addUser();
    const owner = await addUser();
    merchant = await db.manager.save(Merchant, {
      businessName: 'Admin Page Store', businessCategory: 'Grocery', contactPerson: 'Page Owner', contactPhone: owner.mobileNumber, status: 'approved', user: owner,
    });
    tokens.admin = jwt.sign({ sub: admin.adminId, email: admin.email, role: 'admin', accountType: 'administrator' });
    tokens.user = jwt.sign({ sub: customer.userId, mobileNumber: customer.mobileNumber, role: 'user', accountType: 'user' });

    const bundle = await db.manager.save(ProductBundle, { bundleName: 'Admin Page Pack', bundlePrice: '40.00', merchantId: merchant.merchantId });
    bundleId = bundle.bundleId;
    for (const name of ['Pack Milk', 'Pack Bread']) {
      await db.manager.save(BundleItem, { bundleId, listingId: await addProduct(name), quantity: '3' });
    }
  });

  // deletes only what this file created
  afterAll(async () => {
    const orderIds = (await db.manager.findBy(OrderEntity, { zone_id: zone.zoneId })).map((o) => o.order_id);
    await db.manager.delete(OrderItemEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderEntity, { order_id: In(orderIds) });
    await db.manager.delete(PurchaseLimitEntity, { listing_id: In(listingIds) });
    await db.manager.delete(ProductBundle, { merchantId: merchant.merchantId });
    await db.manager.delete(Product, { merchantId: merchant.merchantId });
    await db.manager.delete(Merchant, { merchantId: merchant.merchantId });
    await db.manager.delete(User, { email: Like('%@adminpage.test') });
    await db.manager.delete(ServiceZone, { zoneId: zone.zoneId });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
  });

  it('only an administrator can open these pages', async () => {
    for (const url of ['/orders', '/orders/user/1', '/refunds', '/purchase-limits', '/administrator/payments', '/administrator/payments/channels', '/administrator/reports/summary']) {
      await request(app.getHttpServer()).get(url).expect(401);
      await send('get', url, 'user').expect(403);
    }
    await send('post', '/orders/release-expired-reservations', 'user').expect(403);
    await send('post', '/purchase-limits/set-limit', 'user').send({ listing_id: listingIds[0], max_quantity: 1 }).expect(403);
    await send('delete', '/purchase-limits/1', 'user').expect(403);
  });

  it('an administrator never gets the pickup code, the customer still does', async () => {
    const id = await addOrder('Ready for Pickup', { listing_id: listingIds[0], quantity: 1 });

    const all = await send('get', '/orders').expect(200);
    const mine = all.body.find((o: any) => o.order_id === id);
    expect(mine).toMatchObject({ order_status: 'Ready for Pickup', pickup_code: null });
    expect(mine.items[0].item_name).toBe('Pack Milk');

    const ofUser = await send('get', `/orders/user/${customer.userId}`).expect(200);
    const one = await send('get', `/orders/${id}`).expect(200);
    expect(JSON.stringify([all.body, ofUser.body, one.body])).not.toContain('456789');

    expect((await send('get', `/orders/${id}`, 'user').expect(200)).body.pickup_code).toBe('456789');
    expect((await send('get', `/orders/${id}/pickup-info`, 'user').expect(200)).body.pickup_code).toBe('456789');
  });

  it('a limit saved many times at once is saved once, without an error', async () => {
    for (let round = 0; round < 5; round++) {
      const listing_id = await addProduct('Limit Race Milk');
      const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => setLimit({ listing_id, max_quantity: i + 1 })));
      expect(answers.map((a) => a.status)).toEqual(Array(8).fill(201));
      expect(await db.manager.countBy(PurchaseLimitEntity, { listing_id })).toBe(1);
    }
  });

  it('refuses numbers that do not fit in the database', async () => {
    const listing_id = listingIds[0];
    for (const body of [
      { listing_id, max_quantity: 2147483648 }, { listing_id, max_quantity: 0 }, { listing_id, max_quantity: 1.5 },
      { listing_id: 2147483648, max_quantity: 1 }, { listing_id: 0, max_quantity: 1 },
    ]) {
      await setLimit(body).expect(400);
    }
    await setLimit({ listing_id: 2147483647, max_quantity: 1 }).expect(404);
  });

  it('the limit list has the name of a product that is sold out', async () => {
    const listing_id = await addProduct('Sold Out Honey', 0);
    await setLimit({ listing_id, max_quantity: 2, period_type: 'weekly' }).expect(201);
    const { body } = await send('get', '/purchase-limits').expect(200);
    expect(body.find((l: any) => l.listing_id === listing_id)).toMatchObject({ product_name: 'Sold Out Honey', max_quantity: 2, period_type: 'weekly' });
  });

  it('the report counts the products inside a bundle, only for orders that were picked up', async () => {
    const units = async () => (await send('get', '/administrator/reports/summary').expect(200)).body.sales.unitsCollected;
    const before = await units();
    // very large orders, because other test files may add or delete a few units at the same time.
    // A wrong bundle or a counted No Show would change the number by 100000 or more
    await addOrder('Picked Up', { bundle_id: bundleId, quantity: 100000 });
    await addOrder('Picked Up', { listing_id: listingIds[0], quantity: 100000 });
    await addOrder('No Show', { listing_id: listingIds[0], quantity: 100000 });
    const added = (await units()) - before;
    expect(added).toBeGreaterThan(699000);
    expect(added).toBeLessThan(701000);
  });
});
