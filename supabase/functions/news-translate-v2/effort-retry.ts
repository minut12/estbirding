// news-translate-v2 / effort-retry.ts -- P200 per-item thinking mode.
// A long post can spend the whole max_tokens budget on thinking and return no
// text ("max_tokens hit; types=[thinking]; ..."). Retrying it with the same
// effort fails the same way, so an item whose last error was a max_tokens hit
// with a thinking block is retried with thinking "between_tools" (no up-front
// thinking). P200c: effort "low" still thinks adaptively on Sonnet 5.5 and can
// still fill the cap, so it is not used here. Any [retry N] prefix and
// engine label (sonnet/gemini) are ignored. Pure, no Deno, imports nothing
// (P200b: NewsThinking lives here so the app tsc never pulls in index.ts):
// imported by index.ts and src/test/effortRetry.test.ts.
export type NewsThinking = "default" | "between_tools" | "low" | "medium";

const MAX_TOKENS_TYPES = "max_tokens hit; types=[";

/** Thinking mode for one item, given its previous translation_v2_error. */
export function effortForItem(
  prevError: string | null | undefined,
  mode: NewsThinking,
): NewsThinking {
  const err = String(prevError ?? "");
  const start = err.indexOf(MAX_TOKENS_TYPES);
  if (start < 0) return mode;
  const from = start + MAX_TOKENS_TYPES.length;
  const end = err.indexOf("]", from);
  if (end < 0) return mode;
  const types = err.slice(from, end).split(",").map((t) => t.trim());
  return types.includes("thinking") ? "between_tools" : mode;
}
