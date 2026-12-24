import { useEffect, useState, useCallback, useMemo, type ReactNode } from 'react';
import { FeatureVersionBadge } from '@/components/FeatureVersionBadge';
import { GuideButton } from '@/components/GuideButton';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CountryFlag, hasCountryFlag } from '@/components/icons/CountryFlag';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/AuthContext';
import { withExactReport } from '@/lib/protectedExact';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import {
  PREDICTION_RATING_LABELS,
  PREDICTION_RATING_VALUES,
  SITE_INDEX_SPECIES_LEVEL,
  loadMyPredictionRatings,
  deletePredictionRating,
  upsertPredictionRating,
  type PredictionRating,
} from '@/lib/predictionRatings';
import { AlertTriangle, X, ExternalLink, Bird, MapPin, Eye, BarChart3, Lock } from 'lucide-react';
import { loadSpeciesMeta, type SpeciesMetaMap } from '@/lib/speciesMeta';
import { isSpringWindow } from '@/lib/speciesVisibility';
import { EvidenceListsSection } from './EvidenceListsSection';
import { HOOAEG_TOP_N, TEXT as EVIDENCE_TEXT, firstOccurrences, parseEvidenceLists, type EvidenceSegment } from './evidenceLists';
import RareObservationsFeed from './RareObservationsFeed';
import { groupEntriesBySpecies } from './entryGroups';
import { HkBackground } from './HkBackground';
import { RarityFindsLink } from './RarityFindsLink';
import { BirdOfYearCard } from './BirdOfYearCard';
import { currentBirdOfYear } from '@/lib/birdOfYear';
import { PredictionTrackRecord } from './PredictionTrackRecord';

function buildSciNameToEbirdCode(map: SpeciesMetaMap): Map<string, string> {
  const out = new Map<string, string>();
  Object.values(map || {}).forEach((m) => {
    const sci = (m?.scientificName || '').trim().toLowerCase();
    const code = (m?.ebirdCode || '').trim();
    if (sci && code && !out.has(sci)) out.set(sci, code);
  });
  return out;
}

function buildSciNameToAvatarUrl(map: SpeciesMetaMap): Map<string, string> {
  const out = new Map<string, string>();
  Object.values(map || {}).forEach((m) => {
    const sci = (m?.scientificName || '').trim().toLowerCase();
    const url = (m?.avatarUrl || '').trim();
    if (sci && url && !out.has(sci)) out.set(sci, url);
  });
  return out;
}

function lookupEbirdCode(speciesLat: string, lookup: Map<string, string>): string | undefined {
  const k = (speciesLat || '').trim().toLowerCase();
  return k ? lookup.get(k) : undefined;
}

function lookupAvatarUrl(speciesLat: string, lookup: Map<string, string>): string | undefined {
  const k = (speciesLat || '').trim().toLowerCase();
  return k ? lookup.get(k) : undefined;
}

type RarityTier = 'none' | 'rare' | 'super' | 'mega';

type EntrySource = 'ebird' | 'et_rarity_topup' | 'elurikkus';

type VaatlusEntry = {
  species_et: string;
  species_lat: string;
  date: string;
  location: string;
  region: string;
  country_code: string;
  observers: string[];
  lat?: number | null;
  lng?: number | null;
  count?: number | null;
  is_rarity: boolean;
  rarity_level?: RarityTier | null;
  rarity_reason?: string | null;
  documented?: string[];
  comparison_et?: string | null;
  ee_probability_pct?: number;
  source?: EntrySource | string;
  sub_id?: string | null;
  biology_et?: EntryBiology | null;
  sights_stats?: SightsStats | null;
  data_integrity?: 'verified' | 'unverified';
};

type EntryBiology = {
  habitat_behavior?: string;
  identification?: string;
};

type SightsStats = {
  total_obs: number;
  observer_count: number;
  first_date: string;
  last_date: string;
};

function pluralizeObs(n: number): string {
  return n === 1 ? '1 vaatlus' : `${n} vaatlust`;
}

function pluralizeObserver(n: number): string {
  return n === 1 ? '1 vaatleja' : `${n} vaatlejat`;
}

function formatDateRange(first: string, last: string): string {
  const f = parseDate(first);
  const l = parseDate(last);
  if (!f && !l) return '';
  if (!f) return dayMonthFmt.format(l!);
  if (!l) return dayMonthFmt.format(f);
  if (first === last) return dayMonthFmt.format(f);
  return `${dayMonthFmt.format(f)} – ${dayMonthFmt.format(l)}`;
}

const SOURCE_DISPLAY: Record<string, { label: string; emoji: string }> = {
  ebird: { label: 'eBird', emoji: '🐦' },
  et_rarity_topup: { label: 'eBird', emoji: '🐦' },
  elurikkus: { label: 'elurikkus.ee', emoji: '🌿' },
};

function getSourceDisplay(source: string | undefined): { label: string; emoji: string } | null {
  if (!source) return null;
  return SOURCE_DISPLAY[source] ?? null;
}

function effectiveRarityTier(entry: VaatlusEntry): RarityTier {
  const lvl = entry.rarity_level;
  if (lvl === 'mega' || lvl === 'super' || lvl === 'rare' || lvl === 'none') return lvl;
  // Backwards compat: old rows without rarity_level
  return entry.is_rarity ? 'super' : 'none';
}

const TIER_RANK: Record<RarityTier, number> = { mega: 3, super: 2, rare: 1, none: 0 };

type SourceObservation = {
  species_lat?: string;
  date?: string;
  location?: string;
  sub_id?: string;
  has_media?: boolean;
};

type VaatlusteRaport = {
  id: string;
  generated_at: string;
  period_start: string;
  period_end: string;
  intro_et: string | null;
  estonia_narrative_et: string | null;
  estonia_entries: VaatlusEntry[];
  europe_narrative_et: string | null;
  europe_entries: VaatlusEntry[];
  source_data?: {
    estonia?: SourceObservation[];
    europe?: SourceObservation[];
  } | null;
};

// ───────── Tõenäosus tab types (Phase 7) ─────────
// ToenaosusEntry is a strict superset of VaatlusEntry — the existing card
// fields render the same way; the four new fields power the probability
// badge, "Lähim vaatlus", "Naabermaad", and "Miks tõenäoline?" lines.
type ToenaosusNeighborBreakdown = {
  country_code: string;
  obs_count: number;
  last_date: string;
};

type ToenaosusEntry = VaatlusEntry & {
  ee_probability_pct: number;          // 10..85, mandatory here
  distance_to_ee_km: number;
  total_neighbor_obs_30d: number;
  neighbor_breakdown: ToenaosusNeighborBreakdown[];
  why_likely_et: string;
  probability_factors?: {
    tier_base: number;
    distance_factor: number;
    count_factor: number;
    season_factor: number;
    corridor_factor?: number;
    // v2 additions, optional for legacy compatibility
    adjacency_bonus?: number;
    raw_score?: number;
    formula_version?: string;
  };
  arrival_window_et?: string | null;
  timing_band?: string | null;
  freshest_obs_days?: number | null;
  ee_obs_count?: number;
  ee_last_date?: string | null;
  ee_last_location?: string | null;
  // v8+ arrival sites, optional for legacy compatibility
  likely_arrival_sites_et?: Array<{ name: string; reasoning: string }>;
  avatar_url?: string | null;
  // v4 payload field (orchestrator index.ts :2209). Optional for legacy rows;
  // P7a keys prediction_ratings on it.
  ebird_code?: string;
};

type ToenaosusRaport = {
  id: string;
  generated_at: string;
  period_start: string;
  period_end: string;
  season: 'spring_summer' | 'fall_winter';
  regions: string[];
  intro_et: string | null;
  entries: ToenaosusEntry[];
  // P184d2: raw jsonb; parsed with parseEvidenceLists.
  evidence_lists?: unknown;
  source_data: Record<string, unknown> | null;
  model: string | null;
  generation_meta: Record<string, unknown> | null;
};

type KevadranneArrival = {
  species_et: string;
  species_lat: string | null;
  first_obs_date: string;
  locality: string | null;
  county: string | null;
  observer: string | null;
  obs_count_in_period: number;
};

type ElurikkusRaport = {
  id: string;
  generated_at: string;
  period_start: string;
  period_end: string;
  intro_et: string | null;
  estonia_entries: VaatlusEntry[];
  kevadranne_narrative_et: string | null;
  kevadranne_arrivals: KevadranneArrival[];
  generation_meta?: Record<string, unknown>;
};

function mergeEstoniaEntries(
  fromVaatluste: VaatlusEntry[] | undefined,
  fromElurikkus: VaatlusEntry[] | undefined,
): VaatlusEntry[] {
  const all = [...(fromVaatluste ?? []), ...(fromElurikkus ?? [])];
  const seen = new Set<string>();
  const merged: VaatlusEntry[] = [];
  for (const e of all) {
    const key = [
      String(e.species_lat ?? '').toLowerCase().trim(),
      String(e.date ?? '').trim(),
      String(e.location ?? '').toLowerCase().trim(),
    ].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(e);
  }
  return merged;
}

function buildSubIdLookup(obs: SourceObservation[] | undefined): Map<string, string> {
  const m = new Map<string, string>();
  if (!Array.isArray(obs)) return m;
  for (const o of obs) {
    if (!o?.sub_id) continue;
    const key = `${o.species_lat || ''}|${o.date || ''}|${o.location || ''}`;
    if (!m.has(key)) m.set(key, o.sub_id);
  }
  return m;
}

function findSubId(entry: VaatlusEntry, lookup: Map<string, string>): string | undefined {
  return lookup.get(`${entry.species_lat}|${entry.date}|${entry.location}`) ?? entry.sub_id ?? undefined;
}

function buildHasMediaLookup(obs: SourceObservation[] | undefined): Set<string> {
  const s = new Set<string>();
  if (!Array.isArray(obs)) return s;
  for (const o of obs) {
    if (o?.has_media) s.add(`${o.species_lat || ''}|${o.date || ''}|${o.location || ''}`);
  }
  return s;
}
function findHasMedia(entry: VaatlusEntry, set: Set<string>): boolean {
  return set.has(`${entry.species_lat}|${entry.date}|${entry.location}`);
}

const dayMonthFmt = new Intl.DateTimeFormat('et-EE', { day: 'numeric', month: 'long' });
const dayMonthYearFmt = new Intl.DateTimeFormat('et-EE', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('et-EE', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

function parseDate(s: string): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatPeriod(start: string, end: string): string {
  const s = parseDate(start);
  const e = parseDate(end);
  if (!s || !e) return `${start} – ${end}`;
  const sameYear = s.getFullYear() === e.getFullYear();
  const left = sameYear ? dayMonthFmt.format(s) : dayMonthYearFmt.format(s);
  const right = dayMonthYearFmt.format(e);
  return `${left} – ${right}`;
}

function formatRelative(iso: string): string {
  const d = parseDate(iso);
  if (!d) return '';
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'just nüüd';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} ${min === 1 ? 'minut' : 'minutit'} tagasi`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ${hr === 1 ? 'tund' : 'tundi'} tagasi`;
  return dateTimeFmt.format(d);
}

function formatEntryDate(s: string): string {
  const d = parseDate(s);
  return d ? dayMonthFmt.format(d) : s;
}

function formatObservers(observers: string[] | undefined): { text: string; unknown: boolean } {
  const cleaned = (observers || []).map((o) => (o || '').trim()).filter(Boolean);
  const onlyUnknown =
    cleaned.length === 0 ||
    cleaned.every((o) => o === '(vaatleja teadmata)' || o.toLowerCase() === 'vaatleja teadmata');
  if (onlyUnknown) return { text: 'Vaatleja teadmata', unknown: true };
  return { text: cleaned.join(', '), unknown: false };
}

type ChecklistExtra = { comments: { speciesCode: string; text: string }[]; checklistComment: string | null; photoCount: number };

async function fetchChecklistExtra(subId: string): Promise<ChecklistExtra | null> {
  const key = `bm_ebird_cl_v1:${subId}`;
  try { const hit = sessionStorage.getItem(key); if (hit) return JSON.parse(hit) as ChecklistExtra; } catch { /* ignore */ }
  try {
    const r = await fetch(`/api/ebird-checklist?subId=${encodeURIComponent(subId)}`);
    if (!r.ok) return null;
    const j = await r.json();
    if (!j?.ok) return null;
    const out: ChecklistExtra = { comments: Array.isArray(j.comments) ? j.comments : [], checklistComment: j.checklistComment ?? null, photoCount: Number(j.photoCount) || 0 };
    try { sessionStorage.setItem(key, JSON.stringify(out)); } catch { /* ignore */ }
    return out;
  } catch { return null; }
}

function ChecklistDetails({ subId, ebirdCode }: { subId: string; ebirdCode?: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [data, setData] = useState<ChecklistExtra | null>(null);
  useEffect(() => {
    if (!open || state !== 'idle') return;
    setState('loading');
    fetchChecklistExtra(subId).then((d) => { setData(d); setState(d ? 'done' : 'error'); });
  }, [open, state, subId]);
  const mine = data ? data.comments.filter((c) => !ebirdCode || c.speciesCode === ebirdCode) : [];
  const shown = mine.length ? mine : (data?.comments ?? []);
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-xs text-primary hover:underline">
        {open ? '\u25BE Peida kontrollnimekirja andmed' : '\u25B8 Kontrollnimekirja andmed'}
      </button>
      {open && state === 'loading' && <p className="text-xs text-muted-foreground">Laen&hellip;</p>}
      {open && state === 'error' && <p className="text-xs text-muted-foreground">Kontrollnimekirja andmeid ei saanud laadida.</p>}
      {open && state === 'done' && data && (
        <div className="space-y-2">
          {shown.length === 0 && !data.checklistComment && <p className="text-xs text-muted-foreground">Vaatleja kommentaari pole.</p>}
          {shown.map((c, i) => (
            <blockquote key={i} className="border-l-2 border-border pl-3 text-sm italic">{c.text}</blockquote>
          ))}
          {data.checklistComment && shown.length === 0 && (
            <blockquote className="border-l-2 border-border pl-3 text-sm italic">{data.checklistComment}</blockquote>
          )}
          {data.photoCount > 0 && <p className="text-xs text-muted-foreground">{data.photoCount} fotot kontrollnimekirjas</p>}
        </div>
      )}
    </div>
  );
}

function EntryCard({ entry, subId, ebirdCode, avatarUrl, domId, hasMedia, onShowOnMap, showHk }: { entry: VaatlusEntry; subId?: string; ebirdCode?: string; avatarUrl?: string; domId?: string; hasMedia?: boolean; onShowOnMap?: () => void; showHk?: boolean }) {
  const tier = effectiveRarityTier(entry);
  const flag = entry.country_code && entry.country_code !== 'EE' && hasCountryFlag(entry.country_code) ? entry.country_code : undefined;
  const obs = formatObservers(entry.observers);
  const isUnverified = entry.data_integrity === 'unverified';
  return (
    <Card
      id={domId}
      className={cn(
        'p-4 space-y-2',
        tier === 'rare' && 'border-l-4 border-l-amber-500 bg-amber-50/40',
        tier === 'super' && 'border-l-4 border-l-destructive bg-destructive/5',
        tier === 'mega' && 'border-l-8 border-l-red-800 bg-red-900/5 ring-1 ring-red-800/40 shadow-md',
      )}
    >
      {tier !== 'none' && (
        <div className="flex items-center gap-2">
          {tier === 'rare' && (
            <Badge className="gap-1 bg-amber-500 text-white hover:bg-amber-500/90 border-transparent">
              Rari
            </Badge>
          )}
          {tier === 'super' && (
            <Badge className="gap-1 bg-red-600 text-white hover:bg-red-600/90 border-transparent">
              <AlertTriangle className="w-3 h-3" />
              Super rari
            </Badge>
          )}
          {tier === 'mega' && (
            <Badge className="gap-1 bg-red-800 text-white hover:bg-red-800/90 border-transparent font-bold shadow-sm">
              <AlertTriangle className="w-3 h-3" />
              Mega rari
            </Badge>
          )}
        </div>
      )}
      <div className="flex items-start gap-3">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={entry.species_et}
            loading="lazy"
            className="w-14 h-14 rounded-md object-cover shrink-0 bg-muted"
          />
        ) : (
          <div className="w-14 h-14 rounded-md shrink-0 bg-muted flex items-center justify-center text-muted-foreground">
            <Bird className="w-7 h-7" />
          </div>
        )}
        <div className="flex flex-wrap items-baseline gap-x-2 min-w-0 flex-1">
          <span className="font-semibold">{entry.species_et}</span>
          <span className="italic text-muted-foreground text-sm">({entry.species_lat})</span>
        </div>
      </div>
      {tier !== 'none' && entry.rarity_reason && (
        <p className={cn('text-sm', tier === 'rare' ? 'text-amber-700' : 'text-destructive')}>{entry.rarity_reason}</p>
      )}
      <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{formatEntryDate(entry.date)}</span>
        <span>·</span>
        <span>{entry.location}</span>
        {entry.country_code && entry.country_code !== 'EE' && (flag || entry.region) && (
          <>
            <span>·</span>
            {flag && <CountryFlag code={flag} />}
            {entry.region && <span>{entry.region}</span>}
          </>
        )}
        {(!entry.country_code || entry.country_code === 'EE') && entry.region && (
          <>
            <span>·</span>
            <span>{entry.region}</span>
          </>
        )}
        {typeof entry.count === 'number' && entry.count > 0 && (
          <>
            <span>&middot;</span>
            <span>{formatIsendid(entry.count)}</span>
          </>
        )}
        {(() => {
          const src = getSourceDisplay(entry.source);
          if (!src) return null;
          return (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-xs">
                <span aria-hidden>{src.emoji}</span>
                <span>{src.label}</span>
              </span>
            </>
          );
        })()}
      </div>
      {!obs.unknown && (
        <div className="text-sm">
          <span className="text-muted-foreground">Vaatleja(d): </span>
          <span>{obs.text}</span>
        </div>
      )}
      {(subId || hasMedia || onShowOnMap) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {subId && (entry.source === 'ebird' || entry.source === 'et_rarity_topup') && (
            <a href={`https://ebird.org/checklist/${subId}`} target="_blank" rel="noopener noreferrer"
               className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary">
              Kontrollnimekiri <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {subId && entry.source === 'elurikkus' && (
            <a href={`https://elurikkus.ee/app/occurrences/occurrence/${encodeURIComponent(subId)}`} target="_blank" rel="noopener noreferrer"
               className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary">
              Vaata vaatlust <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {onShowOnMap && (
            <button type="button" onClick={onShowOnMap}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary">
              <MapPin className="w-3 h-3" /> N&auml;ita kaardil
            </button>
          )}
          {hasMedia && <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">fotoga</span>}
        </div>
      )}
      {subId && (entry.source === 'ebird' || entry.source === 'et_rarity_topup') && (
        <ChecklistDetails subId={subId} ebirdCode={ebirdCode} />
      )}
      {!isUnverified && entry.documented && entry.documented.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {entry.documented.map((d) => {
            const isFoto = d.toLowerCase() === 'foto';
            if (isFoto && avatarUrl) return null;
            if (isFoto && ebirdCode) {
              return (
                <a
                  key={d}
                  href={`https://ebird.org/species/${ebirdCode}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Badge variant="secondary" className="capitalize gap-1 hover:bg-secondary/80 cursor-pointer">
                    {d}
                    <ExternalLink className="w-3 h-3" />
                  </Badge>
                </a>
              );
            }
            if (isFoto && subId) {
              return (
                <a
                  key={d}
                  href={`https://ebird.org/checklist/${subId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Badge variant="secondary" className="capitalize gap-1 hover:bg-secondary/80 cursor-pointer">
                    {d}
                    <ExternalLink className="w-3 h-3" />
                  </Badge>
                </a>
              );
            }
            return (
              <Badge key={d} variant="secondary" className="capitalize">{d}</Badge>
            );
          })}
        </div>
      )}
      {Number.isFinite(entry.ee_probability_pct) && (
        <div className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="Hetkeline tõenäosus liiki Eestis kohata">
          <span className="font-medium">Eesti tõenäosus:</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold text-secondary-foreground">
            {entry.ee_probability_pct}%
          </span>
        </div>
      )}
      {entry.comparison_et && (
        <p className="text-sm italic text-muted-foreground">{entry.comparison_et}</p>
      )}
      {entry.biology_et && typeof entry.biology_et === 'object' && (
        (entry.biology_et.habitat_behavior || entry.biology_et.identification) && (
          <div className="mt-3 pt-3 border-t border-border/40 space-y-3">
            {entry.biology_et.habitat_behavior && (
              <div>
                <h4 className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  Elupaik ja käitumine
                </h4>
                <p className="text-sm">{entry.biology_et.habitat_behavior}</p>
              </div>
            )}
            {entry.biology_et.identification && (
              <div>
                <h4 className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <Eye className="h-3 w-3" />
                  Tunnused
                </h4>
                <p className="text-sm">{entry.biology_et.identification}</p>
              </div>
            )}
          </div>
        )
      )}
      {showHk && entry.species_lat && <HkBackground sci={entry.species_lat} et={entry.species_et} />}
      {!isUnverified && entry.sights_stats && typeof entry.sights_stats === 'object' && Number.isFinite(entry.sights_stats.total_obs) && (
        <div className="mt-3 pt-3 border-t border-border/40 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <BarChart3 className="h-3 w-3 shrink-0" />
          <span>{pluralizeObs(entry.sights_stats.total_obs)}</span>
          {entry.sights_stats.observer_count != null && entry.sights_stats.observer_count > 0 && (
            <>
              <span aria-hidden>·</span>
              <span>{pluralizeObserver(entry.sights_stats.observer_count)}</span>
            </>
          )}
          {(entry.sights_stats.first_date || entry.sights_stats.last_date) && (
            <>
              <span aria-hidden>·</span>
              <span>{formatDateRange(entry.sights_stats.first_date, entry.sights_stats.last_date)}</span>
            </>
          )}
        </div>
      )}
      {isUnverified && (
        <p className="text-xs text-muted-foreground italic mt-2">
          Üldised andmed liigi kohta; konkreetne vaatluskirje ei ole kättesaadav
        </p>
      )}
    </Card>
  );
}

function ArrivalsList({
  arrivals,
  periodStart,
  periodEnd,
}: {
  arrivals: KevadranneArrival[];
  periodStart?: string;
  periodEnd?: string;
}) {
  if (!Array.isArray(arrivals) || arrivals.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4">
        Selles perioodis uusi saabujaid ei tuvastatud.
      </p>
    );
  }

  const periodLabel =
    periodStart && periodEnd ? `${formatEntryDate(periodStart)} – ${formatEntryDate(periodEnd)}` : '';

  return (
    <div className="space-y-3 py-4">
      {periodLabel && (
        <p className="text-sm font-medium">Uusi saabujad perioodil {periodLabel}:</p>
      )}
      <ul className="space-y-2 list-none pl-0">
        {arrivals.map((arr, idx) => (
          <li
            key={`${arr.species_lat ?? arr.species_et}-${arr.first_obs_date}-${idx}`}
            className="text-sm leading-relaxed"
          >
            <strong>{arr.species_et}</strong>
            {arr.species_lat && (
              <em className="text-muted-foreground"> ({arr.species_lat})</em>
            )}
            {' – '}
            <span>{formatEntryDate(arr.first_obs_date)}</span>
            {arr.locality && (
              <span>
                {', '}
                {arr.locality}
                {arr.county && `, ${arr.county}`}
              </span>
            )}
            {arr.observer && (
              <span className="text-muted-foreground"> ({arr.observer})</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function sortEntries(entries: VaatlusEntry[]): VaatlusEntry[] {
  return [...entries].sort((a, b) => {
    const tierDiff = TIER_RANK[effectiveRarityTier(b)] - TIER_RANK[effectiveRarityTier(a)];
    if (tierDiff !== 0) return tierDiff;
    return (b.date || '').localeCompare(a.date || '');
  });
}

async function fetchLatestVaatluste(isAdmin: boolean): Promise<VaatlusteRaport | null> {
  const { data, error } = await (supabase as any)
    .from('vaatluste_raport')
    .select('*')
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const row = await withExactReport('vaatluste_raport', (data || null) as VaatlusteRaport | null, isAdmin);
  if (row) {
    row.estonia_entries = Array.isArray(row.estonia_entries) ? row.estonia_entries : [];
    row.europe_entries = Array.isArray(row.europe_entries) ? row.europe_entries : [];
  }
  return row;
}

/**
 * P7a species-level rating chips on a Tõenäosus entry card. Presentational —
 * the parent owns the load and the write, so the card does not fire one query
 * per entry. site_index is always -1 here: the card shows no per-site rows, so
 * a site-level value would record a rating against a site nobody was shown.
 */
const RATING_STYLE: Record<PredictionRating, { dot: string; on: string }> = {
  oige:      { dot: 'bg-emerald-600', on: 'bg-emerald-600 border-emerald-600 text-white' },
  osaliselt: { dot: 'bg-amber-500',   on: 'bg-amber-500 border-amber-500 text-white' },
  vale:      { dot: 'bg-red-600',     on: 'bg-red-600 border-red-600 text-white' },
  voimatu:   { dot: 'bg-stone-500',   on: 'bg-stone-500 border-stone-500 text-white' },
};

function PredictionRateChips({ ebirdCode, current, note, pending, message, isAnon, onRate, onNote }: {
  ebirdCode: string;
  current: PredictionRating | null;
  note: string | null;
  pending: boolean;
  message: string | null;
  isAnon: boolean;
  onRate: (rating: PredictionRating) => void;
  onNote: (note: string) => void;
}) {
  const [draft, setDraft] = useState(note ?? '');
  useEffect(() => { setDraft(note ?? ''); }, [note]);
  if (isAnon) return <p className="text-xs text-muted-foreground">Hindamiseks logi sisse</p>;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold">Kas ennustus oli &otilde;ige?</p>
        {message && <span className="text-xs text-muted-foreground">{message}</span>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {PREDICTION_RATING_VALUES.map((value) => {
          const on = current === value;
          const st = RATING_STYLE[value];
          return (
            <button
              key={value}
              type="button"
              disabled={pending}
              aria-pressed={on}
              onClick={() => onRate(value)}
              className={cn(
                'relative flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                on ? st.on : 'bg-card border-border text-foreground hover:border-muted-foreground',
                pending && 'opacity-60',
              )}
            >
              <span className={cn('h-2 w-2 rounded-full', on ? 'bg-white' : cn(st.dot, 'opacity-60'))} />
              <span className="capitalize">{PREDICTION_RATING_LABELS[value]}</span>
              {on && <X className="absolute right-1 top-1 h-2.5 w-2.5 opacity-70" />}
            </button>
          );
        })}
      </div>
      {current && (
        <div className="space-y-1">
          <textarea
            id={`rating-note-${ebirdCode}`}
            value={draft}
            maxLength={300}
            rows={2}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => onNote(draft)}
            placeholder="Miks? L&uuml;hike m&auml;rkus j&otilde;uab j&auml;rgmise ennustuse koostamisel Sonnetile."
            className="w-full resize-y rounded-md border border-border bg-card px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Vabatahtlik</span>
            <span className="tabular-nums">{draft.length}/300</span>
          </div>
        </div>
      )}
    </div>
  );
}

async function fetchLatestToenaosus(isAdmin: boolean): Promise<ToenaosusRaport | null> {
  const { data, error } = await supabase
    .from('toenaosus_raport')
    .select('*')
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const row = await withExactReport('toenaosus_raport', ((data || null) as unknown) as ToenaosusRaport | null, isAdmin);
  if (row) {
    row.entries = Array.isArray(row.entries) ? row.entries : [];
    row.regions = Array.isArray(row.regions) ? row.regions : [];
  }
  return row;
}

async function fetchLatestElurikkus(isAdmin: boolean): Promise<ElurikkusRaport | null> {
  const { data, error } = await (supabase as any)
    .from('elurikkus_raport')
    .select('*')
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const row = await withExactReport('elurikkus_raport', (data || null) as ElurikkusRaport | null, isAdmin);
  if (row) {
    const raw = Array.isArray(row.estonia_entries) ? row.estonia_entries : [];
    // elurikkus.ee rows store a single `observer` (string); the UI expects `observers` (string[]).
    row.estonia_entries = raw.map((e: any) => {
      if (Array.isArray(e?.observers)) return e;
      const single = typeof e?.observer === 'string' ? e.observer.trim() : '';
      return { ...e, observers: single ? [single] : [] };
    });
    row.kevadranne_arrivals = Array.isArray(row.kevadranne_arrivals) ? row.kevadranne_arrivals : [];
  }
  return row;
}

// P6: the section the Ülevaade tab is showing. Exported so the router-state payload posted from
// MapTab and the local state here cannot drift apart.
export type OverviewSection = 'ee' | 'eu' | 'arrivals' | 'toenaosus' | 'arhiiv';

const OVERVIEW_SECTIONS: readonly OverviewSection[] = ['ee', 'eu', 'arrivals', 'toenaosus', 'arhiiv'];

function isOverviewSection(value: unknown): value is OverviewSection {
  return typeof value === 'string' && (OVERVIEW_SECTIONS as readonly string[]).includes(value);
}

type PremiumSection = 'arrivals' | 'toenaosus' | 'arhiiv';
const PREMIUM_SECTIONS: readonly PremiumSection[] = ['arrivals', 'toenaosus', 'arhiiv'];
function isPremiumSection(value: OverviewSection): value is PremiumSection {
  return (PREMIUM_SECTIONS as readonly string[]).includes(value);
}
const PREMIUM_COPY: Record<PremiumSection, { title: ReactNode; body: ReactNode }> = {
  arrivals: { title: <>Saabujad</>, body: <>Kevadel n&auml;ed Premiumiga ka saabujate nimekirja. Tellimine tuleb peagi.</> },
  toenaosus: { title: <>T&otilde;en&auml;osus</>, body: <>Premiumiga n&auml;ed liikide t&otilde;en&auml;osust oma kandis. Tellimine tuleb peagi.</> },
  arhiiv: { title: <>Naabermaad</>, body: <>Premiumiga n&auml;ed haruldusi naabermaadest. Tellimine tuleb peagi.</> },
};

// The shape MapTab pushes as router state. Everything is optional: the state may be absent (direct
// visit, refresh) or written by an older build, so each field is narrowed before use.
type EstbirdingNavState = {
  section?: unknown;
  ebirdCode?: unknown;
};

function readEstbirdingState(state: unknown): EstbirdingNavState | null {
  if (!state || typeof state !== 'object') return null;
  const nested = (state as { estbirding?: unknown }).estbirding;
  if (!nested || typeof nested !== 'object') return null;
  return nested as EstbirdingNavState;
}

// P102: individual count label, shown for every count > 0 (null/0 hidden).
function formatIsendid(n: number): string {
  return n === 1 ? '1 isend' : `${n} isendit`;
}

// P98/P98b: one Ulevaade (Eesti + Euroopa) card per species when it has 2+ entries. Rows are newest first.
function SpeciesObsRow({ entry, subId, hasMedia, ebirdCode }: { entry: VaatlusEntry; subId?: string; hasMedia: boolean; ebirdCode?: string }) {
  const obs = formatObservers(entry.observers);
  const src = getSourceDisplay(entry.source);
  const isEbird = entry.source === 'ebird' || entry.source === 'et_rarity_topup';
  const isElu = entry.source === 'elurikkus';
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium shrink-0 sm:w-24">{formatEntryDate(entry.date)}</span>
        <span className="order-last basis-full min-w-0 text-muted-foreground sm:order-none sm:basis-auto sm:flex-1">
          {entry.country_code && entry.country_code !== 'EE' && hasCountryFlag(entry.country_code) ? (
            <span className="mr-1 inline-flex align-middle"><CountryFlag code={entry.country_code} /></span>
          ) : null}
          {entry.location}
          {entry.region ? <> &middot; {entry.region}</> : null}
          {!obs.unknown ? <> &middot; {obs.text}</> : null}
        </span>
        {typeof entry.count === 'number' && entry.count > 0 && (
          <span className="text-xs text-muted-foreground">{formatIsendid(entry.count)}</span>
        )}
        {src && (
          <span className="inline-flex items-center gap-1 text-xs">
            <span aria-hidden>{src.emoji}</span>
            <span>{src.label}</span>
          </span>
        )}
        {hasMedia && <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">fotoga</span>}
        {subId && isEbird && (
          <a href={`https://ebird.org/checklist/${subId}`} target="_blank" rel="noopener noreferrer"
             className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary">
            Kontrollnimekiri <ExternalLink className="w-3 h-3" />
          </a>
        )}
        {subId && isElu && (
          <a href={`https://elurikkus.ee/app/occurrences/occurrence/${encodeURIComponent(subId)}`} target="_blank" rel="noopener noreferrer"
             className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary">
            Vaata vaatlust <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      {subId && isEbird && (
        <div className="mt-1">
          <ChecklistDetails subId={subId} ebirdCode={ebirdCode} />
        </div>
      )}
    </li>
  );
}

function SpeciesCard({ items, domIds, subIdFor, hasMediaFor, ebirdCode, avatarUrl, onShowOnMap, showHk }: {
  items: VaatlusEntry[];
  domIds: string[];
  subIdFor: (e: VaatlusEntry) => string | undefined;
  hasMediaFor: (e: VaatlusEntry) => boolean;
  ebirdCode?: string;
  avatarUrl?: string;
  onShowOnMap?: () => void;
  /** P170d: HK taust box (Eesti cards only). */
  showHk?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const head = items[0];
  const tier = items.reduce<RarityTier>((best, it) => {
    const t = effectiveRarityTier(it);
    return TIER_RANK[t] > TIER_RANK[best] ? t : best;
  }, 'none');
  const reason = items.find((it) => it.rarity_reason)?.rarity_reason;
  const eluComparison = items.find((it) => it.source === 'elurikkus' && it.comparison_et)?.comparison_et;
  // eBird comparison_et is per observation; show it once only when every row carries the identical text.
  const sameComparison = head.comparison_et && items.every((it) => it.comparison_et === head.comparison_et) ? head.comparison_et : null;
  const comparison = eluComparison || sameComparison;
  const dates = items.map((it) => it.date).filter(Boolean).sort();
  const shown = showAll ? items : items.slice(0, 3);
  const statsBySource: Array<{ src: string; stats: SightsStats }> = [];
  for (const it of items) {
    const s = it.sights_stats;
    const src = String(it.source || '');
    if (it.data_integrity === 'unverified' || !s || !Number.isFinite(s.total_obs)) continue;
    if (statsBySource.some((x) => x.src === src)) continue;
    statsBySource.push({ src, stats: s });
  }
  return (
    <Card
      id={domIds[0]}
      data-entry-card=""
      className={cn(
        'p-4 space-y-2',
        tier === 'rare' && 'border-l-4 border-l-amber-500 bg-amber-50/40',
        tier === 'super' && 'border-l-4 border-l-destructive bg-destructive/5',
        tier === 'mega' && 'border-l-8 border-l-red-800 bg-red-900/5 ring-1 ring-red-800/40 shadow-md',
      )}
    >
      {domIds.slice(1).map((id) => <span key={id} id={id} className="block h-0" aria-hidden />)}
      {tier !== 'none' && (
        <div className="flex items-center gap-2">
          {tier === 'rare' && <Badge className="gap-1 bg-amber-500 text-white hover:bg-amber-500/90 border-transparent">Rari</Badge>}
          {tier === 'super' && (
            <Badge className="gap-1 bg-red-600 text-white hover:bg-red-600/90 border-transparent">
              <AlertTriangle className="w-3 h-3" />
              Super rari
            </Badge>
          )}
          {tier === 'mega' && (
            <Badge className="gap-1 bg-red-800 text-white hover:bg-red-800/90 border-transparent font-bold shadow-sm">
              <AlertTriangle className="w-3 h-3" />
              Mega rari
            </Badge>
          )}
        </div>
      )}
      <div className="flex items-start gap-3">
        {avatarUrl ? (
          <img src={avatarUrl} alt={head.species_et} loading="lazy" className="w-14 h-14 rounded-md object-cover shrink-0 bg-muted" />
        ) : (
          <div className="w-14 h-14 rounded-md shrink-0 bg-muted flex items-center justify-center text-muted-foreground">
            <Bird className="w-7 h-7" />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold">{head.species_et}</span>
            <span className="italic text-muted-foreground text-sm">({head.species_lat})</span>
          </div>
          <div className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{pluralizeObs(items.length)}</span>
            {dates.length > 0 && <> &middot; {formatDateRange(dates[0], dates[dates.length - 1])}</>}
            {head.location ? <> &middot; viimati {head.location}</> : null}
          </div>
        </div>
      </div>
      {tier !== 'none' && reason && (
        <p className={cn('text-sm', tier === 'rare' ? 'text-amber-700' : 'text-destructive')}>{reason}</p>
      )}
      {comparison && <p className="text-sm italic text-muted-foreground">{comparison}</p>}
      <ul className="divide-y divide-border/40 border-t border-border/40">
        {shown.map((it, i) => (
          <SpeciesObsRow
            key={`${it.date}-${it.location}-${i}`}
            entry={it}
            subId={subIdFor(it)}
            hasMedia={hasMediaFor(it)}
            ebirdCode={ebirdCode}
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-1.5">
        {items.length > 3 && (
          <button type="button" onClick={() => setShowAll((v) => !v)}
            className="inline-flex min-h-8 items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-medium hover:border-primary">
            {showAll ? <>N&auml;ita v&auml;hem</> : <>N&auml;ita k&otilde;iki ({items.length})</>}
          </button>
        )}
        {onShowOnMap && (
          <button type="button" onClick={onShowOnMap}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary">
            <MapPin className="w-3 h-3" /> N&auml;ita kaardil
          </button>
        )}
      </div>
      {showHk && head.species_lat && <HkBackground sci={head.species_lat} et={head.species_et} />}
      {statsBySource.length > 0 && (
        <div className="mt-3 pt-3 border-t border-border/40 space-y-1 text-xs text-muted-foreground">
          {statsBySource.map(({ src, stats }) => (
            <div key={src || 'x'} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <BarChart3 className="h-3 w-3 shrink-0" />
              {getSourceDisplay(src) && <span className="font-medium">{getSourceDisplay(src)?.label}</span>}
              <span>{pluralizeObs(stats.total_obs)}</span>
              {stats.observer_count > 0 && <><span aria-hidden>&middot;</span><span>{pluralizeObserver(stats.observer_count)}</span></>}
              {(stats.first_date || stats.last_date) && <><span aria-hidden>&middot;</span><span>{formatDateRange(stats.first_date, stats.last_date)}</span></>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// How long the violet ring stays on the card the user was sent to.
const HIGHLIGHT_MS = 2000;

function entryDomId(scope: 'ee' | 'eu', entry: VaatlusEntry, idx: number): string {
  return `vaatlus-${scope}-${idx}-${entry.species_lat.replace(/[^a-z]/gi, '').toLowerCase()}`;
}

type MegaItem = { scope: 'ee' | 'eu'; idx: number; entry: VaatlusEntry; avatarUrl?: string };

function MegaStrip({ items, onPick, onMore }: { items: MegaItem[]; onPick: (item: MegaItem) => void; onMore: () => void }) {
  if (items.length === 0) return null;
  const MAX = 8;
  const shown = items.slice(0, MAX);
  const rest = items.length - shown.length;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Badge className="bg-red-800 text-white hover:bg-red-800 border-transparent gap-1">
          <AlertTriangle className="w-3 h-3" /> Mega rari
        </Badge>
        <span className="text-xs text-muted-foreground">{items.length} liiki sel perioodil</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {shown.map((it) => {
          const flag = it.entry.country_code || 'EE';
          return (
            <button
              key={`${it.scope}-${it.idx}`}
              type="button"
              onClick={() => onPick(it)}
              className="shrink-0 w-[118px] text-left rounded-lg border border-red-800/50 bg-red-900/5 p-2 space-y-1 hover:bg-red-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-800"
            >
              {it.avatarUrl ? (
                <img src={it.avatarUrl} alt="" className="w-full h-14 rounded-md object-cover" loading="lazy" />
              ) : (
                <div className="w-full h-14 rounded-md bg-muted flex items-center justify-center text-muted-foreground"><Bird className="w-6 h-6" /></div>
              )}
              <div className="text-sm font-semibold leading-tight truncate">{it.entry.species_et}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <CountryFlag code={flag} />
                <span>{formatEntryDate(it.entry.date)}</span>
              </div>
            </button>
          );
        })}
        {rest > 0 && (
          <button
            type="button"
            onClick={() => onMore()}
            className="shrink-0 w-[72px] rounded-lg border border-dashed border-red-800/50 text-red-800 text-sm font-semibold hover:bg-red-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-800"
          >
            +{rest}
          </button>
        )}
      </div>
    </div>
  );
}

type MyRating = { rating: PredictionRating; note: string | null; raportId: string };

export default function OverviewTab() {
  const { session, isAdmin, hasPermission, loading: authLoading } = useAuth();
  const canPremium = isAdmin || hasPermission(PERMISSIONS.overviewPremium);
  const [lockFor, setLockFor] = useState<PremiumSection | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [report, setReport] = useState<VaatlusteRaport | null>(null);
  const [elurikkusReport, setElurikkusReport] = useState<ElurikkusRaport | null>(null);
  const [toenaosusReport, setToenaosusReport] = useState<ToenaosusRaport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<OverviewSection>('ee');
  // P6: the species the map asked us to jump to, held until the Tõenäosus report has loaded.
  const [pendingEbirdCode, setPendingEbirdCode] = useState<string | null>(null);
  // P184d2: evidence lists + the UI state the P6 jump has to steer (phone segment, Hooaeg expand).
  const evidenceLists = useMemo(
    () => (toenaosusReport ? parseEvidenceLists(toenaosusReport.evidence_lists) : null),
    [toenaosusReport],
  );
  const evidenceJumpTargets = useMemo(
    () => (evidenceLists ? firstOccurrences(evidenceLists) : null),
    [evidenceLists],
  );
  const [evidenceSegment, setEvidenceSegment] = useState<EvidenceSegment>('hoo');
  const [hooaegExpanded, setHooaegExpanded] = useState(false);
  // Set once the segment/expand for the pending jump has been applied, so the scroll
  // runs in the following commit, after the target card is visible in the DOM.
  const [jumpReady, setJumpReady] = useState(false);

  // P6, step 1 of 2: read what the map asked for. Mount-only -- this component is rendered behind
  // `active === 'ulevaade'` in Index, so it remounts on every switch back and the state is fresh.
  useEffect(() => {
    const nav = readEstbirdingState(location.state);
    if (!nav) return;
    if (isOverviewSection(nav.section)) setSection(nav.section);
    if (typeof nav.ebirdCode === 'string' && nav.ebirdCode) setPendingEbirdCode(nav.ebirdCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // P6, step 2 of 2: scroll once the report is in. Keyed on the report because the navigation
  // usually wins the race against the fetch -- on mount the card does not exist yet. The history
  // state is cleared only after a card was actually found, so a slow report still gets its jump.
  // P184d2, step 2a: open the list that holds the first card for this code (phone segment,
  // Hooaeg beyond the top 8), then mark the jump ready so step 2b scrolls after re-render.
  useEffect(() => {
    if (!pendingEbirdCode || !toenaosusReport || jumpReady) return;
    const target = evidenceJumpTargets?.get(pendingEbirdCode);
    if (target) {
      setEvidenceSegment(target.segment);
      if (target.segment === 'hoo' && target.index >= HOOAEG_TOP_N) setHooaegExpanded(true);
    }
    setJumpReady(true);
  }, [toenaosusReport, pendingEbirdCode, evidenceJumpTargets, jumpReady]);

  // P6, step 2b: scroll + ring. The ring timer is not cleared by the cleanup: clearing the
  // pending code re-runs this effect, which would otherwise cancel the ring removal.
  useEffect(() => {
    if (!pendingEbirdCode || !toenaosusReport || !jumpReady) return;
    setJumpReady(false);
    const el = document.getElementById(`toenaosus-${pendingEbirdCode}`);
    if (!el) {
      // Raport rotated since the map loaded and this species is gone: section switch only.
      setPendingEbirdCode(null);
      return;
    }
    el.scrollIntoView({ block: 'center' });
    el.classList.add('ring-2', 'ring-violet-500');
    window.setTimeout(() => {
      el.classList.remove('ring-2', 'ring-violet-500');
    }, HIGHLIGHT_MS);
    setPendingEbirdCode(null);
    window.history.replaceState(
      { ...(window.history.state || {}), estbirding: undefined },
      '',
    );
  }, [toenaosusReport, pendingEbirdCode, jumpReady]);

  const fetchLatest = useCallback(async (): Promise<VaatlusteRaport | null> => {
    setError(null);
    try {
      // Fetch all three reports in parallel. eBird is required; elurikkus and
      // toenaosus are best-effort (the user can still see the eBird tabs).
      const [vaatlusteResult, elurikkusResult, toenaosusResult] = await Promise.allSettled([
        fetchLatestVaatluste(isAdmin),
        fetchLatestElurikkus(isAdmin),
        fetchLatestToenaosus(isAdmin),
      ]);

      if (vaatlusteResult.status === 'rejected') {
        throw vaatlusteResult.reason;
      }
      const vaatlusteRow = vaatlusteResult.value;
      setReport(vaatlusteRow);

      if (elurikkusResult.status === 'fulfilled') {
        setElurikkusReport(elurikkusResult.value);
      } else {
        setElurikkusReport(null);
      }

      if (toenaosusResult.status === 'fulfilled') {
        setToenaosusReport(toenaosusResult.value);
      } else {
        setToenaosusReport(null);
      }

      return vaatlusteRow;
    } catch (e: any) {
      setError(e?.message || 'Tundmatu viga');
      return null;
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchLatest();
  }, [fetchLatest]);

  const mergedEstonia = useMemo(
    () => mergeEstoniaEntries(report?.estonia_entries, elurikkusReport?.estonia_entries),
    [report, elurikkusReport],
  );
  // P114: Eesti shows only rare/super/mega. eBird notable also flags out-of-season
  // sightings of common species (rarity_level 'none'); the report keeps them, the list hides them.
  const eeEntries = useMemo(
    () => sortEntries(mergedEstonia.filter((e) => effectiveRarityTier(e) !== 'none')),
    [mergedEstonia],
  );
  const euEntries = useMemo(() => sortEntries(report?.europe_entries || []), [report]);
  const eeGroups = useMemo(() => groupEntriesBySpecies(eeEntries), [eeEntries]);
  const euGroups = useMemo(() => groupEntriesBySpecies(euEntries), [euEntries]);
  const eeSubIdLookup = useMemo(() => buildSubIdLookup(report?.source_data?.estonia), [report]);
  const euSubIdLookup = useMemo(() => buildSubIdLookup(report?.source_data?.europe), [report]);
  const eeMediaLookup = useMemo(() => buildHasMediaLookup(report?.source_data?.estonia), [report]);
  const euMediaLookup = useMemo(() => buildHasMediaLookup(report?.source_data?.europe), [report]);
  // Use the most recent generated_at across both reports as the displayed "Värskendatud" timestamp.
  const lastUpdated = useMemo(() => {
    return [report?.generated_at, elurikkusReport?.generated_at]
      .filter((s): s is string => Boolean(s))
      .sort()
      .pop();
  }, [report, elurikkusReport]);
  // Prefer eBird's intro/period (richer Estonia + Europe context); fall back to elurikkus if eBird missing.
  const introEt = report?.intro_et ?? elurikkusReport?.intro_et ?? null;
  const periodStart = report?.period_start ?? elurikkusReport?.period_start;
  const periodEnd = report?.period_end ?? elurikkusReport?.period_end;
  const eeRarities = eeEntries.filter((e) => effectiveRarityTier(e) !== 'none').length;
  const euRarities = euEntries.filter((e) => effectiveRarityTier(e) !== 'none').length;
  const kevadranneNarrative = elurikkusReport?.kevadranne_narrative_et ?? null;
  const arrivals = useMemo(
    () => (Array.isArray(elurikkusReport?.kevadranne_arrivals) ? elurikkusReport!.kevadranne_arrivals : []),
    [elurikkusReport],
  );
  const arrivalsCount = arrivals.length;
  const springWindow = isSpringWindow();
  useEffect(() => {
    if (!springWindow && section === 'arrivals') setSection('ee');
  }, [springWindow, section]);
  // P208b: Tase 1 may not stay on a premium section (deep link / restored state); waits for auth.
  useEffect(() => {
    if (authLoading || canPremium) return;
    if (isPremiumSection(section)) { setSection('ee'); setPendingEbirdCode(null); }
  }, [authLoading, canPremium, section]);
  // P184d2: the Toenaosus tab badge and header stat count the Lahenemas list.
  const toenaosusCount = evidenceLists?.lahenemas.length ?? 0;
  const speciesMetaMap = useMemo(() => loadSpeciesMeta(), [report]);
  const ebirdCodeLookup = useMemo(() => buildSciNameToEbirdCode(speciesMetaMap), [speciesMetaMap]);
  const avatarUrlLookup = useMemo(() => buildSciNameToAvatarUrl(speciesMetaMap), [speciesMetaMap]);
  const birdOfYear = useMemo(() => currentBirdOfYear(), []);   // P204c

  const megaItems = useMemo<MegaItem[]>(() => {
    const pick = (scope: 'ee' | 'eu', list: VaatlusEntry[]): MegaItem[] =>
      list.map((entry, idx) => ({ scope, idx, entry, avatarUrl: lookupAvatarUrl(entry.species_lat, avatarUrlLookup) }))
          .filter((it) => effectiveRarityTier(it.entry) === 'mega');
    return [...pick('ee', eeEntries), ...pick('eu', euEntries)];
  }, [eeEntries, euEntries, avatarUrlLookup]);

  const jumpToEntry = useCallback((item: MegaItem) => {
    setSection(item.scope);
    window.setTimeout(() => {
      const el = document.getElementById(entryDomId(item.scope, item.entry, item.idx));
      if (!el) return;
      const target = (el.closest('[data-entry-card]') as HTMLElement | null) ?? el;
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target.classList.add('ring-2', 'ring-red-800');
      window.setTimeout(() => target.classList.remove('ring-2', 'ring-red-800'), HIGHLIGHT_MS);
    }, 50);
  }, []);

  // ---- P7a: species-level prediction ratings on the Tõenäosus cards ----
  // One load per raport, not one per card. Keyed by ebird_code; site_index is
  // always SITE_INDEX_SPECIES_LEVEL here, so the popup's site-level rows for
  // the same species are a different row and are never overwritten.
  const toenaosusRaportId = toenaosusReport?.id ?? null;
  const [myRatings, setMyRatings] = useState<Record<string, MyRating>>({});
  const [ratingPending, setRatingPending] = useState<string | null>(null);
  const [ratingMessage, setRatingMessage] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!session || !toenaosusRaportId) { setMyRatings({}); return; }
    let alive = true;
    loadMyPredictionRatings(toenaosusRaportId).then((rows) => {
      if (!alive) return;
      const next: Record<string, MyRating> = {};
      for (const r of rows) {
        if (r.siteIndex === SITE_INDEX_SPECIES_LEVEL) next[r.ebirdCode] = { rating: r.rating, note: r.note, raportId: r.raportId };
      }
      setMyRatings(next);
    });
    return () => { alive = false; };
  }, [session, toenaosusRaportId]);

  const flashRatingMessage = useCallback((ebirdCode: string, text: string) => {
    setRatingMessage((m) => ({ ...m, [ebirdCode]: text }));
    window.setTimeout(() => setRatingMessage((m) => ({ ...m, [ebirdCode]: '' })), 3000);
  }, []);

  // Optimistic, then corrected. Same chip again = clear (delete the row).
  const rateSpecies = useCallback(async (ebirdCode: string, rating: PredictionRating) => {
    if (!toenaosusRaportId || !ebirdCode) return;
    const prev = myRatings[ebirdCode] ?? null;
    const clearing = prev?.rating === rating;
    setRatingMessage((m) => ({ ...m, [ebirdCode]: '' }));
    setRatingPending(ebirdCode);
    if (clearing) {
      setMyRatings((m) => { const n = { ...m }; delete n[ebirdCode]; return n; });
      const res = await deletePredictionRating({ raportId: prev.raportId, ebirdCode, siteIndex: SITE_INDEX_SPECIES_LEVEL });
      setRatingPending(null);
      if (res.ok) { flashRatingMessage(ebirdCode, 'Hinnang eemaldatud'); return; }
      setMyRatings((m) => ({ ...m, [ebirdCode]: prev }));
    } else {
      setMyRatings((m) => ({ ...m, [ebirdCode]: { rating, note: prev?.note ?? null, raportId: toenaosusRaportId } }));
      const res = await upsertPredictionRating({ raportId: toenaosusRaportId, ebirdCode, siteIndex: SITE_INDEX_SPECIES_LEVEL, rating, note: prev?.note ?? null });
      setRatingPending(null);
      if (res.ok) return;
      setMyRatings((m) => { const n = { ...m }; if (prev) n[ebirdCode] = prev; else delete n[ebirdCode]; return n; });
      if (res.reason === 'anon') { flashRatingMessage(ebirdCode, 'Hindamiseks logi sisse'); return; }
    }
    flashRatingMessage(ebirdCode, 'Salvestamine ebaõnnestus');
  }, [myRatings, toenaosusRaportId, flashRatingMessage]);

  const saveRatingNote = useCallback(async (ebirdCode: string, note: string) => {
    const cur = myRatings[ebirdCode];
    if (!toenaosusRaportId || !cur) return;
    const trimmed = note.trim().slice(0, 300);
    const nextNote = trimmed.length ? trimmed : null;
    if (nextNote === cur.note) return;
    setMyRatings((m) => ({ ...m, [ebirdCode]: { ...cur, note: nextNote, raportId: toenaosusRaportId } }));
    const res = await upsertPredictionRating({ raportId: toenaosusRaportId, ebirdCode, siteIndex: SITE_INDEX_SPECIES_LEVEL, rating: cur.rating, note: nextNote });
    if (res.ok) { flashRatingMessage(ebirdCode, 'Kommentaar salvestatud'); return; }
    setMyRatings((m) => ({ ...m, [ebirdCode]: cur }));
    flashRatingMessage(ebirdCode, 'Salvestamine ebaõnnestus');
  }, [myRatings, toenaosusRaportId, flashRatingMessage]);

  // P184d2: species-level chips for the evidence-list cards (same props as the old cards).
  const renderEvidenceRating = useCallback((ebirdCode: string) => {
    if (!toenaosusRaportId || !ebirdCode) return null;
    return (
      <PredictionRateChips
        ebirdCode={ebirdCode}
        current={myRatings[ebirdCode]?.rating ?? null}
        note={myRatings[ebirdCode]?.note ?? null}
        pending={ratingPending === ebirdCode}
        message={ratingMessage[ebirdCode] || null}
        isAnon={!session}
        onRate={(rating) => rateSpecies(ebirdCode, rating)}
        onNote={(n) => saveRatingNote(ebirdCode, n)}
      />
    );
  }, [toenaosusRaportId, myRatings, ratingPending, ratingMessage, session, rateSpecies, saveRatingNote]);
  const showEvidenceOnMap = useCallback((speciesEt: string) => {
    navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'rariliin', focusSpecies: speciesEt } } });
  }, [navigate]);
  const resolveEvidenceAvatar = useCallback(
    (item: { avatar_url: string | null; species_lat: string }) =>
      item.avatar_url || lookupAvatarUrl(item.species_lat, avatarUrlLookup),
    [avatarUrlLookup],
  );
  const activeEntries = section === 'eu' ? euEntries : eeEntries;
  const activeLookup = section === 'eu' ? euSubIdLookup : eeSubIdLookup;
  const activeMedia = section === 'eu' ? euMediaLookup : eeMediaLookup;

  return (
    <div className="h-full overflow-y-auto">
      <div className={cn('max-w-2xl mx-auto p-4 space-y-4', section === 'toenaosus' && 'md:max-w-5xl')}>
        <header className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="text-2xl font-semibold">&Uuml;levaade<FeatureVersionBadge id="ulevaade" /><GuideButton topic="ulevaade" premium={canPremium} /></h1>
            {report && periodStart && periodEnd && (
              <>
                <p className="text-sm text-muted-foreground">
                  {formatPeriod(periodStart, periodEnd)}
                  {lastUpdated && <> &middot; v&auml;rskendatud {formatRelative(lastUpdated)}</>}
                </p>
              </>
            )}
          </div>
        </header>
        <RarityFindsLink />

        {loading && (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {!loading && error && (
          <Card className="p-6 text-center space-y-3">
            <p className="text-sm">Andmete laadimisel tekkis viga.</p>
            <Button onClick={() => { setLoading(true); fetchLatest(); }}>Proovi uuesti</Button>
          </Card>
        )}

        {!loading && !error && !report && (
          <Card className="p-6 text-center">
            <p className="text-sm text-muted-foreground">
              Ülevaadet pole veel koostatud. Järgmine automaatne uuendus on kell 06:00 või 18:00.
            </p>
          </Card>
        )}

        {!loading && !error && report && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[
                { v: eeRarities, k: 'haruldust Eestis' },
                { v: euRarities, k: 'naabermaades' },
                { v: toenaosusCount, k: EVIDENCE_TEXT.lah_stat, locked: !canPremium },
              ].map((s) => (
                <div key={s.k} className="rounded-lg border border-border bg-card px-3 py-2">
                  <div className="text-xl font-semibold tabular-nums leading-tight">{'locked' in s && s.locked ? <Lock className="w-4 h-4 text-amber-700 my-1" aria-label="Premium" /> : s.v}</div>
                  <div className="text-xs text-muted-foreground">{s.k}</div>
                </div>
              ))}
            </div>
            {birdOfYear && (
              <BirdOfYearCard
                bird={birdOfYear}
                avatarUrl={lookupAvatarUrl(birdOfYear.latin, avatarUrlLookup)}
                onShowOnMap={() => navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'linnuliigid-ee', focusSpecies: birdOfYear.nameEt } } })}
              />
            )}
            <MegaStrip items={megaItems} onPick={jumpToEntry} onMore={() => setSection('eu')} />
            {introEt && (
              <p className="text-sm leading-relaxed">{introEt}</p>
            )}
            {springWindow && kevadranneNarrative && (
              <p className="text-sm leading-relaxed text-foreground/90">{kevadranneNarrative}</p>
            )}

            <div className="flex w-full gap-1 sm:gap-2 border-b border-border">
              {([
                { id: 'ee' as const, label: 'Eesti', count: eeRarities, disabled: false },
                { id: 'eu' as const, label: 'Euroopa', count: euRarities, disabled: false },
                ...(springWindow ? [{ id: 'arrivals' as const, label: 'Saabujad', count: arrivalsCount, disabled: arrivalsCount === 0 }] : []),
                { id: 'toenaosus' as const, label: 'Tõenäosus', count: toenaosusCount, disabled: false },
                { id: 'arhiiv' as const, label: 'Naabermaad', count: 0, disabled: false },
              ]).map((t) => (
                <button
                  key={t.id}
                  onClick={() => { if (t.disabled) return; if (!canPremium && isPremiumSection(t.id)) { setLockFor(t.id); setLockOpen(true); return; } setSection(t.id); }}
                  disabled={t.disabled}
                  className={cn(
                    'flex-1 min-w-0 px-1 sm:px-4 py-2 text-xs sm:text-sm font-medium border-b-2 -mb-px flex items-center justify-center gap-1 sm:gap-2 transition-colors',
                    section === t.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                    t.disabled && 'opacity-50 cursor-not-allowed hover:text-muted-foreground',
                  )}
                >
                  {!canPremium && isPremiumSection(t.id) && <Lock className="w-3 h-3 shrink-0 text-amber-700" aria-hidden="true" />}
                  <span className={cn('truncate', !canPremium && isPremiumSection(t.id) && 'text-amber-700')}>{t.label}</span>
                  {t.count > 0 && (canPremium || !isPremiumSection(t.id)) && (
                    t.id === 'toenaosus' ? (
                      <Badge className="h-5 px-1 sm:px-1.5 text-[10px] shrink-0 bg-emerald-100 text-emerald-700 border-transparent hover:bg-emerald-100">
                        {t.count}
                      </Badge>
                    ) : (
                      <Badge
                        variant={t.id === 'arrivals' ? 'secondary' : 'destructive'}
                        className="h-5 px-1 sm:px-1.5 text-[10px] shrink-0"
                      >
                        {t.count}
                      </Badge>
                    )
                  )}
                </button>
              ))}
            </div>
            <PremiumLockSheet
              open={lockOpen}
              onOpenChange={setLockOpen}
              title={lockFor ? PREMIUM_COPY[lockFor].title : null}
              body={lockFor ? PREMIUM_COPY[lockFor].body : null}
            />

            {section === 'arrivals' ? (
              <ArrivalsList
                arrivals={arrivals}
                periodStart={elurikkusReport?.period_start ?? periodStart}
                periodEnd={elurikkusReport?.period_end ?? periodEnd}
              />
            ) : section === 'toenaosus' ? (
              <div className="space-y-3 w-full max-w-full overflow-x-hidden">
                {toenaosusReport === null ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Tõenäosuse andmed pole veel saadaval.
                </p>
              ) : evidenceLists === null ? (
                <p className="text-sm text-muted-foreground text-center py-8">{EVIDENCE_TEXT.empty_list}</p>
              ) : (
                <EvidenceListsSection
                  lists={evidenceLists}
                  segment={evidenceSegment}
                  onSegmentChange={setEvidenceSegment}
                  hooaegExpanded={hooaegExpanded}
                  onHooaegExpandedChange={setHooaegExpanded}
                  renderRating={renderEvidenceRating}
                  onShowOnMap={showEvidenceOnMap}
                  resolveAvatar={resolveEvidenceAvatar}
                />
              )}
                <PredictionTrackRecord />
              </div>
            ) : section === 'arhiiv' ? (
              <div className="overflow-x-hidden w-full max-w-full pt-4">
                <RareObservationsFeed />
              </div>
            ) : (
              <div className="space-y-3">
                {activeEntries.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Sel perioodil silmapaistvaid vaatlusi ei registreeritud.
                  </p>
                ) : (
                  (section === 'eu' ? euGroups : eeGroups).map((g) => {
                    const scope: 'ee' | 'eu' = section === 'eu' ? 'eu' : 'ee';
                    if (g.items.length === 1) {
                      const { entry, idx } = g.items[0];
                      return (
                        <EntryCard
                          key={`${entry.species_lat}-${entry.date}-${idx}`}
                          entry={entry}
                          subId={findSubId(entry, activeLookup)}
                          hasMedia={findHasMedia(entry, activeMedia)}
                          ebirdCode={lookupEbirdCode(entry.species_lat, ebirdCodeLookup)}
                          avatarUrl={lookupAvatarUrl(entry.species_lat, avatarUrlLookup)}
                          domId={entryDomId(scope, entry, idx)}
                          showHk={scope === 'ee'}
                          onShowOnMap={scope === 'ee' ? () => navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'rariliin', focusSpecies: entry.species_et } } }) : undefined}
                        />
                      );
                    }
                    const head = g.items[0].entry;
                    return (
                      <SpeciesCard
                        key={`grp-${scope}-${g.key}`}
                        items={g.items.map((it) => it.entry)}
                        domIds={g.items.map((it) => entryDomId(scope, it.entry, it.idx))}
                        subIdFor={(e) => findSubId(e, activeLookup)}
                        hasMediaFor={(e) => findHasMedia(e, activeMedia)}
                        ebirdCode={lookupEbirdCode(head.species_lat, ebirdCodeLookup)}
                        avatarUrl={lookupAvatarUrl(head.species_lat, avatarUrlLookup)}
                        showHk={scope === 'ee'}
                        onShowOnMap={scope === 'ee' ? () => navigate('/', { state: { estbirding: { activeTab: 'kaart', mapId: 'rariliin', focusSpecies: head.species_et } } }) : undefined}
                      />
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
