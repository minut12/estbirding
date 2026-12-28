// supabase/functions/_shared/absentRecords.ts
// P229: Elurikkus also holds records that say "looked for and not found" (occurrence_status absent, count 0).
// They are not sightings. An empty count is one: only a real 0 means absent. Tests in src/test/absentRecords.test.ts.

/** null for an empty or unreadable count. Number(null) is 0, which made real sightings look absent. */
export const countOrNull = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const isAbsent = (r: { readonly occurrence_status?: unknown; readonly individual_count?: unknown }): boolean =>
  r.occurrence_status === "absent" || countOrNull(r.individual_count) === 0;
