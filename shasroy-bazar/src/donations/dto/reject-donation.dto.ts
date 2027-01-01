import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.js';

export class RejectDonationDto {
  @Trim()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  rejection_reason: string;
}