// src/features/sightings/PlaceField.tsx
// P227e: the place. What is typed must be found on the map and chosen; an empty field means that the place is not known.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { CircleDashed, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { placeFromFound, placeIsOpen, placeToSave, type FormState } from './sightingFormState';
import { searchPlaces, type FoundPlace } from './sightingsApi';
import { countyText, placeText, roughText, T } from './sightingText';
import { BERRY, Field, FIELD, FOCUS } from './parts';

type PlaceFieldProps = { form: FormState; onChange: (next: Partial<FormState>) => void };

export function PlaceField({ form, onChange }: PlaceFieldProps) {
  const [found, setFound] = useState<FoundPlace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const open = placeIsOpen(form);
  // On a phone the places would open under the buttons at the bottom.
  const choices = useRef<HTMLDivElement>(null);
  useEffect(() => { if (found) choices.current?.scrollIntoView?.({ block: 'center' }); }, [found]);
  const place = placeToSave(form);

  const choose = (p: FoundPlace) => {
    const next = placeFromFound(p);
    setFound(null);
    onChange({ place: next, placeInput: p.kind === 'county' && p.county ? countyText(p.county) : p.name });
  };
  const search = async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      const places = await searchPlaces(form.placeInput.trim());
      if (places.length === 1) choose(places[0]);
      else if (places.length > 1) setFound(places);
      else setProblem(T.noPlace);
    } catch {
      setProblem(T.mapDown);
    }
    setBusy(false);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); if (open) void search(); } };
  const Icon = place.kind === 'exact' ? MapPin : CircleDashed;

  return (
    <Field
      id="sighting-place" label={T.place}
      hint={open ? null : <span className="flex gap-1.5"><Icon className="mt-px h-4 w-4 shrink-0" style={{ color: BERRY }} aria-hidden="true" /><span>{place.kind === 'county' && place.text ? `${roughText(place.text)} ` : ''}{placeText(place)}</span></span>}
    >
      <div className="flex gap-2">
        <input
          id="sighting-place" type="text" value={form.placeInput} placeholder={T.placeHint} autoComplete="off" maxLength={80} readOnly={busy} onKeyDown={onKey}
          onChange={(e) => { setFound(null); setProblem(''); onChange({ placeInput: e.target.value }); }} className={cn(FIELD, FOCUS)}
        />
        {open && <Button type="button" variant="outline" disabled={busy} onClick={() => { void search(); }} className="h-[46px] rounded-[10px]">{busy ? T.searching : T.search}</Button>}
      </div>
      {found && open && (
        <div ref={choices} role="group" aria-label={T.pickPlace}>
          <p className="mb-1.5 text-[13px] font-semibold">{T.pickPlace}</p>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-input bg-card">
            {found.map((p) => (
              <li key={`${p.name}${p.lat}${p.lon}`}>
                <button type="button" onClick={() => choose(p)} className="min-h-12 w-full px-3 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                  <span className="block text-[15px] font-medium">{p.name}</span>
                  <span className="block text-[12.5px] text-foreground/75">{[p.area !== p.name && p.area, p.county && p.kind !== 'county' && countyText(p.county)].filter(Boolean).join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p role="status" className="text-[13px] text-destructive empty:hidden">{problem}</p>
    </Field>
  );
}
