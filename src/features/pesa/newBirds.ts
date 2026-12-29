// src/features/pesa/newBirds.ts
// P232: a species that is new for the user marks its bird group until the group is opened, once half of the group is collected.
import { useState } from 'react';
import { achievement, GROUP_IDS, isWhole, type AchievementId, type PesakastData } from './pesakastData';

export type NewBird = { name: string; date: string };
/** Older finds are no news, also when a second name or old records are added later. */
const NEW_DAYS = 90;
const DAY_MS = 86_400_000;
const keyOf = (userId: string) => `pesakast_new_birds_v1:${userId}`;
const idOf = (group: string, bird: NewBird) => `${group}:${bird.name}:${bird.date}`;

function load(userId: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The new species of one group, newest first; none before half of the last level. */
export function newBirds(data: PesakastData, id: AchievementId, opened: readonly string[], now = Date.now()): NewBird[] {
  if (!(GROUP_IDS as readonly string[]).includes(id) || !isWhole(data)) return []; // "first time" needs the whole history
  const a = achievement(data, id);
  const last = a.levels[a.levels.length - 1];
  if (!last || a.value * 2 < last) return [];
  const names = new Set(data.seen[id] ?? []);
  return data.years.flatMap((y) => y.fresh)
    .filter((f) => names.has(f.name) && now - Date.parse(f.date) < NEW_DAYS * DAY_MS)
    .map(({ name, date }) => ({ name, date }))
    .filter((f) => !opened.includes(idOf(id, f)))
    .sort((x, y) => y.date.localeCompare(x.date));
}

/** What has been opened is remembered on this device. */
export function useNewBirds(userId: string, data: PesakastData | null) {
  const [opened, setOpened] = useState(() => load(userId));
  const of = (id: AchievementId) => (data ? newBirds(data, id, opened) : []);
  return {
    of,
    /** Gives the new species of the group for the last time. */
    take(id: AchievementId): NewBird[] {
      const birds = of(id);
      if (birds.length === 0) return birds;
      const next = [...opened, ...birds.map((b) => idOf(id, b))].slice(-300);
      setOpened(next);
      try { localStorage.setItem(keyOf(userId), JSON.stringify(next)); } catch { /* full or blocked: marked again next time */ }
      return birds;
    },
  };
}
