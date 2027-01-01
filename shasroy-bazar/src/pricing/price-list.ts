import { BadRequestException } from '@nestjs/common';

export const MAX_PRICE = 99999999.99;
export const MAX_PRICE_LIST_ROWS = 500;

const COLUMNS = ['category', 'productname', 'unit', 'lowestprice', 'highestprice'];
const HEADER = 'category,productName,unit,lowestPrice,highestPrice';

export type PriceListRow = {
  line: number;
  category: string;
  productName: string;
  unit: string;
  lowestPrice: number;
  highestPrice: number;
};

// Splits one line of the file. A value may be in "quotes" when it has a comma inside.
function splitLine(text: string): string[] {
  const values: string[] = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (text[i] === ',' && !quoted) {
      values.push(value);
      value = '';
    } else {
      value += text[i];
    }
  }
  values.push(value);
  return values.map((v) => v.trim().replace(/ +/g, ' '));
}

// "62.50" becomes 62.5; everything that is not a plain price becomes 0
function readPrice(text: string): number {
  const price = /^\d{1,8}(\.\d{1,2})?$/.test(text) ? Number(text) : 0;
  return price <= MAX_PRICE ? price : 0;
}

function hasControlCharacter(text: string): boolean {
  return /\p{Cc}/u.test(text);
}

// The same product written with other capital letters is still the same product
export function priceKey(category: string, productName: string | null, unit: string): string {
  return JSON.stringify([category, productName ?? '', unit]).toLowerCase();
}

// Reads the price list that the admin made from the TCB daily report.
// One wrong line refuses the whole file, so a half-read list never becomes a price.
export function readPriceList(csv: string): PriceListRow[] {
  const lines = csv
    .replace(/^\uFEFF/, '') // Excel puts an invisible mark in front of the first letter
    .split(/\r\n|\n|\r/)
    .map((text, index) => ({ text, line: index + 1 }))
    .filter((l) => l.text.replaceAll(',', '').trim() !== '');

  const header = lines.length ? splitLine(lines[0].text).map((h) => h.toLowerCase()) : [];
  const places = COLUMNS.map((name) => header.indexOf(name));
  if (places.includes(-1)) {
    throw new BadRequestException(`The first line of the file must be: ${HEADER}`);
  }

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    throw new BadRequestException('The file has no prices.');
  }
  if (dataLines.length > MAX_PRICE_LIST_ROWS) {
    throw new BadRequestException(`One file can have ${MAX_PRICE_LIST_ROWS} prices at most.`);
  }

  const rows: PriceListRow[] = [];
  const problems: string[] = [];
  const seen = new Map<string, number>();

  for (const { text, line } of dataLines) {
    const values = splitLine(text);
    const [category, productName, unit, lowest, highest] = places.map((place) => values[place] ?? '');
    const lowestPrice = readPrice(lowest);
    const highestPrice = readPrice(highest);
    const key = priceKey(category, productName, unit);
    const firstLine = seen.get(key);

    if (values.length !== header.length) {
      problems.push(`Line ${line}: ${header.length} values are needed, but it has ${values.length}`);
    } else if (!category || !productName || !unit) {
      problems.push(`Line ${line}: category, product name and unit are required`);
    } else if (category.length > 100 || productName.length > 150 || unit.length > 30 || hasControlCharacter(text)) {
      problems.push(`Line ${line}: a name is too long or has a letter that cannot be saved`);
    } else if (lowestPrice <= 0 || highestPrice <= 0) {
      problems.push(`Line ${line}: prices must be plain numbers above 0, for example 62.50`);
    } else if (lowestPrice > highestPrice) {
      problems.push(`Line ${line}: the lowest price is higher than the highest price`);
    } else if (firstLine) {
      problems.push(`Line ${line}: ${productName} is already on line ${firstLine}`);
    } else {
      seen.set(key, line);
      rows.push({ line, category, productName, unit, lowestPrice, highestPrice });
    }
  }

  if (problems.length > 0) {
    const more = problems.length > 5 ? [`and ${problems.length - 5} more`] : [];
    throw new BadRequestException(['Nothing was saved', ...problems.slice(0, 5), ...more]);
  }
  return rows;
}

// D-05: the middle of the lowest and the highest price, counted in paisa
export function middlePrice(lowest: number, highest: number): number {
  return Math.round((Math.round(lowest * 100) + Math.round(highest * 100)) / 2) / 100;
}
