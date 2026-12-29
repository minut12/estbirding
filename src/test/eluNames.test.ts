// src/test/eluNames.test.ts
// P234: birds that Elurikkus knows under another name, and Jaalind without its exact place.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonByEluName, eluSearchText, isOwnRecord, placeHidden, withoutPlace } from '../../supabase/functions/_shared/eluNames.ts';

const JAALIND = 'J\u00e4\u00e4lind';
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('names of the Elurikkus refresh (P234)', () => {
  it('finds the app name by the Elurikkus name', () => {
    const canon = canonByEluName(['Must-lepalind', 'Aed-lepalind', 'Taiga-rabahani', 'Tundra-rabahani', JAALIND]);
    expect(canon.get('lepalind')).toBe('Aed-lepalind');
    expect(canon.get('must-lepalind')).toBe('Must-lepalind');
    expect(canon.get('rabahani')).toBe('Taiga-rabahani');
    expect(canon.get('tundra-rabahani')).toBe('Tundra-rabahani');
    expect(canon.get(JAALIND.toLowerCase())).toBe(JAALIND);
    expect(canonByEluName(['Must-lepalind']).has('lepalind')).toBe(false);
  });

  it('searches by the Latin name only where the Estonian name does not find the bird', () => {
    expect(eluSearchText('Aed-lepalind')).toBe('Phoenicurus phoenicurus');
    expect(eluSearchText('Turteltuvi')).toBe('Streptopelia turtur');
    expect(eluSearchText(JAALIND)).toBe(JAALIND);
    expect(eluSearchText('constructor')).toBe('constructor');
  });

  it('leaves other birds of the same page out', () => {
    expect(isOwnRecord('Taiga-rabahani', 'rabahani')).toBe(true);
    expect(isOwnRecord('Taiga-rabahani', 'tundra-rabahani')).toBe(false);
    expect(isOwnRecord('Taiga-rabahani', null)).toBe(false);
    expect(isOwnRecord('Hakk', null)).toBe(true);
  });

  it('never passes on the exact place of a hidden bird', () => {
    const o = { lat: 58.1, lon: 27.1, locality: 'Oja 3', municipality: 'Kohila vald', county: 'Rapla maakond', t: 1 };
    expect(withoutPlace(JAALIND, o)).toEqual({ ...o, lat: null, lon: null, locality: 'Kohila vald' });
    expect(withoutPlace(JAALIND.normalize('NFD'), { ...o, municipality: null }).locality).toBe('Rapla maakond');
    expect(withoutPlace('Hakk', o)).toBe(o);
    expect(placeHidden(JAALIND)).toBe(true);
  });

  it('every bird of the map list is on the server list', () => {
    const block = read('supabase/functions/elurikkus-bulk-refresh/index.ts').match(/const DEFAULT_SPECIES: string\[\] = \[([\s\S]*?)\n\];/);
    const server = new Set((block?.[1].match(/"[^"\n]+"/g) ?? []).map((s) => JSON.parse(s) as string));
    const map = JSON.parse(read('public/maps/linnuliigid/species.json')) as string[];
    expect(server.size).toBeGreaterThan(440);
    expect(map.filter((n) => !server.has(n))).toEqual([]);
  });
});
