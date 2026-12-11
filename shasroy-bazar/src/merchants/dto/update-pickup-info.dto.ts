import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

// FR-43: merchant pickup location and collection instructions
export class UpdatePickupInfoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  pickupAddress: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  pickupInstructions?: string;
}
