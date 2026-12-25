// src/lib/birdweather.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { answerBirdweatherRequest, isBirdweatherRequest } from './birdweather';

describe('birdweather', () => {
  beforeEach(() => rpc.mockReset());

  it('recognises only its own message', () => {
    expect(isBirdweatherRequest({ type: 'BIRDWEATHER_REQUEST' })).toBe(true);
    for (const m of [null, 'x', {}, { type: 'HOTSPOTS_REQUEST' }]) expect(isBirdweatherRequest(m)).toBe(false);
  });

  it('gives nothing to others and does not ask the database', async () => {
    expect(await answerBirdweatherRequest(false)).toEqual({ type: 'BIRDWEATHER_RESULT', data: null, error: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('gives an admin the birds, and says when the database fails', async () => {
    rpc.mockResolvedValueOnce({ data: { birds: [] }, error: null });
    expect(await answerBirdweatherRequest(true)).toEqual({ type: 'BIRDWEATHER_RESULT', data: { birds: [] }, error: false });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '500' } });
    expect((await answerBirdweatherRequest(true)).error).toBe(true);
    rpc.mockRejectedValueOnce(new Error('offline'));
    expect((await answerBirdweatherRequest(true)).error).toBe(true);
  });
});
