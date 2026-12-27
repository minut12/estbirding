// src/test/boardPush.test.ts
// P226g: texts of the board pushes, and the same status words in the app and on the server.
import { describe, expect, it } from 'vitest';
import { STATUSES, statusText } from '@/features/board/boardText';
import { boardMessage, STATUS_WORDS, type BoardPush } from '../../supabase/functions/_shared/boardPush';

const push = (o: Partial<BoardPush>): BoardPush => ({ push_kind: 'new', item_id: 'x1', item_kind: 'idea', title: 'Linnu h\u00e4\u00e4l', status: 'done', ...o });

describe('board pushes', () => {
  it('have the same status words as the app', () => {
    expect(Object.keys(STATUS_WORDS)).toEqual([...STATUSES]);
    for (const s of STATUSES) expect(STATUS_WORDS[s]).toEqual([statusText(s, 'idea'), statusText(s, 'bug')]);
  });
  it('open the item, one notification per item and kind', () => {
    expect(boardMessage(push({}))).toEqual({ title: 'Uus idee', body: 'Linnu h\u00e4\u00e4l', url: '/ideed/x1', tag: 'ideed-x1-new' });
  });
  it('name the status in the words of ideas or bugs', () => {
    expect(boardMessage(push({ push_kind: 'status' })).body).toBe('Linnu h\u00e4\u00e4l\nOlek: Valmis');
    expect(boardMessage(push({ push_kind: 'answer', item_kind: 'bug' }))).toMatchObject({ title: 'Sinu veateatele vastati', body: 'Linnu h\u00e4\u00e4l\nOlek: Parandatud' });
    expect(boardMessage(push({ push_kind: 'comment' })).body).toBe('Linnu h\u00e4\u00e4l');
  });
});
