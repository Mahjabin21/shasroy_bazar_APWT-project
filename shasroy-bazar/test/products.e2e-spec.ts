import { INestApplication, ValidationPipe } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Product } from './../src/products/entities/product.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// 6 digits and not an easy one, so it stays valid when the PIN rules change
const PIN = '739164';

// FR-14 to FR-31 and FR-65: listings, stock, prices, bundles, search and expiry records.
// Real HTTP requests and a real database.
describe('Products, stock, prices and bundles (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let pinHash = '';
  let zoneA = 0;
  let zoneB = 0;
  let admin = { id: 0, token: '' };
  let store = { id: 0, token: '' };
  let otherStore = { id: 0, token: '' };
  let customerA = ''; // shops in zone A
  let customerB = ''; // shops in zone B
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  // its own category, so prices and searches never touch other data
  const category = `Test${next}`;

  const send = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token: string, body?: object) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(body);
  const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const listing = (change: object = {}) => ({
    productName: 'Test Bread',
    category,
    quantityAvailable: 10,
    unit: 'pack',
    expiryDate: inDays(40),
    expiryPhotoUrl: 'https://example.com/expiry.jpg',
    merchantOriginalPrice: 100,
    ...change,
  });
  const newListing = async (change: object = {}, owner = store) =>
    (await send('post', '/products', owner.token, listing(change)).expect(201)).body.listingId as number;
  const newLiveListing = async (change: object = {}) => {
    const id = await newListing(change);
    await db.manager.update(Product, { listingId: id }, { moderationStatus: 'APPROVED' as Product['moderationStatus'] });
    return id;
  };
  const newBundle = async () => (await send('post', '/bundles', store.token, { bundleName: 'Test Bundle' }).expect(201)).body.bundleId as number;
  const addItem = (bundleId: number, listingId: number, quantity = 1) => send('post', `/bundles/${bundleId}/items`, store.token, { listingId, quantity });
  const search = async (query: string, token = customerA) => (await send('get', `/products?category=${category}&${query}`, token).expect(200)).body;
  const statuses = (answers: { status: number }[]) => [...new Set(answers.map((a) => a.status))];

  // the accounts are made in the database, because this test is about products and not about registration
  const newUser = async (zoneId?: number) => {
    next += 1;
    const user = await db.manager.save(User, { fullName: 'Test Person', mobileNumber: `014${next}`, dateOfBirth: new Date('1995-05-05'), pinHash, termsConsent: true, registrationStatus: 'registered', selectedZone: (zoneId) ? { zoneId } : null } as User);
    userIds.push(user.userId);
    return user;
  };
  const newStore = async () => {
    const user = await newUser();
    next += 1;
    const merchant = await db.manager.save(Merchant, { businessName: 'Test Store', businessCategory: 'Grocery', contactPerson: 'Test', contactPhone: `014${next}`, pinHash, status: 'approved', user: { userId: user.userId } } as Merchant);
    await db.manager.save(MerchantZone, [{ merchantId: merchant.merchantId, zoneId: zoneA }, { merchantId: merchant.merchantId, zoneId: zoneB }]);
    const login = await request(app.getHttpServer()).post('/auth/merchant-login').send({ mobileNumber: merchant.contactPhone, pin: PIN }).expect(201);
    return { id: merchant.merchantId, token: login.body.accessToken as string };
  };
  const newCustomer = async (zoneId: number) => {
    const user = await newUser(zoneId);
    return (await request(app.getHttpServer()).post('/auth/login').send({ mobileNumber: user.mobileNumber, pin: PIN }).expect(201)).body.accessToken as string;
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    pinHash = await bcrypt.hash(PIN, 4);

    const email = `admin${next}@products.test`;
    const saved = await db.manager.save(Administrator, { fullName: 'Test Admin', email, passwordHash: pinHash, roleTier: 'super', adminStatus: 'active' });
    admin = { id: saved.adminId, token: (await request(app.getHttpServer()).post('/auth/admin-login').send({ email, password: PIN })).body.accessToken };

    const zones = await db.manager.save(ServiceZone, ['A', 'B'].map((name) => ({ zoneName: `Test zone ${name} ${next}`, boundaryDefinition: 'Test', zoneStatus: 'active', createdByAdmin: saved })));
    [zoneA, zoneB] = zones.map((zone) => zone.zoneId);
    store = await newStore();
    otherStore = await newStore();
    customerA = await newCustomer(zoneA);
    customerB = await newCustomer(zoneB);
    // without a market price every listing here would wait on hold (FR-23)
    await send('post', '/pricing/market-prices', admin.token, { category, unit: 'pack', marketPrice: 100 }).expect(201);
  });

  afterAll(async () => {
    const stores = [store.id, otherStore.id];
    const mine = 'IN (SELECT listing_id FROM product_listing WHERE merchant_id = ANY($1))';
    await db.query('DELETE FROM notifications WHERE merchant_id = ANY($1)', [stores]);
    await db.query('DELETE FROM product_bundle WHERE merchant_id = ANY($1)', [stores]);
    await db.query(`DELETE FROM pricing_calculation WHERE listing_id ${mine}`, [stores]);
    await db.query(`DELETE FROM expiry_removal_record WHERE listing_id ${mine}`, [stores]);
    await db.query('DELETE FROM inventory_adjustments WHERE merchant_id = ANY($1)', [stores]);
    await db.query('DELETE FROM product_listing WHERE merchant_id = ANY($1)', [stores]);
    await db.query('DELETE FROM market_price_reference WHERE updated_by_admin_id = $1', [admin.id]);
    await db.query('DELETE FROM discount_rule WHERE created_by_admin_id = $1', [admin.id]);
    await db.query('DELETE FROM merchants WHERE merchant_id = ANY($1)', [stores]);
    await db.query('DELETE FROM users WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM service_zone WHERE zone_id = ANY($1)', [[zoneA, zoneB]]);
    await db.query('DELETE FROM administrator WHERE admin_id = $1', [admin.id]);
    await app.close();
  });

  describe('listings (FR-14 to FR-18)', () => {
    it.each([
      ['a name of only spaces', { productName: '   ' }],
      ['a category of only spaces', { category: '  ' }],
      ['a photo link that runs a script', { expiryPhotoUrl: 'javascript:alert(1)' }],
      ['a product photo that is not a link', { productPhotoUrl: 'photo.jpg' }],
      ['a quantity the database cannot hold', { quantityAvailable: 1000000000 }],
      ['a price the database cannot hold', { merchantOriginalPrice: 1000000000 }],
      ['a date that does not exist', { expiryDate: '2027-02-30' }],
      ['a price so low that the customer would pay 0', { mrp: 0.01, mrpPhotoUrl: 'https://example.com/mrp.jpg' }],
    ])('refuses %s', async (_name, change) => {
      await send('post', '/products', store.token, listing(change)).expect(400);
    });

    it.each(['quantityAvailable', 'expiryDate', 'expiryPhotoUrl'])('refuses an edit that empties %s', async (field) => {
      const id = await newListing();
      await send('patch', `/products/${id}`, store.token, { [field]: null }).expect(400);
    });

    it('takes the old reason away when a suspended listing is restored (FR-65)', async () => {
      const id = await newLiveListing();
      const reason = async () => (await send('get', '/products/my', store.token)).body.find((p: { listingId: number }) => p.listingId === id).reviewReason;
      await send('patch', `/administrator/products/${id}/suspend`, admin.token, { reason: 'expired' }).expect(200);
      expect(await reason()).toBe('expired');
      await send('patch', `/administrator/products/${id}/restore`, admin.token).expect(200);
      expect(await reason()).toBeNull();
    });

    it('lets the merchant take the product photo away', async () => {
      const id = await newListing({ productPhotoUrl: 'https://example.com/p.jpg' });
      const answer = await send('patch', `/products/${id}`, store.token, { productPhotoUrl: null }).expect(200);
      expect(answer.body.productPhotoUrl).toBeNull();
    });

    it('does not show a listing to another store', async () => {
      const id = await newListing();
      await send('get', `/products/${id}`, store.token).expect(200);
      await send('get', `/products/${id}`, otherStore.token).expect(404);
    });

    it('writes a changed quantity into the stock history', async () => {
      const id = await newListing();
      await send('patch', `/products/${id}`, store.token, { quantityAvailable: 7 }).expect(200);
      const history = (await send('get', `/inventory/${id}/history`, store.token).expect(200)).body;
      expect(history).toHaveLength(1);
      expect(Number(history[0].quantityChange)).toBe(-3);
    });

    it('waits for a stock change that is still being saved, then keeps it', async () => {
      const id = await newListing();
      const order = db.createQueryRunner();
      let edit: Promise<{ status: number }>;
      let finished = false;
      try {
        await order.startTransaction();
        await order.query('SELECT 1 FROM product_listing WHERE listing_id = $1 FOR UPDATE', [id]);
        edit = send('patch', `/products/${id}`, store.token, { quantityAvailable: 20 }).then((answer) => {
          finished = true;
          return answer;
        });
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(finished).toBe(false);
        await order.query('UPDATE product_listing SET quantity_available = 4 WHERE listing_id = $1', [id]);
        await order.commitTransaction();
      } finally {
        await order.release();
      }
      expect((await edit).status).toBe(200);
      // counted from the new stock (4), not from the old one (10)
      const history = (await send('get', `/inventory/${id}/history`, store.token)).body;
      expect(Number(history[0].quantityChange)).toBe(16);
    });
  });

  describe('stock (FR-18)', () => {
    it('refuses an empty reason and a quantity the database cannot hold', async () => {
      const id = await newListing();
      await send('post', `/inventory/${id}/adjust`, store.token, { quantity: 1, reason: '  ' }).expect(400);
      await send('post', `/inventory/${id}/adjust`, store.token, { quantity: 99999999, reason: 'RESTOCK' }).expect(400);
      expect((await send('get', `/inventory/${id}`, store.token)).body.quantityAvailable).toBe(10);
    });

    it('answers with a clean number and says why a suspended product is closed', async () => {
      const id = await newListing({ quantityAvailable: 0.1 });
      expect((await send('post', `/inventory/${id}/adjust`, store.token, { quantity: 0.2, reason: 'RESTOCK' }).expect(201)).body.quantityAvailable).toBe(0.3);
      await db.query(`UPDATE product_listing SET listing_status = 'SUSPENDED' WHERE listing_id = $1`, [id]);
      const answer = await send('post', `/inventory/${id}/adjust`, store.token, { quantity: 1, reason: 'RESTOCK' }).expect(400);
      expect(answer.body.message).toContain('suspended');
    });
  });

  describe('prices (FR-23 to FR-26)', () => {
    const activePrices = async (name: string) =>
      (await send('get', '/pricing/market-prices', admin.token)).body.filter((p: { category: string }) => p.category === name);

    it('refuses an empty category and a price the database cannot hold', async () => {
      await send('post', '/pricing/market-prices', admin.token, { category: '  ', unit: 'kg', marketPrice: 10 }).expect(400);
      await send('post', '/pricing/market-prices', admin.token, { category: `${category}x`, unit: 'kg', marketPrice: 1000000000 }).expect(400);
    });

    it('uses the market price when a name was typed with extra spaces', async () => {
      const name = `${category}s`;
      await send('post', '/pricing/market-prices', admin.token, { category: `  ${name} `, productName: '  ', unit: ' pack ', marketPrice: 100 }).expect(201);
      await send('post', '/pricing/market-prices', admin.token, { category: `  ${name} `, productName: '  ', unit: ' pack ', marketPrice: 200, confirmedLastPrice: 100 }).expect(201);
      expect(await activePrices(name)).toHaveLength(1);
      await send('post', '/pricing/discount-rules', admin.token, { category: name, discountPercent: 75 }).expect(201);
      const created = await send('post', '/products', store.token, listing({ category: ` ${name} ` })).expect(201);
      expect(Number(created.body.systemPrice)).toBe(50);
    });

    it('keeps one active price and one active rule when admins save at the same moment', async () => {
      const name = `${category}r`;
      // close to each other, because a change of more than 30% must be confirmed
      const values = [71, 72, 73, 74, 75, 76];
      expect(statuses(await Promise.all(values.map((v) => send('post', '/pricing/market-prices', admin.token, { category: name, unit: 'kg', marketPrice: v }))))).toEqual([201]);
      expect(statuses(await Promise.all(values.map((v) => send('post', '/pricing/discount-rules', admin.token, { category: name, discountPercent: v }))))).toEqual([201]);
      expect(await activePrices(name)).toHaveLength(1);
      const rules = (await send('get', '/pricing/discount-rules', admin.token)).body.rules;
      expect(rules.filter((r: { category: string }) => r.category === name)).toHaveLength(1);
    });
  });

  describe('bundles (FR-27, FR-28)', () => {
    const offered = async (bundleId: number, token: string) =>
      (await send('get', '/bundles/available', token).expect(200)).body.bundles.some((b: { bundleId: number }) => b.bundleId === bundleId);

    it('refuses a name of only spaces and half a product', async () => {
      await send('post', '/bundles', store.token, { bundleName: '   ' }).expect(400);
      const bundleId = await newBundle();
      const listingId = await newLiveListing();
      await addItem(bundleId, listingId, 0.5).expect(400);
      await addItem(bundleId, listingId, 1).expect(201);
      await send('patch', `/bundles/${bundleId}/items/${listingId}`, store.token, { quantity: 1.5 }).expect(400);
    });

    it('does not offer an older bundle with half a product, because nobody can order it', async () => {
      const bundleId = await newBundle();
      await addItem(bundleId, await newLiveListing()).expect(201);
      expect(await offered(bundleId, customerA)).toBe(true);
      await db.query('UPDATE bundle_item SET quantity = 0.5 WHERE bundle_id = $1', [bundleId]);
      expect(await offered(bundleId, customerA)).toBe(false);
    });

    it('offers a bundle only in zones where every product is offered', async () => {
      const bundleId = await newBundle();
      await addItem(bundleId, await newLiveListing()).expect(201);
      await addItem(bundleId, await newLiveListing({ zoneIds: [zoneA] })).expect(201);
      expect(await offered(bundleId, customerA)).toBe(true);
      expect(await offered(bundleId, customerB)).toBe(false);
    });

    it('has the right price when products are added at the same moment', async () => {
      const bundleId = await newBundle();
      const listingIds: number[] = [];
      for (let i = 0; i < 6; i += 1) {
        listingIds.push(await newListing());
      }
      expect(statuses(await Promise.all(listingIds.map((id) => addItem(bundleId, id))))).toEqual([201]);
      const bundle = (await send('get', `/bundles/${bundleId}`, store.token)).body;
      expect(bundle.items).toHaveLength(6);
      expect(Number(bundle.bundlePrice)).toBe(6 * Number(bundle.items[0].product.systemPrice));
    });
  });

  describe('search (FR-30)', () => {
    it('searches % and _ as normal characters and refuses a date that does not exist', async () => {
      await newLiveListing({ productName: 'Milk 100% pure' });
      await newLiveListing({ productName: 'Plain milk' });
      const found = await search(`q=${encodeURIComponent('%')}`);
      expect(found.items.map((p: Product) => p.productName)).toEqual(['Milk 100% pure']);
      expect((await search('q=_')).items).toHaveLength(0);
      await send('get', '/products?expiryBefore=2027-02-30', customerA).expect(400);
    });

    it('shows every product exactly once on the pages, also when all prices are the same', async () => {
      for (let i = 0; i < 5; i += 1) {
        await newLiveListing();
      }
      const all = await search('limit=100&sortBy=price');
      const ids: number[] = [];
      for (let page = 1; page <= Math.ceil(all.pagination.total / 2); page += 1) {
        ids.push(...(await search(`limit=2&sortBy=price&page=${page}`)).items.map((p: Product) => p.listingId));
      }
      expect(ids).toEqual(all.items.map((p: Product) => p.listingId));
      expect(new Set(ids).size).toBe(all.pagination.total);
    });
  });

  it('tells the administrator which product was removed for expiry (FR-21)', async () => {
    const id = await newListing({ productName: 'Old Cheese' });
    await db.query('INSERT INTO expiry_removal_record (listing_id, recorded_expiry_date, threshold_days) VALUES ($1, $2, 7)', [id, inDays(5)]);
    const records = (await send('get', '/expiry/removals', admin.token).expect(200)).body;
    expect(records.find((r: { product?: Product }) => r.product?.listingId === id)?.product.productName).toBe('Old Cheese');
  });

  // 02:30 in Bangladesh is 20:30 UTC of the day before: a server that asks for its own date is one day behind
  describe('at night, when the UTC date is still yesterday (B-18)', () => {
    let night = new Date();
    let yesterday = '';
    let today = '';
    const day = (days: number) => new Date(Date.parse(yesterday) + (days + 1) * 86400000).toISOString().slice(0, 10);
    const expiring = async (date: string) => {
      const id = await newLiveListing();
      await db.manager.update(Product, { listingId: id }, { expiryDate: date });
      return id;
    };
    const order = (listingId: number) => send('post', '/orders/place-order', customerA, { zone_id: zoneA, fulfillment_type: 'pickup', items: [{ listing_id: listingId, quantity: 1 }] });

    beforeAll(async () => {
      night = new Date(`${new Date().toISOString().slice(0, 10)}T20:30:00Z`);
      // the next night. Not one that is over for long: an unpaid order of then would have lost its hold already
      if (Date.now() - night.getTime() > 3600000) {
        night = new Date(night.getTime() + 86400000);
      }
      yesterday = night.toISOString().slice(0, 10);
      today = day(0);
      await db.manager.update(User, userIds, { ekycStatus: 'verified' });
      // only the clock: timers and the database keep running
      vi.useFakeTimers({ toFake: ['Date'], now: night });
    });

    afterAll(async () => {
      vi.useRealTimers();
    });

    it('refuses an order for food that expired yesterday, but not for food that expires today', async () => {
      const refused = await order(await expiring(yesterday)).expect(400);
      expect(refused.body.message).toContain('has expired');
      const placed = await order(await expiring(today)).expect(201);
      // taken away at once, so other tests never meet it
      await db.query('DELETE FROM "Order_Item" WHERE order_id = $1', [placed.body.order_id]);
      await db.query('DELETE FROM "Order" WHERE order_id = $1', [placed.body.order_id]);
    });

    it('hides food that expired yesterday in the search and on its own page', async () => {
      const old = await expiring(yesterday);
      const last = await expiring(today);
      const found = (await search('limit=100&sortBy=expiryDate')).items.map((p: Product) => p.listingId);
      expect(found).toContain(last);
      expect(found).not.toContain(old);
      await send('get', `/products/${old}`, customerA).expect(404);
      await send('get', `/products/${last}`, customerA).expect(200);
    });

    it('hides a bundle with food that expired yesterday', async () => {
      const id = await newLiveListing();
      const bundle = await newBundle();
      await addItem(bundle, id).expect(201);
      await send('patch', `/bundles/${bundle}`, store.token, { bundleStatus: 'ACTIVE' }).expect(200);
      const shown = async () => (await send('get', `/bundles/available?zoneId=${zoneA}`, customerA).expect(200)).body.bundles.some((b: { bundleId: number }) => b.bundleId === bundle);
      await db.manager.update(Product, { listingId: id }, { expiryDate: today });
      expect(await shown()).toBe(true);
      await db.manager.update(Product, { listingId: id }, { expiryDate: yesterday });
      expect(await shown()).toBe(false);
    });

    it('does not restore a listing that expired yesterday', async () => {
      const id = await expiring(yesterday);
      await db.manager.update(Product, { listingId: id }, { listingStatus: 'SUSPENDED' as Product['listingStatus'] });
      await send('patch', `/administrator/products/${id}/restore`, admin.token).expect(400);
    });

    it('counts the days before expiry from today in Bangladesh (FR-20)', async () => {
      const { thresholdDays } = (await send('get', '/expiry/settings', admin.token).expect(200)).body;
      await send('post', '/products', store.token, listing({ expiryDate: day(thresholdDays) })).expect(400);
      await send('post', '/products', store.token, listing({ expiryDate: day(thresholdDays + 1) })).expect(201);
    });
  });

  it('runs the daily expiry check at midnight in Bangladesh, on a server in any country (B-18)', () => {
    const times = [...app.get(SchedulerRegistry).getCronJobs().values()].map((job) => job.nextDate().toJSDate().toISOString().slice(11, 19));
    // midnight in Bangladesh is 18:00 UTC
    expect(times).toContain('18:00:00');
  });
});
