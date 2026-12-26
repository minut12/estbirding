import { beforeEach, describe, expect, it, vi } from 'vitest';

type RpcResult = { data: unknown; error: { code: string } | null };
const db = vi.hoisted(() => ({ calls: [] as unknown[][], result: { data: null, error: null } as unknown, throws: false }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (...args: unknown[]) => {
      db.calls.push(args);
      if (db.throws) throw new Error('offline');
      return db.result;
    },
  },
}));

import { answerHotspotRequest, parseHotspotRequest } from '@/lib/hotspots';

const respond = (r: RpcResult) => { db.result = r; };

beforeEach(() => {
  db.calls = [];
  db.throws = false;
  respond({ data: { places: [] }, error: null });
});

describe('parseHotspotRequest (P212c)', () => {
  it('accepts a list request and tidies the months', () => {
    expect(parseHotspotRequest({ type: 'HOTSPOTS_REQUEST', reqId: 3, months: [12, 1, 12] }))
      .toEqual({ kind: 'list', reqId: 3, months: [1, 12] });
  });

  it('accepts a place request', () => {
    expect(parseHotspotRequest({ type: 'HOTSPOT_REQUEST', reqId: 4, months: [5], gi: 1158, gj: 441 }))
      .toEqual({ kind: 'place', reqId: 4, months: [5], gi: 1158, gj: 441 });
  });

  it('accepts a book notes request (P224b)', () => {
    expect(parseHotspotRequest({ type: 'BOOK_NOTES_REQUEST', reqId: 5 })).toEqual({ kind: 'books', reqId: 5 });
    expect(parseHotspotRequest({ type: 'BOOK_NOTES_REQUEST' })).toBeNull();
  });

  it('refuses anything malformed', () => {
    for (const bad of [
      null, 'x', { type: 'AVATARS_REQUEST' },
      { type: 'HOTSPOTS_REQUEST', reqId: 1 },
      { type: 'HOTSPOTS_REQUEST', reqId: 1, months: [] },
      { type: 'HOTSPOTS_REQUEST', reqId: 1, months: [13] },
      { type: 'HOTSPOTS_REQUEST', reqId: '1', months: [1] },
      { type: 'HOTSPOT_REQUEST', reqId: 1, months: [1], gi: 1.5, gj: 2 },
    ]) expect(parseHotspotRequest(bad)).toBeNull();
  });
});

describe('answerHotspotRequest (P212c)', () => {
  it('calls the matching RPC and echoes the request id', async () => {
    expect(await answerHotspotRequest({ kind: 'list', reqId: 7, months: [1, 12] }))
      .toEqual({ type: 'HOTSPOTS_RESULT', reqId: 7, data: { places: [] }, error: null });
    await answerHotspotRequest({ kind: 'place', reqId: 8, months: [5], gi: 1, gj: 2 });
    expect(db.calls).toEqual([
      ['get_hotspots', { p_months: [1, 12] }],
      ['get_hotspot', { p_gi: 1, p_gj: 2, p_months: [5] }],
    ]);
    db.calls = [];
    await answerHotspotRequest({ kind: 'books', reqId: 9 });
    expect(db.calls).toEqual([['get_book_notes']]);
  });

  it('tells a missing Premium right apart from other failures', async () => {
    const req = { kind: 'list', reqId: 1, months: [1] } as const;
    const ask = async () => (await answerHotspotRequest({ ...req, months: [...req.months] })).error;
    respond({ data: null, error: { code: '42501' } });
    expect(await ask()).toBe('premium');
    respond({ data: null, error: { code: '57014' } });
    expect(await ask()).toBe('failed');
    respond({ data: null, error: null });
    expect(await ask()).toBe('failed');
    db.throws = true;
    expect(await ask()).toBe('failed');
  });
});
