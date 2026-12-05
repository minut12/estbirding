// gbif-bulk-refresh / lib.test.ts
// Pure-function tests. Imports lib.ts only -- never index.ts, whose top-level
// Deno.serve() would start a server inside `deno test` (P3 D0).

import { assert, assertEquals, assertFalse, assertStringIncludes } from "jsr:@std/assert@^1.0.19";
import {
  buildCountUrl,
  buildOccurrenceUrl,
  isCountry,
  RU_BBOX_WKT,
  selectSpecies,
} from "./lib.ts";

Deno.test("buildOccurrenceUrl: EE has no geometry and pages from offset 0", () => {
  const url = buildOccurrenceUrl(5231244, "EE", 2025, 2026, 0);
  assertStringIncludes(url, "taxonKey=5231244");
  assertStringIncludes(url, "country=EE");
  assertStringIncludes(url, "hasCoordinate=true");
  assertStringIncludes(url, "year=2025,2026");
  assertStringIncludes(url, "limit=300");
  assertStringIncludes(url, "offset=0");
  assertFalse(url.includes("geometry"), "EE must not carry a geometry filter");
});

Deno.test("buildOccurrenceUrl: RU carries the encoded NW bbox and page 2 -> offset 600", () => {
  const url = buildOccurrenceUrl(5231244, "RU", 2010, 2026, 2);
  assertStringIncludes(url, "country=RU");
  assertStringIncludes(url, "offset=600");
  assertStringIncludes(url, `geometry=${encodeURIComponent(RU_BBOX_WKT)}`);
});

Deno.test("buildCountUrl: limit=0, no paging, geometry only for RU", () => {
  const fi = buildCountUrl(5231244, "FI", 2010, 2026);
  assertStringIncludes(fi, "country=FI");
  assertStringIncludes(fi, "hasCoordinate=true");
  assertStringIncludes(fi, "year=2010,2026");
  assertStringIncludes(fi, "limit=0");
  assertFalse(fi.includes("offset"), "a count probe must not page");
  assertFalse(fi.includes("geometry"), "FI must not carry a geometry filter");

  const ru = buildCountUrl(5231244, "RU", 2010, 2026);
  assertStringIncludes(ru, `geometry=${encodeURIComponent(RU_BBOX_WKT)}`);
  assertStringIncludes(ru, "limit=0");
});

// Keys deliberately out of order: the sort is part of the contract, because
// batch-driver pages this list by numeric offset across hops.
const ITEMS: Record<string, unknown> = {
  ccc: { scientificName: "C c", rarityLevel: "mega" },
  aaa: { scientificName: "A a", rarityLevel: "none" },
  bbb: { scientificName: "B b", rarityLevel: "rare" },
};

Deno.test("selectSpecies: EE keeps every tier, foreign keeps rare+ only", () => {
  const ee = selectSpecies(ITEMS, "EE");
  assertEquals(ee.length, 3);

  const fi = selectSpecies(ITEMS, "FI");
  assertEquals(fi.length, 2);
  assertEquals(fi.map((s) => s.species_name), ["Bbb", "Ccc"]);
  assertEquals(fi.map((s) => s.tier), ["rare", "mega"]);
});

Deno.test("selectSpecies: sorted by species_name regardless of key order", () => {
  assertEquals(
    selectSpecies(ITEMS, "EE").map((s) => s.species_name),
    ["Aaa", "Bbb", "Ccc"],
  );
});

Deno.test("selectSpecies: an empty scientificName is dropped for every country", () => {
  const items: Record<string, unknown> = {
    ...ITEMS,
    ddd: { scientificName: "", rarityLevel: "mega" },
  };
  assertEquals(selectSpecies(items, "EE").length, 3);
  assertEquals(selectSpecies(items, "FI").length, 2);
  assertFalse(selectSpecies(items, "EE").some((s) => s.species_name === "Ddd"));
});

Deno.test("selectSpecies: a missing rarityLevel is tier 'none' -- EE keeps it, FI drops it", () => {
  const items: Record<string, unknown> = { eee: { scientificName: "E e" } };
  const ee = selectSpecies(items, "EE");
  assertEquals(ee.length, 1);
  assertEquals(ee[0].tier, "none");
  assertEquals(ee[0].species_name, "Eee");
  assertEquals(ee[0].species_lat, "E e");
  assertEquals(selectSpecies(items, "FI").length, 0);
});

Deno.test("isCountry: narrows only the six known codes", () => {
  assert(isCountry("FI"));
  assert(isCountry("EE"));
  assertFalse(isCountry("DE"));
  assertFalse(isCountry(1));
  assertFalse(isCountry(null));
});

// P193b-2: cellyears helpers
import {
  aggregateCellYears,
  buildYearPageUrl,
  cellIndex,
  nextCursor,
  nextPageState,
  recordYearMonth,
} from "./lib.ts";

Deno.test("buildYearPageUrl: EE, single year, page offset", () => {
  const url = buildYearPageUrl(2492942, 2019, 600);
  assertStringIncludes(url, "taxonKey=2492942");
  assertStringIncludes(url, "country=EE");
  assertStringIncludes(url, "&year=2019&");
  assertStringIncludes(url, "limit=300&offset=600");
});

Deno.test("cellIndex: 0.05 deg cells nest in 0.10 / 0.15 / 0.20", () => {
  assertEquals(cellIndex(58.38), 1167);
  assertEquals(cellIndex(58.35), 1167);
  for (const v of [58.0001, 58.149, 58.151, 26.72, 21.95]) {
    const c = (cellIndex(v) + 0.5) * 0.05;
    for (const s of [0.1, 0.15, 0.2]) assertEquals(Math.floor(c / s + 1e-9), Math.floor(v / s));
  }
});

Deno.test("recordYearMonth: uses year/month fields, drops 1 January and pre-2016", () => {
  assertEquals(recordYearMonth({ year: 2019, month: 4, day: 12 }), { y: 2019, m: 4 });
  assertEquals(recordYearMonth({ year: 2019, month: 1, day: 1 }), null);
  assertEquals(recordYearMonth({ year: 2019, month: 1, day: 2 }), { y: 2019, m: 1 });
  assertEquals(recordYearMonth({ year: 2015, month: 6, day: 1 }), null);
  assertEquals(recordYearMonth({ eventDate: "2021-05-03T08:00" }), { y: 2021, m: 5 });
  assertEquals(recordYearMonth({ eventDate: "2021" }), null);
});

Deno.test("aggregateCellYears: one row per cell and month, years ORed, out-of-Estonia dropped", () => {
  const rows = aggregateCellYears("Kablik", [
    { decimalLatitude: 58.38, decimalLongitude: 26.72, year: 2019, month: 4, day: 3 },
    { decimalLatitude: 58.37, decimalLongitude: 26.73, year: 2019, month: 4, day: 9 },
    { decimalLatitude: 58.38, decimalLongitude: 26.72, year: 2021, month: 4, day: 3 },
    { decimalLatitude: 58.38, decimalLongitude: 26.72, year: 2021, month: 5, day: 3 },
    { decimalLatitude: 60.5, decimalLongitude: 26.72, year: 2021, month: 5, day: 3 },
    { decimalLatitude: null, decimalLongitude: 26.72, year: 2021, month: 5, day: 3 },
  ]);
  assertEquals(rows.length, 2);
  const apr = rows.find((r) => r.month === 3)!;
  assertEquals(apr.yr_mask, (1 << 3) | (1 << 5));
  assertEquals([apr.gi, apr.gj], [1167, 534]);
  assert(rows.every((r) => r.species_name === "Kablik"));
});

Deno.test("nextPageState: endOfRecords, count reached, and the 10k offset ceiling", () => {
  assertEquals(nextPageState(0, 300, 1000, false), { nextOffset: 300, done: false, capped: false });
  assertEquals(nextPageState(900, 100, 1000, true), { nextOffset: 1000, done: true, capped: false });
  assertEquals(nextPageState(600, 300, 900, false).done, true);
  assertEquals(nextPageState(9600, 300, 11475, false), { nextOffset: 9900, done: true, capped: true });
});

Deno.test("buildYearPageUrl: month filter only in month mode", () => {
  assertFalse(buildYearPageUrl(2494422, 2025, 0).includes("month="));
  assertStringIncludes(buildYearPageUrl(2494422, 2025, 300, 4), "&year=2025&month=4&limit=300&offset=300");
});

Deno.test("nextCursor: small year pages through; big year switches to months 1..12", () => {
  assertEquals(nextCursor({ next_offset: 0, month_cursor: null }, 300, 1000, false), { next_offset: 300, month_cursor: null, done: false, note: null });
  assertEquals(nextCursor({ next_offset: 900, month_cursor: null }, 100, 1000, true).done, true);
  // Metsvint 2025: 11,475 records -> month mode from January
  assertEquals(nextCursor({ next_offset: 0, month_cursor: null }, 300, 11475, false), { next_offset: 0, month_cursor: 1, done: false, note: "month_mode" });
  // inside a month: keep paging, then move to the next month, done after December
  assertEquals(nextCursor({ next_offset: 0, month_cursor: 5 }, 300, 2100, false), { next_offset: 300, month_cursor: 5, done: false, note: null });
  assertEquals(nextCursor({ next_offset: 1800, month_cursor: 5 }, 300, 2100, true), { next_offset: 0, month_cursor: 6, done: false, note: null });
  assertEquals(nextCursor({ next_offset: 0, month_cursor: 12 }, 40, 40, true).done, true);
});
