// src/features/board/useBoard.tsx
// P226d: the board, one item, and voting. A vote shows at once and is taken back when the database refuses it.
import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { NicknameSheet } from '@/features/finds/NicknameSheet';
import { getBoard, getItem, vote, type Board, type BoardDetail, type BoardItem } from './boardApi';
import { errorText } from './boardText';

const BOARD = ['board'] as const;
const itemKey = (id: string) => ['board-item', id] as const;

export const useBoard = () => useQuery({ queryKey: BOARD, queryFn: getBoard, staleTime: 30_000 });
export const useItem = (id: string) => useQuery({ queryKey: itemKey(id), queryFn: () => getItem(id), staleTime: 15_000 });

/** Items with a vote on its way, for the list and the open item together: a double tap is one vote. */
const busy = new Set<string>();

/** `sheet` asks for a chat name before the first vote, and has to be on the page. */
export function useVote(): { readonly castVote: (item: BoardItem) => void; readonly sheet: ReactNode } {
  const client = useQueryClient();
  const [waiting, setWaiting] = useState<BoardItem | null>(null);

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
      if ((e as { code?: string }).code === 'nickname_missing') setWaiting(item);
      else toast.error(errorText(e), { position: 'top-center' });
    } finally {
      busy.delete(item.id);
      // Also starts again what was cancelled above. The list waits for the last vote, or it would show an old number.
      void client.invalidateQueries({ queryKey: itemKey(item.id) });
      if (busy.size === 0) void client.invalidateQueries({ queryKey: BOARD });
    }
  };

  return {
    castVote: (item) => { void send(item); },
    sheet: waiting && (
      <NicknameSheet
        current={null}
        forBoard
        onClose={() => setWaiting(null)}
        onSaved={(nickname) => {
          client.setQueryData<Board>(BOARD, (old) => old && { ...old, nickname });
          setWaiting(null);
          void send(waiting);
        }}
      />
    ),
  };
}
