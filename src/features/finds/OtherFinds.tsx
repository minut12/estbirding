// src/features/finds/OtherFinds.tsx
// P219g: next to a find without a chat, the desktop page shows the other finds.
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bird } from 'lucide-react';
import { cn } from '@/lib/utils';
import { datesText, errorText, unreadText, whereShort } from './findText';
import { listFinds } from './findsApi';
import { PANEL } from './panel';
import { useAvatars, useSpeciesPhotos } from './useBirdPictures';

export function OtherFinds({ id }: { id: string }) {
  const { data = [], error, isPending, isSuccess } = useQuery({ queryKey: ['finds'], queryFn: listFinds, refetchInterval: 60_000 });
  const avatars = useAvatars();
  const photos = useSpeciesPhotos(data.map((f) => f.species));
  const others = data.filter((f) => f.id !== id);

  return (
    <aside aria-labelledby="other-finds" className={cn('row-span-2 flex min-h-0 flex-col overflow-hidden rounded-[28px] pt-5', PANEL)}>
      <h2 id="other-finds" className="px-5 pb-3.5 text-lg font-extrabold">Teised leiud</h2>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-3">
        {others.map((f) => {
          const src = photos[f.species]?.url ?? avatars[f.species];
          return (
            <li key={f.id} className="border-t border-border">
              {/* Replaces this find, so Back still leads to where the user came from. */}
              <Link replace to={`/leid/${f.id}`} className="my-1 flex items-center gap-3.5 rounded-xl p-2.5 transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground">
                {src
                  ? <img src={src} alt="" loading="lazy" className="h-[62px] w-[84px] shrink-0 rounded-xl object-cover object-[50%_35%]" />
                  : <span className="grid h-[62px] w-[84px] shrink-0 place-items-center rounded-xl bg-card"><Bird className="h-7 w-7 text-white/45" aria-hidden="true" /></span>}
                <span className="min-w-0">
                  <b className="block text-base font-bold leading-snug [overflow-wrap:anywhere]">{f.species}</b>
                  <span className="block text-[13px] leading-normal text-muted-foreground">{whereShort(f)}</span>
                  <span className="block text-[13px] leading-normal text-muted-foreground">{datesText(f).split(',')[0]}{f.open && <>, {unreadText(f) || 'vestlus avatud'}</>}</span>
                </span>
              </Link>
            </li>
          );
        })}
        {others.length === 0 && (
          <li className="px-2.5 py-3 text-[15px] text-muted-foreground">
            {isPending ? <>Laadin&hellip;</> : isSuccess ? 'Teisi leide praegu ei ole.' : errorText(error)}
          </li>
        )}
      </ul>
    </aside>
  );
}
