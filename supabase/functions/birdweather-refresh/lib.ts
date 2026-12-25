// supabase/functions/birdweather-refresh/lib.ts
// Pure helpers, tested in src/test/birdweatherLib.test.ts. The rules live in the DB function birdweather_store().

export interface Species {
  species_sci: string;
  name_et: string;
  bw_id: number | null;
  common_in: string[];
}

// One row for birdweather_store(p_rows).
export interface Row {
  sp: number;
  st: string;
  co: string;
  lat: number;
  lon: number;
  at: string;
  cf: number;
  pb: number | null;
  url: string | null;
  sec: number | null;
}

interface Node {
  speciesId: string;
  confidence: number;
  probability: number | null;
  timestamp: string;
  station: { id: string; country: string | null; coords: { lat: number; lon: number } | null } | null;
  soundscape: { url: string; duration: number | null } | null;
}

interface Page {
  detections: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Node[] };
}

export type Post = (query: string, variables: Record<string, unknown>) => Promise<unknown>;

// Sweden and Poland hear far more birds than the rest, so each is read alone.
export const GROUPS: ReadonlyArray<ReadonlyArray<readonly [name: string, code: string]>> = [
  [["Sweden", "SE"]],
  [["Poland", "PL"]],
  [["Estonia", "EE"], ["Finland", "FI"], ["Latvia", "LV"], ["Lithuania", "LT"], ["Belarus", "BY"], ["Russian Federation", "RU"]],
];

export const PAGE_SIZE = 500; // BirdWeather's own limit
export const MAX_PAGES = 20;

// The limits repeat those in birdweather_store(), only to read less from BirdWeather.
const DETECTIONS = `query($ids: [ID!], $countries: [String!], $after: String) {
  detections(first: ${PAGE_SIZE}, after: $after, speciesIds: $ids, countries: $countries,
             confidenceGte: 0.8, probabilityGte: 0.04, period: { count: 7, unit: "day" }) {
    pageInfo { hasNextPage endCursor }
    nodes { speciesId confidence probability timestamp station { id country coords { lat lon } } soundscape { url duration } }
  }
}`;

// Species worth asking for: known to BirdWeather and rare in at least one country of the group.
export function idsFor(species: Species[], group: ReadonlyArray<readonly [string, string]>): string[] {
  return species
    .filter((s) => s.bw_id !== null && group.some(([, code]) => !s.common_in.includes(code)))
    .map((s) => String(s.bw_id));
}

export function toRow(n: Node): Row | null {
  const c = n.station?.coords;
  if (!n.station?.country || !c) return null;
  return {
    sp: Number(n.speciesId), st: n.station.id, co: n.station.country, lat: c.lat, lon: c.lon, at: n.timestamp,
    cf: n.confidence, pb: n.probability, url: n.soundscape?.url ?? null, sec: n.soundscape?.duration ?? null,
  };
}

// Any failed page throws, so a half-read answer is never stored.
export async function readGroup(post: Post, ids: string[], countries: string[]): Promise<{ rows: Row[]; pages: number; truncated: boolean }> {
  // An empty list could mean "every species" to BirdWeather, and storing that would wipe the birds.
  if (ids.length === 0) throw new Error(`no BirdWeather ids for ${countries.join(", ")}`);
  const rows: Row[] = [];
  let after: string | null = null;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { detections } = (await post(DETECTIONS, { ids, countries, after })) as Page;
    for (const n of detections.nodes) {
      const row = toRow(n);
      if (row) rows.push(row);
    }
    const next: string | null = detections.pageInfo.endCursor;
    if (!detections.pageInfo.hasNextPage) return { rows, pages: page, truncated: false };
    if (!next || next === after) throw new Error("BirdWeather paging did not move on");
    after = next;
  }
  return { rows, pages: MAX_PAGES, truncated: true }; // newest first, so only the oldest are missing
}

export function lookupQuery(names: string[]): string {
  return "{ " + names.map((n, i) => `s${i}: species(scientificName: ${JSON.stringify(n)}) { id }`).join(" ") + " }";
}

// Two names can lead to the same BirdWeather species; the first one keeps the id.
export function assignIds(missing: Species[], answer: unknown, used: Set<number>): Array<{ species_sci: string; name_et: string; bw_id: number }> {
  const a = answer as Record<string, { id: string } | null>;
  const out: Array<{ species_sci: string; name_et: string; bw_id: number }> = [];
  missing.forEach((s, i) => {
    const id = Number(a[`s${i}`]?.id);
    if (!Number.isInteger(id) || id <= 0 || used.has(id)) return;
    used.add(id);
    out.push({ species_sci: s.species_sci, name_et: s.name_et, bw_id: id });
  });
  return out;
}
