import { IsInt, IsNotEmpty, Min } from 'class-validator';

export class CreateDonationDto {
  @IsNotEmpty()
  @IsInt()
  listing_id: number;

  @IsNotEmpty()
  @IsInt()
  zone_id: number;

  // whole units only, the same rule as order quantities (C08)
  @IsNotEmpty()
  @IsInt({ message: 'quantity must be a whole number' })
  @Min(1)
  quantity: number;
}