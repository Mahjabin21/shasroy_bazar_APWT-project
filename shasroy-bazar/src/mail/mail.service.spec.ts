import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MailService } from './mail.service.js';

describe('MailService', () => {
  let folder: string;
  const make = (settings: Record<string, string>) =>
    new MailService({ get: (name: string) => ({ MAIL_OUTBOX_DIR: folder, ...settings })[name] } as any);

  beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mails-')); });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it('saves the email in a folder when there is no Brevo key', async () => {
    await make({}).send('a@example.com', 'Hello', 'Text');
    expect(readFileSync(join(folder, readdirSync(folder)[0]), 'utf8')).toContain('To: a@example.com');
  });

  it('refuses to save emails in a folder in production', async () => {
    await expect(make({ NODE_ENV: 'production' }).send('a@example.com', 'Hello', 'Text')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(readdirSync(folder)).toHaveLength(0);
  });

  it('gives a clear error when the mail server is down', async () => {
    const brevo = { BREVO_API_KEY: 'key', EMAIL_FROM: 'shop@example.com', BREVO_BASE_URL: 'http://127.0.0.1:1' };
    await expect(make(brevo).send('a@example.com', 'Hello', 'Text')).rejects.toThrow(/could not send the email/);
  });

  it('sends through Brevo, and never logs the key, the address or the code', async () => {
    let status = 201;
    const requests: { url?: string; key?: string | string[]; body: any }[] = [];
    const server = createServer(async (req, res) => {
      let body = '';
      for await (const part of req) body += part;
      requests.push({ url: req.url, key: req.headers['api-key'], body: JSON.parse(body) });
      res.writeHead(status, { 'content-type': 'application/json' }).end('{"message":"bad key secret-key"}');
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { port } = server.address() as AddressInfo;
    const mail = make({ BREVO_API_KEY: 'secret-key', EMAIL_FROM: 'shop@example.com', BREVO_BASE_URL: `http://127.0.0.1:${port}` });

    await mail.send('a@example.com', 'Hello', 'code is 123456');
    expect(requests[0]).toMatchObject({
      url: '/v3/smtp/email',
      key: 'secret-key',
      body: { sender: { email: 'shop@example.com' }, to: [{ email: 'a@example.com' }], textContent: 'code is 123456' },
    });

    status = 401;
    await expect(mail.send('a@example.com', 'Hello', 'code is 123456')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(JSON.stringify(log.mock.calls)).toContain('401');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret-key|a@example|123456/);
    log.mockRestore();
    server.close();
  });
});
