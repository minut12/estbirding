// src/features/pesa/PesakastSheets.tsx
// P218d: what opens on top of Pesakast: the info sheet of one achievement and the hatching egg.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { achievement, CAREER_IDS, hasSpeciesList, isWhole, missingSpecies, PesakastError, totals, waitingEggs, type Achievement, type OwnBird, type PesakastData, type RarityCount, type SpeciesItem } from './pesakastData';
import { aboutText, amount, countyName, dateText, describe, fullName, LEVEL_FACTS, LEVEL_NAMES, levelStatus, levelsText, nextLevelText, seenTimesText, T, tileName, timesText } from './pesakastTexts';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { BirdGrid, ListNote } from './BirdGrid';
import type { NewBird } from './newBirds';
import { OwnList, OwnSheet } from './OwnBirds';
import { MarkedPhoto, RarityText, useRarityLevels } from './RarityMark';
import { hasStory, StoryView } from './Stories';
import { hasYearStory, YearStoryView } from './YearStories';
import { RankSheet } from './Rank';
import { RaritySheet, useBigPhoto } from './Rarities';
import type { PesakastStore } from './usePesakast';
import { BirdPhoto, eggSprite, LEVEL_COLORS, LevelBird, Picture, ringColor } from './PesakastArt';

/** What is open. 'all' = every egg was claimed at once. */
export type Opened = { kind: 'info'; item: Achievement } | { kind: 'own'; edit?: OwnBird } | { kind: 'rarity'; name: string } | { kind: 'rank' } | { kind: 'egg'; item: Achievement } | { kind: 'all' };

/** The species list as it is being asked for. */
export type SpeciesQuery = { data: readonly SpeciesItem[] | undefined; isLoadingError: boolean; refetch: () => unknown };

const HATCH_MS = 700;
const ring = (level: number) => ({ '--ring': ringColor(level) }) as CSSProperties;
const TONES = { got: 'text-[#a8e6bd]', egg: 'text-[#ffd34d]', left: 'text-[#f0d8ac]' } as const;

const kindOf = (e: unknown) => (e instanceof PesakastError ? e.kind : 'other');
export const claimErrorText = (e: unknown) => ({ loading: T.claimLoading, changed: T.claimChanged, other: T.claimFailed })[kindOf(e)];

type SheetProps = { data: PesakastData; species: SpeciesQuery; onOpen: (next: Opened) => void; onClose: () => void; /** The county page, with one county open. */ onOpenCounties: (county?: string) => void; saveOwn: PesakastStore['saveOwn']; deleteOwn: PesakastStore['deleteOwn'] };

/** The most recorded bird: its photo, how many times and in which counties. */
function Favourite({ name, times, places }: { name: string; times: number; places: readonly { county: string | null; times: number }[] }) {
  const { src, credit, onError } = useBigPhoto(name);
  return (
    <>
      <div className="mt-6 px-2">
        <BirdPhoto src={src} frame={LEVEL_COLORS[2]} onError={onError} />
        <h3 className="mt-[18px] text-[24px] font-bold leading-tight">{name}</h3>
        <p className="mt-1 text-[17px] font-bold text-[#ffd34d]">{seenTimesText(times)}</p>
        {credit && <p className="mt-1 text-[12px] text-[#f0d8ac]">{T.photo} {credit}</p>}
      </div>
      {places.some((p) => p.county) && (
        <>
          <h3 className="pk-font mt-5 text-[19px]" style={{ color: LEVEL_COLORS[3] }}>{T.favouritePlaces}</h3>
          <dl className="mt-3 rounded-lg bg-[#3d2514] px-3.5 py-0.5">
            {places.map((p) => (
              <div key={p.county ?? ''} className="flex min-h-11 items-center justify-between gap-3 border-t border-[#5b3a21] text-[15px] first:border-t-0">
                <dt className="text-[#f0d8ac]">{p.county ? countyName(p.county) : T.unknownCounty}</dt><dd className="font-bold tabular-nums">{timesText(p.times)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </>
  );
}

/** P232: what is new in a bird group since it was last opened. */
function NewBirds({ birds }: { birds: readonly NewBird[] }) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  if (birds.length === 0) return null;
  return (
    <section className="mt-4 rounded-lg bg-[#3d2514] px-3.5 pb-4 pt-3.5 shadow-[0_0_0_2px_#ffd34d]">
      <h3 className="pk-font text-[19px] text-[#ffd34d]">{birds.length > 1 ? T.newMany : T.newOne}</h3>
      <ul className="mt-4 grid gap-5 px-2">
        {birds.map(({ name, date }) => {
          const level = levelOf(name);
          return (
            <li key={name} className="flex items-center gap-5">
              <span className="w-[104px] shrink-0"><MarkedPhoto level={level} src={avatars[name]} frame={LEVEL_COLORS[2]} /></span>
              <span className="min-w-0"><b className="block hyphens-auto text-[18px] leading-tight">{name}<RarityText level={level} /></b><span className="mt-1 block text-[14px] leading-snug text-[#f0d8ac]">{T.firstSeen} {dateText(date)}</span></span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function InfoSheet({ data, species, item, counts, news, onOpen, onOpenCounties, deleteOwn }: SheetProps & { item: Achievement; counts: readonly RarityCount[] | undefined; news: readonly NewBird[] }) {
  const a = achievement(data, item.id, item.period);
  const seen = data.seen[a.id] ?? [];
  const missing = missingSpecies(data, a.id, species.data);
  const next = a.levels.findIndex((need, i) => need > a.value && i >= a.shown);
  // While the history is not whole it is not known which birds are missing.
  const own = a.id === 'liigid' && data.own && isWhole(data)
    ? <OwnList birds={data.own} onAdd={() => onOpen({ kind: 'own' })} onEdit={(edit) => onOpen({ kind: 'own', edit })} onDelete={deleteOwn} /> : null;
  return (
    <>
      <div className="pk-sheet-head flex items-center gap-[18px]">
        <span className="pk-hole pk-ring m-[9px] h-[72px] w-[72px]" style={ring(a.shown)}><Picture name={a.id} size={58} /></span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="break-words text-[21px] font-bold leading-tight text-[#ffd34d]">{tileName(a.id)}{a.period ? ` ${a.period}` : ''}</Dialog.Title>
          <Dialog.Description className="mt-1 text-[15px] leading-snug">{hasStory(a.id) ? aboutText(a.id) : describe(data, a)}</Dialog.Description>
        </div>
        <Dialog.Close aria-label={T.close} className="-mr-1.5 -mt-2 grid h-11 w-11 shrink-0 place-items-center self-start rounded-full bg-[#3d2514]">
          <X className="h-5 w-5" aria-hidden="true" />
        </Dialog.Close>
      </div>
      {a.waiting && <button type="button" onClick={() => onOpen({ kind: 'egg', item: a })} className="pk-gold mt-4 h-[50px] w-full text-[17px]">{T.claim}</button>}
      <NewBirds birds={news} />
      {a.id === 'lemmik' && data.notes.favourite && <Favourite name={data.notes.favourite} times={a.value} places={data.notes.favouritePlaces ?? []} />}
      {hasStory(a.id) && <StoryView data={data} a={a} pool={species.data} onOpenCounties={onOpenCounties} own={own} />}
      {hasYearStory(a.id) && <YearStoryView data={data} a={a} counts={counts} />}
      {missing.length > 0 && next >= 0 && (
        <div className="mt-4 flex items-center gap-4 rounded-lg bg-[#24483b] px-4 py-3.5">
          <LevelBird level={next + 1} size={40} className="m-[5px]" />
          <p className="min-w-0 text-[14px] leading-snug"><b className="mb-0.5 block text-[17px]" style={{ color: LEVEL_COLORS[next] }}>{nextLevelText(a)}</b>{T.anyCounts} {missing.length > 1 && T.commonFirst}</p>
        </div>
      )}
      {!species.data && hasSpeciesList(data, a.id) && (
        <ListNote failed={species.isLoadingError} onRetry={() => { void species.refetch(); }} />
      )}
      <BirdGrid title={T.unseen} names={missing} frame="#7b6148" tone={LEVEL_COLORS[3]} explain />
      {((CAREER_IDS as readonly string[]).includes(a.id) || hasYearStory(a.id)) && <h3 className="pk-font mt-6 text-[19px]">{T.levels}</h3>}
      <ul className="mt-4 rounded-lg bg-[#3d2514] px-3.5 py-0.5">
        {a.levels.map((need, i) => {
          const status = levelStatus(a, i + 1, data.year);
          const open = a.earned > i || a.shown > i;
          return (
            <li key={need} className="grid min-h-[72px] grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 border-t border-[#5b3a21] text-[15px] first:border-t-0">
              <LevelBird level={i + 1} size={36} locked={!open} className="m-[5px]" />
              <span className="min-w-0">
                <b className="block text-[15px] leading-tight min-[360px]:text-[17px]" style={{ color: open ? LEVEL_COLORS[i] : '#f0d8ac' }}>{LEVEL_NAMES[i]}</b>
                <span className="block text-[13px] leading-snug text-[#f0d8ac]">{LEVEL_FACTS[i]}</span>
              </span>
              <span className="text-right">
                <b className="block tabular-nums">{amount(need, a.id)}</b>
                <span className={`text-[14px] font-semibold ${TONES[status.tone]}`}>{status.text}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <BirdGrid title={T.seen} names={seen} frame="#c79a5f" tone="#ffeec9" />
      {a.id === 'vareslased' && data.rarities.some((r) => r.name === 'Mustvares') && <BirdGrid title={T.subspecies} text={T.subspeciesText} names={['Mustvares']} frame="#c79a5f" tone="#ffeec9" />}
    </>
  );
}

type EggProps = SheetProps & { opened: Extract<Opened, { kind: 'egg' }> | Extract<Opened, { kind: 'all' }>; claim: (a?: Achievement) => Promise<void>; onOpenMap: () => void };

function EggSheet({ data, opened, claim, onOpen, onClose, onOpenMap }: EggProps) {
  const item = opened.kind === 'egg' ? opened.item : null;
  const [step, setStep] = useState<'closed' | 'cracking' | 'open'>(item ? 'closed' : 'open');
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false); // this egg is no longer what the server counts
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const tap = async () => {
    if (!item || stale || step !== 'closed') return;
    setStep('cracking');
    setError('');
    try {
      await Promise.all([claim(item), new Promise((r) => window.setTimeout(r, HATCH_MS))]);
      if (alive.current) setStep('open');
    } catch (e) {
      if (!alive.current) return;
      setError(claimErrorText(e));
      setStale(kindOf(e) === 'changed');
      setStep('closed');
    }
  };

  const level = item?.earned ?? 3;
  const next = step === 'open' ? waitingEggs(data)[0] : undefined;
  const sum = totals(data);
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-16 text-center">
      <svg viewBox="-500 -500 1000 1000" aria-hidden="true" className="absolute left-1/2 top-[42%] h-[1900px] w-[1900px] max-w-none -translate-x-1/2 -translate-y-1/2">
        <path d="M0 0L-90 -500L90 -500ZM0 0L260 -500L440 -500ZM0 0L500 -280L500 -100ZM0 0L500 90L500 280ZM0 0L440 500L260 500ZM0 0L90 500L-90 500ZM0 0L-260 500L-440 500ZM0 0L-500 280L-500 90ZM0 0L-500 -100L-500 -280ZM0 0L-440 -500L-260 -500Z" fill="#1f4337" />
      </svg>
      <Dialog.Close aria-label={T.close} className="absolute right-3 top-[calc(12px+env(safe-area-inset-top))] z-10 grid h-12 w-12 place-items-center rounded-full bg-[#0f241d]">
        <X className="h-[22px] w-[22px]" aria-hidden="true" />
      </Dialog.Close>
      <Dialog.Title className="pk-font relative text-[34px] leading-[1.1] text-[#ffd34d]">{step === 'open' ? T.hatched : T.eggReady}</Dialog.Title>
      {step !== 'open' ? (
        <>
          <p className="relative mt-2 text-[17px]">{step === 'cracking' ? T.eggSoon : T.eggTap}</p>
          <span aria-hidden="true" onClick={tap} className="relative mt-6 cursor-pointer">
            <Picture name={eggSprite(level, step === 'cracking')} size={224} className={step === 'closed' ? 'pk-wob' : undefined} />
          </span>
          <svg viewBox="0 0 300 60" width="300" height="60" aria-hidden="true" className="pointer-events-none relative -mt-12">
            <path d="M6 6C60 26 240 26 294 6C280 50 220 60 150 60C80 60 20 50 6 6Z" fill="#7a5530" />
            <path d="M12 14C80 42 220 40 288 14M24 30C100 56 200 56 276 28M54 22l60 32M246 22l-66 32M130 28l40 26M6 6l34 26M294 6l-36 26" stroke="#c79a5f" strokeWidth="5" strokeLinecap="square" fill="none" />
          </svg>
          <button type="button" autoFocus onClick={stale ? onClose : tap} aria-disabled={step === 'cracking'} className="pk-gold relative mt-8 h-[54px] w-full max-w-[360px] text-[18px]">{stale ? T.toNestbox : T.claim}</button>
          <p role="alert" className="relative mt-3 max-w-[360px] text-[15px] font-semibold leading-snug empty:hidden">{error}</p>
        </>
      ) : (
        <>
          <span className="pk-hole pk-ring-big pk-pop relative mb-[34px] mt-10 h-[188px] w-[188px]" style={ring(level)}><Picture name={item?.id ?? 'nest'} size={160} />{item && <LevelBird level={level} size={56} className="absolute -bottom-5 -right-5" />}</span>
          <div id="pk-hatched" className="pk-wood relative w-full max-w-[420px] px-4 py-[18px]">
            <h2 className="text-[22px] font-bold leading-tight">{item ? fullName(item) : T.allHatched}</h2>
            <p className="mt-1 text-[17px] font-bold" style={{ color: ringColor(level) }}>{item ? `${LEVEL_NAMES[level - 1]}, ${amount(item.value, item.id)}` : levelsText(sum.got, sum.all)}</p>
            <p className="mt-2 text-[16px] leading-normal">{item ? describe(data, item) : T.allHatchedText}</p>
          </div>
          <div className="relative mt-3.5 flex w-full max-w-[420px] flex-col gap-2.5">
            <button type="button" autoFocus aria-describedby="pk-hatched" onClick={() => (next ? onOpen({ kind: 'egg', item: next }) : onClose())} className="pk-gold h-[54px] text-[18px]">{next ? T.nextEgg : T.toNestbox}</button>
            <button type="button" onClick={onOpenMap} className="pk-dark h-12 text-[16px]">{T.toMap}</button>
          </div>
        </>
      )}
    </div>
  );
}

type SheetsProps = SheetProps & { news: readonly NewBird[]; opened: Opened | null; claim: EggProps['claim']; onOpenMap: () => void; onClosed: () => void; counts: readonly RarityCount[] | undefined };

export function PesakastSheets({ opened, onClosed, counts, news, ...props }: SheetsProps) {
  const isOpen = useRef(false);
  isOpen.current = opened !== null;
  // Also runs when the info sheet turns into an egg; then the focus belongs to the egg.
  const returnFocus = (e: Event) => { e.preventDefault(); if (!isOpen.current) onClosed(); };
  return (
    <Dialog.Root open={opened !== null} onOpenChange={(open) => { if (!open) props.onClose(); }}>
      <Dialog.Portal>
        {opened?.kind === 'info' && (
          <>
            <Dialog.Overlay className="pk-shade" />
            <Dialog.Content className="pk-sheet pk-sheet-headed" onCloseAutoFocus={returnFocus}><InfoSheet key={`${opened.item.id}-${opened.item.period}`} {...props} counts={counts} news={news} item={opened.item} /></Dialog.Content>
          </>
        )}
        {opened?.kind === 'own' && (
          <>
            <Dialog.Overlay className="pk-shade" />
            <Dialog.Content className="pk-sheet pk-sheet-headed" onCloseAutoFocus={returnFocus}>
              <OwnSheet data={props.data} species={props.species} edit={opened.edit} onSave={props.saveOwn} onDone={() => props.onOpen({ kind: 'info', item: achievement(props.data, 'liigid') })} />
            </Dialog.Content>
          </>
        )}
        {opened?.kind === 'rarity' && (
          <>
            <Dialog.Overlay className="pk-shade" />
            <Dialog.Content className="pk-sheet" onCloseAutoFocus={returnFocus} aria-describedby={undefined}>
              <RaritySheet data={props.data} counts={counts} name={opened.name} />
            </Dialog.Content>
          </>
        )}
        {opened?.kind === 'rank' && (
          <>
            <Dialog.Overlay className="pk-shade" />
            <Dialog.Content className="pk-sheet pk-sheet-headed" onCloseAutoFocus={returnFocus}><RankSheet data={props.data} /></Dialog.Content>
          </>
        )}
        {(opened?.kind === 'egg' || opened?.kind === 'all') && (
          <Dialog.Content className="pk-claim" onCloseAutoFocus={returnFocus} aria-describedby={undefined}>
            <EggSheet key={opened.kind === 'egg' ? `${opened.item.id}-${opened.item.period}-${opened.item.earned}` : 'all'} {...props} opened={opened} />
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
