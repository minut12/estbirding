// src/features/pesa/YearScene.tsx
// P218n: the pixel landscape of a year. Every day with sightings is a bird on a post, a higher post means more species.
// Everything is drawn from the numbers; the same year always looks the same.
import { useMemo } from 'react';
import type { SeasonId, YearDays } from './pesakastData';
import { dayOfYear, MONTH_STARTS } from './yearMath';

/** A colour and what is painted with it, in order. */
type Paint = [fill: string, d: string];

const SKY = ['#7f98ad', '#89a3b5', '#8fb0b8', '#86bcc4', '#7cc3d3', '#78c6dd', '#78c6dd', '#7dc0d2', '#8fb0b8', '#9aa7a4', '#8896a0', '#74899f'];
const GRASS = ['#e8eff2', '#e8eff2', '#a7a678', '#7fae5a', '#57a04a', '#3f8f45', '#4a9443', '#6f9a3f', '#a8923a', '#b8752f', '#8a6a4c', '#e8eff2'];
const SOIL = ['#c3d2da', '#c3d2da', '#86845a', '#5f8f43', '#3f8038', '#2f7037', '#377536', '#557c30', '#85722b', '#935a22', '#6a5039', '#c3d2da'];
const LEAVES: Record<number, string> = { 3: '#a5cf6a', 4: '#7cc257', 5: '#56a848', 6: '#56a848', 7: '#6fa843', 8: '#d9b13a', 9: '#d9722b' };
const isWinter = (month: number) => month === 11 || month < 2;

export const BEST = '#ffd34d';
export const FRESH = '#7fe6cd';
export const PLAIN = '#fff7e0';
const POST = '#4a2f1b';

const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
function randomFrom(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

const SPRUCE = [[2, 5], [4, 4], [6, 5], [8, 3], [10, 4], [12, 2], [14, 2], [16, 1], [18, 0]] as const;
/** A spruce or a birch as it looks in that month; g = the ground. */
function tree(x: number, g: number, month: number, spruce: boolean): Paint[] {
  if (spruce) {
    const out: Paint[] = [[POST, box(x, g - 3, 1, 3)], [isWinter(month) ? '#3b6a62' : '#24564a', SPRUCE.map(([y, w]) => box(x - w, g - y - 2, 2 * w + 1, 2)).join('')]];
    if (isWinter(month)) out.push(['#ffffff', [[6, 5], [10, 4], [14, 2]].map(([y, w]) => box(x - w, g - y - 3, w + 1, 1)).join('')]);
    return out;
  }
  const leaves = LEAVES[month];
  return [
    ['#e6e2d6', box(x, g - 12, 2, 12)], ['#4a4a44', box(x, g - 5, 1, 1) + box(x + 1, g - 9, 1, 1)],
    leaves ? [leaves, box(x - 4, g - 14, 10, 5) + box(x - 3, g - 17, 8, 3) + box(x - 1, g - 19, 4, 2)]
      : ['#b9b4a4', box(x - 3, g - 14, 1, 3) + box(x - 2, g - 12, 2, 1) + box(x + 3, g - 15, 1, 3) + box(x + 2, g - 13, 1, 1) + box(x, g - 16, 1, 4)],
  ];
}

/** An 8 x 6 bird; it looks left when flipped. */
function bird(x: number, y: number, color: string, flipped = false): Paint[] {
  const at = (i: number, j: number, w = 1) => box(x + (flipped ? 8 - i - w : i), y + j, w, 1);
  return [
    [color, at(4, 0, 2) + at(4, 1) + at(2, 2, 4) + at(2, 3, 4) + at(2, 4, 4) + at(3, 5, 2)],
    ['#5a4a3c', at(0, 2) + at(0, 3, 2) + at(1, 4)], ['#0f0905', at(5, 1)], ['#e07a1f', at(6, 1)],
  ];
}

const W = 340;
const H = 120;
const GROUND = H - 20;

function paintHalf(first: 0 | 6, days: YearDays, best: string | undefined, whole: boolean): Paint[] {
  const start = MONTH_STARTS[first];
  const x = (day: number) => Math.round(((day - start) / (MONTH_STARTS[first + 6] - start)) * W);
  const random = randomFrom(11 + first);
  const int = (from: number, to: number) => from + Math.floor(random() * Math.max(1, to - from));
  const out: Paint[] = [];
  const mine = days.filter((d) => Math.floor((Number(d.date.slice(5, 7)) - 1) / 6) === first / 6);
  const taken = mine.map((d) => x(dayOfYear(d.date)));
  const months = [0, 1, 2, 3, 4, 5].map((i) => ({ month: first + i, from: x(MONTH_STARTS[first + i]), to: x(MONTH_STARTS[first + i + 1]) }));
  for (const { month, from, to } of months) {
    out.push([SKY[month], box(from, 0, to - from, H)]);
    let hills = '';
    for (let at = from; at < to;) {
      const w = Math.min(int(4, 9), to - at);
      const h = int(9, 17);
      hills += box(at, GROUND - h, w, h);
      at += w;
    }
    out.push([`${SOIL[month]}8c`, hills]);
  }
  if (first === 6) out.push(['#ffe27a', box(24, 10, 14, 14)]);
  for (const { month, from, to } of months) {
    out.push([GRASS[month], box(from, GROUND, to - from, 20)]);
    let marks = box(from, GROUND + 10, to - from, 10);
    for (let i = 0; i < 11; i += 1) marks += box(int(from, to - 2), GROUND + int(1, 9), 2, 1);
    out.push([SOIL[month], marks]);
    for (let tries = 0, trees = 0; tries < 60 && trees < 3; tries += 1) {
      const at = int(from + 6, to - 6);
      if (taken.some((q) => Math.abs(q - at) <= 8)) continue;
      out.push(...tree(at, GROUND + 1, month, random() < 0.5));
      taken.push(at);
      trees += 1;
    }
    if (isWinter(month)) out.push(['#ffffff', Array.from({ length: 18 }, () => box(int(from, to), int(4, GROUND - 6), 1, 1)).join('')]);
  }
  const most = Math.max(1, ...days.map((d) => d.n));
  // The best day last, so no other bird covers it.
  [...mine].sort((a, b) => Number(a.date === best) - Number(b.date === best)).forEach((d, i) => {
    const at = Math.min(W - 5, Math.max(4, x(dayOfYear(d.date)) + 1));
    const height = 8 + Math.round((d.n / most) * (GROUND - 34));
    const top = GROUND + 2 - height;
    const isBest = d.date === best;
    out.push([POST, box(at, top, 2, height) + box(at - 1, top - 1, 4, 1)], ...bird(at - 3, top - 7, isBest ? BEST : whole && d.fresh > 0 ? FRESH : PLAIN, i % 2 === 1));
    if (isBest) out.push([BEST, box(at - 2, top - 10, 7, 2) + box(at - 2, top - 12, 1, 2) + box(at + 1, top - 12, 1, 2) + box(at + 4, top - 12, 1, 2)]);
  });
  return out;
}

const Paints = ({ paints }: { paints: readonly Paint[] }) => <>{paints.map(([fill, d], i) => <path key={i} fill={fill} d={d} />)}</>;

/** Half a year: 0 = January to June, 6 = July to December. */
export function YearHalf({ first, days, best, whole }: { first: 0 | 6; days: YearDays; best: string | undefined; whole: boolean }) {
  const paints = useMemo(() => paintHalf(first, days, best, whole), [first, days, best, whole]);
  return <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" shapeRendering="crispEdges" className="block w-full"><Paints paints={paints} /></svg>;
}

export function BirdKey({ color }: { color: string }) {
  return <svg viewBox="0 0 8 6" width="24" height="18" aria-hidden="true" shapeRendering="crispEdges" className="shrink-0"><Paints paints={bird(0, 0, color)} /></svg>;
}

const SEASON_MONTH: Record<SeasonId, number> = { talv: 0, kevad: 4, suvi: 6, sygis: 9 };
/** The strip of trees above a season. */
export function SeasonStrip({ id }: { id: SeasonId }) {
  const month = SEASON_MONTH[id];
  return (
    <svg viewBox="0 0 190 34" aria-hidden="true" shapeRendering="crispEdges" className="block w-full">
      <path fill={SKY[month]} d={box(0, 0, 190, 34)} /><path fill={GRASS[month]} d={box(0, 29, 190, 5)} />
      <Paints paints={[8, 22, 35, 150, 164, 179].flatMap((x, i) => tree(x, 30, month, i % 3 !== 1))} />
    </svg>
  );
}
