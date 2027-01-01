
import {
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../common/trim.js';

export class CreateBundleDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  bundleName: string;
}
