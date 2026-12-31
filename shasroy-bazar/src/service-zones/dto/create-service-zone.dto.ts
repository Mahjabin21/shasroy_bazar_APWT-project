import { Trim } from '../../common/trim.js';
import {IsString,IsNotEmpty,IsOptional,IsIn,MaxLength,} from 'class-validator';

export class CreateServiceZoneDto {

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  zoneName: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  boundaryDefinition: string;

  @IsOptional()
  @IsString()
  @IsIn(['active', 'inactive'])
  zoneStatus?: string;
}