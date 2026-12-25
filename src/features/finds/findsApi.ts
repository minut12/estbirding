// src/features/finds/findsApi.ts
// P219: the pages of rarity finds. Every function checks Premium in the database; tables are closed to the app.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export type FindGroup = 'new' | 'mega' | 'super';
export type MarkKind = 'like' | 'going' | 'seen' | 'missed';

export type Find = {
  readonly id: string;
  readonly species: string;
  readonly county: string | null;
  readonly groups: readonly FindGroup[];
  readonly first: string;
  readonly last: string;
  readonly src: 'elurikkus' | 'ebird';
  readonly protected: boolean;
  readonly place: string | null;
  readonly lat: number | null;
  readonly lon: number | null;
  readonly open: boolean;
  readonly observers: number | null;
  readonly birds: number | null;
  readonly time: string | null;
  readonly like: number;
  readonly going: number;
  readonly seen: number;
  readonly missed: number;
  readonly mine: readonly MarkKind[];
  readonly messages: number;
  /** Not read yet, written by other people. Zero when the chat is closed. */
  readonly newTexts: number;
  readonly newPhotos: number;
  /** Admin only. */
  readonly reports: number | null;
};

export type FindDetail = Find & {
  readonly nickname: string | null;
  readonly blocked: boolean;
  readonly admin: boolean;
};

export type FindMessage = {
  readonly id: number;
  readonly name: string;
  readonly mine: boolean;
  readonly body: string;
  readonly photo: string | null;
  readonly at: string;
  readonly reported: boolean;
  /** Admin only. */
  readonly reports: number | null;
  readonly hidden: boolean | null;
  readonly blocked: boolean | null;
};

/** Who set a mark; only for an open find of an unprotected species. */
export type FindMark = {
  readonly kind: MarkKind;
  readonly name: string;
  readonly mine: boolean;
  readonly at: string;
};

export type SpeciesPhoto = { readonly url: string; readonly credit: string };

/** The database's own error word, e.g. 'chat_closed', or 'network'. */
export class FindError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'FindError';
  }
}

const CODES = ['premium required', 'admin only', 'nickname_missing', 'nickname_invalid', 'nickname_taken', 'blocked', 'chat_closed', 'too_fast', 'bad photo'] as const;

// find_* functions are not in the generated Database types.
const db = supabase as unknown as SupabaseClient;

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new FindError(CODES.find((c) => error.message.includes(c)) ?? 'network');
  return data as T;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const listFinds = (): Promise<Find[]> => call('find_list');
/** null when there is no such find. */
export const getFind = (id: string): Promise<FindDetail | null> =>
  UUID.test(id) ? call('find_get', { p_find: id }) : Promise.resolve(null);
export const getMessages = (id: string): Promise<FindMessage[]> => call('find_messages_get', { p_find: id });
export const setNickname = (name: string): Promise<string> => call('find_set_nickname', { p_name: name });
export const setMark = (id: string, kind: MarkKind, on: boolean): Promise<Find> =>
  call('find_mark', { p_find: id, p_kind: kind, p_on: on });
/** Newest first. Empty when the chat is closed. */
export const getMarks = (id: string): Promise<FindMark[]> => call('find_marks_get', { p_find: id });
/** This user has seen the chat up to this message. */
export const markRead = (id: string, last: number): Promise<void> => call('find_read', { p_find: id, p_last: last });
export const reportMessage = (message: number): Promise<null> => call('find_report', { p_message: message });
export const deleteMessage = (message: number): Promise<boolean> => call('find_delete_message', { p_message: message });
export const blockAuthor = (message: number, blocked: boolean): Promise<boolean> =>
  call('find_block', { p_message: message, p_blocked: blocked });
export const listBlocked = (): Promise<string[]> => call('find_blocked');
export const unblock = (nickname: string): Promise<boolean> => call('find_unblock', { p_nickname: nickname });

const BUCKET = 'find-photos';

/** Returns the path that find_send takes. A photo that is never sent is deleted by the server. */
export async function uploadPhoto(id: string, photo: Blob): Promise<string> {
  const path = `${id}/${crypto.randomUUID()}.jpg`;
  const { error } = await db.storage.from(BUCKET).upload(path, photo, { contentType: 'image/jpeg' });
  if (error) throw new FindError('photo_upload');
  return path;
}
export const sendMessage = (id: string, body: string, photo: string | null): Promise<number> =>
  call('find_send', { p_find: id, p_body: body, p_photo: photo });

/** Links to the private photos, valid for one hour. A photo without a link is left out. */
export async function photoLinks(paths: readonly string[]): Promise<Record<string, string>> {
  const { data, error } = await db.storage.from(BUCKET).createSignedUrls([...paths], 3600);
  if (error || !data) throw new FindError('network');
  return Object.fromEntries(data.flatMap((d) => (d.path && d.signedUrl && !d.error ? [[d.path, d.signedUrl]] : [])));
}

export type SpeciesKey = { readonly name: string; readonly ebirdCode?: string; readonly latin?: string };

/** Photos with their authors from species_info (P120), by Estonian name. */
export async function speciesPhotos(species: readonly SpeciesKey[]): Promise<Record<string, SpeciesPhoto>> {
  const out: Record<string, SpeciesPhoto> = {};
  const read = async (column: 'ebird_code' | 'sci_name', names: ReadonlyMap<string, string>) => {
    const keys = [...names.keys()];
    for (let i = 0; i < keys.length; i += 20) { // the API returns 25 rows at most
      const { data, error } = await db.from('species_info')
        .select(`${column},photo_url,photo_credit,photo_license`).in(column, keys.slice(i, i + 20));
      if (error) throw new FindError('network');
      for (const row of (data ?? []) as unknown as Record<string, string | null>[]) {
        const name = names.get(row[column] ?? '');
        if (!name || !row.photo_url?.startsWith('https://') || !row.photo_credit) continue;
        out[name] = {
          url: row.photo_url,
          credit: [row.photo_credit, row.photo_license?.toUpperCase()].filter(Boolean).join(', '),
        };
      }
    }
  };
  await read('ebird_code', new Map(species.flatMap((s) => (s.ebirdCode ? [[s.ebirdCode, s.name] as const] : []))));
  await read('sci_name', new Map(species.flatMap((s) => (!s.ebirdCode && s.latin ? [[s.latin, s.name] as const] : []))));
  return out;
}

/** iNaturalist keeps the same photo 1024 px wide as "large"; the saved link is 500 px. */
export const largePhoto = (url: string): string =>
  url.replace(/(inaturalist-open-data\.s3\.amazonaws\.com\/photos\/\d+\/)medium\./, '$1large.');
