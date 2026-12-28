import { describe, expect, it } from 'vitest';
import { isEasyPin, NEW_PIN } from './pin-rules.js';

const person = { numbers: ['01711482916', '01822735046'], dateOfBirth: '1998-05-10' };

describe('PIN rules (FR-01, FR-05)', () => {
  it('a new PIN has exactly 6 digits', () => {
    expect(['739164', '000001'].every((p) => NEW_PIN.test(p))).toBe(true);
    expect(['1234', '12345', '1234567', '12345a', ' 73916', ''].some((p) => NEW_PIN.test(p))).toBe(false);
  });

  it.each(['000000', '111111', '123456', '654321', '567890', '098765', '890123', '121212', '123123', '112233', '998877', '159753', '147258', '123321'])(
    'refuses the easy PIN %s',
    (pin) => expect(isEasyPin(pin)).toBe(true),
  );

  it.each(['482916', '822735', '735046', '100598', '051098', '980510', '199805', '051998', '101998'])(
    'refuses %s, a part of the mobile number, store number or date of birth',
    (pin) => {
      expect(isEasyPin(pin, person)).toBe(true);
      expect(isEasyPin(pin)).toBe(false);
    },
  );

  it.each(['739164', '640275', '852073', '100200', '112234'])('accepts %s', (pin) => expect(isEasyPin(pin, person)).toBe(false));

  it('works when there is no date of birth', () => {
    expect(isEasyPin('739164', { numbers: [], dateOfBirth: null })).toBe(false);
  });

  it('refuses only a small part of all PINs', () => {
    const easy = Array.from({ length: 1_000_000 }, (_, i) => String(i).padStart(6, '0')).filter((p) => isEasyPin(p, person)).length;
    expect(easy).toBeLessThan(3000);
  });
});
