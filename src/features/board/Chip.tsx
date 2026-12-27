// src/features/board/Chip.tsx
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" aria-pressed={on} onClick={onClick}
      className={cn('h-11 rounded-full border px-4 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        on ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-foreground/35 bg-card')}
    >
      {children}
    </button>
  );
}
