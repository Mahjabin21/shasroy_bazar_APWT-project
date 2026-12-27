import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';

export class SendEmailOtpDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(120)
  email: string;

  @IsString()
  @Matches(/^01\d{9}$/, {
    message: 'Mobile number must be a valid Bangladeshi number',
  })
  mobileNumber: string;
}
