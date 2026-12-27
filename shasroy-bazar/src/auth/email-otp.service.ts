import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'node:crypto';

import { EmailOtp } from './entities/email-otp.entity.js';
import { EmailService } from './email.service.js';

// FR-01.1: verification code for registration, sent by email
@Injectable()
export class EmailOtpService {
  constructor(
    @InjectRepository(EmailOtp)
    private readonly otpRepository: Repository<EmailOtp>,
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
  ) {}

  private readonly validMinutes = Number(process.env.OTP_VALID_MINUTES ?? 5);
  private readonly resendSeconds = Number(process.env.OTP_RESEND_SECONDS ?? 60);
  private readonly maxAttempts = Number(process.env.OTP_MAX_ATTEMPTS ?? 5);
  private readonly maxSends = Number(process.env.OTP_MAX_SENDS ?? 5);
  private readonly blockMinutes = Number(process.env.OTP_BLOCK_MINUTES ?? 15);

  async sendCode(email: string) {
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const codeHash = await bcrypt.hash(code, 10);

    // Two clicks at the same time wait for each other on the locked row
    const problem = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(EmailOtp);
      await repository.createQueryBuilder().insert().values({ email }).orIgnore().execute();
      const otp = await repository.findOneOrFail({
        where: { email },
        lock: { mode: 'pessimistic_write' },
      });
      const now = Date.now();

      if (otp.blockedUntil && otp.blockedUntil.getTime() > now) {
        return this.blockedMessage(otp.blockedUntil);
      }

      // Start counting again after a block or a quiet period
      const quietSince = now - this.blockMinutes * 60000;
      if (otp.blockedUntil || (otp.lastSentAt && otp.lastSentAt.getTime() < quietSince)) {
        otp.blockedUntil = null;
        otp.sendCount = 0;
      }

      if (otp.lastSentAt) {
        const wait = Math.ceil((otp.lastSentAt.getTime() + this.resendSeconds * 1000 - now) / 1000);
        if (wait > 0) {
          return `Please wait ${wait} seconds before asking for another code`;
        }
      }

      if (otp.sendCount >= this.maxSends) {
        otp.blockedUntil = new Date(now + this.blockMinutes * 60000);
        otp.codeHash = null;
        await repository.save(otp);
        return this.blockedMessage(otp.blockedUntil);
      }

      // The new code replaces the old one, so only the latest code works
      otp.codeHash = codeHash;
      otp.expiresAt = new Date(now + this.validMinutes * 60000);
      otp.attempts = 0;
      otp.sendCount += 1;
      otp.lastSentAt = new Date(now);
      await repository.save(otp);
      return null;
    });

    if (problem) {
      throw new HttpException(problem, HttpStatus.TOO_MANY_REQUESTS);
    }

    try {
      await this.emailService.sendOtp(email, code, this.validMinutes);
    } catch (error) {
      // Nothing was sent, so let the applicant try again without waiting
      await this.otpRepository.update({ email, codeHash }, { codeHash: null, lastSentAt: null });
      throw error;
    }

    return {
      message: 'Verification code sent. Check your email.',
      validMinutes: this.validMinutes,
      resendAfterSeconds: this.resendSeconds,
    };
  }

  // Accepts the code once. Throws a clear message when it is wrong, old or blocked.
  async useCode(email: string, code: string) {
    const otp = await this.otpRepository.findOneBy({ email });

    if (otp?.blockedUntil && otp.blockedUntil > new Date()) {
      throw new HttpException(this.blockedMessage(otp.blockedUntil), HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!otp?.codeHash || !otp.expiresAt || otp.expiresAt < new Date()) {
      throw new BadRequestException('This code has expired. Please ask for a new one.');
    }

    // Count the attempt before checking it, so parallel guesses cannot pass the limit
    const counted = await this.otpRepository.increment(
      { emailOtpId: otp.emailOtpId, codeHash: otp.codeHash, attempts: LessThan(this.maxAttempts) },
      'attempts',
      1,
    );
    if (counted.affected !== 1) {
      throw new HttpException(
        'This code can no longer be used. Please ask for a new one.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const isCorrect = await bcrypt.compare(code, otp.codeHash);

    if (!isCorrect) {
      const current = await this.otpRepository.findOneBy({ emailOtpId: otp.emailOtpId });
      const left = this.maxAttempts - (current?.attempts ?? 0);
      if (left > 0) {
        throw new BadRequestException(`Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
      }
      const blockedUntil = new Date(Date.now() + this.blockMinutes * 60000);
      await this.otpRepository.update(
        { emailOtpId: otp.emailOtpId, codeHash: otp.codeHash },
        { blockedUntil, codeHash: null },
      );
      throw new HttpException(this.blockedMessage(blockedUntil), HttpStatus.TOO_MANY_REQUESTS);
    }

    // Deleting the row makes sure the same code cannot be used twice
    const used = await this.otpRepository.delete({ emailOtpId: otp.emailOtpId, codeHash: otp.codeHash });
    if (used.affected !== 1) {
      throw new BadRequestException('This code was already used. Please ask for a new one.');
    }
  }

  private blockedMessage(until: Date) {
    const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
    return `Too many tries. Please try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  }
}
