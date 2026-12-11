// P200: per-item effort retry (news-translate-v2/effort-retry.ts) under vitest.
// Error strings follow translation_v2_error as written by buildErrorPatch:
// optional [retry N] prefix, engine label, P154b max_tokens detail.
import { describe, expect, it } from 'vitest';
import { effortForItem } from '../../supabase/functions/news-translate-v2/effort-retry';

const THINKING_ONLY = '[retry 3] sonnet: max_tokens hit; types=[thinking]; out=8192; text_len=0';

describe('P200 effortForItem', () => {
  it('thinking-only max_tokens with medium -> low', () => {
    expect(effortForItem(THINKING_ONLY, 'medium')).toBe('low');
  });

  it('thinking-only max_tokens with default -> low', () => {
    expect(effortForItem(THINKING_ONLY, 'default')).toBe('low');
  });

  it('thinking-only max_tokens with between_tools -> low', () => {
    expect(effortForItem(THINKING_ONLY, 'between_tools')).toBe('low');
  });

  it('thinking+text max_tokens without prefix with medium -> low', () => {
    const err = 'sonnet: max_tokens hit; types=[thinking,text]; out=8192; text_len=2400';
    expect(effortForItem(err, 'medium')).toBe('low');
  });

  it('text-only max_tokens keeps medium', () => {
    const err = 'sonnet: max_tokens hit; types=[text]; out=8192; text_len=30000';
    expect(effortForItem(err, 'medium')).toBe('medium');
  });

  it('no previous error keeps medium', () => {
    expect(effortForItem(null, 'medium')).toBe('medium');
  });

  it('leftover-guard error keeps medium', () => {
    const err = '[retry 1] leftover source text: 1 sentence(s) not translated, e.g. "Linnut saapuivat aikaisin tana vuonna rannikolle."';
    expect(effortForItem(err, 'medium')).toBe('medium');
  });

  it('thinking-only max_tokens with low stays low', () => {
    const err = '[retry 2] sonnet: max_tokens hit; types=[thinking]; out=8192; text_len=0';
    expect(effortForItem(err, 'low')).toBe('low');
  });
});
