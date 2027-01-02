import { IsInt, IsNotEmpty, Max, Min } from 'class-validator';
import { MAX_ID } from '../../common/max-id.js';

export class AllocateDonationDto {
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  org_id: number;
}