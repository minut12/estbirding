// P244: check a caller's secret. Pure: no imports, no env, no logging.

export type BearerKind = "none" | "not_bearer" | "jwt" | "sb_secret" | "sb_publishable" | "other";

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

// Constant-time compare on fixed-length digests (no length leak).
// A missing or empty secret never matches.
export async function secretMatches(given: string, expected: string | null | undefined): Promise<boolean> {
  if (!expected || !given) return false;
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// null = another scheme; "" = no header or no value after "Bearer".
function bearerValue(req: Request): string | null {
  const header = (req.headers.get("authorization") ?? "").trim();
  if (!header) return "";
  const match = /^bearer(?:\s+(.*))?$/i.exec(header);
  return match ? (match[1] ?? "").trim() : null;
}

export async function bearerMatches(req: Request, expected: string | null | undefined): Promise<boolean> {
  return await secretMatches(bearerValue(req) ?? "", expected);
}

// A label that is safe to log. Never returns any part of the token.
export function bearerKind(req: Request): BearerKind {
  const value = bearerValue(req);
  if (value === null) return "not_bearer";
  if (!value) return "none";
  if (value.startsWith("sb_secret_")) return "sb_secret";
  if (value.startsWith("sb_publishable_")) return "sb_publishable";
  return value.startsWith("eyJ") && value.split(".").length === 3 ? "jwt" : "other";
}
