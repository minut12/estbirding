// src/test/boardGuide.test.ts
// P226h: the guide (a plain script for the maps) names the same statuses as the app, and its button can open the topic.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STATUSES, statusText } from '@/features/board/boardText';

const decode = (html: string): string => { const t = document.createElement('textarea'); t.innerHTML = html; return t.value; };
const guide = decode(readFileSync('public/maps/shared/eb-guide.js', 'utf8'));

it.each([['Ideede olekud', 'idea'], ['Vigade olekud', 'bug']] as const)('%s', (title, kind) => {
  const words = STATUSES.map((s) => statusText(s, kind));
  expect(guide).toContain(`['${title}','${words.slice(0, -1).join(', ')} ja ${words.at(-1)}.']`);
});
it('has the topic that the button of the page opens', () => expect(guide).toContain("{id:'ideed',"));
