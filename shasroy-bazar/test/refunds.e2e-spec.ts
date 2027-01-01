import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In, Like } from 'typeorm';

import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { AppModule } from './../src/app.module.js';
import { InventoryAdjustment } from './../src/inventory/entities/inventory-adjustment.entity.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Notification } from './../src/notification/entities/notification.entity.js';
import { OrderItemEntity } from './../src/orders/entities/order-item.entity.js';
import { OrderEntity } from './../src/orders/entities/order.entity.js';
import { PaymentEntity } from './../src/payment/entities/payment.entity.js';
import { Product, ProductModerationStatus } from './../src/products/entities/product.entity.js';
import { RefundEntity } from './../src/refunds/entities/refund.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// FR-52: one refund for one order, and one decision for one refund. FR-32: wrong ids get a clear answer.
// Real HTTP requests and a real database, sent at the same moment.
describe('Refunds and order input (e2e)', { timeout: 30000 }, () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let zone: ServiceZone;
  let merchant: Merchant;
  let merchantToken: string;
  let adminToken: string;
  let customers: { userId: number; token: string }[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  const send = (method: 'get' | 'post' | 'patch', path: string, token: string, body: object = {}) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(body);
  const statuses = (answers: { status: number }[]) => answers.map((a) => a.status).sort((a, b) => a - b);

  const addUser = () => {
    next += 1;
    return db.manager.save(User, {
      fullName: 'Refund Tester', mobileNumber: `013${next}`, email: `f${next}@refund.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true, selectedZone: zone,
    });
  };
  const addProduct = async (stock: number) => {
    const { listingId } = await db.manager.save(Product, {
      productName: 'Refund Milk', category: 'Dairy', quantityAvailable: stock, unit: 'litre', expiryPhotoUrl: 'https://example.com/label.jpg',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), systemPrice: '25.00', merchantOriginalPrice: '95.00',
      moderationStatus: ProductModerationStatus.APPROVED, merchantId: merchant.merchantId,
    });
    return listingId;
  };
  const stock = async (listingId: number) => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);
  // a new unpaid order of customer 0
  const newOrder = async (listingId: number) =>
    (await send('post', '/orders/place-order', customers[0].token, { zone_id: zone.zoneId, items: [{ listing_id: listingId, quantity: 1 }] }).expect(201)).body.order_id as number;
  const pay = (orderId: number, result = 'success', ref: string = randomUUID()) =>
    send('post', `/payments/orders/${orderId}/simulate`, customers[0].token, { payment_method: 'bKash', simulation_result: result, idempotency_ref: ref });
  // paid, then cancelled by the store: this order can be refunded
  const cancelledOrder = async () => {
    const orderId = await newOrder(await addProduct(5));
    await pay(orderId).expect(201);
    await send('patch', `/orders/update-status/${orderId}`, merchantToken, { order_status: 'Cancelled' }).expect(200);
    return orderId;
  };
  const ask = (orderId: number, reason = 'The store cancelled it', customer = 0) =>
    send('post', '/refunds/request-refund', customers[customer].token, { order_id: orderId, reason });
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    next += 1;
    admin = await db.manager.save(Administrator, { fullName: 'Refund Admin', email: `a${next}@refund.test`, passwordHash: 'not-a-real-hash', roleTier: 'super' });
    adminToken = jwt.sign({ sub: admin.adminId, role: 'admin', email: admin.email, accountType: 'administrator' });
    zone = await db.manager.save(ServiceZone, { zoneName: 'Refund Zone', boundaryDefinition: 'Test only', createdByAdmin: admin });
    const owner = await addUser();
    merchant = await db.manager.save(Merchant, {
      businessName: 'Refund Store', businessCategory: 'Grocery', contactPerson: 'Refund Owner', contactPhone: owner.mobileNumber, status: 'approved', user: owner,
    });
    await db.manager.save(MerchantZone, { merchantId: merchant.merchantId, zoneId: zone.zoneId });
    merchantToken = jwt.sign({ sub: owner.userId, merchantId: merchant.merchantId, role: 'merchant', accountType: 'merchant' });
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
    await db.manager.delete(RefundEntity, { order_id: In(orderIds) });
    await db.manager.delete(PaymentEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderItemEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderEntity, { order_id: In(orderIds) });
    await db.manager.delete(InventoryAdjustment, { merchantId: merchant.merchantId });
    await db.manager.delete(Product, { merchantId: merchant.merchantId });
    await db.manager.delete(Merchant, { merchantId: merchant.merchantId });
    await db.manager.delete(User, { email: Like('%@refund.test') });
    await db.manager.delete(ServiceZone, { zoneId: zone.zoneId });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
  });

  it('6 refund requests at once for one order: one refund', async () => {
    for (let round = 0; round < 5; round++) {
      const orderId = await cancelledOrder();
      const answers = await Promise.all(Array.from({ length: 6 }, () => ask(orderId)));
      expect(statuses(answers)).toEqual([201, ...Array(5).fill(400)]);
      expect(await db.manager.countBy(RefundEntity, { order_id: orderId })).toBe(1);
    }
  });

  it('approve and reject at once: only one decision counts, and the customer hears it once', async () => {
    for (let round = 0; round < 5; round++) {
      const id = (await ask(await cancelledOrder()).expect(201)).body.refund_id;
      const answers = await Promise.all(
        ['approve', 'reject', 'approve', 'reject'].map((step) => send('patch', `/refunds/${step}/${id}`, adminToken, { admin_note: step })),
      );
      expect(statuses(answers)).toEqual([200, 400, 400, 400]);
      const refund = await db.manager.findOneByOrFail(RefundEntity, { refund_id: id });
      expect(refund.admin_note).toBe(refund.refund_status === 'Approved' ? 'approve' : 'reject');
      const news = await db.manager.findBy(Notification, { user: { userId: customers[0].userId }, message: Like(`%refund request #${id} is now%`) });
      expect(news).toHaveLength(1);
    }
  });

  it('a completed refund marks the payment as refunded, and the order cannot be refunded again', async () => {
    const orderId = await cancelledOrder();
    const id = (await ask(orderId).expect(201)).body.refund_id;
    await send('patch', `/refunds/approve/${id}`, adminToken).expect(200);
    await send('patch', `/refunds/complete/${id}`, adminToken).expect(200);
    expect((await db.manager.findOneByOrFail(PaymentEntity, { order_id: orderId })).payment_status).toBe('Refunded');
    await ask(orderId).expect(400);
  });

  it('after a rejected refund the customer can ask again', async () => {
    const orderId = await cancelledOrder();
    const id = (await ask(orderId).expect(201)).body.refund_id;
    await send('patch', `/refunds/reject/${id}`, adminToken).expect(200);
    await ask(orderId).expect(201);
  });

  it("another customer cannot ask for or read someone else's refund", async () => {
    const orderId = await cancelledOrder();
    await ask(orderId, 'Give me the money', 1).expect(400);
    const id = (await ask(orderId).expect(201)).body.refund_id;
    await send('get', `/refunds/${id}`, customers[1].token).expect(403);
    await send('patch', `/refunds/approve/${id}`, customers[0].token).expect(403);
  });

  it('a reason of only spaces is refused, spaces around a reason are removed', async () => {
    const orderId = await cancelledOrder();
    await ask(orderId, '          ').expect(400);
    expect((await ask(orderId, '  Store was closed  ').expect(201)).body.reason).toBe('Store was closed');
  });

  it('wrong ids get a clear message, not a server error', async () => {
    const listingId = await addProduct(5);
    const place = (item: object, zoneId = zone.zoneId) => send('post', '/orders/place-order', customers[0].token, { zone_id: zoneId, items: [item] });
    for (const id of [99999999999, 0, -1, 1.5, '1', { a: 1 }]) {
      expect((await place({ listing_id: id, quantity: 1 })).status).toBe(400);
      expect((await place({ bundle_id: id, quantity: 1 })).status).toBe(400);
      expect((await send('post', '/refunds/request-refund', customers[0].token, { order_id: id, reason: 'Wrong order id' })).status).toBe(400);
    }
    // null means "not given", so the other id is used
    expect((await place({ listing_id: null, bundle_id: 2147483647, quantity: 1 })).status).toBe(404);
    expect((await place({ listing_id: listingId, bundle_id: null, quantity: 1 })).status).toBe(201);
    expect((await place({ listing_id: null, bundle_id: null, quantity: 1 })).status).toBe(400);
  });
});
