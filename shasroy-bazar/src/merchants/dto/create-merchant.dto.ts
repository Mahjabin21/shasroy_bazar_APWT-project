
import {
  IsNotEmpty,
  IsString,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { StoreLoginDto } from './store-login.dto.js';

// The store number and merchant PIN come from StoreLoginDto
export class CreateMerchantDto extends StoreLoginDto {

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
