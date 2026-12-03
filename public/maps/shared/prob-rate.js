/* P189d: T\u00f5en\u00e4osuse kaart v2, years-based ("n\u00e4htud X aastal Y-st").
   Reads ennustus_cells_cache.meta v2 written by compute-ennustus (rateLayer.ts buildRateMetaV2):
   { v:2, cellSize, y0, yearLast, minYears, radius, seasonMonths, monthYears, cells: [gi, gj, anyHex, spHex] }.
   Masks: 12 months x 4 hex chars, bit k = year y0+k. Own cell when it has >= minYears for the month,
   otherwise the area (this cell + radius cells each way, masks ORed). Colour = fixed bands of the
   shown fraction, so colour and popup headline always agree. Pure logic plus one Leaflet render(); ES5.
   Exposes window.__bmProbRate and module.exports. */
(function () {
  var RAMP = ['#e3f0e7', '#b5d8c1', '#7fbb96', '#3f8f63', '#17573a'];
  var ZERO = '#cfd6d1';
  var MON = ['jaanuar', 'veebruar', 'm\u00e4rts', 'aprill', 'mai', 'juuni', 'juuli', 'august', 'september', 'oktoober', 'november', 'detsember'];
  var MON_IN = ['jaanuaris', 'veebruaris', 'm\u00e4rtsis', 'aprillis', 'mais', 'juunis', 'juulis', 'augustis', 'septembris', 'oktoobris', 'novembris', 'detsembris'];
  var MON_LETTER = ['J', 'V', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  var VIEW_KEY = 'bm_prob_view_v2';
  var state = { view: 'now', last: null };
  try { var sv = localStorage.getItem(VIEW_KEY); if (sv === 'now' || sv === 'best') state.view = sv; } catch (e) {}

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function hasMeta(meta) { return !!(meta && meta.v === 2 && Array.isArray(meta.cells)); }
  function popcount(n) { var c = 0, v = n >>> 0; while (v) { v &= v - 1; c++; } return c; }
  function decodeMasks(hex) {
    var out = [];
    for (var i = 0; i < 12; i++) out.push(hex ? (parseInt(hex.slice(i * 4, i * 4 + 4), 16) || 0) : 0);
    return out;
  }
  function cellKey(gi, gj) { return gi + '|' + gj; }
  function tallinnMonth(now) {
    try {
      var m = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Tallinn', month: 'numeric' }).format(now || new Date());
      var n = Number(m);
      if (n >= 1 && n <= 12) return n - 1;
    } catch (e) {}
    return (now || new Date()).getMonth();
  }
  // Decoded grid, cached on the meta object.
  function decode(meta) {
    if (meta.__dec) return meta.__dec;
    var map = {}, withSp = 0;
    for (var i = 0; i < meta.cells.length; i++) {
      var c = meta.cells[i];
      map[cellKey(c[0], c[1])] = { gi: c[0], gj: c[1], any: decodeMasks(c[2]), sp: decodeMasks(c[3]) };
      if (c[3]) withSp++;
    }
    var dec = { map: map, withSp: withSp };
    try { Object.defineProperty(meta, '__dec', { value: dec, enumerable: false }); } catch (e) { meta.__dec = dec; }
    return dec;
  }
  // What the popup and the colour show for one cell and month.
  // dropMask (optional): year bits removed from every any/sp mask before counting.
  function shown(meta, gi, gj, m, dropMask) {
    var dec = decode(meta), R = meta.radius || 1, min = meta.minYears || 4;
    var keep = typeof dropMask === 'number' ? ~dropMask : -1;
    var own = dec.map[cellKey(gi, gj)];
    var ownAny = own ? popcount(own.any[m] & keep) : 0;
    if (own && ownAny >= min) {
      var osp = own.sp[m] & keep;
      return { src: 'own', sp: popcount(osp), any: ownAny, ownAny: ownAny, share: popcount(osp) / ownAny, spMask: osp, anyMask: own.any[m] & keep };
    }
    // P189g: thin cell -> average over the area's cells (sum of cell-years with the species / sum of
    // cell-years with birding), so one hot cell no longer makes the whole area count as seen.
    var a = 0, s = 0, sumA = 0, sumS = 0;
    for (var di = -R; di <= R; di++) {
      for (var dj = -R; dj <= R; dj++) {
        var c = dec.map[cellKey(gi + di, gj + dj)];
        if (!c) continue;
        a |= c.any[m] & keep;
        s |= c.sp[m] & keep;
        sumA += popcount(c.any[m] & keep);
        sumS += popcount(c.sp[m] & keep);
      }
    }
    var aa = popcount(a);
    if (aa >= min && sumA > 0) return { src: 'area', sp: popcount(s), any: aa, ownAny: ownAny, share: sumS / sumA, spMask: s, anyMask: a };
    return { src: 'none', sp: 0, any: aa, ownAny: ownAny, share: 0, spMask: 0, anyMask: a };
  }
  // Best month: highest shown share among months with enough years; ties -> more years with the species,
  // then more years with data, then the earlier month.
  function bestMonth(meta, gi, gj) {
    var best = null;
    for (var m = 0; m < 12; m++) {
      var r = shown(meta, gi, gj, m);
      if (r.src === 'none') continue;
      r.m = m;
      if (!best) { best = r; continue; }
      if (r.share > best.share || (r.share === best.share && (r.sp > best.sp || (r.sp === best.sp && r.any > best.any)))) best = r;
    }
    return best;
  }
  function binOf(sp, any) {
    if (!(any > 0) || sp <= 0) return -1;
    var f = sp / any;
    return f < 0.2 ? 0 : f < 0.4 ? 1 : f < 0.6 ? 2 : f < 0.8 ? 3 : 4;
  }
  function styleFor(r) {
    var sh = r.share > 0 ? r.share : 0;
    var b = sh <= 0 ? -1 : sh < 0.2 ? 0 : sh < 0.4 ? 1 : sh < 0.6 ? 2 : sh < 0.8 ? 3 : 4;
    return {
      fillColor: b < 0 ? ZERO : RAMP[b],
      fillOpacity: r.src === 'own' ? 0.85 : 0.45,
      color: '#ffffff', weight: 0.6, opacity: 0.7
    };
  }
  // Cells to draw: every cell with data, plus empty cells with >= 3 of 8 neighbours with data.
  function candidates(meta) {
    var dec = decode(meta), out = {}, hits = {};
    for (var k in dec.map) {
      if (!Object.prototype.hasOwnProperty.call(dec.map, k)) continue;
      var c = dec.map[k];
      out[k] = [c.gi, c.gj];
      for (var di = -1; di <= 1; di++) {
        for (var dj = -1; dj <= 1; dj++) {
          if (di === 0 && dj === 0) continue;
          var nk = cellKey(c.gi + di, c.gj + dj);
          if (dec.map[nk]) continue;
          hits[nk] = (hits[nk] || 0) + 1;
        }
      }
    }
    for (var h in hits) {
      if (hits[h] >= 3 && !out[h]) out[h] = h.split('|').map(Number);
    }
    var list = [];
    for (var o in out) if (Object.prototype.hasOwnProperty.call(out, o)) list.push(out[o]);
    return list;
  }
  function seasonLabelEt(months) {
    if (!months || !months.length || months.length >= 12) return 'aastaringne';
    if (months.length === 1) return MON[months[0]];
    return MON[months[0]] + '\u2013' + MON[months[months.length - 1]];
  }
  function cellBounds(gi, gj, size) { return [[gi * size, gj * size], [(gi + 1) * size, (gj + 1) * size]]; }
  function oldCellIndex(oldCells, size) {
    var out = {};
    (oldCells || []).forEach(function (c) {
      if (c && Number.isFinite(c.latMin) && Number.isFinite(c.lonMin)) out[cellKey(Math.round(c.latMin / size), Math.round(c.lonMin / size))] = c;
    });
    return out;
  }
  function isFresh(c) { return !!(c && (c.markerInCell || (c.scoreRecency || 0) > 0)); }

  // P189e: fresh reports (eElurikkus 7-day payload) combined with past years into one chance.
  var FRESH_WINDOW_DAYS = 6, FRESH_MAX_DS = 3, CHANCE_CAP = 95;
  // P189g: past years count x SEASON_CUT when nothing was reported within SEASON_KM in the last 30 days.
  var SEASON_KM = 30, SEASON_CUT = 0.25;
  function tallinnDay(now) {
    var d = now || new Date();
    try {
      var s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    } catch (e) {}
    return d.toISOString().slice(0, 10);
  }
  function dayNum(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd == null ? '' : ymd));
    if (!m) return NaN;
    var mo = Number(m[2]), da = Number(m[3]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return NaN;
    return Math.floor(Date.UTC(Number(m[1]), mo - 1, da) / 864e5);
  }
  // obs = [{ d, lat, lon }] -> { cellKey: { gi, gj, k, ds, last, days } }
  function freshIndex(meta, obs, today) {
    var out = {}, size = meta && meta.cellSize, t = dayNum(today), cells = {};
    if (!(size > 0) || !isFinite(t) || !obs || !obs.length) return out;
    for (var i = 0; i < obs.length; i++) {
      var o = obs[i];
      if (!o) continue;
      var lat = Number(o.lat), lon = Number(o.lon);
      if (!isFinite(lat) || !isFinite(lon)) continue;
      var day = String(o.d == null ? '' : o.d).slice(0, 10), n = dayNum(day);
      if (!isFinite(n) || n > t || t - n > FRESH_WINDOW_DAYS) continue;
      var gi = Math.floor(lat / size), gj = Math.floor(lon / size), key = cellKey(gi, gj);
      if (!cells[key]) cells[key] = { gi: gi, gj: gj, days: {} };
      cells[key].days[day] = n;
    }
    for (var k in cells) {
      if (!Object.prototype.hasOwnProperty.call(cells, k)) continue;
      var c = cells[k], days = [];
      for (var dd in c.days) if (Object.prototype.hasOwnProperty.call(c.days, dd)) days.push(dd);
      days.sort();
      days.reverse();
      var last = c.days[days[0]], cnt = 0;
      for (var j = 0; j < days.length; j++) if (c.days[days[j]] >= last - FRESH_WINDOW_DAYS) cnt++;
      out[k] = { gi: c.gi, gj: c.gj, k: cnt, ds: t - last, last: days[0], days: days };
    }
    return out;
  }
  function freshPct(meta, f) {
    if (!f || !meta || !meta.fresh || !meta.fresh.r || !(f.ds <= FRESH_MAX_DS) || !(f.k >= 1)) return 0;
    var row = meta.fresh.r[Math.min(f.k, 3) - 1];
    var v = row ? Number(row[f.ds]) : 0;
    return isFinite(v) ? v : 0;
  }
  // With a fresh entry, this year's bit is dropped so the same bird is not counted again as a past year.
  // P189g: pres === false (no report within SEASON_KM in SEASON_DAYS) cuts past years to SEASON_CUT.
  function chanceFor(meta, gi, gj, m, f, pres) {
    var full = shown(meta, gi, gj, m);
    var r = f ? shown(meta, gi, gj, m, 1 << ((meta.yearLast || new Date().getFullYear()) - (meta.y0 || 2016))) : full;
    if (r.src === 'none' && !f) return null;
    var cut = !f && pres === false;
    var hist = r.src !== 'none' ? r.share : 0;
    if (cut) hist *= SEASON_CUT;
    var fp = freshPct(meta, f) / 100;
    var pct = Math.min(CHANCE_CAP, Math.round((1 - (1 - fp) * (1 - hist)) * 100));
    return { pct: pct, fresh: Math.round(fp * 100), hist: Math.round(hist * 100), r: r, full: full, own: ownMasks(meta, gi, gj, m), f: f || null, drop: !!f, cut: cut };
  }
  // P189h: this cell's own year masks for one month (zeros when the cell has no data), for the year chips.
  function ownMasks(meta, gi, gj, m) {
    var c = decode(meta).map[cellKey(gi, gj)];
    return { spMask: c ? c.sp[m] : 0, anyMask: c ? c.any[m] : 0 };
  }
  // P189g: is the species around this season? Any report (meta.recent30 from the batch, plus the
  // 7-day payload) within SEASON_KM of the cell centre. undefined when the batch has no recent30 yet.
  function seasonPresence(meta, gi, gj, recent) {
    if (!Array.isArray(meta.recent30)) return undefined;
    var size = meta.cellSize, lat0 = (gi + 0.5) * size, lon0 = (gj + 0.5) * size;
    var kx = 111.32 * Math.cos(lat0 * Math.PI / 180), lim = SEASON_KM * SEASON_KM;
    function near(lat, lon) {
      var dy = (lat - lat0) * 110.57, dx = (lon - lon0) * kx;
      return dx * dx + dy * dy <= lim;
    }
    for (var i = 0; i < meta.recent30.length; i++) {
      var p = meta.recent30[i];
      if (p && near(Number(p[0]), Number(p[1]))) return true;
    }
    for (var j = 0; j < (recent || []).length; j++) {
      var o = recent[j];
      if (o && isFinite(Number(o.lat)) && isFinite(Number(o.lon)) && near(Number(o.lat), Number(o.lon))) return true;
    }
    return false;
  }
  // Year chips y0..yearLast: green = seen, grey = birding but not seen, faint = no data.
  function yearChipsHtml(meta, r) {
    var y0 = meta.y0 || 2016, y1 = meta.yearLast || new Date().getFullYear(), out = '';
    for (var y = y0; y <= y1; y++) {
      var bit = 1 << (y - y0), seen = (r.spMask & bit) !== 0, obs = (r.anyMask & bit) !== 0;
      var bg = seen ? '#3f8f63' : obs ? '#d5ddd8' : '#f1f4f2', fg = seen ? '#ffffff' : obs ? '#4a5852' : '#b3bdb7';
      out += '<span title="' + y + ': ' + (seen ? 'n\u00e4htud' : obs ? 'vaadeldud, pole n\u00e4htud' : 'andmeid pole') + '" style="flex:1 1 0;min-width:0;text-align:center;border-radius:4px;padding:2px 0;font:600 10px system-ui;background:' + bg + ';color:' + fg + '">' + String(y).slice(2) + '</span>';
    }
    return '<div style="display:flex;align-items:center;gap:2px;margin-top:3px"><span style="flex:0 0 auto;margin-right:4px;font:600 10px system-ui;color:#6c7f74">see ruut</span>' + out + '</div>';
  }
  function yearsListEt(meta, mask) {
    var y0 = meta.y0 || 2016, y1 = meta.yearLast || new Date().getFullYear(), ys = [];
    for (var y = y0; y <= y1; y++) if (mask & (1 << (y - y0))) ys.push(y);
    return ys.join(', ');
  }
  function styleForPct(pct, own) {
    var b = pct <= 0 ? -1 : pct < 20 ? 0 : pct < 40 ? 1 : pct < 60 ? 2 : pct < 80 ? 3 : 4;
    return {
      fillColor: b < 0 ? ZERO : RAMP[b],
      fillOpacity: own ? 0.85 : 0.45,
      color: '#ffffff', weight: 0.6, opacity: 0.7
    };
  }
  function dmOf(ymd) {
    var p = String(ymd || '').split('-');
    return p.length === 3 ? Number(p[2]) + '.' + Number(p[1]) : esc(ymd);
  }
  function agoEt(ds) { return ds === 0 ? 't\u00e4na' : ds === 1 ? 'eile' : ds + ' p\u00e4eva eest'; }
  function pctRowHtml(label, pct, sub) {
    return '<div style="display:grid;grid-template-columns:130px 1fr 44px;align-items:center;column-gap:8px;row-gap:2px">'
      + '<div style="font-size:12.5px;font-weight:600;color:#1f2a24;min-width:0">' + label + '</div>'
      + '<div style="height:8px;border-radius:4px;background:#e3e8e4;overflow:hidden"><div style="height:8px;border-radius:4px;background:#3f8f63;width:' + pct + '%"></div></div>'
      + '<div style="font-size:13px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums">' + pct + '%</div>'
      + '<div style="grid-column:1 / -1;font-size:11.5px;color:#6c7f74">' + sub + '</div></div>';
  }
  function heroHtml(c) {
    // pct 0: the component rows are skipped, so the observed-years count goes in the hero box.
    var obs = c && c.pct === 0 && c.r && c.r.src !== 'none' && c.r.any > 0
      ? '<div style="font-size:12px;color:#4a5852">vaadeldud ' + c.r.any + ' aastal</div>'
      : '';
    var big = !c
      ? '<div style="font-size:20px;font-weight:750;color:#4a5852">Liiga v\u00e4he andmeid</div>'
      : c.pct === 0
        ? '<div style="font-size:30px;font-weight:780;line-height:1.1;color:#4a5852">pole n\u00e4htud</div>'
        : '<div style="font-size:44px;font-weight:780;line-height:1;color:#17573a;font-variant-numeric:tabular-nums">~' + c.pct + '%</div>';
    return '<div style="border-radius:12px;background:#e6f2ea;padding:12px 14px">' + big
      + '<div style="font-size:14px;font-weight:700;color:#1f2a24;margin-top:6px">V\u00f5imalus praegu</div>'
      + '<div style="font-size:12px;color:#4a5852">kui l\u00e4hed t\u00e4na v\u00f5i homme</div>' + obs + '</div>';
  }
  // Hero, last-seen line, the two component rows and the re-report note.
  function chanceHtml(meta, nowM, c, f) {
    var out = heroHtml(c);
    if (f) {
      out += '<div style="font-size:12.5px;line-height:1.4;color:#1f2a24"><b>Viimati n\u00e4htud ' + agoEt(f.ds) + ', ' + dmOf(f.last) + '</b>'
        + '<div style="color:#4a5852">' + f.k + ' p\u00e4eval viimasest 7-st</div></div>';
    } else {
      out += '<div style="font-size:12.5px;color:#4a5852">V\u00e4rskeid teateid viimase 7 p\u00e4eva jooksul pole.</div>';
    }
    if (!c) return out;
    var r = c.r, mi = MON_IN[nowM];
    var histLabel = mi.charAt(0).toUpperCase() + mi.slice(1) + (r.src === 'area' ? ' \u00fcmbruses' : '') + (c.drop ? ' varem' : '');
    var histSub = r.src === 'none' ? 'liiga v\u00e4he andmeid' : yearChipsHtml(meta, c.own);
    var freshSub = f ? 'n\u00e4htud ' + f.days.map(dmOf).join(', ') : '\u2014';
    // pct 0: no component rows, only the hero and the no-fresh line.
    if (c.pct !== 0) out += '<div style="display:flex;flex-direction:column;gap:8px">'
      + pctRowHtml('V\u00e4rsked teated', c.fresh, freshSub) + pctRowHtml(histLabel, c.hist, histSub) + '</div>';
    if (c.cut) {
      out += '<div style="font-size:12.5px;line-height:1.4;color:#4a5852;background:#f4f6f4;border-radius:10px;padding:8px 10px">'
        + SEASON_KM + ' km raadiuses pole viimase 30 p\u00e4eva jooksul teateid, seep\u00e4rast arvestame varasemaid aastaid veerandiga.</div>';
    }
    if (c.fresh > 0) {
      out += '<div style="font-size:12.5px;line-height:1.4;color:#4a5852;background:#f4f6f4;border-radius:10px;padding:8px 10px">'
        + 'Varasemate aastate p\u00f5hjal teatati sama haruldusega liigi linnust samas ruudus j\u00e4rgmise 2 p\u00e4eva jooksul uuesti ' + c.fresh + '% juhtudest. Lind v\u00f5ib ka edasi r\u00e4nnata.</div>';
    }
    return out;
  }
  var FOOT_PRE = 'V\u00f5imalus arvutatakse v\u00e4rsketest teadetest ja varasematest aastatest. Kaardi v\u00e4rv n\u00e4itab sama protsenti. ';
  var YEARS_KEY = 'Aastate reas: roheline \u2013 n\u00e4htud, hall \u2013 vaadeldud, pole n\u00e4htud. ';
  var NOW_CAP = ' \u00b7 v\u00f5imalus n\u00e4ha liiki t\u00e4na v\u00f5i homme';

  // o = { meta, gi, gj, species, now (month 0..11), old (old cache cell or null), withSp, f? (freshIndex entry), c? (chanceFor) }
  function popupHtml(o) {
    var meta = o.meta, gi = o.gi, gj = o.gj;
    var nowM = o.now == null ? tallinnMonth() : o.now;
    var rNow = shown(meta, gi, gj, nowM);
    var rBest = bestMonth(meta, gi, gj);
    var fr = o.f || null;
    var chance = o.c !== undefined ? o.c : chanceFor(meta, gi, gj, nowM, fr, o.pres);
    var chanceBlock = chanceHtml(meta, nowM, chance, fr);
    var bestLine = rBest && rBest.share > 0 && rBest.m !== nowM
      ? '<div style="font-size:12.5px;color:#4a5852">Tippkuu' + (rBest.src === 'area' ? ' \u00fcmbruses' : '') + ': ' + MON[rBest.m] + ' \u00b7 ~' + Math.round(rBest.share * 100) + '%</div>'
      : '';
    var note = '';
    if (rNow.src === 'area') {
      var t = rNow.ownAny === 0
        ? 'Selles ruudus pole ' + MON_IN[nowM] + ' vaadeldud, seep\u00e4rast n\u00e4itame \u00fcmbruse ruutude keskmist.'
        : 'Selles ruudus on ' + MON_IN[nowM] + ' vaadeldud vaid ' + rNow.ownAny + ' aastal, seep\u00e4rast n\u00e4itame \u00fcmbruse ruutude keskmist.';
      note = '<div style="font-size:12.5px;line-height:1.4;color:#4a5852;background:#f4f6f4;border-radius:10px;padding:8px 10px">' + t + '</div>';
    }
    // Month bars: the shown share per month for this cell (own or area).
    var bars = '', labs = '', usedArea = false;
    for (var m = 0; m < 12; m++) {
      var r = shown(meta, gi, gj, m);
      if (r.src === 'area') usedArea = true;
      var f = r.src !== 'none' ? r.share : 0;
      var h = r.src === 'none' ? 2 : Math.max(3, Math.round(f * 72));
      var isNow = m === nowM, isBest = rBest && m === rBest.m;
      var bg = r.src === 'none' ? '#e3e8e4' : isNow ? '#1f2a24' : isBest ? '#2d7a4b' : (r.src === 'area' ? '#b9d9c6' : '#7fb596');
      var lab = r.src !== 'none' && f > 0
        ? '<span style="position:absolute;top:-15px;left:50%;transform:translateX(-50%);font:' + (isNow || isBest ? '700 10.5px' : '500 10px') + ' system-ui;letter-spacing:-.02em;white-space:nowrap;color:' + (isNow ? '#1f2a24' : isBest ? '#2d7a4b' : '#6c7f74') + '">' + Math.round(f * 100) + '%</span>'
        : '';
      var tip = r.src === 'none' ? MON[m] + ': liiga v\u00e4he andmeid'
        : MON[m] + ': ' + Math.round(f * 100) + '%' + (r.src === 'area' ? ' (\u00fcmbrus)' : '') + ' \u00b7 see ruut: ' + (function (om) { return om.spMask ? 'n\u00e4htud ' + yearsListEt(meta, om.spMask) : om.anyMask ? 'pole n\u00e4htud' : 'andmeid pole'; })(ownMasks(meta, gi, gj, m));
      bars += '<div title="' + esc(tip) + '" style="position:relative;height:' + h + 'px;border-radius:3px;background:' + bg + '">' + lab + '</div>';
      labs += '<span style="' + (isNow ? 'font-weight:700;color:#1f2a24' : isBest ? 'font-weight:700;color:#2d7a4b' : '') + '">' + MON_LETTER[m] + '</span>';
    }
    var season = seasonLabelEt(meta.seasonMonths);
    var barsHtml = '<div>'
      + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6c7f74">'
      + '<span>Kuu kaupa</span><span style="text-transform:none;letter-spacing:0;font-weight:600;color:#2d7a4b;white-space:nowrap">' + (season === 'aastaringne' ? 'Aastaringne' : 'Hooaeg ' + esc(season)) + '</span></div>'
      + '<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px;align-items:end;height:80px;margin-top:18px">' + bars + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px;margin-top:4px;text-align:center;font-size:11px;color:#6c7f74">' + labs + '</div>'
      + '<div style="font-size:11.5px;line-height:1.4;color:#6c7f74;margin-top:6px">Tulp ja protsent n\u00e4itavad, mitmel aastal liik sel kuul kirja pandi' + (usedArea ? '; kahvatu tulp on \u00fcmbruse ruutude keskmine. \u00dcmbrus on see ruut ja ' + ((meta.radius || 1) === 1 ? '\u00fcks ruut' : 'kaks ruutu') + ' igas suunas.' : '.') + '</div>'
      + '</div>';
    function tile(n, cap) {
      return '<div style="border:1px solid #dde4df;border-radius:10px;padding:7px 9px;min-width:0"><b style="font-size:15px;font-variant-numeric:tabular-nums">' + n + '</b>'
        + '<div style="font-size:11px;color:#6c7f74">' + cap + '</div></div>';
    }
    var old = o.old || {};
    var tiles = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">'
      + tile(old.gbifCount || 0, 'GBIF kirjet ruudus') + tile(old.eluCount || 0, 'eElurikkuse kirjet ruudus') + tile(o.withSp == null ? decode(meta).withSp : o.withSp, 'ruutu liigiga') + '</div>';
    return '<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;min-width:280px;max-width:350px;color:#1f2a24;display:flex;flex-direction:column;gap:10px">'
      + '<div style="font-size:13px;font-weight:600;color:#4a5852">' + esc(o.species) + ' \u00b7 see ruut</div>'
      + chanceBlock + note + bestLine + barsHtml + tiles
      + '<div style="font-size:11.5px;line-height:1.45;color:#6c7f74">' + FOOT_PRE + YEARS_KEY + 'Aastad, mil liik on sel kuul kirja pandud, jagatud aastatega, mil siin linde kirja pandi (v\u00e4hemalt 3 liiki). GBIF ja eElurikkus, ' + (meta.y0 || 2016) + '\u2013' + (meta.yearLast || new Date().getFullYear()) + '.</div>'
      + '</div>';
  }

  function legendHtml(view, nowM) {
    function btn(v, label) {
      var on = v === view;
      return '<button type="button" onclick="window.__bmProbRate&&window.__bmProbRate.setView(\'' + v + '\')" style="border:0;border-radius:999px;padding:6px 12px;min-height:32px;cursor:pointer;font:' + (on ? '600' : '500') + ' 12px system-ui;' + (on ? 'background:#1f2a24;color:#fff' : 'background:none;color:#4a5852') + '">' + label + '</button>';
    }
    var labels = ['alla 20%', '20\u201340%', '40\u201360%', '60\u201380%', '\u00fcle 80%'];
    var rows = '';
    for (var i = 4; i >= 0; i--) {
      rows += '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b"><span style="width:14px;height:12px;border-radius:3px;background:' + RAMP[i] + ';flex:0 0 auto"></span>' + labels[i] + '</div>';
    }
    return '<div style="display:inline-flex;background:#f1f4f2;border-radius:999px;padding:3px;margin-bottom:8px">' + btn('now', 'Praegu') + btn('best', 'Tippkuu') + '</div>'
      + '<div style="font-size:12px;color:#4a5852;margin-bottom:6px">' + (view === 'best' ? 'Iga ruudu tippkuu' : MON[nowM] + NOW_CAP) + (view === 'best' ? ' \u00b7 mitmel aastal on liik siin n\u00e4htud' : '') + '</div>'
      + '<div style="display:flex;flex-direction:column;gap:3px">' + rows + '</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:6px"><span style="width:14px;height:12px;border-radius:3px;background:' + ZERO + ';flex:0 0 auto"></span>Hall ruut: vaadeldud, liiki pole n\u00e4htud.</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:4px"><span style="width:14px;height:12px;border-radius:3px;background:#7fbb96;opacity:.45;flex:0 0 auto"></span>Kahvatu ruut: \u00fcmbruse andmed.</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:4px"><span style="width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 2.5px #0f8a63;margin:0 3px;flex:0 0 auto"></span>T\u00e4pp: n\u00e4htud viimase 7 p\u00e4eva jooksul.</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:4px"><span style="width:14px;text-align:center;font-size:12px;line-height:1;flex:0 0 auto">\uD83D\uDC51</span>Kroon: suurima protsendiga ruut.</div>';
  }

  // o = { L, group, meta, species, oldCells, legendEl, now?, nowDate?, getRecent? }. The group is already on the map.
  // P189g: same popup class as the old layer (mobile CSS), and close the popup when the map zooms out.
  var POPUP_OPTS = { maxWidth: 370, className: 'bm-prob-popup' };
  var CROWN_HTML = '<div style="font-size:16px;line-height:1;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.4));pointer-events:none">\uD83D\uDC51</div>';
  function cmpScore(a, b) {
    for (var i = 0; i < a.length; i++) { if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1; }
    return 0;
  }
  function hookZoomClose(map) {
    if (!map || !map.on || map.__bmProbZoomClose) return;
    map.__bmProbZoomClose = true;
    var z0 = map.getZoom();
    map.on('zoomstart', function () { z0 = map.getZoom(); });
    map.on('zoomend', function () {
      try {
        if (map.getZoom() >= z0) return;
        var p = map._popup;
        var el = p && p.getElement && p.getElement();
        if (el && el.classList.contains('bm-prob-popup')) map.closePopup(p);
      } catch (e) {}
    });
  }
  function render(o) {
    state.last = o;
    var L = o.L, meta = o.meta, size = meta.cellSize, view = state.view;
    var nowM = o.now == null ? tallinnMonth(o.nowDate) : o.now;
    var dec = decode(meta);
    var olds = oldCellIndex(o.oldCells, size);
    var today = tallinnDay(o.nowDate);
    var recent = [];
    if (typeof o.getRecent === 'function') { try { recent = o.getRecent() || []; } catch (e) { recent = []; } }
    var fi = freshIndex(meta, recent, today);
    var list = candidates(meta);
    if (view !== 'best') {
      var inList = {};
      for (var a = 0; a < list.length; a++) inList[cellKey(list[a][0], list[a][1])] = true;
      for (var fk in fi) {
        if (Object.prototype.hasOwnProperty.call(fi, fk) && !inList[fk]) list.push([fi[fk].gi, fi[fk].gj]);
      }
    }
    var drawn = 0, top = null;
    o.group.clearLayers();
    for (var i = 0; i < list.length; i++) {
      var gi = list[i][0], gj = list[i][1], key = cellKey(gi, gj);
      var f = fi[key] || null;
      var pres = view === 'best' ? undefined : seasonPresence(meta, gi, gj, recent);
      var c = chanceFor(meta, gi, gj, nowM, f, pres);
      var st;
      if (view === 'best') {
        var r = bestMonth(meta, gi, gj);
        if (!r || r.src === 'none') continue;
        st = styleFor(r);
      } else {
        if (!c) continue;
        st = styleForPct(c.pct, c.r.src === 'own' || !!c.f);
      }
      // P189j: crown candidate. Praegu: highest chance (ties: own cell, then more fresh days, then past years).
      // Tippkuu: highest best-month share (ties: more years with the species, then more years with data).
      var sc = view === 'best' ? [r.share, r.sp, r.any] : [c.pct, c.r.src === 'own' ? 1 : 0, c.f ? c.f.k : 0, c.hist];
      if (sc[0] > 0 && (!top || cmpScore(sc, top.sc) > 0)) top = { gi: gi, gj: gj, sc: sc };
      var old = olds[key] || null;
      var html = popupHtml({ meta: meta, gi: gi, gj: gj, species: o.species, now: nowM, old: old, withSp: dec.withSp, f: f, c: c, pres: pres });
      st.interactive = true;
      var rect = L.rectangle(cellBounds(gi, gj, size), st);
      rect.bindPopup(html, POPUP_OPTS);
      o.group.addLayer(rect);
      drawn++;
      if (isFresh(old) || (f && f.ds <= FRESH_WINDOW_DAYS)) {
        var dot = L.circleMarker([(gi + 0.5) * size, (gj + 0.5) * size], { radius: 6, color: '#0f8a63', weight: 3, fillColor: '#ffffff', fillOpacity: 1 });
        dot.bindPopup(html, POPUP_OPTS);
        o.group.addLayer(dot);
      }
    }
    if (top) {
      // Same crown as the old layer: top-right corner of the best cell, clicks fall through to the cell.
      var crown = L.marker([(top.gi + 1) * size - size * 0.02, (top.gj + 1) * size - size * 0.02], {
        icon: L.divIcon({ html: CROWN_HTML, className: 'prob-cell-crown', iconSize: [20, 20], iconAnchor: [18, 2] }),
        interactive: false
      });
      o.group.addLayer(crown);
    }
    if (o.legendEl) o.legendEl.innerHTML = legendHtml(view, nowM);
    hookZoomClose(o.map);
    return { count: drawn, withSp: dec.withSp };
  }
  // P190: Toenaosus list. s = ennustus_cache.list_summary v1 (compute-ennustus listSummary.ts), recent = the
  // species' 7-day payload [{ d, lat, lon }]. Same crown rule as render() "Praegu": past-years crown from the
  // batch, cells with a fresh report recomputed with the fresh part (this year dropped, no season cut).
  // Returns null without a summary; pct null = no chance anywhere this month.
  function listChance(s, recent, today) {
    if (!s || s.v !== 1 || !(s.cs > 0)) return null;
    var fi = freshIndex({ cellSize: s.cs }, recent || [], today || tallinnDay());
    var rcMap = {}, i, best = null, freshDs = null, freshK = 0, freshLast = null, anyFresh = false;
    for (i = 0; i < (s.rc || []).length; i++) { var e = s.rc[i]; rcMap[cellKey(e[0], e[1])] = e; }
    var topKey = s.top ? cellKey(s.top[0], s.top[1]) : null;
    if (s.top && !fi[topKey]) best = { gi: s.top[0], gj: s.top[1], sc: [s.top[2], s.top[3], 0, s.top[5]] };
    for (var k in fi) {
      if (!Object.prototype.hasOwnProperty.call(fi, k)) continue;
      var f = fi[k];
      anyFresh = true;
      if (f.ds <= FRESH_MAX_DS && (freshDs === null || f.ds < freshDs || (f.ds === freshDs && f.k > freshK))) { freshDs = f.ds; freshK = f.k; freshLast = f.last; }
      var rc = rcMap[k];
      var h0 = rc ? rc[2] / 10000 : (k === topKey ? s.top[6] / 10000 : 0);
      var own = rc ? rc[3] : (k === topKey ? s.top[3] : 0);
      var fp = freshPct({ fresh: s.fresh }, f) / 100;
      var pct = Math.min(CHANCE_CAP, Math.round((1 - (1 - fp) * (1 - h0)) * 100));
      var sc = [pct, own, f.k, Math.round(h0 * 100)];
      if (sc[0] > 0 && (!best || cmpScore(sc, best.sc) > 0)) best = { gi: f.gi, gj: f.gj, sc: sc };
    }
    var group = freshDs !== null ? 'fresh' : (anyFresh || s.n30 > 0) ? 'season' : 'off';
    return {
      pct: best ? best.sc[0] : null,
      gi: best ? best.gi : null, gj: best ? best.gj : null,
      lat: best ? (best.gi + 0.5) * s.cs : null, lon: best ? (best.gj + 0.5) * s.cs : null,
      group: group, freshDs: freshDs, freshK: freshK, freshLast: freshLast
    };
  }
  function setView(v) {
    if (v !== 'now' && v !== 'best') return;
    state.view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
    if (state.last) render(state.last);
  }
  function forget() { state.last = null; }
  function rerender() { if (state.last) render(state.last); }

  var api = {
    hasMeta: hasMeta, popcount: popcount, decodeMasks: decodeMasks, tallinnMonth: tallinnMonth, shown: shown,
    bestMonth: bestMonth, binOf: binOf, styleFor: styleFor, candidates: candidates, seasonLabelEt: seasonLabelEt,
    cellBounds: cellBounds, popupHtml: popupHtml, legendHtml: legendHtml, render: render, setView: setView,
    forget: forget, getView: function () { return state.view; },
    rerender: rerender, seasonPresence: seasonPresence, ownMasks: ownMasks, yearChipsHtml: yearChipsHtml, freshIndex: freshIndex, freshPct: freshPct, chanceFor: chanceFor, tallinnDay: tallinnDay, listChance: listChance
  };
  if (typeof window !== 'undefined') window.__bmProbRate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
