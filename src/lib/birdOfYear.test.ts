// src/lib/birdOfYear.test.ts
import { describe, expect, it } from 'vitest';
import { BIRDS_OF_YEAR, birdOfYearFor, currentBirdOfYear } from './birdOfYear';

describe('birdOfYear (P204a)', () => {
  it('has one row per year with an ascii slug', () => {
    const years = BIRDS_OF_YEAR.map((b) => b.year);
    expect(new Set(years).size).toBe(years.length);
    for (const b of BIRDS_OF_YEAR) expect(b.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it('switches at midnight Tallinn time', () => {
    expect(currentBirdOfYear(new Date('2026-12-31T21:59:59Z'), undefined)?.slug).toBe('piiritaja');
    expect(currentBirdOfYear(new Date('2026-12-31T22:00:00Z'), undefined)?.slug).toBe('peoleo');
  });

  it('follows the build override (main branch preview)', () => {
    expect(currentBirdOfYear(new Date('2026-12-15T12:00:00Z'), '2027')?.slug).toBe('peoleo');
  });

  it('returns null for a year without a bird', () => {
    expect(birdOfYearFor(1990)).toBeNull();
  });
});
