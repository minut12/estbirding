// src/test/absentRecords.test.ts
import { describe, expect, it } from 'vitest';
import { countOrNull, isAbsent } from '../../supabase/functions/_shared/absentRecords';

describe('absent Elurikkus records (P229)', () => {
  it('a 0 or the status absent is not a sighting', () => {
    expect(isAbsent({ occurrence_status: 'absent', individual_count: 0 })).toBe(true);
    expect(isAbsent({ occurrence_status: 'absent', individual_count: null })).toBe(true);
    expect(isAbsent({ individual_count: 0 })).toBe(true);
    expect(isAbsent({ individual_count: '0' })).toBe(true);
  });
  it('an empty count is a sighting', () => {
    expect(isAbsent({ occurrence_status: null, individual_count: null })).toBe(false);
    expect(isAbsent({ individual_count: '' })).toBe(false);
    expect(isAbsent({})).toBe(false);
    expect(isAbsent({ occurrence_status: 'present', individual_count: 3 })).toBe(false);
  });
  it('never turns an empty count into 0', () => {
    expect([null, undefined, '', ' ', 'x', NaN].map(countOrNull)).toEqual([null, null, null, null, null, null]);
    expect([0, 5, '7'].map(countOrNull)).toEqual([0, 5, 7]);
  });
});
