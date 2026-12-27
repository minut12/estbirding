// src/features/board/ItemView.tsx
// P226d/P226e: one idea or bug: text, votes, the official answer, the comments and the comment box. What users wrote is shown as plain text.
import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Face } from '@/features/finds/Face';
import { cn } from '@/lib/utils';
import type { BoardDetail, BoardItem } from './boardApi';
import { agoText, errorText, mergedLabel, T, tierText, TOPICS, voteWord } from './boardText';
import { BugPhotos } from './BugPhotos';
import { Composer } from './Composer';
import { ItemMenu } from './ItemMenu';
import { StatusChip } from './StatusChip';
import { useItem } from './useBoard';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const USER_TEXT = 'whitespace-pre-wrap [overflow-wrap:anywhere]';

type ItemViewProps = {
  id: string;
  /** Only when the item is a page of its own. */
  onBack?: () => void;
  onVote: (item: BoardItem) => void;
  /** This item was merged into another one. */
  onMerged: (id: string) => void;
  /** The author deleted it. */
  onDeleted: () => void;
};

export function ItemView({ id, onBack, onVote, onMerged, onDeleted }: ItemViewProps) {
  const { data: item, error, isPending, refetch } = useItem(id);
  const target = item?.mergedInto;
  const end = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const count = item?.thread.length;
  useEffect(() => { // shows the comment that was just sent
    if (!sent.current) return;
    sent.current = false;
    end.current?.scrollIntoView({ block: 'end' });
  }, [count]);
  useEffect(() => { if (target) onMerged(target); }, [target]); // eslint-disable-line react-hooks/exhaustive-deps -- once per target

  return (
    <article className="flex h-full min-h-0 flex-col">
      <div className={cn('flex min-h-[52px] shrink-0 items-center gap-2.5 pt-2', onBack ? 'pl-1 pr-1.5' : 'pl-7 pr-4')}>
        {onBack && <button type="button" aria-label={T.back} onClick={onBack} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-accent', FOCUS)}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>}
        {item && !target && <><StatusChip item={item} /><span className="text-sm text-foreground/75">{TOPICS[item.topic]}</span>{item.hidden && <span className="text-sm font-semibold">{T.hidden}</span>}<ItemMenu item={item} onDeleted={onDeleted} className="ml-auto" /></>}
      </div>
      <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(24px+env(safe-area-inset-bottom))] pt-2', onBack ? 'px-4' : 'px-7')}>
        {item && !target ? <Content item={item} onVote={onVote} /> : isPending || target ? (
          <p role="status" className="py-12 text-center text-foreground/75">{T.loading}</p>
        ) : (
          <div role="status" className="py-12 text-center text-foreground/75">
            <p>{error ? errorText(error) : T.gone}</p>
            {error && <Button variant="outline" className="mt-3 min-h-11" onClick={() => { void refetch(); }}>{T.retry}</Button>}
          </div>
        )}
        <div ref={end} className="h-px" />
      </div>
      {item && !target && !item.hidden && <Composer id={item.id} onSent={() => { sent.current = true; }} />}
    </article>
  );
}

function Content({ item, onVote }: { item: BoardDetail; onVote: (item: BoardItem) => void }) {
  const author = item.name ?? T.noName;
  const facts = item.info && ([[T.version, item.info.version], [T.page, item.info.page], [T.device, item.info.device], [T.tier, tierText(item.info.tier)]] as const).filter(([, v]) => v);
  return (
    <div className="mx-auto max-w-[680px]">
      <h1 className="text-[22px] font-bold leading-tight [overflow-wrap:anywhere] [text-wrap:balance]">{item.title}</h1>
      <p className="mt-2.5 flex items-center gap-2 text-sm text-foreground/75">
        <Face name={author} className="h-7 w-7 text-[13px]" /><span><b className="font-semibold text-foreground">{author}</b>, {agoText(item.at)}</span>
      </p>
      {item.kind === 'bug' && <h2 className="mt-4 text-sm font-bold">{T.what}</h2>}
      {item.body && <p className={cn('text-base leading-normal', USER_TEXT, item.kind === 'bug' ? 'mt-0.5' : 'mt-3.5')}>{item.body}</p>}
      {item.expected && <><h2 className="mt-3.5 text-sm font-bold">{T.expected}</h2><p className={cn('mt-0.5 text-base leading-normal', USER_TEXT)}>{item.expected}</p></>}
      {((facts && facts.length > 0) || !!item.photos?.length) && (
        <div className="mt-4 rounded-xl border border-dashed border-foreground/35 px-3.5 py-3">
          <p className="text-[13.5px] text-foreground/75">{T.private}</p>
          {!!item.photos?.length && <BugPhotos paths={item.photos} />}
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
            {facts?.map(([k, v]) => <div key={k} className="contents"><dt className="text-foreground/75">{k}</dt><dd className="[overflow-wrap:anywhere]">{v}</dd></div>)}
          </dl>
        </div>
      )}
      <button
        type="button" disabled={!!item.hidden} aria-pressed={item.voted} onClick={() => onVote(item)}
        className={cn('mt-[18px] inline-flex min-h-12 items-center gap-2 rounded-xl border pl-3 pr-4 font-semibold disabled:opacity-50', FOCUS, item.voted ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/35')}
      >
        <ChevronUp className="h-5 w-5 stroke-[2.6]" aria-hidden="true" /><span className="text-[17px] font-bold tabular-nums">{item.votes}</span>{voteWord(item)}
      </button>
      {item.answer && (
        <section className="mt-5 rounded-[14px] bg-[#e4efe7] px-4 py-3.5 text-[#1d3f2b] dark:bg-[#1c3828] dark:text-[#d5eadc]">
          <h2 className="font-bold">{T.answer}</h2>
          <p className={cn('mb-2 mt-1 text-[15px] leading-normal', USER_TEXT)}>{item.answer}</p>
          <p className="text-[13.5px]">{[item.answerName ?? T.admin, item.answerAt && agoText(item.answerAt)].filter(Boolean).join(', ')}</p>
        </section>
      )}
      {item.merged.length > 0 && (
        <section className="mt-6">
          <h2 className="text-[17px] font-bold">{mergedLabel(item.kind)}</h2>
          <ul className="mt-1 divide-y divide-border">
            {item.merged.map((m) => <li key={m.id} className="py-2.5"><p className="font-semibold [overflow-wrap:anywhere]">{m.title}</p>{m.body && <p className={cn('text-[15px]', USER_TEXT)}>{m.body}</p>}<p className="text-sm text-foreground/75">{m.name ?? T.noName}</p></li>)}
          </ul>
        </section>
      )}
      <h2 className="mt-6 text-[17px] font-bold">{T.comments} {item.comments > 0 && <span className="font-medium text-foreground/75">{item.comments}</span>}</h2>
      {item.thread.length === 0 ? <p className="mt-1.5 text-[15px] text-foreground/75">{T.noComments}</p> : (
        <ul>
          {item.thread.map((c) => {
            const name = c.name ?? T.noName;
            return (
              <li key={c.id} className={cn('flex gap-2.5 pt-3.5', c.hidden && 'opacity-60')}>
                <Face name={name} className="h-[34px] w-[34px] text-[15px]" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-foreground/75">
                    <b className="font-semibold text-foreground">{name}</b>
                    {c.admin && <span className="rounded-md bg-[#e4efe7] px-1.5 text-[12.5px] font-semibold text-[#1d3f2b] dark:bg-[#1c3828] dark:text-[#d5eadc]">{T.admin}</span>}
                    {agoText(c.at)}{c.hidden && <span className="font-semibold">{T.hidden}</span>}
                  </p>
                  <p className={cn('text-[15px] leading-normal', USER_TEXT)}>{c.body}</p>
                </div>
                {!c.hidden && <ItemMenu item={item} comment={c} className="-mr-2.5 -mt-1.5" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
