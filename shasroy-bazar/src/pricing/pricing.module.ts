import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketPriceReference } from './entities/market-price-reference.entity.js';
import { DiscountRule } from './entities/discount-rule.entity.js';
import { PricingCalculation } from './entities/pricing-calculation.entity.js';
import { NotificationModule } from '../notification/notification.module.js';
import { PricingService } from './pricing.service.js';
import { PricingController } from './pricing.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketPriceReference,
      DiscountRule,
      PricingCalculation,
    ]),
    NotificationModule,
  ],
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
