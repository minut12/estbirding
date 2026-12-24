// src/features/pesa/Counties.tsx
// P218d2: Minu liigid maakonniti: how many species the user has seen in each county, on a map and as a list.
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { COUNTY_MAP } from './countyMap';
import { firstYear, nameMissing } from './pesakastData';
import { countyList, statusNote, T } from './pesakastTexts';
import type { PesakastStore } from './usePesakast';

const STEPS = [[100, '#164a2f'], [50, '#2d764b'], [25, '#6fb78d'], [10, '#9ccdb0'], [1, '#cfe6d7']] as const;
const shade = (n: number) => STEPS.find(([from]) => n >= from)?.[1] ?? '#d5dcd7';

type CountiesProps = { store: PesakastStore; onBack: () => void; onOpenName: () => void };

export function Counties({ store, onBack, onOpenName }: CountiesProps) {
  const { data, problem, reload } = store;
  const [yearly, setYearly] = useState(false);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const askName = !!data && nameMissing(data);
  const year = pickedYear ?? data?.year ?? 0;
  const rows = data ? countyList(data, yearly ? year : 0) : [];
  const species = new Map(rows.map((r) => [r.name, r.species]));
  const most = Math.max(1, rows[0]?.species ?? 0);
  const note = data ? statusNote(data, problem) : { text: problem ? T.hubFailed : T.hubReading, retry: !!problem };

  return (
    <div className="absolute inset-0 overflow-y-auto overscroll-contain bg-background">
      <div className="mx-auto max-w-[720px] px-4 pb-[calc(110px+env(safe-area-inset-bottom))] pt-[18px] min-[901px]:pb-8">
        <header className="flex items-center gap-1">
          <button type="button" onClick={onBack} aria-label={T.goBack} className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <ChevronLeft className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
          </button>
          <h1 ref={title} tabIndex={-1} className="outline-none text-[22px] font-bold leading-tight">{T.counties}</h1>
        </header>
        {note && !askName && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-accent px-4 py-3 text-[15px] leading-snug">
            <p className="min-w-[200px] flex-1">{note.text}</p>
            {note.retry && <Button variant="outline" className="min-h-11" onClick={reload}>{T.retry}</Button>}
          </div>
        )}
        {askName && (
          <div className="mt-3 flex flex-col items-start gap-3 rounded-xl bg-accent px-4 py-3 text-[15px] leading-snug">
            <p>{data.state === 'no_name' ? T.countiesNameFirst : T.hubCheckName}</p>
            <Button className="min-h-11" onClick={onOpenName}>{T.nameOpen}</Button>
          </div>
        )}
        {data && !askName && data.records > 0 && (
          <>
            <div className="my-3 grid grid-cols-2 gap-1 rounded-xl bg-accent p-1">
              {[false, true].map((y) => (
                <button key={String(y)} type="button" aria-pressed={yearly === y} onClick={() => setYearly(y)}
                  className={cn('h-11 rounded-[9px] text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', yearly === y && 'bg-card text-primary shadow-sm')}>
                  {y ? year : T.career}
                </button>
              ))}
            </div>
            {yearly && (
              <div className="mb-3 flex items-center justify-center gap-2.5">
                <Button variant="outline" size="icon" className="h-11 w-11" aria-label={T.prevYear} disabled={year <= firstYear(data)} onClick={() => setPickedYear(year - 1)}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></Button>
                <span aria-live="polite" className="min-w-20 text-center text-[22px] font-bold tabular-nums">{year}</span>
                <Button variant="outline" size="icon" className="h-11 w-11" aria-label={T.nextYear} disabled={year >= data.year} onClick={() => setPickedYear(year + 1)}><ChevronRight className="h-5 w-5" aria-hidden="true" /></Button>
              </div>
            )}
            <div className="mx-auto max-w-[560px]">
              <svg viewBox="0 0 358 240" width="100%" role="img" aria-label={T.countiesMap} className="block">
                {COUNTY_MAP.map((c) => <path key={c.name} d={c.d} fill={shade(species.get(c.name) ?? 0)} stroke="#ffffff" strokeWidth="1.2" />)}
                {COUNTY_MAP.map((c) => {
                  const n = species.get(c.name) ?? 0;
                  return <text key={c.name} x={c.x} y={c.y} textAnchor="middle" fontSize="13" fontWeight="700" fill={n >= 50 ? '#ffffff' : '#16281e'}>{n}</text>;
                })}
              </svg>
              <p className="mt-0.5 text-right text-[12px] text-muted-foreground">
                {T.mapSource} <a href="https://www.amcharts.com/" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">amCharts</a>
              </p>
            </div>
            <ul className="mt-2.5">
              {rows.map((r) => (
                <li key={r.name} className="grid min-h-[46px] grid-cols-[124px_minmax(0,1fr)_40px] items-center gap-3 border-t border-border">
                  <span className="text-[16px] font-semibold">{r.name}</span>
                  <span className="h-2.5 rounded-full bg-accent" aria-hidden="true"><span className="block h-full rounded-full bg-primary" style={{ width: `${(r.species / most) * 100}%` }} /></span>
                  <span className="text-right text-[17px] font-bold tabular-nums">{r.species}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
