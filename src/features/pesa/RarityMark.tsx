// src/features/pesa/RarityMark.tsx
// P218k/P218l: the rarity levels of the maps on the bird photos of Pesakast, with the same letters and colours.
import { useMemo } from 'react';
import { loadSpeciesMeta, type SpeciesMetaMap } from '@/lib/speciesMeta';
import { normalizeSpeciesName } from '@/lib/textNormalize';
import { cn } from '@/lib/utils';
import { BirdPhoto } from './PesakastArt';
import { T } from './pesakastTexts';

const MARKS = { rare: 'R', super: 'SR', mega: 'MR' } as const;
export type RarityLevel = keyof typeof MARKS;
const LEVELS = Object.keys(MARKS) as RarityLevel[];

/** The rarity level the maps show for a species; none for a common one. The whole list is read once per place. */
export function useRarityLevels(): (name: string) => RarityLevel | undefined {
  const meta = useMemo((): SpeciesMetaMap => {
    try { return loadSpeciesMeta(); } catch { return {}; } // it also writes, which fails when the storage is full
  }, []);
  return (name) => LEVELS.find((level) => level === meta[normalizeSpeciesName(name)]?.rarityLevel);
}

/** The levels in use, from rare to mega, for the explanation. */
export const levelsIn = (used: readonly (RarityLevel | undefined)[]) => LEVELS.filter((level) => used.includes(level));

export function RarityMark({ level, className }: { level: RarityLevel; className?: string }) {
  return <span aria-hidden="true" className={cn('pk-rarity', `pk-rarity-${level}`, className)}>{MARKS[level]}</span>;
}

/** A bird photo with the mark on its corner. RarityText next to the name says the same to screen readers. */
export function MarkedPhoto({ level, ...photo }: { level: RarityLevel | undefined; src: string | undefined; frame: string; onError?: () => void }) {
  return (
    <span className="relative block">
      <BirdPhoto {...photo} />
      {level && <RarityMark level={level} className="absolute -right-2 -top-2.5" />}
    </span>
  );
}
export const RarityText = ({ level }: { level: RarityLevel | undefined }) => (level ? <span className="sr-only">, {T.rarityLevel[level]}</span> : null);
