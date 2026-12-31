import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  UseGuards,
  Request as NestRequest,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody } from '@nestjs/swagger';

import type { Request } from 'express';

import { MerchantsService } from './merchants.service.js';
import { CreateMerchantDto } from './dto/create-merchant.dto.js';
import { StoreLoginDto } from './dto/store-login.dto.js';
import { UpdatePickupInfoDto } from './dto/update-pickup-info.dto.js';
import { SubmitMerchantDocumentDto } from './dto/submit-merchant-document.dto.js';

import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';

type AuthenticatedMerchantRequest = Request & {
  user: {
    userId: number;
    merchantId: number;
    role: string;
  };
};

@ApiBearerAuth('JWT-auth')
@Controller('merchants')
export class MerchantsController {
  constructor(
    private readonly merchantsService: MerchantsService,
  ) {}

  // Merchant registration endpoint

  @ApiBody({
  schema: {
    example: {
      businessName: 'Fresh Farm Store',
      businessCategory: 'Grocery',
      contactPerson: 'Rahim Ahmed',
      contactPhone: '01812345678',
      pin: '739164',
      tradeLicenseRef: 'TL-2026-001',
    },
  },
})
  @Post('register')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user')
  register(
    @NestRequest() req: Request & {
      user: {
        userId: number;
        role: string;
      };
    },
    @Body() createMerchantDto: CreateMerchantDto,
  ) {
    return this.merchantsService.register(
      req.user.userId,
      createMerchantDto,
    );
  }

  // The customer's own application: waiting, approved or rejected
  @Get('application')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user')
  getApplication(@NestRequest() req: AuthenticatedMerchantRequest) {
    return this.merchantsService.getApplication(req.user.userId);
  }

  // Older stores choose their store number and merchant PIN, one time only
  @Post('store-login')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user')
  setStoreLogin(@NestRequest() req: AuthenticatedMerchantRequest, @Body() dto: StoreLoginDto) {
    return this.merchantsService.setStoreLogin(req.user.userId, dto);
  }

  // Merchant profile endpoint
  @Get('profile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  getProfile(@NestRequest() req: AuthenticatedMerchantRequest) {
    return this.merchantsService.getProfile(req.user.userId);
  }

  // FR-43: merchant sets pickup location and collection instructions
  @Patch('pickup-info')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  updatePickupInfo(
    @NestRequest() req: AuthenticatedMerchantRequest,
    @Body() dto: UpdatePickupInfoDto,
  ) {
    return this.merchantsService.updatePickupInfo(req.user.userId, dto);
  }

  // FR-11: submit a credential document (allowed while the application is pending)
  @Post('documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'merchant')
  submitDocument(
    @NestRequest() req: AuthenticatedMerchantRequest,
    @Body() dto: SubmitMerchantDocumentDto,
  ) {
    return this.merchantsService.submitDocument(req.user.userId, dto);
  }

  // FR-11: view own submitted documents
  @Get('documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'merchant')
  getMyDocuments(@NestRequest() req: AuthenticatedMerchantRequest) {
    return this.merchantsService.getMyDocuments(req.user.userId);
  }

  // FR-06: view own assigned service zones
  @Get('zones')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  getMyZones(@NestRequest() req: AuthenticatedMerchantRequest) {
    return this.merchantsService.getMyZones(req.user.userId);
  }
}
