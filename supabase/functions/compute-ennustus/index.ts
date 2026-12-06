// compute-ennustus
// redeploy-marker: v17 - 2026-12-05 - P193b-4 species with a complete gbif_cell_years history use it (full 2016+ years) and drop coverageY0
// redeploy-marker: v16 - 2026-12-03 - P193a rate meta counts only the years a capped species' GBIF history covers (coverageY0)
// redeploy-marker: v15 - 2026-11-30 - P190a ennustus_cache.list_summary (Toenaosus list: crown, month strip, recent cells)
// redeploy-marker: v14 - 2026-11-29 - P189g meta.recent30 (records of the last 30 days, for the season cut)
// redeploy-marker: v13 - 2026-11-28 - P189e fresh-report tier (Elurikkus distinct days since 2023) + FRESH_RATES into meta.fresh
// redeploy-marker: v12 - 2026-11-27 - P189d years-based rate layer (prob_grid_years, GBIF + Elurikkus since 2016), meta v2
// redeploy-marker: v11 - 2026-11-25 - P189 rate layer (prob_grid_effort, Silutud + Hooaeg) into ennustus_cells_cache.meta; circular season label
// redeploy-marker: v10 · 2026-09-20 · fetchAllGbif filters country_code='EE' (Tõenäosus is Estonia-only; P3 widened gbif_occurrences)
// redeploy-marker: v9 · 2026-07-15 · full-year 26-period template; source-gated Jan-1 (drop GBIF only, keep real elurikkus); grid from allOccs
// redeploy-marker: v8 · 2026-07-13 · HISTORY folds ALL coord-bearing elurikkus (not just post-gbifMax tail); cross-source dedup now load-bearing
// redeploy-marker: v7 · 2026-07-09 · HISTORY folds elurikkus GBIF-lag tail (obs postdating gbifMax); revives 0-GBIF species
// redeploy-marker: v6 · 2026-07-07 · periods carry obsCount + isCurrent (cell-cache count-carry)
// redeploy-marker: v5 · 2026-07-07 · per-species cells flush (no batch accumulation)
// redeploy-marker: v4 · 2026-07-07 · prune mirrors client draw-skip (index.html:12704)
// redeploy-marker: v3 · 2026-07-07 · adds ennustus_cells_cache grid persistence
// redeploy-marker: v2 · 2026-07-06 · fix HISTORY predicate gbif_key→species_name
//
// Server-side port of the live Tõenäosus composite scorer
// (`calculateProbabilities` + the head of `computeProbForSpecies` in
// public/maps/linnuliigid/index.html). Computes per-species probability and
// writes RAW scores to public.ennustus_cache so the iframe can become a
// read-only consumer in Phase D.
//
// This is a VERBATIM numeric port. Constants, weights, log1p terms, floors,
// caps, percentile indices, padding and branches match the reference JS
// exactly. The only intentional divergences are the five accepted axes:
//   1. FRESHNESS scores every cell (all elurikkus obs), not one marker cell.
//   2. SEASON drops GBIF Jan-1 (month=1 & day=1) from date-binned paths only.
//   3. Five feeder-absent species have 0 freshness rows -> FRESHNESS = 0.
//   4. No eBird freshness (Phase B reverted).
//   5. HISTORY = GBIF + elurikkus tail postdating GBIF's newest (v7 lag fold-in;
//      also revives 0-GBIF species). Supersedes the original gbif-only port.
// See decisions/2026-07-05-compute-ennustus-*.md (binding).
//
// Auth: X-Webhook-Secret header against VAATLUSTE_WEBHOOK_SECRET (same secret
// as insert-toenaosus-raport / get-news-untranslated-v2). Scheduling is NOT
// part of this function (Phase C step 3 wires n8n).

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildRateMetaV2, coverageStartYear, tallinnToday, type YearRow, type RateMetaV2, type SpeciesObs } from './rateLayer.ts';
import { buildListSummary, tallinnMonthIdx, type ListSummaryV1 } from './listSummary.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(status: number, payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================================================
// Ported helpers (verbatim from public/maps/linnuliigid/index.html)
// ============================================================================

// Server-only: Jan-1 predicate for the path-selective exclusion (gotcha #4).
function isJan1(d: any): boolean {
  return d.getMonth() === 0 && d.getDate() === 1;
}

// --- date primitives (index.html 11702-11720) ---
function parseProbDate(dateStr: any): Date | null {
  if (!dateStr) return null;
  var s = String(dateStr).trim();
  // Try "YYYY-MM-DD" manual parse first (avoids timezone issues)
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  // Try "DD.MM.YYYY" (Estonian format)
  m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  // Try standard parse
  var d = new Date(s);
  if (!isNaN(d.getTime()) && d.getFullYear() > 1900) return d;
  return null;
}

function getDayOfYear(date: any): number {
  var start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((+date - +start) / 86400000);
}

// --- _toDay: noon-anchored day bucketing for freshness (index.html 1381-1393) ---
function _toDay(s: any): number | null {
  if (!s) return null;
  const str = String(s).trim();
  let m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0, 0).getTime();
  }
  m = str.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) {
    return new Date(+m[3], +m[2] - 1, +m[1], 12, 0, 0, 0).getTime();
  }
  return null;
}

// --- season window from data (index.html 11757-11800) ---
// PORT CHANGE (gotcha #4): skip isJan1 records when building the DoY set.
// Everything else identical (p10/p90 indices, +-7 pad, <5 -> +-21 fallback).
function calculateSeasonFromData(occurrences: any[]): any {
  var daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function monthDayToDoy(m: number, d: number) {
    var doy = 0;
    for (var i = 1; i < m; i++) doy += daysInMonth[i];
    return doy + d;
  }
  function doyToDate(year: number, doy: number) {
    var d = new Date(year, 0, 1);
    d.setDate(d.getDate() + doy - 1);
    return d;
  }

  var doys: number[] = [];
  for (var i = 0; i < occurrences.length; i++) {
    var d = parseProbDate(occurrences[i].date);
    // PORT CHANGE: drop Jan-1 ONLY when the occurrence is GBIF (synthetic partial-date placeholder).
    // Real elurikkus Jan-1 observations enter the DoY set and unbias the season window.
    if (d && !(isJan1(d) && String((occurrences[i] || {}).source || '').toLowerCase() === 'gbif')) {
      doys.push(getDayOfYear(d));
    }
  }

  if (doys.length < 5) {
    // Too few records -- fall back to +-21 days from now
    var now = new Date();
    var start = new Date(now); start.setDate(start.getDate() - 21);
    var end = new Date(now); end.setDate(end.getDate() + 21);
    var fmt = function (dd: Date) { return dd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
    return { start: start, end: end, label: fmt(start) + ' – ' + fmt(end) };
  }

  doys.sort(function (a: number, b: number) { return a - b; });

  var p10 = doys[Math.floor(doys.length * 0.10)];
  var p90 = doys[Math.floor(doys.length * 0.90)];

  // Pad by 7 days
  p10 = Math.max(1, p10 - 7);
  p90 = Math.min(365, p90 + 7);

  var year = new Date().getFullYear();
  var startDate = doyToDate(year, p10);
  var endDate = doyToDate(year, p90);

  var fmt2 = function (dd: Date) { return dd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  return { start: startDate, end: endDate, label: fmt2(startDate) + ' – ' + fmt2(endDate) };
}

// --- formatSeasonWindow (index.html 11747-11754) : +-45 fallback label ---
function formatSeasonWindow(windowDays?: any): string {
  windowDays = windowDays || 21;
  var now = new Date();
  var start = new Date(now); start.setDate(start.getDate() - windowDays);
  var end = new Date(now); end.setDate(end.getDate() + windowDays);
  var fmt = function (d: Date) { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  return fmt(start) + ' – ' + fmt(end);
}

// --- season membership (index.html 11722-11745) ---
function isInSeasonWindow(occDateStr: any, windowDays?: any): boolean {
  windowDays = windowDays || 21;
  var occ = parseProbDate(occDateStr);
  if (!occ) return false;
  var now = new Date();
  var nowDoy = getDayOfYear(now);
  var occDoy = getDayOfYear(occ);
  var diff = Math.abs(nowDoy - occDoy);
  return Math.min(diff, 365 - diff) <= windowDays;
}

function isInSeasonRange(occDateStr: any, seasonStart: any, seasonEnd: any): boolean {
  var occ = parseProbDate(occDateStr);
  if (!occ) return false;
  var occDoy = getDayOfYear(occ);
  var startDoy = getDayOfYear(seasonStart);
  var endDoy = getDayOfYear(seasonEnd);
  if (startDoy <= endDoy) {
    return occDoy >= startDoy && occDoy <= endDoy;
  }
  // Wraps around year boundary
  return occDoy >= startDoy || occDoy <= endDoy;
}

// --- period template: fixed 14-day slices (index.html 11864-11888) ---
function getSeasonPeriods(seasonStart: any, seasonEnd: any): any[] {
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // If no season dates provided, fall back to +-21 days
  if (!seasonStart || !seasonEnd) {
    var now = new Date();
    seasonStart = new Date(now); seasonStart.setDate(seasonStart.getDate() - 21);
    seasonEnd = new Date(now); seasonEnd.setDate(seasonEnd.getDate() + 21);
  }
  var periods: any[] = [];
  var current = new Date(seasonStart);
  while (current < seasonEnd) {
    var periodEnd = new Date(current.getTime() + 14 * 86400000);
    if (periodEnd > seasonEnd) periodEnd = new Date(seasonEnd);
    // Skip very short tail periods (<3 days)
    if (+periodEnd - +current < 3 * 86400000 && periods.length > 0) break;
    periods.push({
      start: new Date(current),
      end: new Date(periodEnd),
      label: String(current.getDate()).padStart(2, '0') + ' ' + months[current.getMonth()] + '–' + String(periodEnd.getDate()).padStart(2, '0') + ' ' + months[periodEnd.getMonth()],
      count: 0,
    });
    current = periodEnd;
  }
  return periods;
}

// Full-year 26-period template (14-day windows starting Jan 1).
// Every window carries explicit startDoy / endDoy; the LAST window's endDoy is a
// 999 sentinel and its `end` is Jan 1 of the following year so that:
//   - the DoY binning loops (which compare period.startDoy / period.endDoy) absorb
//     the 17-31 Dec tail and the leap day instead of dropping them, AND
//   - isCurrent (which compares Date instants) still fires on 31 Dec — a Dec-31
//     `end` would leave 31 Dec in NO current period, zeroing freshness nationwide
//     and leaving current_pct null one day every year.
function getYearPeriods(): any[] {
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var year = new Date().getFullYear();
  var periods: any[] = [];
  for (var k = 0; k < 26; k++) {
    var start = new Date(year, 0, 1);
    start.setDate(start.getDate() + 14 * k);
    var end: Date;
    var endDoy: number;
    if (k === 25) {
      // Last window: absorb the Dec tail + leap day. See note above.
      end = new Date(year + 1, 0, 1);
      endDoy = 999;
    } else {
      end = new Date(year, 0, 1);
      end.setDate(end.getDate() + 14 * (k + 1));
      endDoy = getDayOfYear(end);
    }
    var startDoy = getDayOfYear(start);
    periods.push({
      start: start,
      end: end,
      startDoy: startDoy,
      endDoy: endDoy,
      label: String(start.getDate()).padStart(2, '0') + ' ' + months[start.getMonth()] + '–' + String(end.getDate()).padStart(2, '0') + ' ' + months[end.getMonth()],
      count: 0,
    });
  }
  return periods;
}

// --- grid (index.html 11812-11861) ---
const ESTONIA_BOUNDS = { minLat: 57.50, maxLat: 59.75, minLon: 21.50, maxLon: 28.25 };

// Simple land mask -- only skip cells that are definitely deep open sea
function isLikelyLand(lat: number, lon: number): boolean {
  if (lat > 59.85) return false;    // well north of Estonia
  if (lat < 57.45) return false;    // south of Latvia border
  if (lon < 21.3) return false;     // far west of Saaremaa
  if (lon > 28.3) return false;     // east of Narva
  // Deep Baltic west of Saaremaa (not coastal)
  if (lon < 21.8 && lat < 57.9) return false;
  return true;  // everything else is potentially land or coastal
}

function buildEstoniaGrid(occs: any[], gridSize?: any): any[] {
  gridSize = gridSize || 0.15;
  var cells: any = {};
  var precision = gridSize < 0.1 ? 3 : 2;

  // Create cells covering all of Estonia
  for (var lat = ESTONIA_BOUNDS.minLat; lat < ESTONIA_BOUNDS.maxLat; lat += gridSize) {
    for (var lon = ESTONIA_BOUNDS.minLon; lon < ESTONIA_BOUNDS.maxLon; lon += gridSize) {
      var gLat = Math.floor(lat / gridSize) * gridSize;
      var gLon = Math.floor(lon / gridSize) * gridSize;
      var cLat = gLat + gridSize / 2;
      var cLon = gLon + gridSize / 2;
      if (!isLikelyLand(cLat, cLon)) continue;
      var key = gLat.toFixed(precision) + '|' + gLon.toFixed(precision);
      if (!cells[key]) {
        cells[key] = { latMin: gLat, latMax: gLat + gridSize, lonMin: gLon, lonMax: gLon + gridSize, occurrences: [], gbifCount: 0, gbifCountTotal: 0, eluCount: 0, centerLat: cLat, centerLon: cLon };
      }
    }
  }

  // Assign occurrences to cells
  occs.forEach(function (o: any) {
    var gLat = Math.floor(o.lat / gridSize) * gridSize;
    var gLon = Math.floor(o.lon / gridSize) * gridSize;
    var key = gLat.toFixed(precision) + '|' + gLon.toFixed(precision);
    if (!cells[key]) {
      cells[key] = { latMin: gLat, latMax: gLat + gridSize, lonMin: gLon, lonMax: gLon + gridSize, occurrences: [], gbifCount: 0, gbifCountTotal: 0, eluCount: 0, centerLat: gLat + gridSize / 2, centerLon: gLon + gridSize / 2 };
    }
    cells[key].occurrences.push(o);
    var _src = String(o.source || '').toLowerCase();
    if (_src === 'gbif') cells[key].gbifCount++;
    else if (_src.indexOf('elurikkus') !== -1) cells[key].eluCount++;
  });

  return Object.values(cells);
}

// --- dedup (index.html 11802-11810) ---
function deduplicateOccurrences(occs: any[]): any[] {
  var seen: any = {};
  return occs.filter(function (o: any) {
    var key = (o.date ? String(o.date).substring(0, 10) : 'nodate') + '|' + Math.round(o.lat * 200) + '|' + Math.round(o.lon * 200);
    if (seen[key]) return false;
    seen[key] = true;
    return true;
  });
}

// ============================================================================
// Composite scorer (index.html 11969-12231) with the two server substitutions:
//   (1) recentEluLocs is passed in (replaces the localStorage/points assembly).
//   (2) eBird removed (getEbirdCellStats deleted; freshEbirdCount = 0).
// flagTopScoreCell (render-only) is skipped. Everything else verbatim.
// ============================================================================
function calculateProbabilities(gridCells: any[], seasonal: any[], allOccs: any[], recentEluLocs: any[], speciesName: any, cellSize: any, seasonInfo: any): any[] {
  cellSize = cellSize || 0.15;

  // === Composite scoring (rebuilt 2026-04-14) ===
  var HISTORY_WEIGHT = 60;
  var FRESHNESS_WEIGHT = 35;
  var SEASON_WEIGHT = 5;

  // --- A: Per-cell history density (log-normalized against species' own max) ---
  var maxCellOcc = 0;
  for (var _ai = 0; _ai < gridCells.length; _ai++) {
    var _aoLen = (gridCells[_ai].occurrences || []).length;
    if (_aoLen > maxCellOcc) maxCellOcc = _aoLen;
  }

  // --- B: Confidence dampening based on total data volume ---
  // 500+ records -> 1.0, 50 -> ~0.63, 5 -> ~0.29, floor at 0.3
  // NOTE (gotcha #4): totalRecords is the raw allOccs count -- NOT Jan-1 excluded.
  var totalRecords = (allOccs || []).length;
  var confidence = Math.max(0.3, Math.min(1.0, Math.log1p(totalRecords) / Math.log1p(500)));

  // --- C: Season centrality per period ---
  var periodTemplate = getYearPeriods();
  // Pre-count total occurrences per period template slot across ALL cells.
  // PORT CHANGE: drop Jan-1 ONLY from GBIF (synthetic partial-date placeholders).
  //             Real elurikkus Jan-1 observations count normally.
  // Comparisons read period.startDoy / period.endDoy so the 999 sentinel on the
  // last window absorbs 17-31 Dec + the leap day (see getYearPeriods).
  var periodTotalCounts: number[] = [];
  for (var _ci = 0; _ci < periodTemplate.length; _ci++) periodTotalCounts.push(0);
  var _invParseable = 0; // occurrences with a parseable date
  var _invGbifJan1Dropped = 0; // GBIF Jan-1 dropped by the source-gated filter
  for (var _oi = 0; _oi < (allOccs || []).length; _oi++) {
    var _od = parseProbDate((allOccs[_oi] || {}).date || (allOccs[_oi] || {}).eventDate);
    if (!_od) continue;
    _invParseable++;
    if (isJan1(_od) && String((allOccs[_oi] || {}).source || '').toLowerCase() === 'gbif') {
      _invGbifJan1Dropped++;
      continue;
    }
    var _odoy = getDayOfYear(_od);
    for (var _pi = 0; _pi < periodTemplate.length; _pi++) {
      var _ps = periodTemplate[_pi].startDoy;
      var _pe = periodTemplate[_pi].endDoy;
      if (_odoy >= _ps && _odoy < _pe) { periodTotalCounts[_pi]++; break; }
    }
  }
  // Dev-log invariant: sum(periodCounts) === (parseable-date occs) - (GBIF Jan-1 dropped).
  // Catches a record falling between windows (would indicate a getYearPeriods bug).
  var _invSum = 0;
  for (var _ii = 0; _ii < periodTotalCounts.length; _ii++) _invSum += periodTotalCounts[_ii];
  var _invExpected = _invParseable - _invGbifJan1Dropped;
  if (_invSum !== _invExpected) {
    console.warn('[compute-ennustus] period no-drop invariant failed', {
      species: speciesName,
      sumPeriodCounts: _invSum,
      expected: _invExpected,
      parseable: _invParseable,
      gbifJan1Dropped: _invGbifJan1Dropped,
    });
  }
  var maxPeriodTotal = Math.max.apply(null, periodTotalCounts.concat([1]));
  // centrality: peak period = 1.0, edge = 0.3+
  var periodCentrality: number[] = [];
  for (var _pj = 0; _pj < periodTemplate.length; _pj++) {
    periodCentrality.push(maxPeriodTotal > 0
      ? 0.3 + 0.7 * (periodTotalCounts[_pj] / maxPeriodTotal)
      : 0.3);
  }

  // --- D: Freshness input is passed in (recentEluLocs), built from
  //         elurikkus_observations. Client localStorage/points assembly deleted.

  // --- E: Score each cell, each period ---
  var nowMs = Date.now();

  gridCells.forEach(function (cell: any, cellIdx: number) {
    if (!Number.isFinite(cell.centerLat)) {
      cell.centerLat = (cell.latMin + cell.latMax) / 2;
      cell.centerLon = (cell.lonMin + cell.lonMax) / 2;
    }
    if (!Number.isFinite(cell.gbifCount)) cell.gbifCount = 0;

    // Cell-level history pct (0..1): log-normalized against species max.
    // NOTE (gotcha #4): cellOccCount is the RAW cell occurrence count -- NOT Jan-1 excluded.
    var cellOccCount = (cell.occurrences || []).length;
    var histPct = maxCellOcc > 0 ? Math.log1p(cellOccCount) / Math.log1p(maxCellOcc) : 0;

    // Cell-level freshness: combines best recency with density of recent obs.
    var freshPct = 0;
    var markerInCell = false;
    var cellRecentCount = 0;
    var baseFresh = 0;
    for (var _ri = 0; _ri < recentEluLocs.length; _ri++) {
      var _rl = recentEluLocs[_ri];
      if (_rl.lat >= cell.latMin && _rl.lat < cell.latMax &&
        _rl.lon >= cell.lonMin && _rl.lon < cell.lonMax) {
        markerInCell = true;
        cellRecentCount++;
        var _fp = Math.max(0, 1 - _rl.ageDays / 7);
        if (_fp > baseFresh) baseFresh = _fp;
      }
    }
    // Capture eElu-only count (for parity with popup breakdown)
    cell.freshEluCount = cellRecentCount;

    // PORT CHANGE (axis #4): eBird removed (Phase B reverted).
    cell.freshEbirdCount = 0;

    if (cellRecentCount > 0 && baseFresh > 0) {
      // Density multiplier: 1 obs -> 1.0, 3 -> 1.33, 9 -> 1.69, capped via min(1) on result
      var densityMul = 1 + 0.3 * Math.log1p(cellRecentCount);
      freshPct = Math.min(1, baseFresh * densityMul);
    }
    cell.freshRecentCount = cellRecentCount;
    cell.freshBaseRecency = baseFresh;
    cell.freshDensityMul = (cellRecentCount > 0 && baseFresh > 0) ? (1 + 0.3 * Math.log1p(cellRecentCount)) : 1;

    // Count this cell's obs per period for period-local history.
    // PORT CHANGE: drop Jan-1 ONLY from GBIF; real elurikkus Jan-1 rows count.
    // Comparisons use period.startDoy / endDoy so the last window's 999 sentinel
    // catches 17-31 Dec + the leap day.
    var cellPeriodCounts: number[] = [];
    for (var _cpi = 0; _cpi < periodTemplate.length; _cpi++) cellPeriodCounts.push(0);
    for (var _coi = 0; _coi < (cell.occurrences || []).length; _coi++) {
      var _cod = parseProbDate((cell.occurrences[_coi] || {}).date || (cell.occurrences[_coi] || {}).eventDate);
      if (!_cod) continue;
      if (isJan1(_cod) && String((cell.occurrences[_coi] || {}).source || '').toLowerCase() === 'gbif') continue;
      var _codoy = getDayOfYear(_cod);
      for (var _cpj = 0; _cpj < periodTemplate.length; _cpj++) {
        var _cps = periodTemplate[_cpj].startDoy;
        var _cpe = periodTemplate[_cpj].endDoy;
        if (_codoy >= _cps && _codoy < _cpe) { cellPeriodCounts[_cpj]++; break; }
      }
    }
    var maxCellPeriod = Math.max.apply(null, cellPeriodCounts.concat([1]));

    // Build periods for this cell
    var cellPeriods: any[] = [];
    for (var pk = 0; pk < periodTemplate.length; pk++) {
      var central = periodCentrality[pk] || 0.3;
      var isCurrentPeriod = (nowMs >= periodTemplate[pk].start.getTime() && nowMs < periodTemplate[pk].end.getTime());

      // Period-local history: blend species-wide cell rank (60%) with period-specific density (40%)
      var localPeriodPct = maxCellPeriod > 0 ? cellPeriodCounts[pk] / maxCellPeriod : 0;
      var histBlended = 0.6 * histPct + 0.4 * localPeriodPct;

      // Freshness only applies to the current period
      var periodFresh = isCurrentPeriod ? freshPct : 0;

      // Composite: weighted sum x confidence
      var rawScore = (HISTORY_WEIGHT * histBlended +
        FRESHNESS_WEIGHT * periodFresh +
        SEASON_WEIGHT * central) * confidence;

      var score = Math.max(1, Math.min(95, Math.round(rawScore)));

      cellPeriods.push({
        label: periodTemplate[pk].label,
        start: periodTemplate[pk].start,
        end: periodTemplate[pk].end,
        count: cellPeriodCounts[pk],
        probability: score,
        isCurrent: isCurrentPeriod,
        obsCount: cellPeriodCounts[pk],
      });
    }

    cell.periods = cellPeriods;
    cell.markerInCell = markerInCell;
    cell.periodConfidence = confidence;

    // Headline probability: use current period if available, else max across periods
    var headlineProb = 1;
    for (var _hp = 0; _hp < cellPeriods.length; _hp++) {
      if (cellPeriods[_hp].isCurrent && cellPeriods[_hp].probability > 1) {
        headlineProb = cellPeriods[_hp].probability;
        break;
      }
    }
    if (headlineProb <= 1 && cellPeriods.length > 0) {
      headlineProb = Math.max.apply(null, cellPeriods.map(function (p: any) { return p.probability; }));
    }
    cell.probability = headlineProb;

    // Diagnostic fields -- use the current period's actual blended values
    var _cpIdx = -1;
    for (var _di = 0; _di < cellPeriods.length; _di++) { if (cellPeriods[_di].isCurrent) { _cpIdx = _di; break; } }
    var _diagHistBlended = _cpIdx >= 0 ? (0.6 * histPct + 0.4 * (maxCellPeriod > 0 ? cellPeriodCounts[_cpIdx] / maxCellPeriod : 0)) : histPct;
    var _diagFreshPct = _cpIdx >= 0 ? freshPct : 0;
    var _diagCentral = _cpIdx >= 0 ? (periodCentrality[_cpIdx] || 0.3) : (periodCentrality[0] || 0.3);
    cell.scoreHistory = Math.round(_diagHistBlended * HISTORY_WEIGHT * confidence);
    cell.scoreRecency = Math.round(_diagFreshPct * FRESHNESS_WEIGHT * confidence);
    cell.scoreSeason = Math.round(_diagCentral * SEASON_WEIGHT * confidence);
    cell.scoreHistoryGbif = cell.gbifCount;
    cell.scoreHistoryElu = cell.eluCount;
  });

  // flagTopScoreCell (index.html 12204) is render-only -> skipped server-side.

  return gridCells;
}

// ============================================================================
// Data access
// ============================================================================

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// HISTORY: all EE GBIF occurrences for the taxon key. gbif_occurrences is
// multi-country since P3 (EE/FI/SE/LV/LT/RU); Tõenäosus is Estonia-only, so the
// country_code filter is load-bearing -- without it foreign rows mint grid cells
// outside Estonia and can win the top-cell crown. Foreign rows stay in the table
// for the phenology RPC, which reads them deliberately. PostgREST caps at 1000
// rows per request, so page through until exhausted (page_cap ~3000/species).
async function fetchAllGbif(supabase: any, speciesName: string): Promise<any[]> {
  if (!speciesName) return [];
  const pageSize = 1000;
  let from = 0;
  const out: any[] = [];
  // Hard safety ceiling well above any real species' row count.
  for (let guard = 0; guard < 50; guard++) {
    const { data, error } = await supabase
      .from('gbif_occurrences')
      .select('lat,lon,observed_at')
      .eq('species_name', speciesName)
      .eq('country_code', 'EE')
      .not('lat', 'is', null)
      .not('lon', 'is', null)
      .range(from, from + pageSize - 1);
    if (error) throw new Error('gbif_occurrences read failed: ' + error.message);
    if (!data || data.length === 0) break;
    out.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

// FRESHNESS: elurikkus obs in a rolling 7-day window (all cells, axis #1).
// SQL lower bound is a date-level superset; the exact rolling-ms membership is
// enforced in JS via _toDay, mirroring the client (index.html 12062-12067).
// SQL upper clamp (<= today) drops future-dated rows -- guards the A0 bug.
async function fetchFreshness(supabase: any, speciesName: string): Promise<any[]> {
  const nowD = new Date();
  const lowerStr = ymd(new Date(nowD.getTime() - 7 * 86400000));
  const upperStr = ymd(nowD);
  const { data, error } = await supabase
    .from('elurikkus_observations')
    .select('lat,lon,observed_at')
    .eq('species_name', speciesName)
    .not('lat', 'is', null)
    .not('lon', 'is', null)
    .gte('observed_at', lowerStr)
    .lte('observed_at', upperStr);
  if (error) throw new Error('elurikkus_observations read failed: ' + error.message);

  const _now = Date.now();
  const _7dMs = 7 * 24 * 60 * 60 * 1000;
  const recentEluLocs: any[] = [];
  for (const row of (data || [])) {
    const _lTs = _toDay(String(row.observed_at || ''));
    if (!_lTs || _lTs <= 0 || (_now - _lTs) > _7dMs) continue; // client 12065: rolling 7d
    if ((_now - _lTs) < 0) continue; // future-date guard (SQL already clamps)
    recentEluLocs.push({ lat: Number(row.lat), lon: Number(row.lon), ageDays: (_now - _lTs) / 86400000 });
  }
  return recentEluLocs;
}

// HISTORY: ALL coord-bearing elurikkus obs for this species, regardless of date
// relative to GBIF. With 3+ years of elurikkus backfilled, most rows overlap GBIF's
// date range -- cross-source overlap is handled downstream by deduplicateOccurrences
// (0.005° coord + date bucket, applied on the merged array in computeSpecies).
// Upper clamp (<= today ymd) mirrors fetchFreshness's future-date guard. Pages like
// fetchAllGbif (1000 rows/request, same 50-page safety ceiling).
async function fetchEluHistory(supabase: any, speciesName: string): Promise<any[]> {
  if (!speciesName) return [];
  const upperStr = ymd(new Date());
  const pageSize = 1000;
  let from = 0;
  const out: any[] = [];
  for (let guard = 0; guard < 50; guard++) {
    const q = supabase
      .from('elurikkus_observations')
      .select('lat,lon,observed_at')
      .eq('species_name', speciesName)
      .not('lat', 'is', null)
      .not('lon', 'is', null)
      .lte('observed_at', upperStr);
    const { data, error } = await q.range(from, from + pageSize - 1);
    if (error) throw new Error('elurikkus_observations (history) read failed: ' + error.message);
    if (!data || data.length === 0) break;
    for (const r of data) {
      out.push({ lat: Number(r.lat), lon: Number(r.lon), date: String(r.observed_at || ''), source: 'elurikkus' });
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

// ============================================================================
// Per-species orchestration (port of computeProbForSpecies head, 12661-12928)
// ============================================================================

// P189d: years with birding per cell and month (public.prob_grid_years), cached per invocation
// so one chunk of species reads each size once. PostgREST caps pages at 1000 rows.
const yearsCache = new Map<number, Promise<YearRow[]>>();
async function fetchYears(supabase: any, cellSize: number): Promise<YearRow[]> {
  const out: YearRow[] = [];
  const pageSize = 1000;
  for (let from = 0, guard = 0; guard < 60; guard++, from += pageSize) {
    const { data, error } = await supabase
      .from('prob_grid_years')
      .select('gi,gj,month,yr_mask')
      .eq('cell_size', cellSize)
      .order('gi', { ascending: true })
      .order('gj', { ascending: true })
      .order('month', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error('prob_grid_years read failed: ' + error.message);
    if (!data || data.length === 0) break;
    for (const r of data) {
      out.push({ gi: Number(r.gi), gj: Number(r.gj), month: Number(r.month), yr_mask: Number(r.yr_mask) });
    }
    if (data.length < pageSize) break;
  }
  return out;
}
// P193b-4: the species' own years from gbif_cell_years, rolled up to cellSize server-side. The RPC returns
// one jsonb array [[gi, gj, month, yr_mask], ...] (no PostgREST row cap) and [] unless every year of the
// species has completed at least once in gbif_backfill_state.
async function loadCellYears(supabase: any, speciesName: string, cellSize: number): Promise<YearRow[]> {
  const { data, error } = await supabase.rpc('gbif_cell_years_for', { p_species: speciesName, p_size: cellSize });
  if (error) throw new Error('gbif_cell_years_for failed: ' + error.message);
  if (!Array.isArray(data)) return [];
  const out: YearRow[] = [];
  for (const r of data) {
    if (!Array.isArray(r) || r.length < 4) continue;
    out.push({ gi: Number(r[0]), gj: Number(r[1]), month: Number(r[2]), yr_mask: Number(r[3]) });
  }
  return out;
}
function loadYears(supabase: any, cellSize: number): Promise<YearRow[]> {
  let p = yearsCache.get(cellSize);
  if (!p) {
    p = fetchYears(supabase, cellSize);
    yearsCache.set(cellSize, p);
    p.catch(() => yearsCache.delete(cellSize));
  }
  return p;
}

function exitRow(speciesName: string, reason: 'A' | 'B' | 'C'): any {
  return {
    species_name: speciesName,
    computed_at: Date.now(),
    score: 0,
    current_pct: null,
    cell_lat: null,
    cell_lon: null,
    season: null,
    no_data: true,
    exit_reason: reason,
    best_period_pct: null,
    best_period_label: null,
    list_summary: null,
    updated_at: new Date().toISOString(),
  };
}

async function computeSpecies(supabase: any, speciesName: string, taxonKey: any): Promise<any> {
  // 1. HISTORY (allOccs) from GBIF, deduped (parity with client).
  const gbifRows = await fetchAllGbif(supabase, speciesName);
  let allOccs = gbifRows.map((r: any) => ({
    lat: Number(r.lat),
    lon: Number(r.lon),
    date: String(r.observed_at || ''),
    source: 'gbif',
  }));

  // [Elu HISTORY fold-in] Fold ALL coord-bearing elurikkus history into HISTORY.
  // With 3+ years of elurikkus backfilled, most rows overlap GBIF's date range;
  // cross-source overlap is handled by deduplicateOccurrences below (0.005° coord +
  // date bucket). 0-GBIF species get an elu-only HISTORY.
  const eluHistory = await fetchEluHistory(supabase, speciesName);
  allOccs = allOccs.concat(eluHistory);

  allOccs = deduplicateOccurrences(allOccs);

  const computedAt = Date.now();

  // 2. Exit A -- no occurrences.
  if (!allOccs.length) return { summaryRow: exitRow(speciesName, 'A'), cellsRow: null };

  // 3. Season window (Jan-1-excluded DoY set). Exit B -- unreachable but kept for parity.
  let seasonInfo = calculateSeasonFromData(allOccs);
  if (!seasonInfo) return { summaryRow: exitRow(speciesName, 'B'), cellsRow: null };

  // 4. In-season subset, with the +-45-day fallback.
  let seasonal = allOccs.filter((o: any) => isInSeasonRange(o.date, seasonInfo.start, seasonInfo.end));
  if (seasonal.length === 0 && allOccs.length > 0) {
    seasonal = allOccs.filter((o: any) => isInSeasonWindow(o.date, 45));
    const now2 = new Date();
    const fb1 = new Date(now2); fb1.setDate(fb1.getDate() - 45);
    const fb2 = new Date(now2); fb2.setDate(fb2.getDate() + 45);
    seasonInfo = { start: fb1, end: fb2, label: formatSeasonWindow(45) };
  }
  if (seasonal.length === 0) return { summaryRow: exitRow(speciesName, 'C'), cellsRow: null };

  // 5. Cell size from total history volume (GBIF + elurikkus lag tail; name kept).
  const totalGbifRecords = allOccs.length;
  const probCellSize = totalGbifRecords > 500 ? 0.1 : totalGbifRecords > 100 ? 0.15 : 0.2;

  // 6. No synthetic marker injection (client 12846-12856 dropped -- axis #1).

  // 7. Grid from ALL occurrences (not just seasonal), so winter-only cells enter
  //    the grid instead of vanishing. cell.gbifCount / eluCount become all-year
  //    counts as a result — intended.
  const gridCells = buildEstoniaGrid(allOccs, probCellSize);

  // 8. FRESHNESS input from elurikkus_observations.
  const recentEluLocs = await fetchFreshness(supabase, speciesName);

  // 9. Score. Grid holds seasonal occs; allOccs drives confidence + centrality (gotcha #5).
  const scored = calculateProbabilities(gridCells, seasonal, allOccs, recentEluLocs, speciesName, probCellSize, seasonInfo);

  // 10. topCell = simple max-probability sort (gotcha #6, NOT flagTopScoreCell).
  const topCell = scored.slice().sort((a: any, b: any) => b.probability - a.probability)[0];
  if (!topCell) return { summaryRow: exitRow(speciesName, 'C'), cellsRow: null };

  // 11. Cell center + raw score (cap 95).
  const cell_lat = (topCell.latMin + topCell.latMax) / 2;
  const cell_lon = (topCell.lonMin + topCell.lonMax) / 2;
  const score = topCell.probability;

  // 12. current_pct: current period's probability, else null (gotcha #2).
  let current_pct: number | null = null;
  if (topCell.periods) {
    for (let i = 0; i < topCell.periods.length; i++) {
      if (topCell.periods[i].isCurrent) { current_pct = topCell.periods[i].probability; break; }
    }
  }

  // 13. best_period: max-probability period (only if > 0).
  let best_period_pct: number | null = null;
  let best_period_label: string | null = null;
  if (topCell.periods && topCell.periods.length) {
    let bestP: any = null;
    for (let i = 0; i < topCell.periods.length; i++) {
      const p = topCell.periods[i];
      if (!bestP || (p.probability || 0) > (bestP.probability || 0)) bestP = p;
    }
    if (bestP && (bestP.probability || 0) > 0) {
      best_period_pct = bestP.probability;
      best_period_label = bestP.label;
    }
  }

  // 13b. P189 reporting-rate layer -> ennustus_cells_cache.meta. Best-effort: on any
  //      failure the old fields are written unchanged and meta stays null.
  let rateMeta: RateMetaV2 | null = null;
  try {
    const yearRows = await loadYears(supabase, probCellSize);
    // P193b-4: full GBIF history for backfilled species (empty until all 11 years have completed once).
    const extraMasks = await loadCellYears(supabase, speciesName, probCellSize);
    const rateObs: SpeciesObs[] = [
      ...gbifRows.map((r: any): SpeciesObs => ({ lat: Number(r.lat), lon: Number(r.lon), date: String(r.observed_at || ''), source: 'gbif' })),
      ...eluHistory.map((r: any): SpeciesObs => ({ lat: Number(r.lat), lon: Number(r.lon), date: String(r.date || ''), source: 'elurikkus' })),
    ];
    rateMeta = buildRateMetaV2({
      cellSize: probCellSize,
      yearRows,
      obs: rateObs,
      today: tallinnToday(),
      eluDates: eluHistory.map((r: { date?: string }) => String(r.date || '')),
      coverageY0: extraMasks.length ? undefined : coverageStartYear(gbifRows.map((r: { observed_at?: string }) => String(r.observed_at || ''))),
      extraMasks,
    });
  } catch (e) {
    console.error('[rate-layer]', speciesName, e);
  }

  // 13c. P190a list summary for the Toenaosus list popup. Best-effort, null on failure.
  let listSummary: ListSummaryV1 | null = null;
  try {
    if (rateMeta) listSummary = buildListSummary(rateMeta, tallinnMonthIdx());
  } catch (e) {
    console.error('[list-summary]', speciesName, e);
  }

  // 14. Result row (raw score only -- boosts stay render-side, gotcha #3).
  const summaryRow = {
    species_name: speciesName,
    computed_at: computedAt,
    score,
    current_pct,
    cell_lat,
    cell_lon,
    season: (rateMeta && rateMeta.seasonLabel) || (seasonInfo && seasonInfo.label) || null,
    no_data: false,
    exit_reason: null,
    best_period_pct,
    best_period_label,
    list_summary: listSummary,
    updated_at: new Date().toISOString(),
  };

  // 15. Per-cell grid for ennustus_cells_cache (Phase D · v3). Best-effort sibling
  //     payload; the client heatmap (renderProbabilityOverlay) reads these fields.
  //     Synthesize the crown flag server-side -- the client's flagTopScoreCell is
  //     render-only and was skipped in the port (see line ~437).
  (topCell as any).isTopScore = true;

  // Prune no-signal cells (probability=0 & gbifCount=0 & eluCount=0); allowlist only
  // the fields the overlay renders; rename periods[].probability -> periods[].pct.
  const cellsSerialized = scored
    .filter((c: any) =>
      c.isTopScore === true ||
      !(c.gbifCount <= 0 && (c.eluCount || 0) <= 0 && !c.markerInCell && (c.scoreRecency || 0) <= 0))
    .map((c: any) => ({
      latMin: c.latMin, latMax: c.latMax,
      lonMin: c.lonMin, lonMax: c.lonMax,
      probability: c.probability,
      gbifCount: c.gbifCount,
      eluCount: c.eluCount,
      markerInCell: c.markerInCell,
      scoreRecency: c.scoreRecency,
      isTopScore: c.isTopScore === true,
      centerLat: c.centerLat, centerLon: c.centerLon,
      periods: (c.periods || []).map((p: any) => ({ label: p.label, pct: p.probability, obsCount: p.obsCount, isCurrent: p.isCurrent })),
    }));

  const cellsRow = {
    species_name: speciesName,
    cells: cellsSerialized,
    meta: rateMeta,
    computed_at: computedAt,          // MUST equal summaryRow.computed_at
    updated_at: new Date().toISOString(),
  };

  return { summaryRow, cellsRow };
}

// ============================================================================
// HTTP handler -- one chunk of species, sequential, single upsert at the end.
// ============================================================================
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'method_not_allowed' });
  }

  const expectedSecret = Deno.env.get('VAATLUSTE_WEBHOOK_SECRET');
  if (!expectedSecret) {
    return jsonResponse(500, { error: 'server_misconfigured', detail: 'VAATLUSTE_WEBHOOK_SECRET not set' });
  }
  if (req.headers.get('x-webhook-secret') !== expectedSecret) {
    return jsonResponse(401, { error: 'unauthorized' });
  }

  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }

  const offset = Number.isFinite(Number(body.offset)) ? Math.max(0, Math.floor(Number(body.offset))) : 0;
  const limit = Number.isFinite(Number(body.limit)) ? Math.max(1, Math.floor(Number(body.limit))) : 25;

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Deterministic species slice (diacritic-proof: GBIF keyed by integer taxon key).
  const { data: species, error: spErr } = await supabase
    .from('gbif_taxon_keys')
    .select('species_name,taxon_key')
    .order('species_name', { ascending: true })
    .range(offset, offset + limit - 1);
  if (spErr) {
    return jsonResponse(500, { error: 'species_read_failed', detail: spErr.message });
  }

  const slice = species || [];
  const exits = { A: 0, B: 0, C: 0, ok: 0 };
  const summaryRows: any[] = [];

  // Sequential: release each species' occurrences before the next.
  // v5: flush each species' cellsRow immediately (best-effort) to avoid
  // accumulating a multi-MB jsonb payload for the batch-end upsert.
  for (const sp of slice) {
    const { summaryRow, cellsRow } = await computeSpecies(supabase, sp.species_name, sp.taxon_key);
    if (summaryRow.no_data) exits[summaryRow.exit_reason as 'A' | 'B' | 'C']++;
    else exits.ok++;
    summaryRows.push(summaryRow);

    if (cellsRow) {
      try {
        const { error: cellsErr } = await supabase
          .from('ennustus_cells_cache')
          .upsert(cellsRow, { onConflict: 'species_name' });
        if (cellsErr) console.error('[cells-write]', sp.species_name, cellsErr);
      } catch (e) {
        console.error('[cells-write] threw', sp.species_name, e);
      }
    }
  }

  // Summary write -- byte-identical to v2: same payload, same onConflict, same
  // 500-on-error. This remains the authoritative write.
  if (summaryRows.length) {
    const { error: upErr } = await supabase
      .from('ennustus_cache')
      .upsert(summaryRows, { onConflict: 'species_name' });
    if (upErr) {
      return jsonResponse(500, { error: 'upsert_failed', detail: upErr.message });
    }
  }

  const processed = slice.length;
  const next_offset = offset + slice.length;
  const done = slice.length < limit;

  return jsonResponse(200, { processed, offset, limit, next_offset, done, exits });
});
