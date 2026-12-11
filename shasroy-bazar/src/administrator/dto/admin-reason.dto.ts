import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// Reason recorded when an administrator suspends / deactivates / removes
export class AdminReasonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
