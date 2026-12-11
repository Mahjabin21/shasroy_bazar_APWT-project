
import {
  IsNotEmpty,
  IsString,
  IsOptional,
  MaxLength,
  Matches,
} from 'class-validator';

export class CreateMerchantDto {

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  businessName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  businessCategory: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  contactPerson: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(15)
  // FR-10: contact phone must be a valid Bangladeshi mobile number
  @Matches(/^01\d{9}$/, {
    message: 'Contact phone must be a valid Bangladeshi mobile number',
  })
  contactPhone: string;

  @IsOptional()
  @IsString()
  tradeLicenseRef?: string;

  // FR-43: optional pickup location and instructions
  @IsOptional()
  @IsString()
  @MaxLength(255)
  pickupAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  pickupInstructions?: string;
}
