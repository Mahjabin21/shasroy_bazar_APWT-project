import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as bcrypt from 'bcrypt';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { DataSource, EntityManager, LessThan, MoreThan, QueryFailedError } from 'typeorm';

import { lockPhone } from '../common/phone-lock.js';
import { MailService } from '../mail/mail.service.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { User } from '../users/entities/user.entity.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResendCodeDto, VerifyRegistrationDto } from './dto/verify-registration.dto.js';
import { PendingRegistration } from './entities/pending-registration.entity.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// FR-01 and FR-01.1: an account is created only after the applicant proves the email is theirs
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  private readonly secret: string;
  private readonly minimumAge: number;
  private readonly codeLength: number;
  private readonly validMs: number;
  private readonly resendMs: number;
  private readonly maxAttempts: number;
  private readonly blockMs: number;
  private readonly maxResends: number;
  private readonly maxCodesPerHour: number;

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
    config: ConfigService,
  ) {
    const setting = (name: string, fallback: number) => Number(config.get(name) || fallback);

    this.secret = config.getOrThrow<string>('JWT_SECRET');
    this.minimumAge = setting('MIN_USER_AGE', 18);
    this.codeLength = setting('OTP_LENGTH', 6);
    this.validMs = setting('OTP_VALID_MINUTES', 2) * MINUTE;
    this.resendMs = setting('OTP_RESEND_SECONDS', 60) * 1000;
    this.maxAttempts = setting('OTP_MAX_ATTEMPTS', 5);
    this.blockMs = setting('OTP_BLOCK_MINUTES', 15) * MINUTE;
    this.maxResends = setting('OTP_MAX_RESENDS', 3);
    this.maxCodesPerHour = setting('OTP_MAX_PER_HOUR', 5);
  }

  // Step 1: check the form, keep it aside and email a code. No account exists yet.
  async start(dto: RegisterDto) {
    this.checkAge(dto.dateOfBirth);
    await this.checkNotRegistered(this.dataSource.manager, dto.mobileNumber, dto.email);

    const pinHash = await bcrypt.hash(dto.pin, 10);
    const registrationId = randomUUID();
    const code = this.newCode();

    await this.dataSource.transaction(async (manager) => {
      await this.checkEmailLimits(manager, dto.email);

      const now = Date.now();
      await manager.insert(PendingRegistration, {
        registrationId,
        fullName: dto.fullName,
        mobileNumber: dto.mobileNumber,
        email: dto.email,
        dateOfBirth: dto.dateOfBirth,
        pinHash,
        codeHash: this.hashCode(registrationId, code),
        codeExpiresAt: new Date(now + this.validMs),
        codeSentAt: new Date(now),
        createdAt: new Date(now),
      });
    });

    try {
      await this.sendCode(dto.email, code);
    } catch (error) {
      await this.dataSource.manager.delete(PendingRegistration, { registrationId });
      throw error;
    }

    this.logger.log(`Registration ${registrationId}: code sent`);
    return this.codeSentReply(registrationId, dto.email);
  }

  // Step 2: the right code creates the account
  async verify(dto: VerifyRegistrationDto) {
    // A wrong try must be saved, so it is returned from the transaction and thrown afterwards
    const result = await this.dataSource
      .transaction((manager) => this.checkCode(manager, dto))
      .catch((error) => {
        // another registration took the mobile number or email a moment earlier
        if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505') {
          return new ConflictException('Mobile number or email is already registered');
        }
        throw error;
      });

    if (result instanceof HttpException) {
      this.logger.warn(`Registration ${dto.registrationId}: verification failed (${result.getStatus()})`);
      throw result;
    }

    this.logger.log(`Registration ${dto.registrationId}: verified, user ${result.userId} created`);
    return {
      message: 'User registered successfully',
      userId: result.userId,
      fullName: result.fullName,
      mobileNumber: result.mobileNumber,
    };
  }

  // Send a new code. The old one stops working.
  async resend(dto: ResendCodeDto) {
    const code = this.newCode();

    const email = await this.dataSource.transaction(async (manager) => {
      const pending = await this.findForUpdate(manager, dto.registrationId);
      this.checkNotBlocked(pending);

      if (pending.codesSent > this.maxResends) {
        throw this.tooMany('You have asked for too many codes. Please start the registration again later.');
      }
      await this.checkEmailLimits(manager, pending.email);

      pending.codeHash = this.hashCode(pending.registrationId, code);
      pending.codeSentAt = new Date();
      pending.codeExpiresAt = new Date(Date.now() + this.validMs);
      pending.codesSent += 1;
      await manager.save(pending);
      return pending.email;
    });

    await this.sendCode(email, code);
    this.logger.log(`Registration ${dto.registrationId}: new code sent`);
    return this.codeSentReply(dto.registrationId, email);
  }

  // Personal details of people who never finished are not kept
  @Cron(CronExpression.EVERY_10_MINUTES)
  async deleteOldRegistrations() {
    await this.dataSource.manager.delete(PendingRegistration, { createdAt: LessThan(new Date(Date.now() - HOUR)) });
  }

  private async checkCode(manager: EntityManager, dto: VerifyRegistrationDto): Promise<User | HttpException> {
    const pending = await this.findForUpdate(manager, dto.registrationId);
    this.checkNotBlocked(pending);

    if (!pending.codeHash || pending.codeExpiresAt < new Date()) {
      return new BadRequestException('This code has expired. Please ask for a new one.');
    }

    if (!this.isSameCode(pending, dto.code)) {
      pending.failedAttempts += 1;
      const left = this.maxAttempts - pending.failedAttempts;

      if (left <= 0) {
        pending.failedAttempts = 0;
        pending.codeHash = null;
        pending.blockedUntil = new Date(Date.now() + this.blockMs);
        await manager.save(pending);
        return this.blockedError(pending.blockedUntil);
      }

      await manager.save(pending);
      return new BadRequestException(`Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
    }

    await lockPhone(manager, pending.mobileNumber);
    await this.checkNotRegistered(manager, pending.mobileNumber, pending.email);

    const user = await manager.save(
      manager.create(User, {
        fullName: pending.fullName,
        mobileNumber: pending.mobileNumber,
        email: pending.email,
        emailVerifiedAt: new Date(),
        dateOfBirth: pending.dateOfBirth as unknown as Date,
        pinHash: pending.pinHash,
        termsConsent: true, // the form is refused without it
        registrationStatus: 'registered',
      }),
    );

    // a used code cannot be used again
    await manager.delete(PendingRegistration, { registrationId: pending.registrationId });
    return user;
  }

  // The row stays locked until the transaction ends, so many guesses sent at once are counted one by one
  private async findForUpdate(manager: EntityManager, registrationId: string) {
    const pending = await manager.findOne(PendingRegistration, {
      where: { registrationId, createdAt: MoreThan(new Date(Date.now() - HOUR)) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!pending) {
      throw new NotFoundException('This registration was not found or is too old. Please start again.');
    }
    return pending;
  }

  // Stops anyone from filling a stranger's inbox with codes
  private async checkEmailLimits(manager: EntityManager, email: string) {
    // two requests for the same email wait for each other here
    await manager.query('select pg_advisory_xact_lock(hashtext($1))', [email]);

    const recent = await manager.find(PendingRegistration, {
      where: { email, createdAt: MoreThan(new Date(Date.now() - HOUR)) },
      select: { registrationId: true, codeSentAt: true, codesSent: true, blockedUntil: true },
    });

    // a new registration does not lift the block after too many wrong codes
    recent.forEach((r) => this.checkNotBlocked(r));

    const lastSent = Math.max(0, ...recent.map((r) => r.codeSentAt.getTime()));
    const wait = Math.ceil((lastSent + this.resendMs - Date.now()) / 1000);
    if (wait > 0) {
      throw this.tooMany(`Please wait ${wait} seconds before asking for another code.`);
    }

    const sent = recent.reduce((total, r) => total + r.codesSent, 0);
    if (sent >= this.maxCodesPerHour) {
      throw this.tooMany('Too many codes were sent to this email. Please try again in an hour.');
    }
  }

  private async checkNotRegistered(manager: EntityManager, mobileNumber: string, email: string) {
    // a store number is a separate login, so it cannot become a customer number
    if ((await manager.existsBy(User, { mobileNumber })) || (await manager.existsBy(Merchant, { contactPhone: mobileNumber }))) {
      throw new ConflictException('Mobile number is already registered');
    }
    if (await manager.existsBy(User, { email })) {
      throw new ConflictException('Email is already registered');
    }
  }

  private checkAge(dateOfBirth: string) {
    const birthDate = new Date(dateOfBirth);
    if (Number.isNaN(birthDate.getTime()) || birthDate > new Date()) {
      throw new BadRequestException('Invalid date of birth');
    }
    const latest = new Date();
    latest.setFullYear(latest.getFullYear() - this.minimumAge);
    if (birthDate > latest) {
      throw new BadRequestException(`Applicant must be at least ${this.minimumAge} years old`);
    }
  }

  private checkNotBlocked(pending: PendingRegistration) {
    if (pending.blockedUntil && pending.blockedUntil > new Date()) {
      throw this.blockedError(pending.blockedUntil);
    }
  }

  private blockedError(until: Date) {
    const minutes = Math.ceil((until.getTime() - Date.now()) / MINUTE);
    return this.tooMany(`Too many wrong codes. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
  }

  private tooMany(message: string) {
    return new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
  }

  private newCode() {
    return randomInt(0, 10 ** this.codeLength).toString().padStart(this.codeLength, '0');
  }

  // A 6-digit code is easy to guess from a plain hash, so the hash also needs the server's secret
  private hashCode(registrationId: string, code: string) {
    return createHmac('sha256', this.secret).update(`${registrationId}:${code}`).digest('hex');
  }

  private isSameCode(pending: PendingRegistration, code: string) {
    const expected = Buffer.from(pending.codeHash ?? '', 'hex');
    const given = Buffer.from(this.hashCode(pending.registrationId, code), 'hex');
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  // The applicant's name is left out on purpose: anyone could type a spam message into the name field
  private sendCode(email: string, code: string) {
    const minutes = this.validMs / MINUTE;
    return this.mailService.send(
      email,
      'Your Shasroy Bazar code',
      `Your Shasroy Bazar registration code is ${code}.\n\n` +
        `It works for ${minutes} minutes. Do not share it with anyone.\n` +
        'If you did not ask for this code, you can ignore this email.',
    );
  }

  private codeSentReply(registrationId: string, email: string) {
    const [name, domain] = email.split('@');
    return {
      message: 'We sent a code to your email. Enter it to finish your registration.',
      registrationId,
      email: `${name.slice(0, 2)}***@${domain}`,
      codeLength: this.codeLength,
      expiresInSeconds: this.validMs / 1000,
      resendInSeconds: this.resendMs / 1000,
    };
  }
}
