
import {
  IsInt,
  Min,
  Max,
} from 'class-validator';

export class AddBundleItemDto {
  @IsInt()
  @Min(1)
  listingId: number;

  // Orders accept only whole quantities, so a bundle with half a product could never be bought
  @IsInt({ message: 'Quantity in a bundle must be a whole number' })
  @Min(1)
  @Max(99999999)
  quantity: number;
}

