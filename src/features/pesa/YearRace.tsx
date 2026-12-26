// src/features/pesa/YearRace.tsx
// P218n: the number of species day by day against the year before.
import { dayOfYear, raceOf, type RacePoint } from './yearMath';
import { leadText, MONTH_LETTERS, mostText, raceTitle, raceText, T } from './pesakastTexts';

const GOLD = '#ffd34d';
const GREY = '#a9b6bd';
const place = (iso: string) => (dayOfYear(iso) / 365) * 100;

/** Steps: the number stays until the next new species. */
function steps(points: readonly RacePoint[], end: string, height: (n: number) => number): string {
  const last = end.slice(5);
  const used = points.filter((p) => p.date.slice(5) <= last);
  return `M0 100${used.map((p) => `H${place(p.date).toFixed(2)}V${height(p.n).toFixed(2)}`).join('')}H${place(end).toFixed(2)}`;
}

type YearRaceProps = { year: number; points: readonly RacePoint[]; before: readonly RacePoint[]; end: string; over: boolean };

export function YearRace({ year, points, before, end, over }: YearRaceProps) {
  const race = raceOf(points, before, end);
  const total = before[before.length - 1]?.n ?? 0;
  const top = Math.max(10, race.now, total) * 1.06;
  const height = (n: number) => 100 - (n / top) * 100;
  const step = top > 160 ? 100 : top > 60 ? 50 : top > 25 ? 20 : 5;
  const grid = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  // Near the right edge the two numbers would cover each other.
  const close = place(end) > 85 && Math.abs(height(race.now) - height(total)) < 11;
  const shift = close ? (race.now >= total ? -9 : 9) : 0;
  return (
    <section className="pk-wood flex flex-col px-[13px] pb-4 pt-[18px] min-[901px]:px-5">
      <h2 className="pk-font text-[22px] leading-tight text-[#ffd34d]">{T.race}</h2>
      <p className="mt-2 text-[18px] font-bold leading-tight">{raceTitle(race, year, over)}</p>
      <p className="mt-1 text-[14px] leading-snug text-[#f0d8ac]">{raceText(race, year, over)}</p>
      <div aria-hidden="true" className="mt-3.5 flex min-h-[210px] flex-1 flex-col rounded-lg bg-[#3d2514] pb-2 pl-9 pr-11 pt-3 text-[12px] text-[#f0d8ac] min-[901px]:min-h-[300px]">
        <div className="relative flex-1">
          {grid.map((n) => (
            <span key={n} className="absolute inset-x-0 h-px bg-[#5b3a21]" style={{ top: `${height(n)}%` }}><span className="absolute -left-8 w-6 -translate-y-1/2 text-right tabular-nums">{n}</span></span>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" fill="none">
            <path d={steps(before, `${year - 1}-12-31`, height)} stroke={GREY} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            <path d={steps(points, end, height)} stroke={GOLD} strokeWidth="3.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <b className="absolute left-full ml-2 -translate-y-1/2 text-[16px] tabular-nums text-[#d5dee5]" style={{ top: `${height(total) - (close ? shift / 2 : 0)}%` }}>{total}</b>
          <b className="absolute ml-2 -translate-y-1/2 text-[16px] tabular-nums text-[#ffd34d]" style={{ left: `${close ? 100 : place(end)}%`, top: `${height(race.now) + shift / 2}%` }}>{race.now}</b>
        </div>
        <div className="mt-2 grid grid-cols-12 text-center">{MONTH_LETTERS.map((letter, i) => <span key={i}>{letter}</span>)}</div>
      </div>
      <p className="mt-2.5 flex gap-[18px] text-[14px]">
        {([[GOLD, year], [GREY, year - 1]] as const).map(([color, y]) => <span key={y} className="inline-flex items-center gap-2"><span className="h-1 w-[18px]" style={{ background: color }} aria-hidden="true" />{y}</span>)}
      </p>
      {(race.lead || race.most) && (
        <p className="mt-2.5 text-[14px] leading-normal text-[#f0d8ac]">{[race.lead && leadText(race.lead), race.most && mostText(race.most)].filter(Boolean).join(' ')}</p>
      )}
    </section>
  );
}
