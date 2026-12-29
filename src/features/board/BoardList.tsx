// src/features/board/BoardList.tsx
// P226d: the list of ideas and bugs with sorting, search and filters.
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronUp, MessageCircle, Search, SlidersHorizontal } from 'lucide-react';
import { GuideButton } from '@/components/GuideButton';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthContext';
import { PERMISSIONS } from '@/features/auth/permissions';
import { cn } from '@/lib/utils';
import type { Board, BoardItem, BoardKind } from './boardApi';
import { FORM, hiddenText, NO_FILTER, pickItems, reportsText, searchLabel, T, TOPICS, voteLabel, type BoardSort } from './boardText';
import { FilterSheet } from './FilterSheet';
import { StatusChip } from './StatusChip';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const ROUND = cn('grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-accent', FOCUS);

type BoardListProps = {
  board: Board;
  kind: BoardKind;
  onKind: (kind: BoardKind) => void;
  /** The item that is open beside the list. */
  selected?: string;
  onOpen: (id: string) => void;
  onVote: (item: BoardItem) => void;
  onNew: () => void;
  filterOpen: boolean;
  onFilterOpen: (open: boolean) => void;
  onBack: () => void;
};

export function BoardList({ board, kind, onKind, selected, onOpen, onVote, onNew, filterOpen, onFilterOpen, onBack }: BoardListProps) {
  const { permissions } = useAuth();
  const [sort, setSort] = useState<BoardSort>('top');
  const [query, setQuery] = useState<string | null>(null); // null = the search box is closed
  const [filter, setFilter] = useState(NO_FILTER);
  const all = board.items.filter((i) => i.kind === kind);
  const sorted = pickItems(board.items, kind, filter, query ?? '', sort);
  // A vote must not move the rows: the next tap would hit another item. The order changes with the sorting, the filters or the items.
  const orderKey = JSON.stringify([sort, sorted.map((i) => i.id).sort()]);
  const order = useMemo(() => sorted.map((i) => i.id), [orderKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = order.flatMap((id) => sorted.find((i) => i.id === id) ?? []);
  const filtered = !!(filter.status || filter.topic || filter.mine || filter.reported);
  const clear = () => { setFilter(NO_FILTER); setQuery(null); };

  return (
    <section aria-labelledby="board-title" className="flex h-full min-h-0 flex-col">
      <header className="flex flex-col gap-3 px-4 pt-3">
        <div className="flex items-center gap-0.5">
          <button type="button" aria-label={T.back} onClick={onBack} className={cn(ROUND, '-ml-3')}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
          <h1 id="board-title" className="whitespace-nowrap text-xl font-bold">{T.title}</h1>
          <span className="flex-1"><GuideButton topic="ideed" premium={permissions.includes(PERMISSIONS.overviewPremium)} /></span>
          <Button className="h-11 shrink-0 rounded-[10px] px-3.5 text-[14.5px] max-[359px]:px-2" onClick={onNew}>{FORM[kind].open}</Button>
        </div>
        <div className="flex rounded-xl bg-muted p-[3px]">
          {([['idea', T.ideas], ['bug', T.bugs]] as const).map(([k, label]) => {
            const n = board.items.filter((i) => i.kind === k).length;
            return (
              <button
                key={k} type="button" aria-pressed={kind === k}
                onClick={() => { if (kind !== k) { clear(); onKind(k); } }}
                className={cn('h-11 flex-1 rounded-[10px] text-[15px]', FOCUS, kind === k ? 'bg-card font-semibold shadow-sm' : 'font-medium text-foreground/75')}
              >
                {label}{n > 0 && <span className="font-medium"> {n}</span>}
              </button>
            );
          })}
        </div>
        {all.length > 0 && (
          <div className="-mr-2.5 flex items-center">
            {([['top', T.top], ['latest', T.latest]] as const).map(([s, label]) => (
              <button
                key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)}
                className={cn('mr-3 h-11 whitespace-nowrap rounded px-0.5 text-[14.5px]', FOCUS, sort === s ? 'font-bold text-primary' : 'font-medium text-foreground/75')}
              >
                {label}
              </button>
            ))}
            <span className="flex-1" />
            <button type="button" aria-label={T.search} aria-expanded={query !== null} onClick={() => setQuery(query === null ? '' : null)} className={ROUND}><Search className="h-[21px] w-[21px]" aria-hidden="true" /></button>
            <button type="button" aria-label={T.filter} onClick={() => onFilterOpen(true)} className={cn(ROUND, filtered && 'bg-accent text-primary')}><SlidersHorizontal className="h-[21px] w-[21px]" aria-hidden="true" /></button>
          </div>
        )}
        {all.length > 0 && query !== null && (
          <input
            autoFocus type="search" aria-label={searchLabel(kind)} placeholder={searchLabel(kind)} value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} autoComplete="off"
            className={cn('mb-2 h-[46px] w-full rounded-xl border border-input bg-card px-3.5 text-base placeholder:text-foreground/70', FOCUS)}
          />
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-1">
        {items.length > 0 ? (
          <ul className="divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
            {items.map((item) => (
              <li key={item.id} className={cn('flex gap-1 py-3 pl-2.5 pr-3.5', selected === item.id && 'bg-accent', item.hidden && 'opacity-60')}>
                <button
                  type="button" disabled={!!item.hidden} aria-pressed={item.voted} aria-label={voteLabel(item)} onClick={() => onVote(item)}
                  className={cn('flex h-[58px] w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[10px] border', FOCUS, item.voted ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/35')}
                >
                  <ChevronUp className="h-[18px] w-[18px] stroke-[2.6]" aria-hidden="true" />
                  <span className="text-base font-bold leading-none tabular-nums">{item.votes}</span>
                </button>
                <button type="button" aria-current={selected === item.id || undefined} onClick={() => onOpen(item.id)} className={cn('min-w-0 flex-1 rounded-md pl-2.5 text-left', FOCUS)}>
                  <span className="block text-base font-semibold leading-snug [overflow-wrap:anywhere]">{(item.isNew || item.news) && <><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-primary align-baseline" aria-hidden="true" /><span className="sr-only">{T.unread}: </span></>}{item.title}</span>
                  {item.body && <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-foreground/75 [overflow-wrap:anywhere]">{item.body}</span>}
                  <span className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-foreground/75">
                    <StatusChip item={item} />
                    {item.hidden && <span className="font-semibold">{hiddenText(item.hidden)}</span>}
                    {!!item.reports && <span className="font-semibold text-[#b3261e] dark:text-[#ff9d94]">{reportsText(item.reports)}</span>}
                    <span>{TOPICS[item.topic]}</span>
                    <span className="inline-flex items-center gap-1"><MessageCircle className="h-[15px] w-[15px]" aria-hidden="true" /><span className="sr-only">{T.comments}: </span>{item.comments}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : all.length > 0 ? (
          <div className="px-2 py-8 text-center text-foreground/75">
            <p>{T.noMatch}</p>
            <Button variant="ghost" className="mt-1 min-h-11 text-primary" onClick={clear}>{T.clear}</Button>
          </div>
        ) : (
          <div className="flex flex-col items-center px-3 pt-10 text-center">
            <svg width="92" height="68" viewBox="0 0 92 68" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-primary">
              <path d="M8 38h76c-3 17-18 26-38 26S11 55 8 38z" className="fill-accent" /><path d="M18 52l24-13M34 61l30-21M34 38c0-14 5-26 12-26s12 12 12 26" />
            </svg>
            <h2 className="mt-4 text-xl font-bold [text-wrap:balance]">{kind === 'bug' ? T.noBugs : T.noIdeas}</h2>
            <p className="mb-4 mt-1.5 max-w-[300px] text-foreground/75">{kind === 'bug' ? T.noBugsText : T.noIdeasText}</p>
            <Button className="h-[50px] rounded-xl px-6 text-base" onClick={onNew}>{FORM[kind].open}</Button>
          </div>
        )}
      </div>
      {filterOpen && <FilterSheet kind={kind} admin={board.admin} filter={filter} onChange={setFilter} onClose={() => onFilterOpen(false)} />}
    </section>
  );
}
