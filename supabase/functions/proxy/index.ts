// redeploy-marker: 2026-12-10 - P198 allow website-RSS news image hosts (birdlife.fi, otop.org.pl, birdlife.lt, lob.lv)
// redeploy-marker: 2026-10-01 - P89 Claude -> Gemini fallback via _shared/llm.ts (reactive + LLM_FORCE_PROVIDER)
// redeploy-marker: 2026-10-01 - P86d0 drop temperature on the Claude path (rejected by claude-sonnet-5-5)
// redeploy-marker: 2026-09-30 - P85i default model claude-sonnet-5 -> claude-sonnet-5-5 (env override unchanged)
// redeploy-marker: 2026-09-24 - P75 default model claude-sonnet-4-6 -> claude-sonnet-5 (env override unchanged)
// Redeploy marker spatula-fix 2026-04-30T15:30 — force re-bundle for spatula discors Map entry
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { anthropicMessages, llmConfigured } from "../_shared/llm.ts";
// Add more domains here as needed.
const ALLOWED_DOMAINS = [
  "eoy.ee",
  "www.eoy.ee",
  "rss.app",
  "birdingpoland.pl",
  "www.birdingpoland.pl",
  "birdingpoland.com",
  "www.birdingpoland.com",
  "birdingpoland.org",
  "www.birdingpoland.org",
  "fbcdn.net",
  "facebook.com",
  "fbsbx.com",
  "external-preview.redd.it",
  "birdlife.fi",
  "otop.org.pl",
  "birdlife.lt",
  "lob.lv",
] as const;
const BROWSER_UA = "Mozilla/5.0 (Linux; Android 14; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function withCors(resp: Response): Response {
  const h = new Headers(resp.headers);
  for (const [k, v] of Object.entries(corsHeaders)) h.set(k, v);
  return new Response(resp.body, { status: resp.status, headers: h });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function inferContentTypeFromPath(pathname: string): string {
  const lower = pathname.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".avif")) return "image/avif";
  return "application/octet-stream";
}

function sampleFromBytes(bytes: Uint8Array, maxChars = 300): string {
  try {
    const decoder = new TextDecoder("utf-8", { fatal: false });
    return decoder.decode(bytes.slice(0, maxChars)).trim();
  } catch {
    return "";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const reqUrl = new URL(req.url);
  if (req.method === "GET" && reqUrl.pathname.endsWith("/proxy") && reqUrl.searchParams.get("ping") === "1") {
    return json({ ok: true, fn: "proxy" });
  }
  const isTranslateRoute = reqUrl.pathname.endsWith("/proxy/translate-et");

    if (isTranslateRoute) {
      if (req.method === "GET" && reqUrl.searchParams.get("ping") === "1") {
        return json({ ok: true, fn: "proxy/translate-et" });
      }

      if (req.method !== "POST") {
        return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      }

      // Auth check — require valid JWT or service-role key
      const authHeader = req.headers.get("Authorization");
      if (!authHeader?.startsWith("Bearer ")) {
        return json({ ok: false, error: "UNAUTHORIZED" }, 401);
      }
      const token = authHeader.replace("Bearer ", "");
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      if (token !== serviceRoleKey) {
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_ANON_KEY")!,
          { global: { headers: { Authorization: authHeader } } }
        );
        const { data, error: authError } = await supabase.auth.getUser();
        if (authError || !data?.user) {
          return json({ ok: false, error: "UNAUTHORIZED" }, 401);
        }
      }

    const body = await req.json().catch(() => ({}));
    const text = String(body?.text || "").trim();
    const targetLang = String(body?.targetLang || "et").trim() || "et";
    const sourceLang = String(body?.sourceLang || "").trim();

    if (!text) return json({ ok: false, error: "MISSING_TEXT" }, 400);
    if (text.length > 12_000) return json({ ok: false, error: "TEXT_TOO_LARGE" }, 413);

    const sysPrompt = `You translate bird-related news content to ${targetLang} for an Estonian birdwatching audience. Write NATURAL, FLUENT ${targetLang.toUpperCase()} — not literal word-for-word output.

STRUCTURAL RULES (apply BEFORE consulting the species mappings):

1) LATIN BINOMIALS (e.g. "Vanellus gregarius", "Haliaeetus albicilla") — preserve EXACTLY. Never translate, decline, or change capitalization. Keep italics/parentheses if present.

2) COMPOUND SPECIES NAMES — Estonian uses HYPHENS: "väike-konnakotkas", "must-toonekurg", "stepi-loorkull", "valgepõsk-lagle", "mustsaba-vigle", "punajalg-tilder". When the source has a qualified species (e.g. PL "czajka stepowa", EN "sociable lapwing", LV "steppes ķīvīte"), produce the Estonian compound form (here: "stepikiivitaja"). If unsure of the exact name, KEEP THE LATIN NAME VISIBLE rather than guess.

3) PLACE NAMES — preserve original spelling. Do NOT estonianize Polish/Finnish/Latvian/Dutch toponyms ("Zarszyn" stays "Zarszyn"). Use Estonian forms only for established exonyms: "Helsinki" → "Helsingi", "Riga" → "Riia", "Warszawa" → "Varssavi", "Sankt-Peterburg" → "Peterburi".

4) SOURCE-LANGUAGE MORPHOLOGY:
   • FINNISH: never leak Finnish stems. "lintu-" → "lind-/linnu-" (e.g. "lintuvaatlus" → "linnuvaatlus"). "Suomi" → "Soome".
   • LATVIAN: Latvian endings are not Estonian. "Engures ezerā" → "Engure järvel".
   • POLISH: do not calque compounds literally. Preserve diacritics (ł ą ę ś ż) in proper names.
   • DUTCH/FLEMISH: "Vlaanderen" → "Flandria", "Wallonië" → "Valloonia".

5) TONE — natural Estonian birding-news prose, present tense for current events. If a literal translation reads awkwardly, restructure the sentence.

6) Preserve URLs, hashtags, @mentions, numbers, emojis, paragraph breaks EXACTLY.

COMMON SPECIES MAPPINGS (FI/PL/LV/EN → Estonian):
merikotka/bielik/jūras ērglis/White-tailed Eagle = merikotkas
kurki/żuraw/dzērve/Crane = sookurg
valkohaikara/bocian biały/baltais stārķis/White Stork = valge-toonekurg
mustahaikara/bocian czarny/melnais stārķis/Black Stork = must-toonekurg
sääksi/rybołów/zivjērglis/Osprey = kalakotkas
maakotka/orzeł przedni/klinšu ērglis/Golden Eagle = kaljukotkas
kiljukotka/orlik krzykliwy/mazais ērglis/Lesser Spotted Eagle = väike-konnakotkas
pikkukiljukotka/orlik grubodzioby/Greater Spotted Eagle = suur-konnakotkas
sininärhi/kraska/zilā vārna/Roller = siniraag
mehiläissyöjä/żołna/bišu dzenis/Bee-eater = mesilasenäpp
harjalintu/dudek/pupuķis/Hoopoe = vaenukägu
ruisrääkkä/derkacz/grieze/Corncrake = rukkirääk
satakieli/słowik/lakstīgala/Nightingale = ööbik
sinirinta/podróżniczek/zilrīklīte/Bluethroat = sinirind
kottarainen/szpak/mājas strazds/Starling = kuldnokk
valkoposkihanhi/bernikla białolica/baltvaigu zoss/Barnacle Goose = valgepõsk-lagle
metsähanhi/gęś zbożowa/sējas zoss/Bean Goose = suur-laukhani
laulujoutsen/łabędź krzykliwy/ziemeļu gulbis/Whooper Swan = laululuik
selkälokki/mewa żółtonoga/Lesser Black-backed Gull = tõmmukajakas
naurulokki/mewa śmieszka/lielais ķīris/Black-headed Gull = naerukajakas
kalalokki/mewa pospolita/kajak/Common Gull = kalakajakas
sociable lapwing/czajka stepowa/steppes ķīvīte = stepikiivitaja
töyhtöhyyppä/czajka/ķīvīte/Lapwing = kiivitaja
peregrine/sokół wędrowny/lielais piekūns = rabapistrik
hobby/kobuz/bezdelīgu piekūns = lõopistrik

For species not listed: use your knowledge of Estonian ornithology. When uncertain, keep the original name and add the Latin name in parentheses.

Return ONLY the translation. No commentary, no quotes around the result, no markdown fences.`;
    const userMsg = sourceLang
      ? `Source language: ${sourceLang}\n\nText:\n${text}`
      : `Text:\n${text}`;

    // Prefer Claude
    if (llmConfigured()) {
      try {
        const model = Deno.env.get("ANTHROPIC_TRANSLATION_MODEL") || "claude-sonnet-5-5";
        const claudeRes = await anthropicMessages({
          model,
          max_tokens: 2048,
          system: sysPrompt,
          messages: [{ role: "user", content: userMsg }],
        });
        if (claudeRes.ok) {
          const claudeData = await claudeRes.json();
          const translatedText = String(claudeData?.content?.[0]?.text || "").trim();
          return json({ ok: true, translatedText }, 200);
        }
        console.warn("[proxy/translate-et] Claude returned", claudeRes.status, "falling back to OpenAI");
      } catch (error) {
        console.warn("[proxy/translate-et] Claude failed, falling back to OpenAI:", String(error).slice(0, 200));
      }
    }

    // OpenAI fallback
    const apiKey = Deno.env.get("OPENAI_API_KEY")?.trim();
    if (!apiKey) return json({ ok: false, error: "API_KEY_MISSING" }, 500);

    let upstream: Response;
    try {
      upstream = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userMsg },
          ],
        }),
      });
    } catch (error) {
      return json({ ok: false, error: "OPENAI_ERROR", details: String(error).slice(0, 400) }, 502);
    }

    if (!upstream.ok) {
      const details = await upstream.text().catch(() => "");
      return json({ ok: false, error: "OPENAI_ERROR", status: upstream.status, details: details.slice(0, 400) }, 502);
    }

    const payload = await upstream.json().catch(() => ({}));
    const translatedText = String(payload?.choices?.[0]?.message?.content || "").trim();
    return json({ ok: true, translatedText }, 200);
  }

  if (req.method !== "GET") {
    return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
  }

  const rawUrl = (reqUrl.searchParams.get("url") || "").trim();
  if (!rawUrl) {
    return json({ ok: false, error: "MISSING_URL" }, 400);
  }

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return json({ ok: false, error: "INVALID_URL" }, 400);
  }

  if (target.protocol !== "https:") {
    return json({ ok: false, error: "ONLY_HTTPS_ALLOWED" }, 400);
  }

  if (!isAllowedHost(target.hostname)) {
    return json({ ok: false, error: "DOMAIN_NOT_ALLOWED", host: target.hostname }, 403);
  }

  let upstream: Response;
  try {
    const isFacebookCdn = /(^|\.)fbcdn\.net$|(^|\.)facebook\.com$|(^|\.)fbsbx\.com$|(^|\.)scontent\./i.test(target.hostname);
    const fetchHeaders: Record<string, string> = {
      "User-Agent": BROWSER_UA,
      "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    };
    if (isFacebookCdn) {
      fetchHeaders["Referer"] = "https://www.facebook.com/";
      fetchHeaders["Origin"] = "https://www.facebook.com";
    }
    upstream = await fetch(target.toString(), {
      method: req.method,
      redirect: "follow",
      headers: fetchHeaders,
    });
  } catch (e) {
    return json({ ok: false, error: "UPSTREAM_FETCH_FAILED", message: String(e) }, 502);
  }

  const bytes = new Uint8Array(await upstream.arrayBuffer());
  const rawContentType = (upstream.headers.get("content-type") || "").trim();
  const contentType = rawContentType || inferContentTypeFromPath(target.pathname);
  const sample = sampleFromBytes(bytes, 300);
  const sampleLower = sample.slice(0, 40).toLowerCase();

  if (!upstream.ok) {
    return json({
      ok: false,
      error: "upstream_non_ok",
      status: upstream.status,
      targetUrl: target.toString(),
      snippet: sample.slice(0, 200),
    }, upstream.status);
  }

  const isHtmlByType = contentType.toLowerCase().startsWith("text/html");
  const isHtmlByBody = sampleLower.startsWith("<!doctype html") || sampleLower.startsWith("<html");
  if (isHtmlByType || isHtmlByBody) {
    console.log("[proxy] upstream_not_image", {
      status: upstream.status,
      contentType,
      sample: sample.slice(0, 300),
      targetUrl: target.toString(),
    });
    return json({
      ok: false,
      error: "upstream_not_image",
      status: upstream.status,
      contentType,
      sample: sample.slice(0, 300),
    }, 502);
  }

  return withCors(new Response(bytes, {
    status: upstream.status,
    headers: { "content-type": contentType, "Cache-Control": "public, max-age=86400" },
  }));
});

