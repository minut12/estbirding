// src/lib/ebirdEeSchedule.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shouldRunEeRefresh } from '../../netlify/lib/eeSchedule.js';

const HOURS = (/schedule: '0 ([\d,]+) \* \* \*'/.exec(readFileSync('netlify/functions/ebird-ee-refresh.js', 'utf8'))?.[1] ?? '').split(',').map(Number);
const runs = (day: string): number[] => HOURS.filter((h) => shouldRunEeRefresh(new Date(`${day}T${String(h).padStart(2, '0')}:01:20Z`)));

describe('P210d eBird Estonia schedule', () => {
  it('runs 6 times a day in migration time, first and last day included', () => {
    for (const day of ['2027-03-15', '2027-05-31', '2027-08-15', '2027-10-31']) expect(runs(day)).toEqual([4, 8, 11, 14, 18, 20]);
  });
  it('runs 3 times a day at the old hours for the rest of the year', () => {
    for (const day of ['2026-12-25', '2027-03-14', '2027-06-01', '2027-08-14', '2027-11-01']) expect(runs(day)).toEqual([4, 11, 18]);
  });
});
