/* P209c: exact places of protected species for admins. The public answers carry only the ~11 km square.
   The iframe has no user session, so for a few Supabase reads this asks the parent (MapTab), which asks
   the database as the signed-in admin. Everyone else, and any failure, gets the public answer unchanged. */
(function(root){
  'use strict';
  var REPLAY = /^\/functions\/v1\/(get-elurikkus-recent-obs|get-elurikkus-history)$|^\/rest\/v1\/rpc\/(get_kevadranne_v2|get_observer_latest_obs_v2|get_species_rarity_records_v2)$/;
  var MERGE = /^\/rest\/v1\/(elurikkus_cache|ebird_cache|toenaosus_raport)$|^\/functions\/v1\/(linnuliigid-snapshot)$/;
  var ACK_MS = 3000, ANSWER_MS = 20000;

  function day(v){ return String(v || '').slice(0, 10); }
  // Same day, and the saved point lies in the square that the public row shows.
  function same(pub, exact){
    if (!pub || !exact || !day(pub.t) || day(pub.t) !== day(exact.t)) return false;
    if (pub.lat == null && exact.lat == null) return true;
    return Math.abs(pub.lat - exact.lat) <= 0.050001 && Math.abs(pub.lon - exact.lon) <= 0.100001;
  }
  function take(pub, exact, fields){
    if (!same(pub, exact)) return pub;
    var out = Object.assign({}, pub);
    fields.forEach(function(f){ if (exact[f] !== undefined) out[f] = exact[f]; });
    return out;
  }
  function merge(name, json, exact){
    if (!json || !exact) return json;
    if (name === 'elurikkus_cache' || name === 'ebird_cache') {
      if (!Array.isArray(json)) return json;
      var fields = name === 'ebird_cache' ? ['lat', 'lon', 'location_name', 'sub_id'] : ['lat', 'lon', 'locality', 'municipality', 'open_url'];
      return json.map(function(row){ return row ? take(row, (exact[name] || {})[row.species_name], fields) : row; });
    }
    if (name === 'toenaosus_raport') {
      var ex = exact.toenaosus_raport;
      if (!Array.isArray(json) || !ex) return json;
      return json.map(function(row){
        if (!row || row.id !== ex.id) return row;
        var out = Object.assign({}, row);
        ['entries', 'evidence_lists'].forEach(function(f){ if (f in row && ex[f] !== undefined) out[f] = ex[f]; });
        return out;
      });
    }
    if (name === 'linnuliigid-snapshot' && json.points_json && typeof json.points_json === 'object') {
      var pts = Object.assign({}, json.points_json);
      var f4 = ['lat', 'lon', 'locality', 'municipality'];
      Object.keys(pts).forEach(function(k){
        var cache = (exact.elurikkus_cache || {})[k], snap = (exact.linnuliigid_snapshot || {})[k];
        if (cache || snap) pts[k] = take(pts[k], same(pts[k], cache) ? cache : snap, f4);
      });
      return Object.assign({}, json, { points_json: pts });
    }
    return json;
  }

  function route(url, init){
    var u;
    try { u = new URL(String(url), root.location.href); } catch(e){ return null; }
    if (!/\.supabase\.co$/.test(u.hostname)) return null;
    var method = String((init && init.method) || 'GET').toUpperCase();
    var r = REPLAY.exec(u.pathname);
    if (r && r[1] && method === 'GET') return { kind: 'fn', name: r[1], query: u.search };
    if (r && r[2] && method === 'POST') {
      try { return { kind: 'rpc', name: r[2], args: JSON.parse(init.body || '{}') }; } catch(e){ return null; }
    }
    var m = MERGE.exec(u.pathname);
    if (m && method === 'GET') return { kind: 'saved', name: m[1] || m[2] };
    return null;
  }

  var seq = 0, waiting = {}, silent = false;
  function ask(req){
    if (silent) return Promise.resolve(null);
    return new Promise(function(resolve){
      var id = ++seq;
      var finish = function(data){ if (waiting[id]) { clearTimeout(waiting[id].timer); delete waiting[id]; resolve(data); } };
      waiting[id] = { finish: finish, timer: setTimeout(function(){ silent = true; finish(null); }, ACK_MS) };
      root.parent.postMessage(Object.assign({ type: 'PROTECTED_EXACT_REQUEST', reqId: id }, req), root.location.origin);
    });
  }
  function onMessage(ev){
    if (ev.source !== root.parent || ev.origin !== root.location.origin || !ev.data) return;
    if (!/^PROTECTED_EXACT_/.test(ev.data.type)) return;
    silent = false;   // the parent does answer, it was only slow
    var w = waiting[ev.data.reqId];
    if (!w) return;
    if (ev.data.type === 'PROTECTED_EXACT_ACK') {   // admin: the answer is on its way
      clearTimeout(w.timer);
      w.timer = setTimeout(function(){ w.finish(null); }, ANSWER_MS);
    } else if (ev.data.type === 'PROTECTED_EXACT_RESULT') w.finish(ev.data.data == null ? null : ev.data.data);
  }

  function install(){
    if (!root.parent || root.parent === root || !root.fetch) return;
    root.addEventListener('message', onMessage);
    var plain = root.fetch.bind(root);
    root.fetch = function(url, init){
      var req = typeof url === 'string' ? route(url, init) : null;
      if (!req) return plain(url, init);
      return Promise.all([plain(url, init), ask(req).catch(function(){ return null; })]).then(function(both){
        var res = both[0], exact = both[1];
        if (!res.ok || exact === null) return res;
        return (req.kind === 'saved' ? res.clone().json().then(function(j){ return merge(req.name, j, exact); }) : Promise.resolve(exact))
          .then(function(j){
            var headers = new Headers(res.headers);
            headers.delete('content-length'); headers.delete('content-encoding');
            return new Response(JSON.stringify(j), { status: res.status, headers: headers });
          })
          .catch(function(){ return res; });
      });
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { merge: merge, route: route, install: install };
  else install();
})(typeof window !== 'undefined' ? window : globalThis);
