// supabase/functions/_shared/unlistedAlerts.ts
// P210a: bell alerts for real species that the server's fixed tables do not know (species added by hand
// in the app, or new to Estonia). Pure functions; tests in src/test/unlistedAlerts.test.ts.
// Only a name and a date leave the feed: protected species must never carry a place here.

export type BirdNameEntry = { readonly et: string; readonly latin: readonly string[]; readonly english: readonly string[] };
export type FeedRecord = {
  readonly common_name_est?: string | null;
  readonly taxon_name?: string | null;
  readonly taxon_rank?: string | null;
  readonly event_date?: string | null;
  readonly id?: string | number | null;
  readonly county?: string | null;
};
export type UnlistedSighting = { readonly species_name: string; readonly latin: string; readonly rank: string; readonly t: string };
/** P210b: one record with its id and county (never a place) for the alert groups. */
export type UnlistedRecord = UnlistedSighting & { readonly id: string; readonly county: string | null };
export type UnlistedCandidate = { readonly species_name: string; readonly t: string; readonly src: "elurikkus" | "ebird" };
export type EbirdUnmapped = { readonly species_code: string | null; readonly species_name: string; readonly t: string };

/** A real calendar date, today or earlier (YYYY-MM-DD). A typo such as 2027 would otherwise silence that bell until then. */
const isPastDate = (t: string, today: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || t > today) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
};

const norm = (s: string): string => s.trim().normalize("NFC").toLowerCase();

/** Name as the app and push_subscriptions store it: NFC, first letter upper case. */
const bellName = (s: string): string => {
  const n = s.trim().normalize("NFC");
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/** Feed records at species or subspecies rank whose name is not in listedLc. today = Europe/Tallinn. */
export const collectUnlistedRecords = (
  records: readonly FeedRecord[],
  listedLc: ReadonlySet<string>,
  today: string,
): UnlistedRecord[] => {
  const out: UnlistedRecord[] = [];
  for (const r of records) {
    const key = norm(String(r.common_name_est ?? ""));
    if (!key || listedLc.has(key)) continue;
    const rank = String(r.taxon_rank ?? "");
    if (rank !== "Species" && rank !== "Subspecies") continue;
    const latin = String(r.taxon_name ?? "").trim();
    const t = String(r.event_date ?? "").slice(0, 10);
    if (!isPastDate(t, today)) continue;
    out.push({ species_name: bellName(key), latin, rank, t, id: r.id == null ? "" : String(r.id), county: r.county?.trim() || null });
  }
  return out;
};

/** The same, one row per name and Latin name with the newest date: name and date only, for the bells. */
export const collectUnlisted = (
  records: readonly FeedRecord[],
  listedLc: ReadonlySet<string>,
  today: string,
): UnlistedSighting[] => {
  const byKey = new Map<string, UnlistedSighting>();
  for (const { species_name, latin, rank, t } of collectUnlistedRecords(records, listedLc, today)) {
    const id = `${species_name}|${latin}`;
    const prev = byKey.get(id);
    if (!prev || t > prev.t) byKey.set(id, { species_name, latin, rank, t });
  }
  return [...byKey.values()];
};

/**
 * Drops names that are not species: a group name ("vares" for Corvus corone) is not in the name list
 * while its Latin name is, under another Estonian name. A name and Latin name both unknown = a new species, kept.
 */
export const unlistedCandidates = (rows: unknown, names: readonly BirdNameEntry[]): UnlistedCandidate[] => {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const latinByEt = new Map<string, Set<string>>();
  const knownLatin = new Set<string>();
  for (const n of names) {
    const key = norm(n.et);
    const set = latinByEt.get(key) ?? new Set<string>();
    for (const l of n.latin) {
      set.add(l);
      knownLatin.add(l);
    }
    latinByEt.set(key, set);
  }
  const newest = new Map<string, string>();
  for (const row of rows as (Partial<UnlistedSighting> | null)[]) {
    if (typeof row?.species_name !== "string" || typeof row.latin !== "string" || typeof row.t !== "string") continue;
    const words = row.latin.split(/\s+/);
    if (words.length < 2) continue;
    const species = words.slice(0, 2).join(" ");
    const own = latinByEt.get(norm(row.species_name));
    // The name list may hold one bird under both ranks (Phylloscopus tristis = P. collybita tristis).
    const listedAsSpecies = own !== undefined &&
      (own.has(species) || (own.has(row.latin) && [...own].some((l) => l.split(/\s+/).length === 2)));
    const isSpecies = own ? listedAsSpecies : row.rank === "Species" && !knownLatin.has(species);
    if (!isSpecies) continue;
    const name = bellName(row.species_name);
    if (row.t > (newest.get(name) ?? "")) newest.set(name, row.t);
  }
  return [...newest].map(([species_name, t]) => ({ species_name, t, src: "elurikkus" as const }));
};

/** eBird rows whose code is not in ebird-code-et.json: Estonian name by exact English name; ambiguous names are skipped. */
export const ebirdNameCandidates = (
  rows: readonly EbirdUnmapped[],
  names: readonly BirdNameEntry[],
): { candidates: UnlistedCandidate[]; unmapped: string[] } => {
  const candidates: UnlistedCandidate[] = [];
  const unmapped: string[] = [];
  for (const r of rows) {
    if (r.species_code === null) {
      unmapped.push("(null)");
      continue;
    }
    const en = norm(r.species_name);
    const hits = new Set(names.filter((n) => n.english.some((e) => norm(e.replace(/\*+$/, "")) === en)).map((n) => bellName(n.et)));
    if (hits.size === 1) candidates.push({ species_name: [...hits][0], t: r.t, src: "ebird" });
    else unmapped.push(r.species_code);
  }
  return { candidates, unmapped };
};
