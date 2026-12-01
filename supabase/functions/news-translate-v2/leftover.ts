// news-translate-v2 / leftover.ts -- P180 leftover-language guard.
// A translation that copies whole source sentences (a Flash-Lite fallback left
// the second half of a Finnish post untranslated on 2026-11-07) must not be
// marked done. Pure, no Deno: imported by index.ts and leftover.test.ts.
//
// Rule (checked on 140 done items, only the bad one flagged): split the
// Estonian body into sentences; a sentence is "leftover" when it has >= 4
// lowercase words of >= 4 letters and >= 60% of them occur in the source body.
// Capitalised words (names, places) and URLs are ignored on both sides;
// parenthesised text is dropped from the Estonian side (bird names in brackets).
//
// P192 (2026-12-01): website-RSS posts keep some text in the source language on
// purpose, so on the Estonian side, before the sentence split:
//  - quoted names/titles are dropped: an opening quote (U+201E, U+201C, U+201D,
//    ", U+00AB) up to the next closing quote (U+201C, U+201D, ", U+00BB), at most
//    200 chars, never across a newline; an unclosed quote strips nothing. A
//    quoted title may contain its own full stop, so this runs before the split.
//  - sentences with a contact token are skipped: a phone number (7+ digits with
//    spaces / dashes / a leading +, or tel / puh / p. followed by a digit) or an
//    email-ish token ("@", or <word> gmail.com / outlook.com / hotmail.com).
//    Years and counts ("Aastal 2027 loendati 500 lindu") and bare domains
//    (birdlife.fi) do not count as contact tokens.
// Order: URLs -> parentheses -> quotes -> split -> contact skip -> threshold.

export const LEFTOVER_MIN_WORDS = 4;
export const LEFTOVER_MIN_SHARE = 0.6;
export const QUOTED_SPAN_MAX = 200;

const URL_RE = /https?:\/\/\S+/g;
const WORD_RE = /\p{L}{4,}/gu;
const QUOTED_RE = new RegExp(
  "[\\u201E\\u201C\\u201D\"\\u00AB][^\\u201C\\u201D\"\\u00BB\\n]{0," + QUOTED_SPAN_MAX +
    "}[\\u201C\\u201D\"\\u00BB]",
  "g",
);
const PHONE_RE = /(?:\+\s?)?\d(?:[\s-]?\d){6,}/;
const TEL_RE = /\b(?:tel|puh)\.?\s*\+?\d|\bp\.\s*\+?\d/i;
const EMAIL_RE = /@|[\p{L}\d_]+[ .](?:gmail|outlook|hotmail)\.com\b/iu;

function hasContactToken(sentence: string): boolean {
  return PHONE_RE.test(sentence) || TEL_RE.test(sentence) || EMAIL_RE.test(sentence);
}

function words(text: string): string[] {
  return text.replace(URL_RE, " ").match(WORD_RE) ?? [];
}

/** Sentences of etBody that are mostly copied source-language text. */
export function leftoverSentences(
  sourceBody: string | null | undefined,
  etBody: string | null | undefined,
): string[] {
  const src = String(sourceBody ?? "");
  const et = String(etBody ?? "");
  if (!src.trim() || !et.trim()) return [];
  const srcWords = new Set(words(src).map((w) => w.toLowerCase()));
  const cleaned = et
    .replace(URL_RE, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(QUOTED_RE, " ");
  const out: string[] = [];
  for (const raw of cleaned.split(/(?<=[.!?])\s+/)) {
    const sentence = raw.trim();
    if (hasContactToken(sentence)) continue;
    const lower = words(sentence).filter((w) => w === w.toLowerCase());
    if (lower.length < LEFTOVER_MIN_WORDS) continue;
    const hits = lower.filter((w) => srcWords.has(w)).length;
    if (hits / lower.length >= LEFTOVER_MIN_SHARE) out.push(sentence);
  }
  return out;
}

/** Error text for translation_v2_error (without the [retry N] prefix). */
export function leftoverError(sentences: readonly string[]): string {
  const first = (sentences[0] ?? "").slice(0, 160);
  return "leftover source text: " + sentences.length +
    " sentence(s) not translated, e.g. \"" + first + "\"";
}
