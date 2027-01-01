import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateRefundDto {
  @IsInt()
  @Min(1)
  @Max(2147483647) // the largest id a PostgreSQL integer column can hold
  order_id: number;

  // spaces around the text are removed first, so a reason of only spaces is too short
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}
