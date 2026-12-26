// src/features/pesa/YearView.tsx
// P218h/P218n: one year of Pesakast: the landscape of its days, the race against the year before, the best moments,
// the four seasons, first-ever species, what is not seen yet and the yearly achievements.
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { AchievementRow } from './AchievementRow';
import { ListNote } from './BirdGrid';
import { Numbers } from './Numbers';
import {
  achievement, fetchYear, isReading, isWhole, rarestFirst, SEASON_IDS, YEAR_IDS,
  type Achievement, type PesakastData, type RarityCount, type SeasonId, type YearDetails, type YearStory,
} from './pesakastData';
import {
  amount, bestDayText, dateText, dayWhere, levelsText, lifeNumberText, missedText, missedTitle, monthsLabel, monthsText, MONTH_LETTERS, newSpeciesUnit,
  observersSaw, placeDate, plainName, seasonDays, seenOnDaysText, showAllText, speciesText, T, unitText, yearDaysText,
} from './pesakastTexts';
import { BirdPhoto, LEVEL_COLORS } from './PesakastArt';
import { MarkedPhoto, RarityText, useRarityLevels, type RarityLevel } from './RarityMark';
import { daysLeft, todayIso } from './yearMath';
import { YearRace } from './YearRace';
import { BEST, BirdKey, FRESH, PLAIN, SeasonStrip, YearHalf } from './YearScene';

const WOOD_FRAME = '#c79a5f';
const DARK_FRAME = '#7b6148';
const FEW = 6;

/** Species per month as bars, when the days of the year did not load. */
function Months({ months }: { months: readonly number[] }) {
  const most = Math.max(1, ...months);
  const best = months.indexOf(most);
  return (
    <div role="img" aria-label={monthsLabel(months)} className="mt-5 grid grid-cols-12 items-end gap-1.5">
      {months.map((n, i) => (
        <span key={i} className="flex min-w-0 flex-col items-center gap-1 text-[13px]">
          <b className={`tabular-nums ${i === best ? 'text-[#ffd34d]' : n ? '' : 'text-[#c9a987]'}`}>{n || '\u2013'}</b>
          <span className="pk-month" style={{ height: n ? Math.max(6, (n / most) * 104) : 4, background: i === best ? '#ffd34d' : n ? '#57b277' : '#3d2514' }} />
          <span className="text-[#f0d8ac]">{MONTH_LETTERS[i]}</span>
        </span>
      ))}
    </div>
  );
}

function Landscape({ story, details, whole }: { story: YearStory; details: YearDetails; whole: boolean }) {
  const { months, best } = story;
  const most = Math.max(...months);
  return (
    <>
      <div role="img" aria-label={monthsLabel(months)} className="mt-4 grid gap-y-3 min-[901px]:grid-cols-2">
        {([0, 6] as const).map((first) => (
          <div key={first}>
            <div className={`border-[3px] border-[#0f0905] ${first ? 'min-[901px]:border-l-0' : 'min-[901px]:border-r-0'}`}><YearHalf first={first} days={details.days} best={best?.date} whole={whole} /></div>
            <div className="mt-1.5 grid grid-cols-6 text-center text-[13px] leading-tight">
              {months.slice(first, first + 6).map((n, i) => (
                <span key={i}><b className={`block text-[15px] tabular-nums ${n > 0 && n === most ? 'text-[#ffd34d]' : n ? '' : 'text-[#c9a987]'}`}>{n || '\u2013'}</b><span className="text-[#f0d8ac]">{MONTH_LETTERS[first + i]}</span></span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[14px] leading-snug text-[#f0d8ac]">{T.landscapeText} {T.landscapeMonths}</p>
      <p className="mt-2.5 flex flex-wrap gap-x-[18px] gap-y-1.5 text-[14px]">
        {([[BEST, T.bestDay], whole && [FRESH, T.newDay], [PLAIN, T.plainDay]] as const).map((x) => x && <span key={x[1]} className="inline-flex items-center gap-2"><BirdKey color={x[0]} />{x[1]}</span>)}
      </p>
    </>
  );
}

function Moment({ src, level, title, text, more, frame = WOOD_FRAME }: { src: string | undefined; level?: RarityLevel; title: string; text: string; more: string; frame?: string }) {
  return (
    <li className="pk-wood pk-moment">
      <MarkedPhoto level={level} src={src} frame={frame} />
      <span className="min-w-0">
        <span className="pk-font block text-[17px] leading-tight text-[#ffd34d]">{title}</span>
        <b className="mt-1 block text-[16px] leading-tight">{text}<RarityText level={level} /></b>
        <span className="mt-1 block text-[14px] leading-snug text-[#f0d8ac]">{more}</span>
      </span>
    </li>
  );
}

const SEASON_COLORS: Record<SeasonId, string> = { talv: '#bfe3f2', kevad: '#a5e07a', suvi: '#ffd34d', sygis: '#f0a052' };
function Seasons({ details, whole }: { details: YearDetails; whole: boolean }) {
  const avatars = useAvatars();
  const seasons = SEASON_IDS.map((id) => details.seasons.find((s) => s.id === id)).filter((s) => !!s);
  if (seasons.length === 0) return null;
  return (
    <section>
      <h2 className="pk-font mt-[30px] text-[24px]">{T.seasons}</h2>
      <ul className="mt-3.5 grid grid-cols-2 gap-[11px] min-[901px]:grid-cols-4">
        {seasons.map((s) => (
          <li key={s.id} className="pk-wood overflow-hidden">
            <SeasonStrip id={s.id} />
            <div className="px-[13px] pb-3.5 pt-3">
              <h3 className="pk-font text-[20px] leading-tight" style={{ color: SEASON_COLORS[s.id] }}>{T.seasonNames[s.id]}</h3>
              <p className="mt-1 text-[20px] font-bold leading-tight">{speciesText(s.species)}</p>
              <p className="mt-1 text-[13px] leading-snug text-[#f0d8ac]">{seasonDays(s.days, whole ? s.fresh : 0)}</p>
              {s.bird && (
                <>
                  <div className="mt-4 px-2"><BirdPhoto src={avatars[s.bird]} frame={SEASON_COLORS[s.id]} /></div>
                  <p className="mt-4 hyphens-auto break-words text-[14px] font-bold leading-tight">{s.bird}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-[#f0d8ac]">{whole && s.birdFresh && s.birdDays === 1 ? T.firstEver : seenOnDaysText(s.birdDays)}</p>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Card = { name: string; lines: readonly ReactNode[] };
/** Bird cards: six, the rest after a tap. */
function Cards({ title, text, items, dark = false }: { title: string; text: string; items: readonly Card[]; dark?: boolean }) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="pk-font mt-[30px] text-[24px]">{title} <span className="font-sans tabular-nums text-[#ffd34d]">{items.length}</span></h2>
      <p className="mt-1.5 text-[15px] leading-snug text-[#cfe0d3]">{text}</p>
      <ul className="pk-photos">
        {(all ? items : items.slice(0, FEW)).map(({ name, lines }) => (
          <li key={name} className={`pk-wood pk-card ${dark ? 'pk-card-dark' : ''}`}>
            <MarkedPhoto level={levelOf(name)} src={avatars[name]} frame={dark ? DARK_FRAME : WOOD_FRAME} />
            <span className="mt-[18px] hyphens-auto break-words text-[15px] font-bold leading-tight">{name}<RarityText level={levelOf(name)} /></span>
            {lines.map((line, i) => line && <span key={i} className="mt-1 text-[13px] leading-snug text-[#f0d8ac]">{line}</span>)}
          </li>
        ))}
      </ul>
      {items.length > FEW && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="pk-dark mt-3 h-[46px] w-full text-[15px]">{all ? T.showLess : showAllText(items.length)}</button>
      )}
    </section>
  );
}

function Story({ data, story, counts }: { data: PesakastData; story: YearStory; counts: readonly RarityCount[] | undefined }) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const { best, bird, year } = story;
  const asks = !isReading(data); // the numbers still grow while the history is being read
  const { data: details, isLoadingError, refetch } = useQuery({
    queryKey: ['pesakast-year', loadElurikkusObserver(), data.updatedAt, data.records, year], queryFn: () => fetchYear(year), enabled: asks, staleTime: 60 * 60_000, retry: 1,
  });
  const whole = isWhole(data);
  const over = year < data.year;
  const today = todayIso();
  // The device can still be in the old year when Estonia is in the new one.
  const end = today < `${year}-01-01` ? `${year}-01-01` : over || today > `${year}-12-31` ? `${year}-12-31` : today;
  const species = achievement(data, 'aastaliigid', year).value;
  const days = achievement(data, 'aastapaevad', year).value;
  const fresh = whole ? story.fresh : [];
  const counties = data.counties.filter((c) => c.period === year).length;
  const rarest = details && counts ? rarestFirst(details.rare, counts)[0] : undefined;
  const observers = counts?.find((c) => c.name === rarest?.name)?.observers;
  const flock = details?.flock;
  const races = !!details && whole && details.before.length > 0 && details.race.length > 0;
  const moments = (
    <ul className="grid gap-3">
      {best && <Moment src={best.bird ? avatars[best.bird] : undefined} title={T.bestDay} text={bestDayText(best.species)} more={dayWhere(best)} />}
      {bird && <Moment src={avatars[bird.name]} title={T.yearBird} text={bird.name} more={seenOnDaysText(bird.days)} />}
      {rarest && observers !== undefined && <Moment src={avatars[rarest.name]} level={levelOf(rarest.name)} frame={LEVEL_COLORS[3]} title={T.rarestOfYear} text={rarest.name} more={`${placeDate(rarest.date, rarest.county ?? null)}. ${observersSaw(observers)}`} />}
      {flock && <Moment src={avatars[flock.name]} title={T.flockOfYear} text={amount(flock.n, 'parv')} more={`${flock.name}, ${placeDate(flock.date, flock.county)}`} />}
    </ul>
  );
  return (
    <>
      <section className="pk-wood mt-3.5 px-[13px] py-[18px] min-[901px]:px-6">
        <h2 className="pk-font text-[24px] leading-tight text-[#ffd34d]">{T.birdYear}</h2>
        <Numbers className="mt-3.5" items={[[species, unitText(species, 'liigid')], [days, unitText(days, 'paevad')], fresh.length > 0 && [fresh.length, newSpeciesUnit(fresh.length)], counties > 0 && [counties, unitText(counties, 'ringreis')]]} />
        {details ? <Landscape story={story} details={details} whole={whole} /> : (
          <>
            {asks && <ListNote failed={isLoadingError} loading={T.hubReading} problem={T.hubFailed} onRetry={() => { void refetch(); }} />}
            {(!asks || isLoadingError) && <Months months={story.months} />}
            {(!asks || isLoadingError) && species > 0 && <p className="mt-3 text-[14px] text-[#f0d8ac]">{monthsText(story.months)}</p>}
          </>
        )}
      </section>
      {races ? (
        <div className="mt-3 grid gap-3 min-[901px]:grid-cols-[minmax(0,1fr)_400px]">
          <YearRace year={year} points={details.race} before={details.before} end={end} over={over} />
          {moments}
        </div>
      ) : <div className="mt-3 min-[901px]:[&>ul]:grid-cols-2">{moments}</div>}
      {details && <Seasons details={details} whole={whole} />}
      <Cards title={T.firstEver} text={T.firstEverText} items={fresh.map((f) => {
        const number = details?.numbers[f.name];
        return { name: f.name, lines: [number && <b className="text-[#ffd34d]">{lifeNumberText(number)}</b>, dateText(f.date)] };
      })} />
      {details && whole && (
        <Cards dark title={missedTitle(over)} text={missedText(year, over, daysLeft(today))} items={details.missed.map((m) => ({ name: m.name, lines: [yearDaysText(year - 1, m.days)] }))} />
      )}
    </>
  );
}

type YearViewProps = { data: PesakastData; year: number; counts: readonly RarityCount[] | undefined; onOpen: (a: Achievement) => void };

export function YearView({ data, year, counts, onOpen }: YearViewProps) {
  const story = data.years.find((y) => y.year === year);
  const items = YEAR_IDS.map((id) => achievement(data, id, year));
  const got = items.reduce((n, a) => n + a.shown, 0);
  const all = items.reduce((n, a) => n + a.levels.length, 0);
  return (
    <>
      {story ? <Story key={year} data={data} story={story} counts={counts} /> : data.years.length > 0 && <p className="mt-3.5 text-center text-[15px]">{T.noYear}</p>}
      <section>
        <div className="mb-2.5 mt-[30px] flex items-baseline justify-between gap-3">
          <h2 className="pk-font text-[24px]">{T.yearly}</h2>
          <span className="text-[14px] text-[#cfe0d3]">{levelsText(got, all)}</span>
        </div>
        <div className="grid gap-2.5 min-[720px]:grid-cols-2">
          {items.map((a) => <AchievementRow key={a.id} a={a} title={plainName(a.id)} over={year < data.year} onOpen={onOpen} />)}
        </div>
      </section>
    </>
  );
}
