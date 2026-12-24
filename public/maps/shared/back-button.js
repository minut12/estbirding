/* P216c: the phone's back button on the three maps does what the X does.
   Every open level has one history entry { hs: level, pk: page entry } in the map's own frame, so the page
   around it (Uudised) gets no popstate from them. Levels are the open windows plus the page's own steps (Linnukohad).
   Entries are added on a tap only: Chrome's back button skips entries that were added without one.
   API: EBBack.init({ wins: [[isOpen, close], ...] the one on top first, level: fn, step: fn }), sync(), leave(done).
   ASCII only. */
(function(){
  'use strict';
  if (window.EBBack) return;
  var wins = [], level0 = null, step0 = null, moving = 0, left = null;
  var guide = [function(){ return !!(window.EBGuide && window.EBGuide.isOpen()); }, function(){ window.EBGuide.close(); }];
  function listOpen(){ // the species list covers the map on phones only
    var sb = document.getElementById('sidebar');
    return !!sb && sb.classList.contains('open') && window.matchMedia('(max-width: 900px)').matches;
  }
  function openWins(){ return wins.filter(function(w){ return w[0](); }); }
  function level(){ return openWins().length + (level0 ? level0() : 0); }
  function pageKey(){ try { return window.parent.navigation.currentEntry.key; } catch (e) { return ''; } }
  function entry(){ var s = history.state; return s && s.hs && s.pk === pageKey() ? s.hs : 0; }
  function go(n){
    clearTimeout(moving);
    moving = setTimeout(function(){ moving = 0; }, 500); // in case the browser never answers
    history.go(n);
  }
  function sync(){
    if (moving || left) return; // runs again when the browser has moved
    var d = level(), h = entry(), pk = pageKey();
    try {
      if (d < h) { if (pk) go(d - h); } // closed with the X. Without pk an article could lie on top: leave the entry, Back passes it
      else while (h < d) history.pushState({ hs: ++h, pk: pk }, '');
    } catch (e) {}
  }
  function up(){
    var w = openWins()[0];
    if (w) w[1]();
    else if (step0) step0();
  }
  function onPop(){
    var h = entry(), fe = null;
    if (left) { left(); return; }
    if (moving) { clearTimeout(moving); moving = 0; sync(); return; }
    try { fe = window.frameElement; } catch (e) {}
    if (fe && getComputedStyle(fe).visibility === 'hidden') { if (h) go(-h); return; } // another tab is open: leave the map as it is
    for (var i = 0; i < 12 && level() > h; i++) up();
    if (level() < h) go(level() - h); // Forward, or an entry left behind
  }
  function init(o){
    wins = o.wins; level0 = o.level || null; step0 = o.step || null;
    window.addEventListener('popstate', onPop);
    ['click', 'keydown', 'input'].forEach(function(t){
      document.addEventListener(t, function(){ setTimeout(sync, 0); setTimeout(sync, 600); }, true); // 600: some taps close the list a moment later
    });
  }
  /* The app calls this before it replaces the map, so no dead entries stay behind. done runs once, when the browser has gone back:
     it drops the request if the map is removed first. */
  function leave(done){
    var h = entry(), called = false;
    left = function(){ if (!called) { called = true; done(); } };
    if (!h || !pageKey()) { left(); return; }
    setTimeout(left, 300); // in case the browser never answers
    history.go(-h);
  }
  window.EBBack = { init: init, sync: sync, leave: leave, listOpen: listOpen, guide: guide,
    list: [listOpen, function(){ document.getElementById('closeSidebarBtn').click(); }] };
})();
