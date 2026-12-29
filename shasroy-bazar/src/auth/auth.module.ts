import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { PinResetController } from './pin-reset.controller.js';
import { PinResetService } from './pin-reset.service.js';
import { PinReset } from './entities/pin-reset.entity.js';
import { MailModule } from '../mail/mail.module.js';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AdministratorModule } from '../administrator/administrator.module.js';
import { MerchantsModule } from '../merchants/merchants.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RevokedToken } from './entities/revoked-token.entity.js';

@Module({
  imports: [
    UsersModule,
    ConfigModule,
    AdministratorModule,
    MerchantsModule,
    MailModule,
    TypeOrmModule.forFeature([RevokedToken, PinReset]),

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

controllers: [AuthController, PinResetController],
providers: [AuthService, PinResetService, JwtStrategy],
exports: [JwtModule, PassportModule],
})
export class AuthModule {}