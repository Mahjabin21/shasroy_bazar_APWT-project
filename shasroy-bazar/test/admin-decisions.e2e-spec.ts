import { ClassSerializerInterceptor, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { AppModule } from './../src/app.module.js';
import { MerchantZone } from './../src/merchant-zones/entities/merchant-zone.entity.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { Product } from './../src/products/entities/product.entity.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// A04: what an administrator decides about donations, organisations, advertisements and complaints
// (FR-39 to FR-41, FR-55, FR-57, FR-61). One decision counts once, also when two arrive together.
// Real HTTP requests and a real database, sent at the same moment.
describe('Admin decisions (e2e)', { timeout: 60000 }, () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let adminA = '';
  let adminB = '';
  let customer = '';
  let merchant = '';
  let adminIds: number[] = [];
  let merchantId = 0;
  let customerId = 0;
  let zoneId = 0;
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  const mark = `a04e2e${next}`;
  const TWICE = 15; // a race does not happen every time, so every race is repeated

  const send = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token = '', body: object = {}) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(method === 'get' ? undefined : body);
  const accepted = (answers: { status: number }[]) => answers.filter((a) => a.status === 200).length;
  const refused = (answers: { status: number }[]) => answers.filter((a) => [400, 409].includes(a.status)).length;
  const count = async (sql: string, values: unknown[]) => Number((await db.query(sql, values))[0].n);

  const addUser = async () => {
    next += 1;
    const { userId } = await db.manager.save(User, {
      fullName: 'Decision Tester', mobileNumber: `017${next}`, email: `d${next}@decision.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', ekycStatus: 'verified', termsConsent: true,
    });
    userIds.push(userId);
    return userId;
  };
  const addProduct = async (quantity: number, days = 40) =>
    (await db.manager.save(
      db.manager.create(Product, {
        productName: `Rice ${mark}`, category: 'Grains', quantityAvailable: quantity, unit: 'kg',
        expiryDate: new Date(Date.now() + days * 86400000).toISOString().slice(0, 10), expiryPhotoUrl: 'https://example.com/label.jpg',
        merchantId, moderationStatus: 'APPROVED', listingStatus: 'ACTIVE', systemPrice: '50.00',
      } as Partial<Product>),
    )).listingId;
  const stock = async (listingId: number) => Number((await db.manager.findOneByOrFail(Product, { listingId })).quantityAvailable);
  // every organisation needs its own owner
  const addOrg = async (status = 'verified') =>
    (await db.query(
      'INSERT INTO organization (org_name, contact_person, contact_phone, organization_status, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING org_id, user_id',
      [`Org ${mark}`, 'Contact', '01700000000', status, await addUser()],
    ))[0] as { org_id: number; user_id: number };
  // a pending donation of 4 from a stock of 10
  const addDonation = async () => {
    const listingId = await addProduct(10);
    const id = (await send('post', '/donations/merchant-donate', merchant, { listing_id: listingId, zone_id: zoneId, quantity: 4 }).expect(201)).body.donation_id as number;
    return { id, listingId };
  };
  const addAd = async (orgId: number, status = 'pending') =>
    (await db.query(
      `INSERT INTO advertisement (campaign_name, content_url, start_date, end_date, budget, ad_status, org_id)
       VALUES ($1, 'https://example.com/banner.png', CURRENT_DATE, CURRENT_DATE + 10, 500, $2, $3) RETURNING ad_id`,
      [`Ad ${mark}`, status, orgId],
    ))[0].ad_id as number;
  const complain = async () =>
    (await send('post', '/complaints', customer, { category: 'ORDER', subject: `Late ${mark}`, description: 'The order was not ready in time.' }).expect(201)).body.data.complaintId as number;
  const notices = (userId: number, type: string) => count('SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND type = $2', [userId, type]);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    for (const letter of ['a', 'b']) {
      const email = `${letter}${mark}@decision.test`;
      const { adminId } = await db.manager.save(Administrator, { fullName: `Admin ${letter}`, email, passwordHash: 'not-a-real-hash', roleTier: 'super' });
      adminIds.push(adminId);
    }
    [adminA, adminB] = adminIds.map((adminId) => jwt.sign({ sub: adminId, role: 'admin', email: 'x', accountType: 'administrator' }));
    zoneId = (await db.manager.save(ServiceZone, { zoneName: `Zone ${mark}`, boundaryDefinition: 'Test only', createdByAdmin: { adminId: adminIds[0] } as Administrator })).zoneId;
    customerId = await addUser();
    customer = jwt.sign({ sub: customerId, mobileNumber: '0', role: 'user', accountType: 'user' });
    const ownerId = await addUser();
    merchantId = (await db.manager.save(Merchant, {
      businessName: `Store ${mark}`, businessCategory: 'Grocery', contactPerson: 'Owner', contactPhone: `018${next}`, status: 'approved', user: { userId: ownerId } as User,
    })).merchantId;
    await db.manager.save(MerchantZone, { merchantId, zoneId });
    merchant = jwt.sign({ sub: ownerId, merchantId, role: 'merchant', accountType: 'merchant' });
  });

  // deletes only what this file created
  afterAll(async () => {
    await db.query('DELETE FROM notifications WHERE merchant_id = $1 OR user_id = ANY($2) OR admin_id = ANY($3)', [merchantId, userIds, adminIds]);
    await db.query('DELETE FROM notifications WHERE message LIKE $1', [`%${mark}%`]);
    await db.query('DELETE FROM inventory_adjustments WHERE merchant_id = $1', [merchantId]);
    await db.query('DELETE FROM donation WHERE merchant_id = $1', [merchantId]);
    await db.query('DELETE FROM advertisement_review WHERE admin_id = ANY($1)', [adminIds]);
    await db.query('DELETE FROM advertisement WHERE campaign_name = $1', [`Ad ${mark}`]);
    await db.query('DELETE FROM organization WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM complaints WHERE submitted_by_user_id = ANY($1)', [userIds]);
    await db.manager.delete(Product, { merchantId });
    await db.manager.delete(MerchantZone, { merchantId });
    await db.manager.delete(Merchant, { merchantId });
    await db.query('DELETE FROM users WHERE user_id = ANY($1)', [userIds]);
    await db.manager.delete(ServiceZone, { zoneId });
    await db.query('DELETE FROM administrator WHERE admin_id = ANY($1)', [adminIds]);
    await app.close();
  });

  describe('donations', () => {
    it('allocate and reject at the same moment: one counts, and the stock fits to it', async () => {
      const { org_id } = await addOrg();
      for (let i = 0; i < TWICE; i++) {
        const { id, listingId } = await addDonation();
        const answers = await Promise.all([
          send('patch', `/donations/allocate/${id}`, adminA, { org_id }),
          send('patch', `/donations/reject/${id}`, adminB, { rejection_reason: 'Too close to expiry' }),
        ]);
        expect([accepted(answers), refused(answers)]).toEqual([1, 1]);
        const { donation_status } = (await db.query('SELECT donation_status FROM donation WHERE donation_id = $1', [id]))[0];
        expect(await stock(listingId)).toBe(donation_status === 'allocated' ? 6 : 10);
      }
    });

    it('two administrators allocate one donation at once: one organisation gets it, the donor hears it once', async () => {
      const [first, second] = [await addOrg(), await addOrg()];
      for (let i = 0; i < TWICE; i++) {
        const { id } = await addDonation();
        const answers = await Promise.all([first, second].map((o) => send('patch', `/donations/allocate/${id}`, adminA, { org_id: o.org_id })));
        expect([accepted(answers), refused(answers)]).toEqual([1, 1]);
        expect(await count(`SELECT COUNT(*) AS n FROM notifications WHERE merchant_id = $1 AND type = 'DONATION_ALLOCATED' AND message LIKE $2`, [merchantId, `%#${id} %`])).toBe(1);
      }
    });

    it('"delivered" sent 4 times at once counts once', async () => {
      const { org_id } = await addOrg();
      for (let i = 0; i < TWICE; i++) {
        const { id } = await addDonation();
        await send('patch', `/donations/allocate/${id}`, adminA, { org_id }).expect(200);
        const answers = await Promise.all([1, 2, 3, 4].map(() => send('patch', `/donations/deliver/${id}`, adminA)));
        expect([accepted(answers), refused(answers)]).toEqual([1, 3]);
      }
    });

    it('food that expired while the donation was waiting is not given to an organisation', async () => {
      const { org_id } = await addOrg();
      const { id, listingId } = await addDonation();
      await db.query(`UPDATE product_listing SET expiry_date = CURRENT_DATE - 2 WHERE listing_id = $1`, [listingId]);
      const answer = await send('patch', `/donations/allocate/${id}`, adminA, { org_id }).expect(400);
      expect(answer.body.message).toContain('expired');
      await send('patch', `/donations/reject/${id}`, adminA, { rejection_reason: 'Expired' }).expect(200);
    });

    it('wrong input gets a clear message, not a server error', async () => {
      const { id } = await addDonation();
      await send('patch', `/donations/allocate/${id}`, adminA, { org_id: 99999999999 }).expect(400);
      await send('patch', `/donations/allocate/${id}`, adminA, { org_id: 2147483647 }).expect(404);
      await send('patch', `/donations/reject/${id}`, adminA, { rejection_reason: '   ' }).expect(400);
      await send('patch', `/donations/allocate/${id}`, adminA, { org_id: (await addOrg('pending')).org_id }).expect(400);
    });
  });

  describe('organisations', () => {
    it('verify and reject at the same moment: one counts, the owner hears it once', async () => {
      for (let i = 0; i < TWICE; i++) {
        const { org_id, user_id } = await addOrg('pending');
        const answers = await Promise.all([
          send('patch', `/organizations/verify-organization/${org_id}`, adminA),
          send('patch', `/organizations/reject-organization/${org_id}`, adminB, { reason: 'The number does not answer' }),
        ]);
        expect([accepted(answers), refused(answers)]).toEqual([1, 1]);
        expect((await notices(user_id, 'ORGANIZATION_VERIFIED')) + (await notices(user_id, 'ORGANIZATION_REJECTED'))).toBe(1);
      }
    });

    it('a reason of only spaces is refused', async () => {
      const { org_id } = await addOrg('pending');
      await send('patch', `/organizations/reject-organization/${org_id}`, adminA, { reason: '   ' }).expect(400);
    });

    it('the administrator can read the reason of a rejected organisation in the list', async () => {
      const { org_id } = await addOrg('pending');
      await send('patch', `/organizations/reject-organization/${org_id}`, adminA, { reason: '  The number does not answer ' }).expect(200);
      const list = (await send('get', '/organizations', adminA).expect(200)).body as { org_id: number; rejection_reason: string }[];
      expect(list.find((o) => o.org_id === org_id)?.rejection_reason).toBe('The number does not answer');
    });

    it('an organisation with a donation or an advertisement cannot be deleted, another one can', async () => {
      const withDonation = await addOrg();
      const { id } = await addDonation();
      await send('patch', `/donations/allocate/${id}`, adminA, { org_id: withDonation.org_id }).expect(200);
      const withAd = await addOrg();
      await addAd(withAd.org_id);
      for (const { org_id } of [withDonation, withAd]) {
        const answer = await send('delete', `/organizations/${org_id}`, adminA).expect(409);
        expect(answer.body.message).toContain('cannot be deleted');
      }
      await send('delete', `/organizations/${(await addOrg()).org_id}`, adminA).expect(200);
    });

    it('delete and allocate at the same moment never give a server error', async () => {
      for (let i = 0; i < TWICE; i++) {
        const { org_id } = await addOrg();
        const { id } = await addDonation();
        const answers = await Promise.all([send('delete', `/organizations/${org_id}`, adminA), send('patch', `/donations/allocate/${id}`, adminB, { org_id })]);
        expect(answers.map((a) => a.status).filter((s) => s >= 500)).toEqual([]);
        expect(accepted(answers)).toBe(1);
      }
    });
  });

  describe('advertisements', () => {
    it.each([['a number', 123], ['a list', ['x']], ['an object', { a: 1 }], ['only spaces', '   '], ['nothing', undefined], ['a very long text', 'x'.repeat(501)]])(
      'refuses a reason that is %s', async (_name, reason) => {
        const adId = await addAd((await addOrg()).org_id);
        await send('patch', `/advertisements/approve-advertisement/${adId}`, adminA, { reason }).expect(400);
      });

    it('approve and reject at the same moment: one counts', async () => {
      const { org_id } = await addOrg();
      for (let i = 0; i < TWICE; i++) {
        const adId = await addAd(org_id);
        const answers = await Promise.all(['approve', 'reject'].map((a) => send('patch', `/advertisements/${a}-advertisement/${adId}`, adminA, { reason: 'Checked' })));
        expect([accepted(answers), refused(answers)]).toEqual([1, 1]);
      }
    });
  });

  describe('complaints', () => {
    it('two administrators take one complaint at once: one gets it, the customer hears it once', async () => {
      for (let i = 0; i < TWICE; i++) {
        const id = await complain();
        const answers = await Promise.all([adminA, adminB].map((t) => send('patch', `/complaints/admin/${id}/assign`, t)));
        expect([accepted(answers), refused(answers)]).toEqual([1, 1]);
        expect(await count(`SELECT COUNT(*) AS n FROM complaint_history WHERE complaint_id = $1 AND action = 'ASSIGNED'`, [id])).toBe(1);
        expect(await count(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND type = 'COMPLAINT_ASSIGNED' AND message LIKE $2`, [customerId, `%#${id} %`])).toBe(1);
      }
    });

    it('one status change sent 4 times at once counts once', async () => {
      for (let i = 0; i < TWICE; i++) {
        const id = await complain();
        await send('patch', `/complaints/admin/${id}/assign`, adminA).expect(200);
        const answers = await Promise.all([1, 2, 3, 4].map(() => send('patch', `/complaints/admin/${id}/status`, adminA, { status: 'IN_PROGRESS' })));
        expect([accepted(answers), refused(answers)]).toEqual([1, 3]);
        expect(await count(`SELECT COUNT(*) AS n FROM complaint_history WHERE complaint_id = $1 AND action = 'IN_PROGRESS'`, [id])).toBe(1);
      }
    });

    it('a complaint cannot be resolved without saying what was done', async () => {
      const id = await complain();
      await send('patch', `/complaints/admin/${id}/assign`, adminA).expect(200);
      await send('patch', `/complaints/admin/${id}/status`, adminA, { status: 'IN_PROGRESS' }).expect(200);
      await send('patch', `/complaints/admin/${id}/status`, adminA, { status: 'RESOLVED' }).expect(400);
      await send('patch', `/complaints/admin/${id}/status`, adminA, { status: 'RESOLVED', resolutionNotes: '     ' }).expect(400);
      await send('patch', `/complaints/admin/${id}/status`, adminA, { status: 'RESOLVED', resolutionNotes: 'Money returned' }).expect(200);
      await send('patch', `/complaints/admin/${id}/status`, adminA, { status: 'CLOSED' }).expect(200);
    });

    it('evidence must be a real web link, because the administrator clicks on it', async () => {
      const body = { category: 'ORDER', subject: `Late ${mark}`, description: 'The order was not ready in time.' };
      for (const evidenceUrl of ['example.com/photo.jpg', 'ftp://example.com/photo.jpg', 'javascript:alert(1)']) {
        await send('post', '/complaints', customer, { ...body, evidenceUrl }).expect(400);
      }
      await send('post', '/complaints', customer, { ...body, evidenceUrl: 'https://example.com/photo.jpg' }).expect(201);
    });
  });

  it('only an administrator can decide or read the lists, and no answer has a PIN or password hash', async () => {
    const { org_id } = await addOrg();
    const { id } = await addDonation();
    const adId = await addAd(org_id);
    const complaintId = await complain();
    await send('patch', `/advertisements/approve-advertisement/${adId}`, adminA, { reason: 'Checked' }).expect(200);
    await send('patch', `/complaints/admin/${complaintId}/assign`, adminA).expect(200);
    await send('patch', `/donations/allocate/${id}`, adminA, { org_id }).expect(200);

    const lists = ['/donations', '/organizations', `/organizations/${org_id}`, '/advertisements', `/advertisements/${adId}`, `/advertisements/${adId}/review-history`, '/advertising-revenue', '/complaints/admin/all', `/complaints/admin/${complaintId}`];
    const decisions = [`/donations/allocate/${id}`, `/donations/reject/${id}`, `/donations/deliver/${id}`, `/organizations/verify-organization/${org_id}`, `/organizations/reject-organization/${org_id}`,
      `/advertisements/approve-advertisement/${adId}`, `/advertisements/remove-advertisement/${adId}`, `/complaints/admin/${complaintId}/assign`, `/complaints/admin/${complaintId}/status`];
    for (const path of lists) {
      expect((await send('get', path, adminA).expect(200)).text).not.toMatch(/hash/i);
      for (const token of [customer, merchant]) await send('get', path, token).expect(403);
      await send('get', path).expect(401);
    }
    for (const path of decisions) {
      for (const token of [customer, merchant]) await send('patch', path, token).expect(403);
      await send('patch', path).expect(401);
    }
    await send('delete', `/organizations/${org_id}`, customer).expect(403);
  });
});
