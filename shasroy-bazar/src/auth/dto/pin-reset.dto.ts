import { IsIn, IsString, IsUUID, Matches } from 'class-validator';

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
  @Matches(/^\d{4,6}$/, { message: 'PIN must contain 4 to 6 digits' })
  pin: string;
}
