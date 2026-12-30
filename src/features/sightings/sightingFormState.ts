// src/features/sightings/sightingFormState.ts
// P227e: the state of the form and what is missing before it can be saved. Pure functions.
import { DEFAULT_EBIRD_CODES } from '@/lib/defaultEbirdCodes';
import { placeName, placeOf, T } from './sightingText';
import type { Choice, FoundPlace, Place, Reading, Sighting, SightingInput } from './sightingsApi';

export const NO_PLACE: Place = { kind: 'none', text: null, county: null, lat: null, lon: null, radius: null };

export type FormState = {
  readonly id: string | null; readonly link: string; readonly text: string | null;
  /** Filled in by hand: the post was not read. */
  readonly manual: boolean;
  readonly choices: readonly Choice[]; readonly sure: boolean; readonly hint: string | null; readonly picked: string | null;
  readonly date: string; readonly dateFrom: 'text' | 'post' | null; readonly count: string;
  readonly place: Place; readonly placeInput: string; readonly note: string; readonly warnings: readonly string[];
};

export const emptyForm = (link: string): FormState => ({
  id: null, link, text: null, manual: true, choices: [], sure: false, hint: null, picked: null, date: '', dateFrom: null, count: '', place: NO_PLACE, placeInput: '', note: '', warnings: [],
});

export function formFromReading(r: Reading): FormState {
  return {
    ...emptyForm(r.link.url), manual: false, text: r.text, choices: r.species.choices, sure: r.species.sure, hint: r.species.hint, picked: r.species.sure ? r.species.choices[0]?.name ?? null : null,
    date: r.date ?? '', dateFrom: r.date_from, count: r.count === null ? '' : String(r.count), place: r.place, placeInput: placeName(r.place), note: r.note ?? '', warnings: r.warnings,
  };
}

export function formFromSighting(s: Sighting): FormState {
  const place = placeOf(s);
  return {
    ...emptyForm(s.url), manual: false, id: s.id, choices: [{ name: s.name, sci: s.sci, protected: s.protected, month: 0, near: 0, total: 0 }], sure: true, picked: s.name,
    date: s.date, count: s.count === null ? '' : String(s.count), place, placeInput: placeName(place), note: s.note ?? '',
  };
}

export const placeFromFound = (p: FoundPlace): Place => ({ kind: p.kind, text: p.kind === 'county' ? null : p.name, county: p.county, lat: p.lat, lon: p.lon, radius: p.radius });

const rounded = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
const countOf = (f: Pick<FormState, 'count'>) => { const n = Number(f.count); return f.count.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : null; };

/** The text in the place field is not the place that was chosen: it must be searched first. */
export const placeIsOpen = (f: Pick<FormState, 'place' | 'placeInput'>): boolean => f.placeInput.trim() !== '' && (f.place.kind === 'none' || f.placeInput.trim() !== placeName(f.place));

/** A protected bird never gets an exact point. The centre of its ring is moved too, by up to 0.6 km. */
export function placeToSave(f: Pick<FormState, 'place' | 'placeInput' | 'choices' | 'picked'>): Place {
  if (f.placeInput.trim() === '') return NO_PLACE;
  const guarded = f.choices.some((c) => c.name === f.picked && c.protected);
  return guarded && f.place.kind === 'exact' ? { ...f.place, kind: 'village', radius: 3_000, lat: rounded(f.place.lat), lon: rounded(f.place.lon) } : f.place;
}

/** The text of the button while something is missing, or null. */
export function missing(f: FormState, today: string): string | null {
  if (!f.picked) return T.needSpecies;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date > today || f.date < '2000-01-01') return T.needDate;
  if (f.count.trim() !== '' && countOf(f) === null) return T.needCount;
  return placeIsOpen(f) ? T.needPlace : null;
}

export function inputFromForm(f: FormState): SightingInput {
  return {
    ...(f.id ? { id: f.id } : {}), link: f.link, species: f.picked ?? '', date: f.date, count: countOf(f), place: placeToSave(f), note: f.note,
  };
}

/** A form that was read again from a screenshot. What the admin has changed by hand stays, and so does the text of the post. */
export function mergeForms(first: FormState, current: FormState, next: FormState): FormState {
  const kept: Partial<FormState> = {
    ...(current.picked !== first.picked ? { picked: current.picked, sure: current.sure } : {}),
    ...(current.date !== first.date ? { date: current.date, dateFrom: current.dateFrom } : {}),
    ...(current.count !== first.count ? { count: current.count } : {}),
    ...(current.placeInput !== first.placeInput || current.place !== first.place ? { place: current.place, placeInput: current.placeInput } : {}),
    ...(current.note !== first.note ? { note: current.note } : {}),
  };
  const more = current.choices.filter((c) => !next.choices.some((n) => n.name === c.name) && (c.name === kept.picked || !next.sure));
  return { ...next, text: current.text, choices: [...next.choices, ...more], ...kept };
}

const NAMES = Object.keys(DEFAULT_EBIRD_CODES).sort((a, b) => a.localeCompare(b, 'et'));

/** Species for the search field: names that start with the words first. */
export function findSpecies(query: string, known: readonly string[] = NAMES): string[] {
  const q = query.trim().toLocaleLowerCase('et');
  if (q.length < 2) return [];
  const hits = known.filter((n) => n.toLocaleLowerCase('et').includes(q));
  const starts = (n: string) => (n.toLocaleLowerCase('et').startsWith(q) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b)).slice(0, 6);
}
