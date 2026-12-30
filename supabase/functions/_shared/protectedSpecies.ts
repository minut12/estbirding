// supabase/functions/_shared/protectedSpecies.ts
// P209c: protected species leave the server only as the centre of the fixed square (0.1 lat x 0.2 lon, about 11 x 12 km),
// without a place name or a record id. The same square as protected_area_lat / protected_area_lon in the database.
// deno-lint-ignore no-explicit-any
type Db = any; // the functions import different supabase-js builds

export const areaLat = (v: number): number => Math.round((Math.floor(v / 0.1) + 0.5) * 0.1 * 100) / 100;
export const areaLon = (v: number): number => Math.round((Math.floor(v / 0.2) + 0.5) * 0.2 * 10) / 10;

/** Lower-case Estonian names. Throws when the list cannot be read, so nothing goes out unhidden. */
export async function loadProtectedNames(db: Db): Promise<ReadonlySet<string>> {
  const { data, error } = await db.from("protected_species").select("name_et");
  if (error || !data?.length) throw new Error(`protected_species: ${error?.message ?? "empty"}`);
  return new Set((data as { name_et: string }[]).map((r) => r.name_et.toLowerCase()));
}

/** True only for a signed-in admin's own session. */
export async function isAdminRequest(db: Db, req: Request): Promise<boolean> {
  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return false;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return false;
  const role = await db.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
  return !role.error && role.data === true;
}

/** Functions that only our own servers call. */
export function hasServerSecret(req: Request): boolean {
  const secret = Deno.env.get("VAATLUSTE_WEBHOOK_SECRET");
  return !!secret && req.headers.get("x-webhook-secret") === secret;
}
