// src/features/pesa/AchievementRow.tsx
// P218h: one achievement as a wide row: how far it is, what the next level needs and the level bird.
import { type Achievement } from './pesakastData';
import { nextLevelText, num, T } from './pesakastTexts';
import { eggSprite, LevelBird, Picture, ringColor } from './PesakastArt';

type AchievementRowProps = { a: Achievement; title: string; over?: boolean; onOpen: (a: Achievement) => void };

export function AchievementRow({ a, title, over, onOpen }: AchievementRowProps) {
  const target = a.levels.find((need) => need > a.value) ?? a.levels[a.levels.length - 1] ?? 1;
  return (
    <button type="button" onClick={() => onOpen(a)} className="pk-wood pk-hero flex w-full items-center gap-3 px-3 py-3">
      <Picture name={a.waiting ? eggSprite(a.earned) : a.id} size={48} className={a.waiting ? 'pk-wob' : a.shown ? undefined : 'pk-unseen'} />
      <span className="min-w-0 flex-1 text-left">
        <span className="flex justify-between gap-2.5 text-[15px] font-bold"><span className="min-w-0 hyphens-auto break-words text-[14px] min-[360px]:text-[15px]">{title}</span><span className="tabular-nums text-[#ffe0a0]">{num(a.value)}/{num(target)}</span></span>
        <span className="mt-1.5 block h-3.5 rounded-[3px] bg-[#1c110a] p-[3px]" aria-hidden="true">
          <span className="block h-full" style={{ width: `${Math.min(100, (a.value / target) * 100)}%`, background: ringColor(Math.max(a.shown, a.earned)) }} />
        </span>
        <span className="mt-1.5 block text-[14px] text-[#f0d8ac]">{a.waiting ? T.eggWaiting : nextLevelText(a, over)}</span>
      </span>
      <LevelBird level={a.shown} size={32} className="m-1.5" />
    </button>
  );
}
