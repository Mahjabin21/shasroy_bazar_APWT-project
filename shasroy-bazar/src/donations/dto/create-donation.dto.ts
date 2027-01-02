import { IsInt, IsNotEmpty, Max, Min } from 'class-validator';
import { MAX_ID } from '../../common/max-id.js';

export class CreateDonationDto {
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  listing_id: number;

  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  zone_id: number;

  // whole units only, the same rule as order quantities (C08)
  @IsNotEmpty()
  @IsInt({ message: 'quantity must be a whole number' })
  @Min(1)
  quantity: number;
}