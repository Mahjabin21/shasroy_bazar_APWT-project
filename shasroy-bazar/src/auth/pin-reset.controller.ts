import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { ForgotPinDto, ResetPinDto } from './dto/pin-reset.dto.js';
import { PinResetService } from './pin-reset.service.js';

// Every code uses one of the 200 emails a month, the same limit as the registration
const emailLimit = {
  default: { ttl: 60 * 60 * 1000, limit: () => Number(process.env.REGISTER_EMAILS_PER_HOUR || 30) },
};

// Open to everyone, because a person who forgot the PIN cannot log in. Each IP address has a request limit
@ApiTags('Auth')
@Controller('auth')
@UseGuards(ThrottlerGuard)
export class PinResetController {
  constructor(private readonly pinResetService: PinResetService) {}

  // Step 1: a code goes to the email of the account
  @ApiBody({ schema: { example: { loginType: 'user', mobileNumber: '01712345678' } } })
  @Post('forgot-pin')
  @Throttle(emailLimit)
  @HttpCode(200)
  forgotPin(@Body() dto: ForgotPinDto) {
    return this.pinResetService.start(dto);
  }

  // Step 2: the right code sets the new PIN
  @ApiBody({
    schema: { example: { resetId: '7d7ff3b2-3b0c-4a86-9f0e-0f3f7f1b2c11', code: '123456', pin: '739164' } },
  })
  @Post('reset-pin')
  @HttpCode(200)
  resetPin(@Body() dto: ResetPinDto) {
    return this.pinResetService.finish(dto);
  }
}
