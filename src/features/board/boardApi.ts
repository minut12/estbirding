// src/features/board/boardApi.ts
// P226d: Ideed ja vead. Every function checks the user in the database; the tables are closed to the app.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export type BoardKind = 'idea' | 'bug';
export type BoardStatus = 'new' | 'review' | 'planned' | 'doing' | 'done' | 'not_needed' | 'declined';
export type BoardTopic = 'kaart' | 'linnuliigid' | 'rariliin' | 'euroopa' | 'ulevaade' | 'uudised' | 'uritused' | 'teavitused' | 'pesa' | 'muu';

export type BoardItem = {
  readonly id: string;
  readonly kind: BoardKind;
  readonly title: string;
  /** The first 200 characters in the list. */
  readonly body: string;
  readonly topic: BoardTopic;
  readonly status: BoardStatus;
  readonly at: string;
  readonly mine: boolean;
  /** null when the account is gone. */
  readonly name: string | null;
  readonly mergedInto: string | null;
  readonly votes: number;
  readonly voted: boolean;
  readonly comments: number;
  /** Sent by somebody else since I last looked at the list. */
  readonly isNew?: boolean;
  /** A comment, status or answer by somebody else since I last opened an item of mine, or one I commented on. */
  readonly news?: boolean;
  /** Admin only. */
  readonly hidden?: 'admin' | 'author' | null;
  /** Admin only: the author can't write any more. */
  readonly blocked?: boolean;
  /** Admin only: reports of the item, of what was merged into it, and of its comments. */
  readonly reports?: number;
};

export type BoardComment = {
  readonly id: number;
  readonly name: string | null;
  readonly mine: boolean;
  readonly admin: boolean;
  readonly body: string;
  readonly at: string;
  readonly reported: boolean;
  /** Admin only. */
  readonly hidden?: boolean;
  readonly blocked?: boolean;
  readonly reports?: number;
};

export type BoardDetail = BoardItem & {
  readonly expected: string;
  readonly answer: string | null;
  readonly answerAt: string | null;
  readonly answerName: string | null;
  readonly merged: readonly { readonly id: string; readonly title: string; readonly body: string; readonly name: string | null; readonly reports?: number; readonly hidden?: 'admin' | 'author' | null }[];
  readonly thread: readonly BoardComment[];
  readonly reported: boolean;
  /** Paths in the private bucket. Like `info`, only for the author of a bug and admins. */
  readonly photos?: readonly string[];
  readonly info?: { readonly version: string; readonly page: string; readonly device: string; readonly tier: string } | null;
};

export type Board = {
  readonly nickname: string | null;
  readonly blocked: boolean;
  readonly admin: boolean;
  readonly items: readonly BoardItem[];
};

/** The database's own error word, e.g. 'nickname_missing', or 'network'. */
export class BoardError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'BoardError';
  }
}

const CODES = ['sign in required', 'admin only', 'nickname_missing', 'nickname_invalid', 'nickname_taken', 'blocked', 'no item', 'too_fast', 'bad photo', 'bad item', 'bad comment', 'has_merged', 'bad merge', 'bad answer', 'is admin'] as const;

// board_* functions are not in the generated Database types.
const db = supabase as unknown as SupabaseClient;

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new BoardError(CODES.find((c) => error.message.includes(c)) ?? 'network');
  return data as T;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The newest 500, ideas and bugs together. */
export const getBoard = (): Promise<Board> => call('board_list');
/** null when there is no such item or it is hidden. */
export const getItem = (id: string): Promise<BoardDetail | null> =>
  UUID.test(id) ? call('board_get', { p_item: id }) : Promise.resolve(null);
/** Returns the new number of votes. */
export const vote = (id: string, on: boolean): Promise<number> => call('board_vote', { p_item: id, p_on: on });
/** The same name as in the find chat, also for Tase 1. */
export const setBoardNickname = (name: string): Promise<string> => call('board_set_nickname', { p_name: name });

/** How many items have something new for me. */
export const getNews = (): Promise<number> => call('board_news');
export const markListSeen = (): Promise<null> => call('board_seen');
export const markRead = (id: string): Promise<null> => call('board_read', { p_item: id });

export type AppInfo = { readonly version: string; readonly page: string; readonly device: string };
export type NewItem = {
  /** Made by the app: sending the same id again returns the item that is already there. */
  readonly id: string;
  readonly kind: BoardKind;
  readonly title: string;
  readonly body: string;
  readonly expected: string;
  readonly topic: BoardTopic;
  /** Kept for bugs only. The database adds the tier itself. */
  readonly info: AppInfo | Record<string, never>;
  readonly photos: readonly string[];
};
/** Returns the id of the new item. */
export const addItem = (i: NewItem): Promise<string> =>
  call('board_add', { p_kind: i.kind, p_title: i.title, p_body: i.body, p_expected: i.expected, p_topic: i.topic, p_info: i.info, p_photos: i.photos, p_id: i.id });
export const addComment = (id: string, body: string): Promise<number> => call('board_comment', { p_item: id, p_body: body });
/** An item, or one of its comments. */
export const report = (id: string, comment: number | null): Promise<null> => call('board_report', { p_item: id, p_comment: comment });
export const remove = (id: string, comment: number | null): Promise<boolean> => call('board_delete', { p_item: id, p_comment: comment });

// Admins only; the database checks it too.
/** Only the admin's answer has reports in it. */
export const isAdminView = (item: BoardItem): boolean => item.reports !== undefined;
export const answerItem = (id: string, status: BoardStatus, answer: string): Promise<boolean> => call('board_answer', { p_item: id, p_status: status, p_answer: answer });
export const hideItem = (id: string, hidden: boolean): Promise<boolean> => call('board_hide', { p_item: id, p_hidden: hidden });
/** Votes and comments move along. Can't be undone. */
export const mergeItem = (from: string, to: string): Promise<boolean> => call('board_merge', { p_from: from, p_to: to });
/** The author of an item or of one of its comments, here and in the find chat. */
export const blockAuthor = (id: string, comment: number | null): Promise<boolean> => call('board_block', { p_item: id, p_comment: comment });
export const unblockAuthor = (nickname: string): Promise<boolean> => call('find_unblock', { p_nickname: nickname });
/** false when there are other reports than the admin saw. */
export const clearReports = (id: string, seen: number): Promise<boolean> => call('board_reports_clear', { p_item: id, p_count: seen });

const BUCKET = 'board-photos';
/** Returns the path that board_add takes. A picture that is never sent is deleted by the server. */
export async function uploadPhoto(photo: Blob): Promise<string> {
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await db.storage.from(BUCKET).upload(path, photo, { contentType: 'image/jpeg' });
  if (error) throw new BoardError('photo_upload');
  return path;
}
/** Links to the private pictures, valid for one hour. */
export async function photoLinks(paths: readonly string[]): Promise<string[]> {
  const { data, error } = await db.storage.from(BUCKET).createSignedUrls([...paths], 3600);
  if (error || !data) throw new BoardError('network');
  return data.flatMap((d) => (d.signedUrl && !d.error ? [d.signedUrl] : []));
}
