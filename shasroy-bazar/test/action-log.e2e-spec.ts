import { ClassSerializerInterceptor, INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { loggedActions, targets } from './../src/action-log/action-list.js';
import { ActionLogService } from './../src/action-log/action-log.service.js';
import { AdminAction } from './../src/action-log/entities/admin-action.entity.js';
import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { AppModule } from './../src/app.module.js';
import { ServiceZone } from './../src/service-zones/entities/service-zone.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// NFR-13: what administrators do is recorded, and nobody can change the record.
// Real HTTP requests and a real database.
describe('Admin action log (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin = '';
  let adminId = 0;
  let customer = '';
  let userId = 0;
  const zoneIds: number[] = [];
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  const mark = `a05e2e${next}`;

  const send = (method: 'get' | 'post' | 'patch' | 'delete' | 'put', path: string, token = '', body: object = {}) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`).send(method === 'get' ? undefined : body);
  const entries = async (type: string, targetId: number) =>
    db.manager.find(AdminAction, { where: { targetType: type, targetId, admin: { adminId } }, order: { actionId: 'ASC' } });
  const log = async (query: string) => (await send('get', `/administrator/action-log?${query}`, admin).expect(200)).body as { items: AdminAction[]; pagination: { total: number; totalPages: number } };

  const addUser = async () => {
    next += 1;
    const user = await db.manager.save(User, {
      fullName: `Person ${mark}`, mobileNumber: `015${next}`, email: `p${next}@log.test`, dateOfBirth: new Date('1995-05-05'),
      pinHash: 'not-a-real-hash', registrationStatus: 'registered', termsConsent: true,
    });
    userIds.push(user.userId);
    return user.userId;
  };
  const addStore = async () =>
    (await db.query(
      `INSERT INTO merchants (business_name, business_category, contact_person, contact_phone, status, user_id)
       VALUES ($1, 'Grocery', 'Contact', $2, 'pending', $3) RETURNING merchant_id`,
      [`Store ${mark}`, `015${(next += 1)}`, await addUser()],
    ))[0].merchant_id as number;
  const addOrg = async () =>
    (await db.query(
      `INSERT INTO organization (org_name, contact_person, contact_phone, organization_status, user_id) VALUES ($1, 'Contact', '01700000000', 'pending', $2) RETURNING org_id`,
      [`Org ${mark}`, await addUser()],
    ))[0].org_id as number;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
    await app.init();
    db = app.get(DataSource);
    const jwt = app.get(JwtService, { strict: false });

    const email = `${mark}@log.test`;
    ({ adminId } = await db.manager.save(Administrator, { fullName: `Admin ${mark}`, email, passwordHash: 'not-a-real-hash', roleTier: 'super' }));
    admin = await jwt.signAsync({ sub: adminId, email, role: 'admin', accountType: 'administrator' });
    userId = await addUser();
    customer = await jwt.signAsync({ sub: userId, mobileNumber: '', role: 'user', accountType: 'user' });
  });

  afterAll(async () => {
    await db.query('DELETE FROM admin_action WHERE admin_name = $1', [`Admin ${mark}`]);
    await db.query('DELETE FROM notifications WHERE user_id = ANY($1) OR merchant_id IN (SELECT merchant_id FROM merchants WHERE user_id = ANY($1))', [userIds]);
    await db.query('DELETE FROM complaints WHERE submitted_by_user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM "EKYC_Verification" WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM organization WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM merchants WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM users WHERE user_id = ANY($1)', [userIds]);
    await db.query('DELETE FROM service_zone WHERE zone_id = ANY($1)', [zoneIds]);
    await db.query('DELETE FROM administrator WHERE admin_id = $1', [adminId]);
    await app.close();
  });

  it('knows every route with which an administrator changes something', () => {
    const routes: string[] = [];
    for (const module of app.get(ModulesContainer).values()) {
      for (const { metatype } of module.controllers.values()) {
        const base = Reflect.getMetadata('path', metatype as object) as string;
        for (const name of Object.getOwnPropertyNames((metatype as { prototype: object }).prototype)) {
          const handler = (metatype as { prototype: Record<string, object> }).prototype[name];
          const method = Reflect.getMetadata('method', handler) as RequestMethod | undefined;
          const roles = (Reflect.getMetadata('roles', handler) ?? Reflect.getMetadata('roles', metatype as object) ?? []) as string[];
          // GET is 0, so it counts as no method. Reading an own notification is not an action on the platform
          if (method && roles.includes('admin') && base !== 'notification') {
            const path = Reflect.getMetadata('path', handler) as string;
            routes.push(`${RequestMethod[method]} /${base}/${path}`.replace(/\/+$/, ''));
          }
        }
      }
    }
    expect(routes.length).toBeGreaterThan(40);
    expect(Object.keys(loggedActions).sort()).toEqual([...new Set(routes)].sort());
  });

  it('can look up the name of every kind of target', async () => {
    for (const sql of Object.values(targets).filter(Boolean)) {
      expect(await db.query(sql, [2147483647])).toEqual([]);
    }
  });

  it('records a verification decision: who, what, before, after and why', async () => {
    const id = await addStore();
    await send('patch', `/administrator/merchants/${id}/reject`, admin, { reason: 'The licence is not readable' }).expect(200);
    const [entry, ...more] = await entries('merchant', id);
    expect(more).toEqual([]);
    expect(entry).toMatchObject({
      adminName: `Admin ${mark}`, action: 'MERCHANT_REJECTED', targetName: `Store ${mark}`,
      previousStatus: 'pending', newStatus: 'rejected', details: 'The licence is not readable', finished: true,
    });
    expect(Math.abs(Date.now() - entry.createdAt.getTime())).toBeLessThan(10000);
  });

  it('records an eKYC decision without the NID number', async () => {
    const person = await addUser();
    const [{ ekyc_id: id }] = await db.query(
      `INSERT INTO "EKYC_Verification" (nid_number, nid_front_url, nid_back_url, selfie_url, consent_timestamp, verification_status, user_id)
       VALUES ($1, 'https://example.com/a.jpg', 'https://example.com/b.jpg', 'https://example.com/c.jpg', now(), 'pending', $2) RETURNING ekyc_id`,
      [`19${next}`, person],
    );
    await send('patch', `/administrator/ekyc/${id}/status`, admin, { status: 'verified' }).expect(200);
    const [entry] = await entries('ekyc', id);
    expect(entry).toMatchObject({ action: 'EKYC_DECIDED', targetName: `Person ${mark}`, previousStatus: 'pending', newStatus: 'verified' });
    expect(JSON.stringify(entry)).not.toContain(`19${next}`);
  });

  it('records what was done with a complaint', async () => {
    const id = (await send('post', '/complaints', customer, { category: 'ORDER', subject: `Late ${mark}`, description: 'The order was not ready in time.' }).expect(201)).body.data.complaintId;
    await send('patch', `/complaints/admin/${id}/assign`, admin).expect(200);
    await send('patch', `/complaints/admin/${id}/status`, admin, { status: 'IN_PROGRESS' }).expect(200);
    await send('patch', `/complaints/admin/${id}/status`, admin, { status: 'RESOLVED', resolutionNotes: 'The store said sorry' }).expect(200);
    const found = await entries('complaint', id);
    expect(found.map((e) => e.action)).toEqual(['COMPLAINT_TAKEN', 'COMPLAINT_ANSWERED', 'COMPLAINT_ANSWERED']);
    expect(found[2]).toMatchObject({ previousStatus: 'IN_PROGRESS', newStatus: 'RESOLVED', details: 'The store said sorry', targetName: `Late ${mark}` });
  });

  it('records a block of an account and a change of a zone', async () => {
    const person = await addUser();
    await send('patch', `/administrator/users/${person}/suspend`, admin, { reason: 'Spam' }).expect(200);
    await send('patch', `/administrator/users/${person}/reactivate`, admin).expect(200);
    expect((await entries('user', person)).map((e) => [e.action, e.previousStatus, e.newStatus])).toEqual([
      ['USER_BLOCKED', 'active', 'suspended'],
      ['USER_UNBLOCKED', 'suspended', 'active'],
    ]);

    await send('post', '/service-zones/create-service-zone', admin, { zoneName: `Zone ${mark}`, boundaryDefinition: 'Test', zoneStatus: 'active' }).expect(201);
    const { zoneId } = await db.manager.findOneByOrFail(ServiceZone, { zoneName: `Zone ${mark}` });
    zoneIds.push(zoneId);
    await send('patch', `/service-zones/${zoneId}`, admin, { boundaryDefinition: 'Test 2' }).expect(200);
    expect((await log(`q=Zone ${mark}`)).items.map((e) => e.action)).toEqual(['ZONE_CHANGED', 'ZONE_CREATED']);
  });

  it('keeps the name of an organisation that is deleted', async () => {
    const id = await addOrg();
    await send('delete', `/organizations/${id}`, admin).expect(200);
    expect((await entries('organization', id))[0]).toMatchObject({ action: 'ORGANISATION_DELETED', targetName: `Org ${mark}`, previousStatus: 'pending', newStatus: null, finished: true });
  });

  it('records nothing when the action was refused', async () => {
    const id = await addStore();
    const count = () => db.manager.countBy(AdminAction, { adminName: `Admin ${mark}` });
    await send('patch', `/administrator/merchants/${id}/approve`, admin).expect(200);
    const before = await count();
    await send('patch', `/administrator/merchants/${id}/approve`, admin).expect(409); // already approved
    await send('patch', `/administrator/merchants/${id}/suspend`, admin, {}).expect(400); // no reason
    await send('patch', '/administrator/merchants/abc/approve', admin).expect(400);
    await send('patch', '/administrator/merchants/99999999999/approve', admin);
    await send('patch', '/administrator/merchants/2147483647/approve', admin).expect(404);
    await send('patch', `/administrator/merchants/${id}/suspend`, customer, { reason: 'Not an admin' }).expect(403);
    await send('patch', `/administrator/merchants/${id}/suspend`, '', { reason: 'No login' }).expect(401);
    expect(await count()).toBe(before);
  });

  it('does not run an action that cannot be recorded', async () => {
    const id = await addStore();
    const start = vi.spyOn(app.get(ActionLogService, { strict: false }), 'start').mockRejectedValue(new Error('the log is away'));
    try {
      await send('patch', `/administrator/merchants/${id}/approve`, admin).expect(500);
    } finally {
      start.mockRestore();
    }
    expect((await db.query('SELECT status FROM merchants WHERE merchant_id = $1', [id]))[0].status).toBe('pending');
  });

  it('is only for administrators, and nobody can write in it', async () => {
    await send('get', '/administrator/action-log', customer).expect(403);
    await send('get', '/administrator/action-log').expect(401);
    const { items } = await log('limit=1');
    for (const method of ['post', 'patch', 'put', 'delete'] as const) {
      await send(method, '/administrator/action-log', admin).expect(404);
      await send(method, `/administrator/action-log/${items[0].actionId}`, admin).expect(404);
    }
    expect(JSON.stringify(items)).not.toMatch(/passwordHash|password_hash|@log.test/);
  });

  it('finds records by word, number, type and day, in pages', async () => {
    const id = await addStore();
    await send('patch', `/administrator/merchants/${id}/approve`, admin).expect(200);
    const mine = await log(`q=${mark}&limit=100`);
    expect(mine.items[0]).toMatchObject({ action: 'MERCHANT_APPROVED', targetId: id });
    expect((await log(`q=%23${id}&type=merchant`)).items[0].targetId).toBe(id);
    expect((await log(`q=${mark}&type=merchant&limit=100`)).items.every((e) => e.targetType === 'merchant')).toBe(true);

    const first = await log(`q=${mark}&limit=2&page=1`);
    const second = await log(`q=${mark}&limit=2&page=2`);
    expect(first.pagination).toMatchObject({ total: mine.pagination.total, totalPages: Math.ceil(mine.pagination.total / 2) });
    expect([...first.items, ...second.items].map((e) => e.actionId)).toEqual(mine.items.slice(0, 4).map((e) => e.actionId));

    // % and _ are plain characters in a search
    expect((await log(`q=${mark.slice(0, 5)}%25`)).items).toEqual([]);
    expect((await log(`q=${mark.slice(0, 5)}_2e`)).items).toEqual([]);

    // a day in Bangladesh starts at 18:00 UTC of the day before
    const entry = mine.items[0];
    await db.query("UPDATE admin_action SET created_at = '2020-03-01T18:00:00Z' WHERE action_id = $1", [entry.actionId]);
    const on = async (from: string, to: string) => (await log(`q=${mark}&from=${from}&to=${to}`)).items.length;
    expect(await on('2020-03-02', '2020-03-02')).toBe(1);
    expect(await on('2020-03-01', '2020-03-01')).toBe(0);
    await db.query("UPDATE admin_action SET created_at = '2020-03-02T17:59:59Z' WHERE action_id = $1", [entry.actionId]);
    expect(await on('2020-03-02', '2020-03-02')).toBe(1);
    expect(await on('2020-03-03', '2020-03-09')).toBe(0);
  });

  it.each(['type=secret', 'page=0', 'limit=1000', 'from=2027-02-30', 'from=yesterday', `q=${'x'.repeat(101)}`, 'sort=1'])('refuses %s', async (query) => {
    await send('get', `/administrator/action-log?${query}`, admin).expect(400);
  });
});
