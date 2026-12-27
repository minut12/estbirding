// src/features/board/appInfo.ts
// P226e: what the app adds to a bug report: version, the page used before Pesa, and the kind of device. No location.
import { APP_VERSION } from '@/lib/version';
import type { AppInfo, BoardTopic } from './boardApi';

type Page = { readonly name: string; readonly topic: BoardTopic };
const PAGES: Readonly<Record<string, Page>> = {
  'linnuliigid-ee': { name: 'Linnuliigid', topic: 'linnuliigid' },
  europe: { name: 'Euroopa', topic: 'euroopa' },
  rariliin: { name: 'Rariliin', topic: 'rariliin' },
  ulevaade: { name: '\u00dclevaade', topic: 'ulevaade' },
  uudised: { name: 'Uudised', topic: 'uudised' },
  '\u00fcritused': { name: '\u00dcritused', topic: 'uritused' },
};
const PESA: Page = { name: 'Pesa', topic: 'muu' };
let last: Page = PESA;

/** Called with every tab except Pesa; the map counts as the map that is open. */
export function rememberPage(tab: string, mapId: string): void {
  last = tab === 'kaart' ? PAGES[mapId] ?? { name: 'Kaart', topic: 'kaart' } : PAGES[tab] ?? PESA;
}
export const lastPage = (): Page => last;

/** "Android, Chrome 143, 400x775" */
export function deviceText(ua: string, width: number, height: number): string {
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = ([['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]] as const)
    .flatMap(([name, re]) => { const m = re.exec(ua); return m ? [`${name} ${m[1]}`] : []; })[0];
  return [os, browser, `${width}x${height}`].filter(Boolean).join(', ');
}

export const appInfo = (): AppInfo => ({
  version: APP_VERSION.slice(0, 16).replace('T', ' '),
  page: last.name,
  device: deviceText(navigator.userAgent, window.innerWidth, window.innerHeight),
});
