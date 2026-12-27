import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import axios from 'axios';

// Sends emails through the Brevo web API. SMTP is not used because
// free hosting plans block the SMTP ports.
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async sendOtp(email: string, code: string, validMinutes: number) {
    const apiKey = process.env.BREVO_API_KEY;
    const sender = process.env.EMAIL_FROM;

    if (!apiKey || !sender) {
      // On a developer's own computer the code is shown in the terminal instead.
      // A hosted server (NODE_ENV=production) never prints it.
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`Email is not set up. Development code for ${email}: ${code}`);
        return;
      }
      this.logger.error('BREVO_API_KEY or EMAIL_FROM is missing');
      throw new ServiceUnavailableException('We cannot send emails right now. Please try again later.');
    }

    try {
      await axios.post(
        `${process.env.BREVO_BASE_URL || 'https://api.brevo.com'}/v3/smtp/email`,
        {
          sender: { name: 'Shasroy Bazar', email: sender },
          to: [{ email }],
          subject: 'Your Shasroy Bazar verification code',
          textContent:
            `Your verification code is ${code}.\n\n` +
            `It works for ${validMinutes} minutes. Do not share it with anyone.\n` +
            'If you did not ask for this code, you can ignore this email.\n\nShasroy Bazar',
        },
        { headers: { 'api-key': apiKey }, timeout: 15000 },
      );
    } catch (error) {
      const reason = axios.isAxiosError(error)
        ? (error.response?.data?.message ?? error.message)
        : 'unknown error';
      this.logger.error(`Verification email was not sent: ${reason}`);
      throw new ServiceUnavailableException('We cannot send emails right now. Please try again later.');
    }
  }
}
