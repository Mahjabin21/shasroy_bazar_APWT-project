import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { RegisterDto } from './dto/register.dto.js';
import { RegistrationService } from './registration.service.js';

const form = {
  fullName: 'Rahim Uddin',
  mobileNumber: '01710000001',
  email: 'rahim@example.com',
  dateOfBirth: '1990-01-01',
  pin: '739164',
  termsConsent: true,
};

function makeService({ taken = [] as string[], mailFails = false } = {}) {
  const rows: any[] = [];
  const mails: { to: string; text: string }[] = [];
  const manager = {
    existsBy: async (_: unknown, where: object) => taken.includes(Object.keys(where)[0]),
    query: async () => [],
    find: async () => rows,
    insert: async (_: unknown, row: object) => rows.push(row),
    delete: async () => rows.splice(0),
  };
  const dataSource = { manager, transaction: (work: (m: typeof manager) => unknown) => work(manager) };
  const mail = {
    send: async (to: string, _subject: string, text: string) => {
      if (mailFails) throw new ServiceUnavailableException();
      mails.push({ to, text });
    },
  };
  const config = { get: () => undefined, getOrThrow: () => 'test-secret' };
  return { service: new RegistrationService(dataSource as any, mail as any, config as any), rows, mails };
}

const errorsFor = async (change: object) =>
  (await validate(plainToInstance(RegisterDto, { ...form, ...change }))).map((e) => e.property);

describe('RegistrationService (FR-01, FR-01.1)', () => {
  it('duplicate mobile number -> 409', async () => {
    await expect(makeService({ taken: ['mobileNumber'] }).service.start(form)).rejects.toBeInstanceOf(ConflictException);
  });

  it('duplicate email -> 409', async () => {
    await expect(makeService({ taken: ['email'] }).service.start(form)).rejects.toBeInstanceOf(ConflictException);
  });

  it('applicant under 18 is refused, applicant who is 18 today is accepted', async () => {
    const birthday = new Date();
    birthday.setFullYear(birthday.getFullYear() - 18);
    const day = (offset: number) => new Date(birthday.getTime() + offset * 86400000).toISOString().slice(0, 10);

    await expect(makeService().service.start({ ...form, dateOfBirth: day(1) })).rejects.toBeInstanceOf(BadRequestException);
    await expect(makeService().service.start({ ...form, dateOfBirth: day(0) })).resolves.toHaveProperty('registrationId');
  });

  it('refuses a PIN that is easy to guess, before any email is sent', async () => {
    for (const pin of ['123456', '111111', '710000', '010190', '199001']) {
      const { service, mails } = makeService();
      await expect(service.start({ ...form, pin })).rejects.toThrow(/too easy to guess/);
      expect(mails).toHaveLength(0);
    }
  });

  it('emails a 6-digit code, but never returns or stores it in readable form', async () => {
    const { service, rows, mails } = makeService();
    const reply = await service.start(form);
    const code = mails[0].text.match(/code is (\d{6})\b/)![1];

    expect(mails[0].to).toBe(form.email);
    expect(JSON.stringify(reply)).not.toContain(code);
    expect(rows[0].codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].pinHash).not.toBe(form.pin);
    expect(reply.email).toBe('ra***@example.com');
  });

  it('the name is never put in the email, so it cannot carry a spam message', async () => {
    const { service, mails } = makeService();
    await service.start({ ...form, fullName: 'Win a prize at evil.example' });
    expect(mails[0].text).not.toContain('evil');
  });

  it('keeps nothing when the email cannot be sent', async () => {
    const { service, rows } = makeService({ mailFails: true });
    await expect(service.start(form)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(rows).toHaveLength(0);
  });
});

describe('RegisterDto', () => {
  it('accepts a correct form, a Bangla name and a trimmed email', async () => {
    expect(await errorsFor({})).toEqual([]);
    expect(await errorsFor({ fullName: 'রহিম উদ্দিন' })).toEqual([]);
    expect(plainToInstance(RegisterDto, { ...form, email: ' Rahim@Example.COM ' }).email).toBe('rahim@example.com');
  });

  it.each([
    ['email', { email: 'not-an-email' }],
    ['email', { email: 'a@b.com\r\nBcc: victim@example.com' }],
    ['email', { email: ['a@b.com', 'c@d.com'] }],
    ['email', { email: `${'a'.repeat(250)}@example.com` }],
    ['fullName', { fullName: '<script>alert(1)</script>' }],
    ['fullName', { fullName: 'A'.repeat(101) }],
    ['fullName', { fullName: '   ' }],
    ['mobileNumber', { mobileNumber: '8801710000001' }],
    ['dateOfBirth', { dateOfBirth: '1995' }],
    ['dateOfBirth', { dateOfBirth: '1995-02-30' }],
    ['dateOfBirth', { dateOfBirth: '1995-05-05T23:00:00Z' }],
    ['dateOfBirth', { dateOfBirth: '1000-01-01' }],
    ['pin', { pin: '123' }],
    ['pin', { pin: '1234567' }],
    ['pin', { pin: '1234' }],
    ['termsConsent', { termsConsent: false }],
  ])('refuses a bad %s: %j', async (field, change) => {
    expect(await errorsFor(change)).toEqual([field]);
  });
});
