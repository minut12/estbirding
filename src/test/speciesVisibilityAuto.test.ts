// P221: brought-back species and unsaved taps in the scopes with automatic crossouts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { species_key: string; is_hidden: boolean; updated_at: string | null };
type UpsertRow = { user_id: string; map_scope: string; species_key: string; is_hidden: boolean };
type Result = { data: Row[] | null; error: { message: string } | null };
const db = vi.hoisted(() => ({
  select: vi.fn<(columns: string) => Promise<unknown>>(),
  upsert: vi.fn<(rows: unknown) => Promise<unknown>>(),
  filters: [] as unknown[][],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: (columns: string) => {
        const answer = db.select(columns);
        const builder = {
          eq: (...args: unknown[]) => { db.filters.push(args); return builder; },
          then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => answer.then(ok, bad),
        };
        return builder;
      },
      upsert: (rows: unknown) => db.upsert(rows),
    }),
  },
}));

type Module = typeof import('@/lib/speciesVisibility');
let m: Module;
const NOW = '2026-09-23T12:00:00Z';
const row = (species_key: string, is_hidden: boolean, updated_at = '2026-09-20T10:00:00Z'): Row => ({ species_key, is_hidden, updated_at });
const cloud = (rows: Row[]) => db.select.mockImplementation(async () => ({ data: rows, error: null }));
const later = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};
const flush = () => vi.advanceTimersByTimeAsync(600);
const sent = (call: number) => (db.upsert.mock.calls[call][0] as UpsertRow[]).map((r) => [r.map_scope, r.species_key, r.is_hidden]);
const list = (s: ReadonlySet<string>) => [...s].sort();

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  localStorage.clear();
  db.select.mockReset();
  db.upsert.mockReset().mockResolvedValue({ error: null });
  db.filters.length = 0;
  cloud([]);
  vi.resetModules();
  m = await import('@/lib/speciesVisibility');
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('effectiveHidden', () => {
  const sets = { manual: new Set(['Rasvatihane']), auto: new Set(['Sinitihane', 'Kiivitaja']), broughtBack: new Set(['Kiivitaja']) };

  it('adds the automatic names and leaves out the species brought back', () => {
    expect(list(m.effectiveHidden({ scope: 'ee_map', ...sets }))).toEqual(['Rasvatihane', 'Sinitihane']);
    expect(list(m.effectiveHidden({ scope: 'europe_map', ...sets }))).toEqual(['Rasvatihane', 'Sinitihane']);
    expect([list(sets.manual), list(sets.auto), list(sets.broughtBack)]).toEqual([['Rasvatihane'], ['Kiivitaja', 'Sinitihane'], ['Kiivitaja']]);
  });
  it('is the manual list when nothing is automatic', () => {
    expect(list(m.effectiveHidden({ scope: 'ee_map', ...sets, auto: new Set() }))).toEqual(['Rasvatihane']);
  });
  it('leaves rariliin and usa maps as they are', () => {
    for (const scope of ['rariliin_map', 'usa_co_map', 'usa_pa_map', 'usa_i70_map'] as const) {
      expect(list(m.effectiveHidden({ scope, ...sets, broughtBack: new Set(['Rasvatihane']) }))).toEqual(['Rasvatihane']);
    }
  });
});

describe('brought back species', () => {
  it('come from one cloud query and only from this year', async () => {
    cloud([row('Rasvatihane', true), row('Sinitihane', false), row('Kiivitaja', false, '2025-12-31T21:00:00Z')]);
    expect(list(await m.loadCloudHidden('ee_map', 'u1'))).toEqual(['Rasvatihane']);
    expect(list(m.loadLocalBroughtBack('ee_map', 'u1'))).toEqual(['Sinitihane']);
    expect(db.select).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    expect(m.loadLocalBroughtBack('ee_map', 'u1').size).toBe(0);
  });
  it('follow the taps, and crossing out again by hand works', () => {
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', false);
    expect(list(m.loadLocalBroughtBack('ee_map', 'u1'))).toEqual(['Sinitihane']);
    expect(m.loadLocalHidden('ee_map', 'u1').size).toBe(0);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', true);
    expect(m.loadLocalBroughtBack('ee_map', 'u1').size).toBe(0);
    expect(list(m.loadLocalHidden('ee_map', 'u1'))).toEqual(['Sinitihane']);
    expect(m.loadLocalBroughtBack('europe_map', 'u1').size).toBe(0);
  });
  it('do not exist in the other scopes, whose query is unchanged', async () => {
    m.saveSpeciesVisibility('rariliin_map', 'u1', 'Sinitihane', false);
    expect(m.loadLocalBroughtBack('rariliin_map', 'u1').size).toBe(0);
    await m.loadCloudHidden('rariliin_map', 'u1');
    expect(db.select).toHaveBeenCalledWith('species_key, updated_at');
    expect(db.filters).toEqual([['user_id', 'u1'], ['map_scope', 'rariliin_map'], ['is_hidden', true]]);
  });
});

describe('a tap that is not saved yet wins over a cloud reload', () => {
  const reload = async () => list(await m.loadSpeciesVisibility('ee_map', 'u1'));

  it('while it is queued and while it is on its way', async () => {
    const save = later<{ error: null }>();
    db.upsert.mockReturnValue(save.promise);
    cloud([row('Rasvatihane', true)]);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Rasvatihane', false);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', true);
    expect(await reload()).toEqual(['Sinitihane']);
    await flush();
    expect(db.upsert).toHaveBeenCalledTimes(1);
    expect(await reload()).toEqual(['Sinitihane']);
    expect(list(m.loadLocalBroughtBack('ee_map', 'u1'))).toEqual(['Rasvatihane']);
    save.resolve({ error: null });
    await flush();
    expect(await reload()).toEqual(['Rasvatihane']); // saved: from now on the cloud decides
  });
  it.each([
    ['an error', () => Promise.resolve({ error: { message: 'x' } })],
    ['a rejection', () => Promise.reject(new Error('offline'))],
  ])('after %s, and it is sent again with the next flush', async (_name, fail) => {
    db.upsert.mockImplementationOnce(fail);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', true);
    await flush();
    expect(await reload()).toEqual(['Sinitihane']);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Kiivitaja', true);
    await flush();
    expect([...sent(1), ...sent(2)].sort()).toEqual([['ee_map', 'Kiivitaja', true], ['ee_map', 'Sinitihane', true]]);
    expect(await reload()).toEqual([]);
  });
  it('when it was confirmed after the reload began', async () => {
    const answer = later<Result>();
    db.select.mockReturnValueOnce(answer.promise);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', true);
    const loading = reload();
    await flush();
    answer.resolve({ data: [], error: null });
    expect(await loading).toEqual(['Sinitihane']);
  });
  it('when an older save of the same species is confirmed', async () => {
    const first = later<{ error: null }>();
    db.upsert.mockReturnValueOnce(first.promise);
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', true);
    await flush();
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', false);
    first.resolve({ error: null });
    await vi.advanceTimersByTimeAsync(0);
    cloud([row('Sinitihane', true)]);
    expect(await reload()).toEqual([]);
    await flush();
    expect(sent(1)).toEqual([['ee_map', 'Sinitihane', false]]);
  });
  it('without touching another user or map', async () => {
    db.upsert.mockResolvedValueOnce({ error: { message: 'x' } });
    m.saveSpeciesVisibility('ee_map', 'u1', 'Sinitihane', true);
    await flush();
    expect((await m.loadSpeciesVisibility('ee_map', 'u2')).size).toBe(0);
    expect((await m.loadSpeciesVisibility('europe_map', 'u1')).size).toBe(0);
    m.saveSpeciesVisibility('ee_map', 'u2', 'Kiivitaja', true);
    await flush();
    expect(db.upsert).toHaveBeenCalledTimes(2); // u1's failed tap is not sent as u2
    expect(sent(1)).toEqual([['ee_map', 'Kiivitaja', true]]);
  });
  it('and a failed save in another scope behaves as before', async () => {
    db.upsert.mockResolvedValueOnce({ error: { message: 'x' } });
    m.saveSpeciesVisibility('rariliin_map', 'u1', 'Sinitihane', true);
    await flush();
    expect((await m.loadSpeciesVisibility('rariliin_map', 'u1')).size).toBe(0);
  });
});
