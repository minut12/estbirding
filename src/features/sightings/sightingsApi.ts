// src/features/sightings/sightingsApi.ts
// P227e: sightings from a social media link. Admins only: the Edge Function and every database function check the role.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export type Choice = {
  readonly name: string; readonly sci: string | null; readonly protected: boolean;
  /** Elurikkus records since July 2023: in that month, in the months next to it, and in all. */
  readonly month: number; readonly near: number; readonly total: number;
};
export type PlaceKind = 'exact' | 'village' | 'municipality' | 'county' | 'none';
/** radius is null for an exact point and for no place. */
export type Place = { readonly kind: PlaceKind; readonly text: string | null; readonly county: string | null; readonly lat: number | null; readonly lon: number | null; readonly radius: number | null };
export type FoundPlace = { readonly name: string; readonly kind: Exclude<PlaceKind, 'none'>; readonly area: string | null; readonly county: string | null; readonly lat: number; readonly lon: number; readonly radius: number | null };
export type PostLink = { readonly url: string; readonly key: string };
export type Reading = {
  readonly link: PostLink; readonly from: 'link' | 'text' | 'screenshot'; readonly text: string | null;
  readonly species: { readonly sure: boolean; readonly choices: readonly Choice[]; readonly hint: string | null };
  readonly date: string | null; readonly date_from: 'text' | 'post' | null; readonly count: number | null;
  readonly place: Place; readonly note: string | null; readonly warnings: readonly string[];
};
export type ReadAnswer =
  | { readonly kind: 'form'; readonly reading: Reading }
  | { readonly kind: 'existing'; readonly id: string }
  | { readonly kind: 'refused'; readonly reason: string };
export type Sighting = {
  readonly id: string; readonly name: string; readonly sci: string | null; readonly date: string; readonly count: number | null;
  readonly place_kind: PlaceKind; readonly place: string | null; readonly county: string | null; readonly lat: number | null; readonly lon: number | null; readonly radius: number | null;
  readonly note: string | null; readonly url: string; readonly until: string; readonly status: 'map' | 'hidden' | 'old' | 'no_place';
  readonly match: { readonly source: 'Elurikkus' | 'eBird'; readonly date: string; readonly place: string | null } | null; readonly protected: boolean;
};
export type SightingInput = {
  readonly id?: string; readonly link: string; readonly species: string; readonly date: string; readonly count: number | null; readonly place: Place; readonly note: string;
};

export type SightingErrorCode = 'unknown_link' | 'forbidden' | 'bad_image' | 'map_unavailable' | 'failed';
export class SightingError extends Error {
  constructor(readonly code: SightingErrorCode) {
    super(code);
    this.name = 'SightingError';
  }
}

// The functions of P227 are not in the generated Database types.
const db = supabase as unknown as SupabaseClient;

async function rpc<R>(fn: string, args?: Record<string, unknown>): Promise<R> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new SightingError(error.code === '42501' ? 'forbidden' : error.message === 'unknown link' ? 'unknown_link' : 'failed');
  return data as R;
}

type FnAnswer = { ok?: boolean; error?: string; reason?: string; existing?: string | null; places?: FoundPlace[] };
async function ask(body: Record<string, string>): Promise<FnAnswer> {
  const { data, error } = await db.functions.invoke<FnAnswer>('sighting-from-link', { body });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    throw new SightingError(status === 401 || status === 403 ? 'forbidden' : status === 400 && body.image ? 'bad_image' : 'failed');
  }
  if (!data) throw new SightingError('failed');
  return data;
}

/** Reads the post behind the link, or the pasted text or the screenshot (a data: address) of it. */
export async function readPost(input: { url: string; text?: string; image?: string }): Promise<ReadAnswer> {
  const a = await ask({ url: input.url, ...(input.text ? { text: input.text } : {}), ...(input.image ? { image: input.image } : {}) });
  if (a.ok && typeof a.existing === 'string') return { kind: 'existing', id: a.existing };
  if (a.ok) return { kind: 'form', reading: a as unknown as Reading };
  if (a.error === 'not_readable') return { kind: 'refused', reason: a.reason ?? '' };
  throw new SightingError(a.error === 'unknown_link' ? 'unknown_link' : 'failed');
}

export async function searchPlaces(place: string): Promise<FoundPlace[]> {
  const a = await ask({ place });
  if (!a.ok || !a.places) throw new SightingError('map_unavailable');
  return a.places;
}

/** The cleaned link, and the id when this post is already here. */
export const checkLink = (url: string): Promise<PostLink & { id: string | null }> => rpc('check_sighting_link', { p_url: url });

/** null when EstBirds does not know the species. */
export async function checkSpecies(name: string, date: string): Promise<Choice | null> {
  const rows = await rpc<(Choice & { name: string | null })[]>('check_sighting_species', { p_names: [name], p_on: date });
  return rows[0]?.name ? rows[0] : null;
}

export const listSightings = async (): Promise<Sighting[]> => {
  const rows = await rpc<Sighting[] | null>('get_app_sightings');
  if (!rows) throw new SightingError('forbidden');
  return rows;
};
export const saveSighting = (s: SightingInput): Promise<{ id: string; duplicate: boolean }> => rpc('save_app_sighting', {
  p: {
    ...(s.id ? { id: s.id } : { link: s.link }), species: s.species, date: s.date, count: s.count, place_kind: s.place.kind, place: s.place.text, county: s.place.county,
    lat: s.place.lat, lon: s.place.lon, radius: s.place.radius, note: s.note.trim(),
  },
});
export const deleteSighting = (id: string): Promise<null> => rpc('delete_app_sighting', { p_id: id });
export const hideSighting = (id: string, hide: boolean): Promise<null> => rpc('hide_app_sighting', { p_id: id, p_hide: hide });

export type SpeciesInfo = { readonly sci_name: string | null; readonly alt_names_et: string | null; readonly id_text_et: string | null; readonly id_text_en: string | null; readonly photo_url: string | null; readonly photo_credit: string | null; readonly photo_license: string | null };
export async function getSpeciesInfo(ebirdCode: string | undefined, sci: string | null): Promise<SpeciesInfo | null> {
  if (!ebirdCode && !sci) return null;
  const { data, error } = await db.from('species_info').select('sci_name,alt_names_et,id_text_et,id_text_en,photo_url,photo_credit,photo_license')
    .eq(ebirdCode ? 'ebird_code' : 'sci_name', ebirdCode ?? sci).limit(1);
  if (error) throw new SightingError('failed');
  return ((data ?? [])[0] as SpeciesInfo | undefined) ?? null;
}
