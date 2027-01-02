
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_ID } from '../../common/max-id.js';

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
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'evidenceUrl must be a link starting with http:// or https://' },
  )
  evidenceUrl?: string;

  @IsOptional()
  @IsIn(['PRODUCT', 'ORDER', 'PAYMENT', 'MERCHANT'])
  relatedEntityType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  relatedEntityId?: number;
}
