import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In, Like } from 'typeorm';

import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { AppModule } from './../src/app.module.js';
import { InventoryAdjustment } from './../src/inventory/entities/inventory-adjustment.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Notification } from './../src/notification/entities/notification.entity.js';
import { OrderItemEntity } from './../src/orders/entities/order-item.entity.js';
import { OrderEntity } from './../src/orders/entities/order.entity.js';
import { Product, ProductModerationStatus } from './../src/products/entities/product.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// FR-42 to FR-46: the store prepares a paid order and hands it over with the pickup code.
// Real HTTP requests and a real database.
describe('Order handover (e2e)', { timeout: 30000 }, () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let zone: ServiceZone;
  let customer: User;
  let stores: { merchantId: number; token: string }[] = [];
  let customerToken: string;
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  const RIGHT = '483921';
  const WRONG = '111111';

  const get = (path: string, token: string) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);
  const status = (orderId: number, order_status: string, token = stores[0].token) =>
    request(app.getHttpServer()).patch(`/orders/update-status/${orderId}`).set('Authorization', `Bearer ${token}`).send({ order_status });
  const pickup = (orderId: number | string, pickup_code: string, token = stores[0].token) =>
    request(app.getHttpServer()).post(`/orders/${orderId}/confirm-pickup`).set('Authorization', `Bearer ${token}`).send({ pickup_code });
  const statuses = (answers: { status: number }[]) => answers.map((a) => a.status).sort((a, b) => a - b);

  const addUser = () => {
    next += 1;
    return db.manager.save(User, {
      fullName: 'Handover Tester', mobileNumber: `014${next}`, email: `h${next}@handover.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true, selectedZone: zone,
    });
  };

  // an order of 2 units; 8 of 10 units are left
  const addOrder = async (order_status = 'Ready for Pickup') => {
    const product = await db.manager.save(Product, {
      productName: 'Handover Milk', category: 'Dairy', quantityAvailable: 8, unit: 'litre', expiryPhotoUrl: 'https://example.com/label.jpg',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), systemPrice: '25.00', merchantOriginalPrice: '95.00',
      moderationStatus: ProductModerationStatus.APPROVED, merchantId: stores[0].merchantId,
    });
    const order = await db.manager.save(OrderEntity, {
      order_status, pickup_code: RIGHT, total_amount: '50.00', user_id: customer.userId, zone_id: zone.zoneId,
    });
    await db.manager.save(OrderItemEntity, { order_id: order.order_id, listing_id: product.listingId, quantity: 2, unit_price: '25.00' });
    return { id: order.order_id, listingId: product.listingId };
  };
  const saved = (orderId: number) => db.manager.findOneByOrFail(OrderEntity, { order_id: orderId });
  const stock = async (listingId: number) => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    next += 1;
    admin = await db.manager.save(Administrator, { fullName: 'Handover Admin', email: `a${next}@handover.test`, passwordHash: 'not-a-real-hash', roleTier: 'super' });
    zone = await db.manager.save(ServiceZone, { zoneName: 'Handover Zone', boundaryDefinition: 'Test only', createdByAdmin: admin });
    customer = await addUser();
    customerToken = jwt.sign({ sub: customer.userId, mobileNumber: customer.mobileNumber, role: 'user', accountType: 'user' });
    for (const businessName of ['Handover Store', 'Other Store']) {
      const owner = await addUser();
      const store = await db.manager.save(Merchant, {
        businessName, businessCategory: 'Grocery', contactPerson: 'Handover Owner', contactPhone: owner.mobileNumber, status: 'approved', user: owner,
      });
      stores.push({
        merchantId: store.merchantId,
        token: jwt.sign({ sub: owner.userId, merchantId: store.merchantId, role: 'merchant', accountType: 'merchant' }),
      });
    }
  });

  // deletes only what this file created
  afterAll(async () => {
    const orderIds = (await db.manager.findBy(OrderEntity, { zone_id: zone.zoneId })).map((o) => o.order_id);
    const merchantId = In(stores.map((s) => s.merchantId));
    await db.manager.delete(Notification, { relatedOrderId: In(orderIds) });
    await db.manager.delete(OrderItemEntity, { order_id: In(orderIds) });
    await db.manager.delete(OrderEntity, { order_id: In(orderIds) });
    await db.manager.delete(InventoryAdjustment, { merchantId });
    await db.manager.delete(Product, { merchantId });
    await db.manager.delete(Merchant, { merchantId });
    await db.manager.delete(User, { email: Like('%@handover.test') });
    await db.manager.delete(ServiceZone, { zoneId: zone.zoneId });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
  });

  it('a paid order goes step by step to the customer', async () => {
    const { id, listingId } = await addOrder('Confirmed');
    await pickup(id, RIGHT).expect(400);
    await status(id, 'Ready for Pickup').expect(400);
    await status(id, 'Preparing').expect(200);
    await status(id, 'Ready for Pickup').expect(200);
    expect((await pickup(id, WRONG).expect(400)).body.message).toBe('Invalid or expired pickup code');
    await pickup(id, RIGHT).expect(201);

    const order = await saved(id);
    expect(order.order_status).toBe('Picked Up');
    expect(order.merchant_handover_at).not.toBeNull();
    expect(order.pickup_code).toBeNull();
    expect(await stock(listingId)).toBe(8);
    await status(id, 'Cancelled').expect(400);
  });

  it('the store never sees the pickup code, and sees only its own orders', async () => {
    const { id } = await addOrder();
    const mine = await get('/orders/merchant/my', stores[0].token).expect(200);
    expect(mine.body.find((o: OrderEntity) => o.order_id === id).pickup_code).toBeNull();
    expect(JSON.stringify(mine.body)).not.toContain(RIGHT);
    expect((await get('/orders/merchant/my', stores[1].token).expect(200)).body).toEqual([]);
    await get('/orders/merchant/my', customerToken).expect(403);
    await get(`/orders/${id}`, stores[0].token).expect(403);
  });

  it('another store gets the same answer for a right and a wrong code', async () => {
    const { id } = await addOrder();
    const wrong = await pickup(id, WRONG, stores[1].token).expect(403);
    const right = await pickup(id, RIGHT, stores[1].token).expect(403);
    expect(right.body).toEqual(wrong.body);
    await status(id, 'Cancelled', stores[1].token).expect(403);

    // and before the order is ready it does not tell the status either
    const early = await addOrder('Preparing');
    expect((await pickup(early.id, RIGHT, stores[1].token).expect(403)).body).toEqual(wrong.body);
    expect((await saved(id)).order_status).toBe('Ready for Pickup');
  });

  it('the code cannot be guessed: 5 tries, then a block, also for 30 guesses at once', async () => {
    const { id } = await addOrder();
    const answers = await Promise.all(Array.from({ length: 30 }, () => pickup(id, WRONG)));
    expect(statuses(answers)).toEqual([...Array(5).fill(400), ...Array(25).fill(429)]);

    // the right code is refused too, and another way to write the number does not help
    const blocked = await pickup(id, RIGHT).expect(429);
    expect(blocked.body.message).toContain('Too many wrong tries for this order');
    await pickup(`00${id}`, RIGHT).expect(429);
    expect((await saved(id)).order_status).toBe('Ready for Pickup');

    // other orders of the store still work
    await pickup((await addOrder()).id, RIGHT).expect(201);
  });

  it('another store cannot use up the tries of the real store', async () => {
    const { id } = await addOrder();
    await Promise.all(Array.from({ length: 10 }, () => pickup(id, WRONG, stores[1].token)));
    await pickup(id, RIGHT).expect(201);
  });

  it('the right code 5 times at once is one handover and one message', async () => {
    const { id } = await addOrder();
    const answers = await Promise.all(Array.from({ length: 5 }, () => pickup(id, RIGHT)));
    expect(statuses(answers)).toEqual([201, 400, 400, 400, 400]);
    expect(await db.manager.countBy(Notification, { relatedOrderId: id, type: 'ORDER_PICKED_UP' })).toBe(1);
  });

  it('handover, No Show and Cancel at the same moment: one wins and the stock is right', async () => {
    for (let round = 0; round < 10; round++) {
      const { id, listingId } = await addOrder();
      const answers = await Promise.all([pickup(id, RIGHT), status(id, 'No Show'), status(id, 'Cancelled')]);
      expect(answers.filter((a) => a.status < 300)).toHaveLength(1);
      expect(await stock(listingId)).toBe((await saved(id)).order_status === 'Picked Up' ? 8 : 10);
    }
  });

  it('No Show and Cancel give the stock back only once', async () => {
    for (const closed of ['No Show', 'Cancelled']) {
      const { id, listingId } = await addOrder();
      const answers = await Promise.all(Array.from({ length: 5 }, () => status(id, closed)));
      expect(statuses(answers)).toEqual([200, 400, 400, 400, 400]);
      expect(await stock(listingId)).toBe(10);
      await pickup(id, RIGHT).expect(400);
    }
  });
});
