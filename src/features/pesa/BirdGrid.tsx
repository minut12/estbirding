// src/features/pesa/BirdGrid.tsx
// P218i: the photos inside a sheet: six species, the rest after a tap.
import { useMemo, useState } from 'react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { loadSpeciesMeta, type SpeciesMetaMap } from '@/lib/speciesMeta';
import { normalizeSpeciesName } from '@/lib/textNormalize';
import { showAllText, T } from './pesakastTexts';
import { BirdPhoto, RARITY_MARKS, RarityMark, type RarityMarkLevel } from './PesakastArt';

const FEW = 6;
const LEVELS = Object.keys(RARITY_MARKS) as RarityMarkLevel[];

/** The rarity level the maps show for a species; none for a common one. The whole list is read once per grid. */
function useRarityLevels(): (name: string) => RarityMarkLevel | undefined {
  const meta = useMemo((): SpeciesMetaMap => {
    try { return loadSpeciesMeta(); } catch { return {}; } // it also writes, which fails when the storage is full
  }, []);
  return (name) => LEVELS.find((level) => level === meta[normalizeSpeciesName(name)]?.rarityLevel);
}

/** In place of a species list that is on its way or did not load. */
export function ListNote({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <p role="status" className="mt-4 flex min-h-11 flex-wrap items-center gap-3 text-[15px]">
      {failed ? T.speciesFailed : T.speciesLoading}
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
  const levels = explain ? LEVELS.filter((level) => birds.some((b) => b.level === level)) : [];
  return (
    <section>
      <h3 className="pk-font mt-5 text-[19px]" style={{ color: tone }}>{title} <span className="text-[#ffd34d]">{names.length}</span></h3>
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
          <li key={name}><span className="relative block"><BirdPhoto src={avatars[name]} frame={frame} />{level && <RarityMark level={level} className="absolute -right-2 -top-2.5" />}</span><span className="mt-3 block hyphens-auto text-[13px] font-bold leading-tight">{name}{level && <span className="sr-only">, {T.rarityLevel[level]}</span>}</span></li>
        ))}
      </ul>
      {names.length > FEW && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="pk-dark mt-4 h-[46px] w-full text-[15px]">{all ? T.showLess : showAllText(names.length)}</button>}
    </section>
  );
}
