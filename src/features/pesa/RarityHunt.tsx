// src/features/pesa/RarityHunt.tsx
// P218n: Haruldused: which missing rarities turn up at this time of the year, and the finds on a shelf by year.
import type { CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { ListNote } from './BirdGrid';
import { fetchTargets, type PesakastData, type Rarity } from './pesakastData';
import { mostlyIn, T, yearsOfTen } from './pesakastTexts';
import { MarkedPhoto, RarityText, useRarityLevels } from './RarityMark';
import { todayIso } from './yearMath';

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
        {(targets ?? []).map(({ name, years, county }) => (
          <li key={name} className="pk-wood pk-target">
            <MarkedPhoto level={levelOf(name)} src={avatars[name]} frame="#7b6148" />
            <span className="flex min-w-0 flex-col">
              <b className="hyphens-auto break-words text-[16px] leading-tight">{name}<RarityText level={levelOf(name)} /></b>
              {county && <span className="mt-1 text-[14px] leading-snug text-[#f0d8ac]">{mostlyIn(county)}</span>}
              <span aria-hidden="true" className="mt-2.5 flex max-w-[190px] gap-[3px]">
                {Array.from({ length: 10 }, (_, i) => <span key={i} className="h-[9px] flex-1 shadow-[0_0_0_1px_#0f0905]" style={{ background: i < years ? '#7fe6cd' : '#1c110a' }} />)}
              </span>
              <span className="mt-2 text-[13px] text-[#7fe6cd]">{yearsOfTen(years)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const MOST_YEARS = 7;
const MOST_BIRDS = 8;
/** Every find stands on the shelf in the year it was first seen. */
export function Shelf({ finds, year, frameOf }: { finds: readonly Rarity[]; year: number; frameOf: (name: string) => string }) {
  const avatars = useAvatars();
  const from = Math.max(year - MOST_YEARS + 1, Math.min(year, ...finds.map((r) => Number(r.date.slice(0, 4)))));
  const years = Array.from({ length: year - from + 1 }, (_, i) => from + i);
  const byYear = years.map((y) => finds.filter((r) => r.date.startsWith(String(y))).reverse());
  const most = Math.max(...byYear.map((x) => x.length));
  if (finds.length < 2 || most === 0) return null;
  return (
    <section>
      <h2 className="pk-font mt-[30px] text-[24px]">{T.shelf}</h2>
      <p className="mt-1.5 text-[15px] leading-snug text-[#cfe0d3]">{T.shelfText}</p>
      <ul className="pk-wood pk-shelf mt-3.5">
        {byYear.map((birds, i) => (
          <li key={years[i]}>
            <b className={`tabular-nums ${birds.length === most ? 'text-[#ffd34d]' : birds.length ? '' : 'text-[#c9a987]'}`}>{birds.length || '\u2013'}</b>
            <span aria-hidden="true" className="pk-shelf-birds">
              {birds.slice(0, MOST_BIRDS).map((r) => <span key={r.name} title={r.name} className="pk-shelf-bird" style={{ backgroundImage: avatars[r.name] ? `url("${avatars[r.name]}")` : undefined, '--frame': frameOf(r.name) } as CSSProperties} />)}
            </span>
            <span className="sr-only">{birds.map((r) => r.name).join(', ')}</span>
            <span className="pk-shelf-year">{years[i]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
