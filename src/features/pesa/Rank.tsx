// src/features/pesa/Rank.tsx
// P218q: the title on top of Pesakast, the big numbers beside it, and the sheet with all titles.
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronRight, X } from 'lucide-react';
import { achievement, RANKS, rankOf, totals, type AchievementId, type PesakastData } from './pesakastData';
import { Bar, Hat, Picture } from './PesakastArt';
import { levelsLeftText, levelsText, num, RANK_NAMES, statText, T, toRankText } from './pesakastTexts';

const STATS: readonly AchievementId[] = ['liigid', 'isendid', 'paevad', 'haruldused'];

export function RankCard({ data, onOpen }: { data: PesakastData; onOpen: () => void }) {
  const { got, all } = totals(data);
  const rank = rankOf(got);
  const next = RANKS[rank + 1];
  // An older server does not count birds yet.
  const stats = STATS.map((id) => achievement(data, id)).filter((a) => a.levels.length > 0);
  return (
    <div className="mt-3.5 grid gap-2.5 min-[901px]:grid-cols-2 min-[901px]:items-stretch">
      <button type="button" onClick={onOpen} className="pk-wood pk-hero flex w-full items-center gap-4 px-3.5 py-4 text-left">
        <Hat rank={rank} size={64} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2 text-[13px] text-[#f0d8ac]">{T.yourTitle}<ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" /></span>
          <span className="pk-font block break-words text-[23px] leading-tight text-[#ffd34d] min-[360px]:text-[27px]">{RANK_NAMES[rank]}</span>
          <span className="mt-2 flex"><Bar got={got} all={all} className="bg-[#1c110a]" /></span>
          <span className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[13px]"><b className="tabular-nums">{levelsText(got, all)}</b><span className="text-[#f0d8ac]">{next === undefined ? T.titleTop : toRankText(rank + 1, next - got)}</span></span>
        </span>
      </button>
      <ul className="grid grid-cols-2 gap-2">
        {stats.map((a) => (
          <li key={a.id} className="flex min-w-0 items-center gap-2.5 rounded-lg bg-[#24483b] px-2.5 py-2.5">
            <Picture name={a.id} size={36} />
            <span className="min-w-0"><b className={`block leading-tight tabular-nums text-[#ffd34d] min-[901px]:text-[21px] ${a.value < 10_000_000 ? 'text-[18px] min-[360px]:text-[21px]' : 'text-[12px] min-[360px]:text-[16px]'}`}>{num(a.value)}</b><span className="block hyphens-auto break-words text-[12px] leading-tight min-[360px]:text-[13px]">{statText(a.value, a.id)}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RankSheet({ data }: { data: PesakastData }) {
  const { got } = totals(data);
  const rank = rankOf(got);
  return (
    <>
      <div className="pk-sheet-head flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-[21px] font-bold leading-tight text-[#ffd34d]">{T.yourTitle}</Dialog.Title>
          <Dialog.Description className="mt-1 text-[15px] leading-snug">{T.titleText}</Dialog.Description>
        </div>
        <Dialog.Close aria-label={T.close} className="-mr-1.5 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#3d2514]"><X className="h-5 w-5" aria-hidden="true" /></Dialog.Close>
      </div>
      <ol reversed className="mt-4 grid gap-1.5">
        {RANKS.map((need, i) => (
          <li key={need} aria-current={i === rank || undefined} className={`flex items-center gap-4 rounded-lg px-2.5 py-2.5 ${i === rank ? 'bg-[#24483b] shadow-[0_0_0_2px_#ffd34d]' : ''}`}>
            <Hat rank={i} size={52} locked={i > rank} />
            <span className="min-w-0 flex-1">
              <span className={`pk-font block break-words text-[20px] leading-tight ${i === rank ? 'text-[#ffd34d]' : i > rank ? 'text-[#c9a987]' : ''}`}>{RANK_NAMES[i]}</span>
              <span className="mt-0.5 block text-[14px] text-[#f0d8ac]">{i === rank ? T.titleHere : i < rank ? T.titleGot : levelsLeftText(need - got)}</span>
            </span>
            <b className="tabular-nums">{need}</b>
          </li>
        )).reverse()}
      </ol>
      <p className="mt-4 rounded-lg bg-[#24483b] px-4 py-3.5 text-[15px] leading-snug">{T.titleYear}</p>
    </>
  );
}
