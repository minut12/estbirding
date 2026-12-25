// src/features/finds/Face.tsx
// P219: a coloured letter for a person in the chat. The same name always gets the same colour.
import { cn } from '@/lib/utils';
import { faceColor } from './faceColor';

export function Face({ name, className }: { name: string; className: string }) {
  return (
    <span aria-hidden="true" style={{ backgroundColor: faceColor(name) }} className={cn('grid shrink-0 place-items-center rounded-full font-extrabold text-[#10201a]', className)}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
