import { Transform } from 'class-transformer';
import { NEW_PIN } from '../../common/pin-rules.js';
import { Equals, IsBoolean, IsDateString, IsEmail, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[\p{L}\p{M}\s.,'()-]+$/u, {
    message: 'Full name can contain only letters, spaces and . , \' - ( )',
  })
  fullName: string;

  @IsString()
  @Matches(/^01\d{9}$/, {
    message: 'Mobile number must be a valid Bangladeshi number',
  })
  mobileNumber: string;

  // Stored in lower case, so A@x.com and a@x.com are the same account
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(254)
  email: string;

  // Only a real day like 2002-05-15. The database cannot store "1995" or 30 February
  @IsDateString({ strict: true }, { message: 'Enter a valid date of birth' })
  @Matches(/^(19|20)\d{2}-\d{2}-\d{2}$/, { message: 'Enter a valid date of birth' })
  dateOfBirth: string;

  @IsString()
  @Matches(NEW_PIN, {
    message: 'PIN must be 6 digits',
  })
  pin: string;

  @IsBoolean()
  @Equals(true, { message: 'You must accept the Terms and Conditions' })
  termsConsent: boolean;
}
