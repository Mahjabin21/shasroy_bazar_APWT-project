import * as bcrypt from 'bcrypt';
import type { Repository } from 'typeorm';

import type { Administrator } from './entities/administrator.entity.js';
import { FirstAdminService } from './first-admin.service.js';

describe('first administrator', () => {
  const start = async (email: string | undefined, password: string | undefined, admins = 0) => {
    vi.stubEnv('FIRST_ADMIN_EMAIL', email);
    vi.stubEnv('FIRST_ADMIN_PASSWORD', password);
    const save = vi.fn();
    const repository = { count: vi.fn().mockResolvedValue(admins), save } as unknown as Repository<Administrator>;
    await new FirstAdminService(repository).onApplicationBootstrap();
    return save;
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('does nothing when the settings are empty', async () => {
    expect(await start(undefined, undefined)).not.toHaveBeenCalled();
    expect(await start('', '')).not.toHaveBeenCalled();
  });

  it('makes one active administrator and saves only the hash', async () => {
    const save = await start(' owner@example.com ', 'a long test password');
    const saved = save.mock.calls[0][0] as Administrator;
    expect(saved).toMatchObject({ email: 'owner@example.com', adminStatus: 'active', roleTier: 'super' });
    expect(await bcrypt.compare('a long test password', saved.passwordHash)).toBe(true);
    expect(JSON.stringify(saved)).not.toContain('a long test password');
  });

  it('never touches a database that already has an administrator', async () => {
    expect(await start('other@example.com', 'a long test password', 1)).not.toHaveBeenCalled();
  });

  it.each([
    ['not-an-email', 'a long test password', 'FIRST_ADMIN_EMAIL'],
    [undefined, 'a long test password', 'FIRST_ADMIN_EMAIL'],
    ['owner@example.com', undefined, 'FIRST_ADMIN_PASSWORD'],
    ['owner@example.com', 'Admin@123', 'FIRST_ADMIN_PASSWORD'],
    ['owner@example.com', 'x'.repeat(73), 'FIRST_ADMIN_PASSWORD'],
  ])('refuses %s with a wrong setting', async (email, password, name) => {
    await expect(start(email, password)).rejects.toThrow(name);
  });
});
