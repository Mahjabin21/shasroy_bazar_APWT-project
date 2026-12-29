import { BadRequestException } from '@nestjs/common';

// Every new PIN has 6 digits. Older 4 or 5 digit PINs still log in until they are changed
export const NEW_PIN = /^\d{6}$/;

// These follow a line on the keypad or a simple mirror
const COMMON = ['159753', '357159', '147258', '258369', '147852', '123321', '321123', '456654', '654456', '789987'];

// A PIN that a stranger tries first: 111111, 123456, 121212, 112233, or a part of the person's own details
export function isEasyPin(pin: string, person: { numbers?: string[]; dateOfBirth?: string | Date | null } = {}) {
  const digits = pin.split('').map(Number);
  const steps = (by: number) => digits.every((d, i) => i === 0 || d === (digits[i - 1] + by + 10) % 10);

  const sameOrInOrder = steps(0) || steps(1) || steps(-1);
  const repeated = [2, 3].some((size) => pin === pin.slice(0, size).repeat(6 / size));
  const pairs = [0, 2, 4].every((i) => pin[i] === pin[i + 1]);
  if (sameOrInOrder || repeated || pairs || COMMON.includes(pin)) {
    return true;
  }

  if (person.numbers?.some((number) => number.includes(pin))) {
    return true;
  }

  // the database gives the date as text: 1998-05-10
  const date = (person.dateOfBirth instanceof Date) ? person.dateOfBirth.toISOString() : (person.dateOfBirth ?? '');
  const [year, month, day] = date.slice(0, 10).split('-');
  if (!day) {
    return false;
  }
  const yy = year.slice(2);
  return [day + month + yy, month + day + yy, yy + month + day, yy + day + month, year + month, month + year, day + year, year + day].includes(pin);
}

export function easyPinError() {
  return new BadRequestException(
    'This PIN is too easy to guess. Do not use repeated digits, digits in order, your mobile number or your date of birth.',
  );
}
