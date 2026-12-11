import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
import { Product } from './entities/product.entity.js';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';
import { ExpirySetting } from '../expiry/entities/expiry-setting.entity.js';
import { ServiceZone } from '../service-zones/entities/service-zone.entity.js';
import { User } from '../users/entities/user.entity.js';
import { PricingModule } from '../pricing/pricing.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, MerchantZone, ExpirySetting, ServiceZone, User]),
    PricingModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}



