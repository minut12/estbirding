import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// P196b: the server-side species alerts map eBird codes to Estonian names via
// supabase/functions/_shared/ebird-code-et.json (scripts/gen-ebird-code-et.cjs).
// If the map's SPECIES_EBIRD_CODES changes, regenerate the JSON.
const PREFIX = "var SPECIES_EBIRD_CODES = ";

function readSpeciesEbirdCodes(): Record<string, string> {
  const html = readFileSync(join(process.cwd(), "public/maps/linnuliigid/index.html"), "utf8");
  const line = html.split(/\r?\n/).find((l) => l.startsWith(PREFIX));
  if (!line) throw new Error("SPECIES_EBIRD_CODES line not found");
  const body = line.slice(PREFIX.length).trim().replace(/;$/, "");
  return JSON.parse(body) as Record<string, string>;
}

describe("ebird-code-et.json drift guard", () => {
  it("contains every SPECIES_EBIRD_CODES pair from linnuliigid/index.html", () => {
    const pairs = Object.entries(readSpeciesEbirdCodes());
    const map = JSON.parse(
      readFileSync(join(process.cwd(), "supabase/functions/_shared/ebird-code-et.json"), "utf8"),
    ) as Record<string, string>;

    expect(pairs.length).toBeGreaterThan(300);
    for (const [name, code] of pairs) {
      expect(map[code], code).toBe(name.normalize("NFC"));
    }
  });
});
