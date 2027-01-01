

import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsPositive,
  Matches,
  Max,
  IsDateString,
  MaxLength,
  IsArray,
  ArrayNotEmpty,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Trim } from '../../common/trim.js';

// the largest number the database columns can hold
const MAX_AMOUNT = 99999999.99;

// Photos are opened as links on the pages, so only http and https addresses are allowed
const PHOTO_LINK = /^https?:\/\/\S+$/i;

export class CreateProductDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  productName: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  quantityAvailable: number;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  unit: string;

  @IsOptional()
  @Matches(PHOTO_LINK, { message: 'Product photo must be a link starting with http:// or https://' })
  productPhotoUrl?: string;

  // strict: refuses dates that do not exist, for example 30 February
  @IsDateString({ strict: true })
  expiryDate: string;

  @Matches(PHOTO_LINK, { message: 'Expiry photo must be a link starting with http:// or https://' })
  expiryPhotoUrl: string;

   @Type(() => Number)
   @IsNumber({ maxDecimalPlaces: 2 })
   @IsPositive()
   @Max(MAX_AMOUNT)
   merchantOriginalPrice: number;

  // D-05: for packaged goods, the price printed on the pack (MRP) with a photo of it
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_AMOUNT)
  mrp?: number;

  @IsOptional()
  @Matches(PHOTO_LINK, { message: 'MRP photo must be a link starting with http:// or https://' })
  mrpPhotoUrl?: string;

  // FR-09 / FR-14: service zones where this listing is offered.
  // Optional: when omitted, all active zones assigned to the merchant are used.
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  zoneIds?: number[];
}
