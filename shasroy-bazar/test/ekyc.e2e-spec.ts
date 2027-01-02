import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In, Like } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { Administrator } from './../src/administrator/entities/administrator.entity.js';
import { EkycVerification } from './../src/ekyc/entities/ekyc-verification.entity.js';
import { Notification } from './../src/notification/entities/notification.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// 6 digits and not an easy one, so it stays valid when the PIN rules change
const PIN = '739164';

type Person = { userId: number; token: string };

// FR-04: one identity (NID) can belong to only one account.
// Real HTTP requests and a real database.
describe('eKYC and duplicate identity control (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Administrator;
  let adminToken = '';
  let pinHash = '';
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  const newNid = () => `19${(next += 1)}`;
  const newNid13 = () => `26191${(next += 1)}`;
  const form = (nidNumber: string, change: object = {}) => ({
    nidNumber,
    nidFrontUrl: 'https://example.com/f.jpg',
    nidBackUrl: 'https://example.com/b.jpg',
    selfieUrl: 'https://example.com/s.jpg',
    consent: true,
    ...change,
  });

  // the account is made in the database, because this test is about eKYC and not about registration
  const newPerson = async (): Promise<Person> => {
    next += 1;
    const user = await db.manager.save(User, { fullName: 'Test Person', mobileNumber: `014${next}`, dateOfBirth: new Date('1995-05-05'), pinHash, termsConsent: true });
    userIds.push(user.userId);
    const login = await request(app.getHttpServer()).post('/auth/login').send({ mobileNumber: user.mobileNumber, pin: PIN }).expect(201);
    return { userId: user.userId, token: login.body.accessToken };
  };
  const submit = (person: Person, body: object) => request(app.getHttpServer()).post('/ekyc/submit').set('Authorization', `Bearer ${person.token}`).send(body);
  const record = (person: Person) => db.manager.findOneBy(EkycVerification, { user: { userId: person.userId } });
  const decide = async (person: Person, status: string) =>
    request(app.getHttpServer()).patch(`/administrator/ekyc/${(await record(person))!.ekycId}/status`).set('Authorization', `Bearer ${adminToken}`).send({ status });
  const statuses = (answers: { status: number }[]) => answers.map((a) => a.status).sort((x, y) => x - y);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    pinHash = await bcrypt.hash(PIN, 4);
    const email = `admin${next}@ekyc.test`;
    admin = await db.manager.save(Administrator, { fullName: 'Test Admin', email, passwordHash: pinHash, roleTier: 'super', adminStatus: 'active' });
    const login = await request(app.getHttpServer()).post('/auth/admin-login').send({ email, password: PIN });
    adminToken = login.body.accessToken;
  });

  afterAll(async () => {
    const mine = { user: { userId: In(userIds) } };
    await db.manager.delete(Notification, mine);
    await db.manager.delete(Notification, { adminId: admin.adminId });
    // every admin in this database was told about the test people
    for (const userId of userIds) {
      await db.manager.delete(Notification, { type: 'NEW_EKYC_SUBMISSION', message: Like(`User ${userId} submitted %`) });
    }
    await db.manager.delete(EkycVerification, mine);
    await db.manager.delete(User, { userId: In(userIds) });
    await db.manager.delete(Administrator, { adminId: admin.adminId });
    await app.close();
  });

  it('refuses an NID that another account uses: pending, verified or rejected', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid();
    await submit(a, form(nid)).expect(201);
    expect((await submit(b, form(nid)).expect(409)).body.message).toContain('already associated');

    expect((await decide(a, 'rejected')).status).toBe(200);
    await submit(b, form(nid)).expect(409);
    await submit(a, form(nid)).expect(201);
    expect((await decide(a, 'verified')).status).toBe(200);
    await submit(b, form(nid)).expect(409);
    expect(await record(b)).toBeNull();
  });

  it('a rejected person cannot change to the NID of someone else', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid();
    await submit(a, form(nid)).expect(201);
    await submit(b, form(newNid())).expect(201);
    await decide(b, 'rejected');
    await submit(b, form(nid)).expect(409);
    expect((await record(b))!.verificationStatus).toBe('rejected');
  });

  it('the 13 digit and 17 digit forms of one NID are the same identity', async () => {
    const [a, b, c, d] = [await newPerson(), await newPerson(), await newPerson(), await newPerson()];
    const [first, second] = [newNid13(), newNid13()];
    await submit(a, form(first)).expect(201);
    await submit(b, form(`1995${first}`)).expect(409);
    await submit(c, form(`1995${second}`)).expect(201);
    await submit(d, form(second)).expect(409);
  });

  it('a rejected person can change between the two forms of their own NID', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid13();
    await submit(a, form(nid)).expect(201);
    await decide(a, 'rejected');
    await submit(a, form(`1995${nid}`)).expect(201);
    await submit(b, form(nid)).expect(409);
  });

  it('a wrong birth year in front does not make it a new identity', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid13();
    await submit(a, form(`1995${nid}`)).expect(201);
    await submit(b, form(`1996${nid}`)).expect(409);
  });

  it('the database itself refuses the second form, even without the check in the service', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid13();
    await submit(a, form(nid)).expect(201);
    const row = { nidNumber: `1995${nid}`, consentTimestamp: new Date(), user: { userId: b.userId } };
    await expect(db.manager.insert(EkycVerification, row)).rejects.toThrow('UQ_ekyc_nid_identity');
  });

  it('an NID that only ends the same is not a duplicate', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid13();
    await submit(a, form(nid)).expect(201);
    await submit(b, form(nid.slice(-10))).expect(201);
  });

  it('20 accounts send one NID at the same moment: one wins, the others get a clear message', async () => {
    const people: Person[] = [];
    for (let i = 0; i < 20; i++) people.push(await newPerson());
    const nid = newNid13();
    const answers = await Promise.all(people.map((p, i) => submit(p, form((i % 2 === 0) ? nid : `1995${nid}`))));
    expect(statuses(answers)).toEqual([201, ...Array(19).fill(409)]);
    for (const answer of answers.filter((a) => a.status === 409)) {
      expect(answer.body.message).toContain('already associated');
    }
    expect(await db.manager.countBy(EkycVerification, { user: { userId: In(people.map((p) => p.userId)) } })).toBe(1);
  });

  it('one person sends the form 10 times at the same moment: one application', async () => {
    const person = await newPerson();
    const answers = await Promise.all(Array.from({ length: 10 }, () => submit(person, form(newNid()))));
    expect(statuses(answers)).toEqual([201, ...Array(9).fill(409)]);
    for (const answer of answers.filter((a) => a.status === 409)) {
      expect(answer.body.message).toContain('already been submitted');
    }
  });

  it('a rejected person sends 10 corrections at the same moment: only one is accepted', async () => {
    const person = await newPerson();
    await submit(person, form(newNid())).expect(201);
    await decide(person, 'rejected');
    const answers = await Promise.all(Array.from({ length: 10 }, () => submit(person, form(newNid()))));
    expect(statuses(answers)).toEqual([201, ...Array(9).fill(409)]);
  });

  it('spaces, other digits, extra fields and SQL cannot get around the check', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid();
    await submit(a, form(nid)).expect(201);
    const bangla = nid.replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d)));
    for (const trick of [` ${nid}`, `${nid} `, `${nid}\n`, `${nid.slice(0, 5)}-${nid.slice(5)}`, bangla, `${nid}' OR 1=1 --`, Number(nid), [nid], { $ne: null }]) {
      await submit(b, form(trick as string)).expect(400);
    }
    await submit(b, form(newNid(), { userId: a.userId })).expect(400);
    await submit(b, form(newNid(), { verificationStatus: 'verified' })).expect(400);
    expect(await record(b)).toBeNull();
  });

  it('only an admin can read or decide an application, and the list has no NID', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid();
    await submit(a, form(nid)).expect(201);
    const id = (await record(a))!.ekycId;
    const get = (path: string, token: string) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);

    for (const path of ['/administrator/ekyc/pending', `/administrator/ekyc/${id}`]) {
      await request(app.getHttpServer()).get(path).expect(401);
      await get(path, b.token).expect(403);
    }
    await request(app.getHttpServer()).patch(`/administrator/ekyc/${id}/status`).set('Authorization', `Bearer ${a.token}`).send({ status: 'verified' }).expect(403);

    const list = await get('/administrator/ekyc/pending', adminToken).expect(200);
    expect(list.body.applications.map((x: { ekycId: number }) => x.ekycId)).toContain(id);
    expect(JSON.stringify(list.body)).not.toContain(nid);
    const details = await get(`/administrator/ekyc/${id}`, adminToken).expect(200);
    expect(details.body.application.nidNumber).toBe(nid);
    expect(JSON.stringify(details.body)).not.toMatch(/pinHash|\$2b\$/);
    await get('/ekyc/status', a.token).expect(200, { userId: a.userId, verificationStatus: 'pending' });
    await get('/ekyc/status', b.token).expect(404);
  });

  it('needs a customer login, and never shows the NID or its owner in the answer', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    const nid = newNid();
    await request(app.getHttpServer()).post('/ekyc/submit').send(form(nid)).expect(401);
    await submit({ userId: 0, token: adminToken }, form(nid)).expect(403);
    const accepted = await submit(a, form(nid)).expect(201);
    const refused = await submit(b, form(nid)).expect(409);
    expect(JSON.stringify([accepted.body, refused.body])).not.toContain(nid);
    expect(Object.keys(refused.body).sort((x, y) => x.localeCompare(y))).toEqual(['error', 'message', 'statusCode']);
  });
});
