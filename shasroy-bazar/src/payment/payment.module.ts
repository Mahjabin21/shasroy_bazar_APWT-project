import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PaymentsController } from './payment.controller.js';
import { PaymentsService } from './payment.service.js';
import { SslcommerzController } from './sslcommerz.controller.js';
import { SslcommerzService } from './sslcommerz.service.js';

import { PaymentEntity } from './entities/payment.entity.js';
import { OrderEntity } from '../orders/entities/order.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PaymentEntity,
      OrderEntity,
    ]),
  ],
  controllers: [PaymentsController, SslcommerzController],
  providers: [PaymentsService, SslcommerzService],
  exports: [PaymentsService],
})
export class PaymentsModule {}

