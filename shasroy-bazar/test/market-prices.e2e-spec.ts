import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { todayInDhaka } from './../src/common/today.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

const PIN = '739164';
const HEADER = 'category,productName,unit,lowestPrice,highestPrice';

type Price = { referenceId: number; category: string; productName: string; marketPrice: string; isOld: boolean };

// A07, D-05 and FR-23 to FR-26: where a market price comes from.
// Real HTTP requests and a real database.
describe('Market price sources (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let zoneId = 0;
  let admin = { id: 0, token: '' };
  let store = { id: 0, token: '' };
  let customer = '';
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  // its own category, so other data is never touched
  const category = `Price${next}`;
  let product = 0;
  const newName = () => `Item ${(product += 1)}`;

  const send = (method: 'get' | 'post' | 'patch', path: string, token: string, body?: object) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(body);
  const addPrice = (productName: string, marketPrice: number, more: object = {}) =>
    send('post', '/pricing/market-prices', admin.token, { category, productName, unit: 'kg', marketPrice, ...more });
  const importList = (lines: string[], more: object = {}, token = admin.token) =>
    send('post', '/pricing/market-prices/import', token, {
      sourceName: 'TCB daily report',
      priceDate: todayInDhaka(),
      csv: [HEADER, ...lines].join('\n'),
      ...more,
    });
  const line = (name: string, lowest: number, highest: number) => `${category},${name},kg,${lowest},${highest}`;
  const activePrices = async (name: string) =>
    (await send('get', '/pricing/market-prices', admin.token).expect(200)).body.filter(
      (p: Price) => p.category === category && p.productName === name,
    ) as Price[];
  const list = (productName: string, more: object = {}) =>
    send('post', '/products', store.token, {
      productName,
      category,
      quantityAvailable: 10,
      unit: 'kg',
      expiryDate: todayInDhaka(-40),
      expiryPhotoUrl: 'https://example.com/expiry.jpg',
      merchantOriginalPrice: 5000,
      ...more,
    });
  const approve = (listingId: number) => send('patch', `/administrator/products/${listingId}/approve`, admin.token, {});
  const priceOf = async (listingId: number) => (await send('get', `/products/${listingId}`, store.token).expect(200)).body.systemPrice as string | null;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const pinHash = await bcrypt.hash(PIN, 4);

    const email = `admin${next}@prices.test`;
    const saved = await db.manager.save(Administrator, { fullName: 'Price Admin', email, passwordHash: pinHash, roleTier: 'super', adminStatus: 'active' });
    admin = { id: saved.adminId, token: (await request(app.getHttpServer()).post('/auth/admin-login').send({ email, password: PIN })).body.accessToken };
    zoneId = (await db.manager.save(ServiceZone, { zoneName: `Price zone ${next}`, boundaryDefinition: 'Test', zoneStatus: 'active', createdByAdmin: saved })).zoneId;

    for (let i = 0; i < 2; i += 1) {
      next += 1;
      const user = await db.manager.save(User, { fullName: 'Test Person', mobileNumber: `014${next}`, dateOfBirth: new Date('1995-05-05'), pinHash, termsConsent: true, registrationStatus: 'registered', selectedZone: { zoneId } } as User);
      userIds.push(user.userId);
    }
    customer = (await request(app.getHttpServer()).post('/auth/login').send({ mobileNumber: `014${next}`, pin: PIN }).expect(201)).body.accessToken;
    next += 1;
    const merchant = await db.manager.save(Merchant, { businessName: 'Price Store', businessCategory: 'Grocery', contactPerson: 'Test', contactPhone: `014${next}`, pinHash, status: 'approved', user: { userId: userIds[0] } } as Merchant);
    await db.manager.save(MerchantZone, { merchantId: merchant.merchantId, zoneId });
    const login = await request(app.getHttpServer()).post('/auth/merchant-login').send({ mobileNumber: merchant.contactPhone, pin: PIN }).expect(201);
    store = { id: merchant.merchantId, token: login.body.accessToken };
  });

  afterAll(async () => {
    await db.query('DELETE FROM notifications WHERE merchant_id = $1', [store.id]);
    await db.query('DELETE FROM pricing_calculation WHERE listing_id IN (SELECT listing_id FROM product_listing WHERE merchant_id = $1)', [store.id]);
    await db.query('DELETE FROM product_listing WHERE merchant_id = $1', [store.id]);
    await db.query('DELETE FROM market_price_reference WHERE updated_by_admin_id = $1', [admin.id]);
    await db.query('DELETE FROM merchants WHERE merchant_id = $1', [store.id]);
    await db.query('DELETE FROM users WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM service_zone WHERE zone_id = $1', [zoneId]);
    await db.query('DELETE FROM administrator WHERE admin_id = $1', [admin.id]);
    await app.close();
  });

  describe('which price is used', () => {
    it('uses the MRP on the pack before the market price, and never the price of the merchant', async () => {
      const name = newName();
      await addPrice(name, 100).expect(201);
      const withMrp = (await list(name, { mrp: 200, mrpPhotoUrl: 'https://example.com/mrp.jpg' }).expect(201)).body;
      const without = (await list(name).expect(201)).body;
      expect(withMrp.systemPrice).toBe('50.00');
      expect(without.systemPrice).toBe('25.00');
      const [calculation] = (await send('get', `/pricing/calculations/listing/${withMrp.listingId}`, admin.token).expect(200)).body;
      expect(calculation).toMatchObject({ referenceSource: 'MRP', referencePrice: '200.00', reference: null });
    });

    it.each([
      ['an MRP without its photo', { mrp: 100 }],
      ['a photo without the MRP', { mrpPhotoUrl: 'https://example.com/mrp.jpg' }],
      ['an MRP of 0', { mrp: 0, mrpPhotoUrl: 'https://example.com/mrp.jpg' }],
      ['a photo link that runs a script', { mrp: 100, mrpPhotoUrl: 'javascript:alert(1)' }],
    ])('refuses %s', async (_name, more) => {
      await list(newName(), more).expect(400);
    });

    it('does not let the merchant change the MRP after the review', async () => {
      const id = (await list(newName(), { mrp: 100, mrpPhotoUrl: 'https://example.com/mrp.jpg' }).expect(201)).body.listingId;
      await send('patch', `/products/${id}`, store.token, { mrp: 1 }).expect(400);
    });
  });

  describe('a listing without any price waits (FR-23)', () => {
    it('is on hold, cannot be approved or seen, and gets its price when an admin adds one', async () => {
      const name = newName();
      const held = (await list(name).expect(201)).body;
      expect(held.systemPrice).toBeNull();
      expect((await approve(held.listingId).expect(409)).body.message).toContain('on hold');
      await send('get', `/products/${held.listingId}`, customer).expect(404);

      // the price of another product changes nothing
      await addPrice(newName(), 100).expect(201);
      expect(await priceOf(held.listingId)).toBeNull();

      const answer = await addPrice(name.toUpperCase(), 80, { sourceName: 'Shop visit' }).expect(201);
      expect(answer.body.pricedListings).toBe(1);
      expect(await priceOf(held.listingId)).toBe('20.00');
      const [calculation] = (await send('get', `/pricing/calculations/listing/${held.listingId}`, admin.token).expect(200)).body;
      expect(calculation.reference).toEqual({ sourceName: 'Shop visit', priceDate: todayInDhaka(), isOld: false });
      const notes = await db.query(`SELECT 1 FROM notifications WHERE merchant_id = $1 AND type = 'PRODUCT_PRICED' AND message LIKE $2`, [store.id, `%"${name}"%`]);
      expect(notes).toHaveLength(1);
      await approve(held.listingId).expect(200);
      await send('get', `/products/${held.listingId}`, customer).expect(200);
    });

    it('never stays on hold when its price is added at the same moment', async () => {
      const names = Array.from({ length: 8 }, newName);
      const answers = await Promise.all(names.flatMap((name) => [list(name), addPrice(name, 40)]));
      expect(answers.map((a) => a.status)).toEqual(answers.map(() => 201));
      const rows = await db.query('SELECT system_price FROM product_listing WHERE merchant_id = $1 AND product_name = ANY($2)', [store.id, names]);
      expect(rows.map((r: { system_price: string }) => r.system_price)).toEqual(names.map(() => '10.00'));
    });
  });

  describe('price list import', () => {
    it('saves the middle price with its source, date and admin, and keeps the old price as history', async () => {
      const [rice, onion] = [newName(), newName()];
      await addPrice(rice, 65).expect(201);
      const held = (await list(onion).expect(201)).body.listingId;
      const answer = await importList([line(rice, 60, 75), line(onion, 40, 50)]).expect(201);
      expect(answer.body).toMatchObject({ saved: 2, skipped: [], pricedListings: 1 });
      expect(await activePrices(rice)).toEqual([
        expect.objectContaining({
          marketPrice: '67.50', lowestPrice: '60.00', highestPrice: '75.00', sourceType: 'PRICE_LIST',
          sourceName: 'TCB daily report', priceDate: todayInDhaka(), approvedBy: 'Price Admin', isOld: false,
        }),
      ]);
      expect(await priceOf(held)).toBe('11.25');
      const history = await db.query('SELECT market_price FROM market_price_reference WHERE category = $1 AND product_name = $2 AND is_active = false', [category, rice]);
      expect(history).toEqual([{ market_price: '65.00' }]);
    });

    it('saves nothing when one line is wrong', async () => {
      const name = newName();
      const answer = await importList([line(name, 60, 75), line(newName(), 80, 70)]).expect(400);
      expect(answer.body.message.join()).toContain('Line 3');
      expect(await activePrices(name)).toHaveLength(0);
    });

    it('does not replace a newer price with an older list', async () => {
      const [known, fresh] = [newName(), newName()];
      await addPrice(known, 70).expect(201);
      const answer = await importList([line(known, 60, 70), line(fresh, 60, 70)], { priceDate: todayInDhaka(2) }).expect(201);
      expect(answer.body).toMatchObject({ saved: 1, skipped: [known] });
      expect((await activePrices(known))[0].marketPrice).toBe('70.00');
    });

    it('marks an imported price as old after 7 days, but not a price added by an admin', async () => {
      const [week, older, byHand] = [newName(), newName(), newName()];
      await importList([line(week, 60, 70)], { priceDate: todayInDhaka(7) }).expect(201);
      await importList([line(older, 60, 70)], { priceDate: todayInDhaka(8) }).expect(201);
      await addPrice(byHand, 70, { priceDate: todayInDhaka(8) }).expect(201);
      expect((await activePrices(week))[0].isOld).toBe(false);
      expect((await activePrices(older))[0].isOld).toBe(true);
      expect((await activePrices(byHand))[0].isOld).toBe(false);
    });

    it.each([
      ['a date in the future', { priceDate: todayInDhaka(-1) }],
      ['a date that does not exist', { priceDate: '2026-02-30' }],
      ['only a month', { priceDate: '2026-12' }],
      ['an empty source', { sourceName: '  ' }],
      ['a field that is not known', { adminId: 1 }],
      ['a file that is too large', { csv: 'a'.repeat(80001) }],
      ['a file that is not text', { csv: { a: 1 } }],
      ['confirmations that are not a list of prices', { confirmedChanges: [{ line: 'x' }] }],
    ])('refuses %s', async (_name, more) => {
      await importList([line(newName(), 60, 70)], more).expect(400);
    });

    it('saves SQL and HTML in a name as normal text', async () => {
      const name = `x'); DROP TABLE market_price_reference;-- <script>${next}</script>`;
      await importList([line(name, 60, 70)]).expect(201);
      expect(await activePrices(name)).toHaveLength(1);
    });

    it('is only for admins', async () => {
      await importList([line(newName(), 60, 70)], {}, store.token).expect(403);
      await importList([line(newName(), 60, 70)], {}, customer).expect(403);
      await importList([line(newName(), 60, 70)], {}, 'wrong').expect(401);
      await send('get', '/pricing/market-prices', store.token).expect(403);
    });
  });

  describe('a change of more than 30% needs a second confirmation', () => {
    it('accepts exactly 30% and asks above it, up or down', async () => {
      const name = newName();
      await addPrice(name, 100).expect(201);
      await addPrice(name, 130).expect(201);
      await addPrice(name, 91).expect(201);
      const answer = await addPrice(name, 118.31).expect(409);
      expect(answer.body).toMatchObject({ needsConfirmation: true, changes: [{ productName: name, lastPrice: 91, newPrice: 118.31, changePercent: 30 }] });
      await addPrice(name, 63.69).expect(409);
      expect((await activePrices(name))[0].marketPrice).toBe('91.00');
      await addPrice(name, 200, { confirmedLastPrice: 91 }).expect(201);
      expect((await activePrices(name))[0].marketPrice).toBe('200.00');
    });

    it('asks again when the price changed after the admin saw it', async () => {
      const name = newName();
      await addPrice(name, 100).expect(201);
      await addPrice(name, 200).expect(409);
      await addPrice(name, 110).expect(201);
      await addPrice(name, 200, { confirmedLastPrice: 100 }).expect(409);
    });

    it('lists every large change of a file and saves nothing until all are confirmed', async () => {
      const [a, b, c] = [newName(), newName(), newName()];
      await importList([line(a, 100, 100), line(b, 100, 100), line(c, 100, 100)]).expect(201);
      const file = [line(a, 200, 200), line(b, 105, 105), line(c, 10, 10)];
      const answer = await importList(file).expect(409);
      expect(answer.body.changes.map((x: { line: number }) => x.line)).toEqual([2, 4]);
      await importList(file, { confirmedChanges: [{ line: 2, lastPrice: 100 }] }).expect(409);
      expect((await activePrices(b))[0].marketPrice).toBe('100.00');
      await importList(file, { confirmedChanges: [{ line: 2, lastPrice: 100 }, { line: 4, lastPrice: 100 }] }).expect(201);
      expect((await activePrices(c))[0].marketPrice).toBe('10.00');
    });

    it('keeps one active price when the same list is sent 6 times at once', async () => {
      const name = newName();
      const answers = await Promise.all(Array.from({ length: 6 }, () => importList([line(name, 60, 70)])));
      expect(answers.map((a) => a.status)).toEqual([201, 201, 201, 201, 201, 201]);
      expect(await activePrices(name)).toHaveLength(1);
    });
  });
});
