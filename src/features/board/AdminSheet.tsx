// src/features/board/AdminSheet.tsx
// P226f: "Halda" on an open item: status and official answer, merge, hide, block. The database lets only admins do these.
import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { answerItem, blockAuthor, hideItem, mergeItem, unblockAuthor, type BoardDetail, type BoardItem, type BoardStatus } from './boardApi';
import { MERGE, NO_FILTER, pickItems, searchLabel, similarItems, STATUSES, statusText, T } from './boardText';
import { Chip } from './Chip';
import { Confirm, type Question } from './Confirm';
import { StatusChip } from './StatusChip';
import { useAct, useBoard } from './useBoard';

type Draft = { readonly status: BoardStatus; readonly answer: string };
// An answer that was not saved survives closing the sheet and Back, but not a change made meanwhile: it would overwrite that.
const drafts = new Map<string, { readonly base: Draft; readonly draft: Draft }>();
const equal = (a: Draft, b: Draft): boolean => a.status === b.status && a.answer.trim() === b.answer.trim();

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const FIELD = cn('w-full rounded-xl border border-foreground/35 bg-card px-3.5 text-base placeholder:text-foreground/70', FOCUS);
const ROW = 'block min-h-[58px] w-full px-3.5 py-2 text-left disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary';

type AdminSheetProps = { item: BoardDetail; onMerged: (id: string) => void; onClose: () => void };

export function AdminSheet({ item, onMerged, onClose }: AdminSheetProps) {
  const act = useAct(item.id);
  const now: Draft = { status: item.status, answer: item.answer ?? '' };
  const [draft, setDraft] = useState<Draft>(() => { const old = drafts.get(item.id); return old && equal(old.base, now) ? old.draft : now; });
  const [merging, setMerging] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);
  const change = (part: Partial<Draft>) => { const next = { ...draft, ...part }; drafts.set(item.id, { base: now, draft: next }); setDraft(next); };
  const same = equal(draft, now);

  const run = async (job: () => Promise<unknown>, done: string, then?: () => void) => {
    setBusy(true);
    if (await act(job, done, then)) onClose();
    else setBusy(false);
  };
  const askMerge = (to: BoardItem) => setQuestion({
    title: MERGE[item.kind].ask, text: `\u201e${item.title}\u201c \u2192 \u201e${to.title}\u201c. ${T.mergeLine}. ${T.noUndo}`, button: T.mergeDo,
    run: () => { void run(() => mergeItem(item.id, to.id), T.merged, () => onMerged(to.id)); },
  });

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="bottom" aria-describedby={undefined} className="mx-auto flex max-h-[92dvh] max-w-[520px] flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[20px] px-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
        {merging ? <MergePicker item={item} onBack={() => setMerging(false)} onPick={askMerge} /> : (
          <>
            <SheetTitle className="text-left text-xl font-bold">{T.manage}</SheetTitle>
            <fieldset disabled={busy}>
              <legend className="mb-2 font-semibold">{T.status}</legend>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map((s) => <Chip key={s} on={draft.status === s} onClick={() => change({ status: s })}>{statusText(s, item.kind)}</Chip>)}
              </div>
            </fieldset>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="board-answer" className="font-semibold">{T.answer}</label>
              <textarea id="board-answer" readOnly={busy} value={draft.answer} onChange={(e) => change({ answer: e.target.value })} maxLength={2000} className={cn(FIELD, 'min-h-[110px] resize-y py-3')} />
            </div>
            <Button className="h-[50px] shrink-0 rounded-xl text-[17px]" disabled={busy || same} onClick={() => { void run(() => answerItem(item.id, draft.status, draft.answer.trim()), T.saved, () => drafts.delete(item.id)); }}>{T.save}</Button>
            <div className="shrink-0 divide-y divide-border overflow-hidden rounded-[14px] border border-border">
              {!item.hidden && <Row name={T.merge} line={T.mergeLine} disabled={busy} onClick={() => setMerging(true)} />}
              {!item.hidden && <Row name={T.hide} line={T.hideLine} disabled={busy} onClick={() => { void run(() => hideItem(item.id, true), T.hideDone); }} />}
              {item.hidden === 'admin' && <Row name={T.unhide} line={T.unhideLine} disabled={busy} onClick={() => { void run(() => hideItem(item.id, false), T.unhideDone); }} />}
              {!item.mine && item.name && (item.blocked
                ? <Row name={T.unblock} line={T.unblockLine} disabled={busy} onClick={() => { void run(() => unblockAuthor(item.name ?? ''), T.unblockDone); }} />
                : <Row red name={T.block} line={T.blockLine} disabled={busy} onClick={() => setQuestion({ title: T.blockAsk, text: `${item.name}. ${T.blockLine}.`, button: T.blockDo, run: () => { void run(() => blockAuthor(item.id, null), T.blockDone); } })} />)}
            </div>
          </>
        )}
        <Confirm question={question} onClose={() => setQuestion(null)} />
      </SheetContent>
    </Sheet>
  );
}

function Row({ name, line, red, disabled, onClick }: { name: string; line: string; red?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={ROW}>
      <span className={cn('block font-semibold', red && 'text-[#b3261e] dark:text-[#ff9d94]')}>{name}</span>
      <span className="block text-[13.5px] text-foreground/75">{line}</span>
    </button>
  );
}

/** Similar titles first, then the rest by votes. */
function MergePicker({ item, onBack, onPick }: { item: BoardDetail; onBack: () => void; onPick: (to: BoardItem) => void }) {
  const { data: board } = useBoard();
  const [query, setQuery] = useState('');
  const others = (board?.items ?? []).filter((i) => i.id !== item.id && !i.hidden);
  const found = pickItems(others, item.kind, NO_FILTER, query, 'top');
  const similar = query.trim() ? [] : similarItems(others, item.kind, item.title);
  const list = [...similar, ...found.filter((i) => !similar.includes(i))].slice(0, 30);
  return (
    <>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={T.back} onClick={onBack} className={cn('-ml-3 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-accent', FOCUS)}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
        <SheetTitle className="pr-6 text-left text-lg font-bold">{MERGE[item.kind].pick}</SheetTitle>
      </div>
      <input type="search" aria-label={searchLabel(item.kind)} placeholder={searchLabel(item.kind)} value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} autoComplete="off" className={cn(FIELD, 'h-[46px] shrink-0')} />
      {list.length === 0 ? <p role="status" className="py-6 text-center text-foreground/75">{board ? T.mergeNone : T.loading}</p> : (
        <ul className="shrink-0 divide-y divide-border overflow-hidden rounded-[14px] border border-border">
          {list.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onPick(i)} className={ROW}>
                <span className="block font-semibold [overflow-wrap:anywhere]">{i.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] text-foreground/75"><StatusChip item={i} />{i.votes} {i.votes === 1 ? T.oneVote : T.manyVotes}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
