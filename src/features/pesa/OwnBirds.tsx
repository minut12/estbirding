// src/features/pesa/OwnBirds.tsx
// P235: birds the user has seen in Estonia but never recorded in Elurikkus: the list on the sheet of Eesti liigid
// and the sheet where they are picked and get a date, or at least a year.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { cn } from '@/lib/utils';
import { ListNote } from './BirdGrid';
import { missingSpecies, type OwnBird, type PesakastData, type SpeciesItem } from './pesakastData';
import { BirdPhoto, LEVEL_COLORS, Picture } from './PesakastArt';
import { levelsIn, MarkedPhoto, RarityMark, RarityText, useRarityLevels } from './RarityMark';
import { addBirdsText, datesMissingText, nextWithText, ownSeenText, T } from './pesakastTexts';
import { todayIso } from './yearMath';

const TEAL = LEVEL_COLORS[3];
const FRAME = '#7b6148';
const FIRST_YEAR = 1940;
const FIELD = 'mt-2 h-11 w-full rounded-lg border-2 border-[#0f0905] bg-[#ffeec9] px-2.5 text-[16px] text-[#20140b]';

type OwnListProps = { birds: readonly OwnBird[]; onAdd: () => void; onEdit: (bird: OwnBird) => void; onDelete: (name: string) => Promise<void> };

/** The button to add birds and the birds added so far. */
export function OwnList({ birds, onAdd, onEdit, onDelete }: OwnListProps) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = async (name: string) => {
    setBusy(true);
    setFailed(false);
    try { await onDelete(name); } catch { setFailed(true); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={onAdd} className="pk-gold mt-4 flex w-full items-center gap-3.5 px-3.5 py-3 text-left text-[16px]">
        <span aria-hidden="true" className="pk-font w-8 shrink-0 text-center text-[34px] leading-none">+</span>
        <span className="min-w-0">{T.ownAdd}<span className="mt-0.5 block text-[14px] font-medium leading-snug">{T.ownAddText}</span></span>
      </button>
      {birds.length > 0 && (
        <section>
          <h3 className="pk-font mt-5 text-[19px]" style={{ color: TEAL }}>{T.ownTitle} <span className="font-sans tabular-nums text-[#ffd34d]">{birds.length}</span></h3>
          <p role="alert" className="mt-1 text-[14px] font-semibold empty:hidden">{failed && T.ownFailed}</p>
          <ul className="mt-3 grid gap-2.5">
            {birds.map((bird) => (
              <li key={bird.name} className="grid grid-cols-[92px_minmax(0,1fr)] items-center gap-5 rounded-lg bg-[#3d2514] p-4">
                <MarkedPhoto level={levelOf(bird.name)} src={avatars[bird.name]} frame={TEAL} />
                <div className="min-w-0">
                  <b className="block hyphens-auto text-[16px] leading-tight">{bird.name}<RarityText level={levelOf(bird.name)} /></b>
                  <span className="mt-0.5 block text-[14px] text-[#f0d8ac]">{ownSeenText(bird.date)}</span>
                  <span className="mt-2 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} aria-label={`${T.ownEdit}: ${bird.name}`} onClick={() => onEdit(bird)} className="pk-dark h-11 px-3 text-[14px]">{T.ownEdit}</button>
                    <button type="button" disabled={busy} aria-label={`${T.ownDelete}: ${bird.name}`} onClick={() => { void remove(bird.name); }} className="pk-dark h-11 px-3 text-[14px]">{T.ownDelete}</button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** What is typed for one bird. */
type When = { by: 'day' | 'year'; day: string; year: string };
const dateOf = (w: When | undefined) => (w ? (w.by === 'day' ? w.day : w.year) : '');
const isValid = (date: string, today: string) => (date.length === 4 || date.length === 10) && date <= today && Number(date.slice(0, 4)) >= FIRST_YEAR;
const whenOf = (date: string): When => (date.length === 4 ? { by: 'year', day: '', year: date } : { by: 'day', day: date, year: date.slice(0, 4) });

function YearSelect({ value, label, className, onChange }: { value: string; label: string; className: string; onChange: (year: string) => void }) {
  const now = Number(todayIso().slice(0, 4));
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">{T.ownPickYear}</option>
      {Array.from({ length: now - FIRST_YEAR + 1 }, (_, i) => String(now - i)).map((y) => <option key={y} value={y}>{y}</option>)}
    </select>
  );
}

type OwnSheetProps = {
  data: PesakastData;
  species: { data: readonly SpeciesItem[] | undefined; isLoadingError: boolean; refetch: () => unknown };
  /** One bird from the list, to change its date. */
  edit?: OwnBird;
  onSave: (birds: OwnBird[]) => Promise<void>;
  /** Back to the sheet of Eesti liigid. */
  onDone: () => void;
};

export function OwnSheet({ data, species, edit, onSave, onDone }: OwnSheetProps) {
  const avatars = useAvatars();
  const levelOf = useRarityLevels();
  const [step, setStep] = useState<'pick' | 'date'>(edit ? 'date' : 'pick');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>(edit ? [edit.name] : []);
  const [when, setWhen] = useState<Record<string, When>>(edit ? { [edit.name]: whenOf(edit.date) } : {});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = todayIso();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { const sheet = top.current?.closest('.pk-sheet'); if (sheet) sheet.scrollTop = 0; }, [step]);

  const added = new Set((data.own ?? []).map((b) => b.name));
  const all = missingSpecies(data, 'liigid', species.data).filter((name) => !added.has(name));
  const wanted = query.trim().toLocaleLowerCase('et');
  const names = all.filter((name) => name.toLocaleLowerCase('et').includes(wanted));
  const levels = levelsIn(names.map(levelOf));
  const without = picked.filter((name) => !isValid(dateOf(when[name]), today)).length;
  const change = (name: string, next: Partial<When>) => setWhen((w) => ({ ...w, [name]: { ...(w[name] ?? { by: 'day', day: '', year: '' }), ...next } }));
  // The sheet may have been closed while it was being saved.
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const save = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await onSave(picked.map((name) => ({ name, date: dateOf(when[name]) })));
      if (alive.current) onDone();
    } catch {
      if (!alive.current) return;
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <>
      <div ref={top} className="pk-sheet-head flex items-center gap-[18px]">
        <span className="pk-hole pk-ring m-[9px] h-[72px] w-[72px]" style={{ '--ring': LEVEL_COLORS[2] } as CSSProperties}><Picture name="liigid" size={58} /></span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-[21px] font-bold leading-tight text-[#ffd34d]">{step === 'pick' ? T.ownAdd : T.ownWhen}</Dialog.Title>
          <Dialog.Description className="mt-1 text-[15px] leading-snug">{step === 'pick' ? T.ownPickText : T.ownWhenText}</Dialog.Description>
        </div>
        <Dialog.Close aria-label={T.close} className="-mr-1.5 -mt-2 grid h-11 w-11 shrink-0 place-items-center self-start rounded-full bg-[#3d2514]"><X className="h-5 w-5" aria-hidden="true" /></Dialog.Close>
      </div>

      {step === 'pick' ? (
        <>
          {!species.data && <ListNote failed={species.isLoadingError} onRetry={() => { void species.refetch(); }} />}
          {species.data && (
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={T.ownSearch} placeholder={T.ownSearch} autoComplete="off" spellCheck={false}
              className="mt-4 h-12 w-full rounded-lg border-2 border-[#0f0905] bg-[#3d2514] px-3.5 text-[16px] text-[#ffeec9] placeholder:text-[#d9bd8c]" />
          )}
          {species.data && names.length === 0 && <p role="status" className="mt-4 text-[15px] leading-snug">{T.ownNothing}</p>}
          {levels.length > 0 && (
            <p aria-hidden="true" className="mt-3.5 flex flex-wrap gap-x-4 gap-y-2.5 text-[14px] text-[#f0d8ac]">
              {levels.map((level) => <span key={level} className="inline-flex items-center gap-2"><RarityMark level={level} />{T.rarityLevel[level]}</span>)}
            </p>
          )}
          <ul className="mt-6 grid grid-cols-3 gap-x-5 gap-y-5 px-2">
            {names.map((name) => {
              const on = picked.includes(name);
              return (
                <li key={name}>
                  <button type="button" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((n) => n !== name) : [...picked, name])} className="relative block w-full text-left">
                    <MarkedPhoto level={levelOf(name)} src={avatars[name]} frame={on ? TEAL : FRAME} />
                    {on && <span aria-hidden="true" className="pk-check">{'\u2713'}</span>}
                    <span className="mt-3 block hyphens-auto text-[13px] font-bold leading-tight">{name}<RarityText level={levelOf(name)} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          {picked.length > 1 && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-[#24483b] px-3.5 py-3 text-[15px]">
              <span>{T.ownSameYear}</span>
              <YearSelect value="" label={T.ownSameYear} className={cn(FIELD, 'mt-0 w-[132px] shrink-0')} onChange={(year) => { if (year) picked.forEach((name) => change(name, { by: 'year', year })); }} />
            </div>
          )}
          <ul className="mt-2.5 grid gap-2.5">
            {picked.map((name) => {
              const w = when[name] ?? { by: 'day', day: '', year: '' };
              const date = dateOf(w);
              return (
                <li key={name} className="grid grid-cols-[92px_minmax(0,1fr)] items-center gap-5 rounded-lg bg-[#3d2514] p-4">
                  <BirdPhoto src={avatars[name]} frame={isValid(date, today) ? TEAL : FRAME} />
                  <div role="group" aria-label={name} className="min-w-0">
                    <b className="block hyphens-auto text-[16px] leading-tight">{name}</b>
                    <div className="mt-2 grid grid-cols-2 overflow-hidden rounded-lg border-2 border-[#0f0905] text-[14px] font-bold">
                      {([['day', T.ownDay], ['year', T.ownYear]] as const).map(([by, label]) => (
                        <button key={by} type="button" aria-pressed={w.by === by} onClick={() => change(name, { by })} className={cn('min-h-10 px-1 leading-tight', w.by === by ? 'bg-[#7fe6cd] text-[#0f2d24]' : 'bg-[#24483b]')}>{label}</button>
                      ))}
                    </div>
                    {w.by === 'day'
                      ? <input type="date" aria-label={`${T.ownDay}: ${name}`} min={`${FIRST_YEAR}-01-01`} max={today} value={w.day} onChange={(e) => change(name, { day: e.target.value })} className={FIELD} />
                      : <YearSelect value={w.year} label={`${T.ownYear}: ${name}`} className={FIELD} onChange={(year) => change(name, { year })} />}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3.5 text-[14px] leading-snug text-[#f0d8ac]">{T.ownCounts}</p>
        </>
      )}

      <div className="pk-sheet-foot">
        <p role="alert" className="mb-2.5 text-[15px] font-semibold leading-snug empty:hidden">{failed && T.ownFailed}</p>
        <div className="flex gap-2.5">
          <button type="button" disabled={saving} onClick={() => (step === 'date' && !edit ? setStep('pick') : onDone())} className="pk-dark h-[50px] px-4 text-[16px]">{T.ownBack}</button>
          {step === 'pick'
            ? <button type="button" disabled={picked.length === 0} onClick={() => setStep('date')} className="pk-gold h-[50px] flex-1 text-[17px]">{picked.length ? nextWithText(picked.length) : T.ownPick}</button>
            : <button type="button" disabled={saving || without > 0} onClick={() => { void save(); }} className="pk-gold h-[50px] flex-1 text-[17px]">{saving ? T.saving : without > 0 ? datesMissingText(without) : edit ? T.save : addBirdsText(picked.length)}</button>}
        </div>
      </div>
    </>
  );
}
