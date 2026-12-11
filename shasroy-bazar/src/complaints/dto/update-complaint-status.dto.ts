import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

import { ComplaintStatus } from '../entities/complaint.entity.js';

export class UpdateComplaintStatusDto {
  @IsIn(Object.values(ComplaintStatus))
  status: ComplaintStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  resolutionNotes?: string;
}