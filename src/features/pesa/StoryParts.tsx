// src/features/pesa/StoryParts.tsx
// P218m/P218o: the pieces the stories of the sheets are made of: titles, bars, lists, one big bird and a line of birds.
import type { CSSProperties, ReactNode } from 'react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { achievement, firstYear, type Achievement, type AchievementId, type PesakastData } from './pesakastData';
import { BirdPhoto } from './PesakastArt';
import { mostInYearText, num, T } from './pesakastTexts';
import { useBigPhoto } from './Rarities';
import { MarkedPhoto, RarityText, useRarityLevels } from './RarityMark';

export const GOLD = '#ffd34d';
export const GREEN = '#57b277';

export function Title({ children, more }: { children: ReactNode; more?: string }) {
  return <h3 className="pk-font mt-6 text-[19px]">{children}{more && <span className="font-sans tabular-nums text-[#ffd34d]"> {more}</span>}</h3>;
}
export const Sub = ({ children }: { children: ReactNode }) => <p className="mt-1 text-[14px] leading-snug text-[#f0d8ac]">{children}</p>;

/** The number still missing for the next level, when there is one. A claimed level stays, so the next one comes after it. */
export function toNext(a: Achievement): readonly [number, string] | null {
  const need = a.levels.find((n, i) => n > a.value && i >= a.shown);
  return need ? [need - a.value, T.toNext] : null;
}

export type BarItem = { key: string; n: number; label: readonly string[] };
const MOST_WIDE = 12;
/** Many years: thin bars, a year under every fifth one, and the biggest number in words. */
function LongBars({ items, height }: { items: readonly BarItem[]; height: number }) {
  const best = items.reduce((a, b) => (b.n > a.n ? b : a));
  return (
    <div className="mt-3.5 rounded-lg bg-[#3d2514] px-3 pb-2.5 pt-3.5">
      <p className="mb-3 text-[14px] text-[#ffd34d]">{mostInYearText(best.key, best.n)}</p>
      <ul className="flex items-end gap-0.5">
        {items.map(({ key, n }) => (
          <li key={key} title={`${key}: ${num(n)}`} className="flex min-w-0 flex-1 flex-col items-center">
            <span aria-hidden="true" className="w-full shadow-[0_0_0_1px_#0f0905]" style={{ height: Math.max(2, (n / Math.max(1, best.n)) * height), background: key === best.key ? GOLD : GREEN }} />
            <span aria-hidden="true" className="mt-1.5 h-4 whitespace-nowrap text-[11px] leading-none text-[#f0d8ac]">{Number(key) % 5 === 0 ? key : ''}</span>
            <span className="sr-only">{key}: {num(n)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Bars({ items, height }: { items: readonly BarItem[]; height: number }) {
  if (items.length > MOST_WIDE) return <LongBars items={items} height={height} />;
  const most = Math.max(1, ...items.map((x) => x.n));
  // The numbers get smaller, then stand upright, when they do not fit side by side on a small phone.
  const long = Math.max(...items.map((x) => num(x.n).length));
  const slot = 266 / items.length;
  const size = long * 8.2 <= slot ? 'text-[14px]' : long * 6.2 <= slot ? 'text-[11px]' : 'text-[11px] rotate-180 [writing-mode:vertical-rl]';
  return (
    <ul className="mt-3.5 flex items-end gap-1.5 rounded-lg bg-[#3d2514] px-2.5 pb-2.5 pt-3.5">
      {items.map(({ key, n, label }) => (
        <li key={key} className="flex min-w-0 flex-1 flex-col-reverse items-center text-center">
          <span className="mt-2 text-[12px] leading-tight text-[#f0d8ac]">{label.map((line) => <span key={line} className="block">{line} </span>)}</span>
          <span aria-hidden="true" className="pk-month mt-1 !max-w-[44px]" style={{ height: Math.max(5, (n / most) * height), background: n === most ? GOLD : GREEN }} />
          <b className={`${size} whitespace-nowrap tabular-nums ${n === most ? 'text-[#ffd34d]' : ''}`}>{num(n)}</b>
        </li>
      ))}
    </ul>
  );
}

export function Ranked({ items }: { items: readonly { name: string; more: string; n: number }[] }) {
  const most = Math.max(1, ...items.map((x) => x.n));
  return (
    <ul className="mt-3.5 rounded-lg bg-[#3d2514] px-3.5 py-1">
      {items.map(({ name, more, n }) => (
        <li key={name} className="border-t border-[#5b3a21] py-2.5 first:border-t-0">
          <span className="flex justify-between gap-3 text-[15px] font-bold"><span>{name}</span><span className="tabular-nums text-[#ffd34d]">{num(n)}</span></span>
          <span aria-hidden="true" className="mt-1.5 block h-2 bg-[#1c110a]"><span className="block h-2" style={{ width: `${(n / most) * 100}%`, background: n === most ? GOLD : GREEN }} /></span>
          {more && <span className="mt-1.5 block text-[13px] text-[#f0d8ac]">{more}</span>}
        </li>
      ))}
    </ul>
  );
}

export function Facts({ rows }: { rows: readonly (readonly [string, string])[] }) {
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
export function BigBird({ bird, title, head = bird, text, frame = GOLD }: { bird: string; title: string; head?: string; text: string; frame?: string }) {
  const { src, credit, onError } = useBigPhoto(bird);
  const level = useRarityLevels()(bird);
  return (
    <div className="mt-[18px] grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-5 rounded-lg bg-[#3d2514] p-[18px]">
      <MarkedPhoto level={level} src={src} frame={frame} onError={onError} />
      <div className="min-w-0">
        <p className="text-[14px] leading-snug text-[#f0d8ac]">{title}</p>
        <p className="mt-0.5 hyphens-auto break-words text-[20px] font-bold leading-tight">{head}<RarityText level={level} /></p>
        <p className="mt-1.5 text-[14px] leading-snug text-[#f0d8ac]">{text}</p>
        {credit && <p className="mt-1.5 text-[12px] leading-snug text-[#f0d8ac]">{T.photo} {credit}</p>}
      </div>
    </div>
  );
}

export type Step = { key: string; label: string; color: string; bird: string | null; name: string; text: string };
/** Birds one after another on a line. bird null = the one that is still to come. */
export function Path({ steps }: { steps: readonly Step[] }) {
  const avatars = useAvatars();
  return (
    <ol className="mt-3">
      {steps.map(({ key, label, color, bird, name, text }) => (
        <li key={key} className="pk-step">
          <span className={`pk-step-n ${bird ? '' : 'text-[#f0d8ac]'}`} style={{ background: color, fontSize: label.length > 4 ? 15 : undefined }}>{label}</span>
          {bird
            ? <BirdPhoto src={avatars[bird]} frame={color} />
            : <span aria-hidden="true" className="pk-photo pk-font text-[30px] text-[#7b6148]" style={{ '--frame': '#7b6148' } as CSSProperties}>?</span>}
          <span className="min-w-0"><b className="block hyphens-auto break-words text-[16px] leading-tight">{name}</b><span className="mt-0.5 block text-[14px] leading-snug text-[#f0d8ac]">{text}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** One achievement in every year of the career. */
export function ByYear({ data, id, title = T.byYear, height = 90 }: { data: PesakastData; id: AchievementId; title?: string; height?: number }) {
  const first = firstYear(data);
  const years = Array.from({ length: data.year - first + 1 }, (_, i) => first + i);
  if (years.length < 2) return null;
  return <><Title>{title}</Title><Bars height={height} items={years.map((y) => ({ key: String(y), n: achievement(data, id, y).value, label: [String(y)] }))} /></>;
}
