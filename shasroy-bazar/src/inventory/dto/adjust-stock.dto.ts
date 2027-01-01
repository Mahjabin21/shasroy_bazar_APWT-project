import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, NotEquals } from 'class-validator';
import { Trim } from '../../common/trim.js';

export class AdjustStockDto {
  @ApiProperty({ example: 10, description: 'Positive to add stock, negative to remove stock' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @NotEquals(0)
  @Min(-99999999.99)
  @Max(99999999.99)
  quantity: number;

  @ApiProperty({ example: 'RESTOCK' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  reason: string;

  @ApiPropertyOptional({ example: 'Weekly supplier delivery' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
