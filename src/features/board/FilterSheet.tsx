// src/features/board/FilterSheet.tsx
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import type { BoardKind, BoardTopic } from './boardApi';
import { NO_FILTER, STATUSES, statusText, T, TOPICS, type BoardFilter } from './boardText';

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" aria-pressed={on} onClick={onClick}
      className={cn('h-11 rounded-full border px-4 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        on ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-foreground/35 bg-card')}
    >
      {children}
    </button>
  );
}

type FilterSheetProps = { kind: BoardKind; filter: BoardFilter; onChange: (filter: BoardFilter) => void; onClose: () => void };

export function FilterSheet({ kind, filter, onChange, onClose }: FilterSheetProps) {
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="bottom" aria-describedby={undefined} className="mx-auto flex max-h-[92dvh] max-w-[520px] flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[20px] px-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <SheetTitle className="text-left text-xl font-bold">{T.filter}</SheetTitle>
        <fieldset>
          <legend className="mb-2 font-semibold">{T.status}</legend>
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((s) => <Chip key={s} on={filter.status === s} onClick={() => onChange({ ...filter, status: filter.status === s ? null : s })}>{statusText(s, kind)}</Chip>)}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">{T.topic}</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(TOPICS) as [BoardTopic, string][]).map(([t, label]) => <Chip key={t} on={filter.topic === t} onClick={() => onChange({ ...filter, topic: filter.topic === t ? null : t })}>{label}</Chip>)}
          </div>
        </fieldset>
        <label className="flex min-h-11 items-center justify-between font-semibold">
          {T.mine}
          <Switch checked={filter.mine} onCheckedChange={(mine) => onChange({ ...filter, mine })} />
        </label>
        <div className="flex gap-2.5">
          <Button variant="outline" className="h-[50px] flex-1 rounded-xl text-[15px]" onClick={() => onChange(NO_FILTER)}>{T.clear}</Button>
          <Button className="h-[50px] flex-1 rounded-xl text-[15px]" onClick={onClose}>{T.show}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
