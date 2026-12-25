import { describe, expect, it, vi } from "vitest";
import { assignIds, GROUPS, idsFor, lookupQuery, MAX_PAGES, readGroup, toRow, type Species } from "../../supabase/functions/birdweather-refresh/lib";

const sp = (species_sci: string, bw_id: number | null, common_in: string[] = []): Species => ({ species_sci, name_et: species_sci, bw_id, common_in });
const node = (id: string) => ({
  speciesId: id, confidence: 0.9, probability: 0.1, timestamp: "2026-12-25T10:00:00+02:00",
  station: { id: "7", country: "Sweden", coords: { lat: 60.1, lon: 16.2 } }, soundscape: { url: "https://media.birdweather.com/a.flac", duration: 3 },
});
const page = (ids: string[], endCursor: string | null, hasNextPage: boolean) => ({ detections: { pageInfo: { hasNextPage, endCursor }, nodes: ids.map(node) } });

describe("birdweather-refresh lib", () => {
  it("asks only for species that are rare somewhere in the group", () => {
    const list = [sp("Loxia leucoptera", 553), sp("Picus viridis", 465, ["SE", "PL", "BY"]), sp("Unknown bird", null)];
    expect(idsFor(list, GROUPS[0])).toEqual(["553"]);
    expect(idsFor(list, GROUPS[2])).toEqual(["553", "465"]);
  });

  it("follows endCursor and stops at the last page", async () => {
    const post = vi.fn().mockResolvedValueOnce(page(["1", "2"], "c1", true)).mockResolvedValueOnce(page(["3"], "c2", false));
    const r = await readGroup(post, ["1"], ["Sweden"]);
    expect(r.rows.map((x) => x.sp)).toEqual([1, 2, 3]);
    expect(r).toMatchObject({ pages: 2, truncated: false });
    expect(post.mock.calls.map((c) => c[1].after)).toEqual([null, "c1"]);
  });

  it("throws when a page fails or the cursor stands still, so nothing half-read is stored", async () => {
    const fails = vi.fn().mockResolvedValueOnce(page(["1"], "c1", true)).mockRejectedValueOnce(new Error("HTTP 500"));
    await expect(readGroup(fails, ["1"], ["Sweden"])).rejects.toThrow("HTTP 500");
    await expect(readGroup(vi.fn().mockResolvedValue(page(["1"], "c1", true)), ["1"], ["Sweden"])).rejects.toThrow("did not move on");
  });

  it("never asks without species ids", async () => {
    const post = vi.fn();
    await expect(readGroup(post, [], ["Sweden"])).rejects.toThrow("no BirdWeather ids for Sweden");
    expect(post).not.toHaveBeenCalled();
  });

  it("stops after the page limit and says so", async () => {
    let n = 0;
    const r = await readGroup(async () => page(["1"], `c${n++}`, true), ["1"], ["Poland"]);
    expect(r).toMatchObject({ pages: MAX_PAGES, truncated: true });
  });

  it("drops detections without a place and keeps those without a recording", () => {
    expect(toRow({ ...node("1"), station: { id: "7", country: "Sweden", coords: null } })).toBeNull();
    expect(toRow({ ...node("1"), station: null })).toBeNull();
    expect(toRow({ ...node("1"), soundscape: null })).toMatchObject({ url: null, sec: null });
  });

  it("matches looked-up ids to names, skipping unknown and repeated ones", () => {
    const missing = [sp("Loxia leucoptera", null), sp("No such", null), sp("Same as first", null)];
    expect(lookupQuery(["Loxia leucoptera"])).toBe('{ s0: species(scientificName: "Loxia leucoptera") { id } }');
    expect(assignIds(missing, { s0: { id: "553" }, s1: null, s2: { id: "553" } }, new Set())).toEqual([
      { species_sci: "Loxia leucoptera", name_et: "Loxia leucoptera", bw_id: 553 },
    ]);
  });
});
