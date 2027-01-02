import { describe, expect, it } from 'vitest';
import { MAX_PRICE_LIST_ROWS, middlePrice, readPriceList } from './price-list.js';

const HEADER = 'category,productName,unit,lowestPrice,highestPrice';

// all messages of a refused file as one text
function problemsOf(csv: string): string {
  try {
    readPriceList(csv);
  } catch (err) {
    return [(err as { response: { message: string | string[] } }).response.message].flat().join(' | ');
  }
  return '';
}

describe('price list file (D-05)', () => {
  it('reads a file from Excel: hidden first letter, Windows lines, empty lines, quotes and Bangla', () => {
    const rows = readPriceList(`\uFEFF${HEADER}\r\nGrains,"Rice, fine",kg,62,75.50\r\n,,,,\r\n\r\nসবজি,পেঁয়াজ,kg,40,50\r\n`);
    expect(rows).toEqual([
      { line: 2, category: 'Grains', productName: 'Rice, fine', unit: 'kg', lowestPrice: 62, highestPrice: 75.5 },
      { line: 5, category: 'সবজি', productName: 'পেঁয়াজ', unit: 'kg', lowestPrice: 40, highestPrice: 50 },
    ]);
  });

  it('finds the columns by name, in any order', () => {
    const rows = readPriceList('Unit,HighestPrice,LowestPrice,ProductName,Category\nkg,80,60,Rice,Grains');
    expect(rows[0]).toMatchObject({ category: 'Grains', productName: 'Rice', unit: 'kg', lowestPrice: 60, highestPrice: 80 });
  });

  it.each([
    ['an empty file', '', 'first line'],
    ['a missing column', 'category,productName,unit,lowestPrice\nGrains,Rice,kg,60', 'first line'],
    ['only the first line', HEADER, 'no prices'],
    ['a missing value', `${HEADER}\nGrains,Rice,kg,60`, 'Line 2: 5 values'],
    ['an empty product name', `${HEADER}\nGrains, ,kg,60,80`, 'Line 2: category, product name and unit'],
    ['a price of 0', `${HEADER}\nGrains,Rice,kg,0,80`, 'Line 2: prices'],
    ['a negative price', `${HEADER}\nGrains,Rice,kg,-60,80`, 'Line 2: prices'],
    ['a price with letters', `${HEADER}\nGrains,Rice,kg,1e5,80`, 'Line 2: prices'],
    ['a price with a comma', `${HEADER}\nGrains,Rice,kg,"1,200",1300`, 'Line 2: prices'],
    ['the lowest price above the highest', `${HEADER}\nGrains,Rice,kg,80,60`, 'Line 2: the lowest'],
    ['the same product twice', `${HEADER}\nGrains,Rice,kg,60,80\ngrains,RICE,KG,60,80`, 'Line 3: RICE is already on line 2'],
    ['a letter the database cannot save', `${HEADER}\nGrains,Ri\u0000ce,kg,60,80`, 'cannot be saved'],
    ['a name that is too long', `${HEADER}\nGrains,${'a'.repeat(151)},kg,60,80`, 'too long'],
    ['too many lines', `${HEADER}\n${'Grains,Rice,kg,60,80\n'.repeat(MAX_PRICE_LIST_ROWS + 1)}`, 'at most'],
  ])('refuses %s', (_name, csv, message) => {
    expect(problemsOf(csv)).toContain(message);
  });

  it('shows the first problems and counts the rest', () => {
    expect(problemsOf(`${HEADER}\n${'Grains,Rice,kg,0,0\n'.repeat(8)}`)).toContain('and 3 more');
  });

  it('uses the middle of the lowest and the highest price', () => {
    expect(middlePrice(60, 80)).toBe(70);
    expect(middlePrice(62, 75.5)).toBe(68.75);
    expect(middlePrice(0.1, 0.2)).toBe(0.15);
  });
});
