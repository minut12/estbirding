// src/lib/birdweather.ts
// P220e BirdWeather layer on Euroopa: the iframe has no user session, so it asks the parent by
// postMessage. Only admins get data; the DB function checks the role again.
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

export type BirdweatherReply = {
  type: 'BIRDWEATHER_RESULT';
  data: Json | null; // null without an error: this user has no access
  error: boolean;
};

export const isBirdweatherRequest = (message: unknown): boolean =>
  typeof message === 'object' && message !== null && (message as Record<string, unknown>).type === 'BIRDWEATHER_REQUEST';

export async function answerBirdweatherRequest(isAdmin: boolean): Promise<BirdweatherReply> {
  const reply = (data: Json | null, error: boolean): BirdweatherReply => ({ type: 'BIRDWEATHER_RESULT', data, error });
  if (!isAdmin) return reply(null, false);
  try {
    const { data, error } = await supabase.rpc('get_birdweather_birds');
    return error ? reply(null, true) : reply(data, false);
  } catch {
    return reply(null, true);
  }
}

export type BirdweatherWrong = { sci: string; station: string; wrong: boolean };

// "Vale lind" on a card: this species at this station is wrong, or it is taken back.
export function parseBirdweatherWrong(message: unknown): BirdweatherWrong | null {
  if (typeof message !== 'object' || message === null) return null;
  const { type, sci, station, wrong } = message as Record<string, unknown>;
  if (type !== 'BIRDWEATHER_WRONG' || typeof sci !== 'string' || typeof station !== 'string' || typeof wrong !== 'boolean') return null;
  return { sci, station, wrong };
}

let saving: Promise<boolean> = Promise.resolve(true);

// One after another, so that marking and taking back quickly end in the right order. Never rejects; false = not saved.
export function saveBirdweatherWrong({ sci, station, wrong }: BirdweatherWrong): Promise<boolean> {
  saving = saving.then(async () => {
    try {
      const { error } = await supabase.rpc('set_birdweather_wrong', { p_sci: sci, p_station: station, p_wrong: wrong });
      if (error) console.warn('[birdweather] mark not saved', error.message);
      return !error;
    } catch (e) {
      console.warn('[birdweather] mark not saved', e);
      return false;
    }
  });
  return saving;
}
