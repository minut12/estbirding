// src/features/pesa/RarityHunt.tsx
// P218n/P218p: Haruldused: which missing rarities turn up at this time of the year, and the finds on a shelf by year.
import type { CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { cn } from '@/lib/utils';
import { ListNote } from './BirdGrid';
import { fetchTargets, type PesakastData, type Rarity } from './pesakastData';
import { monthsLabel, MONTH_LETTERS, mostlyIn, plainMonth, shortRange, T } from './pesakastTexts';
import { MarkedPhoto, RarityText, useRarityLevels } from './RarityMark';
import { monthsAhead, todayIso } from './yearMath';

/** The sighting days of the whole year as small bars: gold = the best month, cream = the weeks ahead. */
function YearBars({ months }: { months: readonly number[] }) {
  const most = Math.max(...months);
  const best = months.indexOf(most);
  const ahead = monthsAhead(todayIso());
  if (most === 0) return null;
  return (
    <>
      <span role="img" aria-label={monthsLabel(months)} className="mt-2.5 grid max-w-[210px] grid-cols-12 items-end gap-0.5">
        {months.map((n, i) => (
          <span key={i} className="flex flex-col items-center">
            <span className="w-full shadow-[0_0_0_1px_#0f0905]" style={{ height: Math.max(2, (n / most) * 30), background: i === best ? '#ffd34d' : ahead.has(i + 1) ? '#ffeec9' : '#8a6a4c' }} />
            <span className={`mt-1 text-[10px] leading-none ${ahead.has(i + 1) ? 'font-bold text-[#ffeec9]' : 'text-[#f0d8ac]'}`}>{MONTH_LETTERS[i]}</span>
          </span>
        ))}
      </span>
      <span className="mt-2 text-[13px] leading-snug text-[#f0d8ac]">{T.bestMonth} <b className="text-[#ffd34d]">{plainMonth(best + 1)}</b></span>
    </>
  );
}

/** Rarities the user lacks that others have seen in these weeks of the last ten years. Asked only when the whole history is known. */
export function LookNow({ data }: { data: PesakastData }) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const { data: targets, isLoadingError, refetch } = useQuery({
    queryKey: ['pesakast-targets', loadElurikkusObserver(), data.updatedAt, data.records, todayIso()], queryFn: fetchTargets, staleTime: 60 * 60_000, retry: 1,
  });
  if (targets?.length === 0) return null;
  return (
    <section>
      <h2 className="pk-font mt-[30px] text-[24px]">{T.lookNow}</h2>
      {targets && <p className="mt-1.5 max-w-[68ch] text-[15px] leading-snug text-[#cfe0d3]">{T.lookNowText}</p>}
      {!targets && <ListNote failed={isLoadingError} loading={T.lookLoading} problem={T.hubFailed} onRetry={() => { void refetch(); }} />}
      <ul className="mt-3.5 grid gap-[11px] min-[720px]:grid-cols-3 min-[1000px]:grid-cols-6">
        {(targets ?? []).map(({ name, county, from, to, months }) => (
          <li key={name} className="pk-wood pk-target">
            <MarkedPhoto level={levelOf(name)} src={avatars[name]} frame="#7b6148" />
            <span className="flex min-w-0 flex-col">
              <b className="hyphens-auto break-words text-[16px] leading-tight">{name}<RarityText level={levelOf(name)} /></b>
              {from && to && <span className="mt-1.5 text-[13px] leading-snug text-[#f0d8ac]">{T.mostSeen}<b className="mt-0.5 block text-[16px] text-[#ffeec9]">{shortRange(from, to)}</b></span>}
              {county && <span className="mt-1 text-[13px] leading-snug text-[#f0d8ac]">{mostlyIn(county)}</span>}
              {months && <YearBars months={months} />}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const ONE_PLANK = 7; // years side by side on a phone; a longer career gets a plank for every ten years, five on a phone
const MANY = 6;
/** Every find stands on the shelf in the year it was first seen. */
export function Shelf({ finds, year, frameOf }: { finds: readonly Rarity[]; year: number; frameOf: (name: string) => string }) {
  const avatars = useAvatars();
  const first = Math.min(year, ...finds.map((r) => Number(r.date.slice(0, 4))));
  const long = year - first >= ONE_PLANK;
  const from = long ? first - (first % 10) : first;
  const years = Array.from({ length: year - from + 1 }, (_, i) => from + i);
  const byYear = years.map((y) => finds.filter((r) => r.date.startsWith(String(y))).reverse());
  const most = Math.max(...byYear.map((x) => x.length));
  if (finds.length < 2 || most === 0) return null;
  // The last plank goes on to the end; the second half of it is not needed on a phone when it is empty.
  const rest = long ? (10 - (years.length % 10)) % 10 : 0;
  return (
    <section>
      <h2 className="pk-font mt-[30px] text-[24px]">{T.shelf}</h2>
      <p className="mt-1.5 text-[15px] leading-snug text-[#cfe0d3]">{T.shelfText}</p>
      <ul className={cn('pk-wood pk-shelf mt-3.5', long && 'pk-shelf-long', (long || most > MANY) && 'pk-shelf-small')}>
        {byYear.map((birds, i) => (
          <li key={years[i]}>
            <b className={`tabular-nums ${birds.length === most ? 'text-[#ffd34d]' : birds.length ? '' : 'text-[#c9a987]'}`}>{birds.length || '\u2013'}</b>
            <span aria-hidden="true" className="pk-shelf-birds">
              {birds.map((r) => <span key={r.name} title={r.name} className="pk-shelf-bird" style={{ backgroundImage: avatars[r.name] ? `url("${avatars[r.name]}")` : undefined, '--frame': frameOf(r.name) } as CSSProperties} />)}
            </span>
            <span className="sr-only">{birds.map((r) => r.name).join(', ')}</span>
            <span className="pk-shelf-year">{years[i]}</span>
          </li>
        ))}
        {Array.from({ length: rest }, (_, i) => (
          <li key={`end-${i}`} aria-hidden="true" className={rest - i <= 5 && rest >= 5 ? 'pk-shelf-far' : undefined}><span className="pk-shelf-year">{'\u00a0'}</span></li>
        ))}
      </ul>
    </section>
  );
}
