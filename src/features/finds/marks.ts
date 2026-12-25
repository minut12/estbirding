// src/features/finds/marks.ts
import { Car, CircleX, Eye, Heart, type LucideIcon } from 'lucide-react';
import type { MarkKind } from './findsApi';

export const MARKS: readonly { readonly kind: MarkKind; readonly label: string; readonly icon: LucideIcon }[] = [
  { kind: 'like', label: 'Meeldib', icon: Heart },
  { kind: 'going', label: 'Olen teel', icon: Car },
  { kind: 'seen', label: 'N\u00e4gin', icon: Eye },
  { kind: 'missed', label: 'Ei leidnud', icon: CircleX },
];
