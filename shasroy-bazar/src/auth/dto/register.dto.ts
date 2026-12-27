import {Equals,IsBoolean,IsDateString,IsEmail,IsNotEmpty,IsString,Matches,MaxLength} from 'class-validator';
import { Transform } from 'class-transformer';

export class RegisterDto {
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsString()
  @Matches(/^01\d{9}$/, {
    message: 'Mobile number must be a valid Bangladeshi number',
  })
  mobileNumber: string;

  // FR-01: verified with a code before the account is created
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(120)
  email: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code from your email' })
  emailOtp: string;

  @IsDateString()
  dateOfBirth: string;

  @IsString()
  @Matches(/^\d{4,6}$/, {
    message: 'PIN must contain 4 to 6 digits',
  })
  pin: string;

  @IsBoolean()
  @Equals(true, { message: 'You must accept the Terms and Conditions' })
  termsConsent: boolean;
}