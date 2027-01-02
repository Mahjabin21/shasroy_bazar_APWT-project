import { afterEach, describe, expect, it, vi } from 'vitest';

import { daysUntil, todayInDhaka } from './today.js';

describe('today in Bangladesh (B-18)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['2027-01-01T17:59:59Z', '2027-01-01', 1],
    ['2027-01-01T18:00:00Z', '2027-01-02', 0],
    ['2027-01-01T23:59:59Z', '2027-01-02', 0],
    ['2027-01-02T00:00:00Z', '2027-01-02', 0],
  ])('at %s it is %s', (now, today, left) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    expect(todayInDhaka()).toBe(today);
    expect(daysUntil('2027-01-02')).toBe(left);
  });

  it('counts a date that is over as less than 0', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T12:00:00Z') });
    expect(daysUntil('2027-01-01')).toBe(-1);
    expect(daysUntil('2027-03-01')).toBe(58);
  });
});
