// src/features/pesa/PesakastArt.tsx
// P218d: the pixel pictures of Pesakast.
import type { CSSProperties } from 'react';
import { Bird } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AchievementId } from './pesakastData';
import './pesakast.css';

const SPRITES = [
  'liigid', 'vaatlused', 'paevad', 'yhelpaeval', 'maakonnas', 'ringreis', 'aastad', 'talv',
  'saared', 'parv', 'lemmik', 'rahnid', 'kakud', 'roov', 'hanelised', 'kahlajad',
  'rastad', 'kaitse', 'aastaliigid', 'aastapaevad', 'uued', 'mai', 'kuud', 'haruldused',
  'harulaastas', 'e1', 'e1x', 'e2', 'e2x', 'e3', 'e3x', 'e4',
  'e4x', 'nest', 'lock', 'shell', 'kanalised', 'putid', 'kajakad', 'tiirud',
  'merelinnud', 'haigrud', 'ruiklased', 'tuvid', 'paasud', 'tihased', 'vareslased', 'vindid',
  'tsiitsitajad', 'lehelinnud', 'roolinnud', 'karbsenaplased', 'vastrikud', 'lookesed', 'jaalind', 'kablik',
  'ogijad', 'kuldnokad', 'isendid', 'isendipaev', 'aastaisendid', 'e5', 'e5x', 'e6',
  'e6x',
] as const;
export type Sprite = AchievementId | 'nest' | 'lock' | `e${1 | 2 | 3 | 4 | 5 | 6}` | `e${1 | 2 | 3 | 4 | 5 | 6}x`;

export const LEVEL_COLORS = ['#d98f52', '#d5dee5', '#ffd34d', '#7fe6cd', '#6fb4ff', '#ff8a70'] as const;
export const ringColor = (level: number) => LEVEL_COLORS[level - 1] ?? '#7b6148';
/** The egg of a level (1-6); cracked just before it hatches. */
export const eggSprite = (level: number, cracked = false) => `e${Math.min(6, Math.max(1, level))}${cracked ? 'x' : ''}` as Sprite;

export function Picture({ name, size, className, delay }: { name: Sprite; size?: number; className?: string; delay?: number }) {
  const i = SPRITES.indexOf(name);
  return (
    <span
      aria-hidden="true"
      className={cn('pk-ic', className)}
      style={{
        width: size,
        height: size,
        backgroundPosition: `${((i % 8) / 7) * 100}% ${(Math.floor(i / 8) / 8) * 100}%`,
        animationDelay: delay ? `${delay}s` : undefined,
      }}
    />
  );
}

/** The bird of a level (1-6) in its ring; level 0 = the first bird as a dark shape. */
export function LevelBird({ level, size, locked = level === 0, className }: { level: number; size: number; locked?: boolean; className?: string }) {
  const i = Math.min(5, Math.max(0, level - 1));
  return (
    <span aria-hidden="true" className={cn('pk-level', locked && 'pk-level-locked', className)} style={{ width: size + 10, height: size + 10, '--ring': locked ? '#7b6148' : LEVEL_COLORS[i] } as CSSProperties}>
      <span style={{ width: size, height: size, backgroundPosition: `${(i / 5) * 100}% 0` }} />
    </span>
  );
}

/** The hat of a title (0-8) with one more feather each time; locked = a dark shape. */
export function Hat({ rank, size, locked = false }: { rank: number; size: number; locked?: boolean }) {
  return (
    <span aria-hidden="true" className={cn('pk-hat', locked && 'pk-hat-locked')} style={{ width: size + 12, height: size + 12 }}>
      <span style={{ width: size, height: size, backgroundPosition: `${(rank / 8) * 100}% 0` }} />
    </span>
  );
}

/** A framed bird photo, or a plain bird when there is no picture. */
export function BirdPhoto({ src, frame, onError, className }: { src: string | undefined; frame: string; onError?: () => void; className?: string }) {
  return (
    <span className={cn('pk-photo', className)} style={{ '--frame': frame } as CSSProperties}>
      {src
        ? <img src={src} alt="" onError={onError} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        : <Bird className="h-10 w-10 text-[#7b6148]" aria-hidden="true" />}
    </span>
  );
}

export function Bar({ got, all, className }: { got: number; all: number; className?: string }) {
  return (
    <span className={cn('block h-4 flex-1 rounded-[3px] p-[3px]', className)} aria-hidden="true">
      <span className="block h-full bg-[#57b277]" style={{ width: `${all ? (got / all) * 100 : 0}%` }} />
    </span>
  );
}
