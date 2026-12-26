// src/features/pesa/YearStories.tsx
// P218o: the sheets of the six yearly achievements tell a story besides the levels: a calendar, a sky of moons, the path
// of the year, the new species, May and the rarities. Everything comes from what the app already asks for the year page.
import { useMemo, type ReactNode } from 'react';
import { BirdGrid, ListNote } from './BirdGrid';
import { Numbers } from './Numbers';
import {
  achievement, firstYear, isWhole, rarestFirst, YEAR_IDS,
  type Achievement, type AchievementId, type PesakastData, type RarityCount, type YearDays, type YearDetails, type YearStory,
} from './pesakastData';
import { LEVEL_COLORS } from './PesakastArt';
import {
  breakText, dateLines, dateText, dayLabel, dayMonth, daysLaterText, inYearsText, LEVEL_NAMES, levelLeftText, missedMonthsUnit, monthName, monthText,
  newestText, newInLifeUnit, newSpeciesUnit, nextLevelText, observersSaw, onDayOfYear, rarityStepText, rarityUnit, shortMonth, speciesText, T,
  tooLateText, totalSpeciesUnit, unitText, WEEKDAY_LETTERS, weekdayText,
} from './pesakastTexts';
import { Bars, BigBird, Facts, GOLD, GREEN, Path, Ranked, Sub, Title, toNext } from './StoryParts';
import { useYearDetails } from './useYearDetails';
import { biggestDays, daysBetween, daysInMonth, daysLeft, lastDay, longestBreak, longestStreak, milestones, missedMonths, todayIso, weekdayOf } from './yearMath';

type YearStoryId = (typeof YEAR_IDS)[number];
export const hasYearStory = (id: AchievementId): id is YearStoryId => (YEAR_IDS as readonly string[]).includes(id);

const TEAL = LEVEL_COLORS[3];
const SILVER = '#d5dee5';
const EMPTY = '#2a1a0f';
const FEW = '#2f7f52';
const MANY = '#c9d64f';
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const monthOf = (iso: string) => Number(iso.slice(5, 7));
const heat = (n: number) => (n >= 8 ? MANY : n >= 4 ? GREEN : n > 0 ? FEW : EMPTY);

type Props = {
  data: PesakastData; a: Achievement; story: YearStory; details: YearDetails; counts: readonly RarityCount[] | undefined;
  /** The whole history is known, so "first ever" is true. */
  whole: boolean;
  over: boolean;
  /** Today, or 31 December of a past year. */
  end: string;
};
const next = ({ a, over }: Pick<Props, 'a' | 'over'>) => !over && toNext(a);

function ByYear({ data, id, title = T.byYear, height = 90 }: { data: PesakastData; id: AchievementId; title?: string; height?: number }) {
  const first = firstYear(data);
  const years = Array.from({ length: data.year - first + 1 }, (_, i) => first + i).slice(-8);
  if (years.length < 2) return null;
  return <><Title>{title}</Title><Bars height={height} items={years.map((y) => ({ key: String(y), n: achievement(data, id, y).value, label: [String(y)] }))} /></>;
}

type Day = YearDays[number];
/** The days of a month as squares, the week from Monday. big = with the date and the number of species. */
function MonthGrid({ year, month, days, best, whole, end, big = false }: { year: number; month: number; days: ReadonlyMap<string, Day>; best: string | undefined; whole: boolean; end: string; big?: boolean }) {
  const start = `${year}-${String(month).padStart(2, '0')}`;
  return (
    <div aria-hidden="true" className={`grid grid-cols-7 ${big ? 'gap-1' : 'gap-0.5'}`}>
      {big && WEEKDAY_LETTERS.map((letter) => <span key={letter} className="text-center text-[12px] text-[#f0d8ac]">{letter}</span>)}
      {Array.from({ length: weekdayOf(`${start}-01`) }, (_, i) => <span key={`x${i}`} />)}
      {Array.from({ length: daysInMonth(year, month) }, (_, i) => {
        const date = `${start}-${String(i + 1).padStart(2, '0')}`;
        const day = days.get(date);
        const n = day?.n ?? 0;
        const ring = whole && day && day.fresh > 0 && date !== best ? `, inset 0 0 0 ${big ? 3 : 1.5}px ${TEAL}` : '';
        return (
          <span key={date} className={`aspect-square ${date > end ? 'opacity-45' : ''} ${big ? 'grid place-content-center text-center leading-none' : ''}`} style={{ background: date === best ? GOLD : heat(day ? Math.max(1, n) : 0), color: n >= 4 || date === best ? '#20140b' : '#ffeec9', boxShadow: `0 0 0 1px #0f0905${ring}` }}>
            {big && <><span className="block text-[11px]">{i + 1}</span><b className="mt-0.5 block h-4 text-[15px] tabular-nums">{n || ''}</b></>}
          </span>
        );
      })}
    </div>
  );
}

function Legend({ items }: { items: readonly (readonly [color: string, text: string, ring?: boolean] | false)[] }) {
  return (
    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-[#f0d8ac]">
      {items.map((x) => x && <span key={x[1]} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-[13px] w-[13px]" style={{ background: x[0], boxShadow: `0 0 0 1px #0f0905${x[2] ? `, inset 0 0 0 2px ${TEAL}` : ''}` }} />{x[1]}</span>)}
    </p>
  );
}

function YearDaysStory(props: Props) {
  const { data, a, story, details, whole, over, end } = props;
  const days = useMemo(() => new Map(details.days.map((d) => [d.date, d])), [details.days]);
  const dates = details.days.map((d) => d.date);
  const perMonth = MONTHS.map((m) => dates.filter((d) => monthOf(d) === m).length);
  const weekdays = WEEKDAY_LETTERS.map((_, i) => dates.filter((d) => weekdayOf(d) === i).length);
  const [mostMonth, mostWeekday] = [Math.max(...perMonth), Math.max(...weekdays)];
  const streak = longestStreak(dates);
  const pause = longestBreak(dates);
  const left = daysLeft(end);
  const need = toNext(a)?.[0] ?? 0;
  const tooLate = !over && need > left + (days.has(end) ? 0 : 1); // today still counts while it is empty
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, 'aastapaevad')], streak > 1 && [streak, T.mostInRow], next(props)]} />
      <Title>{T.yearCalendar}</Title>
      <Sub>{T.yearCalendarText}</Sub>
      <ul className="mt-3.5 grid grid-cols-3 gap-x-3.5 gap-y-4 rounded-lg bg-[#3d2514] px-3 py-3.5">
        {MONTHS.map((m, i) => (
          <li key={m} className="min-w-0">
            <p className="mb-1.5 flex justify-between gap-1 text-[11px] font-bold min-[360px]:text-[12px]"><span>{monthName(m)}</span><span className={`tabular-nums ${perMonth[i] && perMonth[i] === mostMonth ? 'text-[#ffd34d]' : 'text-[#f0d8ac]'}`}>{perMonth[i] || '\u2013'}</span></p>
            <MonthGrid year={a.period} month={m} days={days} best={story.best?.date} whole={whole} end={end} />
          </li>
        ))}
      </ul>
      <Legend items={[[FEW, T.few], [GREEN, T.some], [MANY, T.many], !!story.best && [GOLD, T.yearBestDay], whole && story.fresh.length > 0 && [EMPTY, T.newDay, true]]} />
      {dates.length > 0 && <Facts rows={[[T.busyWeekday, weekdayText(weekdays.indexOf(mostWeekday), mostWeekday)], [T.busyMonth, monthText(perMonth.indexOf(mostMonth) + 1, mostMonth)], ...(whole && pause ? [[T.longestBreak, breakText(pause)] as const] : [])]} />}
      <ByYear data={data} id={a.id} />
      {tooLate && <p className="mt-4 rounded-lg bg-[#24483b] px-4 py-3.5 text-[15px] leading-snug"><b>{nextLevelText(a)},</b> {tooLateText(left)}</p>}
    </>
  );
}

const CRATERS = ['5,4', '6,4', '5,5', '10,6', '9,10', '10,10', '10,11', '5,10', '12,8'];
const STARS = [[-5, 3], [-3, 12], [18, 1], [20, 9], [17, 14], [-6, 8], [19, 5], [-4, 0]] as const;
/** A pixel moon, full = 0 ... 1. The stars stay beside it, away from the text. */
function Moon({ full, month }: { full: number; month: number }) {
  const paint = useMemo(() => {
    const d = { dark: '', lit: '', crater: '' };
    for (let y = 0; y < 16; y += 1) {
      const half = Math.sqrt(Math.max(0, 7.6 ** 2 - (y - 7.5) ** 2));
      for (let x = 0; x < 16; x += 1) {
        if (Math.abs(x - 7.5) > half) continue;
        const kind = full > 0 && x - 7.5 >= half * (1 - 2 * full) ? (CRATERS.includes(`${x},${y}`) ? 'crater' : 'lit') : 'dark';
        d[kind] += `M${x} ${y}h1v1h-1z`;
      }
    }
    return d;
  }, [full]);
  return (
    <svg viewBox="-7 0 30 16" aria-hidden="true" shapeRendering="crispEdges" className="block w-full">
      <path fill="#cfe3f5" opacity=".75" d={[0, 1, 2].map((i) => STARS[(month * 3 + i * 3) % STARS.length]).map(([x, y]) => `M${x} ${y}h.6v.6h-.6z`).join('')} />
      <path fill={full > 0 ? '#243a52' : '#1b2c40'} d={paint.dark} /><path fill="#ffe27a" d={paint.lit} /><path fill="#e0b84a" d={paint.crater} />
    </svg>
  );
}

/** Needs only what the page already has, so it does not wait for the days. */
function MonthsStory({ data, a, story, whole, over, end }: Omit<Props, 'details' | 'counts'>) {
  const most = Math.max(1, ...story.months);
  const missed = whole ? missedMonths(a.period, story.months, data.years, end, over) : [];
  const before = missed.filter((m) => m.best > 0);
  const now = monthOf(end);
  const monthsLeft = 12 - now + (story.months[now - 1] ? 0 : 1); // a level that is out of reach is not promised
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, 'kuud')], missed.length > 0 && [missed.length, missedMonthsUnit(missed.length)], (toNext(a)?.[0] ?? 0) <= monthsLeft && next({ a, over })]} />
      <Title>{T.yourMonths}</Title>
      <Sub>{T.moonText}</Sub>
      <ul className="mt-3.5 grid grid-cols-4 gap-x-1 gap-y-[18px] border-[3px] border-[#0f0905] bg-[#101f33] px-1.5 py-4 text-center">
        {story.months.map((n, i) => (
          <li key={i} className="min-w-0">
            <Moon full={n ? Math.max(0.12, n / most) : 0} month={i} />
            <b className="mt-2 block text-[11px] leading-tight min-[360px]:text-[12.5px]">{monthName(i + 1)}</b>
            <span className={`text-[12px] tabular-nums min-[360px]:text-[13px] ${n === most ? 'text-[#ffd34d]' : 'text-[#bcd0e6]'}`}>{n ? speciesText(n) : !over && i + 1 >= now ? T.ahead : T.dark}</span>
          </li>
        ))}
      </ul>
      {before.length > 0 && (
        <>
          <Title more={String(before.length)}>{T.missedMonths}</Title><Sub>{T.missedMonthsText}</Sub>
          <Ranked items={before.map((m) => ({ name: monthName(m.month), more: inYearsText(m.years), n: m.best }))} />
        </>
      )}
      <ByYear data={data} id={a.id} />
    </>
  );
}

type Flag = { key: string; label: number; color: string; title: string; text: string };
function Flags({ items }: { items: readonly Flag[] }) {
  return (
    <ol className="mt-3">
      {items.map((x) => (
        <li key={x.key} className="pk-step pk-flag">
          <span className="pk-step-n" style={{ background: x.color, color: x.color === EMPTY ? '#f0d8ac' : undefined }}>{x.label}</span>
          <span className="min-w-0"><b className="block text-[16px] leading-tight">{x.title}</b><span className="mt-0.5 block text-[14px] leading-snug text-[#f0d8ac]">{x.text}</span></span>
        </li>
      ))}
    </ol>
  );
}

function YearSpecies(props: Props) {
  const { data, a, story, details: { race, days }, whole, over } = props;
  const last = race[race.length - 1];
  const level = a.levels.findIndex((need, i) => need > a.value && i >= a.shown);
  const color = (n: number) => LEVEL_COLORS[Math.max(0, a.levels.filter((need) => need <= n).length - 1)];
  const steps: Flag[] = milestones(race, a.value).map(({ n, date }, i, all) => ({
    key: String(n), label: n, color: color(n), title: dayMonth(date),
    text: i === 0 ? onDayOfYear(daysBetween(`${a.period}-01-01`, date) + 1) : daysLaterText(daysBetween(all[i - 1].date, date)),
  }));
  if (last) steps.push({ key: 'now', label: a.value, color: TEAL, title: dayMonth(last.date), text: over ? T.yearEnded : T.youAreHere });
  if (level >= 0) steps.push({ key: 'next', label: a.levels[level], color: EMPTY, title: LEVEL_NAMES[level], text: levelLeftText(a.levels[level] - a.value, over) });
  const fresh = whole ? story.fresh.length : 0;
  const why = (date: string) => (date === days[0]?.date ? T.yearFirstDay : date === story.best?.date ? T.yearBestDay : '');
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, 'aastaliigid')], fresh > 0 && [fresh, newInLifeUnit(fresh)], next(props)]} />
      {last && <><Title>{T.yearPath}</Title><Flags items={steps} /></>}
      {whole && race.length > 1 && <><Title>{T.mostAdded}</Title><Sub>{T.mostAddedText}</Sub><Ranked items={biggestDays(race).map((d) => ({ name: dateText(d.date), more: why(d.date), n: d.n }))} /></>}
      <ByYear data={data} id={a.id} />
    </>
  );
}

function NewSpecies(props: Props) {
  const { data, a, story: { fresh }, details: { numbers }, whole, over } = props;
  if (!whole) return null;
  // Several can share the last day; the highest place in the life list is the newest.
  const newest = fresh.filter((f) => f.date === fresh[0].date).sort((x, y) => (numbers[y.name] ?? 0) - (numbers[x.name] ?? 0))[0];
  const total = Math.max(0, ...Object.values(numbers));
  const months = MONTHS.map((month) => ({ month, n: fresh.filter((f) => monthOf(f.date) === month).length })).filter((m) => m.n > 0);
  return (
    <>
      <Numbers items={[[a.value, newSpeciesUnit(a.value)], total > 0 && [total, totalSpeciesUnit(total, over)], next(props)]} />
      {newest && <BigBird bird={newest.name} title={T.newestBird} text={newestText(numbers[newest.name], newest.date)} />}
      {months.length > 1 && <><Title>{T.whenNew}</Title><Bars height={100} items={months.map(({ month, n }) => ({ key: String(month), n, label: [months.length > 7 ? monthName(month)[0] : shortMonth(month)] }))} /></>}
      <BirdGrid title={T.newThisYear} names={fresh.map((f) => f.name)} frame={TEAL} tone={TEAL} />
      <ByYear data={data} id={a.id} />
    </>
  );
}

function May(props: Props) {
  const { data, a, story, details, whole, end } = props;
  const days = new Map(details.days.filter((d) => monthOf(d.date) === 5).map((d) => [d.date, d]));
  const fresh = whole ? story.fresh.filter((f) => monthOf(f.date) === 5) : [];
  const best = story.best && monthOf(story.best.date) === 5 ? story.best.date : undefined;
  return (
    <>
      <Numbers items={[[a.value, unitText(a.value, 'mai')], days.size > 0 && [days.size, unitText(days.size, 'aastapaevad')], monthOf(end) <= 5 && next(props)]} />
      {days.size > 0 && (
        <>
          <Title>{T.yourMay}</Title><Sub>{T.mayText}</Sub>
          <div className="mt-3.5 rounded-lg bg-[#3d2514] p-3"><MonthGrid big year={a.period} month={5} days={days} best={best} whole={whole} end={end} /></div>
          <p className="sr-only">{[...days.values()].map((d) => dayLabel(d.date, d.n)).join(', ')}</p>
          <Legend items={[!!best && [GOLD, T.yearBestDay], fresh.length > 0 && [EMPTY, T.newDay, true]]} />
        </>
      )}
      <BirdGrid title={T.mayFirst} names={fresh.map((f) => f.name)} frame={TEAL} tone={TEAL} />
      <ByYear data={data} id={a.id} title={T.mayByYear} />
    </>
  );
}

function RarityYear(props: Props) {
  const { data, a, details: { rare }, counts, whole } = props;
  const fresh = new Set(whole ? data.rarities.filter((r) => r.date.startsWith(`${a.period}-`)).map((r) => r.name) : []);
  const first = rare.filter((r) => fresh.has(r.name)).length;
  const rarest = counts && rarestFirst(rare, counts)[0];
  const observers = counts?.find((c) => c.name === rarest?.name)?.observers;
  const steps = [...rare].sort((x, y) => x.date.localeCompare(y.date)).map((r) => ({
    key: r.name, label: dateLines(r.date)[0], color: fresh.has(r.name) ? TEAL : SILVER, bird: r.name, name: r.name, text: rarityStepText(r.county, fresh.has(r.name)),
  }));
  return (
    <>
      <Numbers items={[[a.value, rarityUnit(a.value)], first > 0 && [first, newInLifeUnit(first)], next(props)]} />
      {rarest && observers !== undefined && rare.length > 1 && <BigBird bird={rarest.name} frame={TEAL} title={T.yearRarest} text={observersSaw(observers)} />}
      {steps.length > 0 && <><Title>{T.rarityYear}</Title><Path steps={steps} /></>}
      <ByYear data={data} id={a.id} />
    </>
  );
}

const VIEWS = { aastaliigid: YearSpecies, aastapaevad: YearDaysStory, uued: NewSpecies, mai: May, harulaastas: RarityYear } satisfies Record<Exclude<YearStoryId, 'kuud'>, (props: Props) => ReactNode>;

export function YearStoryView({ data, a, counts }: { data: PesakastData; a: Achievement; counts: readonly RarityCount[] | undefined }) {
  const { asks, details, isLoadingError, refetch } = useYearDetails(data, a.period);
  const story = data.years.find((y) => y.year === a.period);
  if (!hasYearStory(a.id) || !asks || !story) return null;
  const over = a.period < data.year;
  const shared = { data, a, story, over, whole: isWhole(data), end: lastDay(a.period, over, todayIso()) };
  if (a.id === 'kuud') return <MonthsStory {...shared} />;
  if (!details) return <ListNote failed={isLoadingError} loading={T.hubReading} problem={T.hubFailed} onRetry={() => { void refetch(); }} />;
  const View = VIEWS[a.id];
  return <View {...shared} details={details} counts={counts} />;
}
