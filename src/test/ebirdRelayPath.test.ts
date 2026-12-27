// Runs in the default jsdom environment (src/test/setup.ts needs window); Request and Response are Node's own.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import relay from "../../netlify/functions/ebird-relay.js";
import { isAllowedEbirdPath } from "../../netlify/lib/ebirdRelayPath.js";

const TAXONOMY = "/ref/taxonomy/ebird?fmt=json&species=";

const ALLOWED = [
  "/data/obs/EE/recent?maxResults=10000&back=7",
  "/data/obs/EE/recent",
  "/data/obs/RU-LEN/recent/notable?back=7&detail=simple",
  "/data/obs/EE/recent/whiwag",
  "/product/lists/EE/2026/12/7?maxResults=200",
  "/product/lists/EE-37/2026/1/31?maxResults=200",
  "/product/checklist/view/S1234",
  "/product/checklist/view/S123456789012",
  `${TAXONOMY}rocpig1`,
  `${TAXONOMY}rocpig1,whiwag3,y00611`,
];

const REFUSED = [
  "",
  "/product/lists/LV/2026/12/7?maxResults=200",
  "/product/lists/EE-7/2026/12/7?maxResults=200",
  "/product/lists/EE-377/2026/12/7?maxResults=200",
  "/product/lists/EE/2026/12/7?maxResults=201",
  "/product/lists/EE/2026/12/7?maxResults=200&x=1",
  "/product/lists/EE/2026/12/7",
  "/product/lists/EE?maxResults=200",
  "/product/lists/EE/26/12/7?maxResults=200",
  "/product/lists/EE/../LV/2026/12/7?maxResults=200",
  "/product/lists/EE/2026/12/7?maxResults=200\n",
  "/product/checklist/view/S123",
  "/product/checklist/view/S1234567890123",
  "/product/checklist/view/s123456",
  "/product/checklist/view/123456",
  "/product/checklist/view/S123456?x=1",
  "/product/checklist/view/S123456/../S1",
  "/product/checklist/view/S123456\n",
  "/ref/taxonomy/ebird",
  "/ref/taxonomy/ebird?fmt=json",
  TAXONOMY,
  `${TAXONOMY}rocpig1,`,
  `${TAXONOMY},rocpig1`,
  `${TAXONOMY}ROCPIG`,
  `${TAXONOMY}rocpig1&locale=et`,
  `${TAXONOMY}rocpig1\n`,
  "/ref/taxonomy/ebird?species=rocpig1&fmt=json",
  "/ref/taxonomy/ebird?fmt=csv&species=rocpig1",
  "https://api.ebird.org/v2/product/checklist/view/S123456",
  "https://example.com/data/obs/EE/recent",
  "/product/top100/EE/2026/12/7",
];

describe("ebird relay path rule", () => {
  it.each(ALLOWED)("allows %j", (path) => expect(isAllowedEbirdPath(path)).toBe(true));
  it.each(REFUSED)("refuses %j", (path) => expect(isAllowedEbirdPath(path)).toBe(false));
});

describe("ebird relay handler", () => {
  const fetchMock = vi.fn();
  const call = (path: string, secret = "relay-test") =>
    relay(new Request(`https://relay.test/api/ebird-relay?path=${encodeURIComponent(path)}`, { headers: { "x-relay-secret": secret } }));

  beforeEach(() => {
    fetchMock.mockReset();
    const env: Record<string, string> = { EBIRD_RELAY_SECRET: "relay-test", EBIRD_API_TOKEN: "token-test" };
    vi.stubGlobal("Netlify", { env: { get: (name: string) => env[name] } });
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("answers 401 without the right secret, before looking at the path", async () => {
    const res = await call("/product/checklist/view/S123456", "wrong");
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers exactly 'bad path' with 400, the text ebird-lists-refresh switches on", async () => {
    const res = await call("/product/lists/LV/2026/12/7?maxResults=200");
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("bad path");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([[200, "[]"], [418, "teapot"], [429, "slow down"]])("passes eBird's %i through", async (status, text) => {
    fetchMock.mockResolvedValue(new Response(text, { status }));
    const res = await call("/product/checklist/view/S123456");
    expect(res.status).toBe(status);
    expect(await res.text()).toBe(text);
  });

  it("answers 504 when eBird does not answer", async () => {
    fetchMock.mockRejectedValue(new Error("aborted"));
    expect((await call("/product/checklist/view/S123456")).status).toBe(504);
  });

  it("sends the whole species list on to eBird", async () => {
    fetchMock.mockResolvedValue(new Response("[]"));
    await call(`${TAXONOMY}rocpig1,whiwag3,y00611`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=json&species=rocpig1,whiwag3,y00611");
  });
});
