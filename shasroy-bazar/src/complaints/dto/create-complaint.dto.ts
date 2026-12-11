
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { Type } from 'class-transformer';

export class CreateComplaintDto {
  @IsIn(['PRODUCT', 'ORDER', 'PAYMENT', 'MERCHANT', 'OTHER'])
  category: string;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject: string;

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @IsOptional()
  @IsUrl()
  evidenceUrl?: string;

  @IsOptional()
  @IsIn(['PRODUCT', 'ORDER', 'PAYMENT', 'MERCHANT'])
  relatedEntityType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  relatedEntityId?: number;
}
