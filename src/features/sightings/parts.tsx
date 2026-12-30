// src/features/sightings/parts.tsx
// P227e: small pieces that the sheet, the form and the list share.
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
export const FIELD = 'h-[46px] w-full min-w-0 rounded-[10px] border border-input bg-card px-3 text-[16px] placeholder:text-foreground/60';
export const BIG = 'h-12 rounded-xl text-[15px] font-semibold';
/** The colour of sightings from social media. */
export const BERRY = '#a21c5f';

/** The picture comes from the app, never from the post. */
export function Bird({ src, size, className }: { src: string | undefined; size: number; className?: string }) {
  const box = { width: size, height: size };
  return src
    ? <img src={src} alt="" style={box} className={cn('block shrink-0 rounded-full object-cover', className)} />
    : <span aria-hidden="true" style={box} className={cn('block shrink-0 rounded-full bg-muted', className)} />;
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-[12.5px] leading-snug text-foreground/75">{hint}</p>}
    </div>
  );
}
