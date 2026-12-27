// src/features/board/Composer.tsx
// P226e: the comment box under an open item.
import { useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { addComment } from './boardApi';
import { errorText, T } from './boardText';
import { useBoard, useName, useRefresh } from './useBoard';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export function Composer({ id, onSent }: { id: string; onSent: () => void }) {
  const { data: board } = useBoard();
  const { askName, sheet } = useName();
  const refresh = useRefresh();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const grow = () => { const b = box.current; if (b) { b.style.height = 'auto'; b.style.height = `${Math.min(b.scrollHeight + 2, 140)}px`; } };

  const send = async () => {
    setBusy(true);
    try {
      await addComment(id, text.trim());
      setText('');
      requestAnimationFrame(grow);
      onSent();
      await refresh(id);
    } catch (e) {
      if ((e as { code?: string }).code === 'nickname_missing') askName(() => { void send(); });
      else toast.error(errorText(e), { position: 'top-center' });
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (!busy && text.trim()) void send(); };

  return (
    <div className="shrink-0 border-t border-border px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5">
      {board?.blocked ? <p className="py-2 text-center text-[15px]">{errorText({ code: 'blocked' })}</p> : (
        <form onSubmit={submit} className="mx-auto flex max-w-[680px] items-end gap-2">
          <textarea
            ref={box} rows={1} aria-label={T.writeComment} placeholder={T.writeComment} value={text} onChange={(e) => { setText(e.target.value); grow(); }} readOnly={busy} maxLength={1000}
            className={cn('h-12 max-h-[140px] min-w-0 flex-1 resize-none rounded-3xl border border-foreground/35 bg-card px-[18px] py-[11px] text-base leading-6 placeholder:text-foreground/70', FOCUS)}
          />
          <button type="submit" aria-label={T.send} aria-busy={busy} disabled={busy || !text.trim()} className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50', FOCUS)}><Send className="h-5 w-5" aria-hidden="true" /></button>
        </form>
      )}
      {sheet}
    </div>
  );
}
