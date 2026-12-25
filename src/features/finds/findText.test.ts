import { describe, expect, it } from 'vitest';
import { datesText, errorText, factsText, firstName, levelLabel, markTime, messageTime, openUntil, sourceText, statusText, unreadBadge, unreadText, whereShort, whereText } from './findText';
import { findsRoute } from './findsRoute';
import { FindError, type Find } from './findsApi';

const NOW = new Date('2026-12-24T18:30:00Z');
const find = (over: Partial<Find> = {}): Find => ({
  id: 'x', species: 'Kirjuhahk', county: 'Harju maakond', groups: ['super'], first: '2026-12-22', last: '2026-12-24', src: 'elurikkus',
  protected: false, place: 'Laok\u00fcla', lat: 59, lon: 24, open: true, observers: 19, birds: 1, time: '2026-12-24T09:20:00+00:00',
  like: 0, going: 0, seen: 0, missed: 0, mine: [], messages: 0, newTexts: 0, newPhotos: 0, reports: null, ...over,
});

describe('find texts', () => {
  it('shows day, Tallinn clock, birds, observers and source', () => {
    expect(factsText(find(), NOW)).toBe('T\u00e4na kell 11.20, 1 lind, 19 vaatlejat');
    expect(factsText(find({ last: '2026-12-23', time: null, birds: 2, observers: 1 }), NOW)).toBe('Eile, 2 lindu, 1 vaatleja');
    expect(factsText(find({ src: 'ebird', time: null, birds: null, observers: null }), NOW)).toBe('T\u00e4na');
  });
  it('leaves out a midnight clock (the observer gave no time)', () => {
    expect(factsText(find({ time: '2026-12-23T22:00:00+00:00' }), NOW)).not.toContain('kell');
  });
  it('turns the day at midnight in Tallinn, not in UTC', () => {
    expect(factsText(find({ time: null }), new Date('2026-12-24T22:30:00Z'))).toMatch(/^Eile/);
  });
  it('says only the day and source for a protected species', () => {
    const f = find({ protected: true, open: false, place: null, county: 'Rapla maakond' });
    expect(whereText(f)).toBe('Rapla maakond');
    expect(factsText(f, NOW)).toBe('Viimati n\u00e4htud t\u00e4na');
    expect(statusText(f)).toBe('Kaitsealune liik');
  });
  it('names the county once and survives an unknown place', () => {
    expect(whereText(find({ place: 'Harju maakond, Keila linn' }))).toBe('Keila linn, Harju maakond');
    expect(whereText(find({ place: null, county: null }))).toBe('Asukoht teadmata');
  });
  it('says where it comes from and how long the chat is open', () => {
    expect(sourceText(find())).toBe('Allikas: Elurikkus');
    expect(sourceText(find({ src: 'ebird' }))).toBe('Kinnitamata. Allikas: eBird');
    expect(openUntil(find())).toBe('avatud 29. detsembrini');
    expect(openUntil(find({ last: '2026-12-30' }))).toBe('avatud 4. jaanuarini');
    expect(openUntil(find({ first: '2026-12-12' }))).toBe('avatud 26. detsembrini');
    expect(whereShort(find({ county: 'L\u00e4\u00e4ne-Viru maakond' }))).toBe('Laok\u00fcla, L\u00e4\u00e4ne-Virumaa');
  });
  it('gives list dates and status', () => {
    expect(datesText(find(), NOW)).toBe('T\u00e4na, 19 vaatlejat');
    expect(datesText(find({ first: '2026-11-07', last: '2026-11-09' }), NOW)).toBe('07.11\u201309.11, 19 vaatlejat');
    expect(datesText(find({ first: '2026-11-09', last: '2026-11-09', observers: null }), NOW)).toBe('09.11');
    expect(statusText(find({ going: 2, messages: 3 }))).toBe('2 on teel, 3 s\u00f5numit');
    expect(statusText(find())).toBe('Vestlus on avatud');
    expect(statusText(find({ open: false }))).toBe('Vestlus suletud');
    expect(levelLabel(find({ groups: ['new', 'mega'] }))).toBe('Eestile uus liik');
  });
  it('dates older messages', () => {
    expect(messageTime('2026-12-24T09:42:00Z', NOW)).toBe('11.42');
    expect(messageTime('2026-12-22T09:42:00Z', NOW)).toBe('22.12 kell 11.42');
  });
  it('counts unread messages and photos', () => {
    expect(unreadText(find())).toBe('');
    expect(unreadText(find({ newTexts: 1 }))).toBe('1 uus s\u00f5num');
    expect(unreadText(find({ newPhotos: 3 }))).toBe('3 uut pilti');
    expect(unreadText(find({ newTexts: 2, newPhotos: 1 }))).toBe('2 uut s\u00f5numit ja 1 uus pilt');
    expect(unreadBadge(find({ newTexts: 2, newPhotos: 1 }))).toBe('3 uut');
    expect(unreadBadge(find({ newPhotos: 1 }))).toBe('1 uus');
  });
  it('gives the day and clock of a mark', () => {
    expect(markTime('2026-12-24T10:40:00Z', NOW)).toBe('T\u00e4na kell 12.40');
    expect(markTime('2026-12-23T22:30:00Z', NOW)).toBe('T\u00e4na kell 00.30');
    expect(markTime('2026-12-23T10:40:00Z', NOW)).toBe('Eile kell 12.40');
    expect(markTime('2026-12-20T10:40:00Z', NOW)).toBe('20.12 kell 12.40');
  });
  it('explains known errors and falls back to the connection', () => {
    expect(errorText(new FindError('chat_closed'))).toBe('Vestlus on suletud.');
    expect(errorText(new Error('x'))).toContain('Proovi uuesti');
  });
  it('takes the first name from the Elurikkus observer name', () => {
    expect(firstName('  Mari Maasikas ')).toBe('Mari');
    expect(firstName('Mari-Liis Tamm')).toBe('Mari-Liis');
    expect(firstName('')).toBe('');
    expect(firstName('M. Tamm')).toBe('M.');
  });
  it('knows its own addresses', () => {
    expect(findsRoute('/leiud')).toEqual({ view: 'list' });
    expect(findsRoute('/leid/abc/')).toEqual({ view: 'find', id: 'abc' });
    expect(findsRoute('/')).toBeNull();
    expect(findsRoute('/leid')).toBeNull();
  });
});
