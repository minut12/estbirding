// src/features/pesa/Pesakast.tsx
// P218d: Pesakast, the user's achievements: eggs to claim, career, one year at a time and rarities.
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { loadElurikkusObserver, saveElurikkusObserver } from '@/lib/elurikkusObserver';
import {
  achievement, CAREER_IDS, fetchSpecies, firstYear, GROUP_IDS, waitingEggs,
  type Achievement, type AchievementId, type PesakastData,
} from './pesakastData';
import { eggLabel, eggsText, LEVEL_NAMES, levelsText, num, statusNote, T, tileName, timesText, updatedText } from './pesakastTexts';
import { eggSprite, LevelBird, Picture, ringColor } from './PesakastArt';
import { useNewBirds, type NewBird } from './newBirds';
import { claimErrorText, PesakastSheets, type Opened } from './PesakastSheets';
import { RankCard } from './Rank';
import { Rarities, useRarityCounts } from './Rarities';
import { YearView } from './YearView';
import type { PesakastView } from './pesaNav';
import type { PesakastStore } from './usePesakast';

type PesakastProps = {
  store: PesakastStore;
  userId: string;
  view: PesakastView;
  /** The county page is on top. */
  covered: boolean;
  onNavigate: (view: PesakastView) => void;
  onBack: () => void;
  onOpenMap: () => void;
  onOpenCounties: (county?: string) => void;
};
const DAY_MS = 24 * 60 * 60_000;
type TabId = 'career' | 'year' | 'rarities';

function NameCard({ state, userId, onSaved }: { state: PesakastData['state']; userId: string; onSaved: () => void }) {
  const [name, setName] = useState(loadElurikkusObserver);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setError('');
    const result = await saveElurikkusObserver(name, userId);
    setSaving(false);
    if (result === 'account') onSaved();
    else setError(T.saveFailed);
  };
  const first = state === 'no_name';
  return (
    <form onSubmit={save} className="pk-wood mx-auto mt-[18px] flex max-w-[520px] flex-col gap-3.5 px-[18px] py-[22px]">
      <Picture name="nest" size={96} className="self-center" />
      <h2 className="text-center text-[21px] font-bold leading-tight">{first ? T.nameTitle : T.nameCheckTitle}</h2>
      <p className="text-[15px] leading-normal">{first ? T.nameText : state === 'invalid_name' ? T.nameInvalid : T.nameNotFound}</p>
      <label htmlFor="pk-name" className="text-[15px] font-semibold">{T.nameLabel}</label>
      <input
        id="pk-name" type="text" autoComplete="off" autoCapitalize="words" spellCheck={false} maxLength={100}
        value={name} onChange={(e) => setName(e.target.value)} placeholder={T.namePlaceholder}
        className="-mt-2 h-12 w-full rounded-lg border-2 border-[#0f0905] bg-white px-3 text-[16px] text-[#222a26]"
      />
      <button type="submit" disabled={saving || !name.trim()} className="pk-gold h-[50px] text-[17px]">{saving ? T.saving : T.save}</button>
      <p role="alert" className="text-[15px] font-semibold empty:hidden">{error}</p>
    </form>
  );
}

function Note({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div role="status" className="mt-3.5 flex flex-wrap items-center gap-3 rounded-[10px] bg-[#24483b] px-4 py-3 text-[15px] leading-snug">
      <p className="min-w-[200px] flex-1">{text}</p>
      {onRetry && <button type="button" onClick={onRetry} className="pk-dark h-11 px-3.5 text-[15px]">{T.retry}</button>}
    </div>
  );
}

/** bird = the name of the favourite bird; it takes the place of the level name, which is a bird too. */
function Tile({ a, bird, news = 0, onOpen }: { a: Achievement; bird?: string | null; /** New species of a bird group. */ news?: number; onOpen: (next: Opened) => void }) {
  const target = a.levels.find((need, i) => need > a.value && i >= a.shown); // a claimed level stays
  return (
    <button type="button" onClick={() => onOpen({ kind: a.waiting ? 'egg' : 'info', item: a })} className="pk-wood pk-tile">
      <span className="pk-hole pk-ring relative" style={{ '--ring': ringColor(a.shown) } as CSSProperties}>
        <Picture name={a.waiting ? eggSprite(a.earned) : a.id} className={a.waiting ? 'pk-wob' : a.shown ? undefined : 'pk-unseen'} />
        {a.shown > 0 && <LevelBird level={a.shown} size={24} className="absolute -bottom-3 -right-3" />}
        {news > 0 && <span aria-hidden="true" className="pk-new pk-font">!</span>}
      </span>
      <span className="pk-tile-name">{tileName(a.id)}</span>
      {a.waiting && <span className="sr-only">{T.eggWaiting}</span>}
      {news > 0 && <span className="sr-only">{news > 1 ? T.newMany : T.newOne}</span>}
      {bird ? (
        <>
          <span className="mt-[3px] max-w-full hyphens-auto text-[14px] font-bold leading-tight">{bird}</span>
          <span className="mt-1 min-h-[18px] text-[13px] tabular-nums text-[#ffe0a0]">{timesText(a.value)}</span>
        </>
      ) : (
        <>
          <span className="mt-[3px] text-center text-[14px] leading-tight tabular-nums text-[#ffe0a0]">{num(a.value)}{target !== undefined && <>/<wbr />{num(target)}</>}</span>
          <span className="mt-1 min-h-[18px] text-[12px] font-bold" style={{ color: ringColor(a.shown) }}>{a.shown > 0 && LEVEL_NAMES[a.shown - 1]}</span>
        </>
      )}
    </button>
  );
}

function Group({ data, title, text, ids, newsOf, onOpen }: { data: PesakastData; newsOf?: (id: AchievementId) => number; title: string; text?: string; ids: readonly AchievementId[]; onOpen: (next: Opened) => void }) {
  // An older server does not know every group yet.
  const items = ids.map((id) => achievement(data, id)).filter((a) => a.levels.length > 0);
  const got = items.reduce((n, a) => n + a.shown, 0);
  const all = items.reduce((n, a) => n + a.levels.length, 0);
  return (
    <section>
      <div className="mb-2.5 mt-[22px] flex items-baseline justify-between gap-3">
        <h2 className="pk-font text-[22px]">{title}</h2>
        <span className="text-[14px] text-[#cfe0d3]">{levelsText(got, all)}</span>
      </div>
      {text && <p className="-mt-1 mb-3 text-[15px] leading-snug text-[#cfe0d3]">{text}</p>}
      <div className="pk-tiles">{items.map((a) => <Tile key={a.id} a={a} bird={a.id === 'lemmik' ? data.notes.favourite : null} news={newsOf?.(a.id)} onOpen={onOpen} />)}</div>
    </section>
  );
}

function EggBox({ eggs, onOpen, onClaimAll }: { eggs: Achievement[]; onOpen: (next: Opened) => void; onClaimAll: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const claimAll = async () => {
    setBusy(true);
    setError('');
    try {
      await onClaimAll();
    } catch (e) {
      setError(claimErrorText(e));
    }
    setBusy(false);
  };
  return (
    <section className="pk-wood mx-auto mt-3.5 max-w-[520px] px-3.5 pb-4 pt-3.5">
      <h2 className="text-center text-[17px] font-bold leading-snug">{eggsText(eggs.length)}</h2>
      <div className="mt-2 flex justify-center gap-1">
        {eggs.slice(0, 5).map((a, i) => (
          <button key={`${a.id}-${a.period}`} type="button" aria-label={eggLabel(a)} onClick={() => onOpen({ kind: 'egg', item: a })} className="rounded-lg">
            <Picture name={eggSprite(a.earned)} className="pk-wob h-[clamp(48px,16vw,64px)] w-[clamp(48px,16vw,64px)]" delay={i * 0.25} />
          </button>
        ))}
      </div>
      <svg viewBox="0 0 300 26" height="26" width="100%" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none relative mx-auto -mt-3 block max-w-[330px]">
        <path d="M4 2C50 14 250 14 296 2C280 22 220 26 150 26C80 26 20 22 4 2Z" fill="#7a5530" />
        <path d="M10 6C80 24 220 22 290 6M24 14C100 26 200 26 276 12M60 10l40 14M240 10l-44 14M130 13l30 12" stroke="#c79a5f" strokeWidth="3" fill="none" />
      </svg>
      {eggs.length > 1 && <button type="button" disabled={busy} onClick={claimAll} className="pk-gold mt-3.5 h-12 w-full text-[16px]">{T.claimAll}</button>}
      <p role="alert" className="mt-2.5 text-center text-[15px] font-semibold leading-snug empty:hidden">{error}</p>
    </section>
  );
}

export function Pesakast({ store, userId, view, covered, onNavigate, onBack, onOpenMap, onOpenCounties }: PesakastProps) {
  const { data, problem, reload, claim, saveOwn, deleteOwn } = store;
  const counts = useRarityCounts(userId); // asked for at once, so the Haruldused tab opens ready
  const species = useQuery({ queryKey: ['pesakast-species', userId], queryFn: fetchSpecies, staleTime: DAY_MS, gcTime: DAY_MS, retry: 1 });
  const [tab, setTab] = useState<TabId>('career');
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const news = useNewBirds(userId, data);
  const [shownNew, setShownNew] = useState<NewBird[]>([]); // stays in the open sheet; the card has lost its mark
  const sheetStep = view === 'pesakast/leht';

  // The browser remembers the step, not what was open: after a reload or Forward there is nothing to show.
  useEffect(() => {
    if (!sheetStep) setOpened(null);
    else if (!opened) onNavigate('pesakast');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step changes
  }, [sheetStep]);

  // The button that opened the sheet gets the focus back, or the title when that button is gone.
  const opener = useRef<Element | null>(null);
  const fromSheet = useRef(false); // a sheet opened the county page
  const free = useRef(false); // still on this page with nothing open
  const title = useRef<HTMLHeadingElement>(null);
  const returnFocus = () => {
    if (!free.current && fromSheet.current) return; // the county page is on top now
    const el = opener.current;
    (el instanceof HTMLButtonElement && el.isConnected ? el : title.current)?.focus({ preventScroll: true });
  };
  const open = (next: Opened) => {
    if (!opened) opener.current = document.activeElement;
    if (next.kind === 'info') setShownNew(news.take(next.item.id));
    setOpened(next);
    onNavigate('pesakast/leht');
  };
  useEffect(() => { free.current = opened === null && !covered; return () => { free.current = false; }; }, [opened, covered]);
  const countiesButton = useRef<HTMLButtonElement>(null);
  const wasCovered = useRef(covered);
  useEffect(() => {
    if (wasCovered.current && !covered) {
      if (fromSheet.current) { fromSheet.current = false; returnFocus(); } else countiesButton.current?.focus({ preventScroll: true });
    }
    wasCovered.current = covered;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the county page opens or closes
  }, [covered]);
  const claimAll = async () => {
    await claim();
    if (free.current) open({ kind: 'all' }); // the user may have left or opened an egg while it was being saved
  };

  const hasName = data && data.state !== 'no_name' && data.state !== 'invalid_name';
  const askName = data && (!hasName || data.state === 'not_found');
  const showResults = data && hasName && data.records > 0;
  const note = data && (hasName || problem) ? statusNote(data, problem) : null;
  const eggs = data ? waitingEggs(data) : [];
  const year = pickedYear ?? data?.year ?? 0;
  const minYear = data ? firstYear(data) : year;

  return (
    <div className="pk-page absolute inset-0 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-[1120px] px-4 pb-[calc(110px+env(safe-area-inset-bottom))] pt-3.5 min-[901px]:px-6 min-[901px]:pb-10">
        <header className="flex items-center gap-1">
          <button type="button" onClick={onBack} aria-label={T.back} className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center"><ChevronLeft className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" /></button>
          <h1 ref={title} tabIndex={-1} className="pk-font outline-none min-w-0 flex-1 text-[24px] min-[360px]:text-[32px] leading-none text-[#ffd34d]">{T.title}</h1>
          <button type="button" onClick={onOpenMap} className="pk-green flex h-11 items-center gap-[7px] px-3.5 text-[15px]"><MapPin className="h-[18px] w-[18px]" aria-hidden="true" />{T.toMap}</button>
        </header>

        {!data && (problem ? <Note text={T.failed} onRetry={reload} /> : <Note text={T.hubReading} />)}
        {askName && <NameCard key={data.state} state={data.state} userId={userId} onSaved={reload} />}
        {note && <Note text={note.text} onRetry={note.retry ? reload : undefined} />}

        {showResults && (
          <>
            <RankCard data={data} onOpen={() => open({ kind: 'rank' })} />
            <div className="mt-3.5 grid max-w-[520px] grid-cols-3 gap-1.5">
              {([['career', T.career], ['year', String(year)], ['rarities', T.rarities]] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`h-[46px] min-w-0 text-[13px] min-[360px]:text-[15px] ${tab === id ? 'pk-gold' : 'pk-dark'}`}>{label}</button>
              ))}
            </div>
            {eggs.length > 0 && <EggBox eggs={eggs} onOpen={open} onClaimAll={claimAll} />}

            {tab === 'career' && (
              <>
                <Group data={data} title={T.collecting} ids={CAREER_IDS} onOpen={open} />
                <Group data={data} title={T.groups} text={T.groupsText} ids={GROUP_IDS} newsOf={(id) => news.of(id).length} onOpen={open} />
                <button ref={countiesButton} type="button" onClick={() => { fromSheet.current = false; onOpenCounties(); }} className="mt-[22px] flex min-h-16 w-full items-center gap-3 rounded-[10px] bg-[#24483b] px-3.5 py-2 text-left text-[16px] font-semibold">
                  <Picture name="maakonnas" size={44} /><span className="flex-1">{T.counties}</span><ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}
            {tab === 'year' && (
              <>
                <div className="mt-3.5 flex items-center justify-center gap-2.5">
                  <button type="button" aria-label={T.prevYear} disabled={year <= minYear} onClick={() => setPickedYear(year - 1)} className="pk-dark grid h-[46px] w-[46px] place-items-center"><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
                  <span aria-live="polite" className="min-w-24 text-center text-[26px] font-bold tabular-nums leading-none text-[#ffd34d]">{year}</span>
                  <button type="button" aria-label={T.nextYear} disabled={year >= data.year} onClick={() => setPickedYear(year + 1)} className="pk-dark grid h-[46px] w-[46px] place-items-center"><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>
                </div>
                <YearView data={data} year={year} counts={counts.data} onOpen={(a) => open({ kind: a.waiting ? 'egg' : 'info', item: a })} />
              </>
            )}
            {tab === 'rarities' && (
              <Rarities
                data={data} counts={counts}
                onOpenAchievement={(a) => open({ kind: a.waiting ? 'egg' : 'info', item: a })}
                onOpenRarity={(name) => open({ kind: 'rarity', name })}
              />
            )}
            {data.updatedAt && <p className="mt-6 text-[13px] leading-snug text-[#cfe0d3]">{updatedText(data.updatedAt, data.nextAt)}</p>}
          </>
        )}
      </div>
      {data && (
        <PesakastSheets news={shownNew} counts={counts.data} species={species} onClosed={returnFocus} data={data} opened={sheetStep ? opened : null} claim={claim} saveOwn={saveOwn} deleteOwn={deleteOwn} onOpen={open} onClose={() => onNavigate('pesakast')} onOpenMap={onOpenMap}
          onOpenCounties={(county) => { fromSheet.current = true; onOpenCounties(county); }}
        />
      )}
    </div>
  );
}
