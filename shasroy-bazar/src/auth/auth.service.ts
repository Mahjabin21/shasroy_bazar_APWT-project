import { Injectable } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { RevokedToken } from './entities/revoked-token.entity.js';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';

import { User } from '../users/entities/user.entity.js';
import { Administrator } from '../administrator/entities/administrator.entity.js';

import { RegisterDto } from './dto/register.dto.js';
import { SendEmailOtpDto } from './dto/send-email-otp.dto.js';
import { EmailOtpService } from './email-otp.service.js';
import { LoginDto } from './dto/login.dto.js';
import { AdminLoginDto } from './dto/admin-login.dto.js';

import { Merchant } from '../merchants/entities/merchant.entity.js';
@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Administrator)
    private readonly administratorRepository: Repository<Administrator>,

    @InjectRepository(Merchant)
    private readonly merchantRepository: Repository<Merchant>,

    @InjectRepository(RevokedToken)
    private readonly revokedTokenRepository: Repository<RevokedToken>,

    private readonly jwtService: JwtService,

    private readonly emailOtpService: EmailOtpService,
  ) {}

  // FR-01: approved minimum age (SRE illustrative value 18, configurable)
  private readonly minimumAge = Number(process.env.MIN_USER_AGE ?? 18);
  // FR-05: failed login policy (SRE illustrative values, configurable)
  private readonly maxLoginAttempts = Number(process.env.LOGIN_MAX_ATTEMPTS ?? 5);
  private readonly lockMinutes = Number(process.env.LOGIN_LOCK_MINUTES ?? 15);

  // FR-05: check the PIN and apply the temporary lock after repeated failures
  private async checkPinWithLock(user: User, pin: string) {
    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      throw new UnauthorizedException(
        'Account temporarily locked after too many failed attempts. Try again later.',
      );
    }

    const isPinValid = await bcrypt.compare(pin, user.pinHash);

    if (!isPinValid) {
      user.failedLoginAttempts = (user.failedLoginAttempts ?? 0) + 1;
      if (user.failedLoginAttempts >= this.maxLoginAttempts) {
        user.lockedUntil = new Date(Date.now() + this.lockMinutes * 60 * 1000);
        user.failedLoginAttempts = 0;
      }
      await this.userRepository.save(user);
      throw new UnauthorizedException('Invalid mobile number or PIN');
    }

    if (user.failedLoginAttempts || user.lockedUntil) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      await this.userRepository.save(user);
    }
  }

  // FR-05: logout invalidates the presented token until it would expire
  async logout(rawToken: string) {
    const decoded: any = this.jwtService.decode(rawToken);
    const expiresAt = decoded?.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 24 * 60 * 60 * 1000);
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const existing = await this.revokedTokenRepository.findOneBy({ tokenHash });
    if (!existing) {
      await this.revokedTokenRepository.save(
        this.revokedTokenRepository.create({ tokenHash, expiresAt }),
      );
    }

    return {
      message: 'Logout successful. This token can no longer be used.',
    };
  }

  // The mobile number and the email can each belong to one account only
  private async checkNotRegistered(mobileNumber: string, email: string) {
    const existingUser = await this.userRepository.findOne({
      where: [{ mobileNumber }, { email }],
    });

    if (existingUser) {
      throw new ConflictException(
        existingUser.mobileNumber === mobileNumber
          ? 'Mobile number is already registered. Please log in.'
          : 'Email is already registered. Please log in.',
      );
    }
  }

  // FR-01.1: email a verification code to the applicant
  async sendRegisterCode(dto: SendEmailOtpDto) {
    await this.checkNotRegistered(dto.mobileNumber, dto.email);
    return this.emailOtpService.sendCode(dto.email);
  }

  // USER REGISTRATION
  async register(registerDto: RegisterDto) {

    await this.checkNotRegistered(registerDto.mobileNumber, registerDto.email);

    // FR-01: applicant must meet the minimum age
    const birthDate = new Date(registerDto.dateOfBirth);
    if (Number.isNaN(birthDate.getTime()) || birthDate > new Date()) {
      throw new BadRequestException('Invalid date of birth');
    }
    const minBirthDate = new Date();
    minBirthDate.setFullYear(minBirthDate.getFullYear() - this.minimumAge);
    if (birthDate > minBirthDate) {
      throw new BadRequestException(
        `Applicant must be at least ${this.minimumAge} years old`,
      );
    }

    // FR-01.1: the last check, so a mistake above does not waste the code
    await this.emailOtpService.useCode(registerDto.email, registerDto.emailOtp);

    // Hash the PIN before saving it
    const pinHash = await bcrypt.hash(registerDto.pin, 10);

    // Create the new user
    const user = this.userRepository.create({
      fullName: registerDto.fullName,
      mobileNumber: registerDto.mobileNumber,
      email: registerDto.email,
      dateOfBirth: registerDto.dateOfBirth,
      pinHash: pinHash,
      termsConsent: registerDto.termsConsent,
    });

    // Save the user to the database
    // (two requests at the same moment: the database lets only one through)
    const savedUser = await this.userRepository.save(user).catch((error) => {
      if (error?.code === '23505') {
        throw new ConflictException('Mobile number or email is already registered. Please log in.');
      }
      throw error;
    });

    // Never return the PIN or PIN hash
    return {
      message: 'User registered successfully',
      userId: savedUser.userId,
      fullName: savedUser.fullName,
      mobileNumber: savedUser.mobileNumber,
      email: savedUser.email,
    };
  }

  // USER LOGIN
  async login(loginDto: LoginDto) {

    // Find the user using the mobile number
    const user = await this.userRepository.findOne({
      where: {
        mobileNumber: loginDto.mobileNumber,
      },
    });

    // Check whether the user exists
    if (!user) {
      throw new UnauthorizedException(
        'Invalid mobile number or PIN',
      );
    }
    // Check whether the user account is active
    if (user.accountStatus !== 'active') {
    throw new UnauthorizedException(
         'User account is inactive',
    );
   }

    // Compare entered PIN with stored hashed PIN (with FR-05 lockout)
    await this.checkPinWithLock(user, loginDto.pin);

    // Information stored inside the User JWT token
    const payload = {
      sub: user.userId,
      mobileNumber: user.mobileNumber,
      role: 'user',
      accountType: 'user',
    };

    // Generate JWT token
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      message: 'Login successful',
      accessToken,
    };
  }


  
// MERCHANT LOGIN
async merchantLogin(loginDto: LoginDto) {

  // Find the user using the mobile number
  const user = await this.userRepository.findOne({
    where: {
      mobileNumber: loginDto.mobileNumber,
    },
  });

  // Check whether the user exists
  if (!user) {
    throw new UnauthorizedException(
      'Invalid mobile number or PIN',
    );
  }

  // Check whether the linked User account is active
  if (user.accountStatus !== 'active') {
    throw new UnauthorizedException(
      'User account is inactive',
    );
  }

  // Verify the PIN (with FR-05 lockout)
  await this.checkPinWithLock(user, loginDto.pin);

  // Find the merchant linked to this user
  const merchant = await this.merchantRepository.findOne({
    where: {
      user: {
        userId: user.userId,
      },
    },
  });

  // Check whether merchant registration exists
  if (!merchant) {
    throw new UnauthorizedException(
      'Merchant account not found',
    );
  }

  // Check merchant approval status
  if (merchant.status !== 'approved') {
    throw new UnauthorizedException(
      `Merchant account is ${merchant.status}`,
    );
  }

  // Create Merchant JWT payload
  const payload = {
    sub: user.userId,
    merchantId: merchant.merchantId,
    role: 'merchant',
    accountType: 'merchant',
  };

  // Generate JWT token
  const accessToken = await this.jwtService.signAsync(payload);

  return {
    message: 'Merchant login successful',
    accessToken,
    merchant: {
      merchantId: merchant.merchantId,
      businessName: merchant.businessName,
      businessCategory: merchant.businessCategory,
    },
  };
}


  // ADMINISTRATOR LOGIN
  async adminLogin(adminLoginDto: AdminLoginDto) {

    // Find administrator using email
    const administrator = await this.administratorRepository.findOne({
      where: {
        email: adminLoginDto.email,
      },
    });

    // Check whether administrator exists
    if (!administrator) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    // Check administrator account status
    if (administrator.adminStatus !== 'active') {
      throw new UnauthorizedException(
        'Administrator account is inactive',
      );
    }

    // Compare entered password with stored password hash
    const isPasswordValid = await bcrypt.compare(
      adminLoginDto.password,
      administrator.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    // Information stored inside the Administrator JWT token
    const payload = {
      sub: administrator.adminId,
      role: 'admin',
      email: administrator.email,
      accountType: 'administrator',
    };

    // Generate JWT token
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      message: 'Administrator login successful',
      accessToken,
    };
  }
}
