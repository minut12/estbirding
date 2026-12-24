// src/features/pesa/Counties.tsx
// P218d2/P218h: Minu liigid maakonniti as a game map: every county has the bird of its level, the unvisited ones are dark.
import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { COUNTY_MAP } from './countyMap';
import levelSheet from './pesakast-levels.png';
import { COUNTY_LEVELS, countyLevel, firstYear, isWhole, nameMissing, nearestCounty, type CountyCard, type PesakastData } from './pesakastData';
import { BirdPhoto, LEVEL_COLORS, LevelBird } from './PesakastArt';
import {
  countyList, countyName, dateText, discoveredText, hiddenText, LEVEL_NAMES, nextCountyText, onDaysText, onlyHereCount, onlyHereYearText,
  showAllText, speciesText, statusNote, T,
} from './pesakastTexts';
import type { PesakastStore } from './usePesakast';

const LAND = ['#1f2f33', '#6f8f57', '#86b06a', '#b6c95f', '#7fe6cd'] as const;
const BIRD = 23; // size of a level bird on the map, in map units
const FEW = 6;

type Row = { name: string; species: number; level: number; card?: CountyCard };

function rowsOf(d: PesakastData, period: number): Row[] {
  const cards = new Map(d.countyCards.filter((c) => c.period === period).map((c) => [countyName(c.county), c]));
  return countyList(d, period).map((r) => ({ ...r, level: countyLevel(r.species), card: cards.get(r.name) }));
}

function GameMap({ rows, onOpen }: { rows: readonly Row[]; onOpen: (name: string) => void }) {
  const byName = new Map(rows.map((r) => [r.name, r]));
  return (
    <div className="pk-sea">
      {/* The list under the map does the same for the keyboard and screen readers. */}
      <svg viewBox="-4 4 366 236" width="100%" role="img" aria-label={T.countiesMap} className="block">
        {COUNTY_MAP.map((c) => {
          const level = byName.get(c.name)?.level ?? 0;
          return <path key={c.name} d={c.d} fill={LAND[level]} stroke="#0f1d18" strokeWidth="1.6" onClick={level ? () => onOpen(c.name) : undefined} className={level ? 'cursor-pointer' : undefined} />;
        })}
        {COUNTY_MAP.map((c) => {
          const { level, species } = byName.get(c.name) ?? { level: 0, species: 0 };
          return (
            <g key={c.name} className="pointer-events-none">
              {level === 0
                ? <text x={c.x} y={c.y + 3} textAnchor="middle" fontSize="20" fontWeight="700" fill="#ffd34d" className="pk-font">?</text>
                : (
                  <>
                    <svg x={c.x - BIRD / 2} y={c.y - BIRD} width={BIRD} height={BIRD} viewBox={`${(level - 1) * 32} 0 32 32`}>
                      <image href={levelSheet} width="128" height="32" style={{ imageRendering: 'pixelated' }} />
                    </svg>
                    <text x={c.x} y={c.y + 9} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff" stroke="#0f1d18" strokeWidth="2.6" paintOrder="stroke">{species}</text>
                  </>
                )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CountyItem({ row, src, whole, over, onOpen }: { row: Row; src: string | undefined; whole: boolean; over: boolean; onOpen: () => void }) {
  const { name, species, level, card } = row;
  if (level === 0) {
    return (
      <li className="pk-wood pk-county pk-county-dark">
        <span className="pk-photo pk-font text-[40px] text-[#a08363]" aria-hidden="true">?</span>
        <span className="min-w-0 flex-1">
          <b className="block text-[18px]">{name}</b>
          <span className="mt-1 block text-[14px] leading-snug text-[#f0d8ac]">{T.undiscovered}. {!over && T.undiscoveredText}</span>
        </span>
      </li>
    );
  }
  const only = whole && card ? card.only.length + card.onlyHidden : 0;
  return (
    <li>
      <button type="button" onClick={onOpen} className="pk-wood pk-hero pk-county">
        <span className="pk-county-photo relative shrink-0">
          <BirdPhoto src={src} frame={LEVEL_COLORS[level - 1]} />
          <LevelBird level={level} size={28} className="absolute -bottom-3 -right-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex justify-between gap-2 text-[18px] font-bold leading-tight"><span>{name}</span><span className="tabular-nums text-[#ffd34d]">{species}</span></span>
          {card?.top && <span className="mt-1 block text-[14px] leading-snug">{card.top.name}, {onDaysText(card.top.days)}</span>}
          {only > 0 && <span className="block text-[14px] leading-snug text-[#7fe6cd]">{onlyHereCount(only)}</span>}
          <span className="block text-[13px] leading-snug text-[#f0d8ac]">{nextCountyText(species, over)}</span>
        </span>
      </button>
    </li>
  );
}

function CountySheet({ row, year, whole, over, avatars }: { row: Row; year: number; whole: boolean; over: boolean; avatars: Record<string, string | undefined> }) {
  const [all, setAll] = useState(false);
  const { card } = row;
  const only = whole ? card?.only ?? [] : [];
  const hidden = whole ? card?.onlyHidden ?? 0 : 0;
  const facts: [string, string][] = [];
  if (card && whole) facts.push([T.firstHere, dateText(card.first)]);
  if (card) facts.push([T.daysSeen, String(card.days)]);
  if (card?.top) facts.push([T.topHere, `${card.top.name}, ${onDaysText(card.top.days)}`]);
  return (
    <>
      <div className="flex items-center gap-[18px]">
        <LevelBird level={row.level} size={56} className="m-[7px]" />
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-[23px] font-bold leading-tight text-[#ffd34d]">{row.name}</Dialog.Title>
          <p className="mt-1 text-[16px] font-bold">{row.level > 0 && `${LEVEL_NAMES[row.level - 1]}, `}{speciesText(row.species)}</p>
          <p className="mt-0.5 text-[14px] text-[#f0d8ac]">{nextCountyText(row.species, over)}</p>
        </div>
        <Dialog.Close aria-label={T.close} className="-mr-1.5 -mt-2 grid h-11 w-11 shrink-0 place-items-center self-start rounded-full bg-[#3d2514]"><X className="h-5 w-5" aria-hidden="true" /></Dialog.Close>
      </div>
      {facts.length > 0 && (
        <dl className="mt-3.5 rounded-lg bg-[#3d2514] px-3.5 py-0.5">
          {facts.map(([label, value]) => (
            <div key={label} className="flex min-h-11 items-center justify-between gap-3 border-t border-[#5b3a21] py-1.5 text-[15px] first:border-t-0">
              <dt className="text-[#f0d8ac]">{label}</dt><dd className="text-right font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {card?.topHidden && <p className="mt-2 text-[13px] leading-snug text-[#f0d8ac]">{T.topHidden}</p>}
      {only.length + hidden > 0 && (
        <>
          <h3 className="pk-font mt-5 text-[19px] text-[#7fe6cd]">{T.onlyHere} <span className="text-[#ffd34d]">{only.length + hidden}</span></h3>
          {only.length > 0 && <p className="mt-1 text-[14px] text-[#f0d8ac]">{year ? onlyHereYearText(year) : T.onlyHereText}</p>}
          <ul className="mt-4 grid grid-cols-3 gap-x-5 gap-y-4 px-2">
            {(all ? only : only.slice(0, FEW)).map((name) => (
              <li key={name}><BirdPhoto src={avatars[name]} frame={LEVEL_COLORS[3]} /><span className="mt-3 block hyphens-auto text-[13px] font-bold leading-tight">{name}</span></li>
            ))}
          </ul>
          {only.length > FEW && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="pk-dark mt-4 h-[46px] w-full text-[15px]">{all ? T.showLess : showAllText(only.length)}</button>}
          {hidden > 0 && <p className="mt-3 text-[14px] leading-snug text-[#f0d8ac]">{hiddenText(hidden)}</p>}
        </>
      )}
    </>
  );
}

type CountiesProps = { store: PesakastStore; sheetStep: boolean; onSheet: (open: boolean) => void; onBack: () => void; onOpenName: () => void };

export function Counties({ store, sheetStep, onSheet, onBack, onOpenName }: CountiesProps) {
  const { data, problem, reload } = store;
  const avatars = useAvatars();
  const [yearly, setYearly] = useState(false);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  // The browser remembers the step, not which county was open: after a reload or Forward there is nothing to show.
  useEffect(() => {
    if (!sheetStep) setOpened(null);
    else if (!opened) onSheet(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step changes
  }, [sheetStep]);
  const open = (name: string) => {
    opener.current = document.activeElement;
    setOpened(name);
    onSheet(true);
  };
  const returnFocus = (e: Event) => {
    e.preventDefault();
    const el = opener.current;
    (el instanceof HTMLButtonElement && el.isConnected ? el : title.current)?.focus({ preventScroll: true });
  };

  const askName = !!data && nameMissing(data);
  const year = pickedYear ?? data?.year ?? 0;
  const period = yearly ? year : 0;
  const over = !!data && period > 0 && period < data.year;
  const whole = !!data && isWhole(data);
  const rows = data ? rowsOf(data, period) : [];
  const left = rows.filter((r) => r.level === 0).map((r) => r.name);
  const nearest = over ? undefined : nearestCounty(rows);
  const openRow = sheetStep ? rows.find((r) => r.name === opened) : undefined;
  // The county is gone, for example after a new observer name: its step goes too.
  const lost = sheetStep && opened !== null && !openRow;
  useEffect(() => {
    if (lost) onSheet(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it disappears
  }, [lost]);
  const note = data ? statusNote(data, problem) : { text: problem ? T.hubFailed : T.hubReading, retry: !!problem };

  return (
    <div className="pk-page absolute inset-0 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-[1120px] px-4 pb-[calc(110px+env(safe-area-inset-bottom))] pt-3.5 min-[901px]:px-6 min-[901px]:pb-10">
        <header className="flex items-center gap-1">
          <button type="button" onClick={onBack} aria-label={T.goBack} className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center"><ChevronLeft className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" /></button>
          <h1 ref={title} tabIndex={-1} className="pk-font min-w-0 flex-1 text-[22px] leading-tight text-[#ffd34d] outline-none min-[360px]:text-[25px]">{T.counties}</h1>
        </header>
        {note && !askName && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-3 rounded-[10px] bg-[#24483b] px-4 py-3 text-[15px] leading-snug">
            <p className="min-w-[200px] flex-1">{note.text}</p>
            {note.retry && <button type="button" onClick={reload} className="pk-dark h-11 px-3.5 text-[15px]">{T.retry}</button>}
          </div>
        )}
        {askName && (
          <div className="mt-3 flex flex-col items-start gap-3 rounded-[10px] bg-[#24483b] px-4 py-3 text-[15px] leading-snug">
            <p>{data.state === 'no_name' ? T.countiesNameFirst : T.hubCheckName}</p>
            <button type="button" className="pk-gold h-11 px-4" onClick={onOpenName}>{T.nameOpen}</button>
          </div>
        )}
        {data && !askName && data.records > 0 && (
          <>
            <div className="mt-3 grid max-w-[520px] grid-cols-2 gap-1.5">
              {[false, true].map((y) => (
                <button key={String(y)} type="button" aria-pressed={yearly === y} onClick={() => setYearly(y)} className={`h-[46px] text-[15px] ${yearly === y ? 'pk-gold' : 'pk-dark'}`}>{y ? year : T.career}</button>
              ))}
            </div>
            {yearly && (
              <div className="mt-3 flex items-center justify-center gap-2.5">
                <button type="button" aria-label={T.prevYear} disabled={year <= firstYear(data)} onClick={() => setPickedYear(year - 1)} className="pk-dark grid h-[46px] w-[46px] place-items-center"><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
                <span aria-live="polite" className="min-w-24 text-center text-[26px] font-bold tabular-nums leading-none text-[#ffd34d]">{year}</span>
                <button type="button" aria-label={T.nextYear} disabled={year >= data.year} onClick={() => setPickedYear(year + 1)} className="pk-dark grid h-[46px] w-[46px] place-items-center"><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>
              </div>
            )}
            <div className="mt-3.5 grid items-start gap-3.5 min-[901px]:grid-cols-[minmax(0,1fr)_340px]">
              <div>
                <GameMap rows={rows} onOpen={open} />
                <p className="mt-1.5 text-right text-[12px] text-[#cfe0d3]">
                  {T.mapSource} <a href="https://www.amcharts.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">amCharts</a>
                </p>
              </div>
              <div className="grid gap-3">
                <div className="pk-wood px-4 py-3.5">
                  <p className="flex justify-between gap-3 text-[16px] font-bold"><span>{T.discovered}</span><span className="tabular-nums text-[#ffe0a0]">{rows.length - left.length}/{rows.length}</span></p>
                  <span className="mt-2 block h-4 rounded-[3px] bg-[#1c110a] p-[3px]" aria-hidden="true"><span className="block h-full bg-[#57b277]" style={{ width: `${((rows.length - left.length) / rows.length) * 100}%` }} /></span>
                  {!over && <p className="mt-2 text-[14px] leading-snug text-[#f0d8ac]">{discoveredText(left)}</p>}
                </div>
                {nearest && (
                  <button type="button" onClick={() => open(nearest.name)} className="pk-wood pk-hero flex items-center gap-3.5 px-4 py-3.5 text-left">
                    <LevelBird level={nearest.level + 1} size={44} className="m-1.5" />
                    <span className="min-w-0">
                      <span className="pk-font block text-[18px] text-[#7fe6cd]">{T.nearest}</span>
                      <b className="mt-1 block text-[16px]">{nearest.name}</b>
                      <span className="block text-[14px] text-[#f0d8ac]">{nextCountyText(nearest.species)}</span>
                    </span>
                  </button>
                )}
                <div className="pk-wood px-4 pb-4 pt-3.5">
                  <h2 className="pk-font text-[18px] text-[#ffd34d]">{T.countyLevels}</h2>
                  <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3.5 min-[901px]:grid-cols-1">
                    {COUNTY_LEVELS.map((need, i) => (
                      <li key={need} className="flex items-center gap-3 pl-1.5 text-[14px] min-[901px]:gap-4">
                        <LevelBird level={i + 1} size={28} />
                        <span className="min-w-0 flex-1 min-[901px]:flex min-[901px]:justify-between"><b className="block" style={{ color: LEVEL_COLORS[i] }}>{LEVEL_NAMES[i]}</b><span className="text-[#f0d8ac]">{speciesText(need)}</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <h2 className="pk-font mt-[26px] text-[24px]">{T.yourCounties}</h2>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 min-[720px]:grid-cols-2 min-[1000px]:grid-cols-3">
              {rows.map((r) => <CountyItem key={r.name} row={r} src={r.card?.top ? avatars[r.card.top.name] : undefined} whole={whole} over={over} onOpen={() => open(r.name)} />)}
            </ul>
          </>
        )}
      </div>
      <Dialog.Root open={!!openRow} onOpenChange={(isOpen) => { if (!isOpen) onSheet(false); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="pk-shade" />
          <Dialog.Content className="pk-sheet" aria-describedby={undefined} onCloseAutoFocus={returnFocus}>
            {openRow && <CountySheet key={openRow.name} row={openRow} year={period} whole={whole} over={over} avatars={avatars} />}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
