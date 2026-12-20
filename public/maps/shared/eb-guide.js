/* public/maps/shared/eb-guide.js - P207 EstBirds juhend (help guide), shared by Linnuliigid, Euroopa and Rariliin.
   Swipeable tour (5 topics, looping SVG/CSS animations) + searchable feature reference + Miks EstBirds + Kontakt.
   Standalone: needs no map closures. Built lazily on first open and appended to <body> as #ebGuide.
   API: window.EBGuide.open(topic, opener) / close() / isOpen(). topic: 'core' | 'rand' | 'eu' | 'rl' | 'app'.
   Buttons with data-eb-guide="<topic>" are wired automatically. In the classic sidebar (html.sb-classic) it never opens.
   File is ASCII only: Estonian text is written as HTML entities and decoded where it is used as data. */
(function(){
  'use strict';
  if (window.EBGuide) return;

  var CSS = [
'#ebGuide{display:none}',
'#ebGuide.open{display:flex;position:fixed;inset:0;z-index:calc(var(--eb-z-overlay,9000) + 10);background:rgba(20,30,25,.42);align-items:center;justify-content:center;padding:20px;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#222a26;--g-bg2:#f2f8f4;--g-ink2:#4a5852;--g-mut:#6c7f74;--g-line:#dde4df;--g-line2:#eef2ef;--g-pri:#2d7a4b;--g-pri9:#1f5a36;--g-soft:#e4f1e8}',
'#ebGuide *{box-sizing:border-box;min-width:0}',
'#ebGuide .ebg{container-type:inline-size;background:#fff;border-radius:18px;width:1040px;max-width:100%;max-height:100%;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.3);overflow:hidden}',
'#ebGuide .ebg:focus{outline:none}',
'#ebGuide .ebg-scroll{overflow:auto;-webkit-overflow-scrolling:touch;flex:1 1 auto}',
'#ebGuide .ebg-head{padding:22px 24px 0;position:relative;display:flex;gap:14px;align-items:center;flex:none}',
'#ebGuide .ebg-logo{flex:none;width:44px;height:44px;border-radius:12px;display:block}',
'#ebGuide .ebg-head h2{margin:0;font-size:22px;line-height:1.15;font-weight:700;letter-spacing:-.01em;color:#222a26}',
'#ebGuide .ebg-head p{margin:3px 0 0;color:var(--g-ink2);font-size:14px}',
'#ebGuide .ebg-x{position:absolute;right:14px;top:14px;width:44px;height:44px;border-radius:10px;border:0;background:transparent;color:var(--g-ink2);font-size:24px;line-height:1;cursor:pointer}',
'#ebGuide .ebg-x:hover{background:var(--g-bg2)}',
'#ebGuide .ebg-tabs{margin:18px 24px 0;display:flex;gap:4px;border-bottom:1px solid var(--g-line);flex:none}',
'#ebGuide .ebg-tabs button{border:0;background:none;padding:10px 14px 12px;font:600 14px system-ui,sans-serif;color:var(--g-mut);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;min-height:44px}',
'#ebGuide .ebg-tabs button[aria-selected=true]{color:var(--g-pri);border-color:var(--g-pri)}',
'#ebGuide .ebg-body{padding:20px 24px 26px;display:flex;flex-direction:column;gap:22px}',
'#ebGuide .ebg-body[hidden]{display:none}',
'#ebGuide button:focus-visible,#ebGuide a:focus-visible,#ebGuide input:focus-visible,#ebGuide summary:focus-visible,#ebGuide .track:focus-visible{outline:2px solid var(--g-pri);outline-offset:2px}',
/* tour */
'#ebGuide .tour{display:flex;flex-direction:column;gap:12px}',
'#ebGuide .topics{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px}',
'#ebGuide .topics::-webkit-scrollbar{display:none}',
'#ebGuide .topics button{flex:none;height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--g-line);background:#fff;font:600 14px system-ui,sans-serif;color:var(--g-ink2);cursor:pointer;display:flex;gap:7px;align-items:center}',
'#ebGuide .topics button small{font:700 11px system-ui,sans-serif;background:var(--g-bg2);color:var(--g-mut);border-radius:99px;padding:2px 7px}',
'#ebGuide .topics button[aria-selected=true]{background:var(--g-pri);border-color:var(--g-pri);color:#fff}',
'#ebGuide .topics button[aria-selected=true] small{background:rgba(255,255,255,.2);color:#fff}',
'#ebGuide .track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:16px;border:1px solid var(--g-line);background:var(--g-bg2)}',
'#ebGuide .track::-webkit-scrollbar{display:none}',
'#ebGuide .slide{flex:0 0 100%;scroll-snap-align:start;display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:stretch}',
'#ebGuide .stage{padding:18px;display:flex;flex-direction:column;justify-content:center}',
'#ebGuide .stage svg{width:100%;height:auto;display:block;border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,.06),0 8px 24px rgba(31,90,54,.10);background:#fff}',
'#ebGuide .loop{height:3px;border-radius:3px;background:var(--g-line);margin-top:10px;overflow:hidden}',
'#ebGuide .loop i{display:block;height:100%;width:100%;background:var(--g-pri);transform-origin:left;animation:eg-loop 6s linear infinite}',
'@keyframes eg-loop{from{transform:scaleX(0)}to{transform:scaleX(1)}}',
'#ebGuide .stext{padding:26px 26px 22px 8px;display:flex;flex-direction:column;justify-content:center;gap:8px}',
'#ebGuide .stext .n{font-size:13px;font-weight:600;color:var(--g-pri)}',
'#ebGuide .stext h3{margin:0;font-size:26px;line-height:1.1;letter-spacing:-.015em;color:#222a26}',
'#ebGuide .stext p{margin:0;color:var(--g-ink2);font-size:15.5px;max-width:36ch}',
'#ebGuide .tnav{display:flex;align-items:center;gap:10px}',
'#ebGuide .dots{display:flex;gap:4px;flex:1;flex-wrap:wrap}',
'#ebGuide .dots button{border:0;background:none;padding:0 2px;height:44px;cursor:pointer;display:flex;align-items:center}',
'#ebGuide .dots button i{display:block;width:8px;height:8px;border-radius:99px;background:var(--g-line);transition:width .2s,background .2s}',
'#ebGuide .dots button[aria-current=true] i{width:24px;background:var(--g-pri)}',
'#ebGuide .tbtn{height:44px;padding:0 18px;border-radius:10px;border:1px solid var(--g-line);background:#fff;font:600 14px system-ui,sans-serif;color:#222a26;cursor:pointer}',
'#ebGuide .tbtn.pri{background:var(--g-pri);border-color:var(--g-pri);color:#fff}',
'#ebGuide .tbtn:disabled{opacity:.4;cursor:default}',
/* reference */
'#ebGuide .ref h3{margin:0;font-size:19px;letter-spacing:-.01em;color:#222a26}',
'#ebGuide .refhead{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px}',
'#ebGuide .srch{position:relative;flex:0 1 300px;display:block}',
'#ebGuide .srch svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--g-mut)}',
'#ebGuide .srch input{width:100%;height:44px;border:1px solid var(--g-line);border-radius:10px;padding:0 12px 0 38px;font:16px system-ui,sans-serif;color:#222a26;background:#fff;margin:0}',
'#ebGuide .acc{border:1px solid var(--g-line);border-radius:14px;margin-top:10px;background:#fff}',
'#ebGuide .acc summary{list-style:none;display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer;min-height:60px}',
'#ebGuide .acc summary::-webkit-details-marker{display:none}',
'#ebGuide .acc summary .ic{width:38px;height:38px;border-radius:10px;background:var(--g-soft);color:var(--g-pri);display:grid;place-items:center;flex:none}',
'#ebGuide .acc summary strong{display:block;font-size:15.5px;color:#222a26}',
'#ebGuide .acc summary small{color:var(--g-mut);font-size:13px}',
'#ebGuide .acc summary .cnt{margin-left:auto;color:var(--g-mut);font-size:13px;white-space:nowrap}',
'#ebGuide .acc summary .chev{color:var(--g-mut);transition:transform .2s;flex:none}',
'#ebGuide .acc[open] summary .chev{transform:rotate(180deg)}',
'#ebGuide .acc dl{margin:0;padding:0 14px 8px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:28px}',
'#ebGuide .acc .it{padding:12px 0;border-top:1px solid var(--g-line2)}',
'#ebGuide .acc dt{font-weight:650;font-size:14.5px;margin-bottom:2px;color:#222a26}',
'#ebGuide .acc dd{margin:0;color:var(--g-ink2);font-size:14.5px}',
'#ebGuide mark{background:#fde68a;color:inherit;border-radius:3px;padding:0 1px}',
'#ebGuide .empty{color:var(--g-mut);padding:14px 2px;margin:0}',
/* why + contact */
'#ebGuide .why{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}',
'#ebGuide .why article{border:1px solid var(--g-line);border-radius:16px;padding:20px;background:#fff}',
'#ebGuide .why svg.ill{width:100%;height:auto;display:block;margin-bottom:14px;border-radius:10px;background:var(--g-bg2)}',
'#ebGuide .why h4{margin:0 0 6px;font-size:17px;color:#222a26}',
'#ebGuide .why p{margin:0;color:var(--g-ink2);font-size:14.5px}',
'#ebGuide .contact{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:12px}',
'#ebGuide .ccard{border-radius:16px;padding:22px;background:var(--g-pri);color:#fff}',
'#ebGuide .ccard h4{margin:0 0 4px;font-size:20px;color:#fff}',
'#ebGuide .ccard p{margin:0 0 16px;color:#d8ebdf}',
'#ebGuide .ccard .btns{display:flex;gap:8px;flex-wrap:wrap}',
'#ebGuide .ccard a{display:inline-flex;align-items:center;height:44px;padding:0 18px;border-radius:10px;font:600 14px system-ui,sans-serif;text-decoration:none;background:#fff;color:var(--g-pri9)}',
'#ebGuide .ccard a.sec{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5)}',
'#ebGuide .clist{display:flex;flex-direction:column;gap:10px}',
'#ebGuide .cl{border:1px solid var(--g-line);border-radius:14px;padding:14px 16px;display:flex;gap:12px;align-items:center;text-decoration:none;color:inherit;background:#fff}',
'#ebGuide .cl:hover{border-color:var(--g-pri)}',
'#ebGuide .cl i{width:40px;height:40px;border-radius:10px;background:var(--g-soft);color:var(--g-pri);display:grid;place-items:center;flex:none}',
'#ebGuide .cl strong{display:block;font-size:14.5px}',
'#ebGuide .cl small{color:var(--g-mut);overflow-wrap:anywhere}',
'#ebGuide .best{border:1px dashed var(--g-line);border-radius:14px;padding:14px 16px;color:var(--g-ink2);font-size:14.5px}',
'#ebGuide .best b{color:#222a26}',
/* narrow container (phones and narrow iframes) */
'@container (max-width:640px){',
'#ebGuide .ebg-head{padding:18px 16px 0}#ebGuide .ebg-head h2{font-size:19px}#ebGuide .ebg-head p{font-size:13px;padding-right:30px}',
'#ebGuide .ebg-tabs{margin:14px 16px 0}#ebGuide .ebg-tabs button{flex:1;padding:10px 4px 12px;font-size:13.5px}',
'#ebGuide .ebg-body{padding:16px 16px calc(22px + env(safe-area-inset-bottom,0px))}',
'#ebGuide .slide{grid-template-columns:1fr}#ebGuide .stage{padding:12px 12px 0}#ebGuide .stext{padding:14px 16px 18px}',
'#ebGuide .stext h3{font-size:21px}#ebGuide .stext p{font-size:15px}#ebGuide .tbtn{padding:0 14px}',
'#ebGuide .acc dl{grid-template-columns:1fr}#ebGuide .srch{flex:1 1 100%}#ebGuide .acc summary .cnt{display:none}',
'#ebGuide .why,#ebGuide .contact{grid-template-columns:1fr}',
'}',
'@media (max-width:900px){',
'#ebGuide.open{padding:0;top:var(--appHeader,0px);bottom:var(--appBottomNav,0px);align-items:stretch;background:#fff}',
'#ebGuide .ebg{width:100%;border-radius:0;max-height:none;box-shadow:none}',
'}',
'@media (prefers-reduced-motion:reduce){#ebGuide .scene *{animation-play-state:paused!important;animation-delay:var(--still,-3.9s)!important}#ebGuide .loop i{animation:none}#ebGuide *{transition:none!important}}',
"#ebGuide .scene text{font-family:system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif}\n#ebGuide .scene .an{animation-duration:6s;animation-iteration-count:infinite;animation-timing-function:ease-in-out;transform-box:fill-box}\n#ebGuide .fing{animation-name:var(--fk)}\n#ebGuide .tap{transform-origin:center;opacity:0}\n@keyframes eg-s1cover{0%,12%{transform:translateX(0)}40%,92%{transform:translateX(60px)}100%{transform:translateX(0)}}\n@keyframes eg-s1out{0%,42%{opacity:1}52%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-s1up{0%,48%{transform:translateY(0)}58%,92%{transform:translateY(-40px)}100%{transform:translateY(0)}}\n@keyframes eg-s1pin{0%,48%{opacity:.25}58%,92%{opacity:1}100%{opacity:.25}}\n@keyframes eg-s1fing{0%,8%{transform:translate(150px,120px);opacity:0}14%{transform:translate(70px,36px);opacity:1}40%{transform:translate(70px,36px);opacity:1}48%,100%{transform:translate(70px,36px);opacity:0}}\n@keyframes eg-tapA{0%,22%{opacity:0;transform:scale(.3)}25%{opacity:.7}33%,100%{opacity:0;transform:scale(1.6)}}\n@keyframes eg-tapB{0%,52%{opacity:0;transform:scale(.3)}55%{opacity:.7}63%,100%{opacity:0;transform:scale(1.6)}}\n@keyframes eg-s2fing{0%,6%{transform:translate(120px,200px);opacity:0}18%,26%{transform:translate(184px,73px);opacity:1}34%,100%{transform:translate(184px,73px);opacity:0}}\n@keyframes eg-s2open{0%,26%{transform:scaleY(0);opacity:0}36%,90%{transform:scaleY(1);opacity:1}97%,100%{transform:scaleY(0);opacity:0}}\n@keyframes eg-s2down{0%,26%{transform:translateY(0)}36%,90%{transform:translateY(96px)}97%,100%{transform:translateY(0)}}\n@keyframes eg-s2chev{0%,26%{transform:rotate(0)}34%,90%{transform:rotate(180deg)}97%,100%{transform:rotate(0)}}\n@keyframes eg-s2now{0%,40%{opacity:0}48%,90%{opacity:1}97%{opacity:0}}\n@keyframes eg-s3fing{0%,6%{transform:translate(150px,220px);opacity:0}16%,26%{transform:translate(78px,72px);opacity:1}32%,42%{transform:translate(78px,72px);opacity:0}44%{transform:translate(170px,258px);opacity:0}50%,56%{transform:translate(170px,258px);opacity:1}64%,100%{transform:translate(170px,258px);opacity:0}}\n@keyframes eg-s3strike{0%,26%{stroke-dashoffset:64}34%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:64}}\n@keyframes eg-s3grey{0%,26%{fill:#222a26}34%,92%{fill:#9aa9a0}100%{fill:#222a26}}\n@keyframes eg-s3knob{0%,54%{transform:translateX(0)}60%,92%{transform:translateX(14px)}100%{transform:translateX(0)}}\n@keyframes eg-s3sw{0%,54%{fill:#dde4df}60%,92%{fill:#2d7a4b}100%{fill:#dde4df}}\n@keyframes eg-s3hide{0%,60%{opacity:1}68%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-s3up{0%,62%{transform:translateY(0)}72%,92%{transform:translateY(-40px)}100%{transform:translateY(0)}}\n@keyframes eg-s4fing{0%,6%{transform:translate(120px,220px);opacity:0}16%,24%{transform:translate(151px,73px);opacity:1}32%,100%{transform:translate(151px,73px);opacity:0}}\n@keyframes eg-s4btn{0%,24%{fill:#fff}28%,92%{fill:#e4f1e8}100%{fill:#fff}}\n@keyframes eg-s4cell{0%,28%{opacity:0;transform:scale(.6)}40%,90%{opacity:1;transform:scale(1)}98%,100%{opacity:0}}\n@keyframes eg-s4leg{0%,40%{opacity:0}50%,90%{opacity:1}98%{opacity:0}}\n@keyframes eg-s5fing{0%,6%{transform:translate(300px,200px);opacity:0}14%,22%{transform:translate(424px,26px);opacity:1}30%{transform:translate(424px,26px);opacity:0}40%{transform:translate(262px,26px);opacity:0}48%,56%{transform:translate(262px,26px);opacity:1}62%,100%{transform:translate(262px,26px);opacity:0}}\n@keyframes eg-s5ebtn{0%,22%{fill:#fff}26%,92%{fill:#00897b}100%{fill:#fff}}\n@keyframes eg-s5etx{0%,22%{fill:#222a26}26%,92%{fill:#fff}100%{fill:#222a26}}\n@keyframes eg-s5wbtn{0%,54%{fill:#fff}58%,92%{fill:#2d7a4b}100%{fill:#fff}}\n@keyframes eg-s5wtx{0%,54%{fill:#222a26}58%,92%{fill:#fff}100%{fill:#222a26}}\n@keyframes eg-s5pin{0%,26%{opacity:0;transform:translateY(-14px)}34%,92%{opacity:1;transform:translateY(0)}100%{opacity:0}}\n@keyframes eg-s5wind{0%,56%{opacity:0;stroke-dashoffset:60}62%{opacity:.9}92%{opacity:.9;stroke-dashoffset:-60}100%{opacity:0}}\n@keyframes eg-s6fing{0%,6%{transform:translate(120px,200px);opacity:0}16%,24%{transform:translate(171px,72px);opacity:1}32%,100%{transform:translate(171px,72px);opacity:0}}\n@keyframes eg-s6ring{0%,25%{transform:rotate(0)}28%{transform:rotate(18deg)}31%{transform:rotate(-16deg)}34%{transform:rotate(12deg)}37%{transform:rotate(-8deg)}40%,100%{transform:rotate(0)}}\n@keyframes eg-s6on{0%,25%{fill:#fff;stroke:#6c7f74}28%,92%{fill:#e4f1e8;stroke:#2d7a4b}100%{fill:#fff;stroke:#6c7f74}}\n@keyframes eg-s6toast{0%,50%{transform:translateY(-80px);opacity:0}58%,88%{transform:translateY(0);opacity:1}96%,100%{transform:translateY(-80px);opacity:0}}\n@keyframes eg-s6pulse{0%,58%{opacity:0;transform:scale(.4)}64%{opacity:.8}80%,100%{opacity:0;transform:scale(2.4)}}\n@keyframes eg-inA{0%,24%{opacity:0}30%,92%{opacity:1}100%{opacity:0}}\n@keyframes eg-inB{0%,54%{opacity:0}60%,92%{opacity:1}100%{opacity:0}}\n@keyframes eg-inC{0%,72%{opacity:0}78%,92%{opacity:1}100%{opacity:0}}\n@keyframes eg-outA{0%,26%{opacity:1}32%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-outB{0%,56%{opacity:1}62%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-midA{0%,26%{opacity:0}32%,50%{opacity:1}55%,100%{opacity:0}}\n@keyframes eg-popA{0%,26%{opacity:0;transform:scale(.4)}34%,92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}\n@keyframes eg-popB{0%,56%{opacity:0;transform:scale(.4)}64%,92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}\n@keyframes eg-slideA{0%,26%{transform:translate(0,0)}34%,92%{transform:translate(var(--dx,0px),var(--dy,0px))}100%{transform:translate(0,0)}}\n@keyframes eg-slideB{0%,56%{transform:translate(0,0)}64%,92%{transform:translate(var(--dx,0px),var(--dy,0px))}100%{transform:translate(0,0)}}\n@keyframes eg-colA{0%,24%{fill:var(--c0)}28%,92%{fill:var(--c1)}100%{fill:var(--c0)}}\n@keyframes eg-colB{0%,54%{fill:var(--c0)}58%,92%{fill:var(--c1)}100%{fill:var(--c0)}}\n@keyframes eg-growA{0%,20%{transform:scaleY(0)}36%,92%{transform:scaleY(1)}100%{transform:scaleY(0)}}\n@keyframes eg-pulseL{0%{opacity:.7;transform:scale(.5)}70%,100%{opacity:0;transform:scale(2.6)}}\n@keyframes eg-windA{0%,26%{opacity:0;stroke-dashoffset:60}32%{opacity:.9}92%{opacity:.9;stroke-dashoffset:-60}100%{opacity:0}}\n@keyframes eg-f1{0%,6%{transform:translate(var(--x0),var(--y0));opacity:0}16%,24%{transform:translate(var(--x),var(--y));opacity:1}32%,100%{transform:translate(var(--x),var(--y));opacity:0}}\n@keyframes eg-f2{0%,6%{transform:translate(var(--x0),var(--y0));opacity:0}14%,24%{transform:translate(var(--x),var(--y));opacity:1}30%{transform:translate(var(--x),var(--y));opacity:0}40%{transform:translate(var(--x2),var(--y2));opacity:0}46%,54%{transform:translate(var(--x2),var(--y2));opacity:1}62%,100%{transform:translate(var(--x2),var(--y2));opacity:0}}\n@keyframes eg-tapAB{0%,22%{opacity:0;transform:scale(.3)}25%{opacity:.7}33%{opacity:0;transform:scale(1.6)}52%{opacity:0;transform:scale(.3)}55%{opacity:.7}63%,100%{opacity:0;transform:scale(1.6)}}\n#ebGuide .ctr{transform-origin:center}\n#ebGuide .bot{transform-origin:bottom}",
''].join('\n');

  var dec = (function(){ var t = null; return function(s){ if (s == null) return ''; s = String(s); if (s.indexOf('&') < 0) return s; t = t || document.createElement('textarea'); t.innerHTML = s; return t.value; }; })();
  var esc = function(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };

/* ---------- scenes: viewBox 480x300, sidebar 0-200, map 200-480; sample species, not live data ---------- */
const AV=['#c98b4a','#6d8fb3','#8a6b4f','#3f6f5a','#b7a24a'];
const TEAL='#00897b';
const mapBg=()=>`<rect x="200" y="0" width="280" height="300" fill="#e3ebe5"/>
<path d="M200 210c40-10 60 20 110 8s60-40 100-30 50 30 70 20v92H200z" fill="#c4d8e3"/>
<path d="M380 0c-10 30 20 50 10 80s-40 40-20 70 60 10 110 30V0z" fill="#c4d8e3"/>
<path d="M230 60c30-20 70 10 100-5" stroke="#d3ddd5" stroke-width="3" fill="none"/>
<path d="M250 150c40 10 60-20 100 0" stroke="#d3ddd5" stroke-width="3" fill="none"/>`;
const euMap=(finAttr='')=>`<rect x="200" y="0" width="280" height="300" fill="#c4d8e3"/>
<g fill="#e3ebe5" stroke="#fff" stroke-width="1.5">
<path d="M200 0H262C256 40 248 70 258 110C262 150 240 190 222 230L200 250Z"/>
<path d="M300 0H420V70C400 90 360 95 330 92C310 80 300 50 300 0Z" ${finAttr}/>
<path d="M420 0H480V300H440C430 240 438 170 425 120C420 100 418 80 420 60Z"/>
<path d="M330 110C350 104 380 104 405 112L410 140C385 146 350 146 335 138Z"/>
<path d="M335 142C360 150 390 150 412 144L416 176C390 182 352 182 338 176Z"/>
<path d="M340 180C365 186 395 186 418 180L420 214C395 222 360 222 345 214Z"/>
<path d="M250 300C270 260 320 236 350 220L422 218L440 300Z"/></g>
<g font-size="9" fill="#8a9a91" text-anchor="middle"><text x="360" y="40">Soome</text><text x="228" y="60">Rootsi</text><text x="372" y="130">Eesti</text><text x="376" y="166">L&auml;ti</text><text x="380" y="202">Leedu</text><text x="345" y="275">Poola</text><text x="452" y="40">Venemaa</text></g>`;
const side=(inner)=>`<rect x="0" y="0" width="200" height="300" fill="#fff"/><line x1="200" y1="0" x2="200" y2="300" stroke="#dde4df"/>${inner}`;
const search=(txt='')=>`<rect x="10" y="10" width="180" height="28" rx="8" fill="#f2f8f4" stroke="#dde4df"/>
<circle cx="25" cy="24" r="5" fill="none" stroke="#6c7f74" stroke-width="1.6"/><path d="M29 28l3 3" stroke="#6c7f74" stroke-width="1.6" stroke-linecap="round"/>
<text x="38" y="28.5" font-size="12" fill="${txt?'#222a26':'#9aa9a0'}">${txt||'Otsi liiki&hellip;'}</text>`;
const row=(y,name,meta,i,opts={})=>`<g ${opts.attr||''}>
<circle cx="26" cy="${y+17}" r="12" fill="${AV[i%5]}"/>${opts.rar?`<circle cx="35" cy="${y+8}" r="6.5" fill="#222a26" stroke="#fff" stroke-width="1.5"/><text x="35" y="${y+10.5}" font-size="6.5" font-weight="800" fill="#fff" text-anchor="middle">${opts.rar}</text>`:''}
<text x="46" y="${y+14}" font-size="12" font-weight="600" fill="#222a26" ${opts.nameAttr||''}>${name}</text>
<text x="46" y="${y+28}" font-size="9.5" fill="#6c7f74">${meta}</text>
${opts.eb?`<rect x="134" y="${y+9}" width="34" height="15" rx="7.5" fill="${TEAL}"/><text x="151" y="${y+19.5}" font-size="8.5" font-weight="700" fill="#fff" text-anchor="middle">eBird</text>`:''}
${opts.plain?'':`<g transform="translate(142 ${y+8})"><rect width="18" height="18" rx="5" fill="#fff" stroke="#dde4df"/><circle cx="9" cy="9" r="5" fill="none" stroke="#6c7f74" stroke-width="1.3"/><circle cx="9" cy="9" r="1.5" fill="#6c7f74"/></g>
<g transform="translate(162 ${y+8})"><g ${opts.bellAttr||''}><path d="M5 12V8.5a4 4 0 0 1 8 0V12l1 1.5H4zM7.5 15a1.5 1.5 0 0 0 3 0" fill="#fff" stroke="#6c7f74" stroke-width="1.3" ${opts.bellPath||''}/></g></g>`}
<g transform="translate(184 ${y+17})"><path d="M-4 -2l4 4 4-4" fill="none" stroke="#6c7f74" stroke-width="1.6" stroke-linecap="round" ${opts.chevAttr||''}/></g>
<line x1="10" y1="${y+38}" x2="190" y2="${y+38}" stroke="#eef2ef"/></g>`;
const pin=(x,y,c,attr='')=>`<g ${attr}><path d="M${x} ${y}c-6-8-9-11-9-15a9 9 0 0 1 18 0c0 4-3 7-9 15z" fill="${c}" stroke="#fff" stroke-width="1.5"/><circle cx="${x}" cy="${y-15}" r="3" fill="#fff"/></g>`;
const fing=(k,ring='tapA')=>`<g class="an fing" style="animation-name:eg-${k}"><circle r="10" fill="rgba(34,42,38,.28)" stroke="#fff" stroke-width="2"/><circle class="an tap" r="14" fill="none" stroke="#2d7a4b" stroke-width="2.5" style="animation-name:eg-${ring}"/></g>`;
const A=(k,extra='')=>`class="an" style="animation-name:eg-${k};${extra}"`;
const svg=body=>body;
/* generic helpers for the newer scenes */
const an=(k,v='',cls='')=>`class="an ${cls}" style="animation-name:eg-${k};${v}"`;
const F1=(x,y,x0=x-40,y0=y+150)=>`<g class="an" style="animation-name:eg-f1;--x:${x}px;--y:${y}px;--x0:${x0}px;--y0:${y0}px"><circle r="10" fill="rgba(34,42,38,.28)" stroke="#fff" stroke-width="2"/><circle class="an tap" r="14" fill="none" stroke="#2d7a4b" stroke-width="2.5" style="animation-name:eg-tapA"/></g>`;
const F2=(x,y,x2,y2)=>`<g class="an" style="animation-name:eg-f2;--x:${x}px;--y:${y}px;--x2:${x2}px;--y2:${y2}px;--x0:${x-40}px;--y0:${y+150}px"><circle r="10" fill="rgba(34,42,38,.28)" stroke="#fff" stroke-width="2"/><circle class="an tap" r="14" fill="none" stroke="#2d7a4b" stroke-width="2.5" style="animation-name:eg-tapAB"/></g>`;
const T=(x,y,s,t,o='')=>`<text x="${x}" y="${y}" font-size="${s}" fill="#222a26" ${o}>${t}</text>`;
const B='font-weight="700"', G='fill="#6c7f74"', E='text-anchor="end"', M='text-anchor="middle"';
const chip=(x,y,w,t,o={})=>`<rect x="${x}" y="${y}" width="${w}" height="24" rx="12" fill="#fff" stroke="#dde4df" ${o.bg||''}/>${T(x+w/2,y+16,10.5,t,`font-weight="600" ${M} ${o.tx||''}`)}`;
const panel=(x,y,w,h,inner,attr='')=>`<g ${attr}><rect x="${x}" y="${y+3}" width="${w}" height="${h}" rx="12" fill="rgba(31,90,54,.12)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" stroke="#dde4df"/>${inner}</g>`;
const pill=(x,y,t,bg,fg,w=dec(t).length*5.2+12)=>`<rect x="${x}" y="${y}" width="${w}" height="15" rx="7.5" fill="${bg}"/><text x="${x+w/2}" y="${y+10.5}" font-size="8.5" font-weight="700" fill="${fg}" text-anchor="middle">${t}</text>`;
const sw=(x,y,attrT='',attrK='')=>`<rect x="${x}" y="${y}" width="30" height="16" rx="8" fill="#dde4df" ${attrT}/><g ${attrK}><circle cx="${x+8}" cy="${y+8}" r="6" fill="#fff"/></g>`;
const SWON=[an('colA','--c0:#dde4df;--c1:#2d7a4b'),an('slideA','--dx:14px')];
const flake=(x,y,c='#3b5f86')=>`<path d="M${x} ${y-5}v10M${x-4.3} ${y-2.5}l8.6 5M${x-4.3} ${y+2.5}l8.6-5" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`;
const plainRows=(list,y0=56)=>list.map((r,k)=>row(y0+k*40,r[0],r[1],r[2],{plain:1,rar:r[3],eb:r[4]})).join('');

const ROWS=[['Kiivitaja','t&auml;na &middot; Matsalu',0],['Sookurg','eile &middot; Nigula',1],['Laulur&auml;stas','2 p &middot; Tartu',2],['Kuldnokk','3 p &middot; P&auml;rnu',3],['Hallhaigur','4 p &middot; Haapsalu',4]];
const stdRows=(n=5)=>ROWS.slice(0,n).map((r,i)=>row(56+i*40,r[0],r[1],r[2])).join('');

/* ===== P&otilde;hit&otilde;ed (Linnuliigid) ===== */
const core=[
 {t:'Otsi liiki',p:'Kirjuta liigi nimi otsingukasti. Nimekiri l&uuml;heneb juba esimeste t&auml;htede j&auml;rel.',vb:'0 0 300 250',
  d:()=>side(search('kurg')+`<rect x="37" y="15" width="70" height="18" fill="#f2f8f4" ${A('s1cover')}/>`+
   ROWS.map((r,i)=>row(56+i*40,r[0],r[1],r[2],{attr:A(i===1?'s1up':'s1out')})).join(''))+
   mapBg()+pin(300,130,AV[0],A('s1out'))+pin(350,90,AV[1],A('s1pin'))+pin(260,190,AV[2],A('s1out'))+pin(420,150,AV[3],A('s1out'))+fing('s1fing')},
 {t:'Ava liigi rida',p:'Vajuta rea l&otilde;pus olevale noolele. N&auml;ed viimast vaatlust, r&auml;ndeaegu ja kevadist saabumist.',vb:'0 0 300 250',
  d:()=>side(search()+row(56,'Sookurg','eile &middot; Nigula',1,{chevAttr:A('s2chev','transform-origin:center')})+
   `<g ${A('s2open','transform-origin:top')}><rect x="10" y="96" width="180" height="90" rx="10" fill="#f2f8f4"/>
    <text x="20" y="114" font-size="10" font-weight="700" fill="#222a26">R&auml;ndeajad</text><text x="180" y="114" font-size="9" fill="#6c7f74" text-anchor="end">kevad &middot; s&uuml;gis</text>
    ${Array.from({length:26},(_,k)=>{const v=[0,0,1,3,5,6,4,2,1,0,0,0,0,0,0,0,1,2,4,6,5,3,1,0,0,0][k];return `<rect x="${20+k*6.1}" y="${148-v*5}" width="4.6" height="${2+v*5}" rx="1.5" fill="${v>4?'#2d7a4b':v>0?'#8fc3a0':'#dde4df'}"/>`}).join('')}
    <line x1="${20+5*6.1+2}" y1="118" x2="${20+5*6.1+2}" y2="152" stroke="#b45309" stroke-width="1.5" ${A('s2now')}/>
    <text x="20" y="172" font-size="9.5" fill="#6c7f74">Kevadine saabumine</text><text x="180" y="172" font-size="10" font-weight="700" fill="#222a26" text-anchor="end">24.03</text></g>
   <g ${A('s2down')}>${row(96,'Kiivitaja','t&auml;na &middot; Matsalu',0)}${row(136,'Laulur&auml;stas','2 p &middot; Tartu',2)}${row(176,'Kuldnokk','3 p &middot; P&auml;rnu',3)}</g>`)+
   mapBg()+pin(350,90,AV[1])+pin(300,130,AV[0])+fing('s2fing')},
 {t:'M&auml;rgi liik n&auml;htuks',p:'Vajuta liigi nimele, kui oled linnu sel aastal &auml;ra n&auml;inud. Nimi kriipsutatakse l&auml;bi ja l&uuml;liti &bdquo;Peida n&auml;htud liigid&ldquo; peidab selle nimekirjast ja kaardilt.',vb:'0 0 300 290',
  d:()=>side(search()+`<g ${A('s3hide')}>`+row(56,'Kiivitaja','t&auml;na &middot; Matsalu',0,{nameAttr:A('s3grey')})+
   `<line x1="46" y1="66" x2="104" y2="66" stroke="#6c7f74" stroke-width="1.6" stroke-dasharray="64" ${A('s3strike')}/></g>`+
   `<g ${A('s3up')}>${row(96,'Sookurg','eile &middot; Nigula',1)}${row(136,'Laulur&auml;stas','2 p &middot; Tartu',2)}${row(176,'Kuldnokk','3 p &middot; P&auml;rnu',3)}</g>`+
   `<rect x="0" y="240" width="200" height="60" fill="#fff"/><line x1="0" y1="240" x2="200" y2="240" stroke="#dde4df"/>
    <text x="14" y="262" font-size="11" fill="#222a26">Peida n&auml;htud liigid</text>
    <rect x="156" y="250" width="30" height="16" rx="8" ${A('s3sw')} fill="#dde4df"/><circle cx="164" cy="258" r="6" fill="#fff" ${A('s3knob')}/>`)+
   mapBg()+`<g ${A('s3hide')}>${pin(300,130,AV[0])}</g>`+pin(350,90,AV[1])+pin(260,190,AV[2])+fing('s3fing')},
 {t:'Vaata, kus liiki kohata',p:'Sihtm&auml;rgi ikoon liigi real v&auml;rvib kaardil ruudud, kus liiki praegu k&otilde;ige t&otilde;en&auml;olisemalt n&auml;eb.',vb:'100 30 380 250',
  d:()=>side(search()+row(56,'Sookurg','eile &middot; Nigula',1)+
   `<rect x="142" y="64" width="18" height="18" rx="5" ${A('s4btn')} fill="#fff" stroke="#2d7a4b"/><circle cx="151" cy="73" r="5" fill="none" stroke="#2d7a4b" stroke-width="1.3"/><circle cx="151" cy="73" r="1.5" fill="#2d7a4b"/>`+
   row(96,'Kiivitaja','t&auml;na &middot; Matsalu',0)+row(136,'Laulur&auml;stas','2 p &middot; Tartu',2)+row(176,'Kuldnokk','3 p &middot; P&auml;rnu',3))+
   mapBg()+(()=>{let s='';const P=[[0,1,2,3,2,1,0,0],[1,2,3,4,3,2,1,0],[1,3,4,4,3,2,1,1],[0,2,3,3,2,1,1,0],[0,1,1,2,1,1,0,0]];const C=['#eaf5ef','#cfe3d5','#8fc3a0','#4c9b69','#2d7a4b'];
     P.forEach((r,y)=>r.forEach((v,x)=>{s+=`<rect x="${214+x*32}" y="${46+y*32}" width="30" height="30" rx="3" fill="${C[v]}" fill-opacity=".85" class="an" style="animation-name:eg-s4cell;animation-delay:${(x+y)*40}ms;transform-origin:center"/>`}));return s})()+
   `<g ${A('s4leg')}><rect x="364" y="262" width="104" height="26" rx="13" fill="#fff" stroke="#dde4df"/><circle cx="378" cy="275" r="5" fill="#2d7a4b"/><text x="388" y="279" font-size="10.5" fill="#222a26">T&otilde;en&auml;osus 72%</text></g>`+fing('s4fing')},
 {t:'Lisa kaardile kihte',p:'Kaardi nuppudega saad lisada tuulekaardi, kevadr&auml;nde paneeli ja eBirdi vaatlused.',vb:'190 0 290 250',
  d:()=>side(search()+stdRows())+mapBg()+
   `<g><rect x="214" y="14" width="96" height="24" rx="12" fill="#fff" stroke="#dde4df" ${A('s5wbtn')}/><text x="262" y="30" font-size="10.5" font-weight="600" text-anchor="middle" fill="#222a26" ${A('s5wtx')}>Tuulekaart</text>
    <rect x="316" y="14" width="76" height="24" rx="12" fill="#fff" stroke="#dde4df"/><text x="354" y="30" font-size="10.5" font-weight="600" text-anchor="middle" fill="#222a26">Kevadr&auml;nne</text>
    <rect x="398" y="14" width="70" height="24" rx="12" fill="#fff" stroke="#dde4df" ${A('s5ebtn')}/><text x="433" y="30" font-size="10.5" font-weight="600" text-anchor="middle" fill="#222a26" ${A('s5etx')}>eBird EE</text></g>`+
   [[250,110],[320,160],[290,240],[410,110],[440,200]].map(([x,y],k)=>`<g class="an" style="animation-name:eg-s5pin;animation-delay:${k*60}ms">${pin(x,y,TEAL)}</g>`).join('')+
   [[60,215],[95,240],[130,205],[160,255],[110,180],[200,230]].map(([y,x0],k)=>`<path d="M${x0+10} ${y}c30-8 60 8 90 0" fill="none" stroke="#4a6f8f" stroke-width="2" stroke-linecap="round" stroke-dasharray="30 30" class="an" style="animation-name:eg-s5wind;animation-delay:${k*90}ms;animation-timing-function:linear"/>`).join('')+
   fing('s5fing')},
 {t:'Telli teavitus',p:'Vajuta liigi real kellale. Saad teate, kui liiki on Elurikkuses v&otilde;i eBirdis uuesti n&auml;htud.',vb:'100 0 380 240',
  d:()=>side(search()+row(56,'Sookurg','eile &middot; Nigula',1,{bellAttr:A('s6ring','transform-origin:top center'),bellPath:A('s6on')})+
   row(96,'Kiivitaja','t&auml;na &middot; Matsalu',0)+row(136,'Laulur&auml;stas','2 p &middot; Tartu',2)+row(176,'Kuldnokk','3 p &middot; P&auml;rnu',3))+mapBg()+
   `<circle cx="350" cy="75" r="10" fill="#2d7a4b" ${A('s6pulse','transform-origin:center')}/>`+pin(350,90,AV[1])+
   `<g ${A('s6toast')}><rect x="222" y="12" width="240" height="56" rx="14" fill="#fff" stroke="#dde4df"/>
    <rect x="234" y="24" width="32" height="32" rx="8" fill="#2d7a4b"/><path d="M241 46c3 0 5-2 6-5 1.5-4 4-5 7-5l3 2-3 1c0 6-4 10-10 10h-4z" fill="#fff"/>
    <text x="276" y="36" font-size="10.5" font-weight="700" fill="#222a26">EstBirds</text><text x="450" y="36" font-size="9" fill="#6c7f74" text-anchor="end">n&uuml;&uuml;d</text>
    <text x="276" y="52" font-size="10.5" fill="#4a5852">Sookurg: uus vaatlus t&auml;na</text></g>`+fing('s6fing')},
];

/* ===== Ennustus ja r&auml;nne ===== */
const MIG=[[0,0,1,2,3,3,2,1,0,0,0,0,0,0,0,0,1,2,3,3,2,1,0,0,0,0],[0,1,2,3,3,2,1,1,0,0,0,0,0,0,0,1,1,2,3,2,1,0,0,0,0,0],[0,0,0,1,2,3,3,2,1,0,0,0,0,0,0,0,0,1,2,3,3,2,1,0,0,0]];
const MC=['#eef2ef','#cfe3d5','#8fc3a0','#2d7a4b'];
const rand=[
 {t:'T&otilde;en&auml;osus praegu',p:'Nupp &bdquo;T&otilde;en&auml;osus&ldquo; avab liikide nimekirja koos t&otilde;en&auml;osusega. Kuude riba n&auml;itab, millal liiki k&otilde;ige t&otilde;en&auml;olisemalt n&auml;eb.',vb:'205 0 270 290',
  d:()=>side(search()+stdRows())+mapBg()+chip(380,14,86,'T&otilde;en&auml;osus',{bg:an('colA','--c0:#fff;--c1:#e4f1e8')})+
   panel(214,46,254,240,T(230,70,13,'T&otilde;en&auml;osus',B)+T(230,84,9.5,'praegusel perioodil',G)+
    [['Rasvatihane',96,[9,9,8,7,6,6,6,7,8,9,9,9],3],['Talvike',71,[6,7,7,6,5,4,4,4,5,6,7,7],4],['Hallr&auml;stas',64,[5,5,6,7,6,4,3,4,6,7,6,5],2],['Siidisaba',38,[5,4,3,1,0,0,0,0,1,3,5,6],1]].map(([n,pc,m,i],k)=>{const y=96+k*46;
     return `<circle cx="238" cy="${y+12}" r="10" fill="${AV[i]}"/>${T(254,y+11,11,n,'font-weight="600"')}${T(456,y+11,12,pc+'%',`${B} ${E} fill="#2d7a4b"`)}`+
     m.map((v,j)=>{const h=Math.max(2,v*1.7);return `<rect x="${254+j*13}" y="${y+33-h}" width="9" height="${h}" rx="1.5" fill="${j===11?'#2d7a4b':'#cfe3d5'}"/>`}).join('')+`<line x1="228" y1="${y+41}" x2="456" y2="${y+41}" stroke="#eef2ef"/>`}).join(''),
    an('popA','','ctr'))+F1(423,26)},
 {t:'R&auml;ndeajad',p:'Liigi nime all olev riba n&auml;itab r&auml;ndeaega. Tumeroheline osa on r&auml;nde tipp ja joon t&auml;histab t&auml;nast n&auml;dalat.',vb:'0 40 300 220',
  d:()=>side(search()+[['Sookurg','eile &middot; Nigula',1],['Kiivitaja','t&auml;na &middot; Matsalu',0],['Laulur&auml;stas','2 p &middot; Tartu',2]].map((r,k)=>{const y=52+k*58;
    return `<circle cx="26" cy="${y+17}" r="12" fill="${AV[r[2]]}"/>${T(46,y+14,12,r[0],'font-weight="600"')}${T(46,y+28,9.5,r[1],G)}`+
     MIG[k].map((v,j)=>`<rect x="${46+j*5.4}" y="${y+35}" width="4.4" height="8" rx="1.2" fill="${MC[v]}" class="an bot" style="animation-name:eg-growA;animation-delay:${j*25}ms"/>`).join('')+
     `<line x1="${46+25*5.4+2}" y1="${y+32}" x2="${46+25*5.4+2}" y2="${y+46}" stroke="#b45309" stroke-width="1.6" ${an('inA')}/>`+
     (k===2?`<g ${an('popB','','ctr')}>${pill(120,y+5,'hinnang','#eef2ef','#6c7f74')}</g>`:'')+`<line x1="10" y1="${y+52}" x2="190" y2="${y+52}" stroke="#eef2ef"/>`}).join(''))+mapBg()+
   panel(220,40,246,190,T(234,64,12,'R&auml;ndeajad &middot; Sookurg',B)+
    MIG[0].map((v,j)=>`<rect x="${234+j*8.4}" y="${176-v*26-4}" width="6.4" height="${v*26+4}" rx="2" fill="${MC[v]}"/>`).join('')+
    T(234+3*8.4,192,9.5,'algus',`${G} ${M}`)+T(234+4.5*8.4,88,9.5,'tipp',`fill="#2d7a4b" ${B} ${M}`)+T(234+7*8.4,192,9.5,'l&otilde;pp',`${G} ${M}`)+
    T(234+18.5*8.4,88,9.5,'tipp',`fill="#2d7a4b" ${B} ${M}`)+
    `<line x1="${234+25*8.4+3}" y1="90" x2="${234+25*8.4+3}" y2="180" stroke="#b45309" stroke-width="1.6"/>`+T(234+25*8.4+3,214,9.5,'t&auml;na',`fill="#b45309" ${M}`)+
    T(234,214,9.5,'kevad',G)+T(234+16*8.4,214,9.5,'s&uuml;gis',G),an('popB','','ctr'))},
 {t:'Kevadr&auml;nne',p:'Nupp &bdquo;Kevadr&auml;nne&ldquo; avab sel kevadel saabunud liigid. Ajajoon n&auml;itab r&auml;ndeaega ja esimest vaatlust.',vb:'205 0 270 290',
  d:()=>side(search()+stdRows())+mapBg()+chip(316,14,84,'Kevadr&auml;nne',{bg:an('colA','--c0:#fff;--c1:#fdf3e4')})+
   panel(214,46,254,240,`<rect x="214" y="46" width="254" height="56" rx="12" fill="#fbf5ec"/>`+T(230,70,13,'Kevadr&auml;nne',`${B} fill="#5b4423"`)+T(230,86,9.5,'Saabumised &middot; Elurikkuse andmetel','fill="#8a6b4f"')+
    [['m&auml;rts',28],['aprill',59],['mai',89],['juuni',120]].map(([m,d])=>T(252+d*1.32,116,8.5,m,`${G} ${M}`)).join('')+
    [['Kuldnokk','08.03',20,60,35,3],['Kiivitaja','12.03',25,70,39,0],['Sookurg','24.03',40,80,51,1],['Laulur&auml;stas','29.03',45,85,56,2]].map(([n,dt,s,e,f,i],k)=>{const y=124+k*40;
     return `<circle cx="236" cy="${y+12}" r="10" fill="${AV[i]}"/>${T(252,y+10,11,n,'font-weight="600"')}${T(456,y+10,11,dt,`${B} ${E}`)}
     <line x1="252" y1="${y+24}" x2="452" y2="${y+24}" stroke="#f0d9b8" stroke-width="2"/><rect x="${252+s*1.32}" y="${y+20}" width="${(e-s)*1.32}" height="8" rx="4" fill="#f6e3c4"/>
     <circle cx="${252+f*1.32}" cy="${y+24}" r="4.5" fill="#5b4423" ${an('popA',`animation-delay:${k*120}ms`,'ctr')}/>`}).join(''),an('popA','','ctr'))+F1(358,26)},
 {t:'Oodatavad r&auml;ndajad',p:'Kaardi avamisel n&auml;ed liike, kelle r&auml;nne k&auml;ib sel n&auml;dalal. Akna saab t&auml;naseks sulgeda v&otilde;i &uuml;ksiku liigi peita.',vb:'205 10 270 285',still:'-3.1s',
  d:()=>{const rows=[['Siidisaba','r&auml;nde tipp','#e4f1e8','#1f5a36',1,[1,2,4,6,7,6,5,4]],['Talvike','r&auml;nde algus','#eef6f0','#2d7a4b',4,[0,1,1,2,3,4,4,5]],['Hallr&auml;stas','tipp m&ouml;&ouml;das','#f1f4f2','#4a5852',2,[6,7,5,4,3,2,2,1]],['Lumekakk','hinnang','#eef2ef','#6c7f74',0,[0,1,1,1,2,1,1,0]]];
   const R=(r,k)=>{const y=72+k*44;return `<circle cx="238" cy="${y+14}" r="10" fill="${AV[r[4]]}"/>${T(254,y+12,11,r[0],'font-weight="600"')}${pill(254,y+18,r[1],r[2],r[3])}`+
     r[5].map((v,j)=>`<rect x="${366+j*8}" y="${y+26-v*3}" width="6" height="${v*3+2}" rx="1.5" fill="${j===4?'#2d7a4b':'#cfe3d5'}"/>`).join('')+
     `<circle cx="448" cy="${y+14}" r="9" fill="#fff" stroke="#dde4df"/><path d="M${443} ${y+14}c3-4 7-4 10 0c-3 4-7 4-10 0z" fill="none" stroke="#6c7f74" stroke-width="1.2"/><circle cx="448" cy="${y+14}" r="1.6" fill="#6c7f74"/><line x1="228" y1="${y+40}" x2="456" y2="${y+40}" stroke="#eef2ef"/>`};
   return side(search()+stdRows())+mapBg()+panel(214,20,254,268,T(228,40,9,'Linnuliigid &middot; 21.12&ndash;27.12',G)+T(228,58,13.5,'Oodatavad r&auml;ndajad',B)+T(452,44,16,'&times;',`${G} ${M}`)+
    R(rows[0],0)+`<g ${an('outA')}>${R(rows[1],1)}</g><g ${an('slideA','--dy:-44px')}>${R(rows[2],2)}${R(rows[3],3)}</g>`+
    `<rect x="228" y="252" width="226" height="26" rx="8" fill="#f2f8f4" stroke="#dde4df"/>${T(341,269,10,'&Auml;ra t&auml;na teavitust rohkem kuva',`font-weight="600" ${M}`)}`,an('outB'))+F2(448,130,341,265)}},
 {t:'Tuulekaart',p:'Tuulekaart n&auml;itab tuule suunda ja tugevust. P&auml;rituul soodustab r&auml;nnet.',vb:'200 0 280 290',
  d:()=>side(search()+stdRows())+mapBg()+chip(214,14,96,'Tuulekaart',{bg:an('colA','--c0:#fff;--c1:#2d7a4b'),tx:an('colA','--c0:#222a26;--c1:#fff')})+
   Array.from({length:14},(_,k)=>{const x=214+(k%4)*66+(Math.floor(k/4)%2)*30,y=60+Math.floor(k/4)*58;return `<path d="M${x} ${y+10}c18-10 36-6 52-14" fill="none" stroke="#4a6f8f" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="26 34" class="an" style="animation-name:eg-windA;animation-delay:${k*70}ms;animation-timing-function:linear"/>`}).join('')+
   `<g ${an('inA')}><rect x="372" y="262" width="96" height="26" rx="13" fill="#fff" stroke="#dde4df"/><rect x="384" y="272" width="40" height="6" rx="3" fill="#4a6f8f" opacity=".7"/>${T(456,279,10,'m/s',`${G} ${E}`)}</g>`+F1(262,26)},
];

/* ===== Euroopa ===== */
const euChips=(activeAttr)=>{let x=10,y=46,s='';[['K&otilde;ik',42],['Soome',12],['Rootsi',9],['L&auml;ti',6],['Leedu',4],['Poola',11]].forEach(([n,c],k)=>{const w=dec(n).length*5.6+22;if(x+w>192){x=10;y+=22}
  const on=k===0,tg=k===1;s+=`<rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="${on?'#2d7a4b':'#fff'}" stroke="${on||tg?'#2d7a4b':'#dde4df'}" ${on?an('colA','--c0:#2d7a4b;--c1:#fff'):tg?an('colA','--c0:#fff;--c1:#2d7a4b'):''}/>`+
  T(x+w/2,y+12.5,9.5,`${n} ${c}`,`font-weight="600" ${M} fill="${on?'#fff':'#222a26'}" ${on?an('colA','--c0:#fff;--c1:#222a26'):tg?an('colA','--c0:#222a26;--c1:#fff'):''}`);if(tg)euChips.soome=[x+w/2,y+9];x+=w+5});return s};
const eu=[
 {t:'Vali riik',p:'Riigi nupud k&uuml;lgriba &uuml;laosas j&auml;tavad alles &uuml;he riigi vaatlused. &bdquo;K&otilde;ik&ldquo; n&auml;itab k&otilde;iki riike.',vb:'0 30 370 230',
  d:()=>{const ch=euChips();const [cx,cy]=euChips.soome;const L=[['Siidisaba','Soome &middot; t&auml;na',1,'',1,0],['Habekakk','Rootsi &middot; eile',0,'SR',0],['Stepikotkas','Poola &middot; 2 p',2,'MR',0],['Lumekakk','Soome &middot; 3 p',3,'R',1,-80],['Punanokk-vart','L&auml;ti &middot; 4 p',4,'SR',0]];
   return side(search()+ch+L.map((r,k)=>`<g ${r[4]?(r[5]?an('slideA',`--dy:${r[5]}px`):''):an('outA')}>${row(96+k*40,r[0],r[1],r[2],{plain:1,rar:r[3]})}</g>`).join(''))+
    euMap(an('colA','--c0:#e3ebe5;--c1:#cfe8d8'))+pin(350,58,AV[1])+pin(330,82,AV[3])+`<g ${an('outA')}>${pin(240,92,AV[0])+pin(300,250,AV[2])+pin(352,168,AV[4])}</g>`+F1(cx,cy)}},
 {t:'Riigiti v&otilde;i uusim riik',p:'Valik &bdquo;M&auml;rgised&ldquo; otsustab, kas liigil on m&auml;rk igas riigis v&otilde;i ainult seal, kus teda viimati n&auml;hti.',vb:'0 20 370 250',
  d:()=>side(search()+T(14,58,10.5,'M&auml;rgised','font-weight="600"')+`<rect x="14" y="64" width="128" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><g ${an('slideA','--dx:62px')}><rect x="16" y="66" width="62" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/></g>`+
   T(47,80,9.5,'Riigiti',`font-weight="600" ${M}`)+T(110,80,9.5,'Uusim riik',`font-weight="600" ${M}`)+
   row(100,'Siidisaba','3 riiki &middot; uusim Soome',1,{plain:1})+row(140,'Habekakk','2 riiki &middot; uusim Rootsi',0,{plain:1,rar:'SR'}))+euMap()+
   `<circle cx="330" cy="44" r="13" fill="none" stroke="#2d7a4b" stroke-width="2.5" ${an('popA','','ctr')}/>`+pin(330,58,AV[1])+`<g ${an('outA')}>${pin(240,120,AV[1])+pin(352,168,AV[1])}</g>`+
   `<g ${an('outA')}>${pill(310,62,'Soome','#fff','#222a26')}${pill(220,124,'Rootsi','#fff','#222a26')}${pill(336,172,'L&auml;ti','#fff','#222a26')}</g>`+F1(110,76)},
 {t:'Liigi kaart',p:'M&auml;rgile vajutades n&auml;ed riiki, kohta, vaatluste arvu ja seda, kas liik on r&auml;ndel. Nupp &bdquo;Ava eBirdis&ldquo; avab vaatluse eBirdis.',vb:'200 0 280 290',
  d:()=>side(search()+plainRows([['Siidisaba','Soome &middot; t&auml;na',1],['Habekakk','Rootsi &middot; eile',0,'SR'],['Stepikotkas','Poola &middot; 2 p',2,'MR']]))+euMap()+pin(350,58,AV[1])+pin(240,120,AV[0])+pin(300,262,AV[2])+
   panel(222,84,240,160,`<circle cx="246" cy="110" r="13" fill="${AV[1]}"/>${T(266,108,13,'Siidisaba',B)}${pill(266,114,'r&auml;ndel','#e4f1e8','#1f5a36')}`+
    [['Riik','Soome'],['vaatlust 7 p','14'],['r&auml;ndel','s&uuml;gis']].map(([l,v],k)=>`<rect x="${234+k*76}" y="136" width="70" height="40" rx="8" fill="#f2f8f4"/>${T(242+k*76,151,8.5,l,G)}${T(242+k*76,168,12,v,B)}`).join('')+
    `<rect x="234" y="192" width="134" height="32" rx="8" fill="${TEAL}" ${an('colB','--c0:#00897b;--c1:#00695f')}/>${T(301,212,11,'Ava eBirdis',`${B} ${M} fill="#fff"`)}
    <rect x="376" y="192" width="38" height="32" rx="8" fill="#fff" stroke="#dde4df"/><rect x="388" y="200" width="11" height="13" rx="2" fill="none" stroke="#4a5852" stroke-width="1.4"/><rect x="392" y="204" width="11" height="13" rx="2" fill="#fff" stroke="#4a5852" stroke-width="1.4"/>`,an('popA','','ctr'))+F2(350,46,301,208)},
 {t:'Mitu allikat, &uuml;ks m&auml;rk',p:'Sama vaatlus eBirdist, Tarsigerist v&otilde;i LOFK-ist on kaardil &uuml;ks m&auml;rk. Katkendjoonega m&auml;rk t&auml;hendab ligikaudset asukohta.',vb:'200 0 280 290',
  d:()=>{const S=[['eBird',TEAL,352,196],['Tarsiger','#6d5bd0',404,186],['LOFK','#b45309',384,226]];
   return side(search()+plainRows([['Stepikotkas','Leedu &middot; t&auml;na',2,'MR'],['Habekakk','L&auml;ti &middot; eile',0,'SR'],['Siidisaba','Soome &middot; 2 p',1]]))+euMap()+
    S.map(([n,c,x,y])=>`<g ${an('slideA',`--dx:${380-x}px;--dy:${200-y}px`)}>${pin(x,y,c)}</g><g ${an('outA')}>${pill(x-22,y+4,n,'#fff',c,44)}</g>`).join('')+
    `<g ${an('popA','','ctr')}><circle cx="380" cy="185" r="14" fill="none" stroke="#222a26" stroke-width="2"/></g>`+
    panel(214,40,200,70,T(228,62,12,'Stepikotkas',B)+T(228,78,9,'allikad',G)+pill(228,84,'eBird',TEAL,'#fff',40)+pill(272,84,'Tarsiger','#6d5bd0','#fff',52)+pill(328,84,'LOFK','#b45309','#fff',40),an('popB','','ctr'))+
    `<g ${an('popB','','ctr')}><circle cx="300" cy="250" r="22" fill="rgba(180,83,9,.10)" stroke="#b45309" stroke-width="1.6" stroke-dasharray="4 3"/>${pin(300,258,'#b45309')}${pill(272,276,'ligikaudne','#fff','#8a4b06',58)}</g>`}},
 {t:'Mitu liiki &uuml;hes kohas',p:'Kui samas kohas on mitu liiki, n&auml;ed &uuml;ht m&auml;rki numbriga. Vajuta sellele ja m&auml;rgid avanevad ringina.',vb:'200 0 280 290',
  d:()=>{const D=[[-46,-34,'Siidisaba',1],[46,-34,'Habekakk',0],[-46,34,'Lumekakk',3],[46,34,'Talvike',4]];
   return side(search()+plainRows([['Siidisaba','Eesti &middot; t&auml;na',1],['Habekakk','Eesti &middot; t&auml;na',0,'SR'],['Lumekakk','Eesti &middot; t&auml;na',3,'R'],['Talvike','Eesti &middot; t&auml;na',4]]))+euMap()+
    D.map(([dx,dy])=>`<line x1="370" y1="126" x2="${370+dx}" y2="${126+dy}" stroke="#4a5852" stroke-width="1.2" ${an('inA')}/>`).join('')+
    D.map(([dx,dy,n,i])=>`<g ${an('slideA',`--dx:${dx}px;--dy:${dy}px`)}><circle cx="370" cy="126" r="12" fill="${AV[i]}" stroke="#fff" stroke-width="2.5"/></g><g ${an('inA')}>${T(370+dx,126+dy+(dy<0?-17:24),9.5,n,`font-weight="600" ${M}`)}</g>`).join('')+
    `<g ${an('outA')}><circle cx="370" cy="126" r="13" fill="${AV[1]}" stroke="#fff" stroke-width="2.5"/><circle cx="381" cy="114" r="8" fill="#222a26" stroke="#fff" stroke-width="1.5"/>${T(381,117.5,8.5,'+3',`${B} ${M} fill="#fff"`)}</g>`+F1(370,126)}},
 {t:'GPS-saatjaga linnud',p:'L&uuml;liti &bdquo;GPS-saatjaga linnud&ldquo; n&auml;itab saatjaga lindude viimast asukohta. Tundlike liikide t&auml;pset asukohta ei n&auml;idata.',vb:'100 40 370 240',
  d:()=>side(search()+T(14,60,10,'Filtrid',`${B} ${G}`)+
   [['Ainult viimased 7 p&auml;eva',1],['Ainult haruldased',0],['Peida n&auml;htud liigid',1]].map(([n,on],k)=>{const y=72+k*30;return T(14,y+12,10,n)+`<rect x="156" y="${y}" width="30" height="16" rx="8" fill="${on?'#2d7a4b':'#dde4df'}"/><circle cx="${on?178:164}" cy="${y+8}" r="6" fill="#fff"/>`}).join('')+
   T(14,174,10,'GPS-saatjaga linnud','font-weight="600"')+pill(118,163,'Uus','#fdf3e4','#8a4b06',26)+sw(156,162,...SWON)+
   `<line x1="10" y1="196" x2="190" y2="196" stroke="#eef2ef"/>`)+euMap()+
   [[250,60,0],[330,96,1],[404,150,2],[300,232,3],[446,236,4]].map(([x,y,i],k)=>`<g ${an('popA',`animation-delay:${k*90}ms`,'ctr')}><path d="M${x-30} ${y+18}q14-20 30-18" fill="none" stroke="${AV[i]}" stroke-width="1.6" stroke-dasharray="3 3"/><circle cx="${x}" cy="${y}" r="9" fill="${AV[i]}" stroke="#fff" stroke-width="2.5"/></g>`).join('')+F1(171,170)},
];

/* ===== Rariliin ===== */
const RL=[['Habekakk','t&auml;na &middot; Tartumaa',0,'SR',0],['Stepikotkas','eile &middot; Saaremaa',1,'MR',1],['Lumekakk','2 p &middot; Hiiumaa',2,'R',0],['Mustlagle','3 p &middot; P&auml;rnumaa',3,'R',1],['Punanokk-vart','5 p &middot; L&auml;&auml;nemaa',4,'SR',0]];
const rl=[
 {t:'Haruldused &uuml;hes nimekirjas',p:'Rariliin n&auml;itab Eesti haruldaste liikide v&auml;rskeimaid vaatlusi Elurikkusest ja eBirdist. Pildi nurgas on haruldusaste R, SR v&otilde;i MR.',vb:'0 0 300 260',
  d:()=>side(search()+RL.map((r,k)=>`<g ${an('inA',`animation-delay:${-1100+k*220}ms`)}>${row(56+k*40,r[0],r[1],r[2],{plain:1,rar:r[3],eb:r[4]})}</g>`).join(''))+mapBg()+
   [[330,120,0,0],[244,150,1,1],[262,104,2,0],[300,206,3,1],[226,92,4,0]].map(([x,y,i,e],k)=>`<g ${an('popA',`animation-delay:${-1100+k*220}ms`,'ctr')}>${pin(x,y,e?TEAL:AV[i])}</g>`).join('')},
 {t:'Viimased vaatlused',p:'Kaardi avamisel n&auml;ed viimase n&auml;dala leide. Liigi nimele vajutades liigub kaart selle vaatluseni.',vb:'200 0 280 290',
  d:()=>`<g ${an('slideA','--dx:-50px;--dy:50px')}><rect x="200" y="-80" width="360" height="400" fill="#e3ebe5"/>${mapBg()}<path d="M480 0h80v200h-80z" fill="#c4d8e3"/>${pin(380,110,AV[0])}${pin(250,200,TEAL)}${pin(300,150,AV[2])}</g>`+side(search()+plainRows(RL.slice(0,5).map(r=>[r[0],r[1],r[2],r[3],r[4]])))+
   panel(214,16,252,118,T(228,38,12.5,'Viimased vaatlused',B)+T(228,52,9.5,'viimase 7 p&auml;eva jooksul',G)+
    `<rect x="228" y="62" width="104" height="22" rx="11" fill="#e4f1e8" stroke="#2d7a4b"/>${T(280,77,10,'Habekakk &middot; uusim',`font-weight="600" ${M}`)}`+
    `<rect x="338" y="62" width="76" height="22" rx="11" fill="#fff" stroke="#dde4df"/>${T(376,77,10,'Stepikotkas',`font-weight="600" ${M}`)}`+
    `<rect x="228" y="88" width="66" height="22" rx="11" fill="#fff" stroke="#dde4df"/>${T(261,103,10,'Lumekakk',`font-weight="600" ${M}`)}`+
    T(228,126,9,'&Auml;ra t&auml;na teavitust rohkem kuva',`${G} text-decoration="underline"`),an('outA'))+
   panel(252,78,176,70,T(266,100,12,'Habekakk',B)+pill(330,90,'SR','#222a26','#fff',24)+T(266,118,9.5,'Koht &middot; Tartumaa',G)+T(266,134,9.5,'Isendeid &middot; 1',G),an('popB','','ctr'))+F1(270,73)},
 {t:'Allikas ja j&auml;rjestus',p:'Filtrite all saad valida allika: k&otilde;ik, Elurikkus v&otilde;i eBird. J&auml;rjestuseks vali uusimad ees v&otilde;i t&auml;hestiku j&auml;rgi.',vb:'0 30 300 260',
  d:()=>side(search()+T(14,72,10,'Allikas','font-weight="600"')+`<rect x="62" y="56" width="128" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><g ${an('slideA','--dx:84px')}><rect x="64" y="58" width="40" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/></g>`+
   T(84,72,9,'K&otilde;ik',`font-weight="600" ${M}`)+T(126,72,9,'Elurikkus',`font-weight="600" ${M}`)+T(168,72,9,'eBird',`font-weight="600" ${M}`)+
   T(14,102,10,'J&auml;rjestus','font-weight="600"')+`<rect x="62" y="86" width="128" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><g ${an('slideB','--dx:62px')}><rect x="64" y="88" width="62" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/></g>`+
   T(95,102,9,'Uusim enne',`font-weight="600" ${M}`)+T(158,102,9,'T&auml;hestikuline',`font-weight="600" ${M}`)+
   `<g ${an('slideB','--dy:40px')}>${row(120,'Stepikotkas','eile &middot; Saaremaa',1,{plain:1,rar:'MR',eb:1})}</g>`+
   `<g ${an('outA')}>${row(160,'Habekakk','2 p &middot; Tartumaa',0,{plain:1,rar:'SR'})}${row(240,'Lumekakk','4 p &middot; Hiiumaa',2,{plain:1,rar:'R'})}</g>`+
   `<g ${an('slideA','--dy:-40px')}><g ${an('slideB','--dy:-40px')}>${row(200,'Mustlagle','3 p &middot; P&auml;rnumaa',3,{plain:1,rar:'R',eb:1})}</g></g>`)+mapBg()+
   pin(244,150,TEAL)+pin(300,206,TEAL)+`<g ${an('outA')}>${pin(330,120,AV[0])+pin(262,104,AV[2])}</g>`+F2(168,68,158,98)},
 {t:'Talverarid',p:'Talvel, detsembrist veebruarini, lisandub jaotis &bdquo;Talverarid&ldquo;. L&uuml;liti n&auml;itab v&otilde;i peidab need liigid.',vb:'0 20 300 280',
  d:()=>side(search()+plainRows(RL.slice(0,2))+`<rect x="0" y="140" width="200" height="34" fill="#f2f8f4"/>`+flake(20,157)+T(32,161,10.5,'Talverarid','font-weight="600"')+sw(156,149,...SWON)+
   `<g ${an('inA')}>${T(14,196,10,'Talverarid',`${B} fill="#3b5f86"`)}</g>`+
   [['Habekakk','Talvine teade',0,'SR'],['Lumekakk','Talvine teade',3,'R']].map((r,k)=>`<g ${an('popA',`animation-delay:${k*140}ms`,'ctr')}><circle cx="26" cy="${218+k*40}" r="12" fill="${AV[r[2]]}"/>${T(46,215+k*40,12,r[0],'font-weight="600"')}${pill(46,221+k*40,r[1],'#e8f0fa','#3b5f86')}</g>`).join(''))+mapBg()+
   pin(330,120,AV[0])+pin(244,150,TEAL)+[[276,180],[396,96]].map(([x,y],k)=>`<g ${an('popA',`animation-delay:${k*140}ms`,'ctr')}>${pin(x,y,'#3b5f86')}<circle cx="${x+9}" cy="${y-22}" r="7" fill="#fff" stroke="#3b5f86"/>${flake(x+9,y-22)}</g>`).join('')+F1(171,157)},
 {t:'Ligikaudne asukoht',p:'Tundliku leiu m&auml;rk on katkendjoonega ja n&auml;itab ainult ligikaudset kohta. T&auml;pse asukoha korral avab nupp &bdquo;Ava Waze\'is&ldquo; teekonna.',vb:'200 0 280 290',
  d:()=>side(search()+plainRows(RL.slice(0,4)))+mapBg()+
   `<circle cx="290" cy="140" r="26" fill="rgba(108,127,116,.14)" stroke="#6c7f74" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M290 148c-6-8-9-11-9-15a9 9 0 0 1 18 0c0 4-3 7-9 15z" fill="${AV[0]}" fill-opacity=".6" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 2"/>`+pin(410,112,AV[2])+
   panel(218,176,172,78,T(232,198,12,'Habekakk',B)+T(232,216,9.5,'Vald &middot; Tartu vald',G)+T(232,240,9.5,'ligikaudne asukoht',`${G} font-style="italic"`),an('midA'))+
   panel(296,132,172,96,T(310,154,12,'Lumekakk',B)+T(310,172,9.5,'Koht &middot; Hiiumaa',G)+`<rect x="310" y="186" width="120" height="30" rx="8" fill="#33ccff"/>${T(370,205,10.5,'Ava Waze\'is',`${B} ${M} fill="#0b2a3a"`)}`,an('inB'))+F2(290,133,410,96)},
];

/* ===== Rakendus ===== */
const app=[
 {t:'Vaheta kaarti',p:'Kaardi &uuml;laservas vahetad kaarti: Linnuliigid, Euroopa v&otilde;i Rariliin.',vb:'200 0 280 290',
  d:()=>side(`<g ${an('outA')}>${T(14,30,15,'Linnuliigid',B)}${stdRows(4)}</g>`+
   `<g ${an('midA')}>${T(14,30,15,'Euroopa',B)}${plainRows([['Siidisaba','Soome &middot; t&auml;na',1],['Habekakk','Rootsi &middot; eile',0,'SR'],['Stepikotkas','Poola &middot; 2 p',2,'MR'],['Lumekakk','Soome &middot; 3 p',3,'R']])}</g>`+
   `<g ${an('inB')}>${T(14,30,15,'Rariliin',B)}${plainRows(RL.slice(0,4))}</g>`)+mapBg()+pin(300,130,AV[0])+pin(350,90,AV[1])+
   `<g ${an('midA')}>${euMap()}${pin(350,58,AV[1])}${pin(240,120,AV[0])}</g><g ${an('inB')}>${pin(244,150,TEAL)}${pin(262,104,AV[2])}</g>`+
   `<rect x="226" y="12" width="232" height="28" rx="14" fill="#fff" stroke="#dde4df"/><g ${an('slideA','--dx:77px')}><g ${an('slideB','--dx:77px')}><rect x="229" y="15" width="74" height="22" rx="11" fill="#e4f1e8" stroke="#2d7a4b"/></g></g>`+
   T(266,30,10,'Linnuliigid',`font-weight="600" ${M}`)+T(342,30,10,'Euroopa',`font-weight="600" ${M}`)+T(419,30,10,'Rariliin',`font-weight="600" ${M}`)+F2(342,26,419,26)},
 {t:'K&otilde;ik liigid',p:'Nupp &bdquo;K&otilde;ik liigid&ldquo; avab k&otilde;ik liigid pildiruudustikuna. N&auml;htud liigid on hallid ja loendur n&auml;itab, mitu oled n&auml;inud.',vb:'205 0 270 290',
  d:()=>side(search()+stdRows())+mapBg()+chip(380,14,86,'K&otilde;ik liigid',{bg:an('colA','--c0:#fff;--c1:#e4f1e8')})+
   panel(214,46,254,244,T(228,68,13,'K&otilde;ik liigid',B)+T(454,68,9.5,'n&auml;htud 3 / 9',`${G} ${E}`)+`<rect x="228" y="76" width="226" height="5" rx="2.5" fill="#eef2ef"/><rect x="228" y="76" width="75" height="5" rx="2.5" fill="#2d7a4b"/>`+
    ['Rasvatihane','Talvike','Siidisaba','Hallr&auml;stas','Kuldnokk','Sookurg','Kiivitaja','Punarind','Laulur&auml;stas'].map((n,k)=>{const c=k%3,r=Math.floor(k/3),x=228+c*77,y=90+r*64,seen=[0,3,6].includes(k);
     return `<g ${an('popA',`animation-delay:${k*50}ms`,'ctr')}><rect x="${x}" y="${y}" width="71" height="58" rx="8" fill="#fff" stroke="#dde4df"/><rect x="${x}" y="${y}" width="71" height="38" rx="8" fill="${seen?'#cfd6d2':AV[k%5]}"/>${T(x+6,y+51,8.5,n,`font-weight="600" ${seen?'fill="#8a958f"':''}`)}${seen?`<circle cx="${x+10}" cy="${y+10}" r="7" fill="#fff"/><path d="M${x+6.5} ${y+10}l2.5 2.5 4.5-5" fill="none" stroke="#2d7a4b" stroke-width="1.6"/>`:''}</g>`}).join(''),an('popA','','ctr'))+F1(423,26)},
 {t:'Ilma v&otilde;rguta',p:'Ka ilma v&otilde;rguta n&auml;ed viimati laaditud vaatlusi ja kaarti. Uued andmed tulevad, kui v&otilde;rk on tagasi.',vb:'200 0 280 290',
  d:()=>side(search()+stdRows())+mapBg()+pin(300,130,AV[0])+pin(350,90,AV[1])+pin(260,190,AV[2])+pin(420,150,AV[3])+
   `<g ${an('popA','','ctr')}><circle cx="440" cy="40" r="20" fill="#fff" stroke="#dde4df"/><path d="M428 38a17 17 0 0 1 24 0M432 43a11 11 0 0 1 16 0" fill="none" stroke="#6c7f74" stroke-width="2" stroke-linecap="round"/><circle cx="440" cy="49" r="2" fill="#6c7f74"/><path d="M428 28l24 24" stroke="#b45309" stroke-width="2.4" stroke-linecap="round"/></g>`+
   `<g ${an('popB','','ctr')}><circle cx="440" cy="40" r="20" fill="#fff" stroke="#2d7a4b"/><path d="M428 38a17 17 0 0 1 24 0M432 43a11 11 0 0 1 16 0" fill="none" stroke="#2d7a4b" stroke-width="2" stroke-linecap="round"/><circle cx="440" cy="49" r="2" fill="#2d7a4b"/></g>`+
   `<g ${an('inB')}>${pin(330,210,AV[4])}<circle cx="330" cy="195" r="13" fill="none" stroke="#2d7a4b" stroke-width="2"/></g>`},
 {t:'Sinu asukoht',p:'Seadetes saad sisse l&uuml;litada valiku &bdquo;N&auml;ita minu asukohta&ldquo;. Siis n&auml;ed oma asukohta Linnuliigid kaardil.',vb:'0 20 340 240',
  d:()=>side(T(14,32,15,'Seaded',B)+T(14,60,10,'Kaart',`${B} ${G}`)+`<rect x="10" y="70" width="180" height="58" rx="10" fill="#fff" stroke="#dde4df"/><rect x="20" y="84" width="28" height="28" rx="7" fill="#e4f1e8"/>`+
   `<path d="M34 106s6-5 6-10a6 6 0 0 0-12 0c0 5 6 10 6 10z" fill="none" stroke="#2d7a4b" stroke-width="1.6"/>`+T(56,96,10,'N&auml;ita minu asukohta','font-weight="600"')+T(56,110,8.5,'GPS Linnuliigid (EE)',G)+T(56,121,8.5,'kaardil',G)+
   `<g transform="translate(0 0)"></g>`+sw(156,90,...SWON)+`<rect x="10" y="138" width="180" height="58" rx="10" fill="#fff" stroke="#dde4df"/><rect x="20" y="152" width="28" height="28" rx="7" fill="#e4f1e8"/>`+T(56,164,10,'Elurikkuse vaatleja nimi','font-weight="600"')+T(56,179,8.5,'Liigiinfo n&auml;itab sinu vaatlust',G))+
   mapBg()+pin(350,90,AV[1])+pin(260,190,AV[2])+`<g ${an('inA')}><circle cx="310" cy="150" r="10" fill="#2a7de1" class="an ctr" style="animation:eg-pulseL 1.6s ease-out infinite"/></g><circle cx="310" cy="150" r="7" fill="#2a7de1" stroke="#fff" stroke-width="2.5" ${an('popA','','ctr')}/>`+F1(171,98)},
];

const TOPICS=[{id:'core',n:'P&otilde;hit&otilde;ed',s:core},{id:'rand',n:'Ennustus ja r&auml;nne',s:rand},{id:'eu',n:'Euroopa',s:eu},{id:'rl',n:'Rariliin',s:rl},{id:'app',n:'Rakendus',s:app}];

const IC={
 map:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
 trend:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
 bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>'};
const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const REF=[
 ['map','Linnuliigid kaart','Otsing, liigi rida, m&auml;rgid kaardil',[
  ['Otsing','Leiab liigi eesti nime j&auml;rgi. Otsingukast on k&uuml;lgriba &uuml;laosas.'],
  ['Liigi rida','Igal liigil on oma rida: pilt, nimi ja viimane vaatlus. Nime all olev riba n&auml;itab r&auml;ndeaega ja jooksvat n&auml;dalat.'],
  ['Haruldusaste','Pildi nurgas olev t&auml;ht n&auml;itab haruldust: R on haruldane, SR v&auml;ga haruldane ja MR eriti haruldane liik.'],
  ['Nupud real','Ava Elurikkuses, GBIF, t&otilde;en&auml;osuse kaart, teavituse kell ja nool, mis avab rea.'],
  ['Avatud rida','Avatud real on nupp &bdquo;Arvuta t&otilde;en&auml;osus&ldquo;, liigiinfo, kevadine saabumine, r&auml;ndeajad ning viimase vaatluse asukoht ja andmed.'],
  ['N&auml;htud liigid','Nimele vajutades m&auml;rgid liigi n&auml;htuks. Filtrite all olev l&uuml;liti &bdquo;Peida n&auml;htud liigid&ldquo; peidab need nimekirjast ja kaardilt.'],
  ['Filtrid','L&uuml;liti &bdquo;7p&ldquo; j&auml;tab alles viimase seitsme p&auml;eva vaatlused. Nupp &bdquo;Uuenda Elurikkusest&ldquo; laadib vaatlused kohe uuesti. Viimase uuenduse aeg on kirjas samas.'],
  ['eBird EE','Lisab kaardile eBirdi vaatlused Eestist. Need on eraldi m&auml;rgiga.'],
  ['M&auml;rgid kaardil','T&auml;nased ja eilsed vaatlused on kaardil r&otilde;ngaga, vanemad on tuhmimad. V&auml;rskeimad m&auml;rgid on pealmised.'],
  ['Tundlikud liigid','Tundlike liikide puhul n&auml;idatakse ainult valda v&otilde;i leiukohta. Pesapaiku ei n&auml;idata kunagi.']]],
 ['trend','Ennustus ja r&auml;nne','T&otilde;en&auml;osus, r&auml;ndeajad, kevadr&auml;nne',[
  ['T&otilde;en&auml;osus','Kaardi nupp &bdquo;T&otilde;en&auml;osus&ldquo; avab liikide nimekirja koos t&otilde;en&auml;osusega praegusel perioodil. Iga liik on eraldi real.'],
  ['T&otilde;en&auml;osuse kaart','Sihtm&auml;rgi ikoon v&auml;rvib kaardil ruudud selle j&auml;rgi, kui t&otilde;en&auml;oliselt liiki seal praegu kohtab.'],
  ['Ennusta','Nupp &bdquo;Ennusta&ldquo; valib liigi ennustuse jaoks. See on n&auml;htav ainult siis, kui ennustus on sisse l&uuml;litatud.'],
  ['R&auml;ndeajad','Kevad- ja s&uuml;gisr&auml;nde aken n&auml;dalate kaupa: algus, tipp ja l&otilde;pp. Hall silt &bdquo;hinnang&ldquo; t&auml;hendab, et aeg on hinnanguline.'],
  ['Kevadr&auml;nne','Paneel n&auml;itab sel kevadel saabunud liike ja nende esimest vaatlust Elurikkuses.'],
  ['Oodatavad r&auml;ndajad','Kaardi avamisel n&auml;ed selle n&auml;dala oodatavaid r&auml;ndajaid. Akna saab t&auml;naseks sulgeda v&otilde;i &uuml;ksiku liigi peita.'],
  ['Tuulekaart','Tuulekaart n&auml;itab tuule suunda ja tugevust. P&auml;rituul soodustab r&auml;nnet.']]],
 ['globe','Euroopa','Riigid, m&auml;rgised, allikad',[
  ['Riigid','Riigi nupud j&auml;tavad alles &uuml;he riigi vaatlused. &bdquo;K&otilde;ik&ldquo; n&auml;itab k&otilde;iki riike.'],
  ['M&auml;rgised','&bdquo;Riigiti&ldquo; paneb liigile m&auml;rgi igasse riiki, &bdquo;Uusim riik&ldquo; ainult sinna, kus teda viimati n&auml;hti.'],
  ['Filtrid','L&uuml;litid &bdquo;Ainult viimased 7 p&auml;eva&ldquo;, &bdquo;Ainult haruldased&ldquo; ja &bdquo;Peida n&auml;htud liigid&ldquo; kitsendavad nimekirja ja kaarti.'],
  ['Liigi kaart','Riik, koht, vaatluste arv ja kas liik on r&auml;ndel. Nupp &bdquo;Ava eBirdis&ldquo; avab vaatluse eBirdis, teine nupp kopeerib koordinaadid.'],
  ['Allikad','eBird, Tarsiger ja LOFK. Sama vaatlus mitmest allikast on &uuml;ks m&auml;rk. Asukohata vaatlused on ainult nimekirjas.'],
  ['Ligikaudne asukoht','Katkendjoonega m&auml;rk t&auml;hendab, et asukoht on teada ainult piirkonna t&auml;psusega.'],
  ['Mitu liiki &uuml;hes kohas','Numbriga m&auml;rk avaneb vajutades ringina, nii n&auml;ed iga liiki eraldi.'],
  ['GPS-saatjaga linnud','L&uuml;liti n&auml;itab saatjaga lindude viimast asukohta. Tundlike liikide t&auml;pset asukohta ei n&auml;idata.']]],
 ['star','Rariliin','Haruldused, allikas, talverarid',[
  ['Haruldused','Eesti haruldaste liikide v&auml;rskeimad vaatlused Elurikkusest ja eBirdist. Haruldusaste on pildi nurgas: R, SR v&otilde;i MR.'],
  ['Viimased vaatlused','Kaardi avamisel n&auml;ed viimase n&auml;dala leide. Nupp &bdquo;&Auml;ra t&auml;na teavitust rohkem kuva&ldquo; peidab teate t&auml;naseks.'],
  ['Allikas','Valik &bdquo;Allikas&ldquo; n&auml;itab k&otilde;iki vaatlusi v&otilde;i ainult Elurikkuse v&otilde;i eBirdi omi.'],
  ['J&auml;rjestus','&bdquo;Uusim enne&ldquo; paneb v&auml;rskeimad vaatlused ette, &bdquo;T&auml;hestikuline&ldquo; sorteerib nime j&auml;rgi.'],
  ['Talverarid','Detsembrist veebruarini lisandub jaotis &bdquo;Talverarid&ldquo;. L&uuml;liti n&auml;itab v&otilde;i peidab need liigid.'],
  ['Liigi kaart','Koht, vaatleja, k&auml;itumine ja isendite arv. T&auml;pse asukoha korral avab nupp &bdquo;Ava Waze\'is&ldquo; teekonna.'],
  ['Ligikaudne asukoht','Tundliku leiu m&auml;rk on katkendjoonega ja Waze\'i nuppu pole.']]],
 ['bell','Rakendus ja seaded','Kaardi valik, teavitused, v&otilde;rguta kasutus',[
  ['Kaardi valik','Kaartide vahel liigud kaardi &uuml;laservas olevate nuppudega.'],
  ['K&otilde;ik liigid','Kaardi nupp &bdquo;K&otilde;ik liigid&ldquo; avab k&otilde;ik liigid pildiruudustikuna. N&auml;htud liigid on hallid.'],
  ['Teavitused','Kell liigi real l&uuml;litab teavituse sisse. Teade tuleb, kui liiki on n&auml;htud uuel p&auml;eval, ka siis, kui rakendus on suletud.'],
  ['Brauseri luba','Esimesel korral k&uuml;sib brauser luba. Teavituste olekut n&auml;ed seadetes.'],
  ['V&otilde;rguta kasutus','Ilma v&otilde;rguta n&auml;itab rakendus viimati laaditud andmeid ja kaarti.'],
  ['Seaded','L&uuml;liti &bdquo;N&auml;ita minu asukohta&ldquo; lisab sinu asukoha kaardile. Elurikkuse vaatleja nimi lisab liigiinfosse sinu viimase vaatluse.']]],
];



const WHY=[
 ['Eesti andmed &uuml;hes kohas','Elurikkus, eBird ja ennustus &uuml;hel kaardil. Ei pea mitme lehe vahel h&uuml;ppama.'],
 ['Iga liik eraldi','Igal liigil on oma rida, t&otilde;en&auml;osus ja r&auml;ndeajad. Koondnumbrid ei peida midagi &auml;ra.'],
 ['Tundlikud liigid on kaitstud','Pesapaiku ei n&auml;idata. Tundlike liikide asukoht on ainult valla v&otilde;i leiukoha t&auml;psusega.'],
];
const whyIll=[
 `<svg class="ill" viewBox="0 0 240 110"><rect width="240" height="110" fill="#e3ebe5"/><path d="M0 80c40-10 60 15 110 5s70-30 130-10v35H0z" fill="#c4d8e3"/>${pin(70,60,'#3f6f5a')}${pin(120,48,TEAL)}${pin(170,66,'#3f6f5a')}<rect x="150" y="10" width="78" height="20" rx="10" fill="#fff"/><text x="189" y="24" font-size="10" font-weight="600" text-anchor="middle" fill="#222a26" font-family="system-ui">Elurikkus + eBird</text></svg>`,
 `<svg class="ill" viewBox="0 0 240 110"><rect width="240" height="110" fill="#f2f8f4"/>${[0,1,2].map(k=>`<circle cx="26" cy="${24+k*31}" r="10" fill="${AV[k]}"/><rect x="44" y="${18+k*31}" width="${[70,58,82][k]}" height="7" rx="3.5" fill="#4a5852"/><rect x="44" y="${29+k*31}" width="40" height="5" rx="2.5" fill="#9aa9a0"/><rect x="150" y="${18+k*31}" width="72" height="12" rx="6" fill="#dde4df"/><rect x="150" y="${18+k*31}" width="${[56,30,44][k]}" height="12" rx="6" fill="#2d7a4b"/>`).join('')}</svg>`,
 `<svg class="ill" viewBox="0 0 240 110"><rect width="240" height="110" fill="#e3ebe5"/><path d="M60 20l50 -6 40 20 30 40-40 25-70-5-20-40z" fill="#cfe3d5" stroke="#2d7a4b" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M120 34l22 8v13c0 13-9 21-22 25-13-4-22-12-22-25V42z" fill="#2d7a4b"/><path d="M111 57l6 6 12-13" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`];


  /* decode every data string once (the file stores Estonian as entities) */
  TOPICS.forEach(function(t){ t.n = dec(t.n); t.s.forEach(function(s){ s.t = dec(s.t); s.p = dec(s.p); }); });
  REF.forEach(function(r){ r[1] = dec(r[1]); r[2] = dec(r[2]); r[3].forEach(function(it){ it[0] = dec(it[0]); it[1] = dec(it[1]); }); });
  WHY.forEach(function(w){ w[0] = dec(w[0]); w[1] = dec(w[1]); });

  var EMAIL = 'estbirds@gmail.com', INSTAGRAM = 'estbirds';
  var REF_OPEN = { core: 0, rand: 1, eu: 2, rl: 3, app: 4 };
  var ICO_MAIL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
  var ICO_IG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>';

  function shell(){
    return '<div class="ebg" role="dialog" aria-modal="true" aria-labelledby="ebgTitle" tabindex="-1">' +
      '<div class="ebg-head"><img class="ebg-logo" src="/icons/estbirds-96.png" alt="" width="44" height="44">' +
      '<div><h2 id="ebgTitle">EstBirds &mdash; juhend</h2><p>P&otilde;hit&otilde;ed saad selgeks minutiga. Allpool on kirjas k&otilde;ik funktsioonid.</p></div>' +
      '<button type="button" class="ebg-x" aria-label="Sulge">&times;</button></div>' +
      '<div class="ebg-tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="true" data-t="guide">Juhend</button>' +
      '<button type="button" role="tab" aria-selected="false" data-t="why">Miks EstBirds</button>' +
      '<button type="button" role="tab" aria-selected="false" data-t="contact">Kontakt</button></div>' +
      '<div class="ebg-scroll">' +
      '<div class="ebg-body" data-panel="guide">' +
        '<section class="tour" aria-label="Kiire ringk&auml;ik">' +
          '<div class="topics" role="tablist" aria-label="Teema"></div>' +
          '<div class="track" tabindex="0"></div>' +
          '<div class="tnav"><div class="dots"></div><button class="tbtn ebg-prev" type="button">Tagasi</button><button class="tbtn pri ebg-next" type="button">Edasi</button></div>' +
        '</section>' +
        '<section class="ref" aria-labelledby="ebgRefT">' +
          '<div class="refhead"><h3 id="ebgRefT">K&otilde;ik funktsioonid</h3>' +
          '<label class="srch"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>' +
          '<input class="ebg-q" type="search" placeholder="Otsi juhendist&hellip;" aria-label="Otsi juhendist" autocomplete="off"></label></div>' +
          '<div class="accs"></div>' +
        '</section>' +
      '</div>' +
      '<div class="ebg-body" data-panel="why" hidden><div class="why"></div></div>' +
      '<div class="ebg-body" data-panel="contact" hidden><div class="contact">' +
        '<div class="ccard"><h4>Kirjuta Kristianile</h4><p>Tagasiside, koost&ouml;&ouml;pakkumine v&otilde;i lihtsalt tervitus &ndash; k&otilde;ige kiiremini j&otilde;uab kohale e-kiri. Loen iga kirja l&auml;bi.</p>' +
        '<div class="btns"><a href="mailto:' + EMAIL + '">Saada e-kiri</a><a class="sec" href="https://www.instagram.com/' + INSTAGRAM + '/" target="_blank" rel="noopener">Ava Instagram</a></div></div>' +
        '<div class="clist">' +
        '<a class="cl" href="mailto:' + EMAIL + '"><i>' + ICO_MAIL + '</i><div><strong>E-post</strong><small>' + EMAIL + '</small></div></a>' +
        '<a class="cl" href="https://www.instagram.com/' + INSTAGRAM + '/" target="_blank" rel="noopener"><i>' + ICO_IG + '</i><div><strong>Instagram</strong><small>@' + INSTAGRAM + '</small></div></a>' +
        '<div class="best"><b>Kirjuta julgelt:</b> ideed, vead ja meediap&auml;ringud.</div>' +
        '</div></div></div>' +
      '</div></div>';
  }

  var root = null, lastFocus = null, opener = null, topic = TOPICS[0], slides = [], cur = -1, narrow = false, openRef = 0;
  var q = function(sel){ return root.querySelector(sel); };

  function setTopic(id, atEnd){
    topic = TOPICS.filter(function(t){ return t.id === id; })[0] || TOPICS[0];
    var tops = q('.topics'), track = q('.track'), dots = q('.dots'), S = topic.s;
    Array.prototype.forEach.call(tops.children, function(b){ b.setAttribute('aria-selected', b.getAttribute('data-id') === topic.id ? 'true' : 'false'); });
    var sel = tops.querySelector('[aria-selected=true]'); if (sel && sel.scrollIntoView) { try { sel.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    track.innerHTML = S.map(function(s, i){
      return '<div class="slide" role="group" aria-roledescription="samm" aria-label="' + (i + 1) + '/' + S.length + '"><div class="stage"><div class="sv"></div><div class="loop"><i></i></div></div>' +
        '<div class="stext"><span class="n">' + esc(topic.n) + ' &middot; samm ' + (i + 1) + '/' + S.length + '</span><h3>' + esc(s.t) + '</h3><p>' + esc(s.p) + '</p></div></div>';
    }).join('');
    dots.innerHTML = S.map(function(s){ return '<button type="button" aria-label="' + esc(s.t) + '"><i></i></button>'; }).join('');
    slides = Array.prototype.slice.call(track.children); cur = -1; track.scrollLeft = 0;
    show(atEnd ? S.length - 1 : 0, atEnd);
  }
  function show(i, scroll, force){
    var S = topic.s, track = q('.track');
    i = Math.max(0, Math.min(S.length - 1, i));
    if (i !== cur || force){
      narrow = track.clientWidth < 520;
      slides.forEach(function(sl, k){
        var sv = sl.querySelector('.sv');
        sv.innerHTML = k === i ? '<svg class="scene" viewBox="' + (narrow ? S[k].vb : '0 0 480 300') + '" style="--still:' + (S[k].still || '-3.9s') + '" role="img" aria-label="' + esc(S[k].t) + '">' + S[k].d() + '</svg>' : '';
        var l = sl.querySelector('.loop i'); l.style.animation = 'none'; void l.offsetWidth; l.style.animation = '';
      });
      cur = i;
    }
    Array.prototype.forEach.call(q('.dots').children, function(d, k){ d.setAttribute('aria-current', k === i ? 'true' : 'false'); });
    var ti = TOPICS.indexOf(topic), nt = TOPICS[ti + 1], last = i === S.length - 1;
    q('.ebg-prev').disabled = (i === 0 && ti === 0);
    q('.ebg-next').innerHTML = last ? (nt ? 'J&auml;rgmine teema: ' + esc(nt.n) : 'K&otilde;ik funktsioonid') : 'Edasi';
    if (scroll && slides[i]) { try { track.scrollTo({ left: slides[i].offsetLeft, behavior: 'smooth' }); } catch (e) { track.scrollLeft = slides[i].offsetLeft; } }
  }

  var norm = function(s){ return String(s).toLocaleLowerCase('et'); };
  function hl(t, qq){ var s = esc(t); if (!qq) return s; var i = norm(t).indexOf(qq); return i < 0 ? s : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + qq.length)) + '</mark>' + esc(t.slice(i + qq.length)); }
  function drawRef(){
    var qq = norm(q('.ebg-q').value.trim()), any = 0;
    var html = REF.map(function(r, k){
      var hit = r[3].filter(function(it){ return !qq || norm(it[0] + ' ' + it[1]).indexOf(qq) >= 0; });
      if (!hit.length) return ''; any++;
      return '<details class="acc"' + (qq || k === openRef ? ' open' : '') + '><summary><span class="ic">' + icon(r[0]) + '</span><span><strong>' + esc(r[1]) + '</strong><small>' + esc(r[2]) + '</small></span><span class="cnt">' + hit.length + '</span>' +
        '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><dl>' +
        hit.map(function(it){ return '<div class="it"><dt>' + hl(it[0], qq) + '</dt><dd>' + hl(it[1], qq) + '</dd></div>'; }).join('') + '</dl></details>';
    }).join('');
    q('.accs').innerHTML = any ? html : '<p class="empty">Midagi ei leitud. Proovi m&otilde;nda teist s&otilde;na.</p>';
  }

  function build(){
    if (root) return root;
    if (!document.getElementById('ebGuideCss')){ var st = document.createElement('style'); st.id = 'ebGuideCss'; st.textContent = CSS; document.head.appendChild(st); }
    root = document.createElement('div');
    root.id = 'ebGuide';
    root.className = 'hidden-in-export';
    root.innerHTML = shell();
    document.body.appendChild(root);
    q('.topics').innerHTML = TOPICS.map(function(t){ return '<button type="button" role="tab" data-id="' + t.id + '">' + esc(t.n) + '<small>' + t.s.length + '</small></button>'; }).join('');
    q('.why').innerHTML = WHY.map(function(w, i){ return '<article>' + whyIll[i] + '<h4>' + esc(w[0]) + '</h4><p>' + esc(w[1]) + '</p></article>'; }).join('');
    root.addEventListener('click', function(e){
      var t = e.target;
      if (t === root || (t.closest && t.closest('.ebg-x'))) { close(); return; }
      var tab = t.closest && t.closest('.ebg-tabs [role="tab"]');
      if (tab){
        Array.prototype.forEach.call(root.querySelectorAll('.ebg-tabs [role="tab"]'), function(b){ b.setAttribute('aria-selected', b === tab ? 'true' : 'false'); });
        Array.prototype.forEach.call(root.querySelectorAll('[data-panel]'), function(p){ p.hidden = p.getAttribute('data-panel') !== tab.getAttribute('data-t'); });
        return;
      }
      var tp = t.closest && t.closest('.topics button'); if (tp) { setTopic(tp.getAttribute('data-id')); return; }
      var dt = t.closest && t.closest('.dots button'); if (dt) { show(Array.prototype.indexOf.call(q('.dots').children, dt), true); return; }
      if (t.closest && t.closest('.ebg-prev')){ if (cur === 0){ var pt = TOPICS[TOPICS.indexOf(topic) - 1]; if (pt) setTopic(pt.id, true); } else show(cur - 1, true); return; }
      if (t.closest && t.closest('.ebg-next')){ if (cur === topic.s.length - 1){ var nt = TOPICS[TOPICS.indexOf(topic) + 1]; if (nt) setTopic(nt.id); else { var r = q('.ref'); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: 'smooth' }); } } else show(cur + 1, true); return; }
    });
    var track = q('.track'), stt = null;
    track.addEventListener('keydown', function(e){ if (e.key === 'ArrowRight'){ e.preventDefault(); show(cur + 1, true); } if (e.key === 'ArrowLeft'){ e.preventDefault(); show(cur - 1, true); } });
    track.addEventListener('scroll', function(){ clearTimeout(stt); stt = setTimeout(function(){ if (track.clientWidth) show(Math.round(track.scrollLeft / track.clientWidth)); }, 90); });
    q('.ebg-q').addEventListener('input', drawRef);
    if (window.ResizeObserver){ var lastN = null; new ResizeObserver(function(){ if (!track.clientWidth) return; var n = track.clientWidth < 520; if (lastN !== null && n !== lastN && cur >= 0) show(cur, true, true); lastN = n; }).observe(track); }
    return root;
  }

  function isClassic(){ return !!(window.__sbIsClassic && window.__sbIsClassic()); }
  function onKey(e){ if (e.key === 'Escape' || e.key === 'Esc'){ e.preventDefault(); close(); } }
  function open(tp, btn){
    if (isClassic()) return;
    build();
    lastFocus = document.activeElement; opener = btn || null;
    root.classList.add('open');
    if (opener) opener.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', onKey);
    openRef = REF_OPEN[tp] != null ? REF_OPEN[tp] : 0;
    q('.ebg-q').value = '';
    drawRef();
    setTopic(tp || 'core');
    var d = q('.ebg'); if (d) { try { d.focus({ preventScroll: true }); } catch (e) { d.focus(); } }
  }
  function close(){
    if (!root || !root.classList.contains('open')) return;
    root.classList.remove('open');
    if (opener) opener.setAttribute('aria-expanded', 'false');
    q('.track .sv') && Array.prototype.forEach.call(root.querySelectorAll('.track .sv'), function(sv){ sv.innerHTML = ''; });
    cur = -1;
    document.removeEventListener('keydown', onKey);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
  }
  function isOpen(){ return !!(root && root.classList.contains('open')); }
  window.EBGuide = { open: open, close: close, isOpen: isOpen };

  function wire(){
    Array.prototype.forEach.call(document.querySelectorAll('[data-eb-guide]'), function(b){
      if (b.__ebgWired) return; b.__ebgWired = true;
      b.addEventListener('click', function(e){ e.preventDefault(); open(b.getAttribute('data-eb-guide'), b); });
    });
  }
  wire();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  window.addEventListener('storage', function(ev){ if ((!ev || ev.key === 'estbirding.sidebarUi' || ev.key === null) && isClassic()) close(); });
})();
