import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import { RefundEntity } from './entities/refund.entity.js';
import { OrderEntity } from '../orders/entities/order.entity.js';
import { NotificationService } from '../notification/notification.service.js';
import { CreateRefundDto } from './dto/create-refund.dto.js';
import { ProcessRefundDto } from './dto/process-refund.dto.js';

import { PaymentEntity } from '../payment/entities/payment.entity.js';

@Injectable()
export class RefundsService {
  constructor(
    @InjectRepository(RefundEntity)
    private readonly refundRepo: Repository<RefundEntity>,
    private readonly dataSource: DataSource,
    private readonly notificationService: NotificationService,
  ) {}

  // CUSTOMER: Request refund
  async requestRefund(
    dto: CreateRefundDto,
    userId: number,
  ): Promise<RefundEntity> {
    // The order row is locked, so two requests for one order go one by one
    // and the second one finds the refund of the first.
    const savedRefund = await this.dataSource.transaction(async (manager) => {
      const refundRepo = manager.getRepository(RefundEntity);
      const order = await manager.getRepository(OrderEntity).findOne({
        where: { order_id: dto.order_id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        throw new NotFoundException(`Order with id ${dto.order_id} not found`);
      }

      // Verify order ownership using authenticated user ID
      if (order.user_id !== userId) {
        throw new BadRequestException(
          "You cannot request a refund for another customer's order",
        );
      }

      if (
        order.order_status !== 'Picked Up' &&
        order.order_status !== 'Cancelled'
      ) {
        throw new BadRequestException(
          'Refund can only be requested for Picked Up or Cancelled orders',
        );
      }

      // FR-52: only an order that was actually paid can be refunded
      const paidPayment = await manager
        .getRepository(PaymentEntity)
        .findOne({
          where: { order_id: dto.order_id, payment_status: 'Success' },
        });
      if (!paidPayment) {
        throw new BadRequestException(
          'This order has no successful payment, so there is nothing to refund',
        );
      }

      const activeRefund = await refundRepo.findOne({
        where: {
          order_id: dto.order_id,
          refund_status: In(['Pending', 'Approved', 'Completed']),
        },
      });

      if (activeRefund) {
        throw new BadRequestException(
          `A refund request already exists for order ${dto.order_id}`,
        );
      }

      const refund = refundRepo.create({
        order_id: dto.order_id,
        user_id: userId,
        reason: dto.reason,
        refund_amount: order.total_amount,
        refund_status: 'Pending',
      });

      return refundRepo.save(refund);
    });

    await this.notificationService.notifyAdmins(
      'NEW_REFUND_REQUEST',
      'New refund request',
      `Refund #${savedRefund.refund_id} requested for order #${savedRefund.order_id}.`,
    );
    return savedRefund;
  }

  // ADMIN: Get all refunds
  async getAllRefunds(): Promise<RefundEntity[]> {
    return await this.refundRepo.find({
      order: { refund_id: 'DESC' },
    });
  }

  // Get refunds belonging to a customer
  async getRefundsByUser(userId: number): Promise<RefundEntity[]> {
    return await this.refundRepo.find({
      where: { user_id: userId },
      order: { refund_id: 'DESC' },
    });
  }

  // Get one refund
  async getRefundById(id: number): Promise<RefundEntity> {
    const refund = await this.refundRepo.findOne({
      where: { refund_id: id },
    });

    if (!refund) {
      throw new NotFoundException(`Refund with id ${id} not found`);
    }

    return refund;
  }

  // ADMIN: Approve refund
  async approveRefund(id: number, dto: ProcessRefundDto): Promise<string> {
    return await this.changeStatus(id, 'Pending', 'Approved', dto.admin_note);
  }

  // ADMIN: Reject refund
  async rejectRefund(id: number, dto: ProcessRefundDto): Promise<string> {
    return await this.changeStatus(id, 'Pending', 'Rejected', dto.admin_note);
  }

  // ADMIN: Complete refund
  async completeRefund(id: number, dto: ProcessRefundDto): Promise<string> {
    return await this.changeStatus(id, 'Approved', 'Completed', dto.admin_note);
  }

  // Update refund status
  private async changeStatus(
    id: number,
    requiredStatus: string,
    newStatus: string,
    adminNote?: string,
  ): Promise<string> {
    // The refund row is locked, so approve and reject at the same moment
    // cannot both count. The payment changes together with the refund.
    const refund = await this.dataSource.transaction(async (manager) => {
      const refund = await manager.getRepository(RefundEntity).findOne({
        where: { refund_id: id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!refund) {
        throw new NotFoundException(`Refund with id ${id} not found`);
      }
      if (refund.refund_status !== requiredStatus) {
        throw new BadRequestException(
          `Refund ${id} is ${refund.refund_status}, only ${requiredStatus} refunds can be marked ${newStatus}`,
        );
      }

      refund.refund_status = newStatus;
      refund.processed_at = new Date();

      if (adminNote) {
        refund.admin_note = adminNote;
      }

      await manager.save(refund);

      // FR-52: a completed refund is reflected on the payment record
      if (newStatus === 'Completed') {
        const paymentRepo = manager.getRepository(PaymentEntity);
        const payment = await paymentRepo.findOne({
          where: { order_id: refund.order_id, payment_status: 'Success' },
        });
        if (payment) {
          payment.payment_status = 'Refunded';
          await paymentRepo.save(payment);
        }
      }

      return refund;
    });

    await this.notificationService.notifyUser(
      refund.user_id,
      `REFUND_${newStatus.toUpperCase()}`,
      'Refund status update',
      `Your refund request #${id} is now ${newStatus.toLowerCase()}.`,
    );

    return `Refund ${id} marked as ${newStatus}`;
  }
}
