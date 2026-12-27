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
  /** Admin only. */
  readonly hidden?: 'admin' | 'author' | null;
};

export type BoardComment = {
  readonly id: number;
  readonly name: string | null;
  readonly mine: boolean;
  readonly admin: boolean;
  readonly body: string;
  readonly at: string;
  /** Admin only. */
  readonly hidden?: boolean;
};

export type BoardDetail = BoardItem & {
  readonly expected: string;
  readonly answer: string | null;
  readonly answerAt: string | null;
  readonly answerName: string | null;
  readonly merged: readonly { readonly id: string; readonly title: string; readonly body: string; readonly name: string | null }[];
  readonly thread: readonly BoardComment[];
  /** Only for the author of a bug and admins. */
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

const CODES = ['sign in required', 'admin only', 'nickname_missing', 'nickname_invalid', 'nickname_taken', 'blocked', 'no item', 'too_fast'] as const;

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
