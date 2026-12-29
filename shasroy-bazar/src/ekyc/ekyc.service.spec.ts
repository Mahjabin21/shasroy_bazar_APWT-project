import { ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it } from 'vitest';

import { EkycVerification } from './entities/ekyc-verification.entity.js';
import { EkycService } from './ekyc.service.js';

const form = {
  nidNumber: '2619112345678',
  nidFrontUrl: 'https://example.com/f.jpg',
  nidBackUrl: 'https://example.com/b.jpg',
  selfieUrl: 'https://example.com/s.jpg',
  consent: true,
};

// own = this user's application, other = the application that has the same NID
function makeService({ user = { userId: 1 } as object | null, own = null as object | null, other = null as object | null, saveError = null as Error | null } = {}) {
  const saved: any[] = [];
  const notes: string[] = [];
  const manager = {
    findOne: async (entity: unknown, options: any) => {
      if (entity !== EkycVerification) return user;
      return (options.where.user) ? own : other;
    },
    create: () => ({}),
    save: async (row: any) => {
      if (saveError) throw saveError;
      saved.push(row);
    },
  };
  const repository = { manager: { transaction: (work: (m: typeof manager) => unknown) => Promise.resolve(work(manager)) } };
  const notifications = { notifyAdmins: async (type: string) => notes.push(type) };
  return { service: new EkycService(repository as any, notifications as any), saved, notes };
}

const databaseError = (code: string) => new QueryFailedError('INSERT', [], Object.assign(new Error('database'), { code }));

describe('EkycService (FR-02, FR-04)', () => {
  it('saves a new application as pending and tells the admins', async () => {
    const { service, saved, notes } = makeService();
    const res = await service.submitEkyc(1, form);
    expect(res.ekycStatus).toBe('pending');
    expect(saved[0]).toMatchObject({ nidNumber: form.nidNumber, verificationStatus: 'pending' });
    expect(saved[1]).toMatchObject({ ekycStatus: 'pending' });
    expect(notes).toEqual(['NEW_EKYC_SUBMISSION']);
  });

  it('unknown user -> 404', async () => {
    await expect(makeService({ user: null }).service.submitEkyc(1, form)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a pending or verified application cannot be sent again', async () => {
    for (const verificationStatus of ['pending', 'verified']) {
      await expect(makeService({ own: { ekycId: 5, verificationStatus } }).service.submitEkyc(1, form)).rejects.toThrow('already been submitted');
    }
  });

  it('a rejected person may send the same NID again', async () => {
    const own = { ekycId: 5, verificationStatus: 'rejected' };
    expect((await makeService({ own, other: own }).service.submitEkyc(1, form)).ekycStatus).toBe('pending');
  });

  it('the NID of another account -> 409, nothing saved, no notification', async () => {
    const { service, saved, notes } = makeService({ other: { ekycId: 9 } });
    await expect(service.submitEkyc(1, form)).rejects.toThrow('already associated');
    expect(saved).toHaveLength(0);
    expect(notes).toHaveLength(0);
  });

  it('the unique index of the database gives the same 409; other database errors are not hidden', async () => {
    await expect(makeService({ saveError: databaseError('23505') }).service.submitEkyc(1, form)).rejects.toBeInstanceOf(ConflictException);
    await expect(makeService({ saveError: databaseError('53100') }).service.submitEkyc(1, form)).rejects.toBeInstanceOf(QueryFailedError);
  });
});
