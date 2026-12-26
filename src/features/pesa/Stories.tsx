// src/features/pesa/Stories.tsx
// P218m: the Kogumine sheets tell a story besides the levels: the record day, the path of species, the calendar,
// the passport, the flock, winter, the islands, the best counties and years. Only the user's own records.
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { BirdGrid, ListNote } from './BirdGrid';
import { achievement, fetchStory, isReading, isWhole, rarestBirds, type Achievement, type AchievementId, type PesakastData, type SpeciesItem, type Story } from './pesakastData';
import { BirdPhoto, LEVEL_COLORS } from './PesakastArt';
import {
  amount, countyList, countyName, dateLines, dateText, flockText, longDate, missingText, monthName, monthText, monthYear, MONTH_LETTERS, newSpeciesUnit,
  newThisYearUnit, placeDate, placesText, rangeText, seenUnit, T, unitText, weekdayText, whoInCounty, winterDaysText, yearFirstMore,
} from './pesakastTexts';
import { useBigPhoto } from './Rarities';
import { MarkedPhoto, RarityText, useRarityLevels } from './RarityMark';

const IDS = ['liigid', 'vaatlused', 'paevad', 'yhelpaeval', 'maakonnas', 'ringreis', 'aastad', 'talv', 'saared', 'parv'] as const;
type StoryId = (typeof IDS)[number];
export const hasStory = (id: AchievementId): id is StoryId => (IDS as readonly string[]).includes(id);

const GOLD = '#ffd34d';
const GREEN = '#57b277';
const WOOD_FRAME = '#c79a5f';
const TEAL = LEVEL_COLORS[3];

type StoryProps = { data: PesakastData; a: Achievement; pool: readonly SpeciesItem[] | undefined; onOpenCounties: (county?: string) => void };
type LoadedProps = StoryProps & { story: Story; /** The whole history is known, so "first" and "only" are true. */ whole: boolean };

function Title({ children, more }: { children: ReactNode; more?: string }) {
  return <h3 className="pk-font mt-6 text-[19px]">{children}{more && <span className="font-sans tabular-nums text-[#ffd34d]"> {more}</span>}</h3>;
}
const Sub = ({ children }: { children: ReactNode }) => <p className="mt-1 text-[14px] leading-snug text-[#f0d8ac]">{children}</p>;

/** Up to three big numbers. */
function Numbers({ items }: { items: readonly (readonly [number, string] | null | false)[] }) {
  return (
    <ul className="mt-4 flex gap-2">
      {items.filter((x): x is readonly [number, string] => !!x).map(([n, text]) => (
        <li key={text} className="min-w-0 flex-1 rounded-lg bg-[#24483b] px-1.5 py-2.5 text-center">
          <b className="block text-[26px] leading-none tabular-nums text-[#ffd34d]">{n}</b>
          <span className="mt-1.5 block hyphens-auto break-words text-[13px] leading-tight">{text}</span>
        </li>
      ))}
    </ul>
  );
}
/** The number still missing for the next level, when there is one. */
function toNext(a: Achievement): readonly [number, string] | null {
  const need = a.levels.find((n) => n > a.value);
  return need ? [need - a.value, T.toNext] : null;
}

type BarItem = { key: string; n: number; label: readonly string[] };
function Bars({ items, height }: { items: readonly BarItem[]; height: number }) {
  const most = Math.max(1, ...items.map((x) => x.n));
  return (
    <ul className="mt-3.5 flex items-end gap-1.5 rounded-lg bg-[#3d2514] px-2.5 pb-2.5 pt-3.5">
      {items.map(({ key, n, label }) => (
        <li key={key} className="flex min-w-0 flex-1 flex-col-reverse items-center text-center">
          <span className="mt-2 text-[12px] leading-tight text-[#f0d8ac]">{label.map((line) => <span key={line} className="block">{line} </span>)}</span>
          <span aria-hidden="true" className="pk-month mt-1 !max-w-[44px]" style={{ height: Math.max(5, (n / most) * height), background: n === most ? GOLD : GREEN }} />
          <b className={`text-[14px] tabular-nums ${n === most ? 'text-[#ffd34d]' : ''}`}>{n}</b>
        </li>
      ))}
    </ul>
  );
}

function Ranked({ items }: { items: readonly { name: string; more: string; n: number }[] }) {
  const most = Math.max(1, ...items.map((x) => x.n));
  return (
    <ul className="mt-3.5 rounded-lg bg-[#3d2514] px-3.5 py-1">
      {items.map(({ name, more, n }) => (
        <li key={name} className="border-t border-[#5b3a21] py-2.5 first:border-t-0">
          <span className="flex justify-between gap-3 text-[15px] font-bold"><span>{name}</span><span className="tabular-nums text-[#ffd34d]">{n}</span></span>
          <span aria-hidden="true" className="mt-1.5 block h-2 bg-[#1c110a]"><span className="block h-2" style={{ width: `${(n / most) * 100}%`, background: n === most ? GOLD : GREEN }} /></span>
          {more && <span className="mt-1.5 block text-[13px] text-[#f0d8ac]">{more}</span>}
        </li>
      ))}
    </ul>
  );
}

function Facts({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <dl className="mt-3.5 rounded-lg bg-[#3d2514] px-3.5 py-0.5">
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-h-11 items-center justify-between gap-3 border-t border-[#5b3a21] py-1.5 text-[15px] first:border-t-0">
          <dt className="text-[#f0d8ac]">{label}</dt><dd className="text-right font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One bird with a bigger photo. */
function BigBird({ bird, title, head = bird, text }: { bird: string; title: string; head?: string; text: string }) {
  const { src, credit, onError } = useBigPhoto(bird);
  const level = useRarityLevels()(bird);
  return (
    <div className="mt-[18px] grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-5 rounded-lg bg-[#3d2514] p-[18px]">
      <MarkedPhoto level={level} src={src} frame={GOLD} onError={onError} />
      <div className="min-w-0">
        <p className="text-[14px] leading-snug text-[#f0d8ac]">{title}</p>
        <p className="mt-0.5 hyphens-auto break-words text-[20px] font-bold leading-tight">{head}<RarityText level={level} /></p>
        <p className="mt-1.5 text-[14px] leading-snug text-[#f0d8ac]">{text}</p>
        {credit && <p className="mt-1.5 text-[12px] leading-snug text-[#f0d8ac]">{T.photo} {credit}</p>}
      </div>
    </div>
  );
}

type Step = { key: string; label: string; color: string; bird: string | null; name: string; text: string };
/** Birds one after another on a line. bird null = the one that is still to come. */
function Path({ steps }: { steps: readonly Step[] }) {
  const avatars = useAvatars();
  return (
    <ol className="mt-3">
      {steps.map(({ key, label, color, bird, name, text }) => (
        <li key={key} className="pk-step">
          <span className={`pk-step-n ${bird ? '' : 'text-[#f0d8ac]'}`} style={{ background: color }}>{label}</span>
          {bird
            ? <BirdPhoto src={avatars[bird]} frame={color} />
            : <span aria-hidden="true" className="pk-photo pk-font text-[30px] text-[#7b6148]" style={{ '--frame': '#7b6148' } as CSSProperties}>?</span>}
          <span className="min-w-0"><b className="block hyphens-auto break-words text-[16px] leading-tight">{name}</b><span className="mt-0.5 block text-[14px] leading-snug text-[#f0d8ac]">{text}</span></span>
        </li>
      ))}
    </ol>
  );
}

function CountiesButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="pk-dark mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 px-3 text-[15px]">{children}<ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" /></button>;
}

function BestDay({ data, story: { day, dayRecords, nextDays }, pool, whole }: LoadedProps) {
  if (!day) return null;
  const { names, rarest } = pool ? rarestBirds(day.birds, pool, data.rarities) : { names: day.birds, rarest: undefined };
  const isNew = whole && !!rarest && day.fresh.includes(rarest);
  const where = placesText(day.counties);
  return (
    <>
      <p className="mt-4 text-center"><span className="pk-font block text-[19px] text-[#7fe6cd]">{T.recordDay}</span><b className="mt-1 block text-[25px] leading-tight">{longDate(day.date)}</b>{where && <span className="mt-1 block text-[15px] text-[#f0d8ac]">{where}</span>}</p>
      <Numbers items={[[day.species, unitText(day.species, 'liigid')], whole && day.fresh.length > 0 && [day.fresh.length, newSpeciesUnit(day.fresh.length)], [day.records, unitText(day.records, 'vaatlused')]]} />
      {rarest && <BigBird bird={rarest} title={T.dayRarest} text={isNew ? T.firstThen : ''} />}
      {whole && dayRecords.length > 1 && <><Title>{T.recordPath}</Title><Bars height={120} items={dayRecords.slice(-6).map((d) => ({ key: d.date, n: d.n, label: dateLines(d.date) }))} /></>}
      <BirdGrid title={T.dayBirds} text={pool && T.dayBirdsText} names={names} frame={WOOD_FRAME} tone="#ffeec9" explain />
      {nextDays.length > 0 && <><Title>{T.otherDays}</Title><Ranked items={nextDays.map((d) => ({ name: dateText(d.date), more: placesText(d.counties), n: d.n }))} /></>}
    </>
  );
}

function SpeciesPath({ data, a, story, whole }: LoadedProps) {
  const fresh = achievement(data, 'uued', data.year).value;
  const next = a.levels.find((n) => n > a.value);
  const color = (n: number) => LEVEL_COLORS[Math.max(0, a.levels.filter((need) => need <= n).length - 1)];
  const steps: Step[] = story.path.map(({ n, name, date }, i) => {
    const last = i > 0 && i === story.path.length - 1;
    return { key: String(n), label: `${n}.`, color: last ? TEAL : color(n), bird: name, name, text: last ? `${dateText(date)}, ${T.newest}` : dateText(date) };
  });
  if (next) steps.push({ key: 'next', label: `${next}.`, color: '#3d2514', bird: null, name: T.whoNext, text: missingText(next - a.value) });
  return (
    <>
      <Numbers items={[[a.value, seenUnit(a.value)], whole && fresh > 0 && [fresh, newThisYearUnit(fresh)], toNext(a)]} />
      {whole && story.path.length > 0 && <><Title>{T.yourPath}</Title><Path steps={steps} /></>}
    </>
  );
}

function Records({ a, story }: LoadedProps) {
  const days = story.years.reduce((sum, y) => sum + y.days, 0);
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, 'vaatlused')], days > 0 && [Math.round(a.value / days), T.perDay], toNext(a)]} />
      {story.years.length > 1 && <><Title>{T.byYear}</Title><Bars height={110} items={story.years.slice(-8).map((y) => ({ key: String(y.year), n: y.records, label: [String(y.year)] }))} /></>}
      {story.busyDays.length > 0 && <><Title>{T.busyDays}</Title><Ranked items={story.busyDays.map((d) => ({ name: dateText(d.date), more: placesText(d.counties), n: d.n }))} /></>}
    </>
  );
}

const heat = (days: number) => (days === 0 ? '#1c110a' : days < 3 ? '#2f5f43' : days < 6 ? GREEN : days < 9 ? '#c9d64f' : GOLD);
function Calendar({ a, story: { months, weekdays, streak } }: LoadedProps) {
  const days = new Map(months.map((m) => [`${m.year}-${m.month}`, m.days]));
  const years = [...new Set(months.map((m) => m.year))];
  const sums = MONTH_LETTERS.map((_, i) => months.reduce((sum, m) => sum + (m.month === i + 1 ? m.days : 0), 0));
  const weekday = weekdays.indexOf(Math.max(...weekdays));
  const month = sums.indexOf(Math.max(...sums));
  if (years.length === 0) return null;
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, 'paevad')], !!streak && streak.days > 1 && [streak.days, `${unitText(streak.days, 'paevad')} ${T.inRow}`], toNext(a)]} />
      <Title>{T.calendar}</Title>
      <div className="mt-3.5 rounded-lg bg-[#3d2514] p-2 min-[360px]:p-2.5">
        <table className="pk-calendar">
          <caption className="sr-only">{T.calendarText}</caption>
          <thead><tr><th scope="col"><span className="sr-only">{T.yearHead}</span></th>{MONTH_LETTERS.map((letter, i) => <th key={i} scope="col"><span aria-hidden="true">{letter}</span><span className="sr-only">{monthName(i + 1)}</span></th>)}</tr></thead>
          <tbody>
            {years.map((y) => (
              <tr key={y}>
                <th scope="row">{y}</th>
                {MONTH_LETTERS.map((_, i) => {
                  const n = days.get(`${y}-${i + 1}`) ?? 0;
                  return <td key={i}><span style={{ background: heat(n), color: n > 2 ? '#20140b' : '#ffeec9' }}>{n || ''}</span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Facts rows={[[T.busyWeekday, weekdayText(weekday, weekdays[weekday])], [T.busyMonth, monthText(month + 1, sums[month])], ...(streak && streak.days > 1 ? [[T.streak, rangeText(streak.from, streak.to)] as const] : [])]} />
    </>
  );
}

const INKS = ['#a3342b', '#1f5f8b', '#2d6b45', '#6b3fa0'];
const TILTS = [-5, 3, -2, 6, -4, 2];
function Passport({ data, onOpenCounties }: StoryProps) {
  const whole = isWhole(data);
  const been = data.countyCards.filter((c) => c.period === 0).sort((x, y) => x.first.localeCompare(y.first) || x.county.localeCompare(y.county, 'et'));
  const all = countyList(data, 0);
  const left = all.filter((c) => c.species === 0).map((c) => c.name).sort((x, y) => x.localeCompare(y, 'et'));
  const stamp = (i: number) => [countyName(been[i].county), dateText(been[i].first)].join(', ');
  if (been.length === 0) return null;
  return (
    <>
      <Title more={`${all.length - left.length}/${all.length}`}>{T.passport}</Title>
      <ul className="pk-passport">
        {been.map((c, i) => (
          <li key={c.county} className="pk-stamp" style={{ color: INKS[i % 4], transform: `rotate(${TILTS[i % 6]}deg)` }}><b>{countyName(c.county)}</b>{whole && <span>{monthYear(c.first)}</span>}</li>
        ))}
        {left.map((name) => (
          <li key={name}>{whole
            ? <button type="button" onClick={() => onOpenCounties(name)} className="pk-stamp pk-stamp-empty"><b>{name}</b><span>{T.stampWaits}</span></button>
            : <span className="pk-stamp pk-stamp-empty"><b>{name}<i className="sr-only">, {T.undiscovered}</i></b></span>}</li>
        ))}
      </ul>
      {whole && <Facts rows={[[T.firstStamp, stamp(0)], ...(been.length > 1 ? [[T.lastStamp, stamp(been.length - 1)] as const] : [])]} />}
      {whole && left.length === 1
        ? <CountiesButton onClick={() => onOpenCounties(left[0])}>{whoInCounty(left[0])}</CountiesButton>
        : <CountiesButton onClick={() => onOpenCounties()}>{T.openCounties}</CountiesButton>}
    </>
  );
}

const PLACES = [{ order: 2, height: 140, color: GOLD }, { order: 1, height: 88, color: LEVEL_COLORS[1] }, { order: 3, height: 76, color: LEVEL_COLORS[0] }];
function Podium({ data, onOpenCounties }: StoryProps) {
  const best = countyList(data, 0).filter((c) => c.species > 0).slice(0, 3);
  const topOf = (name: string) => data.countyCards.find((c) => c.period === 0 && countyName(c.county) === name)?.top?.name;
  if (best.length === 0) return null;
  return (
    <>
      <ol className="mt-[22px] flex items-end gap-2">
        {best.map(({ name, species }, i) => (
          <li key={name} className="min-w-0 flex-1 text-center" style={{ order: PLACES[i].order }}>
            <b className="block hyphens-auto break-words text-[14px] leading-tight min-[360px]:text-[16px]">{name}</b>
            <span className="mb-2.5 mt-0.5 block hyphens-auto break-words text-[13px] leading-tight text-[#f0d8ac]">{topOf(name)}</span>
            <span className="pk-month flex !max-w-none flex-col items-center justify-center text-[#20140b]" style={{ height: PLACES[i].height, background: PLACES[i].color }}>
              <b className="text-[30px] leading-none tabular-nums">{species}</b><span className="mt-1 text-[13px] font-semibold">{unitText(species, 'liigid')}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[14px] leading-snug text-[#f0d8ac]">{T.podiumText}</p>
      <CountiesButton onClick={() => onOpenCounties()}>{T.openCounties}</CountiesButton>
    </>
  );
}

function Years({ a, story, whole }: LoadedProps) {
  const best = Math.max(0, ...story.years.map((y) => y.species));
  const rows = story.years.slice(-10);
  const steps = rows.flatMap((y, i): Step[] => (y.bird && y.date
    ? [{ key: String(y.year), label: String(y.year), color: LEVEL_COLORS[Math.min(2, Math.floor((i * 3) / rows.length))], bird: y.bird, name: y.bird, text: yearFirstMore(y.date, y.species) }]
    : []));
  return (
    <>
      <Numbers items={[[a.value, `${unitText(a.value, 'aastad')} ${T.inRow}`], best > 0 && [best, `${unitText(best, 'liigid')} ${T.bestYear}`], toNext(a)]} />
      {whole && steps.length > 0 && <><Title>{T.yearFirst}</Title><Sub>{T.yearFirstText}</Sub><Path steps={steps} /></>}
    </>
  );
}

function Winter({ story: { winter }, whole }: LoadedProps) {
  if (!winter.months.some((n) => n > 0)) return null;
  return (
    <>
      <Title>{T.byMonth}</Title>
      <Bars height={90} items={winter.months.map((n, i) => ({ key: String(i), n, label: [monthName([12, 1, 2][i])] }))} />
      {winter.bird && <BigBird bird={winter.bird.name} title={T.winterBird} text={winterDaysText(winter.bird.days)} />}
      <BirdGrid title={T.winterOnly} text={T.winterOnlyText} names={whole ? winter.only : []} frame={TEAL} tone={TEAL} explain />
    </>
  );
}

function Islands({ story: { islands }, whole }: LoadedProps) {
  if (islands.saare + islands.hiiu === 0) return null;
  return (
    <>
      <Numbers items={[[islands.saare, T.onSaaremaa], [islands.both, T.onBoth], [islands.hiiu, T.onHiiumaa]]} />
      <BirdGrid title={T.islandOnly} text={T.islandOnlyText} names={whole ? islands.only : []} frame={TEAL} tone={TEAL} explain />
    </>
  );
}

const MOST_DRAWN = 1000;
const FEATHERS = ['#1c110a', '#26201c', '#3a3532'];
/** As many little birds as there were in the flock, always in the same places. */
function Flock({ n }: { n: number }) {
  const each = Math.ceil(n / MOST_DRAWN);
  const paths = useMemo(() => {
    let seed = 4;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const near = (middle: number, spread: number) => Math.round(middle + (random() + random() + random() - 1.5) * spread);
    const out = FEATHERS.map(() => '');
    for (let i = 0; i < Math.round(n / each); i += 1) {
      const s = random() < 0.75 ? 1 : 2;
      out[i % 3] += `M${near(172, 220)} ${near(50, 62)}h${s}v${s}h${s}v${s}h${s}v${-s}h${s}v${-s}h${s}v${s}h${-s}v${s}h${-s}v${s}h${-3 * s}v${-s}h${-s}v${-s}h${-s}z`;
    }
    return out;
  }, [n, each]);
  return (
    <figure className="mt-[18px]">
      <svg viewBox="0 0 350 130" aria-hidden="true" shapeRendering="crispEdges" className="block w-full border-[3px] border-[#0f0905]">
        <path fill="#6f9fb5" d="M0 0h350v130H0z" /><path fill="#a9c4bd" d="M0 92h350v38H0z" /><path fill="#4d6b45" d="M0 112h350v18H0z" />
        {paths.map((d, i) => <path key={FEATHERS[i]} fill={FEATHERS[i]} d={d} />)}
      </svg>
      <figcaption className="mt-2 text-[14px] text-[#f0d8ac]">{flockText(n, each)}</figcaption>
    </figure>
  );
}
function Flocks({ story: { flocks } }: LoadedProps) {
  const top = flocks[0];
  if (!top) return null;
  return (
    <>
      <Flock n={top.n} />
      <BigBird bird={top.name} title={T.largestFlock} text={`${amount(top.n, 'parv')}. ${placeDate(top.date, top.county)}`} />
      {flocks.length > 1 && <><Title>{T.largerFlocks}</Title><Ranked items={flocks.map((f) => ({ name: f.name, more: placeDate(f.date, f.county), n: f.n }))} /></>}
    </>
  );
}

const VIEWS = { liigid: SpeciesPath, vaatlused: Records, paevad: Calendar, yhelpaeval: BestDay, aastad: Years, talv: Winter, saared: Islands, parv: Flocks };

function LoadedStory({ id, ...props }: StoryProps & { id: keyof typeof VIEWS }) {
  const { data } = props;
  const asks = data.records > 0 && !isReading(data); // the numbers still grow while the history is being read
  const { data: story, isLoadingError, refetch } = useQuery({
    queryKey: ['pesakast-story', loadElurikkusObserver(), data.updatedAt, data.records], queryFn: fetchStory, enabled: asks, staleTime: 60 * 60_000, retry: 1,
  });
  if (!asks) return null;
  if (!story) return <ListNote failed={isLoadingError} loading={T.hubReading} problem={T.hubFailed} onRetry={() => { void refetch(); }} />;
  const View = VIEWS[id];
  return <View {...props} story={story} whole={isWhole(data)} />;
}

export function StoryView(props: StoryProps) {
  const { id } = props.a;
  if (id === 'ringreis') return <Passport {...props} />;
  if (id === 'maakonnas') return <Podium {...props} />;
  return id in VIEWS ? <LoadedStory {...props} id={id as keyof typeof VIEWS} /> : null;
}
