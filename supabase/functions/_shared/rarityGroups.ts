// supabase/functions/_shared/rarityGroups.ts
// P210b: rarity alert groups (new / mega / super / near), Premium only. Pure functions; tests in
// src/test/rarityGroups.test.ts. What is due is decided by public.rarity_alert_commit; here the input
// and the texts are built, and the sender picks what each device gets.

import { type BirdNameEntry, ebirdNameCandidates, type UnlistedRecord, unlistedCandidates } from "./unlistedAlerts.ts";

export type AlertGroup = "new" | "mega" | "super" | "near";
export type SpeciesInput = { readonly n: string; readonly s: string | null; readonly l: string };
export type ExtraInput = {
  readonly src: "elurikkus" | "ebird";
  readonly id: string;
  readonly n: string;
  readonly s: string | null;
  readonly t: string;
  readonly county: string | null;
  readonly place: string | null;
  readonly lat: number | null;
  readonly lon: number | null;
};
export type EbirdCacheRow = {
  readonly species_code: string | null;
  readonly species_name: string;
  readonly t: string;
  readonly sub_id?: string | null;
  readonly location_name?: string | null;
  readonly lat?: number | null;
  readonly lon?: number | null;
};
export type DueRow = {
  readonly species_name: string;
  readonly groups: readonly AlertGroup[];
  readonly county: string | null;
  readonly place: string | null;
  readonly obs_date: string;
  readonly src: "elurikkus" | "ebird";
  readonly slot: number;
  /** P219: the page of this find. */
  readonly find_id?: string | null;
};
export type PushItem = {
  readonly species: string;
  readonly groups: readonly string[];
  readonly title: string;
  readonly body: string;
  readonly tag: string;
  readonly url?: string;
};

const key = (s: string): string => s.trim().normalize("NFC").toLowerCase();

// The levels file holds about 450 species, 155 of them mega or super. A file far below that is broken.
const MIN_SPECIES = 300;
const MIN_TOP_LEVEL = 80;

/** Every species of the app with its Latin name and level; null when the levels file looks broken (then no groups, bells go on). */
export const speciesInput = (
  meta: unknown,
  custom: unknown,
  names: readonly BirdNameEntry[],
): SpeciesInput[] | null => {
  const items = (meta as { items?: unknown } | null)?.items;
  if (!items || typeof items !== "object" || Array.isArray(items)) return null;
  const latin = new Map<string, string>();
  for (const n of names) if (n.latin.length > 0 && !latin.has(key(n.et))) latin.set(key(n.et), n.latin[0]);
  const out = new Map<string, SpeciesInput>();
  const add = (name: string, raw: { rarityLevel?: unknown; scientificName?: unknown } | null): void => {
    const n = name.trim().normalize("NFC");
    if (!n || out.has(n)) return;
    const sci = typeof raw?.scientificName === "string" ? raw.scientificName.trim() : "";
    const level = typeof raw?.rarityLevel === "string" ? raw.rarityLevel.trim().toLowerCase() : "";
    out.set(n, { n, s: sci || latin.get(key(n)) || null, l: level || "none" });
  };
  for (const [name, raw] of Object.entries(items)) add(name, raw as { rarityLevel?: unknown } | null);
  const customItems = (custom as { items?: unknown } | null)?.items;
  if (Array.isArray(customItems)) for (const name of customItems) if (typeof name === "string") add(name, null);
  const list = [...out.values()];
  const top = list.filter((x) => x.l === "mega" || x.l === "super").length;
  return list.length >= MIN_SPECIES && top >= MIN_TOP_LEVEL ? list : null;
};

/** eBird rows and Elurikkus species outside the server list. An Elurikkus place is never carried here, only the county. */
export const extraInput = (
  ebird: readonly EbirdCacheRow[],
  unlisted: unknown,
  codeEt: Readonly<Record<string, string>>,
  names: readonly BirdNameEntry[],
): ExtraInput[] => {
  const out: ExtraInput[] = [];
  for (const r of ebird) {
    if (!r.sub_id || !r.species_code) continue;
    const n = Object.prototype.hasOwnProperty.call(codeEt, r.species_code)
      ? codeEt[r.species_code]
      : ebirdNameCandidates([r], names).candidates[0]?.species_name;
    if (!n) continue;
    out.push({
      src: "ebird", id: `${r.sub_id}|${r.species_code}`, n, s: null, t: r.t, county: null,
      place: r.location_name ?? null, lat: r.lat ?? null, lon: r.lon ?? null,
    });
  }
  for (const r of Array.isArray(unlisted) ? unlisted as (Partial<UnlistedRecord> | null)[] : []) {
    if (typeof r?.id !== "string" || !r.id) continue;
    const hit = unlistedCandidates([r], names)[0];
    if (!hit) continue;
    out.push({
      src: "elurikkus", id: r.id, n: hit.species_name, s: r.latin ?? null, t: hit.t,
      county: typeof r.county === "string" ? r.county : null, place: null, lat: null, lon: null,
    });
  }
  return out;
};

/** Species whose bell is replaced by a group: every mega and super, plus what is due now (a species new for Estonia). */
export const coveredGroups = (species: readonly SpeciesInput[], due: readonly DueRow[]): Record<string, AlertGroup[]> => {
  const out: Record<string, AlertGroup[]> = {};
  for (const s of species) if (s.l === "mega" || s.l === "super") out[s.n] = [s.l];
  for (const d of due) out[d.species_name] = [...new Set([...(out[d.species_name] ?? []), ...d.groups])];
  return out;
};

const TITLE: Record<"new" | "mega" | "super", string> = {
  new: "Eestile uus liik",
  mega: "Megaharuldus",
  super: "Superharuldus",
};

/** Push texts. A protected species shows its county and date only, whatever the database returned. */
export const dueItems = (due: readonly DueRow[], protectedNames: ReadonlySet<string>): PushItem[] =>
  due.map((d) => {
    const isNew = d.groups.includes("new");
    const kind = isNew ? "new" : d.groups.includes("mega") ? "mega" : "super";
    const hidden = protectedNames.has(key(d.species_name));
    const [, m, day] = d.obs_date.slice(0, 10).split("-");
    // Some Elurikkus places start with their county already.
    const place = hidden ? null : d.county && d.place?.startsWith(`${d.county}, `) ? d.place.slice(d.county.length + 2) : d.place;
    const where = [place, d.county, `${day}.${m}`].filter((x): x is string => !!x).join(", ");
    const source = `Allikas: ${d.src === "ebird" ? "eBird" : "Elurikkus"}`;
    const second = hidden ? "T\u00e4pset kohta ei n\u00e4idata." : isNew ? `Kinnitamata. ${source}` : source;
    return {
      species: d.species_name,
      groups: d.groups,
      title: `${TITLE[kind]}: ${d.species_name.toLowerCase()}`,
      body: `${where}\n${second}`,
      tag: ["rare", d.species_name, d.county ?? "", d.obs_date.slice(0, 10), d.slot].join("-").replace(/\s+/g, "_"),
      url: d.find_id ? `/leid/${d.find_id}` : "/leiud",
    };
  });

// ---- sender side ----

export const MAX_ITEMS_PER_DEVICE = 10;

/** Request body to push items; null when one of them is not usable. */
export const parseItems = (v: unknown): PushItem[] | null => {
  if (!Array.isArray(v) || v.length === 0) return null;
  const ok = (v as (Partial<PushItem> | null)[]).every((i) =>
    i !== null && typeof i === "object" && !!i.species && [i.species, i.title, i.body, i.tag].every((x) => typeof x === "string") &&
    Array.isArray(i.groups) && i.groups.length > 0 && i.groups.every((g) => typeof g === "string") &&
    (i.url === undefined || typeof i.url === "string")
  );
  return ok ? v as PushItem[] : null;
};

/** What one device gets: the items of its groups, or one summary when there are too many. */
export const itemsForDevice = (items: readonly PushItem[], groups: readonly string[]): PushItem[] => {
  const mine = items.filter((i) => i.groups.some((g) => groups.includes(g)));
  if (mine.length <= MAX_ITEMS_PER_DEVICE) return mine;
  const names = [...new Set(mine.map((i) => i.species.toLowerCase()))];
  const rest = names.length - 5;
  return [{
    species: mine[0].species,
    groups,
    title: `${mine.length} uut haruldust`,
    body: names.slice(0, 5).join(", ") + (rest > 0 ? ` ja veel ${rest} liiki` : ""),
    tag: `rare-summary-${mine[0].tag}`,
    url: "/leiud",
  }];
};

/** Bell species for a device, without those its groups already cover (one push only). */
export const bellSpecies = (
  species: readonly string[],
  subscribed: readonly string[],
  groups: readonly string[],
  covered: Readonly<Record<string, readonly string[]>>,
): string[] =>
  species.filter((s) => subscribed.includes(s) && !(Object.prototype.hasOwnProperty.call(covered, s) && covered[s].some((g) => groups.includes(g))));

/** Avatar keys to look up, best first. */
export const avatarKeys = (name: string): string[] => [`linnuliigid:${name}`, name, `rariliin:${name}`];
