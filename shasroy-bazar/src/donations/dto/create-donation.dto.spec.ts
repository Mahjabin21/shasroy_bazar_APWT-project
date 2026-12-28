import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateDonationDto } from './create-donation.dto.js';

// C08: a donation quantity is a whole number of at least 1 (FR-36, FR-37)
async function errorsFor(quantity: unknown) {
  const dto = plainToInstance(CreateDonationDto, { listing_id: 1, zone_id: 1, quantity: quantity });
  const errors = await validate(dto);
  return errors.filter((e) => e.property === 'quantity');
}

describe('CreateDonationDto quantity (FR-36, FR-37)', () => {
  it('accepts whole numbers of 1 or more', async () => {
    expect(await errorsFor(1)).toHaveLength(0);
    expect(await errorsFor(25)).toHaveLength(0);
  });

  it('refuses decimals, zero, negatives and text', async () => {
    expect(await errorsFor(1.5)).toHaveLength(1);
    expect(await errorsFor(0)).toHaveLength(1);
    expect(await errorsFor(-3)).toHaveLength(1);
    expect(await errorsFor('abc')).toHaveLength(1);
  });
});
