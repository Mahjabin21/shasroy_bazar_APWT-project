import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

// The largest number a PostgreSQL integer column can hold
const MAX_INTEGER = 2147483647;

export class SetPurchaseLimitDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  listing_id: number;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  max_quantity: number;

  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly'])
  period_type?: string;
}
