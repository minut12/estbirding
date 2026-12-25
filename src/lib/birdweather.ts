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
