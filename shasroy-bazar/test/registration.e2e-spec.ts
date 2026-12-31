import { INestApplication, ServiceUnavailableException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, Like } from 'typeorm';

import { AppModule } from './../src/app.module.js';
import { MailService } from './../src/mail/mail.service.js';
import { PendingRegistration } from './../src/registration/entities/pending-registration.entity.js';
import { RegistrationService } from './../src/registration/registration.service.js';
import { User } from './../src/users/entities/user.entity.js';

// Real HTTP requests and a real database. Only the email sending is replaced.
describe('Registration with an email code (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let mails: { to: string; text: string }[] = [];
  let mailFails = false;
  let next = 10000000 + Math.floor(Math.random() * 80000000);

  const post = (path: string, body: object) => request(app.getHttpServer()).post(path).send(body);
  const newForm = (change: object = {}) => {
    next += 1;
    return { fullName: 'Test Person', mobileNumber: `013${next}`, email: `p${next}@otp.test`, dateOfBirth: '1995-05-05', pin: '739164', termsConsent: true, ...change };
  };
  const lastCode = () => mails.at(-1)!.text.match(/code is (\d+)/)![1];
  const wrongCode = () => (lastCode() === '000000' ? '111111' : '000000');
  const start = async (form = newForm()) => {
    const res = await post('/auth/register', form).expect(201);
    return { form, id: res.body.registrationId as string, code: lastCode() };
  };
  const verify = (registrationId: string, code: string) => post('/auth/register/verify', { registrationId, code });
  const change = (registrationId: string, values: object) => db.manager.update(PendingRegistration, { registrationId }, values);
  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);
  const users = (mobileNumber: string) => db.manager.countBy(User, { mobileNumber });

  beforeAll(async () => {
    process.env.REGISTER_TRIES_PER_MINUTE = '100000';
    process.env.REGISTER_EMAILS_PER_HOUR = '100000';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({
        send: async (to: string, _subject: string, text: string) => {
          if (mailFails) throw new ServiceUnavailableException('We could not send the email right now.');
          mails.push({ to, text });
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
  });

  beforeEach(() => {
    mails = [];
    mailFails = false;
  });

  afterAll(async () => {
    await db.manager.delete(User, { email: Like('%@otp.test') });
    await db.manager.delete(PendingRegistration, { email: Like('%@otp.test') });
    await app.close();
  });

  it('creates the account only after the right code, then the person can log in', async () => {
    const { form, id, code } = await start();
    expect(await users(form.mobileNumber)).toBe(0);
    await post('/auth/login', { mobileNumber: form.mobileNumber, pin: form.pin }).expect(401);

    const res = await verify(id, code).expect(201);
    expect(JSON.stringify(res.body)).not.toMatch(/pinHash|\$2b\$/);

    const user = await db.manager.findOneByOrFail(User, { mobileNumber: form.mobileNumber });
    expect(user).toMatchObject({ email: form.email, registrationStatus: 'registered', role: 'user', termsConsent: true });
    expect(user.emailVerifiedAt).not.toBeNull();

    const login = await post('/auth/login', { mobileNumber: form.mobileNumber, pin: form.pin }).expect(201);
    const profile = await request(app.getHttpServer()).get('/users/profile').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    expect(JSON.stringify(profile.body)).not.toContain(user.pinHash);
  });

  it('a used code cannot be used again', async () => {
    const { id, code } = await start();
    await verify(id, code).expect(201);
    await verify(id, code).expect(404);
  });

  it('a wrong code shows the tries left; 5 wrong codes block even the right one', async () => {
    const { form, id, code } = await start();
    for (const left of [4, 3, 2, 1]) {
      const res = await verify(id, wrongCode()).expect(400);
      expect(res.body.message).toContain(`${left} ${left === 1 ? 'try' : 'tries'} left`);
    }
    expect((await verify(id, wrongCode()).expect(429)).body.message).toContain('15 minutes');
    await verify(id, code).expect(429);
    await post('/auth/register/resend', { registrationId: id }).expect(429);

    // after the block the old code stays dead, a new one works
    await change(id, { blockedUntil: ago(1), codeSentAt: ago(61) });
    await verify(id, code).expect(400);
    await post('/auth/register/resend', { registrationId: id }).expect(200);
    await verify(id, lastCode()).expect(201);
    expect(await users(form.mobileNumber)).toBe(1);
  });

  it('an expired code is refused', async () => {
    const { form, id, code } = await start();
    await change(id, { codeExpiresAt: ago(1) });
    expect((await verify(id, code).expect(400)).body.message).toContain('expired');
    expect(await users(form.mobileNumber)).toBe(0);
  });

  it('only the newest code works, and a new code needs a 60 second wait', async () => {
    const { id, code } = await start();
    expect((await post('/auth/register/resend', { registrationId: id }).expect(429)).body.message).toMatch(/wait \d+ seconds/);
    await change(id, { codeSentAt: ago(61) });
    await post('/auth/register/resend', { registrationId: id }).expect(200);
    if (lastCode() !== code) await verify(id, code).expect(400);
    await verify(id, lastCode()).expect(201);
  });

  it('stops after 3 resends', async () => {
    const { id } = await start();
    for (const status of [200, 200, 200, 429]) {
      await change(id, { codeSentAt: ago(61) });
      await post('/auth/register/resend', { registrationId: id }).expect(status);
    }
    expect(mails).toHaveLength(4);
  });

  it('one email address gets at most 5 codes an hour, whatever mobile number is used', async () => {
    const email = newForm().email;
    for (const status of [201, 201, 201, 201, 201, 429]) {
      await post('/auth/register', newForm({ email })).expect(status);
      await db.manager.update(PendingRegistration, { email }, { codeSentAt: ago(61) });
    }
    expect(mails).toHaveLength(5);
  });

  it('refuses a mobile number or email that already has an account, in any letter case', async () => {
    const { form, id, code } = await start();
    await verify(id, code).expect(201);
    await post('/auth/register', newForm({ mobileNumber: form.mobileNumber })).expect(409);
    await post('/auth/register', newForm({ email: form.email.toUpperCase() })).expect(409);
  });

  it('a failed email leaves no half-made registration', async () => {
    mailFails = true;
    const form = newForm();
    await post('/auth/register', form).expect(503);
    expect(await db.manager.countBy(PendingRegistration, { email: form.email })).toBe(0);
    mailFails = false;
    await post('/auth/register', form).expect(201);
  });

  it('deletes unfinished registrations after an hour', async () => {
    const { id, code } = await start();
    await change(id, { createdAt: ago(3601) });
    await verify(id, code).expect(404);
    await app.get(RegistrationService).deleteOldRegistrations();
    expect(await db.manager.countBy(PendingRegistration, { registrationId: id })).toBe(0);
  });

  describe('attacks', () => {
    it('50 guesses sent at the same moment still count one by one', async () => {
      const { id, code } = await start();
      const guesses = Array.from({ length: 50 }, (_, i) => String(100000 + i)).filter((g) => g !== code);
      const answers = await Promise.all(guesses.map((g) => verify(id, g)));
      expect(answers.filter((a) => a.status === 400)).toHaveLength(4);
      expect(answers.filter((a) => a.status === 429)).toHaveLength(guesses.length - 4);
    });

    it('the right code sent 10 times at once makes one account', async () => {
      const { form, id, code } = await start();
      const answers = await Promise.all(Array.from({ length: 10 }, () => verify(id, code)));
      expect(answers.filter((a) => a.status === 201)).toHaveLength(1);
      expect(answers.every((a) => [201, 404].includes(a.status))).toBe(true);
      expect(await users(form.mobileNumber)).toBe(1);
    });

    it('two people racing for one mobile number: one account, no server error', async () => {
      const mobileNumber = newForm().mobileNumber;
      const a = await start(newForm({ mobileNumber }));
      const b = await start(newForm({ mobileNumber }));
      const answers = await Promise.all([verify(a.id, a.code), verify(b.id, b.code)]);
      expect(answers.map((x) => x.status).sort((x, y) => x - y)).toEqual([201, 409]);
    });

    it('10 registrations at once for one email send one email', async () => {
      const email = newForm().email;
      const answers = await Promise.all(Array.from({ length: 10 }, () => post('/auth/register', newForm({ email }))));
      expect(answers.filter((a) => a.status === 201)).toHaveLength(1);
      expect(mails).toHaveLength(1);
    });

    it('a blocked person cannot skip the block with a new registration', async () => {
      const { form, id } = await start();
      for (let i = 0; i < 5; i++) await verify(id, wrongCode());
      await change(id, { codeSentAt: ago(61) });
      const res = await post('/auth/register', newForm({ email: form.email })).expect(429);
      expect(res.body.message).toContain('15 minutes');
    });

    it('two right codes for one email at the same moment: one account, no server error', async () => {
      for (let round = 0; round < 10; round++) {
        const email = newForm().email;
        const a = await start(newForm({ email }));
        await change(a.id, { codeSentAt: ago(61) });
        const b = await start(newForm({ email }));
        const answers = await Promise.all([verify(a.id, a.code), verify(b.id, b.code)]);
        expect(answers.filter((x) => x.status === 201)).toHaveLength(1);
        expect(answers.some((x) => x.status >= 500)).toBe(false);
      }
    });

    it('extra fields cannot set a role or skip the verification', async () => {
      await post('/auth/register', newForm({ role: 'admin' })).expect(400);
      await post('/auth/register', newForm({ emailVerifiedAt: '2026-01-01' })).expect(400);
    });

    // the database refused these dates, and its error wrote the whole form with the PIN hash into the log
    it('an impossible date of birth is refused before it reaches the database', async () => {
      for (const dateOfBirth of ['1995', '1995-05', '1995-02-30', '0000-01-01']) {
        const res = await post('/auth/register', newForm({ dateOfBirth })).expect(400);
        expect(res.body.message).toContain('Enter a valid date of birth');
      }
      expect(mails).toHaveLength(0);
    });

    it('a code from another registration does not work', async () => {
      const a = await start();
      const b = await start();
      if (a.code !== b.code) await verify(a.id, b.code).expect(400);
    });

    it('SQL and object tricks are refused', async () => {
      const { id } = await start();
      await verify("' OR 1=1 --", '123456').expect(400);
      await post('/auth/register/verify', { registrationId: id, code: { $ne: null } }).expect(400);
      await post('/auth/register/verify', { registrationId: id, code: '' }).expect(400);
      await post('/auth/register', newForm({ email: "x'; DROP TABLE users; --@otp.test" })).expect(400);
    });
  });
});

describe('Registration rate limit (e2e)', () => {
  it('one IP address is stopped after the allowed requests', async () => {
    process.env.REGISTER_TRIES_PER_MINUTE = '3';
    process.env.REGISTER_EMAILS_PER_HOUR = '2';
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app: INestApplication<App> = module.createNestApplication();
    await app.init();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await request(app.getHttpServer()).post('/auth/register/verify').send({ registrationId: '7d7ff3b2-3b0c-4a86-9f0e-0f3f7f1b2c11', code: '123456' })).status);
    }
    const forms: number[] = [];
    for (let i = 0; i < 3; i++) {
      forms.push((await request(app.getHttpServer()).post('/auth/register/resend').send({ registrationId: '7d7ff3b2-3b0c-4a86-9f0e-0f3f7f1b2c11' })).status);
    }
    await app.close();
    expect(statuses).toEqual([404, 404, 404, 429]);
    expect(forms).toEqual([404, 404, 429]);
  });
});
