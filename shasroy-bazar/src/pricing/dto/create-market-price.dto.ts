import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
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
}
