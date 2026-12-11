import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AdminManagementService } from './admin-management.service.js';
import { AdminReasonDto } from './dto/admin-reason.dto.js';

// FR-11, FR-12, FR-63 .. FR-68: administrator management and monitoring
@ApiTags('Administrator - management')
@ApiBearerAuth('JWT-auth')
@Controller('administrator')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminManagementController {
  constructor(private readonly adminManagementService: AdminManagementService) {}

  // FR-63 user management
  @Get('users')
  @ApiQuery({ name: 'status', required: false })
  getUsers(@Query('status') status?: string) {
    return this.adminManagementService.getUsers(status);
  }

  @Patch('users/:id/suspend')
  suspendUser(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminReasonDto) {
    return this.adminManagementService.suspendUser(id, dto.reason);
  }

  @Patch('users/:id/reactivate')
  reactivateUser(@Param('id', ParseIntPipe) id: number) {
    return this.adminManagementService.reactivateUser(id);
  }

  // FR-12 / FR-64 merchant management
  @Patch('merchants/:id/suspend')
  suspendMerchant(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminReasonDto) {
    return this.adminManagementService.suspendMerchant(id, dto.reason);
  }

  @Patch('merchants/:id/deactivate')
  deactivateMerchant(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminReasonDto) {
    return this.adminManagementService.deactivateMerchant(id, dto.reason);
  }

  @Patch('merchants/:id/reactivate')
  reactivateMerchant(@Param('id', ParseIntPipe) id: number) {
    return this.adminManagementService.reactivateMerchant(id);
  }

  // FR-11 merchant documents
  @Get('merchants/:id/documents')
  getMerchantDocuments(@Param('id', ParseIntPipe) id: number) {
    return this.adminManagementService.getMerchantDocuments(id);
  }

  // FR-17 / FR-65 product moderation
  @Patch('products/:id/suspend')
  suspendListing(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminReasonDto) {
    return this.adminManagementService.suspendListing(id, dto.reason);
  }

  @Patch('products/:id/restore')
  restoreListing(@Param('id', ParseIntPipe) id: number) {
    return this.adminManagementService.restoreListing(id);
  }

  @Patch('products/:id/remove')
  removeListing(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminReasonDto) {
    return this.adminManagementService.removeListing(id, dto.reason);
  }

  // FR-66 payment monitoring
  @Get('payments')
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'method', required: false })
  getPayments(@Query('status') status?: string, @Query('method') method?: string) {
    return this.adminManagementService.getPayments({ status, method });
  }

  // FR-67 payment gateway supervision
  @Get('payments/channels')
  getPaymentChannels() {
    return this.adminManagementService.getPaymentChannels();
  }

  // FR-68 reporting
  @Get('reports/summary')
  getSummaryReport() {
    return this.adminManagementService.getSummaryReport();
  }
}
