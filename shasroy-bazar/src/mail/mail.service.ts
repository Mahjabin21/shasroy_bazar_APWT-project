import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const SETTINGS = ['EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY'];
const EMAIL_GAP = 1100;
const MAX_WAIT = 10_000;

// Sends email through the EmailJS web API. SMTP is not used, because free hosting blocks the SMTP ports.
// On a developer laptop without the EmailJS settings, the email is saved in the dev-mails folder instead,
// because one-time codes must never appear in the logs (FR-01.1).
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private nextTurn = 0;

  constructor(private readonly config: ConfigService) {}

  async send(to: string, subject: string, text: string) {
    const missing = SETTINGS.filter((name) => !this.config.get<string>(name));

    try {
      if (missing.length === 0) {
        await this.sendByEmailJs(to, subject, text);
      } else if (this.config.get('NODE_ENV') !== 'production') {
        await this.saveToFolder(to, subject, text);
        this.logger.log(`Email saved in the dev-mails folder. To send real emails, fill in .env: ${missing.join(', ')}`);
      } else {
        throw new Error(`missing ${missing.join(', ')}`);
      }
    } catch (error) {
      // Only the status is logged. The full error holds the private key, the address and the code
      const reason = axios.isAxiosError(error) ? (error.response?.status ?? error.code) : (error as Error).message;
      this.logger.error(`Email could not be sent: ${reason}`);
      throw new ServiceUnavailableException('We could not send the email right now. Please try again in a few minutes.');
    }
  }

  private async sendByEmailJs(to: string, subject: string, text: string) {
    const url = `${this.config.get('EMAILJS_BASE_URL') || 'https://api.emailjs.com'}/api/v1.0/email/send`;
    const body = {
      service_id: this.config.get<string>('EMAILJS_SERVICE_ID'),
      template_id: this.config.get<string>('EMAILJS_TEMPLATE_ID'),
      user_id: this.config.get<string>('EMAILJS_PUBLIC_KEY'),
      accessToken: this.config.get<string>('EMAILJS_PRIVATE_KEY'),
      template_params: { to_email: to, subject, message: text },
    };
    await this.waitForTurn();
    await axios.post(url, body, { timeout: 15000 });
  }

  // EmailJS takes one request a second, so emails asked for at the same moment go one after another
  private async waitForTurn() {
    const wait = Math.max(0, this.nextTurn - Date.now());
    if (wait > MAX_WAIT) throw new Error('too many emails are waiting');
    this.nextTurn = Date.now() + wait + EMAIL_GAP;
    await setTimeout(wait);
  }

  private async saveToFolder(to: string, subject: string, text: string) {
    const folder = this.config.get<string>('MAIL_OUTBOX_DIR') || 'dev-mails';
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, `${Date.now()}-${randomUUID()}.txt`), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  }
}
