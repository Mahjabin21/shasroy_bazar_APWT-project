
import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from './auth/auth.module.js';
import { RegistrationModule } from './registration/registration.module.js';
import { UsersModule } from './users/users.module.js';
import { EkycModule } from './ekyc/ekyc.module.js';
import { ServiceZonesModule } from './service-zones/service-zones.module.js';
import { MerchantsModule } from './merchants/merchants.module.js';
import { MerchantZonesModule } from './merchant-zones/merchant-zones.module.js';
import { AdministratorModule } from './administrator/administrator.module.js';
import { NotificationModule } from './notification/notification.module.js';

import { databaseSsl } from './common/deploy-settings.js';
import { LoggerMiddleware } from './common/middleware/logger.middleware.js';
import { ExpiryModule } from './expiry/expiry.module.js';
import { ProductsModule } from './products/products.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { BundlesModule } from './bundles/bundles.module.js';
import { PaymentsModule } from './payment/payment.module.js';
import { InventoryModule } from './inventory/inventory.module.js';

import { PurchaseLimitsModule } from './purchase-limits/purchase-limits.module.js';
import { RefundsModule } from './refunds/refunds.module.js';

import { OrganizationsModule } from './organizations/organizations.module.js';
import { AdvertisementsModule } from './advertisements/advertisements.module.js';
import { DonationsModule } from './donations/donations.module.js';
import { AdvertisingRevenueModule } from './advertising-revenue/advertising-revenue.module.js';
import { ComplaintsModule } from './complaints/complaints.module.js';
import { ScheduleModule } from '@nestjs/schedule';
import { PricingModule } from './pricing/pricing.module.js';
import { ActionLogModule } from './action-log/action-log.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // FR-19 / FR-46: enables the @Cron jobs (expiry monitoring, reservation release)
    ScheduleModule.forRoot(),

    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE,
      ssl: databaseSsl(),
      autoLoadEntities: true,
      // Tables are changed only by migrations (npm run migration:run)
      synchronize: false,
    }),

    AuthModule,
    RegistrationModule,
    UsersModule,
    EkycModule,
    ServiceZonesModule,
    MerchantsModule,
    MerchantZonesModule,
    AdministratorModule,
    NotificationModule,

    ExpiryModule,
    ProductsModule,
    OrdersModule,
    BundlesModule,
    PaymentsModule,
    InventoryModule,

    PurchaseLimitsModule,
    RefundsModule,
    OrganizationsModule,
    AdvertisementsModule,
    AdvertisingRevenueModule,
    DonationsModule,
    ComplaintsModule,
    PricingModule,
    ActionLogModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
