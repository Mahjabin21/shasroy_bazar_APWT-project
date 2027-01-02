import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/trim.js';
import { MAX_PRICE_LIST_ROWS } from '../price-list.js';

export class ConfirmedChangeDto {
  @IsInt()
  @Min(1)
  line: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  lastPrice: number;
}

export class ImportPriceListDto {
  // Where the list comes from, for example "TCB daily report"
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  sourceName: string;

  // The date printed on the report
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'priceDate must look like 2026-12-30' })
  priceDate: string;

  // The text of the CSV file
  @IsString()
  @IsNotEmpty()
  @MaxLength(80000)
  csv: string;

  // Changes of more than 30% that the admin has seen and accepted
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PRICE_LIST_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ConfirmedChangeDto)
  confirmedChanges?: ConfirmedChangeDto[];
}
