import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { ActionLogService } from './action-log.service.js';
import { SearchActionsDto } from './dto/search-actions.dto.js';

// NFR-13. Only reading: no route can change or delete a record
@ApiTags('Administrator - action log')
@ApiBearerAuth('JWT-auth')
@Controller('administrator/action-log')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class ActionLogController {
  constructor(private readonly actionLog: ActionLogService) {}

  @Get()
  @ApiOperation({ summary: 'What administrators did, newest first' })
  search(@Query() filters: SearchActionsDto) {
    return this.actionLog.search(filters);
  }
}
