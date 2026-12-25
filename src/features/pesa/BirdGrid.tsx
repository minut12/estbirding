// src/features/pesa/BirdGrid.tsx
// P218i: the photos inside a sheet: six species, the rest after a tap.
import { useState } from 'react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { showAllText, T } from './pesakastTexts';
import { BirdPhoto } from './PesakastArt';

const FEW = 6;

/** In place of a species list that is on its way or did not load. */
export function ListNote({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <p role="status" className="mt-4 flex min-h-11 flex-wrap items-center gap-3 text-[15px]">
      {failed ? T.speciesFailed : T.speciesLoading}
      {failed && <button type="button" onClick={onRetry} className="pk-dark h-11 px-3.5">{T.retry}</button>}
    </p>
  );
}

type BirdGridProps = { title: string; text?: string; names: readonly string[]; frame: string; tone: string };

export function BirdGrid({ title, text, names, frame, tone }: BirdGridProps) {
  const avatars = useAvatars();
  const [all, setAll] = useState(false);
  if (names.length === 0) return null;
  return (
    <section>
      <h3 className="pk-font mt-5 text-[19px]" style={{ color: tone }}>{title} <span className="text-[#ffd34d]">{names.length}</span></h3>
      {text && <p className="mt-1 text-[14px] text-[#f0d8ac]">{text}</p>}
      <ul className="mt-4 grid grid-cols-3 gap-x-5 gap-y-4 px-2">
        {(all ? names : names.slice(0, FEW)).map((name) => (
          <li key={name}><BirdPhoto src={avatars[name]} frame={frame} /><span className="mt-3 block hyphens-auto text-[13px] font-bold leading-tight">{name}</span></li>
        ))}
      </ul>
      {names.length > FEW && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="pk-dark mt-4 h-[46px] w-full text-[15px]">{all ? T.showLess : showAllText(names.length)}</button>}
    </section>
  );
}
