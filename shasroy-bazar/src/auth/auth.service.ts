import { Injectable } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { RevokedToken } from './entities/revoked-token.entity.js';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';

import { User } from '../users/entities/user.entity.js';
import { Administrator } from '../administrator/entities/administrator.entity.js';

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
  ) {}

  // FR-05: failed login policy (SRE illustrative values, configurable)
  private readonly maxLoginAttempts = Number(process.env.LOGIN_MAX_ATTEMPTS ?? 5);
  private readonly lockMinutes = Number(process.env.LOGIN_LOCK_MINUTES ?? 15);

  // FR-05: check the PIN and apply the temporary lock after repeated failures.
  // Customer and store logins are counted separately. The error is returned, so the caller can save first.
  private async checkPinWithLock(
    account: User | Merchant,
    pin: string,
    save: () => Promise<unknown>,
  ): Promise<UnauthorizedException | null> {
    if (account.lockedUntil && new Date(account.lockedUntil) > new Date()) {
      return new UnauthorizedException(
        'Account temporarily locked after too many failed attempts. Try again later.',
      );
    }

    const isPinValid = await bcrypt.compare(pin, account.pinHash ?? '');

    if (!isPinValid) {
      account.failedLoginAttempts = (account.failedLoginAttempts ?? 0) + 1;
      if (account.failedLoginAttempts >= this.maxLoginAttempts) {
        account.lockedUntil = new Date(Date.now() + this.lockMinutes * 60 * 1000);
        account.failedLoginAttempts = 0;
      }
      await save();
      return new UnauthorizedException('Invalid mobile number or PIN');
    }

    if (account.failedLoginAttempts || account.lockedUntil) {
      account.failedLoginAttempts = 0;
      account.lockedUntil = null;
      await save();
    }
    return null;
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
    const pinError = await this.checkPinWithLock(user, loginDto.pin, () => this.userRepository.save(user));
    if (pinError) {
      throw pinError;
    }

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
// The store has its own number and PIN. The customer number does not work here.
async merchantLogin(loginDto: LoginDto) {

  // A wrong try must be saved, so the error is returned from the transaction and thrown afterwards.
  // The row stays locked, so many guesses sent at once are counted one by one.
  const result = await this.merchantRepository.manager.transaction(async (manager) => {
    const store = await manager
      .createQueryBuilder(Merchant, 'm')
      .addSelect(['m.pinHash', 'm.failedLoginAttempts', 'm.lockedUntil'])
      .where('m.contactPhone = :phone AND m.pinHash IS NOT NULL', { phone: loginDto.mobileNumber })
      .setLock('pessimistic_write')
      .getOne();

    if (!store) {
      return new UnauthorizedException('Invalid mobile number or PIN');
    }

    const pinError = await this.checkPinWithLock(store, loginDto.pin, () => manager.save(store));
    return pinError ?? manager.findOneOrFail(Merchant, { where: { merchantId: store.merchantId }, relations: { user: true } });
  });

  if (result instanceof UnauthorizedException) {
    throw result;
  }

  const merchant = result;
  const user = merchant.user;

  // Check whether the linked User account is active
  if (user.accountStatus !== 'active') {
    throw new UnauthorizedException(
      'User account is inactive',
    );
  }

  // Check merchant approval status
  if (merchant.status !== 'approved') {
    throw new UnauthorizedException(
      (merchant.status === 'pending')
        ? 'Your store is waiting for admin approval'
        : `Your store is ${merchant.status}. Log in as a customer and open Become a Merchant to see why`,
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
