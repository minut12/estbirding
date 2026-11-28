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
  function shown(meta, gi, gj, m) {
    var dec = decode(meta), R = meta.radius || 1, min = meta.minYears || 4;
    var own = dec.map[cellKey(gi, gj)];
    var ownAny = own ? popcount(own.any[m]) : 0;
    if (own && ownAny >= min) return { src: 'own', sp: popcount(own.sp[m]), any: ownAny, ownAny: ownAny };
    var a = 0, s = 0;
    for (var di = -R; di <= R; di++) {
      for (var dj = -R; dj <= R; dj++) {
        var c = dec.map[cellKey(gi + di, gj + dj)];
        if (!c) continue;
        a |= c.any[m];
        s |= c.sp[m];
      }
    }
    var aa = popcount(a);
    if (aa >= min) return { src: 'area', sp: popcount(s), any: aa, ownAny: ownAny };
    return { src: 'none', sp: 0, any: aa, ownAny: ownAny };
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
      var a = r.sp * best.any, b = best.sp * r.any;
      if (a > b || (a === b && (r.sp > best.sp || (r.sp === best.sp && r.any > best.any)))) best = r;
    }
    return best;
  }
  function binOf(sp, any) {
    if (!(any > 0) || sp <= 0) return -1;
    var f = sp / any;
    return f < 0.2 ? 0 : f < 0.4 ? 1 : f < 0.6 ? 2 : f < 0.8 ? 3 : 4;
  }
  function styleFor(r) {
    var b = binOf(r.sp, r.any);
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

  function cardHtml(title, r, accent) {
    var body;
    if (!r || r.src === 'none') {
      body = '<div style="font-size:15px;font-weight:700;color:#6c7f74;margin-top:4px">Liiga v\u00e4he andmeid</div>';
    } else if (r.sp === 0) {
      body = '<div style="font-size:17px;font-weight:750;color:#4a5852;margin-top:2px">pole n\u00e4htud</div>'
        + '<div style="font-size:12px;color:#6c7f74">vaadeldud ' + r.any + ' aastal</div>';
    } else {
      body = '<div style="display:flex;align-items:baseline;gap:6px;margin-top:2px"><b style="font-size:30px;font-weight:750;line-height:1;color:' + (accent ? '#2d7a4b' : '#1f2a24') + '">' + r.sp + '</b>'
        + '<span style="font-size:13px;color:#4a5852">aastal ' + r.any + '-st</span></div>';
    }
    return '<div style="border-radius:12px;background:' + (accent ? '#e6f2ea' : '#f4f6f4') + ';padding:10px 12px;min-width:0">'
      + '<div style="font-size:11.5px;font-weight:600;color:' + (accent ? '#2d7a4b' : '#6c7f74') + '">' + title + '</div>' + body + '</div>';
  }

  // o = { meta, gi, gj, species, now (month 0..11), old (old cache cell or null), withSp }
  function popupHtml(o) {
    var meta = o.meta, gi = o.gi, gj = o.gj;
    var nowM = o.now == null ? tallinnMonth() : o.now;
    var rNow = shown(meta, gi, gj, nowM);
    var rBest = bestMonth(meta, gi, gj);
    var nowTitle = 'Praegu \u00b7 ' + MON[nowM] + (rNow.src === 'area' ? ' \u00b7 \u00fcmbruses' : '');
    var bestTitle = rBest ? ('Parim kuu' + (rBest.src === 'area' ? ' \u00fcmbruses' : '') + ' \u00b7 ' + MON[rBest.m]) : 'Parim kuu';
    var cards = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
      + cardHtml(nowTitle, rNow, rNow.src === 'own') + cardHtml(bestTitle, rBest, false) + '</div>';
    var note = '';
    if (rNow.src === 'area') {
      var t = rNow.ownAny === 0
        ? 'Selles ruudus pole ' + MON_IN[nowM] + ' vaadeldud, seep\u00e4rast n\u00e4itame \u00fcmbruse andmeid.'
        : 'Selles ruudus on ' + MON_IN[nowM] + ' vaadeldud vaid ' + rNow.ownAny + ' aastal, seep\u00e4rast n\u00e4itame \u00fcmbruse andmeid.';
      note = '<div style="font-size:12.5px;line-height:1.4;color:#4a5852;background:#f4f6f4;border-radius:10px;padding:8px 10px">' + t + '</div>';
    }
    var fresh = isFresh(o.old)
      ? '<div style="display:flex;align-items:center;gap:10px;background:#e6f4ee;border-radius:10px;padding:9px 11px">'
        + '<span style="width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px #0f8a63;flex:0 0 auto"></span>'
        + '<div style="font-size:12.5px;line-height:1.35"><b>V\u00e4rske vaatlus viimase 7 p\u00e4eva jooksul</b></div></div>'
      : '';
    // Month bars: the shown share per month for this cell (own or area).
    var bars = '', labs = '', usedArea = false;
    for (var m = 0; m < 12; m++) {
      var r = shown(meta, gi, gj, m);
      if (r.src === 'area') usedArea = true;
      var f = r.src !== 'none' && r.any > 0 ? r.sp / r.any : 0;
      var h = r.src === 'none' ? 2 : Math.max(3, Math.round(f * 72));
      var isNow = m === nowM, isBest = rBest && m === rBest.m;
      var bg = r.src === 'none' ? '#e3e8e4' : isNow ? '#1f2a24' : isBest ? '#2d7a4b' : (r.src === 'area' ? '#b9d9c6' : '#7fb596');
      var lab = (isNow || isBest) && r.src !== 'none'
        ? '<span style="position:absolute;top:-16px;left:50%;transform:translateX(-50%);font:600 11px system-ui;white-space:nowrap;color:' + (isNow ? '#1f2a24' : '#2d7a4b') + '">' + r.sp + '/' + r.any + '</span>'
        : '';
      var tip = r.src === 'none' ? MON[m] + ': liiga v\u00e4he andmeid' : MON[m] + ': ' + r.sp + ' aastal ' + r.any + '-st' + (r.src === 'area' ? ' (\u00fcmbrus)' : '');
      bars += '<div title="' + esc(tip) + '" style="position:relative;height:' + h + 'px;border-radius:3px;background:' + bg + '">' + lab + '</div>';
      labs += '<span style="' + (isNow ? 'font-weight:700;color:#1f2a24' : isBest ? 'font-weight:700;color:#2d7a4b' : '') + '">' + MON_LETTER[m] + '</span>';
    }
    var season = seasonLabelEt(meta.seasonMonths);
    var barsHtml = '<div>'
      + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6c7f74">'
      + '<span>Kuu kaupa</span><span style="text-transform:none;letter-spacing:0;font-weight:600;color:#2d7a4b;white-space:nowrap">' + (season === 'aastaringne' ? 'Aastaringne' : 'Hooaeg ' + esc(season)) + '</span></div>'
      + '<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px;align-items:end;height:80px;margin-top:18px">' + bars + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px;margin-top:4px;text-align:center;font-size:11px;color:#6c7f74">' + labs + '</div>'
      + '<div style="font-size:11.5px;line-height:1.4;color:#6c7f74;margin-top:6px">Tulp n\u00e4itab, mitmel aastal liik sel kuul kirja pandi' + (usedArea ? '; kahvatu tulp on \u00fcmbruse andmed. \u00dcmbrus on see ruut ja ' + ((meta.radius || 1) === 1 ? '\u00fcks ruut' : 'kaks ruutu') + ' igas suunas.' : '.') + '</div>'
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
      + cards + note + fresh + barsHtml + tiles
      + '<div style="font-size:11.5px;line-height:1.45;color:#6c7f74">Aastad, mil liik on sel kuul kirja pandud, jagatud aastatega, mil siin linde kirja pandi (v\u00e4hemalt 3 liiki). GBIF ja eElurikkus, ' + (meta.y0 || 2016) + '\u2013' + (meta.yearLast || new Date().getFullYear()) + '.</div>'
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
    return '<div style="display:inline-flex;background:#f1f4f2;border-radius:999px;padding:3px;margin-bottom:8px">' + btn('now', 'Praegu') + btn('best', 'Parim kuu') + '</div>'
      + '<div style="font-size:12px;color:#4a5852;margin-bottom:6px">' + (view === 'best' ? 'Iga ruudu parim kuu' : MON[nowM]) + ' \u00b7 mitmel aastal on liik siin n\u00e4htud</div>'
      + '<div style="display:flex;flex-direction:column;gap:3px">' + rows + '</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:6px"><span style="width:14px;height:12px;border-radius:3px;background:' + ZERO + ';flex:0 0 auto"></span>Hall ruut: vaadeldud, liiki pole n\u00e4htud.</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:4px"><span style="width:14px;height:12px;border-radius:3px;background:#7fbb96;opacity:.45;flex:0 0 auto"></span>Kahvatu ruut: \u00fcmbruse andmed.</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b;margin-top:4px"><span style="width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 2.5px #0f8a63;margin:0 3px;flex:0 0 auto"></span>T\u00e4pp: n\u00e4htud viimase 7 p\u00e4eva jooksul.</div>';
  }

  // o = { L, group, meta, species, oldCells, legendEl, now? }. The group is already on the map.
  function render(o) {
    state.last = o;
    var L = o.L, meta = o.meta, size = meta.cellSize, view = state.view;
    var nowM = o.now == null ? tallinnMonth() : o.now;
    var dec = decode(meta);
    var olds = oldCellIndex(o.oldCells, size);
    var list = candidates(meta);
    var drawn = 0;
    o.group.clearLayers();
    for (var i = 0; i < list.length; i++) {
      var gi = list[i][0], gj = list[i][1];
      var r = view === 'best' ? bestMonth(meta, gi, gj) : shown(meta, gi, gj, nowM);
      if (!r || r.src === 'none') continue;
      var old = olds[cellKey(gi, gj)] || null;
      var html = popupHtml({ meta: meta, gi: gi, gj: gj, species: o.species, now: nowM, old: old, withSp: dec.withSp });
      var st = styleFor(r);
      st.interactive = true;
      var rect = L.rectangle(cellBounds(gi, gj, size), st);
      rect.bindPopup(html, { maxWidth: 370 });
      o.group.addLayer(rect);
      drawn++;
      if (isFresh(old)) {
        var dot = L.circleMarker([(gi + 0.5) * size, (gj + 0.5) * size], { radius: 6, color: '#0f8a63', weight: 3, fillColor: '#ffffff', fillOpacity: 1 });
        dot.bindPopup(html, { maxWidth: 370 });
        o.group.addLayer(dot);
      }
    }
    if (o.legendEl) o.legendEl.innerHTML = legendHtml(view, nowM);
    return { count: drawn, withSp: dec.withSp };
  }
  function setView(v) {
    if (v !== 'now' && v !== 'best') return;
    state.view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
    if (state.last) render(state.last);
  }
  function forget() { state.last = null; }

  var api = {
    hasMeta: hasMeta, popcount: popcount, decodeMasks: decodeMasks, tallinnMonth: tallinnMonth, shown: shown,
    bestMonth: bestMonth, binOf: binOf, styleFor: styleFor, candidates: candidates, seasonLabelEt: seasonLabelEt,
    cellBounds: cellBounds, popupHtml: popupHtml, legendHtml: legendHtml, render: render, setView: setView,
    forget: forget, getView: function () { return state.view; }
  };
  if (typeof window !== 'undefined') window.__bmProbRate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
