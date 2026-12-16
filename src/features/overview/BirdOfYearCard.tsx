// src/features/overview/BirdOfYearCard.tsx
// P204c: Ulevaade "Aasta lind" card: the bird of the year's Elurikkus records per year with the first
// date of each year (get_species_year_stats), plus its EOU news (news_items, source eoy) and a map link.
import { useEffect, useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import type { BirdOfYear } from '@/lib/birdOfYear';
import { buildYearBars, fullDate, parseYearStats, shortDayMonth, type YearStatRow } from './birdOfYearStats';

type NewsRow = { readonly title: string; readonly url: string | null; readonly published_at: string | null };
type RpcCall = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

const T = {
  chip: 'AASTA LIND',
  waiting: (partitive: string) => `Ootame t\u00e4navust esimest ${partitive}.`,
  arrived: (date: string) => `T\u00e4navu esimene vaatlus ${date}.`,
  caption: 'Vaatlusi aastas \u00b7 esimene vaatlus \u00b7 Elurikkus',
  showOnMap: 'N\u00e4ita kaardil',
  news: 'EO\u00dc uudised',
  allNews: 'K\u00f5ik EO\u00dc uudised',
} as const;

const httpsOrNull = (u: unknown): string | null => (typeof u === 'string' && /^https:\/\/\S+$/.test(u) ? u : null);

export function BirdOfYearCard({ bird, avatarUrl, onShowOnMap }: { bird: BirdOfYear; avatarUrl?: string; onShowOnMap: () => void }) {
  const [rows, setRows] = useState<YearStatRow[] | null>(null);
  const [news, setNews] = useState<NewsRow[]>([]);
  const [newsOpen, setNewsOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    const rpc = supabase.rpc.bind(supabase) as unknown as RpcCall;
    void Promise.resolve(rpc('get_species_year_stats', { p_species: bird.nameEt, p_from_year: bird.year - 3 }))
      .then(({ data }) => { if (alive) setRows(parseYearStats(data)); }, () => { if (alive) setRows([]); });
    const like = `"*${bird.nameEt.replace(/[",()*]/g, '')}*"`;
    void Promise.resolve(
      supabase.from('news_items').select('title,url,permalink_url,published_at')
        .eq('source_slug', 'eoy').gte('published_at', `${bird.year - 1}-11-01`)
        .or(`title.ilike.${like},body.ilike.${like}`)
        .order('published_at', { ascending: false }).limit(5),
    ).then(({ data }) => {
      if (!alive || !Array.isArray(data)) return;
      setNews(data.map((r) => {
        const o = r as Record<string, unknown>;
        return { title: String(o.title ?? ''), url: httpsOrNull(o.url) ?? httpsOrNull(o.permalink_url), published_at: typeof o.published_at === 'string' ? o.published_at : null };
      }));
    }, () => undefined);
    return () => { alive = false; };
  }, [bird.nameEt, bird.year]);

  const bars = buildYearBars(rows ?? [], bird.year);
  const max = Math.max(1, ...bars.map((b) => b.count));
  const current = bars[bars.length - 1];
  const firstThisYear = current?.first ? fullDate(current.first) : null;

  return (
    <div className="rounded-lg border border-amber-300 border-l-4 border-l-amber-400 bg-gradient-to-b from-amber-50 to-amber-50/30 p-4 space-y-3">
      <div className="flex items-center gap-3">
        {avatarUrl ? <img src={avatarUrl} alt={bird.nameEt} className="w-12 h-12 rounded-full object-cover ring-2 ring-amber-400 shrink-0" loading="lazy" /> : null}
        <div className="min-w-0">
          <span className="inline-block rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-950">{T.chip} {bird.year}</span>
          <div className="mt-1 text-lg font-bold leading-tight">
            {bird.nameEt} <i className="text-sm font-normal text-muted-foreground">({bird.latin})</i>
          </div>
          <p className="text-sm text-amber-900/80">{firstThisYear ? T.arrived(firstThisYear) : T.waiting(bird.partitive)}</p>
        </div>
      </div>

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-md bg-amber-100/60" />
      ) : (
        <div>
          <div className="flex items-end gap-3 px-1">
            {bars.map((b) => (
              <div key={b.year} className="flex flex-1 flex-col items-center gap-1">
                <div className="text-xs font-bold tabular-nums text-amber-950">{b.count || '\u2013'}</div>
                <div
                  className={b.current && !b.count ? 'w-full max-w-12 rounded-t-md bg-[repeating-linear-gradient(45deg,#F5BD00_0_4px,#ffe9a3_4px_8px)]' : 'w-full max-w-12 rounded-t-md bg-amber-300'}
                  style={{ height: `${Math.max(4, Math.round((b.count / max) * 64))}px` }}
                />
                <div className="text-xs font-bold">{b.year}</div>
                <div className="text-[11px] text-muted-foreground">{shortDayMonth(b.first) ?? '\u2014'}</div>
              </div>
            ))}
          </div>
          <div className="mt-1 text-center text-[11px] text-muted-foreground">{T.caption}</div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="border-amber-300 bg-white" onClick={onShowOnMap}>
          <MapPin className="mr-1 h-3.5 w-3.5" />{T.showOnMap}
        </Button>
        <Button size="sm" variant="outline" className="border-amber-300 bg-white" aria-expanded={newsOpen} onClick={() => setNewsOpen((v) => !v)}>
          {T.news} ({news.length})
        </Button>
      </div>

      {newsOpen && (
        <ul className="space-y-1 text-sm">
          {news.map((n) => (
            <li key={`${n.published_at}-${n.title}`}>
              {n.url ? (
                <a href={n.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{n.title}</a>
              ) : n.title}
              <span className="text-xs text-muted-foreground">{' \u00b7 '}{fullDate(n.published_at)}</span>
            </li>
          ))}
          <li>
            <a href="https://www.eoy.ee/ET/uudised/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-amber-900 hover:underline">
              {T.allNews}<ExternalLink className="h-3 w-3" />
            </a>
          </li>
        </ul>
      )}
    </div>
  );
}
