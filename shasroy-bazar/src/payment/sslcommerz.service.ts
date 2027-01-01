import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import axios from 'axios';
import { DataSource, EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';

import { PaymentEntity } from './entities/payment.entity.js';
import { OrderEntity } from '../orders/entities/order.entity.js';
import { Notification } from '../notification/entities/notification.entity.js';
import { User } from '../users/entities/user.entity.js';
import { getOrderMerchantId, isOrderStoreOpen } from '../orders/order-helpers.js';

export type GatewayResult = 'paid' | 'failed' | 'cancelled' | 'refund' | 'review' | 'unknown';

// FR-47 / NFR14: online payment through the SSLCommerz sandbox (test money only)
@Injectable()
export class SslcommerzService {
  private readonly logger = new Logger(SslcommerzService.name);

  constructor(private readonly dataSource: DataSource) {}

  private gatewayUrl() {
    return process.env.SSLCZ_BASE_URL || 'https://sandbox.sslcommerz.com';
  }

  private backendUrl() {
    return process.env.BACKEND_URL || `http://localhost:${process.env.PORT ?? 3000}`;
  }

  private store() {
    const id = process.env.SSLCZ_STORE_ID;
    const password = process.env.SSLCZ_STORE_PASSWORD;
    if (!id || !password) {
      throw new ServiceUnavailableException(
        'SSLCommerz is not set up on this server. Use the demo payment instead.',
      );
    }
    return { id, password };
  }

  // Step 1: save a pending payment and ask SSLCommerz for a payment page
  async startPayment(orderId: number, userId: number) {
    const store = this.store();

    const order = await this.dataSource.getRepository(OrderEntity).findOne({
      where: { order_id: orderId, user_id: userId },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    if (order.order_status !== 'Pending Payment') {
      throw new ConflictException(
        `Payment cannot be made for an order with status: ${order.order_status}`,
      );
    }
    if (order.reservation_expires_at && new Date(order.reservation_expires_at) < new Date()) {
      throw new ConflictException('The reservation for this order has expired. Please order again.');
    }
    // FR-13: no payment for a store that is closed by an administrator
    if (!(await isOrderStoreOpen(this.dataSource.manager, orderId))) {
      throw new ConflictException(
        'This store is closed at the moment, so the order cannot be paid. You were not charged.',
      );
    }

    const customer = await this.dataSource.getRepository(User).findOneByOrFail({ userId });
    const tranId = randomUUID();

    const paymentRepository = this.dataSource.getRepository(PaymentEntity);
    const payment = await paymentRepository.save(
      paymentRepository.create({
        order_id: orderId,
        amount: order.total_amount,
        payment_method: 'SSLCommerz',
        payment_status: 'Pending',
        provider_txn_id: tranId,
        idempotency_ref: tranId,
        confirmed_at: null,
      }),
    );

    const returnUrl = `${this.backendUrl()}/payments/sslcommerz`;
    const form = new URLSearchParams({
      store_id: store.id,
      store_passwd: store.password,
      total_amount: String(order.total_amount),
      currency: 'BDT',
      tran_id: tranId,
      success_url: `${returnUrl}/success`,
      fail_url: `${returnUrl}/fail`,
      cancel_url: `${returnUrl}/cancel`,
      ipn_url: `${returnUrl}/ipn`,
      shipping_method: 'NO',
      product_name: `Shasroy Bazar order ${orderId}`,
      product_category: 'Grocery',
      product_profile: 'general',
      cus_name: customer.fullName,
      cus_email: `customer${userId}@example.com`, // the app does not collect emails
      cus_add1: 'Dhaka',
      cus_city: 'Dhaka',
      cus_postcode: '1200',
      cus_country: 'Bangladesh',
      cus_phone: customer.mobileNumber,
    });

    let gateway: any;
    try {
      const response = await axios.post(`${this.gatewayUrl()}/gwprocess/v4/api.php`, form, { timeout: 20000 });
      gateway = response.data;
    } catch (error) {
      this.logger.error(`SSLCommerz could not be reached: ${(error as Error).message}`);
    }

    if (gateway?.status !== 'SUCCESS' || !gateway.GatewayPageURL) {
      payment.payment_status = 'Failed';
      await paymentRepository.save(payment);
      throw new BadGatewayException(
        gateway?.failedreason
          ? `SSLCommerz: ${gateway.failedreason}`
          : 'SSLCommerz could not be reached. Try again or use the demo payment.',
      );
    }

    return { message: 'Payment page ready', payment_url: gateway.GatewayPageURL as string };
  }

  // Step 2: the customer came back, or SSLCommerz sent its own notice (IPN).
  // What the browser says is never trusted: the payment is checked with SSLCommerz.
  async confirmPayment(tranId?: string, valId?: string) {
    const payment = await this.findPayment(tranId);
    if (!payment) {
      return { result: 'unknown' as GatewayResult, orderId: null };
    }
    if (payment.payment_status === 'Success') {
      return { result: 'paid' as GatewayResult, orderId: payment.order_id };
    }
    if (!valId) {
      return { result: 'unknown' as GatewayResult, orderId: payment.order_id };
    }

    const store = this.store();
    let check: any;
    try {
      const response = await axios.get(`${this.gatewayUrl()}/validator/api/validationserverAPI.php`, {
        params: { val_id: valId, store_id: store.id, store_passwd: store.password, format: 'json' },
        timeout: 20000,
      });
      check = response.data;
    } catch {
      this.logger.error(`SSLCommerz could not confirm payment ${payment.payment_id}`);
      return { result: 'unknown' as GatewayResult, orderId: payment.order_id };
    }

    const isValid =
      (check?.status === 'VALID' || check?.status === 'VALIDATED') &&
      check.tran_id === payment.idempotency_ref &&
      Number(check.amount) === Number(payment.amount) &&
      (check.currency_type ?? check.currency) === 'BDT';

    if (!isValid) {
      this.logger.warn(`Payment ${payment.payment_id} was not accepted by the SSLCommerz check`);
      return { result: 'unknown' as GatewayResult, orderId: payment.order_id };
    }

    const result = await this.dataSource.transaction((manager) =>
      this.savePaid(manager, payment, String(check.bank_tran_id || valId), String(check.risk_level) === '1'),
    );
    return { result, orderId: payment.order_id };
  }

  // The customer cancelled, or the bank refused the payment
  async closePayment(tranId: string | undefined, status: 'Failed' | 'Cancelled') {
    const payment = await this.findPayment(tranId);
    if (!payment) {
      return { orderId: null };
    }

    // only a pending payment can be closed, so a repeated or late notice changes nothing
    const updated = await this.dataSource
      .getRepository(PaymentEntity)
      .update({ payment_id: payment.payment_id, payment_status: 'Pending' }, { payment_status: status });

    if (updated.affected && status === 'Failed') {
      const order = await this.dataSource
        .getRepository(OrderEntity)
        .findOneByOrFail({ order_id: payment.order_id });
      await this.notifyCustomer(this.dataSource.manager, order, 'PAYMENT_FAILED', 'Payment failed',
        `Payment for order #${order.order_id} failed. You can retry before the reservation expires.`);
    }
    return { orderId: payment.order_id };
  }

  private async findPayment(tranId?: string) {
    if (typeof tranId !== 'string' || !tranId) {
      return null;
    }
    return this.dataSource.getRepository(PaymentEntity).findOne({
      where: { idempotency_ref: tranId, payment_method: 'SSLCommerz' },
    });
  }

  private async savePaid(
    manager: EntityManager,
    payment: PaymentEntity,
    bankTranId: string,
    isRisky: boolean,
  ): Promise<GatewayResult> {
    // lock the order, so the customer's return and the IPN cannot both confirm it
    const order = await manager.getRepository(OrderEntity).findOne({
      where: { order_id: payment.order_id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!order) {
      throw new BadRequestException('Order not found');
    }

    const current = await manager
      .getRepository(PaymentEntity)
      .findOneByOrFail({ payment_id: payment.payment_id });
    if (current.payment_status === 'Success') {
      return 'paid';
    }
    if (current.payment_status === 'Needs Refund') {
      return 'refund';
    }

    current.provider_txn_id = bankTranId;
    current.confirmed_at = new Date();

    // Paid, but the order was cancelled or already paid in the meantime
    if (order.order_status !== 'Pending Payment') {
      current.payment_status = 'Needs Refund';
      await manager.save(current);
      await this.notifyCustomer(manager, order, 'PAYMENT_NEEDS_REFUND', 'Payment needs a refund',
        `Your payment of ${current.amount} BDT for order #${order.order_id} arrived when the order was ${order.order_status}. Please open a complaint to get it refunded.`);
      return 'refund';
    }

    // Paid, but the store was closed while the customer was on the payment page
    if (!(await isOrderStoreOpen(manager, order.order_id))) {
      current.payment_status = 'Needs Refund';
      await manager.save(current);
      await this.notifyCustomer(manager, order, 'PAYMENT_NEEDS_REFUND', 'Payment needs a refund',
        `Your payment of ${current.amount} BDT for order #${order.order_id} arrived after the store was closed. Please open a complaint to get it refunded.`);
      return 'refund';
    }

    // SSLCommerz marked the payment as risky: keep the order on hold.
    // If SSLCommerz clears it later, its next notice confirms the order.
    if (isRisky) {
      if (current.payment_status !== 'Under Review') {
        current.payment_status = 'Under Review';
        current.confirmed_at = null;
        await manager.save(current);
        await this.notifyCustomer(manager, order, 'PAYMENT_UNDER_REVIEW', 'Payment under review',
          `Your payment of ${current.amount} BDT for order #${order.order_id} is being checked. Please do not pay again. Contact support if you need help.`);
      }
      return 'review';
    }

    current.payment_status = 'Success';
    await manager.save(current);
    order.order_status = 'Confirmed';
    await manager.save(order);

    // FR-69 / FR-71: payment notifications
    await this.notifyCustomer(manager, order, 'PAYMENT_SUCCESS', 'Payment successful',
      `Payment of ${current.amount} BDT for order #${order.order_id} was successful. Your order is confirmed.`);
    const merchantId = await getOrderMerchantId(manager, order.order_id);
    if (merchantId) {
      const notificationRepository = manager.getRepository(Notification);
      await notificationRepository.save(
        notificationRepository.create({
          type: 'PAYMENT_RECEIVED',
          title: 'Order paid',
          message: `Order #${order.order_id} has been paid (${current.amount} BDT). Please prepare it for pickup.`,
          merchantId,
          relatedOrderId: order.order_id,
        }),
      );
    }
    return 'paid';
  }

  private async notifyCustomer(
    manager: EntityManager,
    order: OrderEntity,
    type: string,
    title: string,
    message: string,
  ) {
    const notificationRepository = manager.getRepository(Notification);
    await notificationRepository.save(
      notificationRepository.create({
        type,
        title,
        message,
        user: { userId: order.user_id } as User,
        relatedOrderId: order.order_id,
      }),
    );
  }
}
