import { isRejectedImageUrl, normalizeRssItem, parseRss, type NormalizedRssItem } from "./rss-normalize.ts";

export interface FetchSourceInput {
  id?: string;
  slug?: string;
  name?: string;
  source_key?: string;
  key?: string;
  kind?: string;
  type?: string;
  feed_url?: string;
  url?: string;
}

export class SourceFetchError extends Error {
  status?: number;
  sourceName: string;
  details?: Record<string, unknown>;

  constructor(sourceName: string, message: string, status?: number, details?: Record<string, unknown>) {
    super(message);
    this.name = "SourceFetchError";
    this.sourceName = sourceName;
    this.status = status;
    this.details = details;
  }
}

export function normalizeSourceUrl(url: string): string {
  const trimmed = String(url || "").trim();
  const feedMatch = trimmed.match(/^https?:\/\/rss\.app\/feed\/([A-Za-z0-9_-]+)\/?$/);
  if (feedMatch) {
    return `https://rss.app/feeds/${feedMatch[1]}.xml`;
  }

  const feedsMatch = trimmed.match(/^https?:\/\/rss\.app\/feeds\/([A-Za-z0-9_-]+)\/?$/);
  if (feedsMatch) {
    return `https://rss.app/feeds/${feedsMatch[1]}.xml`;
  }

  return trimmed.replace(/(\.(?:xml|rss|atom|json))(\/+)(?=$|[?#])/i, "$1");
}

function resolveSourceName(source: FetchSourceInput): string {
  return String(source.name || source.slug || source.id || source.source_key || source.key || "unknown").trim() || "unknown";
}

function buildProxyUrl(targetUrl: string, proxyBase: string): string {
  const base = String(proxyBase || "").trim();
  if (!base) return targetUrl;
  const encoded = encodeURIComponent(targetUrl);
  if (base.includes("{url}")) return base.replace("{url}", encoded);
  if (/[?&]url=/.test(base)) return `${base}${encoded}`;
  return `${base}?url=${encoded}`;
}

type RssFetchResult = {
  ok: boolean;
  text: string;
  viaProxy: boolean;
  status: number;
  contentType: string;
  blocked: boolean;
  bodySnippet: string;
  finalUrl: string;
};

function looksLikeHtmlChallenge(contentType: string, body: string): boolean {
  const sample = String(body || "").slice(0, 400).toLowerCase();
  const ct = String(contentType || "").toLowerCase();
  return ct.includes("text/html")
    || sample.startsWith("<!doctype html")
    || sample.includes("cf_chl")
    || sample.includes("captcha");
}

function bodySnippet(body: string): string {
  return String(body || "").replace(/\s+/g, " ").trim().slice(0, 200);
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const DESKTOP_UA_RETRY = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";

function makeBrowserHeaders(targetUrl: string, extra: Record<string, string> = {}): Record<string, string> {
  const isRssApp = /(^|\.)rss\.app$/i.test((() => {
    try { return new URL(targetUrl).hostname; } catch { return ""; }
  })());
  return {
    "user-agent": BROWSER_UA,
    "accept": "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
    "accept-language": "en-US,en;q=0.9",
    "cache-control": "no-cache",
    ...(isRssApp ? { "referer": "https://rss.app/", "origin": "https://rss.app" } : {}),
    ...extra,
  };
}

async function fetchRssText(url: string, proxyBase = ""): Promise<RssFetchResult> {
  const mobileHeaders = makeBrowserHeaders(url);
  const desktopHeaders = {
    ...makeBrowserHeaders(url),
    "user-agent": DESKTOP_UA_RETRY,
  };

  const fetchDirect = async (targetUrl: string): Promise<RssFetchResult> => {
    let direct = await fetch(targetUrl, { method: "GET", headers: mobileHeaders, redirect: "follow" });
    if (!direct.ok && /rss\.app\/feeds\//i.test(targetUrl) && (direct.status === 403 || direct.status === 404)) {
      direct = await fetch(targetUrl, { method: "GET", headers: desktopHeaders, redirect: "follow" });
    }
    const directText = await direct.text();
    const directType = String(direct.headers.get("content-type") || "");
    const directBlocked = looksLikeHtmlChallenge(directType, directText);
    return {
      ok: direct.ok && !directBlocked,
      text: directText,
      viaProxy: false,
      status: direct.status,
      contentType: directType,
      blocked: directBlocked,
      bodySnippet: bodySnippet(directText),
      finalUrl: targetUrl,
    };
  };

  let directResult = await fetchDirect(url);
  if (directResult.status === 404 && /\/$/.test(url)) {
    directResult = await fetchDirect(url.replace(/\/+$/, ""));
  }
  if (directResult.ok) return directResult;
  if (!proxyBase) return directResult;

  const fetchViaProxy = async (targetUrl: string): Promise<RssFetchResult> => {
    const proxiedUrl = buildProxyUrl(targetUrl, proxyBase);
    const proxied = await fetch(proxiedUrl, { method: "GET", headers: mobileHeaders, redirect: "follow" });
    const proxiedText = await proxied.text();
    const proxiedType = String(proxied.headers.get("content-type") || "");
    const proxiedBlocked = looksLikeHtmlChallenge(proxiedType, proxiedText);
    return {
      ok: proxied.ok && !proxiedBlocked,
      text: proxiedText,
      viaProxy: true,
      status: proxied.status,
      contentType: proxiedType,
      blocked: proxiedBlocked,
      bodySnippet: bodySnippet(proxiedText),
      finalUrl: proxiedUrl,
    };
  };

  let proxiedResult = await fetchViaProxy(url);
  if (proxiedResult.status === 404 && /\/$/.test(url)) {
    proxiedResult = await fetchViaProxy(url.replace(/\/+$/, ""));
  }
  if (!proxiedResult.ok) {
    console.error("[source-fetch] RSS fetch failed", {
      targetUrl: url,
      finalUrl: proxiedResult.finalUrl,
      status: proxiedResult.status,
      snippet: proxiedResult.bodySnippet.slice(0, 200),
    });
  }
  return proxiedResult;
}

function normalizeUrl(url: string, baseUrl: string): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (raw.startsWith("//")) return `https:${raw}`;
  if (/^https?:\/\//i.test(raw) || /^data:/i.test(raw)) return raw;
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return raw;
  }
}

function decodeMetaUrl(value: string): string {
  return value.replace(/&amp;/g, "&").replace(/&#38;/g, "&").trim();
}

function pickMetaUrl(raw: string | undefined, pageUrl: string): string | null {
  if (!raw) return null;
  const url = normalizeUrl(decodeMetaUrl(raw), pageUrl);
  if (!/^https?:\/\//i.test(url) || isRejectedImageUrl(url)) return null;
  return url;
}

// P191: og:image first, then twitter:image; emoji / tiny icons are rejected like body images.
export function extractMetaImage(html: string, pageUrl: string): string | null {
  const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["'][^>]*>/i);
  const ogUrl = pickMetaUrl(og?.[1], pageUrl);
  if (ogUrl) return ogUrl;

  const tw = html.match(/<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["'][^>]*>/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["'][^>]*>/i);
  return pickMetaUrl(tw?.[1], pageUrl);
}

// P191: the article page's meta image wins over the item's own (feed/body) candidate.
export function chooseImageUrl(itemImageUrl: string | null, metaImageUrl: string | null): string | null {
  return metaImageUrl || itemImageUrl || null;
}

export const OG_IMAGE_MAX_AGE_DAYS = 14;
const PAGE_FETCH_TIMEOUT_MS = 8_000;
const PAGE_FETCH_CONCURRENCY = 4;
const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_ACCEPT = "text/html,application/xhtml+xml,*/*;q=0.8";

// Items without a parseable date are skipped: only recent items are worth a page fetch.
export function isRecentForOgImage(publishedAt: string | null, nowMs: number): boolean {
  const ts = Date.parse(String(publishedAt || ""));
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= OG_IMAGE_MAX_AGE_DAYS * DAY_MS;
}

async function fetchArticleMetaImage(link: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PAGE_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(link, {
      method: "GET",
      redirect: "follow",
      headers: makeBrowserHeaders(link, { "accept": PAGE_ACCEPT }),
      signal: controller.signal,
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return null;
    }
    const html = await res.text();
    return extractMetaImage(html, res.url || link);
  } catch (error) {
    console.warn("[source-fetch] og:image fetch failed", { link, error: String(error).slice(0, 200) });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency<T, R>(inputs: T[], limit: number, fn: (input: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(inputs.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < inputs.length) {
      const index = next++;
      results[index] = await fn(inputs[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, inputs.length) }, worker));
  return results;
}

async function applyOgImages(items: NormalizedRssItem[]): Promise<NormalizedRssItem[]> {
  const nowMs = Date.now();
  const linkOf = (item: NormalizedRssItem): string => String(item.permalink_url || "").trim();
  const links = Array.from(new Set(
    items.filter((item) => linkOf(item) && isRecentForOgImage(item.published_at, nowMs)).map(linkOf),
  ));
  if (links.length === 0) return items;

  const images = await mapWithConcurrency(links, PAGE_FETCH_CONCURRENCY, fetchArticleMetaImage);
  const byLink = new Map(links.map((link, i) => [link, images[i]] as const));

  return items.map((item) => {
    const metaImage = byLink.get(linkOf(item)) ?? null;
    if (!metaImage) return item;
    return { ...item, image_url: chooseImageUrl(item.image_url, metaImage), image_strategy: "og:image" };
  });
}

export async function fetchSourceItems(source: FetchSourceInput, proxyBase = ""): Promise<NormalizedRssItem[]> {
  const kind = String(source.kind || source.type || "rss").toLowerCase();
  const sourceName = resolveSourceName(source);
  if (kind !== "rss") {
    throw new SourceFetchError(sourceName, `${sourceName}: unsupported source kind \"${kind}\"`);
  }

  const sourceUrl = normalizeSourceUrl(String(source.feed_url || source.url || ""));
  if (!sourceUrl) {
    throw new SourceFetchError(sourceName, `${sourceName}: missing feed url`);
  }

  const fetched = await fetchRssText(sourceUrl, proxyBase);
  if (!fetched.ok) {
    if (fetched.status >= 400) {
      console.error("[source-fetch] feed HTTP failure", {
        source: sourceName,
        finalUrl: fetched.finalUrl,
        status: fetched.status,
        snippet: fetched.bodySnippet,
      });
    }
    const message = fetched.blocked
      ? `${sourceName}: Feed blocked / returned HTML challenge`
      : `${sourceName}: HTTP ${fetched.status}`;
    throw new SourceFetchError(sourceName, message, fetched.status, {
      source: sourceName,
      status: fetched.status,
      contentType: fetched.contentType,
      bodySnippet: fetched.bodySnippet,
      viaProxy: fetched.viaProxy,
      blocked: fetched.blocked,
      finalUrl: fetched.finalUrl,
      snippet: fetched.bodySnippet,
    });
  }

  const xml = fetched.text;
  try {
    const normalized = parseRss(xml).map(normalizeRssItem);
    if (normalized.length === 0 && proxyBase && !fetched.viaProxy) {
      const proxyRetry = await fetchRssText(sourceUrl, proxyBase);
      if (proxyRetry.ok) {
        const retried = parseRss(proxyRetry.text).map(normalizeRssItem);
        return await applyOgImages(retried);
      }
    }
    if (/birding poland|facebook_birdingpoland/i.test(sourceName) && normalized.length > 0) {
      normalized.slice(0, 3).forEach((s) => {
        const raw = (s.raw_json || {}) as Record<string, unknown>;
        console.log("[birding-poland:image-debug]", {
          title: s.title || null,
          link: s.permalink_url || raw.link || null,
          extractedImageUrl: s.image_url || null,
          strategy: s.image_strategy || null,
        });
      });
    }
    return await applyOgImages(normalized);
  } catch {
    throw new SourceFetchError(sourceName, `${sourceName}: RSS parse error`, fetched.status, {
      source: sourceName,
      status: fetched.status,
      contentType: fetched.contentType,
      bodySnippet: fetched.bodySnippet,
      viaProxy: fetched.viaProxy,
      finalUrl: fetched.finalUrl,
      snippet: fetched.bodySnippet,
    });
  }
}

const SOURCE_URL_NORMALIZATION_CHECK = "https://rss.app/feeds/75MPfQwrc0XNIjzd.xml";
if (normalizeSourceUrl(` ${SOURCE_URL_NORMALIZATION_CHECK} `) !== SOURCE_URL_NORMALIZATION_CHECK) {
  console.error("[source-fetch] normalizeSourceUrl check failed for Birding Poland URL");
}
