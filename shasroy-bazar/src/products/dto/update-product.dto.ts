
import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto.js';

export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, [
    'merchantOriginalPrice',
    'mrp',
    'mrpPhotoUrl',
    'productName',
    'category',
    'unit',
    'zoneIds',
  ] as const),
  // an empty (null) quantity, date or expiry photo is refused, not sent to the database
  { skipNullProperties: false },
) {}
