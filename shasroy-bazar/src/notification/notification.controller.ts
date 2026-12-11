import {
  Controller,
  Get,
  Patch,
  Param,
  ParseIntPipe,
  Req,
  UseGuards,
} from '@nestjs/common';

import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { NotificationService } from './notification.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';

@ApiTags('Notifications')
@ApiBearerAuth('JWT-auth')
@Controller('notification')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('user', 'merchant', 'admin')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  // Get all notifications for the logged-in account
  @Get('my-notifications')
  @ApiOperation({ summary: 'Get my notifications' })
  async getMyNotifications(@Req() req: any) {
    if (req.user.role === 'merchant') {
      return this.notificationService.getMerchantNotifications(
        req.user.merchantId,
      );
    }

    if (req.user.role === 'admin') {
      return this.notificationService.getAdminNotifications(req.user.adminId);
    }

    return this.notificationService.getUserNotifications(req.user.userId);
  }

  // Get unread notifications
  @Get('unread')
  @ApiOperation({ summary: 'Get my unread notifications' })
  async getUnreadNotifications(@Req() req: any) {
    if (req.user.role === 'merchant') {
      return this.notificationService.getUnreadMerchantNotifications(
        req.user.merchantId,
      );
    }

    if (req.user.role === 'admin') {
      return this.notificationService.getUnreadAdminNotifications(
        req.user.adminId,
      );
    }

    return this.notificationService.getUnreadUserNotifications(req.user.userId);
  }

  // Get unread notification count
  @Get('unread-count')
  @ApiOperation({ summary: 'Get my unread notification count' })
  async getUnreadCount(@Req() req: any) {
    if (req.user.role === 'merchant') {
      return this.notificationService.getUnreadMerchantCount(
        req.user.merchantId,
      );
    }

    if (req.user.role === 'admin') {
      return this.notificationService.getUnreadAdminCount(req.user.adminId);
    }

    return this.notificationService.getUnreadUserCount(req.user.userId);
  }

  // Mark one notification as read
  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  async markAsRead(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    if (req.user.role === 'merchant') {
      return this.notificationService.markAsReadForMerchant(
        id,
        req.user.merchantId,
      );
    }

    if (req.user.role === 'admin') {
      return this.notificationService.markAsReadForAdmin(id, req.user.adminId);
    }

    return this.notificationService.markAsReadForUser(id, req.user.userId);
  }

  // Mark all notifications as read
  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all my notifications as read' })
  async markAllAsRead(@Req() req: any) {
    if (req.user.role === 'merchant') {
      return this.notificationService.markAllAsReadForMerchant(
        req.user.merchantId,
      );
    }

    if (req.user.role === 'admin') {
      return this.notificationService.markAllAsReadForAdmin(req.user.adminId);
    }

    return this.notificationService.markAllAsReadForUser(req.user.userId);
  }
}
