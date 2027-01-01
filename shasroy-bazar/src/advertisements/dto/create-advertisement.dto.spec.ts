import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAdvertisementDto } from './create-advertisement.dto.js';

// C08: the banner link must be a real web link (FR-56)
async function errorsFor(contentUrl: string) {
  const dto = plainToInstance(CreateAdvertisementDto, {
    campaign_name: 'Winter Food Drive',
    content_url: contentUrl,
    start_date: '2027-01-10',
    end_date: '2027-01-20',
    budget: 500,
  });
  const errors = await validate(dto);
  return errors.filter((e) => e.property === 'content_url');
}

describe('CreateAdvertisementDto content_url (FR-56)', () => {
  it('accepts http and https links', async () => {
    expect(await errorsFor('https://example.com/banner.png')).toHaveLength(0);
    expect(await errorsFor('http://example.com/banner.png')).toHaveLength(0);
  });

  it('refuses javascript:, data: and links without http(s)://', async () => {
    expect(await errorsFor('javascript:alert(document.cookie)')).toHaveLength(1);
    expect(await errorsFor('data:text/html,<script>alert(1)</script>')).toHaveLength(1);
    expect(await errorsFor('example.com/banner.png')).toHaveLength(1);
    expect(await errorsFor('ftp://example.com/banner.png')).toHaveLength(1);
  });
});

describe('CreateAdvertisementDto budget (FR-56)', () => {
  async function budgetErrors(budget: unknown) {
    const dto = plainToInstance(CreateAdvertisementDto, { campaign_name: 'Winter Food Drive', content_url: 'https://example.com/a.png', start_date: '2027-01-10', end_date: '2027-01-20', budget });
    return (await validate(dto)).filter((e) => e.property === 'budget');
  }

  it('accepts whole taka', async () => {
    expect(await budgetErrors(1)).toHaveLength(0);
    expect(await budgetErrors(5000)).toHaveLength(0);
  });

  it('refuses decimals, zero, negatives, text and an amount that does not fit', async () => {
    for (const budget of [0.19, 500.5, 0, -5, 'abc', '', 100000000]) expect(await budgetErrors(budget)).toHaveLength(1);
  });
});
