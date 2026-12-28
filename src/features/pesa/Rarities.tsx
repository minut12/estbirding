// src/features/pesa/Rarities.tsx
// P218f: the Haruldused view of Pesakast: the user's rarest find, a picture of every find and what is still missing.
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { largePhoto } from '@/features/finds/findsApi';
import { useAvatars, useSpeciesPhotos } from '@/features/finds/useBirdPictures';
import {
  achievement, fetchRarityCounts, isRarest, isWhole, missingRarities, rarestFirst,
  type Achievement, type PesakastData, type Rarity, type RarityCount,
} from './pesakastData';
import { countyName, dateText, newThisYearUnit, observersText, seenTimesText, T, timesText, whenWhere, showAllText } from './pesakastTexts';
import { cn } from '@/lib/utils';
import { AchievementRow } from './AchievementRow';
import { Numbers } from './Numbers';
import { LookNow, Shelf } from './RarityHunt';
import { BirdPhoto, LEVEL_COLORS } from './PesakastArt';
import { levelsIn, MarkedPhoto, RarityMark, RarityText, useRarityLevels, type RarityLevel } from './RarityMark';

/** Frame colours by the number of people who have recorded the species in Estonia. */
const FRAMES = [[100, LEVEL_COLORS[3], T.under100], [200, LEVEL_COLORS[2], T.under200], [300, LEVEL_COLORS[1], T.under300], [Infinity, LEVEL_COLORS[0], T.from300]] as const;
const frameColor = (observers: number | undefined) => (observers === undefined ? '#7b6148' : FRAMES.find(([limit]) => observers < limit)?.[1] ?? LEVEL_COLORS[0]);

export function useRarityCounts(userId: string) {
  return useQuery({ queryKey: ['pesakast-rarity-counts', userId], queryFn: fetchRarityCounts, staleTime: 60 * 60_000, retry: 1 });
}
export type RarityCounts = ReturnType<typeof useRarityCounts>;

const countOf = (counts: readonly RarityCount[] | undefined, name: string) => counts?.find((c) => c.name === name)?.observers;

/** The big credited photo, or the app's own small picture when there is none or it does not load. */
export function useBigPhoto(name: string | undefined) {
  const avatars = useAvatars();
  const [failed, setFailed] = useState<string | null>(null);
  const photo = useSpeciesPhotos(name ? [name] : [])[name ?? ''];
  const big = photo && photo.url !== failed ? photo : undefined;
  return { src: big ? largePhoto(big.url) : avatars[name ?? ''], credit: big?.credit, onError: big ? () => setFailed(big.url) : undefined };
}

function Rarest({ find, observers, level, onOpen }: { find: Rarity; observers: number; level: RarityLevel | undefined; onOpen: () => void }) {
  const { src, credit, onError } = useBigPhoto(find.name);
  return (
    <button type="button" onClick={onOpen} className="pk-wood pk-rarest">
      <MarkedPhoto level={level} src={src} frame={frameColor(observers)} onError={onError} />
      <span className="block min-w-0">
        <span className="pk-font block text-[22px] leading-tight min-[901px]:text-[26px]" style={{ color: frameColor(observers) }}>{T.rarest}</span>
        <span className="mt-2 block text-[24px] font-bold leading-tight min-[901px]:text-[30px]">{find.name}<RarityText level={level} /></span>
        <span className="mt-2 block text-[16px] leading-snug">{T.rarestText} <b style={{ color: frameColor(observers) }}>{observersText(observers)}</b>.</span>
        {!!find.times && <span className="mt-2 block text-[16px] font-bold">{seenTimesText(find.times)}</span>}
        <span className="mt-1.5 block text-[14px] text-[#f0d8ac]">{T.firstSeen}: {whenWhere(find)}</span>
        {credit && <span className="mt-1.5 block text-[12px] text-[#f0d8ac]">{T.photo} {credit}</span>}
      </span>
    </button>
  );
}

type RaritiesProps = {
  data: PesakastData;
  counts: RarityCounts;
  onOpenAchievement: (a: Achievement) => void;
  onOpenRarity: (name: string) => void;
};

const FEW_MISSING = 12;
export function Rarities({ data, counts, onOpenAchievement, onOpenRarity }: RaritiesProps) {
  const [newest, setNewest] = useState(false);
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const known = counts.data;
  const ranked = known ? rarestFirst(data.rarities, known) : [];
  const finds = known && !newest ? ranked : data.rarities;
  const rarest = ranked[0];
  const rarestObservers = rarest && countOf(known, rarest.name);
  // A part of the history would list birds the user has seen.
  const whole = isWhole(data);
  const lacking = known && whole ? missingRarities(data.rarities, known) : [];
  const [allMissing, setAllMissing] = useState(false);
  const missing = allMissing ? lacking : lacking.slice(0, FEW_MISSING);
  const found = data.rarities.length;
  const fresh = data.rarities.filter((r) => r.date.startsWith(String(data.year))).length;
  const levels = levelsIn([...data.rarities, ...missing].map((r) => levelOf(r.name)));

  return (
    <>
      <div className={cn('mt-4 grid grid-cols-1 gap-2.5 min-[901px]:gap-3', rarestObservers !== undefined && 'min-[901px]:grid-cols-[minmax(0,1fr)_380px]')}>
        {rarest && rarestObservers !== undefined && <Rarest find={rarest} observers={rarestObservers} level={levelOf(rarest.name)} onOpen={() => onOpenRarity(rarest.name)} />}
        <div className="grid grid-cols-1 gap-2.5 min-[901px]:gap-3">
          <AchievementRow a={achievement(data, 'haruldused')} title={T.foundRarities} onOpen={onOpenAchievement} />
          <AchievementRow a={achievement(data, 'harulaastas', data.year)} title={`${T.rarities} ${data.year}`} onOpen={onOpenAchievement} />
        </div>
      </div>
      {found > 0 && <Numbers className="mt-3" items={[[found, T.rarityFound[found === 1 ? 0 : 1]], whole && fresh > 0 && [fresh, newThisYearUnit(fresh)], lacking.length > 0 && [lacking.length, T.notFound]]} />}
      {whole && data.records > 0 && <LookNow data={data} />}
      {whole && <Shelf finds={data.rarities} year={data.year} frameOf={(name) => frameColor(countOf(known, name))} />}

      <section>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="pk-font text-[24px]">{T.collection} <span className="font-sans tabular-nums text-[#ffd34d]">{data.rarities.length}</span></h2>
          {known && data.rarities.length > 1 && (
            <div className="grid w-full grid-cols-2 gap-1.5 min-[560px]:w-auto">
              {([[false, T.rarestFirst], [true, T.newestFirst]] as const).map(([value, label]) => (
                <button key={label} type="button" aria-pressed={newest === value} onClick={() => setNewest(value)} className={`h-[46px] px-3 text-[14px] ${newest === value ? 'pk-gold' : 'pk-dark'}`}>{label}</button>
              ))}
            </div>
          )}
        </div>
        {known && data.rarities.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[14px] text-[#cfe0d3]">
            <span>{T.observersInEstonia}:</span>
            {FRAMES.map(([, color, label]) => (
              <span key={label} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 border-2 border-[#0f0905]" style={{ background: color }} aria-hidden="true" />{label}</span>
            ))}
          </p>
        )}
        {levels.length > 0 && (
          <p aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 text-[14px] text-[#cfe0d3]">
            <span>{T.marks}:</span>
            {levels.map((level) => <span key={level} className="inline-flex items-center gap-2"><RarityMark level={level} />{T.rarityLevel[level]}</span>)}
          </p>
        )}
        {counts.isLoadingError && (
          <p role="status" className="mt-2 flex flex-wrap items-center gap-3 text-[15px]">
            {T.countsFailed}<button type="button" onClick={() => { void counts.refetch(); }} className="pk-dark h-11 px-3.5">{T.retry}</button>
          </p>
        )}
        {data.rarities.length === 0 && <p className="mt-2 text-[15px]">{T.noRarities}</p>}
        <div className="pk-photos">
          {finds.map((r) => {
            const observers = countOf(known, r.name);
            const level = levelOf(r.name);
            return (
              <button key={r.name} type="button" onClick={() => onOpenRarity(r.name)} className="pk-wood pk-card">
                <MarkedPhoto level={level} src={avatars[r.name]} frame={frameColor(observers)} />
                <span className="mt-[18px] text-[15px] font-bold leading-tight">{r.name}<RarityText level={level} /></span>
                {!!r.times && <span className="mt-1 text-[14px] text-[#ffe0a0]">{seenTimesText(r.times)}</span>}
                <span className="text-[13px] leading-normal text-[#f0d8ac]">{dateText(r.date)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {missing.length > 0 && (
        <section>
          <h2 className="pk-font mt-[30px] text-[24px]">{T.missing} <span className="font-sans tabular-nums text-[#ffd34d]">{lacking.length}</span></h2>
          <p className="mt-1.5 text-[15px] leading-snug text-[#cfe0d3]">{T.missingText}</p>
          <ul className="pk-photos">
            {missing.map((r) => (
              <li key={r.name} className="pk-wood pk-card pk-card-missing">
                <MarkedPhoto level={levelOf(r.name)} src={avatars[r.name]} frame="#3d2514" />
                <span className="mt-[18px] text-[15px] font-bold leading-tight">{r.name}<RarityText level={levelOf(r.name)} /></span>
              </li>
            ))}
          </ul>
          {lacking.length > FEW_MISSING && <button type="button" aria-expanded={allMissing} onClick={() => setAllMissing(!allMissing)} className="pk-dark mt-3.5 h-[46px] w-full text-[15px]">{allMissing ? T.showLess : showAllText(lacking.length)}</button>}
        </section>
      )}
    </>
  );
}

/** The sheet of one find. */
export function RaritySheet({ data, counts, name }: { data: PesakastData; counts: readonly RarityCount[] | undefined; name: string }) {
  const { src, credit, onError } = useBigPhoto(name);
  const level = useRarityLevels()(name);
  const find = data.rarities.find((r) => r.name === name);
  const observers = countOf(counts, name);
  const rows: [string, string][] = [];
  if (find?.times) rows.push([T.timesSeen, timesText(find.times)]);
  if (find) rows.push([T.firstSeen, dateText(find.date)]);
  if (find?.county) rows.push([T.county, countyName(find.county)]);
  if (find?.days) rows.push([T.daysSeen, String(find.days)]);
  if (observers !== undefined) rows.push([T.observersInEstonia, String(observers)]);
  return (
    <>
      <div className="relative p-2">
        <BirdPhoto src={src} frame={frameColor(observers)} onError={onError} />
        <Dialog.Close aria-label={T.close} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-[#3d2514]">
          <X className="h-5 w-5" aria-hidden="true" />
        </Dialog.Close>
      </div>
      <Dialog.Title className="mx-2 mt-3 text-[23px] font-bold leading-tight text-[#ffd34d]">{name}</Dialog.Title>
      {level && <p className="mx-2 mt-2.5 flex items-center gap-2.5 text-[15px]"><RarityMark level={level} />{T.rarityLevel[level]}</p>}
      {counts && isRarest(data.rarities, counts, name) && <p className="mx-2 mt-1 text-[15px]">{T.rarest}</p>}
      <dl className="mx-2 mt-3.5 rounded-lg bg-[#3d2514] px-3.5 py-0.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex min-h-11 items-center justify-between gap-3 border-t border-[#5b3a21] text-[15px] first:border-t-0">
            <dt className="text-[#f0d8ac]">{label}</dt><dd className="font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {credit && <p className="mx-2 mt-2.5 text-[12px] text-[#f0d8ac]">{T.photo} {credit}</p>}
    </>
  );
}
