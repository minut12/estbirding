// src/lib/birdOfYear.ts
// P204a: Estonian bird of the year (EOU "aasta lind"), one row per year. The app
// highlights it on the maps (gold pins), in the species list, Koik liigid, the
// species card and Kevadranne. The year follows the Tallinn calendar at runtime,
// so production switches on 1 January by itself; a build with ICON_YEAR (the main
// branch deploy) previews that year instead. Next year = one more row here.
import { resolveBrandYear } from './brandYear';

declare const __ICON_YEAR__: string;

export type BirdOfYear = {
  readonly year: number;
  readonly nameEt: string;
  readonly slug: string;
  readonly latin: string;
  /** Partitive singular, lower case (Ulevaade: "Ootame tanavust esimest ..."). */
  readonly partitive: string;
};

export const BIRDS_OF_YEAR: readonly BirdOfYear[] = [
  { year: 2026, nameEt: 'Piiritaja', slug: 'piiritaja', latin: 'Apus apus', partitive: 'piiritajat' },
  { year: 2027, nameEt: 'Peoleo', slug: 'peoleo', latin: 'Oriolus oriolus', partitive: 'peoleod' },
];

export const birdOfYearFor = (year: number): BirdOfYear | null =>
  BIRDS_OF_YEAR.find((b) => b.year === year) ?? null;

const buildYearOverride = (): string | undefined =>
  typeof __ICON_YEAR__ !== 'undefined' && __ICON_YEAR__ ? __ICON_YEAR__ : undefined;

export const currentBirdOfYear = (now: Date = new Date(), override: string | undefined = buildYearOverride()): BirdOfYear | null =>
  birdOfYearFor(resolveBrandYear(override, now));
