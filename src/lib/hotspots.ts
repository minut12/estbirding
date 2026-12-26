// src/lib/hotspots.ts
// P212c Linnukohad: the Linnuliigid iframe has no user session, so it asks the parent by
// postMessage and the parent calls the Premium-checked RPCs (get_hotspots, get_hotspot, P224b get_book_notes).
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

export type HotspotRequest =
  | { kind: 'list'; reqId: number; months: number[] }
  | { kind: 'place'; reqId: number; months: number[]; gi: number; gj: number }
  | { kind: 'books'; reqId: number };

export type HotspotReply = {
  type: 'HOTSPOTS_RESULT';
  reqId: number;
  data: Json | null;
  error: 'premium' | 'failed' | null;
};

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isMonth = (v: unknown): v is number => isInt(v) && v >= 1 && v <= 12;

/** Null unless the message is a well-formed Linnukohad request. */
export function parseHotspotRequest(message: unknown): HotspotRequest | null {
  if (typeof message !== 'object' || message === null) return null;
  const m = message as Record<string, unknown>;
  if (m.type === 'BOOK_NOTES_REQUEST') return isInt(m.reqId) ? { kind: 'books', reqId: m.reqId } : null;
  if (m.type !== 'HOTSPOTS_REQUEST' && m.type !== 'HOTSPOT_REQUEST') return null;
  if (!isInt(m.reqId) || !Array.isArray(m.months) || m.months.length === 0 || !m.months.every(isMonth)) return null;
  const months = [...new Set(m.months.filter(isMonth))].sort((a, b) => a - b);
  if (m.type === 'HOTSPOTS_REQUEST') return { kind: 'list', reqId: m.reqId, months };
  if (!isInt(m.gi) || !isInt(m.gj)) return null;
  return { kind: 'place', reqId: m.reqId, months, gi: m.gi, gj: m.gj };
}

export async function answerHotspotRequest(req: HotspotRequest): Promise<HotspotReply> {
  const reply = (data: Json | null, error: HotspotReply['error']): HotspotReply => ({
    type: 'HOTSPOTS_RESULT', reqId: req.reqId, data, error,
  });
  try {
    const { data, error } = req.kind === 'books'
      ? await supabase.rpc('get_book_notes')
      : req.kind === 'list'
      ? await supabase.rpc('get_hotspots', { p_months: req.months })
      : await supabase.rpc('get_hotspot', { p_gi: req.gi, p_gj: req.gj, p_months: req.months });
    if (error) return reply(null, error.code === '42501' ? 'premium' : 'failed');
    return data === null ? reply(null, 'failed') : reply(data, null);
  } catch {
    return reply(null, 'failed');
  }
}
