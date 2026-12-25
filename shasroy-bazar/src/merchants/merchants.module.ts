import { Module } from '@nestjs/common';
import { NotificationModule } from '../notification/notification.module.js';
import { MerchantsService } from './merchants.service.js';
import { MerchantsController } from './merchants.controller.js';
import { Merchant } from './entities/merchant.entity.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { MerchantDocument } from './entities/merchant-document.entity.js';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';
@Module({
  imports: [TypeOrmModule.forFeature([Merchant, User, MerchantDocument, MerchantZone]), NotificationModule],
  controllers: [MerchantsController],
  providers: [MerchantsService],
  exports: [TypeOrmModule],
})
export class MerchantsModule {}
