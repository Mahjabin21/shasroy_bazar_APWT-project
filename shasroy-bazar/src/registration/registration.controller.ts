import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { RegisterDto } from './dto/register.dto.js';
import { ResendCodeDto, VerifyRegistrationDto } from './dto/verify-registration.dto.js';
import { RegistrationService } from './registration.service.js';

// Every form and every new code sends an email, and the free email plan allows only 200 a month
const emailLimit = {
  default: { ttl: 60 * 60 * 1000, limit: () => Number(process.env.REGISTER_EMAILS_PER_HOUR || 30) },
};

// Open to everyone, so each IP address can send only a limited number of requests
@ApiTags('Auth')
@Controller('auth/register')
@UseGuards(ThrottlerGuard)
export class RegistrationController {
  constructor(private readonly registrationService: RegistrationService) {}

  // Step 1: send the form, get a code by email
  @ApiBody({
    schema: {
      example: {
        fullName: 'Test Customer',
        mobileNumber: '01712345678',
        email: 'customer@example.com',
        dateOfBirth: '2002-05-15',
        pin: '739164',
        termsConsent: true,
      },
    },
  })
  @Post()
  @Throttle(emailLimit)
  start(@Body() dto: RegisterDto) {
    return this.registrationService.start(dto);
  }

  // Step 2: enter the code, the account is created
  @ApiBody({
    schema: { example: { registrationId: '7d7ff3b2-3b0c-4a86-9f0e-0f3f7f1b2c11', code: '123456' } },
  })
  @Post('verify')
  verify(@Body() dto: VerifyRegistrationDto) {
    return this.registrationService.verify(dto);
  }

  // Send a new code
  @ApiBody({
    schema: { example: { registrationId: '7d7ff3b2-3b0c-4a86-9f0e-0f3f7f1b2c11' } },
  })
  @Post('resend')
  @Throttle(emailLimit)
  @HttpCode(200)
  resend(@Body() dto: ResendCodeDto) {
    return this.registrationService.resend(dto);
  }
}
