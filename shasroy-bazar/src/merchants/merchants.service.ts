import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Not, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { lockPhone } from '../common/phone-lock.js';
import { easyPinError, isEasyPin } from '../common/pin-rules.js';
import { NotificationService } from '../notification/notification.service.js';
import { Merchant } from './entities/merchant.entity.js';
import { MerchantDocument } from './entities/merchant-document.entity.js';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';
import { UpdatePickupInfoDto } from './dto/update-pickup-info.dto.js';
import { SubmitMerchantDocumentDto } from './dto/submit-merchant-document.dto.js';
import { User } from '../users/entities/user.entity.js';
import { CreateMerchantDto } from './dto/create-merchant.dto.js';
import { StoreLoginDto } from './dto/store-login.dto.js';

@Injectable()
export class MerchantsService {
  constructor(
    @InjectRepository(Merchant)
    private readonly merchantRepository: Repository<Merchant>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationService: NotificationService,

    @InjectRepository(MerchantDocument)
    private readonly documentRepository: Repository<MerchantDocument>,

    @InjectRepository(MerchantZone)
    private readonly merchantZoneRepository: Repository<MerchantZone>,
  ) {}

  // Register a new Merchant
  async register(userId: number, createMerchantDto: CreateMerchantDto) {
    const savedMerchant = await this.merchantRepository.manager.transaction(async (manager) => {
      const user = await this.findUserForUpdate(manager, userId);

      // One store for each person. Only a rejected application can be corrected and sent again
      const old = await manager.findOneBy(Merchant, { user: { userId } });
      if (old && old.status !== 'rejected') {
        throw new ConflictException('Merchant registration already exists');
      }

      const pinHash = await this.checkStoreLogin(manager, user, createMerchantDto, old?.merchantId);

      return manager.save(
        manager.create(Merchant, {
          ...(old ? { merchantId: old.merchantId } : {}),
          businessName: createMerchantDto.businessName,
          businessCategory: createMerchantDto.businessCategory,
          contactPerson: createMerchantDto.contactPerson,
          contactPhone: createMerchantDto.contactPhone,
          pinHash,
          tradeLicenseRef: createMerchantDto.tradeLicenseRef ?? null,
          pickupAddress: createMerchantDto.pickupAddress ?? null,
          pickupInstructions: createMerchantDto.pickupInstructions ?? null,
          status: 'pending',
          // the old decision does not count for the new application
          reviewReason: null,
          reviewedAt: null,
          reviewedByAdmin: null,
          user,
        }),
      );
    });
    await this.notificationService.notifyAdmins(
      'NEW_MERCHANT_APPLICATION',
      'New merchant application',
      `A new merchant application was submitted: ${savedMerchant.businessName} (ID: ${savedMerchant.merchantId}).`,
    );

    return {
      message: 'Merchant registration submitted successfully',
      merchant: {
        merchantId: savedMerchant.merchantId,
        businessName: savedMerchant.businessName,
        businessCategory: savedMerchant.businessCategory,
        status: savedMerchant.status,
      },
    };
  }

  // The customer sees how their own application is going. "application" is null when they never applied.
  async getApplication(userId: number) {
    const merchant = await this.merchantRepository.findOneBy({ user: { userId } });
    if (!merchant) {
      return { application: null };
    }
    return {
      application: {
        businessName: merchant.businessName,
        businessCategory: merchant.businessCategory,
        contactPerson: merchant.contactPerson,
        contactPhone: merchant.contactPhone,
        tradeLicenseRef: merchant.tradeLicenseRef,
        pickupAddress: merchant.pickupAddress,
        pickupInstructions: merchant.pickupInstructions,
        status: merchant.status,
        reviewReason: merchant.reviewReason,
        hasStoreLogin: await this.merchantRepository.existsBy({
          merchantId: merchant.merchantId,
          pinHash: Not(IsNull()),
        }),
      },
    };
  }

  // For stores from before the separate merchant login: choose the store number and PIN, one time only
  async setStoreLogin(userId: number, dto: StoreLoginDto) {
    await this.merchantRepository.manager.transaction(async (manager) => {
      const user = await this.findUserForUpdate(manager, userId);
      const merchant = await manager.findOneBy(Merchant, { user: { userId } });
      if (!merchant) {
        throw new NotFoundException('Merchant application not found');
      }
      if (await manager.existsBy(Merchant, { merchantId: merchant.merchantId, pinHash: Not(IsNull()) })) {
        throw new ConflictException('Your store already has its own number and PIN');
      }

      const pinHash = await this.checkStoreLogin(manager, user, dto, merchant.merchantId);
      await manager.update(Merchant, merchant.merchantId, { contactPhone: dto.contactPhone, pinHash });
    });
    return { message: 'Store number and merchant PIN saved' };
  }

  // Two applications from one person wait for each other here
  private async findUserForUpdate(manager: EntityManager, userId: number) {
    const user = await manager.findOne(User, { where: { userId }, lock: { mode: 'pessimistic_write' } });
    if (!user) {
      throw new NotFoundException('User account not found');
    }
    return user;
  }

  // The store needs its own number and its own PIN. Returns the hash of the PIN.
  private async checkStoreLogin(manager: EntityManager, user: User, dto: StoreLoginDto, ownMerchantId = 0) {
    if (dto.contactPhone === user.mobileNumber) {
      throw new BadRequestException('Use a different mobile number from your customer account');
    }
    if (isEasyPin(dto.pin, { numbers: [user.mobileNumber, dto.contactPhone], dateOfBirth: user.dateOfBirth })) {
      throw easyPinError();
    }

    await lockPhone(manager, dto.contactPhone);
    const usedByCustomer = await manager.existsBy(User, { mobileNumber: dto.contactPhone });
    const usedByStore = await manager.existsBy(Merchant, { contactPhone: dto.contactPhone, merchantId: Not(ownMerchantId) });
    if (usedByCustomer || usedByStore) {
      throw new ConflictException('This mobile number is already used by another account');
    }

    // Checked last: any other mistake must not tell whether this is the customer PIN
    if (await bcrypt.compare(dto.pin, user.pinHash)) {
      throw new BadRequestException('Choose a merchant PIN that is different from your customer PIN');
    }
    return bcrypt.hash(dto.pin, 10);
  }

  // Get Merchant Profile
  async getProfile(userId: number) {
    const merchant = await this.merchantRepository.findOne({
      where: {
        user: {
          userId: userId,
        },
      },
    });

    if (!merchant) {
      throw new NotFoundException('Merchant profile not found');
    }

    return {
      message: 'Merchant profile retrieved successfully',
      merchant: {
        merchantId: merchant.merchantId,
        businessName: merchant.businessName,
        businessCategory: merchant.businessCategory,
        contactPerson: merchant.contactPerson,
        contactPhone: merchant.contactPhone,
        tradeLicenseRef: merchant.tradeLicenseRef,
        status: merchant.status,
        reviewReason: merchant.reviewReason,
        reviewedAt: merchant.reviewedAt,
        pickupAddress: merchant.pickupAddress,
        pickupInstructions: merchant.pickupInstructions,
      },
    };
  }

  // Find the merchant application that belongs to a user account
  private async findByUser(userId: number) {
    const merchant = await this.merchantRepository.findOne({
      where: { user: { userId } },
    });
    if (!merchant) {
      throw new NotFoundException('Merchant application not found');
    }
    return merchant;
  }

  // FR-43: merchant sets pickup location and collection instructions
  async updatePickupInfo(userId: number, dto: UpdatePickupInfoDto) {
    const merchant = await this.findByUser(userId);
    merchant.pickupAddress = dto.pickupAddress;
    if (dto.pickupInstructions !== undefined) {
      merchant.pickupInstructions = dto.pickupInstructions;
    }
    await this.merchantRepository.save(merchant);
    return {
      message: 'Pickup information updated successfully',
      pickupAddress: merchant.pickupAddress,
      pickupInstructions: merchant.pickupInstructions,
    };
  }

  // FR-11: merchant (pending or approved) submits a credential document
  async submitDocument(userId: number, dto: SubmitMerchantDocumentDto) {
    const merchant = await this.findByUser(userId);
    if (merchant.status === 'deactivated') {
      throw new BadRequestException('Deactivated merchants cannot submit documents');
    }
    const document = await this.documentRepository.save(
      this.documentRepository.create({
        merchantId: merchant.merchantId,
        documentType: dto.documentType.toUpperCase(),
        documentUrl: dto.documentUrl,
      }),
    );
    await this.notificationService.notifyAdmins(
      'MERCHANT_DOCUMENT_SUBMITTED',
      'Merchant document submitted',
      `${merchant.businessName} (ID: ${merchant.merchantId}) submitted a ${document.documentType} document.`,
    );
    return { message: 'Document submitted successfully', document };
  }

  // FR-11: merchant views own submitted documents
  async getMyDocuments(userId: number) {
    const merchant = await this.findByUser(userId);
    const documents = await this.documentRepository.find({
      where: { merchantId: merchant.merchantId },
      order: { submittedAt: 'DESC' },
    });
    return { merchantId: merchant.merchantId, documents };
  }

  // FR-06: service zones assigned to the logged-in merchant
  async getMyZones(userId: number) {
    const merchant = await this.findByUser(userId);
    const assignments = await this.merchantZoneRepository.find({
      where: { merchantId: merchant.merchantId },
      relations: { zone: true },
      order: { zoneId: 'ASC' },
    });

    return {
      merchantId: merchant.merchantId,
      zones: assignments.map((assignment) => ({
        zoneId: assignment.zone.zoneId,
        zoneName: assignment.zone.zoneName,
        zoneStatus: assignment.zone.zoneStatus,
      })),
    };
  }
}
