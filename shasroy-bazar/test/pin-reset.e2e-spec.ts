import { ClassSerializerInterceptor, INestApplication, ServiceUnavailableException, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In, Like } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { PinReset } from './../src/auth/entities/pin-reset.entity.js';
import { MailService } from './../src/mail/mail.service.js';
import { Merchant } from './../src/merchants/entities/merchant.entity.js';
import { User } from './../src/users/entities/user.entity.js';

// Real HTTP requests and a real database. Only the email sending is replaced.
describe('Login block and forgotten PIN (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let mails: { to: string; subject: string; text: string }[] = [];
  let mailFails = false;
  const userIds: number[] = [];
  let next = 10000000 + Math.floor(Math.random() * 80000000);
  const newNumber = () => `015${(next += 1)}`;
  const PIN = '1234'; // older customers may still have 4 digits
  const STORE_PIN = '739164';

  const post = (path: string, body: object) => request(app.getHttpServer()).post(path).send(body);
  const get = (path: string, token: string) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);
  const login = (mobileNumber: string, pin = PIN) => post('/auth/login', { mobileNumber, pin });
  const storeLogin = (mobileNumber: string, pin = STORE_PIN) => post('/auth/merchant-login', { mobileNumber, pin });
  const forgot = (mobileNumber: string, loginType = 'user') => post('/auth/forgot-pin', { loginType, mobileNumber });
  const reset = (resetId: string, code: string, pin: string) => post('/auth/reset-pin', { resetId, code, pin });
  const lastCode = () => mails.at(-1)!.text.match(/ is (\d{6})/)![1];
  const wrongCode = () => (lastCode() === '000000' ? '111111' : '000000');
  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);
  const older = (mobileNumber: string, seconds: number) => db.manager.update(PinReset, { mobileNumber }, { createdAt: ago(seconds) });

  const newCustomer = async (change: object = {}) => {
    const mobileNumber = newNumber();
    const user = await db.manager.save(
      db.manager.create(User, { fullName: 'Test Person', mobileNumber, email: `r${next}@pin.test`, emailVerifiedAt: new Date(), dateOfBirth: '1995-05-05' as unknown as Date, pinHash: await bcrypt.hash(PIN, 4), termsConsent: true, registrationStatus: 'registered', ...change }),
    );
    userIds.push(user.userId);
    return { userId: user.userId, mobileNumber, email: user.email };
  };
  const newStore = async () => {
    const customer = await newCustomer();
    const storeNumber = newNumber();
    await db.manager.insert(Merchant, { businessName: 'Test Store', businessCategory: 'Grocery', contactPerson: 'Test', contactPhone: storeNumber, pinHash: await bcrypt.hash(STORE_PIN, 4), status: 'approved', user: { userId: customer.userId } });
    return { ...customer, storeNumber };
  };

  beforeAll(async () => {
    process.env.REGISTER_TRIES_PER_MINUTE = '100000';
    process.env.REGISTER_EMAILS_PER_HOUR = '100000';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({
        send: async (to: string, subject: string, text: string) => {
          if (mailFails) throw new ServiceUnavailableException('We could not send the email right now.');
          mails.push({ to, subject, text });
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
    await app.init();
    db = app.get(DataSource);
  });

  beforeEach(() => {
    mails = [];
    mailFails = false;
  });

  afterAll(async () => {
    await db.manager.delete(PinReset, { mobileNumber: Like('015%') });
    await db.manager.delete(Merchant, { user: { userId: In(userIds) } });
    await db.manager.delete(User, { userId: In(userIds) });
    await app.close();
  });

  describe('login block', () => {
    it('3 wrong PINs block for 5 minutes, 3 more for 30 minutes, for both logins', async () => {
      const s = await newStore();
      const cases = [
        { number: s.mobileNumber, tryLogin: login, right: PIN, unblock: () => db.manager.update(User, s.userId, { lockedUntil: ago(1) }) },
        { number: s.storeNumber, tryLogin: storeLogin, right: STORE_PIN, unblock: () => db.manager.update(Merchant, { user: { userId: s.userId } }, { lockedUntil: ago(1) }) },
      ];
      for (const { number, tryLogin, right, unblock } of cases) {
        for (const minutes of ['5 minutes', '30 minutes', '30 minutes']) {
          expect((await tryLogin(number, '000000').expect(401)).body.message).toBe('Invalid mobile number or PIN');
          expect((await tryLogin(number, '000000').expect(401)).body.message).toBe('Invalid mobile number or PIN');
          expect((await tryLogin(number, '000000').expect(401)).body.message).toContain(minutes);
          // even the right PIN waits
          expect((await tryLogin(number, right).expect(401)).body.message).toContain('blocked');
          await unblock();
        }
        await tryLogin(number, right).expect(201);
        // a right PIN starts the count again
        await tryLogin(number, '000000').expect(401);
        await tryLogin(number, '000000').expect(401);
        expect((await tryLogin(number, '000000').expect(401)).body.message).toContain(' 5 minutes');
      }
    });

    it('30 wrong customer PINs at once are counted one by one', async () => {
      const c = await newCustomer();
      await Promise.all(Array.from({ length: 30 }, () => login(c.mobileNumber, '0000').expect(401)));
      const user = await db.manager.findOneByOrFail(User, { userId: c.userId });
      expect(user.failedLoginAttempts).toBe(3);
      expect((await login(c.mobileNumber).expect(401)).body.message).toContain('blocked');
    });

    it('a day after the block, the first block is short again', async () => {
      const c = await newCustomer({ failedLoginAttempts: 6, lockedUntil: ago(25 * 3600) });
      for (let i = 0; i < 2; i++) await login(c.mobileNumber, '0000').expect(401);
      expect((await login(c.mobileNumber, '0000').expect(401)).body.message).toContain(' 5 minutes');
    });
  });

  describe('forgotten PIN', () => {
    it('a customer gets a code, chooses a new PIN, and the block and every old login end', async () => {
      const s = await newStore();
      const oldToken = (await login(s.mobileNumber).expect(201)).body.accessToken;
      const storeToken = (await storeLogin(s.storeNumber).expect(201)).body.accessToken;
      for (let i = 0; i < 3; i++) await login(s.mobileNumber, '0000').expect(401);
      await sleep(1100); // a login time is stored in whole seconds

      const started = await forgot(s.mobileNumber).expect(200);
      expect(mails.at(-1)!.to).toBe(s.email);
      const done = await reset(started.body.resetId, lastCode(), '640275').expect(200);
      expect(JSON.stringify([started.body, done.body])).not.toMatch(/pin\.test|\$2b\$/);

      await login(s.mobileNumber, PIN).expect(401);
      const newToken = (await login(s.mobileNumber, '640275').expect(201)).body.accessToken;
      await get('/users/profile', oldToken).expect(401);
      const profile = await get('/users/profile', newToken).expect(200);
      expect(JSON.stringify(profile.body)).not.toContain('pinChangedAt');
      // the store login is a separate login and stays open
      await get('/merchants/profile', storeToken).expect(200);
      await storeLogin(s.storeNumber).expect(201);
      expect(mails.at(-1)!.subject).toMatch(/was changed/);
    });

    it('a merchant changes only the merchant PIN', async () => {
      const s = await newStore();
      const oldToken = (await storeLogin(s.storeNumber).expect(201)).body.accessToken;
      const customerToken = (await login(s.mobileNumber).expect(201)).body.accessToken;
      await sleep(1100);
      const { resetId } = (await forgot(s.storeNumber, 'merchant').expect(200)).body;
      expect(mails.at(-1)!.to).toBe(s.email);
      expect((await reset(resetId, lastCode(), '1234').expect(400)).body.message).toEqual(['PIN must be 6 digits']);
      await reset(resetId, lastCode(), '852073').expect(200);

      await storeLogin(s.storeNumber).expect(401);
      await storeLogin(s.storeNumber, '852073').expect(201);
      await get('/merchants/profile', oldToken).expect(401);
      await get('/users/profile', customerToken).expect(200);
      await login(s.mobileNumber).expect(201);
    });

    it('the customer PIN and the merchant PIN stay different', async () => {
      const s = await newStore();
      const customer = (await forgot(s.mobileNumber).expect(200)).body.resetId;
      expect((await reset(customer, lastCode(), STORE_PIN).expect(400)).body.message).toMatch(/must be different/);
      await reset(customer, lastCode(), '935172').expect(200);
      await sleep(50);
      const store = (await forgot(s.storeNumber, 'merchant').expect(200)).body.resetId;
      await reset(store, lastCode(), '935172').expect(400);
    });

    it('refuses an easy new PIN, and the code still works afterwards', async () => {
      const s = await newStore();
      const customer = (await forgot(s.mobileNumber).expect(200)).body.resetId;
      for (const easy of ['123456', '050595', s.mobileNumber.slice(5)]) {
        expect((await reset(customer, lastCode(), easy).expect(400)).body.message).toMatch(/too easy to guess/);
      }
      await reset(customer, lastCode(), '640275').expect(200);
      // with a wrong code, an easy PIN and a strong PIN get the same answer
      const store = (await forgot(s.storeNumber, 'merchant').expect(200)).body.resetId;
      expect((await reset(store, wrongCode(), '050595').expect(400)).body.message).toMatch(/Wrong code/);
    });

    it('nobody can find out which numbers have an account', async () => {
      const known = (await newCustomer()).mobileNumber;
      const others = [
        newNumber(),
        (await newCustomer({ email: null, emailVerifiedAt: null })).mobileNumber,
        (await newCustomer({ accountStatus: 'suspended' })).mobileNumber,
        (await newStore()).storeNumber, // a store number in the customer form
      ];
      const answer = (await forgot(known).expect(200)).body;
      const code = lastCode();
      const wrong = (await reset(answer.resetId, wrongCode(), '640275').expect(400)).body;
      expect(mails).toHaveLength(1);
      for (const number of others) {
        const other = (await forgot(number).expect(200)).body;
        expect({ ...other, resetId: '' }).toEqual({ ...answer, resetId: '' });
        expect((await reset(other.resetId, code === '000000' ? '111111' : '000000', '640275').expect(400)).body).toEqual(wrong);
        expect((await forgot(number).expect(429)).body.message).toMatch(/Please wait \d+ seconds/);
      }
      expect((await forgot(known).expect(429)).body.message).toMatch(/Please wait \d+ seconds/);
      expect(mails).toHaveLength(1);
    });

    it('a failed email looks the same from outside', async () => {
      const c = await newCustomer();
      mailFails = true;
      await forgot(c.mobileNumber).expect(200);
    });

    it('5 wrong codes end the code, also when 40 come at once', async () => {
      const c = await newCustomer();
      const { resetId } = (await forgot(c.mobileNumber).expect(200)).body;
      const code = lastCode();
      const answers = await Promise.all(Array.from({ length: 40 }, () => reset(resetId, wrongCode(), '640275').expect(400)));
      expect(answers.filter((a) => /left/.test(a.body.message))).toHaveLength(4);
      await reset(resetId, code, '640275').expect(400);
      await login(c.mobileNumber).expect(201);
    });

    it('a code works once, only the newest one, and only for 2 minutes', async () => {
      const c = await newCustomer();
      const first = (await forgot(c.mobileNumber).expect(200)).body.resetId;
      const firstCode = lastCode();
      await older(c.mobileNumber, 61);
      const second = (await forgot(c.mobileNumber).expect(200)).body.resetId;
      await reset(first, firstCode, '640275').expect(400);
      await reset(second, firstCode === lastCode() ? wrongCode() : firstCode, '640275').expect(400);
      await reset(second, lastCode(), '640275').expect(200);
      await reset(second, mails.at(-2)!.text.match(/ is (\d{6})/)![1], '852073').expect(400);

      await older(c.mobileNumber, 61);
      const third = (await forgot(c.mobileNumber).expect(200)).body.resetId;
      await db.manager.update(PinReset, { resetId: third }, { codeExpiresAt: ago(1) });
      await reset(third, lastCode(), '852073').expect(400);
      await login(c.mobileNumber, '640275').expect(201);
    });

    it('one inbox gets at most 3 codes an hour, also with 10 requests at once', async () => {
      const c = await newCustomer();
      const answers = await Promise.all(Array.from({ length: 10 }, () => forgot(c.mobileNumber)));
      expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
      for (let i = 0; i < 2; i++) {
        await older(c.mobileNumber, 61);
        await forgot(c.mobileNumber).expect(200);
      }
      await older(c.mobileNumber, 61);
      expect((await forgot(c.mobileNumber).expect(429)).body.message).toMatch(/in an hour/);
      expect(mails).toHaveLength(3);
    });

    it('a code for one person cannot change the PIN of another, and wrong input is refused', async () => {
      const a = await newCustomer();
      const b = await newCustomer();
      const resetA = (await forgot(a.mobileNumber).expect(200)).body.resetId;
      const codeA = lastCode();
      const resetB = (await forgot(b.mobileNumber).expect(200)).body.resetId;
      if (codeA !== lastCode()) await reset(resetB, codeA, '640275').expect(400);
      await post('/auth/reset-pin', { resetId: resetA, code: codeA, pin: '640275', mobileNumber: b.mobileNumber }).expect(400);
      await reset(resetA, codeA, '12').expect(400);
      await reset(resetA, "1' OR '1'='1", '640275').expect(400);
      await reset('not-an-id', codeA, '640275').expect(400);
      await reset('7d7ff3b2-3b0c-4a86-9f0e-0f3f7f1b2c11', codeA, '640275').expect(404);
      await forgot(a.mobileNumber, 'admin').expect(400);
      await login(b.mobileNumber).expect(201);
    });

    it('the database never holds the code itself', async () => {
      const c = await newCustomer();
      const { resetId } = (await forgot(c.mobileNumber).expect(200)).body;
      const row = await db.manager.findOneByOrFail(PinReset, { resetId });
      expect(row.codeHash).toHaveLength(64);
      expect(JSON.stringify(row)).not.toContain(`"${lastCode()}"`);
    });
  });
});
