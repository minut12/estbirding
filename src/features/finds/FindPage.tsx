// src/features/finds/FindPage.tsx
// P219: one find on the whole screen: photo, place, four marks and the chat.
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bird, MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FindChat } from './FindChat';
import { BackButton } from './BackButton';
import { errorText, factsText, levelLabel, whereText } from './findText';
import { getFind, setMark, type FindDetail, type MarkKind } from './findsApi';
import { useAvatars, useSpeciesPhoto } from './useBirdPictures';

const MARKS: readonly { readonly kind: MarkKind; readonly label: string }[] = [
  { kind: 'like', label: 'Meeldib' },
  { kind: 'going', label: 'Olen teel' },
  { kind: 'seen', label: 'N\u00e4gin' },
  { kind: 'missed', label: 'Ei leidnud' },
];

const ACTION = 'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-input bg-card text-[15px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

function Picture({ find }: { find: FindDetail }) {
  const photo = useSpeciesPhoto(find.species);
  const avatar = useAvatars()[find.species];
  if (photo) {
    return (
      <>
        <img src={photo.url} alt={find.species} className="h-full w-full object-cover object-[50%_42%]" />
        <span className="absolute bottom-0 left-0 max-w-[60%] truncate rounded-tr-lg bg-[rgba(20,35,27,.78)] px-2 py-1 text-[11px] text-white">Foto: {photo.credit}</span>
      </>
    );
  }
  return (
    <span className="grid h-full w-full place-items-center">
      {avatar
        ? <img src={avatar} alt={find.species} className="h-[168px] w-[168px] rounded-2xl object-cover" />
        : <Bird className="h-16 w-16 text-white/70" aria-hidden="true" />}
    </span>
  );
}

function Marks({ find }: { find: FindDetail }) {
  const client = useQueryClient();
  const mark = useMutation({
    mutationFn: ({ kind, on }: { kind: MarkKind; on: boolean }) => setMark(find.id, kind, on),
    onSuccess: (next) => {
      client.setQueryData<FindDetail>(['find', find.id], (old) => (old ? { ...old, ...next } : old));
      void client.invalidateQueries({ queryKey: ['finds'] });
    },
    onError: (e) => toast.error(errorText(e), { position: 'top-center' }),
  });
  const shown = find.protected ? MARKS.slice(0, 1) : MARKS;
  return (
    <div className="grid max-w-[560px] grid-cols-4 gap-2">
      {shown.map(({ kind, label }) => {
        const on = find.mine.includes(kind);
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            disabled={find.blocked || (kind !== 'like' && !find.open)}
            onClick={() => { if (!mark.isPending) mark.mutate({ kind, on: !on }); }}
            className={cn(
              'flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60',
              on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
            )}
          >
            <span className="text-lg font-bold leading-tight tabular-nums">{find[kind]}</span>
            <span className="text-xs font-semibold leading-tight min-[360px]:text-[13px]">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FindPage({ id, onBack }: { id: string; onBack: () => void }) {
  const navigate = useNavigate();
  const { data: find, error, isPending, refetch } = useQuery({
    queryKey: ['find', id],
    queryFn: () => getFind(id),
    refetchInterval: 30_000,
  });

  if (!find) {
    return (
      <div className="flex h-full flex-col p-3 pt-[calc(12px+env(safe-area-inset-top))]">
        <span className="ml-2.5"><BackButton onClick={onBack} /></span>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          {isPending ? <p role="status">Laadin&hellip;</p> : error ? (
            <>
              <p role="alert">{errorText(error)}</p>
              <Button className="min-h-11" onClick={() => { void refetch(); }}>Proovi uuesti</Button>
            </>
          ) : (
            <>
              <p>Seda leidu enam ei ole.</p>
              <Button className="min-h-11" onClick={() => navigate('/leiud', { replace: true })}>Vaata k&otilde;iki leide</Button>
            </>
          )}
        </div>
      </div>
    );
  }

  const info = (
    <section className={cn('min-w-0', find.open && 'min-[901px]:row-span-2 min-[901px]:overflow-y-auto')}>
      <div className="relative h-[236px] overflow-hidden bg-[#14231b] min-[901px]:h-[min(470px,56vh)]">
        <Picture find={find} />
        <span className="absolute left-3 top-[calc(12px+env(safe-area-inset-top))]"><BackButton overPhoto onClick={onBack} /></span>
        <span className="absolute bottom-3 right-3 rounded-lg bg-[#14231b] px-2.5 py-1.5 text-sm font-bold text-white">{levelLabel(find)}</span>
      </div>
      <div className="flex flex-col gap-2.5 px-4 pb-4 pt-3 min-[901px]:gap-4 min-[901px]:px-8 min-[901px]:py-6">
        <div>
          <h1 className="text-balance text-2xl font-bold leading-tight min-[901px]:text-[34px]">{find.species}</h1>
          <p className="mt-0.5 text-base font-semibold min-[901px]:text-[19px]">{whereText(find)}</p>
          <p className="mt-0.5 text-sm leading-normal text-foreground/75 min-[901px]:text-base">{factsText(find)}</p>
        </div>
        {!find.protected && (
          <div className="flex max-w-[460px] gap-2">
            <button
              type="button"
              className={ACTION}
              onClick={() => navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'rariliin', focusSpecies: find.species } } })}
            >
              <MapPin className="h-[18px] w-[18px]" aria-hidden="true" />N&auml;ita kaardil
            </button>
            {find.lat !== null && find.lon !== null && (
              <a className={ACTION} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${find.lat},${find.lon}`}>
                <Navigation className="h-[18px] w-[18px]" aria-hidden="true" />Juhata kohale
              </a>
            )}
          </div>
        )}
        <Marks find={find} />
        {find.protected ? (
          <div className="mt-2 flex max-w-[560px] gap-3 rounded-xl bg-amber-100 p-3.5 text-amber-950">
            <ShieldCheck className="h-[22px] w-[22px] shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold">Kaitsealune liik</h2>
              <p className="mt-1 text-[15px] leading-normal">N&auml;itame ainult maakonda. Vestlust ja pilte siin ei ole, sest need v&otilde;iksid koha avaldada.</p>
            </div>
          </div>
        ) : !find.open && (
          <p className="mt-2 text-[15px] text-foreground/75">Vestlus on suletud ja s&otilde;numid kustutatud.</p>
        )}
      </div>
    </section>
  );

  if (!find.open) return <div className="h-full overflow-y-auto overscroll-contain"><div className="mx-auto max-w-[900px]">{info}</div></div>;
  return <FindChat find={find} info={info} />;
}
