import { IsString, IsUUID, Matches } from 'class-validator';

export class ResendCodeDto {
  @IsUUID()
  registrationId: string;
}

export class VerifyRegistrationDto extends ResendCodeDto {
  @IsString()
  @Matches(/^\d{4,8}$/, { message: 'Enter the code from the email' })
  code: string;
}
