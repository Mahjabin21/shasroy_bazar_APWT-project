import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, LessThan, MoreThan } from 'typeorm';

import { hashCode, isSameHash, newCode } from '../common/one-time-code.js';
import { lockPhone } from '../common/phone-lock.js';
import { easyPinError, isEasyPin } from '../common/pin-rules.js';
import { MailService } from '../mail/mail.service.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { User } from '../users/entities/user.entity.js';
import { ForgotPinDto, ResetPinDto } from './dto/pin-reset.dto.js';
import { PinReset } from './entities/pin-reset.entity.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

type Account = { user: User; merchant: Merchant | null };

// FR-05: a person who forgot the PIN chooses a new one with a code from their email.
// The answers never tell whether a number has an account.
@Injectable()
export class PinResetService {
  private readonly logger = new Logger(PinResetService.name);

  private readonly secret: string;
  private readonly codeLength: number;
  private readonly validMs: number;
  private readonly resendMs: number;
  private readonly maxAttempts: number;
  private readonly maxCodesPerHour: number;

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
    config: ConfigService,
  ) {
    const setting = (name: string, fallback: number) => Number(config.get(name) || fallback);

    this.secret = config.getOrThrow<string>('JWT_SECRET');
    this.codeLength = setting('OTP_LENGTH', 6);
    this.validMs = setting('OTP_VALID_MINUTES', 2) * MINUTE;
    this.resendMs = setting('OTP_RESEND_SECONDS', 60) * 1000;
    this.maxAttempts = setting('OTP_MAX_ATTEMPTS', 5);
    this.maxCodesPerHour = setting('PIN_RESETS_PER_HOUR', 3);
  }

  // Step 1: email a code
  async start({ loginType, mobileNumber }: ForgotPinDto) {
    const resetId = randomUUID();
    const code = newCode(this.codeLength);

    const account = await this.dataSource.transaction(async (manager) => {
      // two requests for one number wait for each other
      await lockPhone(manager, mobileNumber);
      await this.checkLimits(manager, loginType, mobileNumber);

      // only the newest code works
      await manager.update(PinReset, { loginType, mobileNumber }, { codeHash: null });

      const now = Date.now();
      await manager.insert(PinReset, {
        resetId,
        loginType,
        mobileNumber,
        codeHash: hashCode(this.secret, resetId, code),
        codeExpiresAt: new Date(now + this.validMs),
        createdAt: new Date(now),
      });
      return this.findAccount(manager, loginType, mobileNumber);
    });

    // Not awaited: a slower answer would tell that the number has an account
    if (account) {
      const name = (loginType === 'merchant') ? 'merchant PIN' : 'PIN';
      this.sendInBackground(
        account.user.email!,
        `Your Shasroy Bazar ${name} code`,
        `Your Shasroy Bazar code is ${code}. Use it to choose a new ${name}.\n\n` +
          `It works for ${this.validMs / MINUTE} minutes. Do not share it with anyone.\n` +
          'If you did not ask for this code, you can ignore this email. Your PIN stays the same.',
      );
    }

    return {
      message: 'If this number has an account with an email, we sent a code to that email.',
      resetId,
      codeLength: this.codeLength,
      expiresInSeconds: this.validMs / 1000,
      resendInSeconds: this.resendMs / 1000,
    };
  }

  // Step 2: the right code sets the new PIN, removes the login block and ends every open login
  async finish(dto: ResetPinDto) {
    // A wrong try must be saved, so it is returned from the transaction and thrown afterwards
    const result = await this.dataSource.transaction((manager) => this.changePin(manager, dto));

    if (result instanceof HttpException) {
      this.logger.warn(`PIN reset ${dto.resetId}: failed (${result.getStatus()})`);
      throw result;
    }

    this.logger.log(`PIN reset ${dto.resetId}: done`);
    const name = (result.merchant) ? 'merchant PIN' : 'PIN';
    this.sendInBackground(
      result.user.email!,
      `Your Shasroy Bazar ${name} was changed`,
      `Your ${name} was changed just now, and every open login of this account was ended.\n\n` +
        'If this was not you, someone can read your email. Change your email password and contact support.',
    );
    return { message: `Your ${name} was changed. You can log in with it now.` };
  }

  // Phone numbers of old requests are not kept
  @Cron(CronExpression.EVERY_10_MINUTES)
  async deleteOldRequests() {
    await this.dataSource.manager.delete(PinReset, { createdAt: LessThan(new Date(Date.now() - HOUR)) });
  }

  private async changePin(manager: EntityManager, dto: ResetPinDto): Promise<Account | HttpException> {
    // The row stays locked, so many guesses sent at once are counted one by one
    const reset = await manager.findOne(PinReset, {
      where: { resetId: dto.resetId, createdAt: MoreThan(new Date(Date.now() - HOUR)) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!reset) {
      return new NotFoundException('This request was not found or is too old. Please start again.');
    }
    if (!reset.codeHash || reset.codeExpiresAt < new Date()) {
      return new BadRequestException('This code no longer works. Please ask for a new one.');
    }

    const isRight = isSameHash(reset.codeHash, hashCode(this.secret, reset.resetId, dto.code));
    const account = await this.findAccount(manager, reset.loginType, reset.mobileNumber);

    // a right guess for a number without an account is answered like a wrong code
    if (!isRight || !account) {
      reset.failedAttempts += 1;
      const left = this.maxAttempts - reset.failedAttempts;
      if (left <= 0) {
        reset.codeHash = null;
      }
      await manager.save(reset);
      return new BadRequestException(
        (left <= 0)
          ? 'Too many wrong codes. Please ask for a new one.'
          : `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
      );
    }

    // checked after the code, so that nobody can find out someone's date of birth here
    const numbers = [account.user.mobileNumber, account.merchant?.contactPhone ?? ''];
    if (isEasyPin(dto.pin, { numbers, dateOfBirth: account.user.dateOfBirth })) {
      return easyPinError();
    }
    if (await this.isPinOfOtherAccount(manager, account, dto.pin)) {
      return new BadRequestException('Your customer PIN and merchant PIN must be different');
    }

    const change = {
      pinHash: await bcrypt.hash(dto.pin, 10),
      pinChangedAt: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
    if (account.merchant) {
      await manager.update(Merchant, account.merchant.merchantId, change);
    } else {
      await manager.update(User, account.user.userId, change);
    }

    // a used code cannot be used again
    reset.codeHash = null;
    await manager.save(reset);
    return account;
  }

  // Only active accounts with a confirmed email
  private async findAccount(manager: EntityManager, loginType: 'user' | 'merchant', mobileNumber: string): Promise<Account | null> {
    let merchant: Merchant | null = null;
    let user: User | null;

    if (loginType === 'merchant') {
      merchant = await manager
        .createQueryBuilder(Merchant, 'm')
        .innerJoinAndSelect('m.user', 'u')
        .where('m.contactPhone = :mobileNumber AND m.pinHash IS NOT NULL', { mobileNumber })
        .getOne();
      user = merchant?.user ?? null;
    } else {
      user = await manager.findOneBy(User, { mobileNumber });
    }

    if (!user || user.accountStatus !== 'active' || !user.email || !user.emailVerifiedAt) {
      return null;
    }
    return { user, merchant };
  }

  private async isPinOfOtherAccount(manager: EntityManager, account: Account, pin: string) {
    let otherHash: string | null | undefined = account.user.pinHash;
    if (!account.merchant) {
      const store = await manager.findOne(Merchant, { where: { user: { userId: account.user.userId } }, select: { merchantId: true, pinHash: true } });
      otherHash = store?.pinHash;
    }
    return Boolean(otherHash) && bcrypt.compare(pin, otherHash!);
  }

  // The same for every number, with or without an account
  private async checkLimits(manager: EntityManager, loginType: 'user' | 'merchant', mobileNumber: string) {
    const recent = await manager.find(PinReset, {
      where: { loginType, mobileNumber, createdAt: MoreThan(new Date(Date.now() - HOUR)) },
      select: { resetId: true, createdAt: true },
    });

    const last = Math.max(0, ...recent.map((r) => r.createdAt.getTime()));
    const wait = Math.ceil((last + this.resendMs - Date.now()) / 1000);
    if (wait > 0) {
      throw this.tooMany(`Please wait ${wait} seconds before asking for another code.`);
    }
    if (recent.length >= this.maxCodesPerHour) {
      throw this.tooMany('Too many codes were asked for this number. Please try again in an hour.');
    }
  }

  private tooMany(message: string) {
    return new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
  }

  // MailService logs the reason of a failure without the address or the code
  private sendInBackground(to: string, subject: string, text: string) {
    this.mailService.send(to, subject, text).catch(() => this.logger.warn('A PIN email was not sent'));
  }
}
