import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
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
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// FR-13 / FR-47 to FR-51: a closed store cannot be paid, and one payment request counts once.
// Real HTTP requests and a real database, sent at the same moment.
describe('Payments (e2e)', { timeout: 30000 }, () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let zone: ServiceZone;
  let merchant: Merchant;
  let ownerId: number;
  let customers: { userId: number; token: string }[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  const send = (method: 'post', path: string, token: string, body: object = {}) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(body);
  const statuses = (answers: { status: number }[]) => answers.map((a) => a.status).sort((a, b) => a - b);

  const addUser = () => {
    next += 1;
    return db.manager.save(User, {
      fullName: 'Pay Tester', mobileNumber: `016${next}`, email: `p${next}@pay.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true, selectedZone: zone,
    });
  };
  const addProduct = async (stock: number) => {
    const { listingId } = await db.manager.save(Product, {
      productName: 'Pay Milk', category: 'Dairy', quantityAvailable: stock, unit: 'litre', expiryPhotoUrl: 'https://example.com/label.jpg',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), systemPrice: '25.00', merchantOriginalPrice: '95.00',
      moderationStatus: ProductModerationStatus.APPROVED, merchantId: merchant.merchantId,
    });
    return listingId;
  };
  // a new unpaid order of customer 0
  const newOrder = async (listingId: number) =>
    (await send('post', '/orders/place-order', customers[0].token, { zone_id: zone.zoneId, items: [{ listing_id: listingId, quantity: 1 }] }).expect(201)).body.order_id as number;
  const pay = (orderId: number, result = 'success', ref: string = randomUUID()) =>
    send('post', `/payments/orders/${orderId}/simulate`, customers[0].token, { payment_method: 'bKash', simulation_result: result, idempotency_ref: ref });
  const orderStatus = async (orderId: number) => (await db.manager.findOneByOrFail(OrderEntity, { order_id: orderId })).order_status;
  const payments = (orderId: number) => db.manager.findBy(PaymentEntity, { order_id: orderId });

  // a small copy of the SSLCommerz sandbox, so the test needs no internet and no real store
  let gateway: Server;
  const paidAt: Record<string, string> = {};
  const startGateway = async () => {
    gateway = createServer((req, res) => {
      let text = '';
      req.on('data', (part) => (text += part));
      req.on('end', () => {
        const url = new URL(req.url!, 'http://localhost');
        const id = url.searchParams.get('val_id') ?? '';
        if (req.method === 'POST') {
          const form = new URLSearchParams(text);
          paidAt[form.get('tran_id')!] = form.get('total_amount')!;
        }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(req.method === 'POST'
          ? { status: 'SUCCESS', GatewayPageURL: 'http://localhost/pay' }
          : { status: 'VALID', tran_id: id, amount: paidAt[id], currency_type: 'BDT', bank_tran_id: `BANK-${id}`, risk_level: '0' }));
      });
    });
    await new Promise<void>((done) => gateway.listen(0, '127.0.0.1', done));
    process.env.SSLCZ_BASE_URL = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`;
    process.env.SSLCZ_STORE_ID = 'test-store';
    process.env.SSLCZ_STORE_PASSWORD = 'test-only';
  };

  // what an administrator does: block the owner, or suspend the store
  const closings = {
    'the owner is blocked': [
      () => db.manager.update(User, { userId: ownerId }, { accountStatus: 'suspended' }),
      () => db.manager.update(User, { userId: ownerId }, { accountStatus: 'active' }),
    ],
    'the store is suspended': [
      () => db.manager.update(Merchant, { merchantId: merchant.merchantId }, { status: 'suspended' }),
      () => db.manager.update(Merchant, { merchantId: merchant.merchantId }, { status: 'approved' }),
    ],
  };
  beforeAll(async () => {
    await startGateway();
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    next += 1;
    admin = await db.manager.save(Administrator, { fullName: 'Pay Admin', email: `a${next}@pay.test`, passwordHash: 'not-a-real-hash', roleTier: 'super' });
    zone = await db.manager.save(ServiceZone, { zoneName: 'Pay Zone', boundaryDefinition: 'Test only', createdByAdmin: admin });
    const owner = await addUser();
    merchant = await db.manager.save(Merchant, {
      businessName: 'Pay Store', businessCategory: 'Grocery', contactPerson: 'Pay Owner', contactPhone: owner.mobileNumber, status: 'approved', user: owner,
    });
    await db.manager.save(MerchantZone, { merchantId: merchant.merchantId, zoneId: zone.zoneId });
    ownerId = owner.userId;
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
    await db.manager.delete(PaymentEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderItemEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderEntity, { order_id: In(orderIds) });
    await db.manager.delete(InventoryAdjustment, { merchantId: merchant.merchantId });
    await db.manager.delete(Product, { merchantId: merchant.merchantId });
    await db.manager.delete(Merchant, { merchantId: merchant.merchantId });
    await db.manager.delete(User, { email: Like('%@pay.test') });
    await db.manager.delete(ServiceZone, { zoneId: zone.zoneId });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
    gateway.close();
  });

  for (const [reason, [close, open]] of Object.entries(closings)) {
    it(`no payment when ${reason} after the order was placed`, async () => {
      const orderId = await newOrder(await addProduct(5));
      await close();
      try {
        const demo = await pay(orderId);
        expect(demo.status).toBe(409);
        expect(demo.body.message).toContain('This store is closed');
        const online = await send('post', `/payments/orders/${orderId}/sslcommerz`, customers[0].token);
        expect(online.status).toBe(409);
        expect(await payments(orderId)).toHaveLength(0);
        expect(await orderStatus(orderId)).toBe('Pending Payment');
      } finally {
        await open();
      }
      // open again: the customer can pay
      await pay(orderId).expect(201);
      expect(await orderStatus(orderId)).toBe('Confirmed');
    });

    it(`money that arrives after ${reason} is marked for a refund, also when the notice comes twice`, async () => {
      const orderId = await newOrder(await addProduct(5));
      await send('post', `/payments/orders/${orderId}/sslcommerz`, customers[0].token).expect(201);
      const [{ idempotency_ref: tranId }] = await payments(orderId);
      await close();
      try {
        const notice = () => request(app.getHttpServer()).post('/payments/sslcommerz/success').type('form').send({ tran_id: tranId, val_id: tranId });
        for (const answer of await Promise.all([notice(), notice()])) {
          expect(answer.headers.location).toContain(`/customer/orders/${orderId}/pay?payment=refund`);
        }
        expect((await payments(orderId)).map((p) => p.payment_status)).toEqual(['Needs Refund']);
        expect(await orderStatus(orderId)).toBe('Pending Payment');
        expect(await db.manager.countBy(Notification, { relatedOrderId: orderId, type: 'PAYMENT_NEEDS_REFUND' })).toBe(1);
      } finally {
        await open();
      }
    });
  }

  it('an online payment for an open store still confirms the order', async () => {
    const orderId = await newOrder(await addProduct(5));
    await send('post', `/payments/orders/${orderId}/sslcommerz`, customers[0].token).expect(201);
    const [{ idempotency_ref: tranId }] = await payments(orderId);
    await request(app.getHttpServer()).post('/payments/sslcommerz/success').type('form').send({ tran_id: tranId, val_id: tranId }).expect(303);
    expect(await orderStatus(orderId)).toBe('Confirmed');
  });

  for (const result of ['success', 'failure']) {
    it(`the same payment request 5 times at once (${result}) gives one payment and the same answer`, async () => {
      const orderId = await newOrder(await addProduct(5));
      const ref = randomUUID();
      const answers = await Promise.all(Array.from({ length: 5 }, () => pay(orderId, result, ref)));
      expect(statuses(answers)).toEqual(Array(5).fill(201));
      expect(new Set(answers.map((a) => a.body.payment.payment_id)).size).toBe(1);
      expect(await payments(orderId)).toHaveLength(1);
    });
  }

  it('5 different payments at once: the order is paid once', async () => {
    const orderId = await newOrder(await addProduct(5));
    const answers = await Promise.all(Array.from({ length: 5 }, () => pay(orderId)));
    expect(statuses(answers)).toEqual([201, 409, 409, 409, 409]);
    expect(await payments(orderId)).toHaveLength(1);
  });

  it("another customer cannot pay, or reuse a payment of, someone else's order", async () => {
    const orderId = await newOrder(await addProduct(5));
    const ref = randomUUID();
    await pay(orderId, 'failure', ref).expect(201);
    for (const path of ['simulate', 'sslcommerz']) {
      const body = path === 'simulate' ? { payment_method: 'bKash', simulation_result: 'success', idempotency_ref: ref } : {};
      await send('post', `/payments/orders/${orderId}/${path}`, customers[1].token, body).expect(404);
    }
  });
});
