#!/usr/bin/env node
// P196b: generate supabase/functions/_shared/ebird-code-et.json (eBird code -> Estonian name).
// Sources: SPECIES_EBIRD_CODES in public/maps/linnuliigid/index.html (wins on conflict),
// then species-meta.json ebirdCode entries for codes not yet present.
// Output: keys sorted, 2-space JSON, non-ASCII escaped as \uXXXX, LF, trailing newline.
// Usage: node scripts/gen-ebird-code-et.cjs
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const INDEX_HTML = path.join(ROOT, "public/maps/linnuliigid/index.html");
const META_JSON = path.join(ROOT, "public/maps/linnuliigid/species-meta.json");
const OUT_JSON = path.join(ROOT, "supabase/functions/_shared/ebird-code-et.json");
const PREFIX = "var SPECIES_EBIRD_CODES = ";
// P234: birds of the app list that neither source has.
const EXTRA = { comred2: "Aed-lepalind", taibeg1: "Taiga-rabahani", comkin1: "J\u00e4\u00e4lind", commur: "L\u00f5unatirk", eutdov: "Turteltuvi" };

function readSpeciesEbirdCodes() {
  const lines = fs.readFileSync(INDEX_HTML, "utf8").split(/\r?\n/);
  const line = lines.find((l) => l.startsWith(PREFIX));
  if (!line) throw new Error("SPECIES_EBIRD_CODES line not found in " + INDEX_HTML);
  const body = line.slice(PREFIX.length).trim().replace(/;$/, "");
  return JSON.parse(body);
}

function main() {
  const nameToCode = readSpeciesEbirdCodes();
  const map = new Map();
  let pairCount = 0;
  for (const [name, code] of Object.entries(nameToCode)) {
    map.set(code, name.normalize("NFC"));
    pairCount++;
  }

  const meta = JSON.parse(fs.readFileSync(META_JSON, "utf8"));
  let metaAdded = 0;
  const conflicts = [];
  for (const entry of meta) {
    if (!entry.ebirdCode || !entry.estonianName) continue;
    const code = entry.ebirdCode;
    const name = entry.estonianName.normalize("NFC");
    if (!map.has(code)) {
      map.set(code, name);
      metaAdded++;
    } else if (map.get(code) !== name) {
      conflicts.push(code + ": SPECIES_EBIRD_CODES=" + map.get(code) + " vs meta=" + name);
    }
  }

  for (const [code, name] of Object.entries(EXTRA)) if (!map.has(code)) map.set(code, name);

  const sorted = {};
  for (const code of [...map.keys()].sort()) sorted[code] = map.get(code);
  const text = JSON.stringify(sorted, null, 2).replace(
    /[\u0080-\uffff]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
  );
  fs.writeFileSync(OUT_JSON, text + "\n", "utf8");

  console.log("SPECIES_EBIRD_CODES pairs: " + pairCount);
  console.log("meta added: " + metaAdded);
  console.log("conflicts (SPECIES_EBIRD_CODES wins): " + conflicts.length);
  for (const c of conflicts) console.log("  " + c);
  console.log("total entries: " + map.size);
  console.log("wrote " + path.relative(ROOT, OUT_JSON));
}

main();
