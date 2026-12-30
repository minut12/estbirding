// src/test/pesaGuide.test.ts
// P239: the guide (a plain script for the maps) names the same levels and marks as the app, and every "?" button has its topic.
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MARKS } from '@/features/finds/marks';
import { GROUP_IDS } from '@/features/pesa/pesakastData';
import { LEVEL_NAMES } from '@/features/pesa/pesakastTexts';

const decode = (html: string): string => { const t = document.createElement('textarea'); t.innerHTML = html; return t.value; };
const guide = decode(readFileSync('public/maps/shared/eb-guide.js', 'utf8'));

it('names the levels of Pesakast in order', () => {
  expect(guide).toContain(`LVN=[${LEVEL_NAMES.map((n) => `'${n}'`).join(',')}]`);
  const low = LEVEL_NAMES.map((n) => n.toLocaleLowerCase('et'));
  expect(guide.toLocaleLowerCase('et')).toContain(`${low.slice(0, -1).join(', ')} ja ${low.at(-1)}.`);
  expect(guide).toContain(`${GROUP_IDS.length - 1} r\u00fchma.`); // without the protected species
});
it('names the marks of a rarity find in order', () => {
  const places = MARKS.map(({ label }) => guide.indexOf(`['${label}',`));
  expect(places.every((at, i) => at > (places[i - 1] ?? 0))).toBe(true);
});
it.each(['ulevaade', 'leiud', 'uudised', 'uritused', 'pesa', 'ideed'])('has the topic %s', (id) => expect(guide).toContain(`{id:'${id}',`));
it('keeps its pictures and the link of the county map', () => {
  expect(existsSync('public/maps/shared/guide-pesakast.png')).toBe(true);
  expect(readFileSync('public/sw.js', 'utf8')).toContain("'/maps/shared/guide-pesakast.png'");
  expect(guide).toContain('https://www.amcharts.com/');
});
