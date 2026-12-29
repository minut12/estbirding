// src/features/board/BoardScreen.tsx
// P226d: full-screen layer over the app for /ideed/<id>: a phone shows the item, a computer the item beside the list.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthContext';
import { useVisibleArea } from '@/features/finds/useVisibleArea';
import { useWide } from '@/features/finds/useWide';
import { BoardPage } from './BoardPage';
import { itemPath, newKind } from './boardRoute';
import { T } from './boardText';
import { canSeeBoard } from './boardAccess';
import { ItemView } from './ItemView';
import { NewItemForm } from './NewItemForm';
import { useVote } from './useBoard';

export function BoardScreen({ id }: { id: string }) {
  const { role, permissions, refreshRole } = useAuth();
  const navigate = useNavigate();
  const wide = useWide();
  const box = useRef<HTMLDivElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const { castVote, sheet } = useVote();
  const form = newKind(id);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, [id]);

  // Keeps the comment box above the phone keyboard.
  useVisibleArea(({ top, height }) => {
    if (!box.current) return;
    box.current.style.top = `${top}px`;
    box.current.style.height = `${height}px`;
  });

  // Opened from a link there is nothing to go back to: the item leads to the list in Pesa.
  const back = () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate('/', { replace: true, state: { estbirding: { activeTab: 'ideed' } } });
  };

  return (
    <div ref={box} tabIndex={-1} className="fixed inset-x-0 top-0 z-50 h-[100dvh] bg-background shadow-[0_30dvh_hsl(var(--background)),0_60dvh_hsl(var(--background))] outline-none">
      {role === null ? (
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <p role="status">{T.loading}</p>
          <Button className="min-h-11" onClick={() => { void refreshRole(); }}>{T.retry}</Button>
          <Button variant="ghost" className="min-h-11" onClick={back}>{T.back}</Button>
        </div>
      ) : !canSeeBoard(permissions) ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p>{T.noAccess}</p>
          <Button variant="outline" className="min-h-11" onClick={() => { void refreshRole(); }}>{T.retry}</Button>
          <Button className="min-h-11" onClick={() => navigate('/', { replace: true })}>{T.back}</Button>
        </div>
      ) : wide ? (
        <BoardPage key={id} start={id} filterOpen={filterOpen} onFilterOpen={setFilterOpen} onBack={back} />
      ) : (
        <>
          {form
            ? <NewItemForm key={form} kind={form} onBack={back} onSent={(next) => navigate(itemPath(next), { replace: true })} onOpen={(next) => navigate(itemPath(next))} onVote={castVote} />
            : <ItemView key={id} id={id} onBack={back} onVote={castVote} onMerged={(next) => navigate(itemPath(next), { replace: true })} onDeleted={back} />}
          {sheet}
        </>
      )}
    </div>
  );
}
