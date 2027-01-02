import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Raw, Repository } from 'typeorm';
import { NotificationService } from '../notification/notification.service.js';
import { EkycVerification } from './entities/ekyc-verification.entity.js';
import { User } from '../users/entities/user.entity.js';
import { SubmitEkycDto } from './dto/submit-ekyc.dto.js';

@Injectable()
export class EkycService {
  constructor(
    @InjectRepository(EkycVerification)
    private readonly ekycRepository: Repository<EkycVerification>,
    private readonly notificationService: NotificationService,
  ) {}

  // Submit eKYC information
  async submitEkyc(userId: number, submitEkycDto: SubmitEkycDto) {
    const ekyc = await this.ekycRepository.manager
      .transaction((manager) => this.saveEkyc(manager, userId, submitEkycDto))
      .catch((error) => {
        // another account sent the same NID a moment earlier
        if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505') {
          throw new ConflictException(
            'This NID is already associated with another account',
          );
        }
        throw error;
      });

    await this.notificationService.notifyAdmins(
      'NEW_EKYC_SUBMISSION',
      'New eKYC submission',
      `User ${userId} submitted an eKYC verification request (ID: ${ekyc.ekycId}).`,
    );

    return {
      message: 'eKYC submitted successfully and is pending verification',
      ekycStatus: ekyc.verificationStatus,
    };
  }

  // The checks and both saves happen together: either all succeed or nothing changes
  private async saveEkyc(
    manager: EntityManager,
    userId: number,
    submitEkycDto: SubmitEkycDto,
  ) {
    // The row stays locked, so two requests of one user are handled one after the other
    const user = await manager.findOne(User, {
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check whether this user already submitted eKYC
    const existingEkyc = await manager.findOne(EkycVerification, {
      where: {
        user: { userId },
      },
    });

    // FR-02: a rejected application may be corrected and resubmitted;
    // pending or verified applications cannot be submitted again
    if (existingEkyc && existingEkyc.verificationStatus !== 'rejected') {
      throw new ConflictException(
        'eKYC has already been submitted for this user',
      );
    }

    // FR-04: check for duplicate NID. A 17 digit NID is the birth year and then the
    // 13 digit NID of the same person, so only the last 13 digits are compared
    const duplicateNid = await manager.findOne(EkycVerification, {
      where: {
        nidNumber: Raw((column) => `right(${column}, 13) = :nid`, {
          nid: submitEkycDto.nidNumber.slice(-13),
        }),
      },
    });

    if (duplicateNid && duplicateNid.ekycId !== existingEkyc?.ekycId) {
      throw new ConflictException(
        'This NID is already associated with another account',
      );
    }

    const ekyc = existingEkyc ?? manager.create(EkycVerification);
    Object.assign(ekyc, {
      nidNumber: submitEkycDto.nidNumber,
      nidFrontUrl: submitEkycDto.nidFrontUrl,
      nidBackUrl: submitEkycDto.nidBackUrl,
      selfieUrl: submitEkycDto.selfieUrl,
      consentTimestamp: new Date(),
      verificationStatus: 'pending',
      decisionTimestamp: null,
      user,
    });

    await manager.save(ekyc);

    // Update the user's eKYC status
    user.ekycStatus = 'pending';
    await manager.save(user);

    return ekyc;
  }

  // Get eKYC verification status
  async getVerificationStatus(userId: number) {
    const ekyc = await this.ekycRepository.findOne({
      where: {
        user: { userId },
      },
    });

    if (!ekyc) {
      throw new NotFoundException('No eKYC submission found for this user');
    }

    return {
      userId,
      verificationStatus: ekyc.verificationStatus,
    };
  }
}
