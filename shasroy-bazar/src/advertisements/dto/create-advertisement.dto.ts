
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateAdvertisementDto {
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  campaign_name: string;

  // only real web links; a "javascript:" link must never be saved (C08)
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'content_url must be a link starting with http:// or https://' },
  )
  content_url: string;

  @IsNotEmpty()
  @IsDateString()
  start_date: string;

  @IsNotEmpty()
  @IsDateString()
  end_date: string;

  @IsNotEmpty()
  // whole taka only; the largest amount that fits in the database
  @IsInt({ message: 'budget must be a whole number' })
  @Min(1)
  @Max(99999999)
  budget: number;
}
