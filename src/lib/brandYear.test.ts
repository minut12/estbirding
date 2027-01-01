// src/lib/brandYear.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manifestWithBrandIcon, pickBrandYear, resolveBrandYear, tallinnYear } from './brandYear';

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

describe('manifestWithBrandIcon (P245)', () => {
  // The real file, so a changed icon src there fails here instead of silently shipping the old URL.
  const source = readFileSync('public/manifest.json', 'utf8');

  it('points /icon.png at the year set and changes nothing else', () => {
    const before = JSON.parse(source);
    expect(before.icons[0].src).toBe('/icon.png');
    const out = manifestWithBrandIcon(source, 2027);
    expect(JSON.parse(out).icons[0].src).toBe('/brand/2027/icon.png');
    // Byte for byte: key order, indent and trailing newline stay too.
    expect(out).toBe(source.replace('"/icon.png"', '"/brand/2027/icon.png"'));
  });

  it('leaves icons with another src alone', () => {
    const icons = [{ src: '/icons/estbirds-96.png', sizes: '96x96' }, { src: '/icon.png' }, { src: '/icon.png?v=2' }];
    const out = manifestWithBrandIcon(JSON.stringify({ name: 'x', icons }), 2028);
    expect(JSON.parse(out)).toEqual({ name: 'x', icons: [icons[0], { src: '/brand/2028/icon.png' }, icons[2]] });
    expect(out.endsWith('\n')).toBe(false);
  });
});
