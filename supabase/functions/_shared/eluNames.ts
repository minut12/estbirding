// supabase/functions/_shared/eluNames.ts
// P234: birds the maps know under another name than Elurikkus, or that a name search cannot find.
// Pure functions; tests in src/test/eluNames.test.ts.

type EluName = { readonly et: string; readonly search: string };

/** App name -> the Estonian name of its Elurikkus records and the text to search for. */
const ELU_NAMES: ReadonlyMap<string, EluName> = new Map([
  ["Aed-lepalind", { et: "lepalind", search: "Phoenicurus phoenicurus" }],
  ["Taiga-rabahani", { et: "rabahani", search: "Anser fabalis" }],
  // The name search gives a page of kaelus-turteltuvi.
  ["Turteltuvi", { et: "turteltuvi", search: "Streptopelia turtur" }],
]);

/** Protected birds that joined the server list before the public tables hide exact places (P209c step 3). */
const PLACE_HIDDEN: ReadonlySet<string> = new Set(["J\u00e4\u00e4lind"]);

const norm = (s: string): string => s.trim().normalize("NFC").toLowerCase();
const byApp = (name: string): EluName | undefined => ELU_NAMES.get(name.normalize("NFC"));

export const eluSearchText = (name: string): string => byApp(name)?.search ?? name;

/** Lower-case Elurikkus name -> app name, for a whole species list. */
export const canonByEluName = (species: readonly string[]): Map<string, string> => {
  const out = new Map<string, string>();
  for (const n of species) out.set(norm(n), n);
  for (const n of species) {
    const elu = byApp(n);
    if (elu) out.set(elu.et, n);
  }
  return out;
};

/** A Latin-name search also returns other birds: only records with the bird's own Elurikkus name are its own. */
export const isOwnRecord = (name: string, commonNameEst: string | null): boolean => {
  const elu = byApp(name);
  return !elu || norm(commonNameEst ?? "") === elu.et;
};

type Placed = { lat: number | null; lon: number | null; locality: string | null; municipality: string | null; county: string | null };

/** An exact place of such a bird never reaches a table: the municipality or the county stays. */
export const withoutPlace = <T extends Placed>(name: string, o: T): T =>
  PLACE_HIDDEN.has(name.normalize("NFC")) && o.lat !== null
    ? { ...o, lat: null, lon: null, locality: o.municipality ?? o.county }
    : o;
export const placeHidden = (name: string): boolean => PLACE_HIDDEN.has(name.normalize("NFC"));
