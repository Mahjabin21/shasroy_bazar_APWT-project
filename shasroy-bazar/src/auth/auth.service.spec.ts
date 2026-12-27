import { describe, expect, it } from 'vitest';
import * as bcrypt from 'bcrypt';
import { ConflictException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';

function makeService(user: any) {
  const saved: any[] = [];
  const userRepo = {
    findOne: async () => user,
    create: (x: any) => x,
    save: async (x: any) => { saved.push({ ...x }); return { ...x, userId: 1 }; },
  };
  const jwt = { signAsync: async () => 'token', decode: () => ({ exp: Math.floor(Date.now() / 1000) + 60 }) };
  const revoked = { findOneBy: async () => null, create: (x: any) => x, save: async (x: any) => x };
  const svc = new AuthService(userRepo as any, {} as any, {} as any, revoked as any, jwt as any, { useCode: async () => {} } as any);
  return { svc, saved };
}

describe('AuthService (FR-01, FR-05)', () => {
  it('duplicate mobile number -> 409', async () => {
    const { svc } = makeService({ userId: 5, mobileNumber: '01710000001' });
    await expect(svc.register({ fullName: 'A', mobileNumber: '01710000001', email: 'a@example.com', emailOtp: '123456', dateOfBirth: '1990-01-01', pin: '1234', termsConsent: true })).rejects.toBeInstanceOf(ConflictException);
  });

  it('applicant under 18 is refused', async () => {
    const { svc } = makeService(null);
    const dob = new Date(Date.now() - 10 * 365 * 86400000).toISOString().slice(0, 10);
    await expect(svc.register({ fullName: 'Kid', mobileNumber: '01710000002', email: 'kid@example.com', emailOtp: '123456', dateOfBirth: dob, pin: '1234', termsConsent: true })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('locks the account after 5 wrong PINs', async () => {
    const user: any = { userId: 1, mobileNumber: '01710000003', accountStatus: 'active', pinHash: await bcrypt.hash('1234', 4), failedLoginAttempts: 0, lockedUntil: null };
    const { svc } = makeService(user);
    for (let i = 0; i < 5; i++) {
      await expect(svc.login({ mobileNumber: user.mobileNumber, pin: '0000' })).rejects.toBeInstanceOf(UnauthorizedException);
    }
    expect(user.lockedUntil).not.toBeNull();
    await expect(svc.login({ mobileNumber: user.mobileNumber, pin: '1234' })).rejects.toThrow(/locked/i);
  });

  it('successful login resets the failure counter', async () => {
    const user: any = { userId: 1, mobileNumber: '01710000004', accountStatus: 'active', pinHash: await bcrypt.hash('1234', 4), failedLoginAttempts: 3, lockedUntil: null };
    const { svc } = makeService(user);
    const res = await svc.login({ mobileNumber: user.mobileNumber, pin: '1234' });
    expect(res.accessToken).toBe('token');
    expect(user.failedLoginAttempts).toBe(0);
  });
});
