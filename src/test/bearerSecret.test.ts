// P244: the shared secret check (supabase/functions/_shared/bearerSecret.ts).
import { describe, expect, it } from "vitest";
import { bearerKind, bearerMatches, secretMatches } from "../../supabase/functions/_shared/bearerSecret";

const KEY = "fake-Key_7f3Qx9-Lm2Vt8Rb4";

function request(authorization?: string): Request {
  return new Request("https://edge.test/fn", { headers: authorization === undefined ? {} : { authorization } });
}

describe("secretMatches", () => {
  it.each([
    ["the right key", KEY, KEY, true],
    ["a wrong key", "fake-Key_7f3Qx9-Lm2Vt8Rb5", KEY, false],
    ["another letter case", KEY.toUpperCase(), KEY, false],
    ["the start of the key", KEY.slice(0, -1), KEY, false],
    ["the end of the key", KEY.slice(1), KEY, false],
    ["the key plus one character", `${KEY}x`, KEY, false],
    ["nothing given", "", KEY, false],
    ["no secret on the server (undefined)", KEY, undefined, false],
    ["no secret on the server (null)", KEY, null, false],
    ["no secret on the server (empty)", KEY, "", false],
    ["both empty", "", "", false],
    ["empty against undefined", "", undefined, false],
    ["the word undefined against undefined", "undefined", undefined, false],
    ["the word null against null", "null", null, false],
  ])("%s", async (_name, given, expected, matches) => {
    expect(await secretMatches(given, expected)).toBe(matches);
  });
});

describe("bearerMatches", () => {
  it.each([
    ["right key", `Bearer ${KEY}`, true],
    ["lower-case bearer", `bearer ${KEY}`, true],
    ["upper-case BEARER", `BEARER ${KEY}`, true],
    ["extra spaces", `  Bearer    ${KEY}  `, true],
    ["wrong key", "Bearer fake-wrong", false],
    ["start of the key", `Bearer ${KEY.slice(0, 10)}`, false],
    ["end of the key", `Bearer ${KEY.slice(10)}`, false],
    ["missing header", undefined, false],
    ["empty header", "", false],
    ["Bearer without a value", "Bearer", false],
    ["Bearer with a space", "Bearer ", false],
    ["Basic", `Basic ${KEY}`, false],
    ["the key without a scheme", KEY, false],
    ["no space after Bearer", `Bearer${KEY}`, false],
    ["two values", `Bearer ${KEY} ${KEY}`, false],
  ])("%s", async (_name, header, matches) => {
    expect(await bearerMatches(request(header), KEY)).toBe(matches);
  });

  it.each([undefined, null, ""])("refuses everyone when the server secret is %j", async (expected) => {
    for (const header of [undefined, "", "Bearer", "Bearer ", "Bearer undefined", "Bearer null", `Bearer ${KEY}`]) {
      expect(await bearerMatches(request(header), expected)).toBe(false);
    }
  });
});

describe("bearerKind", () => {
  it.each([
    [undefined, "none"],
    ["", "none"],
    ["Bearer", "none"],
    ["Bearer   ", "none"],
    ["Basic abc", "not_bearer"],
    [KEY, "not_bearer"],
    ["Bearer eyJhbGciOi.eyJzdWIi.c2ln", "jwt"],
    ["Bearer eyJhbGciOi", "other"],
    ["Bearer sb_secret_fake", "sb_secret"],
    ["bearer sb_publishable_fake", "sb_publishable"],
    [`Bearer ${KEY}`, "other"],
  ])("%j -> %s", (header, kind) => {
    expect(bearerKind(request(header))).toBe(kind);
  });
});
