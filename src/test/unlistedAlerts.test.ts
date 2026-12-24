// src/test/unlistedAlerts.test.ts
// P210a: real species missing from the server list still reach the bell alerts; group names never do.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type BirdNameEntry,
  type EbirdUnmapped,
  collectUnlisted,
  ebirdNameCandidates,
  unlistedCandidates,
} from '../../supabase/functions/_shared/unlistedAlerts.ts';

const NAMES = JSON.parse(
  readFileSync(join(process.cwd(), 'supabase/functions/_shared/eoy-bird-names.json'), 'utf8'),
) as BirdNameEntry[];
// Bell names exactly as push_subscriptions stores them.
const JAALIND = 'J\u00e4\u00e4lind';
const LOUNATIRK = 'L\u00f5unatirk';

const rec = (name: string | null, latin: string | null, rank: string | null, date: string | null) => ({
  common_name_est: name, taxon_name: latin, taxon_rank: rank, event_date: date,
});
const TODAY = '2026-12-24';
const listed = new Set(['rasvatihane']);
const fromFeed = (rows: ReturnType<typeof rec>[]) => unlistedCandidates(collectUnlisted(rows, listed, TODAY), NAMES);

describe('Elurikkus records outside the server list (P210a)', () => {
  it('keeps a real species under its bell name, newest date only, without any place', () => {
    const rows = [
      rec('j\u00e4\u00e4lind', 'Alcedo atthis', 'Species', '2026-12-22'),
      rec('J\u00e4\u00e4lind', 'Alcedo atthis', 'Species', '2026-12-23T09:10'),
      rec('l\u00f5unatirk', 'Uria aalge', 'Species', '2026-12-21'),
      rec('rasvatihane', 'Parus major', 'Species', '2026-12-23'),
    ].map((r) => ({ ...r, latitude: 58.1, longitude: 27.1, locality: 'x' }));
    expect(fromFeed(rows)).toEqual([
      { species_name: JAALIND, t: '2026-12-23', src: 'elurikkus' },
      { species_name: LOUNATIRK, t: '2026-12-21', src: 'elurikkus' },
    ]);
    expect(Object.keys(collectUnlisted(rows, listed, TODAY)[0]).sort()).toEqual(['latin', 'rank', 'species_name', 't']);
  });

  it('handles a decomposed (NFD) feed name', () => {
    expect(fromFeed([rec(JAALIND.normalize('NFD'), 'Alcedo atthis', 'Species', '2026-12-23')])[0].species_name).toBe(JAALIND);
  });

  it('keeps group names out', () => {
    expect(fromFeed([
      rec('hani', 'Anser', 'Genus', '2026-12-23'),
      rec('luik', 'Cygnus', 'Genus', '2026-12-23'),
      rec('partlased', 'Anatidae', 'Family', '2026-12-23'),
      rec('kajakas', 'Larus', 'Species', '2026-12-23'),
      rec('vart', null, null, '2026-12-23'),
      rec('vares', 'Corvus corone', 'Species', '2026-12-23'),
    ])).toEqual([]);
  });

  it('keeps a subspecies record only when its name is the species name', () => {
    expect(fromFeed([
      rec('j\u00e4\u00e4lind', 'Alcedo atthis ispida', 'Subspecies', '2026-12-23'),
      rec('ida-puukoristaja', 'Sitta europaea asiatica', 'Subspecies', '2026-12-23'),
      rec('ida-puukoristaja', 'Sitta europaea', 'Species', '2026-12-23'),
    ])).toEqual([{ species_name: JAALIND, t: '2026-12-23', src: 'elurikkus' }]);
  });

  it('keeps a bird the name list has both as a species and as a subspecies', () => {
    const name = 'Siberi v\u00e4ike-lehelind';
    for (const latin of ['Phylloscopus tristis', 'Phylloscopus collybita tristis']) {
      expect(fromFeed([rec(name, latin, 'Subspecies', '2026-12-23')]).map((c) => c.species_name)).toEqual([name]);
    }
  });

  it('keeps a real species that the name list does not know', () => {
    expect(fromFeed([rec('uus lind', 'Novus avis', 'Species', '2026-12-23')])).toEqual([
      { species_name: 'Uus lind', t: '2026-12-23', src: 'elurikkus' },
    ]);
  });

  it('ignores future and impossible dates, so a typo cannot silence a bell', () => {
    expect(fromFeed([
      rec('j\u00e4\u00e4lind', 'Alcedo atthis', 'Species', '2027-12-23'),
      rec('j\u00e4\u00e4lind', 'Alcedo atthis', 'Species', '2026-12-25'),
      rec('j\u00e4\u00e4lind', 'Alcedo atthis', 'Species', '2026-02-31'),
      rec('j\u00e4\u00e4lind', 'Alcedo atthis', 'Species', '2026-12-24'),
    ])).toEqual([{ species_name: JAALIND, t: '2026-12-24', src: 'elurikkus' }]);
    expect(fromFeed([rec('l\u00f5unatirk', 'Uria aalge', 'Species', '2026-02-31')])).toEqual([]);
  });

  it('skips records without a date and junk input', () => {
    expect(fromFeed([rec('l\u00f5unatirk', 'Uria aalge', 'Species', null)])).toEqual([]);
    expect(unlistedCandidates(undefined, NAMES)).toEqual([]);
    expect(unlistedCandidates([null, { species_name: 5 }, 'x'], NAMES)).toEqual([]);
  });
});

describe('eBird codes missing from the code table (P210a)', () => {
  const eb = (code: string | null, name: string): EbirdUnmapped => ({ species_code: code, species_name: name, t: '2026-12-23' });

  it('finds the bell name from the English name', () => {
    expect(ebirdNameCandidates([eb('comkin1', 'Common Kingfisher'), eb('commur', 'Common Murre')], NAMES)).toEqual({
      candidates: [
        { species_name: JAALIND, t: '2026-12-23', src: 'ebird' },
        { species_name: LOUNATIRK, t: '2026-12-23', src: 'ebird' },
      ],
      unmapped: [],
    });
  });

  it('skips old rows without a code, unknown names and ambiguous names', () => {
    const two: BirdNameEntry[] = [
      { et: 'esimene', latin: ['Avis prima'], english: ['Same Bird'] },
      { et: 'teine', latin: ['Avis altera'], english: ['Same Bird*'] },
    ];
    const r = ebirdNameCandidates([eb(null, 'Common Murre'), eb('zzz1', 'goose sp.')], NAMES);
    expect(r).toEqual({ candidates: [], unmapped: ['(null)', 'zzz1'] });
    expect(ebirdNameCandidates([eb('same1', 'Same Bird')], two)).toEqual({ candidates: [], unmapped: ['same1'] });
  });
});
