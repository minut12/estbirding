// src/test/birdOfYearShared.test.ts
// P204d: the server bird of the year table must match the app's, and the first-of-year rule.
import { describe, expect, it } from 'vitest';
import { BIRDS_OF_YEAR } from '@/lib/birdOfYear';
import { SERVER_BIRDS_OF_YEAR, firstOfYearMessage, pickFirstOfYear } from '../../supabase/functions/_shared/birdOfYear.ts';

describe('bird of the year, server copy (P204d)', () => {
  it('has the same years and names as src/lib/birdOfYear.ts', () => {
    expect(SERVER_BIRDS_OF_YEAR.map((b) => [b.year, b.nameEt])).toEqual(BIRDS_OF_YEAR.map((b) => [b.year, b.nameEt]));
  });

  it('picks a fresh first record of this year only', () => {
    const now = new Date('2027-05-04T08:00:00Z');
    const c = [
      { species_name: 'Peoleo', t: '2027-05-03' },
      { species_name: 'Peoleo', t: '2027-05-02T19:10' },
      { species_name: 'Kanakull', t: '2027-05-04' },
    ];
    expect(pickFirstOfYear(c, now, 3)).toEqual({ year: 2027, species_name: 'Peoleo', obs_date: '2027-05-02' });
    expect(pickFirstOfYear([{ species_name: 'Peoleo', t: '2026-09-16' }], now, 3)).toBeNull();
    expect(pickFirstOfYear([{ species_name: 'Peoleo', t: '2027-04-20' }], now, 3)).toBeNull();
    expect(pickFirstOfYear([{ species_name: 'Kanakull', t: '2027-05-04' }], now, 3)).toBeNull();
  });

  it('uses the Tallinn date at the year change', () => {
    expect(pickFirstOfYear([{ species_name: 'Peoleo', t: '2027-01-01' }], new Date('2026-12-31T22:30:00Z'), 3)?.year).toBe(2027);
  });

  it('builds the message', () => {
    expect(firstOfYearMessage({ year: 2027, species_name: 'Peoleo', obs_date: '2027-05-02' })).toEqual({
      title: 'Aasta lind 2027', body: 'Esimene peoleo on kohal! Vaadeldud 02.05.', tag: 'aasta-lind-2027',
    });
  });
});
