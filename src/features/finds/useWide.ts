// src/features/finds/useWide.ts
// P219g: true from 901 px up, where the find page has two cards side by side (same limit as min-[901px] in the classes).
import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 901px)';

const subscribe = (changed: () => void): (() => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', changed);
  return () => media.removeEventListener('change', changed);
};

export const useWide = (): boolean => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
