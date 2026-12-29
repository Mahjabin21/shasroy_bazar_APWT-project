import { IsIn, IsString, IsUUID, Matches } from 'class-validator';
import { NEW_PIN } from '../../common/pin-rules.js';

export class ForgotPinDto {
  @IsIn(['user', 'merchant'])
  loginType: 'user' | 'merchant';

  @IsString()
  @Matches(/^01\d{9}$/, { message: 'Mobile number must be a valid Bangladeshi number' })
  mobileNumber: string;
}

export class ResetPinDto {
  @IsUUID()
  resetId: string;

  @IsString()
  @Matches(/^\d{4,8}$/, { message: 'Enter the code from the email' })
  code: string;

  @IsString()
  @Matches(NEW_PIN, { message: 'PIN must be 6 digits' })
  pin: string;
}
