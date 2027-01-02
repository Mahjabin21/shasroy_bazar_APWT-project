import { ClassSerializerInterceptor, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { MailService } from './../src/mail/mail.service.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Product } from './../src/products/entities/product.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// Merchant donations (FR-37, FR-39): stock goes out once and comes back once (M05).
// Real HTTP requests and a real database. Only the email sending is replaced.
describe('Merchant donations (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin = '';
  let adminId = 0;
  let merchant = '';
  let merchantId = 0;
  let userId = 0;
  let zoneId = 0;
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  const newNumber = () => `016${(next += 1)}`;
  const mark = `m05e2e${next}`;
  const STORE_PIN = '739164';

  const send = (method: 'get' | 'post' | 'patch', path: string, token = '', body: object = {}) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(method === 'get' ? undefined : body);
  const newProduct = async (quantity: number) =>
    (await db.manager.save(
      db.manager.create(Product, {
        productName: `Rice ${mark}`, category: 'Grains', quantityAvailable: quantity, unit: 'kg',
        expiryDate: new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10), expiryPhotoUrl: 'https://example.com/label.jpg',
        merchantId, moderationStatus: 'APPROVED', listingStatus: 'ACTIVE', systemPrice: 50,
      } as Partial<Product>),
    )).listingId;
  const stockOf = async (listingId: number) => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);
  const donate = (listingId: number, quantity: number) =>
    send('post', '/donations/merchant-donate', merchant, { listing_id: listingId, zone_id: zoneId, quantity });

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

    const email = `${mark}@admin.test`;
    adminId = (await db.manager.save(db.manager.create(Administrator, { fullName: 'Test Admin', email, passwordHash: await bcrypt.hash('Test@12345', 4), roleTier: 'super_admin' }))).adminId;
    admin = (await send('post', '/auth/admin-login', '', { email, password: 'Test@12345' }).expect(201)).body.accessToken;

    zoneId = (await send('post', '/service-zones/create-service-zone', admin, { zoneName: `Zone ${mark}`, boundaryDefinition: 'Test area' }).expect(201)).body.zone.zoneId;
    userId = (await db.manager.save(
      db.manager.create(User, {
        fullName: 'Test Owner', mobileNumber: newNumber(), dateOfBirth: '1995-05-05' as unknown as Date, pinHash: await bcrypt.hash('1234', 4),
        termsConsent: true, registrationStatus: 'registered', ekycStatus: 'verified',
      }),
    )).userId;
    const storeNumber = newNumber();
    merchantId = (await db.manager.save(
      db.manager.create(Merchant, {
        businessName: 'Test Store', businessCategory: 'Grocery', contactPerson: 'Test Owner', contactPhone: storeNumber,
        pinHash: await bcrypt.hash(STORE_PIN, 4), status: 'approved', user: { userId },
      }),
    )).merchantId;
    await db.manager.save(db.manager.create(MerchantZone, { merchantId, zoneId }));
    merchant = (await send('post', '/auth/merchant-login', '', { mobileNumber: storeNumber, pin: STORE_PIN }).expect(201)).body.accessToken;
  });

  afterAll(async () => {
    await db.query('DELETE FROM inventory_adjustments WHERE merchant_id = $1', [merchantId]);
    await db.query('DELETE FROM donation WHERE merchant_id = $1', [merchantId]);
    await db.query('DELETE FROM notifications WHERE merchant_id = $1 OR admin_id = $2', [merchantId, adminId]);
    await db.manager.delete(Product, { merchantId });
    await db.manager.delete(MerchantZone, { merchantId });
    await db.manager.delete(Merchant, { merchantId });
    await db.manager.delete(User, { userId });
    await db.manager.delete(ServiceZone, { zoneId });
    await db.manager.delete(Administrator, { adminId });
    await app.close();
  });

  it('a donation takes the stock, and a rejection gives it back', async () => {
    const listingId = await newProduct(10);
    const donation = (await donate(listingId, 4).expect(201)).body.donation_id as number;
    expect(await stockOf(listingId)).toBe(6);

    await send('patch', `/donations/reject/${donation}`, admin, { rejection_reason: 'Too close to expiry' }).expect(200);
    expect(await stockOf(listingId)).toBe(10);

    const history = (await send('get', '/donations/merchant-donations', merchant).expect(200)).body as Array<{ donation_id: number; rejection_reason: string }>;
    expect(history.find((d) => d.donation_id === donation)?.rejection_reason).toBe('Too close to expiry');
  });

  it('two rejections sent at the same moment give the stock back only once', async () => {
    // one round can pass by luck when the requests do not overlap, so it is repeated
    for (let round = 0; round < 15; round++) {
      const listingId = await newProduct(10);
      const donation = (await donate(listingId, 4).expect(201)).body.donation_id as number;

      const answers = await Promise.all([1, 2, 3].map(() =>
        send('patch', `/donations/reject/${donation}`, admin, { rejection_reason: 'Too close to expiry' })));

      expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
      expect(answers.filter((a) => a.status === 400)).toHaveLength(2);
      expect(await stockOf(listingId)).toBe(10);
    }
  });

  it('five donations of all the stock at the same moment: only one is saved', async () => {
    const listingId = await newProduct(3);

    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => donate(listingId, 3)));

    expect(answers.filter((a) => a.status === 201)).toHaveLength(1);
    expect(await stockOf(listingId)).toBe(0);
  });

  it('a decimal, zero or too large quantity is refused', async () => {
    const listingId = await newProduct(5);
    await donate(listingId, 1.5).expect(400);
    await donate(listingId, 0).expect(400);
    await donate(listingId, 6).expect(400);
    expect(await stockOf(listingId)).toBe(5);
  });
});
