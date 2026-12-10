import { beforeEach, describe, expect, it } from 'vitest';
import { buildBellSpecies, formatDeviceLabel, planReconcileUpsert } from '@/lib/bellSpecies';

const BELL_KEY = 'bm_notify_species';
const META_KEY = 'estbirding.speciesMeta.v1';
const VARBRUDI = 'V\u00e4rbr\u00fcdi';
const VARBRUDI_NFD = 'Va\u0308rbru\u0308di';

const KEYS = { endpoint: 'https://push.example/abc', p256dh: 'p-key', auth: 'a-key', deviceLabel: 'Desktop - app.test' };

beforeEach(() => {
  localStorage.clear();
});

describe('buildBellSpecies', () => {
  it('returns the union of bm_notify_species and speciesMeta notify:true', () => {
    localStorage.setItem(BELL_KEY, JSON.stringify(['Hallhaigur']));
    localStorage.setItem(META_KEY, JSON.stringify({ Kanakull: { notify: true } }));
    expect(buildBellSpecies().sort()).toEqual(['Hallhaigur', 'Kanakull']);
  });

  it('normalizes names to NFC so NFD and NFC duplicates collapse', () => {
    localStorage.setItem(BELL_KEY, JSON.stringify([VARBRUDI_NFD, VARBRUDI]));
    expect(buildBellSpecies()).toEqual([VARBRUDI]);
  });

  it('dedupes a species present in both sources', () => {
    localStorage.setItem(BELL_KEY, JSON.stringify([VARBRUDI]));
    localStorage.setItem(META_KEY, JSON.stringify({ [VARBRUDI_NFD]: { notify: true } }));
    expect(buildBellSpecies()).toEqual([VARBRUDI]);
  });

  it('ignores speciesMeta entries without notify === true (no rare list)', () => {
    localStorage.setItem(
      META_KEY,
      JSON.stringify({
        Kanakull: { notify: true },
        Merikotkas: { rarityLevel: 'mega' },
        Rabapistrik: { notify: false },
        Kalakotkas: { notify: 'true' },
      }),
    );
    expect(buildBellSpecies()).toEqual(['Kanakull']);
  });

  it('tolerates garbage JSON in either key', () => {
    localStorage.setItem(BELL_KEY, '{not json');
    localStorage.setItem(META_KEY, 'also[garbage');
    expect(buildBellSpecies()).toEqual([]);

    localStorage.setItem(BELL_KEY, JSON.stringify(['Kanakull']));
    expect(buildBellSpecies()).toEqual(['Kanakull']);

    localStorage.setItem(BELL_KEY, '"a string"');
    localStorage.setItem(META_KEY, JSON.stringify({ Hallhaigur: { notify: true } }));
    expect(buildBellSpecies()).toEqual(['Hallhaigur']);
  });
});

describe('planReconcileUpsert', () => {
  it('sends the bell list when non-empty and different from stored', () => {
    const plan = planReconcileUpsert({ ...KEYS, bell: ['Kanakull', VARBRUDI], stored: ['Kanakull'] });
    expect(plan.species).toEqual(['Kanakull', VARBRUDI]);
  });

  it('sends null species when bell set equals stored set (order-insensitive)', () => {
    const plan = planReconcileUpsert({
      ...KEYS,
      bell: ['Kanakull', VARBRUDI],
      stored: [VARBRUDI_NFD, 'Kanakull', ''],
    });
    expect(plan.species).toBeNull();
  });

  it('sends null species when the bell list is empty', () => {
    expect(planReconcileUpsert({ ...KEYS, bell: [], stored: ['Kanakull'] }).species).toBeNull();
    expect(planReconcileUpsert({ ...KEYS, bell: [], stored: null }).species).toBeNull();
  });

  it('sends the bell list for a missing row (stored null)', () => {
    const plan = planReconcileUpsert({ ...KEYS, bell: ['Kanakull'], stored: null });
    expect(plan.species).toEqual(['Kanakull']);
  });

  it('always passes endpoint, p256dh, auth and deviceLabel', () => {
    const plan = planReconcileUpsert({ ...KEYS, bell: ['Kanakull'], stored: ['Kanakull'] });
    expect(plan).toEqual({ ...KEYS, species: null });
  });
});

describe('formatDeviceLabel', () => {
  it('formats iOS / Android / Desktop with " - " and the host', () => {
    const host = 'estbirding.app';
    expect(formatDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', host)).toBe('iOS - estbirding.app');
    expect(formatDeviceLabel('Mozilla/5.0 (iPad; CPU OS 17_0)', host)).toBe('iOS - estbirding.app');
    expect(formatDeviceLabel('Mozilla/5.0 (Linux; Android 14; Pixel 8)', host)).toBe('Android - estbirding.app');
    expect(formatDeviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', host)).toBe('Desktop - estbirding.app');
    expect(formatDeviceLabel('', 'localhost:5173')).toBe('Desktop - localhost:5173');
  });
});
