// src/features/board/useBoard.tsx
// P226d: the board, one item, and voting. A vote shows at once and is taken back when the database refuses it.
import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { NicknameSheet } from '@/features/finds/NicknameSheet';
import { BoardError, getBoard, getItem, getNews, markListSeen, markRead, vote, type Board, type BoardDetail, type BoardItem } from './boardApi';
import { errorText } from './boardText';

const BOARD = ['board'] as const;
const NEWS = ['board-news'] as const;
const itemKey = (id: string) => ['board-item', id] as const;

export const useBoard = () => useQuery({ queryKey: BOARD, queryFn: getBoard, staleTime: 30_000 });
export const useItem = (id: string) => useQuery({ queryKey: itemKey(id), queryFn: () => getItem(id), staleTime: 15_000 });

/** The number for the row in Pesa. 0 while it is not known: a missing number must not look like news. */
export const useNews = (): number => useQuery({ queryKey: NEWS, queryFn: getNews, staleTime: 30_000 }).data ?? 0;

/** The list was opened: what is in it now is no longer new. The dots stay until the list is closed or loads again. */
export function useListSeen(ready: boolean): void {
  const client = useQueryClient();
  useEffect(() => {
    if (!ready) return;
    let seen = false;
    markListSeen().then(() => { seen = true; return client.invalidateQueries({ queryKey: NEWS }); }, () => {}); // next time then
    return () => { if (seen) client.setQueryData<Board>(BOARD, (old) => old && { ...old, items: old.items.map((i) => ({ ...i, isNew: false })) }); };
  }, [ready, client]);
}

/** An item is open: it is read up to what it shows now. */
export function useMarkRead(item: BoardDetail | null | undefined): void {
  const client = useQueryClient();
  const id = item && !item.hidden && !item.mergedInto ? item.id : null;
  const shown = item && [item.status, item.answerAt, item.thread.at(-1)?.id].join();
  useEffect(() => {
    if (!id) return;
    markRead(id).then(() => {
      client.setQueryData<Board>(BOARD, (old) => old && { ...old, items: old.items.map((i) => (i.id === id ? { ...i, isNew: false, news: false } : i)) });
      return client.invalidateQueries({ queryKey: NEWS });
    }, () => {}); // stays unread
  }, [id, shown, client]);
}

/** Asks for a chat name when the database wants one, then does the job again. `sheet` has to be on the page. */
export function useName(): { readonly askName: (again: () => void) => void; readonly sheet: ReactNode } {
  const client = useQueryClient();
  const [again, setAgain] = useState<(() => void) | null>(null);
  return {
    askName: (job) => setAgain(() => job),
    sheet: again && (
      <NicknameSheet
        current={null}
        forBoard
        onClose={() => setAgain(null)}
        onSaved={(nickname) => {
          client.setQueryData<Board>(BOARD, (old) => old && { ...old, nickname });
          setAgain(null);
          again();
        }}
      />
    ),
  };
}

/** After a change by this user: the list and the open item. Other items load again when opened: a merge or a delete changes them too. */
export function useRefresh(): (id: string) => Promise<unknown> {
  const client = useQueryClient();
  return (id) => {
    client.removeQueries({ queryKey: ['board-item'], type: 'inactive' });
    return Promise.all([client.invalidateQueries({ queryKey: BOARD }), client.invalidateQueries({ queryKey: itemKey(id) })]);
  };
}

/** Does something with an item, says how it went and loads the item again. True when it worked. */
export function useAct(id: string): (job: () => Promise<unknown>, done: string, then?: () => void) => Promise<boolean> {
  const refresh = useRefresh();
  return async (job, done, then) => {
    try {
      if ((await job()) === false) throw new BoardError('unchanged');
      toast.success(done, { position: 'top-center' }); // the comment box is at the bottom
      then?.();
      await refresh(id);
      return true;
    } catch (e) {
      toast.error(errorText(e), { position: 'top-center' });
      void refresh(id); // shows what it really is now
      return false;
    }
  };
}

/** Items with a vote on its way, for the list and the open item together: a double tap is one vote. */
const busy = new Set<string>();

/** `sheet` has to be on the page, see useName. */
export function useVote(): { readonly castVote: (item: BoardItem) => void; readonly sheet: ReactNode } {
  const client = useQueryClient();
  const { askName, sheet } = useName();

  const show = (id: string, votes: number, voted: boolean) => {
    client.setQueryData<Board>(BOARD, (old) => old && { ...old, items: old.items.map((i) => (i.id === id ? { ...i, votes, voted } : i)) });
    client.setQueryData<BoardDetail | null>(itemKey(id), (old) => old && { ...old, votes, voted });
  };
  const send = async (item: BoardItem) => {
    if (busy.has(item.id)) return;
    busy.add(item.id);
    const on = !item.voted;
    // An answer that is already on its way still has the old number.
    await Promise.all([client.cancelQueries({ queryKey: BOARD }), client.cancelQueries({ queryKey: itemKey(item.id) })]);
    show(item.id, item.votes + (on ? 1 : -1), on);
    try {
      show(item.id, await vote(item.id, on), on);
    } catch (e) {
      show(item.id, item.votes, item.voted);
      if ((e as { code?: string }).code === 'nickname_missing') askName(() => { void send(item); });
      else toast.error(errorText(e), { position: 'top-center' });
    } finally {
      busy.delete(item.id);
      // Also starts again what was cancelled above. The list waits for the last vote, or it would show an old number.
      void client.invalidateQueries({ queryKey: itemKey(item.id) });
      if (busy.size === 0) void client.invalidateQueries({ queryKey: BOARD });
    }
  };

  return { castVote: (item) => { void send(item); }, sheet };
}
