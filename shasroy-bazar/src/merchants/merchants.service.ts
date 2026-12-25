import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationService } from '../notification/notification.service.js';
import { Merchant } from './entities/merchant.entity.js';
import { MerchantDocument } from './entities/merchant-document.entity.js';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';
import { UpdatePickupInfoDto } from './dto/update-pickup-info.dto.js';
import { SubmitMerchantDocumentDto } from './dto/submit-merchant-document.dto.js';
import { User } from '../users/entities/user.entity.js';
import { CreateMerchantDto } from './dto/create-merchant.dto.js';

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
    // Find the existing User
    const user = await this.userRepository.findOne({
      where: { userId },
    });

    if (!user) {
      throw new NotFoundException('User account not found');
    }

    // Check whether this User already has a Merchant profile
    const existingMerchant = await this.merchantRepository.findOne({
      where: {
        user: {
          userId: userId,
        },
      },
    });

    if (existingMerchant) {
      throw new ConflictException('Merchant registration already exists');
    }

    // Create Merchant profile
    const merchant = this.merchantRepository.create({
      businessName: createMerchantDto.businessName,
      businessCategory: createMerchantDto.businessCategory,
      contactPerson: createMerchantDto.contactPerson,
      contactPhone: createMerchantDto.contactPhone,
      tradeLicenseRef: createMerchantDto.tradeLicenseRef,
      pickupAddress: createMerchantDto.pickupAddress ?? null,
      pickupInstructions: createMerchantDto.pickupInstructions ?? null,
      status: 'pending',
      user: user,
    });

    // Save Merchant in database
    const savedMerchant = await this.merchantRepository.save(merchant);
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
