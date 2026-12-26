// src/lib/birdweather.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { answerBirdweatherRequest, isBirdweatherRequest, parseBirdweatherWrong, saveBirdweatherWrong } from './birdweather';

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

  it('reads only a complete mark', () => {
    const mark = { sci: 'Aegolius funereus', station: '25729', wrong: true };
    expect(parseBirdweatherWrong({ type: 'BIRDWEATHER_WRONG', ...mark })).toEqual(mark);
    for (const m of [null, mark, { type: 'BIRDWEATHER_WRONG', ...mark, wrong: 'yes' }, { type: 'BIRDWEATHER_WRONG', sci: 'x', wrong: true }]) {
      expect(parseBirdweatherWrong(m)).toBeNull();
    }
  });

  it('saves marks one after another and goes on after a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const order: string[] = [];
    rpc.mockImplementationOnce(async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push('first');
      throw new Error('offline');
    });
    rpc.mockImplementationOnce(async () => {
      order.push('second');
      return { error: null };
    });
    const first = saveBirdweatherWrong({ sci: 'a', station: '1', wrong: true });
    expect(await saveBirdweatherWrong({ sci: 'a', station: '1', wrong: false })).toBe(true);
    expect(await first).toBe(false);
    expect(order).toEqual(['first', 'second']);
    expect(rpc).toHaveBeenLastCalledWith('set_birdweather_wrong', { p_sci: 'a', p_station: '1', p_wrong: false });
  });
});
