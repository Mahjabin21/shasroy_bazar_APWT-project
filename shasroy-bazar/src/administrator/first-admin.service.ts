import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { isEmail } from 'class-validator';
import { Repository } from 'typeorm';

import { Administrator } from './entities/administrator.entity.js';

// A new hosted database has no administrator, and the demo account must not be used there.
// When FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD are set, the first one is made at the start.
// It never changes an account that is already there
@Injectable()
export class FirstAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FirstAdminService.name);

  constructor(
    @InjectRepository(Administrator)
    private readonly administratorRepository: Repository<Administrator>,
  ) {}

  async onApplicationBootstrap() {
    const email = process.env.FIRST_ADMIN_EMAIL?.trim();
    const password = process.env.FIRST_ADMIN_PASSWORD;

    if (!email && !password) {
      return;
    }

    if ((await this.administratorRepository.count()) > 0) {
      this.logger.log('An administrator already exists. You can delete FIRST_ADMIN_PASSWORD now.');
      return;
    }

    if (!isEmail(email)) {
      throw new Error('FIRST_ADMIN_EMAIL must be an email address');
    }
    // Bcrypt reads only the first 72 bytes
    if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
      throw new Error('FIRST_ADMIN_PASSWORD must have 12 to 72 characters');
    }

    await this.administratorRepository.save({
      fullName: 'System Admin',
      email: email,
      passwordHash: await bcrypt.hash(password, 12),
      roleTier: 'super',
      adminStatus: 'active',
    });
    this.logger.log('First administrator made. Delete FIRST_ADMIN_PASSWORD from the settings now.');
  }
}
