// src/features/board/BoardRow.tsx
// P226g: the row in Pesa, with the number of new things.
import { ChevronRight, MessageCirclePlus } from 'lucide-react';
import { newsText, T } from './boardText';
import { useNews } from './useBoard';

export function BoardRow({ className, onOpen }: { className: string; onOpen: () => void }) {
  const news = useNews();
  return (
    <button type="button" onClick={onOpen} className={className}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-accent text-primary">
        <MessageCirclePlus className="h-6 w-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold">{T.title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{T.hubLine}</span>
      </span>
      {news > 0 && <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-[13px] font-bold text-primary-foreground">{newsText(news)}</span>}
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
