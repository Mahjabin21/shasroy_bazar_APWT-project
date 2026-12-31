import { databaseSsl, frontendUrl } from './deploy-settings.js';

describe('deploy settings', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('frontendUrl', () => {
    it('is the local website when nothing is set', () => {
      vi.stubEnv('FRONTEND_URL', undefined);
      expect(frontendUrl()).toBe('http://localhost:3001');
      vi.stubEnv('FRONTEND_URL', '');
      expect(frontendUrl()).toBe('http://localhost:3001');
    });

    it('uses FRONTEND_URL, without a / at the end', () => {
      vi.stubEnv('FRONTEND_URL', 'https://shop.example.com');
      expect(frontendUrl()).toBe('https://shop.example.com');
      vi.stubEnv('FRONTEND_URL', 'https://shop.example.com/');
      expect(frontendUrl()).toBe('https://shop.example.com');
    });
  });

  describe('databaseSsl', () => {
    it.each([undefined, '', 'false'])('is off for %s', (value) => {
      vi.stubEnv('DB_SSL', value);
      expect(databaseSsl()).toBe(false);
    });

    it('is on for true', () => {
      vi.stubEnv('DB_SSL', 'true');
      expect(databaseSsl()).toBe(true);
    });

    it.each(['True', 'yes', '1', 'require'])('refuses %s', (value) => {
      vi.stubEnv('DB_SSL', value);
      expect(() => databaseSsl()).toThrow(
        'DB_SSL in .env must be true or false',
      );
    });
  });
});
