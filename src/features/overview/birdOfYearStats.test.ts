// src/features/overview/birdOfYearStats.test.ts
import { describe, expect, it } from 'vitest';
import { buildYearBars, fullDate, parseYearStats, shortDayMonth } from './birdOfYearStats';

describe('birdOfYearStats (P204c)', () => {
  it('formats dates', () => {
    expect(shortDayMonth('2026-05-02')).toBe('2. mai');
    expect(shortDayMonth('2025-04-24')).toBe('24. apr');
    expect(shortDayMonth(null)).toBeNull();
    expect(fullDate('2027-05-06')).toBe('06.05.2027');
  });

  it('builds the last four years, filling gaps with zero', () => {
    const rows = parseYearStats([
      { year: 2024, obs_count: 524, first_date: '2024-04-30' },
      { year: 2026, obs_count: 700, first_date: '2026-05-02' },
    ]);
    const bars = buildYearBars(rows, 2027);
    expect(bars.map((b) => [b.year, b.count])).toEqual([[2024, 524], [2025, 0], [2026, 700], [2027, 0]]);
    expect(bars[3].current).toBe(true);
  });

  it('ignores junk rows', () => {
    expect(parseYearStats([null, { year: 'x' }, { year: 2025, obs_count: 3, first_date: 5 }])).toEqual([
      { year: 2025, obs_count: 3, first_date: null },
    ]);
    expect(parseYearStats({})).toEqual([]);
  });
});
