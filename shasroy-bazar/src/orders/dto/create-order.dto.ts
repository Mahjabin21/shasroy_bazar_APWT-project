
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';

import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

// The largest id a PostgreSQL integer column can hold
const MAX_ID = 2147483647;

@ValidatorConstraint({ name: 'orderItemIdentifier', async: false })
export class OrderItemIdentifierValidator
  implements ValidatorConstraintInterface
{
  validate(_: any, args: ValidationArguments): boolean {
    const item = args.object as OrderItemDto;

    const hasListingId = Number.isInteger(item.listing_id);
    const hasBundleId = Number.isInteger(item.bundle_id);

    return hasListingId !== hasBundleId;
  }

  defaultMessage(): string {
    return 'Provide either listing_id or bundle_id, but not both.';
  }
}

export class OrderItemDto {
  @ApiPropertyOptional({
    example: 12,
    description: 'Product listing ID. Provide this OR bundle_id.',
  })
  @IsOptional()
  @Transform(({ value }) => value ?? undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  listing_id?: number;

  @ApiPropertyOptional({
    example: 5,
    description: 'Product bundle ID. Provide this OR listing_id.',
  })
  @IsOptional()
  @Transform(({ value }) => value ?? undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  bundle_id?: number;

  @ApiProperty({
    example: 2,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({
    example: 25.5,
    description: 'Optional display price. Server-side price is authoritative.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unit_price?: number;

  @Validate(OrderItemIdentifierValidator)
  private readonly orderItemIdentifierCheck?: boolean;
}

export class CreateOrderDto {
  @ApiProperty({
    example: 3,
    description: 'Service zone ID',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  zone_id: number;

  @ApiPropertyOptional({
    enum: ['pickup'],
    default: 'pickup',
  })
  @IsOptional()
  @IsIn(['pickup'])
  fulfillment_type?: string;

  @ApiProperty({
    type: [OrderItemDto],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  // delivery_address / recipient_phone removed: Release 1 is pickup-only
  // (FR-72..FR-80 delivery is out of scope).
}
