import { ClassSerializerInterceptor, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { MailService } from './../src/mail/mail.service.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// One person, two logins: the customer number and PIN, and the store's own number and PIN.
// Real HTTP requests and a real database. Only the email sending is replaced.
describe('Separate merchant login (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let lastMail = '';
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  const newNumber = () => `014${(next += 1)}`;
  const PIN = '1234'; // older customers may still have 4 digits
  const STORE_PIN = '739164';

  const post = (path: string, body: object, token = '') =>
    request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${token}`).send(body);
  const get = (path: string, token: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);
  const storeLogin = (mobileNumber: string, pin = STORE_PIN) => post('/auth/merchant-login', { mobileNumber, pin });
  const customerLogin = (mobileNumber: string, pin = PIN) => post('/auth/login', { mobileNumber, pin });
  const form = (contactPhone: string, change: object = {}) =>
    ({ businessName: 'Test Store', businessCategory: 'Grocery', contactPerson: 'Test Person', contactPhone, pin: STORE_PIN, ...change });

  // a customer who is logged in
  const newCustomer = async (pin = PIN) => {
    const mobileNumber = newNumber();
    const user = await db.manager.save(
      db.manager.create(User, { fullName: 'Test Person', mobileNumber, dateOfBirth: '1995-05-05' as unknown as Date, pinHash: await bcrypt.hash(pin, 4), termsConsent: true, registrationStatus: 'registered' }),
    );
    userIds.push(user.userId);
    const token = (await customerLogin(mobileNumber, pin).expect(201)).body.accessToken as string;
    return { userId: user.userId, mobileNumber, token };
  };
  const setStatus = (userId: number, status: string) => db.manager.update(Merchant, { user: { userId } }, { status });
  // a customer whose store is approved
  const newStore = async () => {
    const customer = await newCustomer();
    const storeNumber = newNumber();
    await post('/merchants/register', form(storeNumber), customer.token).expect(201);
    await setStatus(customer.userId, 'approved');
    return { ...customer, storeNumber };
  };
  // a store from before this change: no PIN, and the customer number as contact phone
  const newOldStore = async (contactPhone?: string) => {
    const customer = await newCustomer();
    await db.manager.insert(Merchant, { businessName: 'Old Store', businessCategory: 'Grocery', contactPerson: 'Old', contactPhone: contactPhone ?? customer.mobileNumber, status: 'approved', user: { userId: customer.userId } });
    return customer;
  };

  beforeAll(async () => {
    process.env.REGISTER_TRIES_PER_MINUTE = '100000';
    process.env.REGISTER_EMAILS_PER_HOUR = '100000';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ send: async (_to: string, _subject: string, text: string) => { lastMail = text; } })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
    await app.init();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await db.query('DELETE FROM notifications WHERE merchant_id IN (SELECT merchant_id FROM merchants WHERE user_id = ANY($1))', [userIds]);
    await db.manager.delete(Merchant, { user: { userId: In(userIds) } });
    await db.manager.delete(User, { userId: In(userIds) });
    await app.close();
  });

  it('customer and store each log in with their own number and PIN only', async () => {
    const s = await newStore();
    await customerLogin(s.mobileNumber).expect(201);
    const login = await storeLogin(s.storeNumber).expect(201);
    await get('/merchants/profile', login.body.accessToken).expect(200);

    await storeLogin(s.mobileNumber, PIN).expect(401);
    await storeLogin(s.mobileNumber, STORE_PIN).expect(401);
    await storeLogin(s.storeNumber, PIN).expect(401);
    await customerLogin(s.storeNumber, STORE_PIN).expect(401);
    await customerLogin(s.mobileNumber, '9999').expect(401);
  });

  it('refuses the customer number, the customer PIN and a PIN that is not 6 digits', async () => {
    const c = await newCustomer('852073');
    const same = await post('/merchants/register', form(c.mobileNumber), c.token).expect(400);
    expect(same.body.message).toMatch(/different mobile number/);
    const pin = await post('/merchants/register', form(newNumber(), { pin: '852073' }), c.token).expect(400);
    expect(pin.body.message).toMatch(/different from your customer PIN/);
    for (const bad of ['1234', '12345', '1234567', 'abcdef', '', undefined]) {
      await post('/merchants/register', form(newNumber(), { pin: bad }), c.token).expect(400);
    }
    expect(await db.manager.countBy(Merchant, { user: { userId: c.userId } })).toBe(0);
  });

  it('refuses an easy merchant PIN, also the date of birth and both numbers', async () => {
    const c = await newCustomer();
    const number = newNumber();
    for (const easy of ['123456', '000000', '050595', '199505', number.slice(5), c.mobileNumber.slice(0, 6)]) {
      const res = await post('/merchants/register', form(number, { pin: easy }), c.token).expect(400);
      expect(res.body.message).toMatch(/too easy to guess/);
    }
  });

  it('refuses a number that another customer or another store uses', async () => {
    const other = await newStore();
    const c = await newCustomer();
    await post('/merchants/register', form(other.mobileNumber), c.token).expect(409);
    await post('/merchants/register', form(other.storeNumber), c.token).expect(409);
  });

  it('a used number is reported before the PIN is compared, so the form cannot be used to guess the customer PIN', async () => {
    const other = await newStore();
    const c = await newCustomer('852073');
    await post('/merchants/register', form(other.storeNumber, { pin: '852073' }), c.token).expect(409);
  });

  it('a store number cannot be registered as a new customer', async () => {
    const s = await newStore();
    const person = { fullName: 'Test Person', email: `m${next}@otp.test`, dateOfBirth: '1995-05-05', pin: '640275', termsConsent: true };
    await post('/auth/register', { ...person, mobileNumber: s.storeNumber }).expect(409);

    // the number becomes a store number while the customer is still typing the email code
    const mobileNumber = newNumber();
    const started = await post('/auth/register', { ...person, mobileNumber }).expect(201);
    const c = await newCustomer();
    await post('/merchants/register', form(mobileNumber), c.token).expect(201);
    await post('/auth/register/verify', { registrationId: started.body.registrationId, code: lastMail.match(/code is (\d+)/)![1] }).expect(409);
    expect(await db.manager.countBy(User, { mobileNumber })).toBe(0);
  });

  it('10 people who ask for one number at the same moment: only one gets it', async () => {
    const number = newNumber();
    const customers = await Promise.all(Array.from({ length: 10 }, () => newCustomer()));
    const answers = await Promise.all(customers.map((c) => post('/merchants/register', form(number), c.token)));
    expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([201, ...Array(9).fill(409)]);
  });

  it('one person who applies 5 times at the same moment gets one store', async () => {
    const c = await newCustomer();
    const answers = await Promise.all(Array.from({ length: 5 }, () => post('/merchants/register', form(newNumber()), c.token)));
    expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([201, 409, 409, 409, 409]);
  });

  it('5 wrong merchant PINs lock the store login, also when 30 come at once, and the customer login still works', async () => {
    const s = await newStore();
    await Promise.all(Array.from({ length: 30 }, () => storeLogin(s.storeNumber, '000000').expect(401)));
    const locked = await storeLogin(s.storeNumber).expect(401);
    expect(locked.body.message).toMatch(/locked/);
    await customerLogin(s.mobileNumber).expect(201);
  });

  it('wrong customer PINs do not lock the store', async () => {
    const s = await newStore();
    for (let i = 0; i < 5; i++) await customerLogin(s.mobileNumber, '0000').expect(401);
    await customerLogin(s.mobileNumber).expect(401);
    await storeLogin(s.storeNumber).expect(201);
  });

  it('only an approved store logs in, and a suspended store loses its open login at once', async () => {
    const c = await newCustomer();
    const number = newNumber();
    await post('/merchants/register', form(number), c.token).expect(201);
    expect((await storeLogin(number).expect(401)).body.message).toMatch(/waiting for admin approval/);
    // a wrong PIN learns nothing about the store
    expect((await storeLogin(number, '000000').expect(401)).body.message).toBe('Invalid mobile number or PIN');

    await setStatus(c.userId, 'approved');
    const token = (await storeLogin(number).expect(201)).body.accessToken;
    await setStatus(c.userId, 'suspended');
    await get('/merchants/profile', token).expect(401);
    await storeLogin(number).expect(401);
  });

  it('the customer sees their own application, and no answer holds a PIN hash', async () => {
    const s = await newStore();
    const mine = await get('/merchants/application', s.token).expect(200);
    expect(mine.body.application).toMatchObject({ contactPhone: s.storeNumber, status: 'approved', hasStoreLogin: true });
    const login = await storeLogin(s.storeNumber).expect(201);
    const profile = await get('/merchants/profile', login.body.accessToken).expect(200);
    for (const body of [mine.body, login.body, profile.body]) {
      expect(JSON.stringify(body)).not.toMatch(/pinHash|pin_hash|\$2b\$|failedLogin|lockedUntil/);
    }
    expect((await get('/merchants/application', (await newCustomer()).token).expect(200)).body).toEqual({ application: null });
    await get('/merchants/application', login.body.accessToken).expect(403);
    await get('/merchants/application', '').expect(401);
  });

  it('an older store chooses its number and PIN once, then uses the merchant login', async () => {
    const old = await newOldStore();
    await storeLogin(old.mobileNumber, PIN).expect(401);
    expect((await get('/merchants/application', old.token).expect(200)).body.application.hasStoreLogin).toBe(false);

    await post('/merchants/store-login', { contactPhone: old.mobileNumber, pin: STORE_PIN }, old.token).expect(400);
    const number = newNumber();
    await post('/merchants/store-login', { contactPhone: number, pin: STORE_PIN }, old.token).expect(201);
    await storeLogin(number).expect(201);
    // a stolen customer login cannot change the merchant PIN later
    await post('/merchants/store-login', { contactPhone: newNumber(), pin: '640275' }, old.token).expect(409);
    await storeLogin(number).expect(201);
  });

  it('an older store that already has its own number may keep it', async () => {
    const number = newNumber();
    const old = await newOldStore(number);
    await post('/merchants/store-login', { contactPhone: number, pin: STORE_PIN }, old.token).expect(201);
    await storeLogin(number).expect(201);
  });

  it('only a customer with a store can choose a store login', async () => {
    const body = { contactPhone: newNumber(), pin: STORE_PIN };
    await post('/merchants/store-login', body).expect(401);
    await post('/merchants/store-login', body, (await newCustomer()).token).expect(404);
    const s = await newStore();
    await post('/merchants/store-login', body, (await storeLogin(s.storeNumber)).body.accessToken).expect(403);
  });
});
