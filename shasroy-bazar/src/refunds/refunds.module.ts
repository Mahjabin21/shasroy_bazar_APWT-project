import { Module } from '@nestjs/common';
import { NotificationModule } from '../notification/notification.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefundsService } from './refunds.service.js';
import { RefundsController } from './refunds.controller.js';
import { RefundEntity } from './entities/refund.entity.js';
import { OrderEntity } from '../orders/entities/order.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefundEntity, OrderEntity]),
    NotificationModule,
  ],
  controllers: [RefundsController],
  providers: [RefundsService],
})
export class RefundsModule {}
