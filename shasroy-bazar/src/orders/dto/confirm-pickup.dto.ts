import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class ConfirmPickupDto {
  @ApiProperty({
    example: '483921',
    description: 'Six-digit pickup code provided by the customer',
  })
  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'Pickup code must contain exactly 6 digits',
  })
  pickup_code: string;
}
