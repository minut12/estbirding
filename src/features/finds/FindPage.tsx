// src/features/finds/FindPage.tsx
// P219: one find on the whole screen: photo, place, four marks and the chat.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bird, ChevronRight, MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { BackButton } from './BackButton';
import { Face } from './Face';
import { FindChat } from './FindChat';
import { NicknameSheet } from './NicknameSheet';
import { WhoSheet } from './WhoSheet';
import { errorText, factsText, levelClass, levelLabel, sourceText, whereText } from './findText';
import { getFind, getMarks, largePhoto, setMark, type FindDetail, type MarkKind } from './findsApi';
import { MARKS } from './marks';
import { useAvatars, useSpeciesPhotos } from './useBirdPictures';

const ACTION = 'flex h-[52px] items-center justify-center gap-2 rounded-2xl text-base focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary';

function Marks({ find, onWrite }: { find: FindDetail; onWrite: (name: string) => void }) {
  const client = useQueryClient();
  const [who, setWho] = useState<MarkKind | null>(null);
  const [wanted, setWanted] = useState<MarkKind | null>(null); // the mark that waits for a name
  const named = find.open; // closed finds and protected species keep the numbers only
  const names = useQuery({ queryKey: ['find-marks', find.id], queryFn: () => getMarks(find.id), enabled: named, refetchInterval: 30_000 });
  const marks = named ? names.data ?? [] : []; // the cache outlives the chat, the names must not
  const mark = useMutation({
    mutationFn: ({ kind, on }: { kind: MarkKind; on: boolean }) => setMark(find.id, kind, on),
    onSuccess: (next) => {
      client.setQueryData<FindDetail>(['find', find.id], (old) => (old ? { ...old, ...next } : old));
      void client.invalidateQueries({ queryKey: ['finds'] });
      void client.invalidateQueries({ queryKey: ['find-marks', find.id] });
    },
    onError: (e) => toast.error(errorText(e), { position: 'top-center' }),
  });
  const tap = (kind: MarkKind, on: boolean) => {
    if (mark.isPending) return;
    if (on && named && !find.nickname) setWanted(kind);
    else mark.mutate({ kind, on });
  };
  const missed = marks.filter((m) => m.kind === 'missed' && !m.mine).map((m) => m.name);
  const shown = find.protected ? MARKS.slice(0, 1) : MARKS;

  return (
    <div className="flex max-w-[460px] flex-col gap-3.5">
      <div className="grid grid-cols-4">
        {shown.map(({ kind, label, icon: Icon }) => {
          const on = find.mine.includes(kind);
          const count = <><b className="block text-[15px] font-bold tabular-nums text-foreground">{find[kind]}</b>{label}</>;
          return (
            <div key={kind} className="flex flex-col items-center">
              <button
                type="button"
                aria-label={label}
                aria-pressed={on}
                disabled={find.blocked || (kind !== 'like' && !find.open)}
                onClick={() => tap(kind, !on)}
                className={cn(
                  'grid h-[58px] w-[58px] place-items-center rounded-full transition-[background-color,transform] duration-200 active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-foreground motion-reduce:transform-none motion-reduce:transition-none',
                  on ? 'bg-primary text-primary-foreground' : 'bg-card',
                )}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
              </button>
              {named ? (
                <button
                  type="button"
                  aria-label={`${label}: ${find[kind]}. Vaata nimesid`}
                  onClick={() => setWho(kind)}
                  className="min-h-11 w-full rounded-lg pt-1.5 text-center text-[13px] leading-tight text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                >
                  {count}
                </button>
              ) : <span className="pt-1.5 text-center text-[13px] leading-tight text-muted-foreground">{count}</span>}
            </div>
          );
        })}
      </div>

      {missed.length > 0 && (
        <button
          type="button"
          onClick={() => setWho('missed')}
          className="flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-card px-3 py-2 text-left text-sm leading-snug focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary"
        >
          <span className="flex">
            {missed.slice(0, 2).map((name, i) => <Face key={name} name={name} className={cn('h-8 w-8 border-2 border-card text-sm', i > 0 && '-ml-2')} />)}
          </span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <b>{missed[0]}</b>
            {missed.length > 1 && <>{missed.length === 2 ? ' ja ' : ', '}<b>{missed[1]}</b></>}
            {missed.length > 2 && ` ja veel ${missed.length - 2}`} ei leidnud lindu
          </span>
          <ChevronRight className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        </button>
      )}

      {named && who && (
        <WhoSheet
          find={find}
          marks={marks}
          note={names.data ? undefined : names.error ? errorText(names.error) : 'Laadin\u2026'}
          kind={who}
          onKind={setWho}
          onClose={() => setWho(null)}
          onWrite={(name) => { setWho(null); onWrite(name); }}
        />
      )}
      {wanted && (
        <NicknameSheet
          current={null}
          forMark
          onClose={() => setWanted(null)}
          onSaved={(nickname) => {
            client.setQueryData<FindDetail>(['find', find.id], (old) => (old ? { ...old, nickname } : old));
            void client.invalidateQueries({ queryKey: ['find', find.id] }); // a poll under way does not know the name yet
            mark.mutate({ kind: wanted, on: true });
            setWanted(null);
          }}
        />
      )}
    </div>
  );
}

export function FindPage({ id, onBack }: { id: string; onBack: () => void }) {
  const navigate = useNavigate();
  const [writeTo, setWriteTo] = useState<{ readonly name: string } | null>(null);
  const { data: find, error, isPending, refetch } = useQuery({
    queryKey: ['find', id],
    queryFn: () => getFind(id),
    refetchInterval: 30_000,
  });
  const photo = useSpeciesPhotos(find ? [find.species] : [])[find?.species ?? ''];
  const avatar = useAvatars()[find?.species ?? ''];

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
      <div className="relative h-[min(372px,52vh)] min-h-[250px] overflow-hidden bg-background min-[901px]:h-[min(520px,60vh)]">
        {photo ? <img src={largePhoto(photo.url)} alt={find.species} className="h-full w-full object-cover object-[50%_35%]" />
          : avatar ? <img src={avatar} alt={find.species} className="h-full w-full object-cover object-[50%_35%]" />
            : <Bird className="mx-auto mt-20 h-20 w-20 text-white/40" aria-hidden="true" />}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(15,27,21,.25)_0%,rgba(15,27,21,0)_26%,rgba(15,27,21,0)_42%,rgba(15,27,21,.88)_84%,hsl(var(--background))_100%)]" />
        <span className="absolute left-3.5 top-[calc(14px+env(safe-area-inset-top))]"><BackButton overPhoto onClick={onBack} /></span>
        <span className="absolute right-3.5 top-[calc(19px+env(safe-area-inset-top))] rounded-full bg-primary px-3.5 py-2 text-sm font-extrabold leading-none text-primary-foreground">{levelLabel(find)}</span>
        <div className="absolute inset-x-[18px] bottom-1.5 min-[901px]:inset-x-8">
          <h1 className="max-w-[12ch] text-[38px] font-extrabold leading-[1.02] tracking-[-.025em] [overflow-wrap:anywhere] min-[901px]:max-w-none min-[901px]:text-[56px]">{find.species}</h1>
          <p className="mt-2 text-[17px] font-semibold min-[901px]:text-xl">{whereText(find)}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4 px-[18px] pb-4 pt-1 min-[901px]:px-8 min-[901px]:pb-8">
        <div>
          <p className="text-[15px] leading-normal">{factsText(find)}</p>
          <p className="text-[13px] leading-normal text-muted-foreground">{sourceText(find)}.{photo && ` Foto: ${photo.credit}`}</p>
        </div>
        {!find.protected && (
          <div className="flex max-w-[460px] gap-2.5">
            {find.lat !== null && find.lon !== null && (
              <a className={cn(ACTION, 'flex-[1.5] bg-foreground font-extrabold text-background')} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${find.lat},${find.lon}`}>
                <Navigation className="h-5 w-5" aria-hidden="true" />Juhata kohale
              </a>
            )}
            <button
              type="button"
              aria-label="N&auml;ita kaardil"
              className={cn(ACTION, 'flex-1 bg-card font-bold')}
              onClick={() => navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'rariliin', focusSpecies: find.species } } })}
            >
              <MapPin className="h-5 w-5" aria-hidden="true" />Kaart
            </button>
          </div>
        )}
        <Marks find={find} onWrite={(name) => setWriteTo({ name })} />
        {find.protected ? (
          <div className="mt-2 flex max-w-[560px] gap-3 rounded-2xl bg-card p-4">
            <ShieldCheck className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold">Kaitsealune liik</h2>
              <p className="mt-1 text-[15px] leading-normal">N&auml;itame ainult maakonda. Vestlust ja pilte siin ei ole, sest need v&otilde;iksid koha avaldada.</p>
            </div>
          </div>
        ) : !find.open && (
          <p className="mt-2 text-[15px] text-muted-foreground">Vestlus on suletud ja s&otilde;numid kustutatud.</p>
        )}
      </div>
    </section>
  );

  return (
    <div className={cn('h-full', levelClass(find))}>
      {find.open ? <FindChat find={find} info={info} writeTo={writeTo} /> : (
        <div className="h-full overflow-y-auto overscroll-contain"><div className="mx-auto max-w-[900px]">{info}</div></div>
      )}
    </div>
  );
}
