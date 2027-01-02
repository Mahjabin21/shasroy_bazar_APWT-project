import { Module } from '@nestjs/common';
import { NotificationModule } from '../notification/notification.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdministratorService } from './administrator.service.js';
import { AdministratorController } from './administrator.controller.js';
import { Administrator } from './entities/administrator.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { EkycVerification } from '../ekyc/entities/ekyc-verification.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { Product } from '../products/entities/product.entity.js';
import { MerchantDocument } from '../merchants/entities/merchant-document.entity.js';
import { AdminManagementService } from './admin-management.service.js';
import { FirstAdminService } from './first-admin.service.js';
import { AdminManagementController } from './admin-management.controller.js';
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Administrator,
      Merchant,
      EkycVerification,
      User,
      Organization,
      Product,
      MerchantDocument,
    ]),
    NotificationModule,
  ],
  controllers: [AdministratorController, AdminManagementController],
  providers: [AdministratorService, AdminManagementService, FirstAdminService],
  exports: [TypeOrmModule],
})
export class AdministratorModule {}
