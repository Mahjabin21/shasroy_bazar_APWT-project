import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDiscountRuleDto {
  // Leave empty for the platform default rule
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  // FR-26 / BR-07: approved band is 70%-80% below market price
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(70)
  @Max(80)
  discountPercent: number;
}
