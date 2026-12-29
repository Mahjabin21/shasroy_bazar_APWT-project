import { IsString, Matches } from 'class-validator';
import { NEW_PIN } from '../../common/pin-rules.js';

// The store's own login: a different number from the customer account, and a 6-digit PIN
export class StoreLoginDto {
  @IsString()
  // FR-10: contact phone must be a valid Bangladeshi mobile number
  @Matches(/^01\d{9}$/, {
    message: 'Contact phone must be a valid Bangladeshi mobile number',
  })
  contactPhone: string;

  @IsString()
  @Matches(NEW_PIN, {
    message: 'Merchant PIN must be 6 digits',
  })
  pin: string;
}
