// vite/brandYearPlugin.ts
// P203: build-time swap of the yearly brand set (see src/lib/brandYear.ts).
// Copies public/brand/<year>/ files over the stable served paths in dist, so
// index.html, sw.js and the map iframes need no changes, and points og:image /
// twitter:image at /brand/<year>/og.png when the set has one.
// P245: dist/manifest.json names /brand/<year>/icon.png when the set has one.
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { manifestWithBrandIcon, pickBrandYear, resolveBrandYear } from '../src/lib/brandYear';

const SITE = 'https://estbirds.netlify.app';

// [file in public/brand/<year>/, served path it replaces in dist]
const FILES: readonly (readonly [string, string])[] = [
  ['icon.png', 'icon.png'],
  ['icon-96.png', 'icons/estbirds-96.png'],
  ['favicon.ico', 'favicon.ico'],
];

export const brandYearPlugin = (): Plugin => {
  let brandDir = '';
  let outDir = '';
  let year: number | null = null;
  return {
    name: 'estbirds-brand-year',
    apply: 'build',
    // P204a: the app reads the same override (src/lib/birdOfYear.ts), so the main
    // branch deploy previews next year's bird of the year too.
    config() {
      return { define: { __ICON_YEAR__: JSON.stringify(process.env.ICON_YEAR ?? '') } };
    },
    configResolved(c) {
      brandDir = path.join(c.publicDir, 'brand');
      outDir = path.resolve(c.root, c.build.outDir);
      const years = fs.existsSync(brandDir)
        ? fs.readdirSync(brandDir).filter((d) => /^\d{4}$/.test(d)).map(Number)
        : [];
      year = pickBrandYear(years, resolveBrandYear(process.env.ICON_YEAR, new Date()));
    },
    transformIndexHtml(html) {
      if (year === null) return html;
      const has = (f: string): boolean => fs.existsSync(path.join(brandDir, String(year), f));
      let out = html;
      // P203b: the browser tab gets its own round icon; /icon.png stays full-bleed
      // for home screens (Android/iOS round it themselves, browsers do not).
      if (has('tab-icon.png')) {
        out = out.replace(/(<link rel="icon"[^>]*href=")[^"]*(")/, `$1/brand/${year}/tab-icon.png$2`);
      }
      if (has('og.png')) {
        const og = `${SITE}/brand/${year}/og.png`;
        out = out
          .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${og}$2`)
          .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${og}$2`);
      }
      return out;
    },
    closeBundle() {
      console.log(`[brand-year] ICON_YEAR=${process.env.ICON_YEAR ?? '-'} -> set ${year ?? 'default (public/)'}`);
      if (year === null) return;
      for (const [src, dest] of FILES) {
        const from = path.join(brandDir, String(year), src);
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(outDir, dest));
      }
      // P245: a new icon URL is what makes installed Android apps update their icon.
      if (fs.existsSync(path.join(brandDir, String(year), 'icon.png'))) {
        const manifest = path.join(outDir, 'manifest.json');
        fs.writeFileSync(manifest, manifestWithBrandIcon(fs.readFileSync(manifest, 'utf8'), year));
      }
    },
  };
};
