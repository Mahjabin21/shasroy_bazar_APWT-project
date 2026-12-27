import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Sends email through the Brevo web API. SMTP is not used, because free hosting blocks the SMTP ports.
// On a developer laptop without a Brevo key, the email is saved in the dev-mails folder instead,
// because one-time codes must never appear in the logs (FR-01.1).
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(to: string, subject: string, text: string) {
    const apiKey = this.config.get<string>('BREVO_API_KEY');
    const sender = this.config.get<string>('EMAIL_FROM');

    try {
      if (apiKey && sender) {
        await this.sendByBrevo(apiKey, sender, to, subject, text);
      } else if (this.config.get('NODE_ENV') !== 'production') {
        await this.saveToFolder(to, subject, text);
      } else {
        throw new Error('BREVO_API_KEY or EMAIL_FROM is missing');
      }
    } catch (error) {
      // Only the status is logged. The full error holds the API key, the address and the code
      const reason = axios.isAxiosError(error) ? (error.response?.status ?? error.code) : (error as Error).message;
      this.logger.error(`Email could not be sent: ${reason}`);
      throw new ServiceUnavailableException('We could not send the email right now. Please try again in a few minutes.');
    }
  }

  private async sendByBrevo(apiKey: string, sender: string, to: string, subject: string, text: string) {
    await axios.post(
      `${this.config.get('BREVO_BASE_URL') || 'https://api.brevo.com'}/v3/smtp/email`,
      {
        sender: { name: 'Shasroy Bazar', email: sender },
        to: [{ email: to }],
        subject,
        textContent: text,
      },
      { headers: { 'api-key': apiKey }, timeout: 15000 },
    );
  }

  private async saveToFolder(to: string, subject: string, text: string) {
    const folder = this.config.get<string>('MAIL_OUTBOX_DIR') || 'dev-mails';
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, `${Date.now()}-${randomUUID()}.txt`), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
    this.logger.log(`No Brevo key: email saved in the "${folder}" folder`);
  }
}
