// src/features/board/BoardPage.tsx
// P226d: the list of Ideed ja vead. From 901 px up an open item stands beside it; on a phone it is a page of its own.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWide } from '@/features/finds/useWide';
import type { BoardKind } from './boardApi';
import { BoardList } from './BoardList';
import { itemPath, NEW_PATHS, newKind } from './boardRoute';
import { errorText, T } from './boardText';
import { ItemView } from './ItemView';
import { NewItemForm } from './NewItemForm';
import { useBoard, useListSeen, useVote } from './useBoard';

type BoardPageProps = {
  /** Opened from a link to this item, or to a form. */
  start?: string;
  filterOpen: boolean;
  onFilterOpen: (open: boolean) => void;
  onBack: () => void;
};

export function BoardPage({ start, filterOpen, onFilterOpen, onBack }: BoardPageProps) {
  const navigate = useNavigate();
  const wide = useWide();
  const { data: board, error, refetch } = useBoard();
  const { castVote, sheet } = useVote();
  useListSeen(!!board);
  const [picked, setPicked] = useState<string | undefined>(start); // an item, or a form (NEW_PATHS)
  const [chosenKind, setKind] = useState<BoardKind>();
  const form = picked ? newKind(picked) : null;

  const item = board?.items.find((i) => i.id === picked);
  const kind = chosenKind ?? form ?? item?.kind ?? 'idea';

  if (!board) {
    return (
      <div className="mx-auto max-w-[720px] px-4 pt-3">
        <button type="button" aria-label={T.back} onClick={onBack} className="-ml-3 grid h-11 w-11 place-items-center rounded-full hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
        <div role="status" className="py-12 text-center text-foreground/75">
          <p>{error ? errorText(error) : T.loading}</p>
          {error && <Button variant="outline" className="mt-3 min-h-11" onClick={() => { void refetch(); }}>{T.retry}</Button>}
        </div>
      </div>
    );
  }
  const list = (
    <BoardList
      board={board} kind={kind} onKind={(k) => { setKind(k); setPicked(undefined); }} selected={wide ? picked : undefined}
      onOpen={wide ? setPicked : (id) => navigate(itemPath(id))} onVote={castVote}
      onNew={() => (wide ? setPicked(NEW_PATHS[kind]) : navigate(itemPath(NEW_PATHS[kind])))} filterOpen={filterOpen} onFilterOpen={onFilterOpen} onBack={onBack}
    />
  );
  return (
    <>
      {wide ? (
        <div className="mx-auto flex h-full max-w-[1160px] gap-5 px-6 py-4">
          <div className="min-w-0 basis-[430px]">{list}</div>
          <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-border bg-card">
            {form ? <NewItemForm key={form} kind={form} onBack={() => setPicked(undefined)} onSent={(id) => { setKind(form); setPicked(id); }} onOpen={setPicked} onVote={castVote} />
              : picked ? <ItemView key={picked} id={picked} onVote={castVote} onMerged={setPicked} onDeleted={() => setPicked(undefined)} />
              : <p className="grid h-full place-items-center px-6 text-center text-foreground/75">{T.pick}</p>}
          </div>
        </div>
      ) : <div className="mx-auto h-full max-w-[720px]">{list}</div>}
      {sheet}
    </>
  );
}
