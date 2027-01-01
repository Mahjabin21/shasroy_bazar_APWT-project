import { ClassSerializerInterceptor, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, ILike, In } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { MailService } from './../src/mail/mail.service.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Product } from './../src/products/entities/product.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// Blocked store owners, rejected applications and service zone names (bugs B-02 to B-05).
// Real HTTP requests and a real database. Only the email sending is replaced.
describe('Stores and zones (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin = '';
  let adminId = 0;
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  const newNumber = () => `015${(next += 1)}`;
  const zoneMark = `e2e${next}`; // every zone of this test holds this text
  const STORE_PIN = '739164';

  const send = (method: 'get' | 'post' | 'patch', path: string, token = '', body: object = {}) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(method === 'get' ? undefined : body);
  const form = (contactPhone: string, change: object = {}) =>
    ({ businessName: 'Test Store', businessCategory: 'Grocery', contactPerson: 'Test Person', contactPhone, pin: STORE_PIN, ...change });
  const newZone = async (name: string) =>
    (await send('post', '/service-zones/create-service-zone', admin, { zoneName: name, boundaryDefinition: 'Test area' }).expect(201)).body.zone.zoneId as number;

  const newCustomer = async (zoneId?: number) => {
    const mobileNumber = newNumber();
    const user = await db.manager.save(
      db.manager.create(User, {
        fullName: 'Test Person', mobileNumber, dateOfBirth: '1995-05-05' as unknown as Date, pinHash: await bcrypt.hash('1234', 4),
        termsConsent: true, registrationStatus: 'registered', ekycStatus: 'verified', ...(zoneId ? { selectedZone: { zoneId } } : {}),
      }),
    );
    userIds.push(user.userId);
    const token = (await send('post', '/auth/login', '', { mobileNumber, pin: '1234' }).expect(201)).body.accessToken as string;
    return { userId: user.userId, mobileNumber, token };
  };
  const apply = async () => {
    const owner = await newCustomer();
    const storeNumber = newNumber();
    const res = await send('post', '/merchants/register', owner.token, form(storeNumber)).expect(201);
    return { ...owner, storeNumber, merchantId: res.body.merchant.merchantId as number };
  };
  const decide = (merchantId: number, action: string, status = 200) =>
    send('patch', `/administrator/merchants/${merchantId}/${action}`, admin, { reason: 'Licence is not readable' }).expect(status);
  const approve = (merchantId: number, status = 200) =>
    send('patch', `/administrator/merchants/${merchantId}/approve`, admin).expect(status);
  const statusOf = async (merchantId: number) => (await db.manager.findOneByOrFail(Merchant, { merchantId })).status;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ send: async () => undefined })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
    await app.init();
    db = app.get(DataSource);

    const email = `${zoneMark}@admin.test`;
    adminId = (await db.manager.save(db.manager.create(Administrator, { fullName: 'Test Admin', email, passwordHash: await bcrypt.hash('Test@12345', 4), roleTier: 'super_admin' }))).adminId;
    admin = (await send('post', '/auth/admin-login', '', { email, password: 'Test@12345' }).expect(201)).body.accessToken;
  });

  afterAll(async () => {
    const stores = (await db.manager.findBy(Merchant, { user: { userId: In(userIds) } })).map((m) => m.merchantId);
    await db.query('DELETE FROM notifications WHERE merchant_id = ANY($1) OR user_id = ANY($2) OR admin_id = $3', [stores, userIds, adminId]);
    await db.manager.delete(Product, { merchantId: In(stores) });
    await db.manager.delete(MerchantZone, { merchantId: In(stores) });
    await db.manager.delete(Merchant, { merchantId: In(stores) });
    await db.manager.delete(User, { userId: In(userIds) });
    await db.manager.delete(ServiceZone, { zoneName: ILike(`%${zoneMark}%`) });
    await db.manager.delete(Administrator, { adminId });
    await app.close();
  });

  it('a blocked owner closes the store for customers, and unblocking opens it again', async () => {
    const zoneId = await newZone(`Shop ${zoneMark}`);
    const store = await apply();
    await approve(store.merchantId);
    await send('post', '/merchant-zones/assign', admin, { merchantId: store.merchantId, zoneId }).expect(201);
    const { listingId } = await db.manager.save(
      db.manager.create(Product, {
        productName: 'Test Rice', category: 'Grocery', quantityAvailable: 10, unit: 'kg', expiryDate: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10),
        expiryPhotoUrl: 'https://example.com/a.jpg', merchantOriginalPrice: 100, systemPrice: 60, listingStatus: 'ACTIVE', moderationStatus: 'APPROVED', merchantId: store.merchantId,
      } as object),
    ) as Product;
    const buyer = await newCustomer(zoneId);
    const listed = async () => (await send('get', '/products', buyer.token).expect(200)).body.items.length as number;
    const order = () => send('post', '/orders/place-order', buyer.token, { zone_id: zoneId, items: [{ listing_id: listingId, quantity: 1 }] });
    const stock = async () => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);

    expect(await listed()).toBe(1);
    await send('get', `/products/${listingId}`, buyer.token).expect(200);

    await send('patch', `/administrator/users/${store.userId}/suspend`, admin, { reason: 'Test' }).expect(200);
    expect(await listed()).toBe(0);
    await send('get', `/products/${listingId}`, buyer.token).expect(404);
    const refused = await order().expect(400);
    expect(refused.body.message).toMatch(/not available/);
    expect(await stock()).toBe(10);
    // the store itself was not changed
    expect(await statusOf(store.merchantId)).toBe('approved');

    await send('patch', `/administrator/users/${store.userId}/reactivate`, admin).expect(200);
    expect(await listed()).toBe(1);

    // a blocked buyer does not close the store of somebody else
    await send('patch', `/administrator/users/${(await newCustomer()).userId}/suspend`, admin, { reason: 'Test' }).expect(200);
    expect(await listed()).toBe(1);
  });

  it('a rejected store never becomes approved by deactivating and reactivating it', async () => {
    const store = await apply();
    await decide(store.merchantId, 'reject');
    await decide(store.merchantId, 'deactivate');
    const res = await send('patch', `/administrator/merchants/${store.merchantId}/reactivate`, admin).expect(200);
    expect(res.body.status).toBe('rejected');
    expect(await statusOf(store.merchantId)).toBe('rejected');
    await send('post', '/auth/merchant-login', '', { mobileNumber: store.storeNumber, pin: STORE_PIN }).expect(401);
  });

  it('an approved store still comes back as approved', async () => {
    const store = await apply();
    await approve(store.merchantId);
    for (const action of ['suspend', 'deactivate']) {
      await decide(store.merchantId, action);
      await send('patch', `/administrator/merchants/${store.merchantId}/reactivate`, admin).expect(200);
      expect(await statusOf(store.merchantId)).toBe('approved');
    }
  });

  it('a rejected person corrects the application, sends it again and can be approved', async () => {
    const store = await apply();
    await decide(store.merchantId, 'reject');
    const old = (await send('get', '/merchants/application', store.token).expect(200)).body.application;
    expect(old).toMatchObject({ status: 'rejected', businessCategory: 'Grocery', contactPerson: 'Test Person', reviewReason: 'Licence is not readable' });

    const pin = '640275';
    const res = await send('post', '/merchants/register', store.token, form(store.storeNumber, { businessName: 'Better Store', tradeLicenseRef: 'TRAD/1', pin })).expect(201);
    expect(res.body.merchant).toMatchObject({ merchantId: store.merchantId, businessName: 'Better Store', status: 'pending' });
    const row = await db.manager.findOneOrFail(Merchant, { where: { merchantId: store.merchantId }, relations: { reviewedByAdmin: true } });
    expect(row).toMatchObject({ reviewReason: null, reviewedAt: null, reviewedByAdmin: null, tradeLicenseRef: 'TRAD/1' });

    await approve(store.merchantId);
    await send('post', '/auth/merchant-login', '', { mobileNumber: store.storeNumber, pin }).expect(201);
    await send('post', '/auth/merchant-login', '', { mobileNumber: store.storeNumber, pin: STORE_PIN }).expect(401);
  });

  it('a pending, approved, suspended or deactivated store cannot apply again', async () => {
    const store = await apply();
    const again = () => send('post', '/merchants/register', store.token, form(newNumber())).expect(409);
    await again();
    await approve(store.merchantId);
    await again();
    await decide(store.merchantId, 'suspend');
    await again();
    await decide(store.merchantId, 'deactivate');
    await again();
    expect((await db.manager.findOneByOrFail(Merchant, { merchantId: store.merchantId })).contactPhone).toBe(store.storeNumber);
  });

  it('sending the corrected application 5 times at once saves it once, and the number rules still count', async () => {
    const store = await apply();
    const other = await apply();
    await decide(store.merchantId, 'reject');
    await send('post', '/merchants/register', store.token, form(other.storeNumber)).expect(409);
    await send('post', '/merchants/register', store.token, form(store.mobileNumber)).expect(400);
    await send('post', '/merchants/register', store.token, form(newNumber(), { pin: '123456' })).expect(400);
    expect(await statusOf(store.merchantId)).toBe('rejected');

    const answers = await Promise.all(Array.from({ length: 5 }, () => send('post', '/merchants/register', store.token, form(newNumber()))));
    expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([201, 409, 409, 409, 409]);
    expect(await db.manager.countBy(Merchant, { user: { userId: store.userId } })).toBe(1);
  });

  it('zone names are the same in small and capital letters and with extra spaces', async () => {
    const name = `North ${zoneMark}`;
    const zoneId = await newZone(name);
    for (const same of [name, name.toLowerCase(), name.toUpperCase(), `  North   ${zoneMark} `]) {
      await send('post', '/service-zones/create-service-zone', admin, { zoneName: same, boundaryDefinition: 'x' }).expect(409);
    }
    const second = await newZone(`South ${zoneMark}`);
    await send('patch', `/service-zones/${second}`, admin, { zoneName: name.toUpperCase() }).expect(409);
    // its own name in other letters is fine, and so is a change without a name
    await send('patch', `/service-zones/${zoneId}`, admin, { zoneName: name.toUpperCase() }).expect(200);
    await send('patch', `/service-zones/${zoneId}`, admin, { boundaryDefinition: 'New area' }).expect(200);
    for (const empty of ['', '   ']) {
      await send('post', '/service-zones/create-service-zone', admin, { zoneName: empty, boundaryDefinition: 'x' }).expect(400);
    }
  });

  it('10 equal zones sent at the same moment: only one is saved, the others get a clear answer', async () => {
    const body = { zoneName: `Rush ${zoneMark}`, boundaryDefinition: 'x' };
    const answers = await Promise.all(Array.from({ length: 10 }, () => send('post', '/service-zones/create-service-zone', admin, body)));
    expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([201, ...Array(9).fill(409)]);
    expect(await db.manager.countBy(ServiceZone, { zoneName: body.zoneName })).toBe(1);
  });
});
