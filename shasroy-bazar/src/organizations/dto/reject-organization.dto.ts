import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// FR-55: reason is mandatory when an organization application is rejected
export class RejectOrganizationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
