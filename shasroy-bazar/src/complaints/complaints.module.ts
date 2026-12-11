import { Module } from '@nestjs/common';
import { NotificationModule } from '../notification/notification.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ComplaintsService } from './complaints.service.js';
import { ComplaintsController } from './complaints.controller.js';

import { Complaint } from './entities/complaint.entity.js';
import { ComplaintHistory } from './entities/complaint-history.entity.js';

import { User } from '../users/entities/user.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { Administrator } from '../administrator/entities/administrator.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Complaint,
      ComplaintHistory,
      User,
      Merchant,
      Administrator,
    ]),
    NotificationModule,
  ],
  controllers: [ComplaintsController],
  providers: [ComplaintsService],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
