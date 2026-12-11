import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMarketPriceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  productName?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  unit: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  marketPrice: number;
}
