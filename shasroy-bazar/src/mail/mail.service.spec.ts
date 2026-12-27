import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MailService } from './mail.service.js';

describe('MailService', () => {
  let folder: string;
  const make = (settings: Record<string, string>) =>
    new MailService({ get: (name: string) => ({ MAIL_OUTBOX_DIR: folder, ...settings })[name] } as any);

  const emailJs = (url: string) => ({
    EMAILJS_SERVICE_ID: 'service', EMAILJS_TEMPLATE_ID: 'template', EMAILJS_PUBLIC_KEY: 'public', EMAILJS_PRIVATE_KEY: 'secret-key', EMAILJS_BASE_URL: url,
  });

  beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mails-')); });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it('saves the email in a folder when EmailJS is not set up', async () => {
    await make({}).send('a@example.com', 'Hello', 'Text');
    expect(readFileSync(join(folder, readdirSync(folder)[0]), 'utf8')).toContain('To: a@example.com');
  });

  it('refuses to save emails in a folder in production', async () => {
    await expect(make({ NODE_ENV: 'production' }).send('a@example.com', 'Hello', 'Text')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(readdirSync(folder)).toHaveLength(0);
  });

  it('gives a clear error when EmailJS is down', async () => {
    await expect(make(emailJs('http://127.0.0.1:1')).send('a@example.com', 'Hello', 'Text')).rejects.toThrow(/could not send the email/);
  });

  describe('with EmailJS', () => {
    let answers: number[];
    let times: number[];
    let requests: { url?: string; body: any }[];
    let server: Server;
    let mail: MailService;

    beforeEach(async () => {
      answers = [];
      times = [];
      requests = [];
      server = createServer(async (req, res) => {
        times.push(Date.now());
        let body = '';
        for await (const part of req) body += part;
        requests.push({ url: req.url, body: JSON.parse(body) });
        res.writeHead(answers.shift() ?? 200).end('bad key secret-key a@example.com');
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      mail = make(emailJs(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
    });
    afterEach(() => { server.close(); });

    it('sends the address, subject and text to the template', async () => {
      await mail.send('a@example.com', 'Hello', 'code is 123456');
      expect(requests).toEqual([{
        url: '/api/v1.0/email/send',
        body: {
          service_id: 'service', template_id: 'template', user_id: 'public', accessToken: 'secret-key',
          template_params: { to_email: 'a@example.com', subject: 'Hello', message: 'code is 123456' },
        },
      }]);
      expect(readdirSync(folder)).toHaveLength(0);
    });

    it('sends emails asked for at the same moment one after another', async () => {
      await Promise.all([1, 2, 3].map((n) => mail.send(`p${n}@example.com`, 'Hello', 'Text')));
      expect(requests).toHaveLength(3);
      expect(times[1] - times[0]).toBeGreaterThan(1000);
      expect(times[2] - times[1]).toBeGreaterThan(1000);
    });

    it('refuses quickly when too many emails are waiting', async () => {
      const sends = Array.from({ length: 15 }, () => mail.send('a@example.com', 'Hello', 'Text'));
      const results = await Promise.allSettled(sends);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(10);
    }, 20_000);

    it('never logs the private key, the address or the code', async () => {
      const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      answers = [403];
      await expect(mail.send('a@example.com', 'Hello', 'code is 123456')).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(requests).toHaveLength(1);
      expect(JSON.stringify(log.mock.calls)).toContain('403');
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret-key|a@example|123456/);
      log.mockRestore();
    });
  });
});
