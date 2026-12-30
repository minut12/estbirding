// src/features/sightings/SpeciesField.tsx
// P227e: which bird it is. One card when the post is clear, else the possible species to choose from and a search.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Loader2, TriangleAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getSpeciesMeta } from '@/lib/speciesMeta';
import { cn } from '@/lib/utils';
import { findSpecies, type FormState } from './sightingFormState';
import { checkSpecies, getSpeciesInfo, type Choice } from './sightingsApi';
import { seasonText, T } from './sightingText';
import { Bird, FIELD, FOCUS } from './parts';

type SpeciesFieldProps = {
  form: FormState;
  /** The day the numbers of records are for. */
  day: string;
  avatars: Record<string, string>;
  onPick: (choice: Choice) => void;
  /** Opens the choices although the species was clear. */
  onReopen: () => void;
};

export function SpeciesField({ form, day, avatars, onPick, onReopen }: SpeciesFieldProps) {
  const [info, setInfo] = useState<Choice | null>(null);
  const [searching, setSearching] = useState(false); // a late answer must not replace a species that was tapped meanwhile
  const picked = form.choices.find((c) => c.name === form.picked);
  if (form.sure && picked) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">{T.species}</span>
        <div className="flex items-center gap-3 rounded-xl border border-input bg-card py-2 pl-3 pr-1.5">
          <Bird src={avatars[picked.name]} size={44} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">{picked.name}</div>
            {!form.id && <div className="flex items-center gap-1.5 text-[12.5px] text-primary"><Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{T.sure}</div>}
          </div>
          <InfoButton name={picked.name} onClick={() => setInfo(picked)} />
          <button type="button" onClick={onReopen} className={cn('min-h-11 rounded-lg px-3 text-[14px] font-semibold text-primary', FOCUS)}>{T.change}</button>
        </div>
        <SpeciesInfoDialog choice={info} onClose={() => setInfo(null)} />
      </div>
    );
  }
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700 dark:bg-amber-950/40">
      <legend className="sr-only">{T.pickSpecies}</legend>
      <div className="flex gap-2.5 text-amber-900 dark:text-amber-200">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <div className="text-[15px] font-bold">{T.pickSpecies}</div>
          <div className="text-[13.5px] leading-snug">{form.hint ?? (form.manual ? T.manualPick : form.choices.length > 0 ? T.pickHint : T.noChoice)}</div>
        </div>
      </div>
      {form.choices.map((c) => {
        const on = c.name === form.picked;
        return (
          <div key={c.name} className={cn('flex items-center rounded-xl border-2 bg-card pr-1', on ? 'border-primary' : 'border-border')}>
            <button type="button" disabled={searching} aria-pressed={on} onClick={() => onPick(c)} className={cn('flex min-h-[66px] min-w-0 flex-1 items-center gap-3 rounded-xl py-2 pl-3 pr-1 text-left', FOCUS)}>
              <span aria-hidden="true" className={cn('h-[22px] w-[22px] shrink-0 rounded-full bg-background', on ? 'border-[7px] border-primary' : 'border-2 border-foreground/50')} />
              <Bird src={avatars[c.name]} size={44} />
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{c.name}</span>
                {!form.id && <span className="block text-[12.5px] leading-snug text-foreground/70">{seasonText(c, day)}</span>}
              </span>
            </button>
            <InfoButton name={c.name} onClick={() => setInfo(c)} />
          </div>
        );
      })}
      <SpeciesSearch day={day} avatars={avatars} busy={searching} setBusy={setSearching} onFound={onPick} />
      <SpeciesInfoDialog choice={info} onClose={() => setInfo(null)} />
    </fieldset>
  );
}

function InfoButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={`${T.info}: ${name}`} onClick={onClick} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full', FOCUS)}>
      <span aria-hidden="true" className="h-6 w-6 rounded-full border-[1.5px] border-primary text-center font-serif text-[14px] font-bold leading-[21px] text-primary">i</span>
    </button>
  );
}

type SpeciesSearchProps = { day: string; avatars: Record<string, string>; busy: boolean; setBusy: (busy: boolean) => void; onFound: (choice: Choice) => void };

function SpeciesSearch({ day, avatars, busy, setBusy, onFound }: SpeciesSearchProps) {
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const names = findSpecies(query);
  const pick = async (name: string) => {
    setBusy(true);
    setProblem('');
    try {
      const choice = await checkSpecies(name, day);
      if (choice) { onFound(choice); setQuery(''); } else setProblem(T.unknownSpecies);
    } catch {
      setProblem(T.failed);
    }
    setBusy(false);
  };
  return (
    <div>
      <input
        type="text" value={query} onChange={(e) => { setQuery(e.target.value); setProblem(''); }} readOnly={busy} aria-label={T.other} placeholder={T.other} autoComplete="off" spellCheck={false}
        className={cn(FIELD, FOCUS)}
      />
      {names.length > 0 && (
        <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-xl border border-input bg-card">
          {names.map((name) => (
            <li key={name}>
              <button type="button" disabled={busy} onClick={() => { void pick(name); }} className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left text-[15px] hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                <Bird src={avatars[name]} size={36} />{name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="mt-1.5 text-[13px] text-foreground/75 empty:hidden">{problem || (query.trim().length >= 2 && names.length === 0 ? T.noSuch : '')}</p>
    </div>
  );
}

function SpeciesInfoDialog({ choice, onClose }: { choice: Choice | null; onClose: () => void }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['sighting-species-info', choice?.name],
    queryFn: () => getSpeciesInfo(choice ? getSpeciesMeta(choice.name).ebirdCode : undefined, choice?.sci ?? null),
    enabled: !!choice,
    staleTime: Infinity,
  });
  const text = data?.id_text_et ?? data?.id_text_en;
  return (
    <Dialog open={!!choice} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-32px)] max-w-md overflow-y-auto rounded-2xl">
        <div>
          <DialogTitle className="pr-6">{choice?.name}</DialogTitle>
          <DialogDescription className="italic">{data?.sci_name ?? choice?.sci}</DialogDescription>
        </div>
        {isPending && <p className="flex items-center gap-2 text-[14px]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{T.loading}</p>}
        {isError && <button type="button" onClick={() => { void refetch(); }} className={cn('min-h-11 text-left text-[14px] font-semibold text-primary', FOCUS)}>{T.failed}</button>}
        {!isPending && !isError && !text && !data?.photo_url && <p className="text-[14px]">{T.noInfo}</p>}
        {data?.photo_url?.startsWith('https://') && data.photo_credit && (
          <figure>
            <img src={data.photo_url} alt={choice?.name ?? ''} className="max-h-72 w-full rounded-xl object-cover" />
            <figcaption className="mt-1 text-[12px] text-foreground/70">{T.photo}: {[data.photo_credit, data.photo_license?.toUpperCase()].filter(Boolean).join(', ')}</figcaption>
          </figure>
        )}
        {text && (
          <div>
            <h3 className="text-[14px] font-semibold">{T.marks}</h3>
            <p className="mt-1 text-[14.5px] leading-relaxed">{text}</p>
            <p className="mt-2 text-[12px] text-foreground/70">{data?.id_text_et ? T.textBy : T.textByEn}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
