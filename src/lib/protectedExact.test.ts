import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ calls: [] as unknown[][], result: { data: null, error: null } as unknown, throws: false }));
vi.mock('@/integrations/supabase/client', () => {
  const run = (kind: string) => async (...args: unknown[]) => {
    db.calls.push([kind, ...args]);
    if (db.throws) throw new Error('offline');
    return db.result;
  };
  return { supabase: { rpc: run('rpc'), functions: { invoke: run('fn') } } };
});

import { answerProtectedExact, forgetProtectedExact, parseProtectedExactRequest, withExactReport } from '@/lib/protectedExact';

type Obj = Record<string, unknown>;
type Shared = { merge: (name: string, json: unknown, exact: unknown) => unknown; route: (url: string, init?: Obj) => Obj | null };
const shared = (() => {
  const code = fs.readFileSync(path.resolve(__dirname, '../../public/maps/shared/protected-exact.js'), 'utf8');
  const mod = { exports: {} as Shared };
  vm.runInNewContext(code, { module: mod, window: { location: { href: 'https://x.test/maps/' } }, URL });
  return mod.exports;
})();
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

beforeEach(() => {
  db.calls = [];
  db.throws = false;
  db.result = { data: null, error: null };
  forgetProtectedExact();
});

describe('parent side (P209c)', () => {
  it('accepts only the listed functions and RPCs', () => {
    const base = { type: 'PROTECTED_EXACT_REQUEST', reqId: 1 };
    expect(parseProtectedExactRequest({ ...base, kind: 'saved', name: 'ebird_cache' })).toEqual({ kind: 'saved', reqId: 1 });
    expect(parseProtectedExactRequest({ ...base, kind: 'fn', name: 'get-elurikkus-recent-obs', query: '?days=7' }))
      .toEqual({ kind: 'fn', reqId: 1, name: 'get-elurikkus-recent-obs', query: '?days=7' });
    for (const bad of [
      null, { type: 'x', reqId: 1, kind: 'saved' }, { ...base, reqId: 'a', kind: 'saved' },
      { ...base, kind: 'fn', name: 'send-push-notifications', query: '' },
      { ...base, kind: 'fn', name: 'get-elurikkus-history', query: '/../other' },
      { ...base, kind: 'rpc', name: 'delete_user', args: {} },
      { ...base, kind: 'rpc', name: 'get_kevadranne_v2' },
    ]) expect(parseProtectedExactRequest(bad)).toBeNull();
  });

  it('asks functions with POST and returns null on any failure', async () => {
    db.result = { data: { species: {} }, error: null };
    const req = { kind: 'fn', reqId: 1, name: 'get-elurikkus-history', query: '?species=Merikotkas' } as const;
    expect(await answerProtectedExact(req)).toEqual({ species: {} });
    expect(db.calls[0]).toEqual(['fn', 'get-elurikkus-history?species=Merikotkas', { method: 'POST', body: {} }]);
    db.result = { data: null, error: { message: 'no' } };
    expect(await answerProtectedExact(req)).toBeNull();
    db.throws = true;
    expect(await answerProtectedExact(req)).toBeNull();
  });

  it('loads the originals once and swaps only the same report, only for admins', async () => {
    db.result = { data: { elurikkus_raport: { id: 'a', intro_et: 'exact' } }, error: null };
    const row = { id: 'a', intro_et: 'public' };
    expect(await withExactReport('elurikkus_raport', row, false)).toBe(row);
    expect(db.calls).toHaveLength(0);
    expect(await withExactReport('elurikkus_raport', row, true)).toEqual({ id: 'a', intro_et: 'exact' });
    expect(await withExactReport('elurikkus_raport', { ...row, id: 'b' }, true)).toEqual({ id: 'b', intro_et: 'public' });
    expect(await withExactReport('elurikkus_raport', null, true)).toBeNull();
    expect(db.calls).toHaveLength(1);
  });
});

describe('map side: protected-exact.js (P209c)', () => {
  const pub = { species_name: 'Merikotkas', t: '2026-12-20', lat: 58.65, lon: 25.5, occ7: 3, locality: null, open_url: 's' };
  const exact = { ...pub, lat: 58.6123, lon: 25.4567, occ7: 1, locality: 'Koht', open_url: 'o', municipality: 'Vald' };

  it('restores the point and place, nothing else', () => {
    expect(plain(shared.merge('elurikkus_cache', [pub], { elurikkus_cache: { Merikotkas: exact } })))
      .toEqual([{ ...exact, occ7: 3 }]);
  });

  it('keeps the public row when the saved one is another day or another square', () => {
    for (const old of [{ ...exact, t: '2026-12-19' }, { ...exact, lat: 59.1 }, undefined]) {
      expect(plain(shared.merge('elurikkus_cache', [pub], { elurikkus_cache: { Merikotkas: old } }))).toEqual([pub]);
    }
  });

  it('restores snapshot points and leaves other species alone', () => {
    const snap = { id: 1, points_json: { Merikotkas: pub, Rasvatihane: { t: '2026-12-20', lat: 1, lon: 2 } } };
    const out = plain(shared.merge('linnuliigid-snapshot', snap, { elurikkus_cache: { Merikotkas: exact }, linnuliigid_snapshot: {} })) as typeof snap;
    expect(out.points_json.Merikotkas.lat).toBe(58.6123);
    expect(out.points_json.Rasvatihane).toEqual(snap.points_json.Rasvatihane);
  });

  it('routes only the reads that carry protected places', () => {
    const h = 'https://abc.supabase.co';
    expect(plain(shared.route(`${h}/functions/v1/get-elurikkus-recent-obs?days=7`))).toEqual({ kind: 'fn', name: 'get-elurikkus-recent-obs', query: '?days=7' });
    expect(plain(shared.route(`${h}/rest/v1/rpc/get_kevadranne_v2`, { method: 'POST', body: '{"p_year":2026}' }))).toEqual({ kind: 'rpc', name: 'get_kevadranne_v2', args: { p_year: 2026 } });
    expect(plain(shared.route(`${h}/rest/v1/ebird_cache?select=*`))).toEqual({ kind: 'saved', name: 'ebird_cache' });
    for (const [url, init] of [
      [`${h}/rest/v1/news_items`, undefined], [`${h}/functions/v1/linnuliigid-snapshot`, { method: 'POST' }],
      ['https://evil.test/rest/v1/ebird_cache', undefined],
    ] as const) expect(shared.route(url, init)).toBeNull();
  });
});
