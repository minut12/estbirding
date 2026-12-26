// src/features/pesa/BirdGrid.tsx
// P218i: the photos inside a sheet: six species, the rest after a tap.
import { useState } from 'react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { showAllText, T } from './pesakastTexts';
import { levelsIn, MarkedPhoto, RarityMark, RarityText, useRarityLevels } from './RarityMark';

const FEW = 6;

/** In place of a species list that is on its way or did not load. */
export function ListNote({ failed, onRetry, loading = T.speciesLoading, problem = T.speciesFailed }: { failed: boolean; onRetry: () => void; loading?: string; problem?: string }) {
  return (
    <p role="status" className="mt-4 flex min-h-11 flex-wrap items-center gap-3 text-[15px]">
      {failed ? problem : loading}
      {failed && <button type="button" onClick={onRetry} className="pk-dark h-11 px-3.5">{T.retry}</button>}
    </p>
  );
}

type BirdGridProps = { title: string; text?: string; names: readonly string[]; frame: string; tone: string; /** Explain the rarity marks above the photos. */ explain?: boolean };

export function BirdGrid({ title, text, names, frame, tone, explain = false }: BirdGridProps) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const [all, setAll] = useState(false);
  if (names.length === 0) return null;
  const birds = (all ? names : names.slice(0, FEW)).map((name) => ({ name, level: levelOf(name) }));
  const levels = explain ? levelsIn(birds.map((b) => b.level)) : [];
  return (
    <section>
      <h3 className="pk-font mt-5 text-[19px]" style={{ color: tone }}>{title} <span className="font-sans tabular-nums text-[#ffd34d]">{names.length}</span></h3>
      {text && <p className="mt-1 text-[14px] text-[#f0d8ac]">{text}</p>}
      {levels.length > 0 && (
        <ul aria-hidden="true" className="mt-3 grid gap-2.5 rounded-lg bg-[#3d2514] px-3.5 py-3 text-[14px]">
          {levels.map((level) => (
            <li key={level} className="flex items-center gap-3"><span className="grid w-9 place-items-center"><RarityMark level={level} /></span>{T.rarityLevel[level]}</li>
          ))}
        </ul>
      )}
      <ul className={`${levels.length > 0 ? 'mt-6' : 'mt-4'} grid grid-cols-3 gap-x-5 gap-y-5 px-2`}>
        {birds.map(({ name, level }) => (
          <li key={name}><MarkedPhoto level={level} src={avatars[name]} frame={frame} /><span className="mt-3 block hyphens-auto text-[13px] font-bold leading-tight">{name}<RarityText level={level} /></span></li>
        ))}
      </ul>
      {names.length > FEW && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="pk-dark mt-4 h-[46px] w-full text-[15px]">{all ? T.showLess : showAllText(names.length)}</button>}
    </section>
  );
}
