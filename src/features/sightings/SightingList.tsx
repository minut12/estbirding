// src/features/sightings/SightingList.tsx
// P227e: "Lisatud vaatlused": what is on the map, what has left it, and the birds that Elurikkus has got too.
import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Confirm } from '@/features/board/Confirm';
import { cn } from '@/lib/utils';
import { deleteSighting, hideSighting, type Sighting } from './sightingsApi';
import { dayText, lineOf, statusText, T } from './sightingText';
import { BERRY, Bird, FOCUS } from './parts';

type SightingListProps = { sightings: readonly Sighting[]; avatars: Record<string, string>; onEdit: (s: Sighting) => void; onChanged: () => Promise<unknown> };

export function SightingList({ sightings, avatars, onEdit, onChanged }: SightingListProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState<Sighting | null>(null);
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(false);
    try { await run(); await onChanged(); } catch { setFailed(true); }
    setBusy(false);
  };
  const icon = cn('grid h-11 w-11 place-items-center rounded-lg disabled:opacity-50', FOCUS);
  return (
    <>
      <p role="alert" className="text-[14px] font-medium text-destructive empty:hidden">{failed && T.failed}</p>
      {sightings.length === 0 && <p className="py-4 text-[15px]">{T.empty}</p>}
      <ul className="divide-y divide-border">
        {sightings.map((s) => {
          const onMap = s.status === 'map';
          return (
            <li key={s.id} className="flex flex-col gap-2.5 py-3">
              <div className="flex items-center gap-3">
                <span className="shrink-0 rounded-full border-2" style={{ borderColor: onMap ? BERRY : 'hsl(var(--border))' }}><Bird src={avatars[s.name]} size={42} className={onMap ? '' : 'grayscale'} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{s.name}</div>
                  <div className="text-[13px] text-foreground/75">{lineOf(s)}</div>
                  <div className={cn('text-[12.5px] font-semibold', onMap ? 'text-primary' : 'text-foreground/75')}>{statusText(s)}</div>
                </div>
                <div className="-mr-2.5 flex">
                  <button type="button" disabled={busy} aria-label={`${T.change}: ${s.name}`} onClick={() => onEdit(s)} className={icon}><Pencil className="h-[18px] w-[18px]" aria-hidden="true" /></button>
                  <button type="button" disabled={busy} aria-label={`${T.delete}: ${s.name}`} onClick={() => setAsked(s)} className={cn(icon, 'text-destructive')}><Trash2 className="h-[18px] w-[18px]" aria-hidden="true" /></button>
                </div>
              </div>
              {s.match && (
                <div className="flex flex-col gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-[13.5px] text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                  <p><strong>{s.match.source === 'eBird' ? 'eBirdis' : 'Elurikkuses'} {T.sameBird}</strong> {[dayText(s.match.date), s.match.place].filter(Boolean).join(', ')}. {T.sameAsk}</p>
                  <div className="flex gap-2">
                    <Button type="button" disabled={busy} onClick={() => { void act(() => hideSighting(s.id, true)); }} className="h-11 rounded-[10px]">{T.hide}</Button>
                    <Button type="button" variant="outline" disabled={busy} onClick={() => { void act(() => hideSighting(s.id, false)); }} className="h-11 rounded-[10px] text-foreground">{T.keep}</Button>
                  </div>
                </div>
              )}
              {s.status === 'hidden' && <Button type="button" variant="outline" disabled={busy} onClick={() => { void act(() => hideSighting(s.id, false)); }} className="h-11 self-start rounded-[10px]">{T.showAgain}</Button>}
            </li>
          );
        })}
      </ul>
      <Confirm
        question={asked && { title: T.deleteAsk, text: `${asked.name}, ${lineOf(asked)}`, button: T.delete, run: () => { void act(() => deleteSighting(asked.id)); } }}
        onClose={() => setAsked(null)}
      />
    </>
  );
}
