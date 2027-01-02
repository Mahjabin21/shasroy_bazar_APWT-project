import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ActionLogController } from './action-log.controller.js';
import { ActionLogInterceptor } from './action-log.interceptor.js';
import { ActionLogService } from './action-log.service.js';
import { AdminAction } from './entities/admin-action.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([AdminAction])],
  controllers: [ActionLogController],
  // APP_INTERCEPTOR: it runs for the routes of every module
  providers: [ActionLogService, { provide: APP_INTERCEPTOR, useClass: ActionLogInterceptor }],
})
export class ActionLogModule {}
