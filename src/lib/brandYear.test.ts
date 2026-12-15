// src/lib/brandYear.test.ts
import { describe, expect, it } from 'vitest';
import { pickBrandYear, resolveBrandYear, tallinnYear } from './brandYear';

describe('brandYear (P203)', () => {
  it('switches year at midnight Tallinn time, not UTC', () => {
    expect(tallinnYear(new Date('2026-12-31T21:59:59Z'))).toBe(2026);
    expect(tallinnYear(new Date('2026-12-31T22:00:00Z'))).toBe(2027);
  });

  it('uses ICON_YEAR when it is a sane year, else the Tallinn year', () => {
    const d = new Date('2026-12-15T12:00:00Z');
    expect(resolveBrandYear('2027', d)).toBe(2027);
    expect(resolveBrandYear(undefined, d)).toBe(2026);
    expect(resolveBrandYear('', d)).toBe(2026);
    expect(resolveBrandYear('abc', d)).toBe(2026);
    expect(resolveBrandYear('27', d)).toBe(2026);
  });

  it('picks the latest set not after the year, or none', () => {
    expect(pickBrandYear([2027], 2026)).toBeNull();
    expect(pickBrandYear([2027], 2027)).toBe(2027);
    expect(pickBrandYear([2027, 2028], 2030)).toBe(2028);
    expect(pickBrandYear([], 2027)).toBeNull();
  });
});
