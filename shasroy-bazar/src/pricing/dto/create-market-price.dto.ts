import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../common/trim.js';

export class CreateMarketPriceDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category: string;

  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  productName?: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  unit: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99999999.99)
  marketPrice: number;

  // Where the price comes from, for example "Shop visit, Karwan Bazar"
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  sourceName?: string;

  // The day the price was seen. Empty means today
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'priceDate must look like 2026-12-30' })
  priceDate?: string;

  // For a change of more than 30%: the last price that the admin saw when accepting it
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  confirmedLastPrice?: number;
}
