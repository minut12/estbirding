// src/features/finds/WhoSheet.tsx
// P219e: who set which mark, so that others can help those who did not find the bird.
import { MessageCircle } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { Face } from './Face';
import { markTime } from './findText';
import type { FindDetail, FindMark, MarkKind } from './findsApi';
import { MARKS } from './marks';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-foreground';

type WhoSheetProps = {
  find: FindDetail;
  marks: readonly FindMark[];
  /** Shown instead of the names while they load or when they cannot be loaded. */
  note?: string;
  kind: MarkKind;
  onKind: (kind: MarkKind) => void;
  onWrite: (name: string) => void;
  onClose: () => void;
};

export function WhoSheet({ find, marks, note, kind, onKind, onWrite, onClose }: WhoSheetProps) {
  const people = marks.filter((m) => m.kind === kind);
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="bottom"
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="finds-look mx-auto flex max-h-[85dvh] max-w-2xl flex-col gap-0 rounded-t-[22px] px-[18px] pb-[calc(20px+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetTitle className="text-left text-[21px] font-extrabold">Kes mida m&auml;rkis</SheetTitle>
        <div className="mt-3.5 grid grid-cols-4 gap-[7px]">
          {MARKS.map((m) => (
            <button
              key={m.kind}
              type="button"
              aria-pressed={m.kind === kind}
              onClick={() => onKind(m.kind)}
              className={cn('flex h-[58px] flex-col items-center justify-center rounded-[14px]', FOCUS, m.kind === kind ? 'bg-primary text-primary-foreground' : 'bg-card')}
            >
              <b className="text-[17px] font-bold leading-tight tabular-nums">{find[m.kind]}</b>
              <span className="text-xs font-semibold">{m.label}</span>
            </button>
          ))}
        </div>
        <SheetDescription className={cn('mt-4 text-left text-[15px] leading-normal', !(kind === 'missed' && people.some((p) => !p.mine)) && 'sr-only')}>
          {kind === 'missed' ? <>Aita neid: kirjuta vestlusse, kus lind praegu on.</> : <>Nimed ja kellaajad</>}
        </SheetDescription>
        <ul className="mt-3 min-h-[120px] overflow-y-auto overscroll-contain">
          {people.map((p) => (
            <li key={p.name} className="flex items-center gap-3 border-t border-border py-2.5">
              <Face name={p.name} className="h-[42px] w-[42px] text-[17px]" />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[17px] font-bold">{p.mine ? 'Sina' : p.name}</b>
                <span className="text-sm text-muted-foreground">{markTime(p.at)}</span>
              </span>
              {!p.mine && !find.blocked && (
                <button
                  type="button"
                  aria-label={`Kirjuta: ${p.name}`}
                  onClick={() => onWrite(p.name)}
                  className={cn('flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-card px-4 text-[15px] font-bold', FOCUS)}
                >
                  <MessageCircle className="h-[17px] w-[17px]" aria-hidden="true" />Kirjuta
                </button>
              )}
            </li>
          ))}
          {people.length === 0 && <li className="py-8 text-center text-[15px] text-muted-foreground">{note ?? 'Siin ei ole veel nimesid.'}</li>}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
