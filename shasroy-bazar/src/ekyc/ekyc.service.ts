import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationService } from '../notification/notification.service.js';
import { EkycVerification } from './entities/ekyc-verification.entity.js';
import { User } from '../users/entities/user.entity.js';
import { SubmitEkycDto } from './dto/submit-ekyc.dto.js';

@Injectable()
export class EkycService {
  constructor(
    @InjectRepository(EkycVerification)
    private readonly ekycRepository: Repository<EkycVerification>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationService: NotificationService,
  ) {}

  // Submit eKYC information
  async submitEkyc(userId: number, submitEkycDto: SubmitEkycDto) {
    const user = await this.userRepository.findOne({
      where: { userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check whether this user already submitted eKYC
    const existingEkyc = await this.ekycRepository.findOne({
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

    // Check for duplicate NID
    const duplicateNid = await this.ekycRepository.findOne({
      where: {
        nidNumber: submitEkycDto.nidNumber,
      },
    });

    if (duplicateNid && duplicateNid.ekycId !== existingEkyc?.ekycId) {
      throw new ConflictException(
        'This NID is already associated with another account',
      );
    }

    const ekyc = existingEkyc ?? this.ekycRepository.create();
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

    await this.ekycRepository.save(ekyc);

    // Update the user's eKYC status
    user.ekycStatus = 'pending';
    await this.userRepository.save(user);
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
