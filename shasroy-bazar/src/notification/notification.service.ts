import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { CreateNotificationDto } from './dto/create-notification.dto.js';
import { Notification } from './entities/notification.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Administrator } from '../administrator/entities/administrator.entity.js';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(Administrator)
    private readonly administratorRepository: Repository<Administrator>,
  ) {}

  async notifyUser(
    userId: number,
    type: string,
    title: string,
    message: string,
    relatedOrderId?: number,
  ) {
    return this.createNotification({
      userId,
      type,
      title,
      message,
      relatedOrderId,
    });
  }

  async notifyMerchant(
    merchantId: number,
    type: string,
    title: string,
    message: string,
    listingId?: number,
  ) {
    return this.createNotification({ merchantId, type, title, message, listingId });
  }

  async notifyAdmins(type: string, title: string, message: string) {
    const admins = await this.administratorRepository.find({
      where: { adminStatus: 'active' },
      select: { adminId: true },
    });
    return Promise.all(
      admins.map((admin) =>
        this.createNotification({
          adminId: admin.adminId,
          type,
          title,
          message,
        }),
      ),
    );
  }

  // Create a notification for exactly one recipient.
  async createNotification(dto: CreateNotificationDto) {
    const recipients = [dto.userId, dto.merchantId, dto.adminId].filter(
      (id) => id !== undefined && id !== null,
    );

    if (recipients.length !== 1) {
      throw new BadRequestException(
        'Provide exactly one recipient: userId, merchantId, or adminId.',
      );
    }

    const notification = this.notificationRepository.create({
      type: dto.type,
      title: dto.title ?? null,
      message: dto.message,
      user: dto.userId ? ({ userId: dto.userId } as User) : null,
      merchantId: dto.merchantId ?? null,
      adminId: dto.adminId ?? null,
      relatedOrderId: dto.relatedOrderId ?? null,
      listingId: dto.listingId ?? null,
      isRead: false,
    });

    return this.notificationRepository.save(notification);
  }

  // Customer notifications
  async getUserNotifications(userId: number) {
    return this.notificationRepository.find({
      where: { user: { userId } },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnreadUserNotifications(userId: number) {
    return this.notificationRepository.find({
      where: { user: { userId }, isRead: false },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnreadUserCount(userId: number) {
    const count = await this.notificationRepository.count({
      where: { user: { userId }, isRead: false },
    });

    return { unreadCount: count };
  }

  async markAsReadForUser(notificationId: number, userId: number) {
    const notification = await this.notificationRepository.findOne({
      where: { notificationId, user: { userId } },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    notification.isRead = true;
    return this.notificationRepository.save(notification);
  }

  async markAllAsReadForUser(userId: number) {
    const result = await this.notificationRepository.update(
      { user: { userId }, isRead: false },
      { isRead: true },
    );

    return {
      message: 'All notifications marked as read',
      updatedCount: result.affected ?? 0,
    };
  }

  // Merchant notifications
  async getMerchantNotifications(merchantId: number) {
    return this.notificationRepository.find({
      where: { merchantId },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnreadMerchantNotifications(merchantId: number) {
    return this.notificationRepository.find({
      where: { merchantId, isRead: false },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnreadMerchantCount(merchantId: number) {
    const count = await this.notificationRepository.count({
      where: { merchantId, isRead: false },
    });

    return { unreadCount: count };
  }

  async markAsReadForMerchant(notificationId: number, merchantId: number) {
    const notification = await this.notificationRepository.findOne({
      where: { notificationId, merchantId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    notification.isRead = true;
    return this.notificationRepository.save(notification);
  }

  async markAllAsReadForMerchant(merchantId: number) {
    const result = await this.notificationRepository.update(
      { merchantId, isRead: false },
      { isRead: true },
    );

    return {
      message: 'All notifications marked as read',
      updatedCount: result.affected ?? 0,
    };
  }

  // Admin notifications
  async getAdminNotifications(adminId: number) {
    return this.notificationRepository.find({
      where: { adminId },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnreadAdminNotifications(adminId: number) {
    return this.notificationRepository.find({
      where: { adminId, isRead: false },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnreadAdminCount(adminId: number) {
    const count = await this.notificationRepository.count({
      where: { adminId, isRead: false },
    });

    return { unreadCount: count };
  }

  async markAsReadForAdmin(notificationId: number, adminId: number) {
    const notification = await this.notificationRepository.findOne({
      where: { notificationId, adminId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    notification.isRead = true;
    return this.notificationRepository.save(notification);
  }

  async markAllAsReadForAdmin(adminId: number) {
    const result = await this.notificationRepository.update(
      { adminId, isRead: false },
      { isRead: true },
    );

    return {
      message: 'All notifications marked as read',
      updatedCount: result.affected ?? 0,
    };
  }
}
