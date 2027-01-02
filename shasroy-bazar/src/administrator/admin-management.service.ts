import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { NotificationService } from '../notification/notification.service.js';
import { User } from '../users/entities/user.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { MerchantDocument } from '../merchants/entities/merchant-document.entity.js';
import {
  Product,
  ProductListingStatus,
} from '../products/entities/product.entity.js';
import { PaymentEntity } from '../payment/entities/payment.entity.js';
import { todayInDhaka } from '../common/today.js';

// Administration and monitoring (FR-63 .. FR-68) added by the FR audit.
// Kept separate from AdministratorService so existing code is unchanged.
@Injectable()
export class AdminManagementService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Merchant)
    private readonly merchantRepository: Repository<Merchant>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    private readonly dataSource: DataSource,
    private readonly notificationService: NotificationService,
  ) {}

  // ---------------- FR-63 User management ----------------
  async getUsers(status?: string) {
    const users = await this.userRepository.find({
      where: status ? { accountStatus: status } : {},
      order: { userId: 'ASC' },
    });
    return {
      total: users.length,
      users: users.map((u) => ({
        userId: u.userId,
        fullName: u.fullName,
        mobileNumber: u.mobileNumber,
        registrationStatus: u.registrationStatus,
        ekycStatus: u.ekycStatus,
        accountStatus: u.accountStatus,
        createdAt: u.createdAt,
      })),
    };
  }

  private async findUser(userId: number) {
    const user = await this.userRepository.findOne({ where: { userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  async suspendUser(userId: number, reason: string) {
    const user = await this.findUser(userId);
    if (user.accountStatus === 'suspended') {
      throw new BadRequestException('User is already suspended');
    }
    user.accountStatus = 'suspended';
    await this.userRepository.save(user);
    await this.notificationService.notifyUser(
      userId,
      'ACCOUNT_SUSPENDED',
      'Account suspended',
      `Your account was suspended. Reason: ${reason}`,
    );
    return { message: `User ${userId} suspended`, accountStatus: user.accountStatus };
  }

  async reactivateUser(userId: number) {
    const user = await this.findUser(userId);
    if (user.accountStatus === 'active') {
      throw new BadRequestException('User is already active');
    }
    user.accountStatus = 'active';
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await this.userRepository.save(user);
    await this.notificationService.notifyUser(
      userId,
      'ACCOUNT_REACTIVATED',
      'Account reactivated',
      'Your account has been reactivated.',
    );
    return { message: `User ${userId} reactivated`, accountStatus: user.accountStatus };
  }

  // ---------------- FR-12 / FR-64 Merchant management ----------------
  private async findMerchant(merchantId: number) {
    const merchant = await this.merchantRepository.findOne({
      where: { merchantId },
    });
    if (!merchant) {
      throw new NotFoundException(`Merchant ${merchantId} not found`);
    }
    return merchant;
  }

  private async setMerchantStatus(
    merchantId: number,
    allowedFrom: string[],
    newStatus: string,
    reason: string | null,
  ) {
    const merchant = await this.findMerchant(merchantId);
    if (!allowedFrom.includes(merchant.status)) {
      throw new BadRequestException(
        `Cannot change merchant status from ${merchant.status} to ${newStatus}`,
      );
    }
    merchant.statusBeforeDeactivation = newStatus === 'deactivated' ? merchant.status : null;
    merchant.status = newStatus;
    merchant.reviewReason = reason;
    merchant.reviewedAt = new Date();
    await this.merchantRepository.save(merchant);
    await this.notificationService.notifyMerchant(
      merchantId,
      `MERCHANT_${newStatus.toUpperCase()}`,
      'Merchant account status changed',
      `Your merchant account is now ${newStatus}.${reason ? ' Reason: ' + reason : ''}`,
    );
    // Existing orders and history are kept (FR-13).
    return { message: `Merchant ${merchantId} is now ${newStatus}`, status: newStatus };
  }

  suspendMerchant(merchantId: number, reason: string) {
    return this.setMerchantStatus(merchantId, ['approved'], 'suspended', reason);
  }

  deactivateMerchant(merchantId: number, reason: string) {
    return this.setMerchantStatus(
      merchantId,
      ['approved', 'suspended', 'rejected'],
      'deactivated',
      reason,
    );
  }

  async reactivateMerchant(merchantId: number) {
    // A rejected store was never approved, so it goes back to rejected and its owner can apply again
    const merchant = await this.findMerchant(merchantId);
    if (merchant.status === 'deactivated' && merchant.statusBeforeDeactivation === 'rejected') {
      return this.setMerchantStatus(
        merchantId,
        ['deactivated'],
        'rejected',
        'Your application was rejected earlier. Correct it and send it again',
      );
    }
    return this.setMerchantStatus(
      merchantId,
      ['suspended', 'deactivated'],
      'approved',
      null,
    );
  }

  // FR-11: administrator reviews submitted documents
  async getMerchantDocuments(merchantId: number) {
    await this.findMerchant(merchantId);
    const documents = await this.dataSource
      .getRepository(MerchantDocument)
      .find({ where: { merchantId }, order: { submittedAt: 'DESC' } });
    return { merchantId, total: documents.length, documents };
  }

  // ---------------- FR-17 / FR-65 Product moderation ----------------
  private async changeListing(
    listingId: number,
    allowedFrom: ProductListingStatus[],
    newStatus: ProductListingStatus,
    reason: string | null,
  ) {
    const product = await this.productRepository.findOne({
      where: { listingId },
    });
    if (!product) {
      throw new NotFoundException(`Product listing ${listingId} not found`);
    }
    if (!allowedFrom.includes(product.listingStatus)) {
      throw new BadRequestException(
        `Cannot change listing from ${product.listingStatus} to ${newStatus}`,
      );
    }
    if (newStatus === ProductListingStatus.ACTIVE) {
      if (String(product.expiryDate) < todayInDhaka()) {
        throw new BadRequestException('An expired listing cannot be restored');
      }
    }
    product.listingStatus = newStatus;
    // a restored listing has no reason, so the old one goes away
    product.reviewReason = reason;
    product.reviewedAt = new Date();
    await this.productRepository.save(product);
    await this.notificationService.notifyMerchant(
      product.merchantId,
      `LISTING_${newStatus}`,
      'Listing status changed',
      `Your listing "${product.productName}" is now ${newStatus}.${reason ? ' Reason: ' + reason : ''}`,
      listingId,
    );
    return {
      message: `Listing ${listingId} is now ${newStatus}`,
      listingStatus: newStatus,
    };
  }

  suspendListing(listingId: number, reason: string) {
    return this.changeListing(
      listingId,
      [ProductListingStatus.ACTIVE],
      ProductListingStatus.SUSPENDED,
      reason,
    );
  }

  restoreListing(listingId: number) {
    return this.changeListing(
      listingId,
      [ProductListingStatus.SUSPENDED],
      ProductListingStatus.ACTIVE,
      null,
    );
  }

  removeListing(listingId: number, reason: string) {
    return this.changeListing(
      listingId,
      [ProductListingStatus.ACTIVE, ProductListingStatus.SUSPENDED],
      ProductListingStatus.REMOVED,
      reason,
    );
  }

  // ---------------- FR-66 Payment monitoring ----------------
  async getPayments(filters: { status?: string; method?: string }) {
    const query = this.dataSource
      .getRepository(PaymentEntity)
      .createQueryBuilder('payment')
      .leftJoinAndSelect('payment.order', 'order')
      .orderBy('payment.initiated_at', 'DESC');
    if (filters.status) {
      query.andWhere('payment.payment_status = :status', { status: filters.status });
    }
    if (filters.method) {
      query.andWhere('payment.payment_method = :method', { method: filters.method });
    }
    const payments = await query.getMany();
    return {
      total: payments.length,
      payments: payments.map((p) => ({
        payment_id: p.payment_id,
        order_id: p.order_id,
        user_id: p.order?.user_id,
        amount: p.amount,
        payment_method: p.payment_method,
        payment_status: p.payment_status,
        provider_txn_id: p.provider_txn_id,
        initiated_at: p.initiated_at,
        confirmed_at: p.confirmed_at,
      })),
    };
  }

  // ---------------- FR-67 Payment gateway supervision ----------------
  // Integration status is reported honestly: SSLCommerz runs in its sandbox (test money),
  // the other methods are demo payments, so they are reported as SIMULATED.
  async getPaymentChannels() {
    const channels = ['SSLCommerz', 'bKash', 'Nagad', 'Card', 'Bank Transfer'];
    const sslcommerzReady = Boolean(process.env.SSLCZ_STORE_ID && process.env.SSLCZ_STORE_PASSWORD);
    const orderStats: any[] = await this.dataSource.query(`
      SELECT payment_method,
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE payment_status = 'Success')::int AS success,
             COUNT(*) FILTER (WHERE payment_status = 'Failed')::int AS failed,
             COUNT(*) FILTER (WHERE payment_status = 'Refunded')::int AS refunded,
             COUNT(*) FILTER (WHERE payment_status = 'Pending')::int AS pending,
             COUNT(*) FILTER (WHERE payment_status = 'Under Review')::int AS under_review,
             COUNT(*) FILTER (WHERE payment_status = 'Cancelled')::int AS cancelled,
             COUNT(*) FILTER (WHERE payment_status = 'Needs Refund')::int AS needs_refund,
             MAX(initiated_at) AS last_transaction_at
      FROM "Payment" GROUP BY payment_method`);
    const adStats: any[] = await this.dataSource.query(`
      SELECT payment_method,
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE payment_status = 'Success')::int AS success,
             COUNT(*) FILTER (WHERE payment_status = 'Failed')::int AS failed
      FROM advertising_payment GROUP BY payment_method`);

    return {
      gatewayMode: sslcommerzReady ? 'SANDBOX' : 'SIMULATED',
      note: sslcommerzReady
        ? 'Online payments use the SSLCommerz sandbox (test money). The other methods are demo payments. No real money moves.'
        : 'SSLCommerz is not set up on this server, so only demo payments work. No real money moves.',
      channels: channels.map((method) => {
        const o = orderStats.find((s) => s.payment_method === method);
        const a = adStats.find((s) => s.payment_method === method);
        const total = (o?.total ?? 0) + (a?.total ?? 0);
        // a refunded payment went through first, so it is not a failure of the channel
        const success = (o?.success ?? 0) + (o?.refunded ?? 0) + (a?.success ?? 0);
        // a payment that is still open is not a success or a failure yet
        const finished = total - (o?.pending ?? 0) - (o?.under_review ?? 0);
        const sslcommerzStatus = sslcommerzReady ? 'SANDBOX' : 'NOT SET UP';
        return {
          paymentMethod: method,
          integrationStatus: method === 'SSLCommerz' ? sslcommerzStatus : 'SIMULATED',
          orderPayments: o ?? { total: 0, success: 0, failed: 0, refunded: 0, pending: 0, under_review: 0, cancelled: 0, needs_refund: 0 },
          advertisingPayments: a ?? { total: 0, success: 0, failed: 0 },
          successRate: finished ? Math.round((success / finished) * 1000) / 10 : null,
          lastTransactionAt: o?.last_transaction_at ?? null,
        };
      }),
    };
  }

  // ---------------- FR-68 Reporting ----------------
  private async groupCount(table: string, column: string) {
    const rows: any[] = await this.dataSource.query(
      `SELECT ${column} AS key, COUNT(*)::int AS count FROM ${table} GROUP BY ${column}`,
    );
    return Object.fromEntries(rows.map((r) => [r.key ?? 'null', r.count]));
  }

  async getSummaryReport() {
    const one = async (sql: string) => (await this.dataSource.query(sql))[0];
    const sales = await one(`
      SELECT COALESCE(SUM(amount) FILTER (WHERE payment_status = 'Success'), 0)::numeric(12,2) AS gross_sales,
             COALESCE(SUM(amount) FILTER (WHERE payment_status = 'Refunded'), 0)::numeric(12,2) AS refunded
      FROM "Payment"`);
    // a bundle counts as the products inside it: 2 packs of milk and bread are 4 units
    const itemsCollected = await one(`
      SELECT COALESCE(SUM(oi.quantity * COALESCE(b.units, 1)), 0)::int AS units
      FROM "Order_Item" oi JOIN "Order" o ON o.order_id = oi.order_id
      LEFT JOIN (SELECT bundle_id, SUM(quantity) AS units FROM bundle_item GROUP BY bundle_id) b
        ON b.bundle_id = oi.bundle_id
      WHERE o.order_status = 'Picked Up'`);
    const donated = await one(`
      SELECT COALESCE(SUM(quantity), 0)::numeric(12,2) AS units
      FROM donation WHERE donation_status IN ('allocated', 'delivered')`);
    const adRevenue = await one(`
      SELECT COALESCE(SUM(amount), 0)::numeric(12,2) AS total FROM advertising_revenue_record`);
    const expiryRemovals = await one(`SELECT COUNT(*)::int AS count FROM expiry_removal_record`);

    return {
      generatedAt: new Date(),
      users: {
        byAccountStatus: await this.groupCount('users', 'account_status'),
        byEkycStatus: await this.groupCount('users', 'ekyc_status'),
      },
      merchants: await this.groupCount('merchants', 'status'),
      products: {
        byListingStatus: await this.groupCount('product_listing', 'listing_status'),
        byModerationStatus: await this.groupCount('product_listing', 'moderation_status'),
      },
      orders: await this.groupCount('"Order"', 'order_status'),
      sales: {
        grossSales: sales.gross_sales,
        refunded: sales.refunded,
        unitsCollected: itemsCollected.units,
      },
      payments: await this.groupCount('"Payment"', 'payment_status'),
      donations: {
        byStatus: await this.groupCount('donation', 'donation_status'),
        unitsAllocatedOrHandedOver: donated.units,
      },
      expiryRemovals: expiryRemovals.count,
      complaints: await this.groupCount('complaints', 'status'),
      advertisingRevenue: adRevenue.total,
    };
  }
}
