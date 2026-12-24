// src/test/rarityGroups.test.ts
// P210b: what goes into rarity_alert_commit, the push texts, and what each device gets.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type DueRow,
  type PushItem,
  bellSpecies,
  coveredGroups,
  dueItems,
  extraInput,
  itemsForDevice,
  parseItems,
  speciesInput,
} from '../../supabase/functions/_shared/rarityGroups.ts';
import { type BirdNameEntry, collectUnlistedRecords } from '../../supabase/functions/_shared/unlistedAlerts.ts';

const NAMES = JSON.parse(
  readFileSync(join(process.cwd(), 'supabase/functions/_shared/eoy-bird-names.json'), 'utf8'),
) as BirdNameEntry[];
const VOOTKAKK = 'V\u00f6\u00f6tkakk';
const JAALIND = 'J\u00e4\u00e4lind';
const due = (over: Partial<DueRow> = {}): DueRow => ({
  species_name: VOOTKAKK, groups: ['super'], county: 'Rapla maakond', place: 'Hageri alevik',
  obs_date: '2026-12-23', src: 'elurikkus', slot: 1, ...over,
});
const item = (species: string, groups: string[]): PushItem => ({ species, groups, title: 't', body: 'b', tag: species });

const meta = (n: number, top: number) => ({
  items: Object.fromEntries(Array.from({ length: n }, (_, i) => [`Lind ${i}`, { rarityLevel: i < top ? 'Mega' : 'common', scientificName: 'Avis avis' }])),
});

describe('species list for the commit', () => {
  it('takes the level and Latin name, and fills hand-added species from the name list', () => {
    const list = speciesInput(meta(400, 100), { items: [JAALIND] }, NAMES)!;
    expect(list[0]).toEqual({ n: 'Lind 0', s: 'Avis avis', l: 'mega' });
    expect(list.at(-1)).toEqual({ n: JAALIND, s: 'Alcedo atthis', l: 'none' });
  });
  it('refuses a broken levels file, so the bells go on alone', () => {
    for (const bad of [null, {}, { items: [] }, meta(40, 30), meta(400, 3)]) expect(speciesInput(bad, null, NAMES)).toBeNull();
  });
});

describe('extra records', () => {
  const eb = { species_code: 'nohowl', species_name: 'Northern Hawk Owl', t: '2026-12-23', sub_id: 'S1', location_name: 'Haapsalu', lat: 58.9, lon: 23.5 };
  it('maps eBird by code, then by English name; a row without an id or name is left out', () => {
    const rows = [eb, { ...eb, species_code: 'zzz', species_name: 'Common Kingfisher' }, { ...eb, sub_id: null }, { ...eb, species_code: 'yyy', species_name: 'gull sp.' }];
    const out = extraInput(rows, null, { nohowl: VOOTKAKK }, NAMES);
    expect(out.map((x) => [x.id, x.n, x.place])).toEqual([['S1|nohowl', VOOTKAKK, 'Haapsalu'], ['S1|zzz', JAALIND, 'Haapsalu']]);
  });
  it('keeps the county of an unlisted Elurikkus record but never its place', () => {
    const rec = { id: 77, common_name_est: 'j\u00e4\u00e4lind', taxon_name: 'Alcedo atthis', taxon_rank: 'Species', event_date: '2026-12-23', county: 'Harju maakond', locality: 'SALAJANE', latitude: 59 };
    const group = { ...rec, id: 78, common_name_est: 'vares', taxon_name: 'Corvus corone' };
    const recs = collectUnlistedRecords([rec, group], new Set(), '2026-12-24');
    expect(JSON.stringify(recs)).not.toContain('SALAJANE');
    expect(extraInput([], recs, {}, NAMES)).toEqual([
      { src: 'elurikkus', id: '77', n: JAALIND, s: 'Alcedo atthis', t: '2026-12-23', county: 'Harju maakond', place: null, lat: null, lon: null },
    ]);
  });
});

describe('push texts', () => {
  const text = (d: DueRow, hidden: string[] = []) => dueItems([d], new Set(hidden))[0];
  it('names the level, place, county, date and source', () => {
    expect(text(due())).toMatchObject({ title: 'Superharuldus: v\u00f6\u00f6tkakk', body: 'Hageri alevik, Rapla maakond, 23.12\nAllikas: Elurikkus' });
    expect(text(due({ groups: ['new', 'mega'], src: 'ebird' }))).toMatchObject({ title: 'Eestile uus liik: v\u00f6\u00f6tkakk', body: 'Hageri alevik, Rapla maakond, 23.12\nKinnitamata. Allikas: eBird' });
    expect(text(due({ county: null, place: null })).body).toBe('23.12\nAllikas: Elurikkus');
  });
  it('never shows the place of a protected species, even if one slips through', () => {
    const t = text(due({ species_name: 'Madukotkas', place: 'SALAJANE' }), ['madukotkas']);
    expect(t.body).toBe('Rapla maakond, 23.12\nT\u00e4pset kohta ei n\u00e4idata.');
    expect(JSON.stringify(t)).not.toContain('SALAJANE');
  });
  it('opens the page of the find, or the list when there is none', () => {
    expect(text(due({ find_id: 'abc' })).url).toBe('/leid/abc');
    expect(text(due()).url).toBe('/leiud');
  });
  it('names the county once when the place starts with it', () => {
    expect(text(due({ place: 'Rapla maakond, Rapla linn' })).body).toContain('Rapla linn, Rapla maakond, 23.12');
  });
  it('gives a new county and a second push their own tag', () => {
    const tags = dueItems([due(), due({ county: 'Harju maakond' }), due({ slot: 2 })], new Set()).map((i) => i.tag);
    expect(new Set(tags).size).toBe(3);
  });
});

describe('what a device gets', () => {
  it('one push for a species in two groups, nothing outside its groups', () => {
    const items = [item('A', ['new', 'mega']), item('B', ['super']), item('C', ['near'])];
    expect(itemsForDevice(items, ['new', 'mega']).map((i) => i.species)).toEqual(['A']);
    expect(itemsForDevice(items, [])).toEqual([]);
  });
  it('one summary above ten', () => {
    const many = Array.from({ length: 11 }, (_, i) => item(`L${i}`, ['super']));
    expect(itemsForDevice(many.slice(0, 10), ['super'])).toHaveLength(10);
    const [s, ...rest] = itemsForDevice(many, ['super']);
    expect(rest).toEqual([]);
    expect(s.title).toContain('11');
    expect(s.body).toBe('l0, l1, l2, l3, l4 ja veel 6 liiki');
  });
  it('skips a bell only when the own group covers that species', () => {
    const covered = coveredGroups([{ n: VOOTKAKK, s: null, l: 'super' }, { n: 'Kirjuhahk', s: null, l: 'rare' }], [due({ species_name: 'Uuslind', groups: ['new'] })]);
    expect(covered).toEqual({ [VOOTKAKK]: ['super'], Uuslind: ['new'] });
    const all = [VOOTKAKK, 'Kirjuhahk', 'Uuslind'];
    expect(bellSpecies(all, all, ['super'], covered)).toEqual(['Kirjuhahk', 'Uuslind']);
    expect(bellSpecies(all, all, [], covered)).toEqual(all);
    expect(bellSpecies(all, all, ['super'], {})).toEqual(all);
    expect(bellSpecies(all, ['Kirjuhahk'], ['super'], covered)).toEqual(['Kirjuhahk']);
  });
  it('refuses unusable items', () => {
    expect(parseItems([item('A', ['mega'])])).toHaveLength(1);
    for (const bad of [null, [], [{}], [item('A', [])], [{ ...item('A', ['mega']), body: 5 }], [item('A', ['mega']), null]]) expect(parseItems(bad)).toBeNull();
  });
});
