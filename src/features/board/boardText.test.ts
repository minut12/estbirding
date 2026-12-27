// src/features/board/boardText.test.ts
import { describe, expect, it } from 'vitest';
import type { BoardItem } from './boardApi';
import { deviceText, lastPage, rememberPage } from './appInfo';
import { boardRoute, newKind } from './boardRoute';
import { agoText, errorText, NO_FILTER, pickItems, similarItems, statusText, voteLabel, voteWord } from './boardText';

const item = (o: Partial<BoardItem>): BoardItem => ({
  id: 'a', kind: 'idea', title: 'Linnu h\u00e4\u00e4l', body: '', topic: 'kaart', status: 'new', at: '2026-12-20T10:00:00Z', mine: false, name: 'Mari',
  mergedInto: null, votes: 1, voted: false, comments: 0, ...o,
});

describe('board texts', () => {
  it('has its own status words for bugs', () => {
    expect(statusText('planned', 'idea')).toBe('Plaanis');
    expect(statusText('planned', 'bug')).toBe('Kinnitatud');
    expect(statusText('not_needed', 'bug')).toBe('Ei ole viga');
  });
  it('counts calendar days in Estonia', () => {
    const now = new Date('2026-12-27T22:30:00Z'); // 28 Dec 00.30 in Tallinn
    expect(agoText('2026-12-27T22:10:00Z', now)).toBe('t\u00e4na');
    expect(agoText('2026-12-27T21:50:00Z', now)).toBe('eile');
    expect(agoText('2026-12-25T10:00:00Z', now)).toBe('3 p\u00e4eva tagasi');
    expect(agoText('2026-10-01T10:00:00Z', now)).toBe('01.10.2026');
  });
  it('says what a vote means', () => {
    expect(voteWord(item({ kind: 'bug' }))).toBe('Mul on sama viga');
    expect(voteWord(item({ voted: true }))).toBe('Sinu h\u00e4\u00e4l on antud');
    expect(voteLabel(item({ votes: 1 }))).toBe('H\u00e4\u00e4leta: Linnu h\u00e4\u00e4l. 1 h\u00e4\u00e4l');
    expect(voteLabel(item({ votes: 2 }))).toBe('H\u00e4\u00e4leta: Linnu h\u00e4\u00e4l. 2 h\u00e4\u00e4lt');
  });
  it('explains errors', () => {
    expect(errorText({ code: 'blocked' })).toContain('peatatud');
    expect(errorText(new TypeError('x'))).toContain('\u00dchendus katkes');
  });
});

describe('pickItems', () => {
  const items = [
    item({ id: 'old', votes: 3, at: '2026-12-01T10:00:00Z', topic: 'pesa', mine: true }),
    item({ id: 'new', votes: 3, at: '2026-12-20T10:00:00Z', status: 'done' }),
    item({ id: 'few', votes: 1, at: '2026-12-25T10:00:00Z', title: '\u00d6\u00d6RETK kaardil', body: 'tume' }),
    item({ id: 'bug', kind: 'bug', votes: 9 }),
  ];
  const ids = (...a: Parameters<typeof pickItems> extends [unknown, ...infer R] ? R : never) => pickItems(items, ...a).map((i) => i.id);
  it('sorts by votes, then newest', () => expect(ids('idea', NO_FILTER, '', 'top')).toEqual(['new', 'old', 'few']));
  it('sorts by date', () => expect(ids('idea', NO_FILTER, '', 'latest')).toEqual(['few', 'new', 'old']));
  it('keeps ideas and bugs apart', () => expect(ids('bug', NO_FILTER, '', 'top')).toEqual(['bug']));
  it('filters by status, topic and own', () => {
    expect(ids('idea', { ...NO_FILTER, status: 'done' }, '', 'top')).toEqual(['new']);
    expect(ids('idea', { ...NO_FILTER, topic: 'pesa' }, '', 'top')).toEqual(['old']);
    expect(ids('idea', { ...NO_FILTER, mine: true }, '', 'top')).toEqual(['old']);
  });
  it('finds every word, in any case', () => {
    expect(ids('idea', NO_FILTER, ' \u00f6\u00f6  tume ', 'top')).toEqual(['few']);
    expect(ids('idea', NO_FILTER, '\u00f6\u00f6 hele', 'top')).toEqual([]);
  });
  it('does not change its input', () => expect(items[0].id).toBe('old'));
});

describe('boardRoute', () => {
  it('reads the id', () => {
    expect(boardRoute('/ideed/abc')).toBe('abc');
    expect(boardRoute('/ideed/abc/')).toBe('abc');
    expect(boardRoute('/ideed')).toBeNull();
    expect(newKind('uus-viga')).toBe('bug');
    expect(newKind('abc')).toBeNull();
    expect(boardRoute('/leid/abc')).toBeNull();
  });
});

describe('similarItems', () => {
  const items = [item({ id: 'a', title: 'Linnu h\u00e4\u00e4l liigi juurde', votes: 1 }), item({ id: 'b', title: 'Linnud kaardil', votes: 5 }), item({ id: 'c', kind: 'bug', title: 'Linnu h\u00e4\u00e4l' }), item({ id: 'd', title: 'Kaart v\u00f5iks olla tume' }), item({ id: 'e', title: 'Linnu h\u00e4\u00e4l', hidden: 'admin' })];
  const ids = (title: string) => similarItems(items, 'idea', title).map((i) => i.id);
  it('finds other forms of the same words, best match first', () => expect(ids('Linnulaulu h\u00e4\u00e4led')).toEqual(['a', 'b']));
  it('ignores short and common words', () => { expect(ids('v\u00f5iks ka nii')).toEqual([]); expect(ids('')).toEqual([]); });
});

describe('app details of a bug', () => {
  it('names the device', () => {
    expect(deviceText('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 400, 775)).toBe('Android, Chrome 143, 400x775');
    expect(deviceText('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1', 390, 844)).toBe('iOS, Safari 19, 390x844');
    expect(deviceText('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0', 1280, 800)).toBe('Windows, Edge 143, 1280x800');
    expect(deviceText('', 1, 2)).toBe('1x2');
  });
  it('remembers the page before Pesa', () => {
    rememberPage('kaart', 'europe');
    expect(lastPage()).toEqual({ name: 'Euroopa', topic: 'euroopa' });
    rememberPage('kaart', 'usa-co');
    expect(lastPage().topic).toBe('kaart');
  });
});
