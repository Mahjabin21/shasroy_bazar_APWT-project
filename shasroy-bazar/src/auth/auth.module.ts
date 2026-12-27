import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AdministratorModule } from '../administrator/administrator.module.js';
import { MerchantsModule } from '../merchants/merchants.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RevokedToken } from './entities/revoked-token.entity.js';
import { EmailOtp } from './entities/email-otp.entity.js';
import { EmailOtpService } from './email-otp.service.js';
import { EmailService } from './email.service.js';

@Module({
  imports: [
    UsersModule,
    ConfigModule,
    AdministratorModule,
    MerchantsModule,
    TypeOrmModule.forFeature([RevokedToken, EmailOtp]),

    PassportModule.register({
      defaultStrategy: 'jwt',
    }),

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret:
          configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '1d',
        },
      }),
    }),
  ],

controllers: [AuthController],
providers: [AuthService, EmailOtpService, EmailService, JwtStrategy],
exports: [JwtModule, PassportModule],
})
export class AuthModule {}