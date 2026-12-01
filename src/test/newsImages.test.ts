import { describe, expect, it } from 'vitest';
import { extractImageUrl, isRejectedImageUrl } from '../../supabase/functions/_shared/rss-normalize';
import {
  chooseImageUrl,
  extractMetaImage,
  isRecentForOgImage,
} from '../../supabase/functions/_shared/source-fetch';

const EMOJI = 'https://s.w.org/images/core/emoji/17.0.2/72x72/1f399.png';
const PHOTO = 'https://www.birdlife.fi/wp-content/uploads/2026/11/Tampere-1480.jpg';
const PAGE = 'https://www.birdlife.fi/retkikummitapaaminen-2027';

describe('P191 isRejectedImageUrl', () => {
  it('rejects WordPress emoji and square tiny icons', () => {
    expect(isRejectedImageUrl(EMOJI)).toBe(true);
    expect(isRejectedImageUrl('https://example.com/icons/16x16/star.png')).toBe(true);
    expect(isRejectedImageUrl('https://example.com/icons/36x36/star.png')).toBe(true);
  });

  it('keeps normal photos and non-square size folders', () => {
    expect(isRejectedImageUrl(PHOTO)).toBe(false);
    expect(isRejectedImageUrl('https://example.com/img/72x36/a.png')).toBe(false);
    expect(isRejectedImageUrl('https://example.com/img/720x720/a.jpg')).toBe(false);
  });
});

describe('P191 extractImageUrl (rss-normalize)', () => {
  it('never picks an emoji; takes the next real body image', () => {
    const html = `<p><img src="${EMOJI}" alt="x"> Hei</p><img src="${PHOTO}">`;
    expect(extractImageUrl({ description: html }, undefined, PAGE)).toBe(PHOTO);
  });

  it('returns null when the body only has an emoji', () => {
    const html = `<p><img src="${EMOJI}" alt="x"> Hei</p>`;
    expect(extractImageUrl({ description: html }, undefined, PAGE)).toBeNull();
  });
});

describe('P191 extractMetaImage + chooseImageUrl (source-fetch)', () => {
  it('reads og:image (either attribute order) and decodes &amp;', () => {
    const a = `<head><meta property="og:image" content="${PHOTO}?a=1&amp;b=2" /></head>`;
    const b = `<head><meta content="${PHOTO}" property="og:image"></head>`;
    expect(extractMetaImage(a, PAGE)).toBe(`${PHOTO}?a=1&b=2`);
    expect(extractMetaImage(b, PAGE)).toBe(PHOTO);
  });

  it('falls back to twitter:image when og:image is an emoji', () => {
    const html = `<meta property="og:image" content="${EMOJI}"><meta name="twitter:image" content="${PHOTO}">`;
    expect(extractMetaImage(html, PAGE)).toBe(PHOTO);
  });

  it('returns null for an emoji-only or missing meta image', () => {
    expect(extractMetaImage(`<meta property="og:image" content="${EMOJI}">`, PAGE)).toBeNull();
    expect(extractMetaImage('<head></head>', PAGE)).toBeNull();
  });

  it('resolves a relative og:image against the page url', () => {
    const html = '<meta property="og:image" content="/wp-content/uploads/x.jpg">';
    expect(extractMetaImage(html, PAGE)).toBe('https://www.birdlife.fi/wp-content/uploads/x.jpg');
  });

  it('prefers og:image over the body <img> candidate, keeps the item image otherwise', () => {
    const bodyImg = 'https://www.birdlife.fi/wp-content/uploads/inline.jpg';
    expect(chooseImageUrl(bodyImg, PHOTO)).toBe(PHOTO);
    expect(chooseImageUrl(bodyImg, null)).toBe(bodyImg);
    expect(chooseImageUrl(null, null)).toBeNull();
  });
});

describe('P191 isRecentForOgImage', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');

  it('accepts items up to 14 days old', () => {
    expect(isRecentForOgImage('2026-11-30T08:00:00Z', now)).toBe(true);
    expect(isRecentForOgImage('2026-11-17T12:00:00Z', now)).toBe(true);
  });

  it('skips older or undated items', () => {
    expect(isRecentForOgImage('2026-11-10T00:00:00Z', now)).toBe(false);
    expect(isRecentForOgImage(null, now)).toBe(false);
    expect(isRecentForOgImage('not a date', now)).toBe(false);
  });
});
