// src/features/sightings/sightings.test.tsx
// P227e: from a link to a saved sighting, and the ways on when a post can not be read.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  for (const k of ['select', 'eq']) builder[k] = () => builder;
  builder.limit = async () => ({ data: [{ sci_name: 'Phoenicurus ochruros', alt_names_et: null, id_text_et: 'Emaslind on hall.', id_text_en: null, photo_url: null, photo_credit: null, photo_license: null }], error: null });
  return { supabase: { rpc: db.rpc, functions: { invoke: db.invoke }, from: () => builder } };
});
vi.mock('@/features/finds/useBirdPictures', () => ({ useAvatars: () => ({ 'Must-lepalind': 'https://x/must.webp' }) }));
const photo = vi.hoisted(() => ({ prepare: vi.fn() }));
vi.mock('@/features/finds/photo', () => ({ preparePhoto: photo.prepare }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import SightingSheet from './SightingSheet';
import { emptyForm, findSpecies, formFromReading, formFromSighting, inputFromForm, mergeForms, missing, placeIsOpen, placeToSave } from './sightingFormState';
import { countyText, dayText, placeText, seasonText, statusText } from './sightingText';
import type { Place, Reading, Sighting } from './sightingsApi';

const LINK = 'https://www.facebook.com/reel/1427924782751210';
const MUST = { asked: 'Must-lepalind', name: 'Must-lepalind', sci: 'Phoenicurus ochruros', month: 8, near: 20, total: 300, protected: false };
const AED = { asked: 'Lepalind', name: 'Aed-lepalind', sci: 'Phoenicurus phoenicurus', month: 0, near: 0, total: 900, protected: false };
const COUNTY: Place = { kind: 'county', text: null, county: 'Viljandi maakond', lat: 58.3, lon: 25.6, radius: 40_000 };
const READING: Reading = {
  link: { url: LINK, key: 'fb:video:1427924782751210' }, from: 'link', text: 'Vististi emane lepalind. 25.12.2026 Viljandimaa',
  species: { sure: false, choices: [MUST, AED], hint: 'Detsembris on must-lepalind t\u00f5en\u00e4olisem.' }, date: '2026-12-25', date_from: 'text', count: 1, place: COUNTY, note: null, warnings: [],
};
const ROW: Sighting = {
  id: 'id-1', name: 'Must-lepalind', sci: 'Phoenicurus ochruros', date: '2026-12-25', count: 1, place_kind: 'county', place: null, county: 'Viljandi maakond', lat: 58.3, lon: 25.6, radius: 40_000,
  note: null, url: LINK, until: '2027-01-24', status: 'map', match: null, protected: false,
};
let rows: Sighting[];
const calls = (fn: string) => db.rpc.mock.calls.filter(([name]) => name === fn).map(([, args]) => args);
const answer = (body: unknown) => db.invoke.mockResolvedValueOnce({ data: body, error: null });

function show() {
  const onOpenChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><SightingSheet open onOpenChange={onOpenChange} /></QueryClientProvider>);
  return onOpenChange;
}
const typeLink = (value = LINK) => fireEvent.change(screen.getByLabelText('Postituse link'), { target: { value } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const readLink = () => { typeLink(); fireEvent.click(button('Loe postitust')); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T10:00:00Z') });
  rows = [ROW];
  db.invoke.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  photo.prepare.mockReset().mockResolvedValue(new Blob(['shot'], { type: 'image/jpeg' }));
  db.rpc.mockReset().mockImplementation(async (fn: string, args: Record<string, unknown>) => {
    if (fn === 'get_app_sightings') return { data: rows, error: null };
    if (fn === 'save_app_sighting') return { data: { id: 'id-2', duplicate: false }, error: null };
    if (fn === 'check_sighting_link') return { data: { url: args.p_url, key: 'k', id: null }, error: null };
    if (fn === 'check_sighting_species') return { data: [{ ...AED, asked: 'Siidisaba', name: 'Siidisaba', month: 40 }], error: null };
    return { data: null, error: null };
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Lisa vaatlus lingist: the form', () => {
  it('waits for the species when the post is not clear, then saves the bird that was chosen', async () => {
    answer({ ok: true, existing: null, ...READING });
    const onOpenChange = show();
    readLink();
    expect(await screen.findByText('Kontrolli ja lisa')).toBeTruthy();
    expect(db.invoke).toHaveBeenCalledWith('sighting-from-link', { body: { url: LINK } });
    expect(button('Vali enne liik')).toHaveProperty('disabled', true);
    expect(screen.getByText('Detsembris 8 vaatlust alates 2023. aastast.')).toBeTruthy();
    expect(screen.getByText(/Vististi emane lepalind/)).toBeTruthy();
    fireEvent.click(button(/^Must-lepalind/));
    fireEvent.click(button('Lisa kaardile'));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(calls('save_app_sighting')).toEqual([{ p: {
      link: LINK, species: 'Must-lepalind', date: '2026-12-25', count: 1, place_kind: 'county', place: null, county: 'Viljandi maakond', lat: 58.3, lon: 25.6, radius: 40_000, note: '',
    } }]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Vaatlus on lisatud'));
  });

  it('never sends the text of the post to the database', async () => {
    answer({ ok: true, existing: null, ...READING, species: { sure: true, choices: [MUST], hint: null } });
    show();
    readLink();
    fireEvent.click(await screen.findByRole('button', { name: 'Lisa kaardile' }));
    await waitFor(() => expect(calls('save_app_sighting')).toHaveLength(1));
    expect(JSON.stringify(db.rpc.mock.calls)).not.toContain('Vististi');
  });

  it('keeps what was typed when saving fails', async () => {
    answer({ ok: true, existing: null, ...READING, species: { sure: true, choices: [MUST], hint: null } });
    const onOpenChange = show();
    readLink();
    fireEvent.change(await screen.findByLabelText('M\u00e4rkus'), { target: { value: 'Minu m\u00e4rkus' } });
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: '500', message: 'x' } });
    fireEvent.click(button('Lisa kaardile'));
    expect((await screen.findByText(/Midagi l\u00e4ks valesti/))).toBeTruthy();
    expect(screen.getByLabelText('M\u00e4rkus')).toHaveProperty('value', 'Minu m\u00e4rkus');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('stays open while saving, so that a failure is seen', async () => {
    answer({ ok: true, existing: null, ...READING, species: { sure: true, choices: [MUST], hint: null } });
    const onOpenChange = show();
    readLink();
    const save = await screen.findByRole('button', { name: 'Lisa kaardile' });
    let done: (v: unknown) => void = () => undefined;
    db.rpc.mockReturnValueOnce(new Promise((r) => { done = r; }));
    fireEvent.click(save);
    fireEvent.click(button('Close'));
    expect(onOpenChange).not.toHaveBeenCalled();
    done({ data: null, error: { code: '500', message: 'x' } });
    expect(await screen.findByText(/Midagi l\u00e4ks valesti/)).toBeTruthy();
    fireEvent.click(button('Close'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('comes back to the filled-in form when a screenshot can not be opened', async () => {
    answer({ ok: true, existing: null, ...READING });
    show();
    readLink();
    fireEvent.click(await screen.findByRole('button', { name: /^Must-lepalind/ }));
    fireEvent.change(screen.getByLabelText('M\u00e4rkus'), { target: { value: 'Minu' } });
    fireEvent.click(button('Lisa ekraanipilt'));
    photo.prepare.mockRejectedValueOnce(new Error('no picture'));
    fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['x'], 'shot.png')] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByLabelText('M\u00e4rkus')).toHaveProperty('value', 'Minu');
    expect(button('Lisa kaardile')).toHaveProperty('disabled', false);
  });

  it('takes another species from the search only when the database knows it', async () => {
    answer({ ok: true, existing: null, ...READING });
    show();
    readLink();
    const search = await screen.findByLabelText('Muu liik\u2026');
    fireEvent.change(search, { target: { value: 'siidis' } });
    fireEvent.click(button('Siidisaba'));
    expect(await screen.findByText('Detsembris 40 vaatlust alates 2023. aastast.')).toBeTruthy();
    expect(calls('check_sighting_species')).toEqual([{ p_names: ['Siidisaba'], p_on: '2026-12-25' }]);
    expect(button('Lisa kaardile')).toHaveProperty('disabled', false);
  });

  it('shows Liigiinfo of a choice without choosing it', async () => {
    answer({ ok: true, existing: null, ...READING });
    show();
    readLink();
    fireEvent.click(await screen.findByRole('button', { name: 'Liigiinfo: Must-lepalind' }));
    expect(await screen.findByText('Emaslind on hall.')).toBeTruthy();
    expect(calls('save_app_sighting')).toHaveLength(0);
  });

  it('a new place must be found on the map and chosen', async () => {
    answer({ ok: true, existing: null, ...READING, species: { sure: true, choices: [MUST], hint: null } });
    show();
    readLink();
    fireEvent.change(await screen.findByLabelText('Koht'), { target: { value: 'Virtsu' } });
    expect(button('Otsi enne koht')).toHaveProperty('disabled', true);
    answer({ ok: true, places: [
      { name: 'Virtsu alevik', kind: 'village', area: 'L\u00e4\u00e4neranna vald', county: 'P\u00e4rnu maakond', lat: 58.57, lon: 23.54, radius: 2900 },
      { name: 'Virtsu k\u00fcla', kind: 'village', area: 'Peipsi\u00e4\u00e4re vald', county: 'Tartu maakond', lat: 58.62, lon: 27.13, radius: 1000 },
    ] });
    fireEvent.click(button('Otsi'));
    fireEvent.click(await screen.findByRole('button', { name: /Virtsu alevik/ }));
    fireEvent.click(button('Lisa kaardile'));
    await waitFor(() => expect(calls('save_app_sighting')[0]).toMatchObject({ p: { place_kind: 'village', place: 'Virtsu alevik', county: 'P\u00e4rnu maakond', radius: 2900 } }));
  });
});

describe('Lisa vaatlus lingist: other ways', () => {
  it('asks for the link first, also for a screenshot or text', () => {
    show();
    for (const name of ['Loe postitust', 'Lisa ekraanipilt', 'Kleebi tekst']) {
      fireEvent.click(button(name));
      expect(screen.getByRole('alert').textContent).toBe('Kleebi k\u00f5igepealt postituse link.');
    }
    expect(db.invoke).not.toHaveBeenCalled();
  });

  it('a post that needs a sign-in goes on with a screenshot', async () => {
    answer({ ok: false, error: 'not_readable', reason: 'login' });
    show();
    readLink();
    expect(await screen.findByText(/ei n\u00e4idata sisse logimata/)).toBeTruthy();
    answer({ ok: true, existing: null, ...READING, from: 'screenshot', text: null });
    fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['x'], 'shot.png', { type: 'image/png' })] } });
    expect(await screen.findByText('Kontrolli ja lisa')).toBeTruthy();
    expect(db.invoke.mock.calls[1][1].body).toEqual({ url: LINK, image: expect.stringMatching(/^data:image\/jpeg;base64,/) });
  });

  it('can be filled in by hand; without a place it goes to the list only', async () => {
    answer({ ok: false, error: 'not_readable', reason: 'http_500' });
    show();
    readLink();
    expect(await screen.findByText(/Postituse avamine eba\u00f5nnestus/)).toBeTruthy();
    fireEvent.click(button(/^T\u00e4ida ise/));
    fireEvent.change(await screen.findByLabelText('Muu liik\u2026'), { target: { value: 'siidis' } });
    fireEvent.click(button('Siidisaba'));
    await waitFor(() => expect(button('Vali enne kuup\u00e4ev')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Kuup\u00e4ev'), { target: { value: '2026-12-29' } });
    fireEvent.click(button('Lisa nimekirja'));
    await waitFor(() => expect(calls('save_app_sighting')[0]).toMatchObject({ p: { species: 'Siidisaba', date: '2026-12-29', count: null, place_kind: 'none', lat: null } }));
  });

  it('opens the earlier entry when the post is already here', async () => {
    answer({ ok: true, existing: 'id-1', link: READING.link });
    show();
    readLink();
    expect(await screen.findByText('25.12.2026, Viljandimaa')).toBeTruthy();
    fireEvent.click(button('Ava vaatlus'));
    expect(await screen.findByText('Muuda vaatlust')).toBeTruthy();
    fireEvent.click(button('Salvesta'));
    await waitFor(() => expect(calls('save_app_sighting')[0]).toMatchObject({ p: { id: 'id-1', species: 'Must-lepalind' } }));
  });

  it('says what is wrong: not a post, no access, no answer', async () => {
    show();
    for (const [reply, words] of [
      [{ data: { ok: false, error: 'unknown_link' }, error: null }, /ei ole Facebooki ega Instagrami/],
      [{ data: null, error: { context: { status: 403 } } }, /ainult adminid/],
      [{ data: null, error: { message: 'offline' } }, /Midagi l\u00e4ks valesti/],
    ] as const) {
      db.invoke.mockResolvedValueOnce(reply);
      readLink();
      expect(await screen.findByText(words)).toBeTruthy();
      expect(screen.getByLabelText('Postituse link')).toHaveProperty('value', LINK);
    }
  });

  it('forgets an answer that comes after the sheet was closed', async () => {
    let done: (v: unknown) => void = () => undefined;
    db.invoke.mockReturnValueOnce(new Promise((r) => { done = r; }));
    show();
    readLink();
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    done({ data: { ok: true, existing: null, ...READING }, error: null });
    await Promise.resolve();
    expect(screen.queryByText('Kontrolli ja lisa')).toBeNull();
    expect(screen.getByLabelText('Postituse link')).toHaveProperty('value', '');
  });
});

describe('Lisatud vaatlused', () => {
  it('offers to hide a marker when Elurikkus has the same bird, and hides nothing by itself', async () => {
    rows = [{ ...ROW, match: { source: 'Elurikkus', date: '2026-12-26', place: 'Paide linn' } }];
    show();
    fireEvent.click(await screen.findByRole('button', { name: /Lisatud vaatlused/ }));
    expect(await screen.findByText('Elurikkuses on sama lind.')).toBeTruthy();
    expect(calls('hide_app_sighting')).toHaveLength(0);
    fireEvent.click(button('J\u00e4ta alles'));
    await waitFor(() => expect(calls('hide_app_sighting')).toEqual([{ p_id: 'id-1', p_hide: false }]));
  });

  it('deletes only after a question', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: /Lisatud vaatlused/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Kustuta: Must-lepalind' }));
    expect(calls('delete_app_sighting')).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Kustuta' }));
    await waitFor(() => expect(calls('delete_app_sighting')).toEqual([{ p_id: 'id-1' }]));
  });
});

describe('sighting form rules', () => {
  const form = formFromReading({ ...READING, species: { sure: true, choices: [MUST], hint: null } });
  it('says what is missing, one thing at a time', () => {
    expect(missing(form, '2026-12-30')).toBeNull();
    expect(missing({ ...form, picked: null }, '2026-12-30')).toBe('Vali enne liik');
    for (const date of ['', '2026-12-31', '1999-12-31']) expect(missing({ ...form, date }, '2026-12-30')).toBe('Vali enne kuup\u00e4ev');
    expect(missing({ ...form, placeInput: 'Paide' }, '2026-12-30')).toBe('Otsi enne koht');
  });

  it('a place that the map did not find is never saved without asking', () => {
    const lost = formFromReading({ ...READING, place: { kind: 'none', text: 'Virtsu', county: null, lat: null, lon: null, radius: null } });
    expect(lost.placeInput).toBe('Virtsu');
    expect(placeIsOpen(lost)).toBe(true);
    expect(placeToSave({ ...lost, placeInput: '' })).toMatchObject({ kind: 'none', text: null });
  });

  it('a screenshot adds to the form, and what was changed by hand stays', () => {
    const first = formFromReading(READING);
    const next = formFromReading({ ...READING, text: null, count: 2, date: '2026-12-24', species: { sure: true, choices: [MUST], hint: null } });
    expect(mergeForms(first, first, next)).toMatchObject({ picked: 'Must-lepalind', count: '2', date: '2026-12-24', text: READING.text });
    const mine = { ...first, picked: 'Aed-lepalind', count: '5', note: 'Minu' };
    const merged = mergeForms(first, mine, next);
    expect(merged).toMatchObject({ picked: 'Aed-lepalind', sure: false, count: '5', note: 'Minu', date: '2026-12-24' });
    expect(merged.choices.map((c) => c.name)).toEqual(['Must-lepalind', 'Aed-lepalind']);
    expect(emptyForm(LINK).manual).toBe(true);
  });

  it('gives a protected bird no exact point', () => {
    const exact: Place = { kind: 'exact', text: 'Haeska linnutorn', county: 'L\u00e4\u00e4ne maakond', lat: 58.7794357, lon: 23.6591704, radius: null };
    const at = { ...form, place: exact, placeInput: 'Haeska linnutorn' };
    expect(placeToSave(at)).toEqual(exact);
    expect(placeToSave({ ...at, choices: [{ ...MUST, protected: true }] })).toEqual({ ...exact, kind: 'village', radius: 3000, lat: 58.78, lon: 23.66 });
  });

  it('opens a saved sighting unchanged', () => {
    expect(inputFromForm(formFromSighting(ROW))).toMatchObject({ id: 'id-1', species: 'Must-lepalind', date: '2026-12-25', count: 1, place: COUNTY });
    for (const count of ['0', '250000']) expect(missing({ ...form, count }, '2026-12-30')).toBe('Paranda lindude arv');
    expect(inputFromForm({ ...form, count: '' }).count).toBeNull();
  });

  it('finds a species by any part of its name, the beginning first', () => {
    expect(findSpecies('lepalind', ['Aed-lepalind', 'Lepalind', 'Siidisaba'])).toEqual(['Lepalind', 'Aed-lepalind']);
    expect(findSpecies('s')).toEqual([]);
    expect(findSpecies('KASSIK')).toEqual(['Kassikakk']);
  });

  it('writes Estonian dates, counties and places', () => {
    expect(dayText('2026-12-05')).toBe('05.12.2026');
    expect(countyText('Ida-Viru maakond')).toBe('Ida-Virumaa');
    expect(seasonText({ month: 1 }, '2026-05-01')).toBe('Mais 1 vaatlus alates 2023. aastast.');
    expect(seasonText({ month: 0 }, '2026-12-01')).toBe('Detsembris pole alates 2023. aastast \u00fchtegi vaatlust.');
    expect(statusText(ROW)).toBe('Kaardil kuni 24. jaanuarini');
    expect(placeText({ ...COUNTY, kind: 'village', text: 'Haeska' })).toBe('Kaardile tuleb ring selle koha \u00fcmber (Viljandimaa).');
  });
});
