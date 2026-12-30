/* public/maps/shared/eb-guide.js - P207 EstBirds juhend (help guide), shared by the maps (Linnuliigid, Euroopa, Rariliin)
   and the Ulevaade, Uudised and Uritused tabs (P207c).
   Swipeable tour (12 topics, looping SVG/CSS animations) + searchable feature reference + Miks EstBirds + Kontakt.
   Standalone: needs no map closures (uses window.getDisplayAvatar when the map has one).
   Scenes draw real OpenStreetMap tiles and real species avatars (bird-avatars bucket); the sightings are examples. Built lazily on first open and appended to <body> as #ebGuide.
   API: window.EBGuide.open(topic, opener) / close() / isOpen() / setPremium(bool).
   topic: 'core' | 'rand' | 'eu' | 'rl' | 'ulevaade' | 'uudised' | 'leiud' | 'uritused' | 'pesa' | 'ideed' | 'app'.
   Premium-only topics, steps and reference items carry a lock + "Premium" tag; setPremium(true) hides the tags.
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
'#ebGuide .topics button .lk{display:inline-flex;opacity:.7;margin-left:-2px}',
'#ebGuide .pr{display:inline-flex;align-items:center;gap:3px;margin-left:6px;padding:1px 7px 1px 5px;border-radius:99px;background:#eef2ef;color:#4a5852;font:700 11px/1.5 system-ui,sans-serif;font-style:normal;letter-spacing:0;text-transform:none;vertical-align:1px}',
'#ebGuide.is-prem .pr,#ebGuide.is-prem .topics .lk{display:none}',
'#ebGuide .topics button[aria-selected=true] small{background:rgba(255,255,255,.2);color:#fff}',
'#ebGuide .track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:16px;border:1px solid var(--g-line);background:var(--g-bg2)}',
'#ebGuide .track::-webkit-scrollbar{display:none}',
'#ebGuide .slide{flex:0 0 100%;scroll-snap-align:start;display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:stretch}',
'#ebGuide .stage{padding:18px;display:flex;flex-direction:column;justify-content:center}',
'#ebGuide .stage svg{width:100%;height:auto;display:block;border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,.06),0 8px 24px rgba(31,90,54,.10);background:#fff}',
'#ebGuide .loop{height:3px;border-radius:3px;background:var(--g-line);margin-top:10px;overflow:hidden}',
'#ebGuide .loop i{display:block;height:100%;width:100%;background:var(--g-pri);transform-origin:left;animation:eg-loop 6s linear infinite}',
'#ebGuide .loop.two i{animation-duration:12s}',
'#ebGuide .scene .cam{animation:eg-cam 12s ease-in-out infinite}',
'@keyframes eg-cam{0%,45%{transform:translateX(0)}51%,95%{transform:translateX(-200px)}100%{transform:translateX(0)}}',
'@keyframes eg-loop{from{transform:scaleX(0)}to{transform:scaleX(1)}}',
'#ebGuide .stext{padding:26px 26px 22px 8px;display:flex;flex-direction:column;justify-content:center;gap:8px}',
'#ebGuide .stext .n{font-size:13px;font-weight:600;color:var(--g-pri)}',
'#ebGuide .stext h3{margin:0;font-size:26px;line-height:1.1;letter-spacing:-.015em;color:#222a26}',
'#ebGuide .stext p{margin:0;color:var(--g-ink2);font-size:15.5px;max-width:36ch}',
'#ebGuide .tnav{display:flex;align-items:center;gap:10px}',
'#ebGuide .dots{display:flex;gap:4px;flex:1;min-width:0;flex-wrap:wrap}',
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
/* P207c: phone nav = dots row on top, buttons below (a long next-topic label squeezed the dots into one column) */
'#ebGuide .tnav{flex-wrap:wrap;gap:8px}#ebGuide .dots{flex:1 0 100%;justify-content:center;flex-wrap:nowrap}#ebGuide .dots button{height:28px}',
/* P207h: on a phone the step nav stays pinned above the app tab bar, so Edasi is always one tap away */
'#ebGuide .tnav{position:sticky;bottom:6px;z-index:3;background:rgba(255,255,255,.97);border:1px solid #dde4df;border-radius:16px;padding:2px 6px 6px;box-shadow:0 6px 18px rgba(31,90,54,.14);gap:2px 6px}#ebGuide .dots button{height:20px}',
/* P207h: tighter phone header and step text, so picture + text + nav fit one screen */
'#ebGuide .ebg-head{padding:12px 16px 0}#ebGuide .ebg-head p{display:none}#ebGuide .ebg-tabs{margin-top:8px}#ebGuide .ebg-tabs button{padding:8px 4px 10px}#ebGuide .ebg-body{padding-top:10px}',
'#ebGuide .stage svg{width:min(100%,calc(40vh * var(--ar,1.6)));margin:0 auto}#ebGuide .stage{padding:8px 8px 0}#ebGuide .loop{margin-top:6px}#ebGuide .stext{padding:10px 12px 12px;gap:4px}#ebGuide .stext h3{font-size:19px}',
'#ebGuide .tnav .tbtn{flex:1 1 0;min-width:0;height:auto;min-height:42px;padding:6px 12px;line-height:1.2}#ebGuide .tnav .ebg-prev{flex:0 0 auto}',
'#ebGuide .acc dl{grid-template-columns:1fr}#ebGuide .srch{flex:1 1 100%}#ebGuide .acc summary .cnt{display:none}',
'#ebGuide .why,#ebGuide .contact{grid-template-columns:1fr}',
'}',
'@media (max-width:900px){',
'#ebGuide.open{padding:0;top:var(--appHeader,0px);bottom:0;align-items:stretch;background:#fff}',
/* P207c: run to the screen bottom, keep the last content clear of the floating app tab bar */
'#ebGuide .ebg-scroll{padding-bottom:var(--appBottomNav,0px)}',
'#ebGuide .ebg{width:100%;border-radius:0;max-height:none;box-shadow:none}',
'}',
'@media (prefers-reduced-motion:reduce){#ebGuide .scene *{animation-play-state:paused!important;animation-delay:var(--still,-3.9s)!important}#ebGuide .loop i{animation:none}#ebGuide *{transition:none!important}}',
"#ebGuide .scene text{font-family:system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif}\n#ebGuide .scene .an{animation-duration:6s;animation-iteration-count:infinite;animation-timing-function:ease-in-out;transform-box:fill-box}\n#ebGuide .fing{animation-name:var(--fk)}\n#ebGuide .tap{transform-origin:center;opacity:0}\n@keyframes eg-s1cover{0%,12%{transform:translateX(0)}40%,92%{transform:translateX(60px)}100%{transform:translateX(0)}}\n@keyframes eg-s1out{0%,42%{opacity:1}52%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-s1up{0%,48%{transform:translateY(0)}58%,92%{transform:translateY(-40px)}100%{transform:translateY(0)}}\n@keyframes eg-s1pin{0%,48%{opacity:.25}58%,92%{opacity:1}100%{opacity:.25}}\n@keyframes eg-s1fing{0%,8%{transform:translate(150px,120px);opacity:0}14%{transform:translate(70px,36px);opacity:1}40%{transform:translate(70px,36px);opacity:1}48%,100%{transform:translate(70px,36px);opacity:0}}\n@keyframes eg-tapA{0%,22%{opacity:0;transform:scale(.3)}25%{opacity:.7}33%,100%{opacity:0;transform:scale(1.6)}}\n@keyframes eg-tapB{0%,52%{opacity:0;transform:scale(.3)}55%{opacity:.7}63%,100%{opacity:0;transform:scale(1.6)}}\n@keyframes eg-s2fing{0%,6%{transform:translate(120px,200px);opacity:0}18%,26%{transform:translate(184px,73px);opacity:1}34%,100%{transform:translate(184px,73px);opacity:0}}\n@keyframes eg-s2open{0%,26%{transform:scaleY(0);opacity:0}36%,90%{transform:scaleY(1);opacity:1}97%,100%{transform:scaleY(0);opacity:0}}\n@keyframes eg-s2down{0%,26%{transform:translateY(0)}36%,90%{transform:translateY(96px)}97%,100%{transform:translateY(0)}}\n@keyframes eg-s2chev{0%,26%{transform:rotate(0)}34%,90%{transform:rotate(180deg)}97%,100%{transform:rotate(0)}}\n@keyframes eg-s2now{0%,40%{opacity:0}48%,90%{opacity:1}97%{opacity:0}}\n@keyframes eg-s3fing{0%,6%{transform:translate(150px,220px);opacity:0}16%,26%{transform:translate(78px,72px);opacity:1}32%,42%{transform:translate(78px,72px);opacity:0}44%{transform:translate(170px,258px);opacity:0}50%,56%{transform:translate(170px,258px);opacity:1}64%,100%{transform:translate(170px,258px);opacity:0}}\n@keyframes eg-s3strike{0%,26%{stroke-dashoffset:64}34%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:64}}\n@keyframes eg-s3grey{0%,26%{fill:#222a26}34%,92%{fill:#9aa9a0}100%{fill:#222a26}}\n@keyframes eg-s3knob{0%,54%{transform:translateX(0)}60%,92%{transform:translateX(14px)}100%{transform:translateX(0)}}\n@keyframes eg-s3sw{0%,54%{fill:#dde4df}60%,92%{fill:#2d7a4b}100%{fill:#dde4df}}\n@keyframes eg-s3hide{0%,60%{opacity:1}68%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-s3up{0%,62%{transform:translateY(0)}72%,92%{transform:translateY(-40px)}100%{transform:translateY(0)}}\n@keyframes eg-s4fing{0%,6%{transform:translate(120px,220px);opacity:0}16%,24%{transform:translate(151px,73px);opacity:1}32%,100%{transform:translate(151px,73px);opacity:0}}\n@keyframes eg-s4btn{0%,24%{fill:#fff}28%,92%{fill:#e4f1e8}100%{fill:#fff}}\n@keyframes eg-s4cell{0%,28%{opacity:0;transform:scale(.6)}40%,90%{opacity:1;transform:scale(1)}98%,100%{opacity:0}}\n@keyframes eg-s4leg{0%,40%{opacity:0}50%,90%{opacity:1}98%{opacity:0}}\n@keyframes eg-s5fing{0%,6%{transform:translate(300px,200px);opacity:0}14%,22%{transform:translate(424px,26px);opacity:1}30%{transform:translate(424px,26px);opacity:0}40%{transform:translate(262px,26px);opacity:0}48%,56%{transform:translate(262px,26px);opacity:1}62%,100%{transform:translate(262px,26px);opacity:0}}\n@keyframes eg-s5ebtn{0%,22%{fill:#fff}26%,92%{fill:#00897b}100%{fill:#fff}}\n@keyframes eg-s5etx{0%,22%{fill:#222a26}26%,92%{fill:#fff}100%{fill:#222a26}}\n@keyframes eg-s5wbtn{0%,54%{fill:#fff}58%,92%{fill:#2d7a4b}100%{fill:#fff}}\n@keyframes eg-s5wtx{0%,54%{fill:#222a26}58%,92%{fill:#fff}100%{fill:#222a26}}\n@keyframes eg-s5pin{0%,26%{opacity:0;transform:translateY(-14px)}34%,92%{opacity:1;transform:translateY(0)}100%{opacity:0}}\n@keyframes eg-s5wind{0%,56%{opacity:0;stroke-dashoffset:60}62%{opacity:.9}92%{opacity:.9;stroke-dashoffset:-60}100%{opacity:0}}\n@keyframes eg-s6fing{0%,6%{transform:translate(120px,200px);opacity:0}16%,24%{transform:translate(171px,72px);opacity:1}32%,100%{transform:translate(171px,72px);opacity:0}}\n@keyframes eg-s6ring{0%,25%{transform:rotate(0)}28%{transform:rotate(18deg)}31%{transform:rotate(-16deg)}34%{transform:rotate(12deg)}37%{transform:rotate(-8deg)}40%,100%{transform:rotate(0)}}\n@keyframes eg-s6on{0%,25%{fill:#fff;stroke:#6c7f74}28%,92%{fill:#e4f1e8;stroke:#2d7a4b}100%{fill:#fff;stroke:#6c7f74}}\n@keyframes eg-s6toast{0%,50%{transform:translateY(-80px);opacity:0}58%,88%{transform:translateY(0);opacity:1}96%,100%{transform:translateY(-80px);opacity:0}}\n@keyframes eg-s6pulse{0%,58%{opacity:0;transform:scale(.4)}64%{opacity:.8}80%,100%{opacity:0;transform:scale(2.4)}}\n@keyframes eg-inA{0%,24%{opacity:0}30%,92%{opacity:1}100%{opacity:0}}\n@keyframes eg-inB{0%,54%{opacity:0}60%,92%{opacity:1}100%{opacity:0}}\n@keyframes eg-inC{0%,72%{opacity:0}78%,92%{opacity:1}100%{opacity:0}}\n@keyframes eg-outA{0%,26%{opacity:1}32%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-outB{0%,56%{opacity:1}62%,92%{opacity:0}100%{opacity:1}}\n@keyframes eg-midA{0%,26%{opacity:0}32%,50%{opacity:1}55%,100%{opacity:0}}\n@keyframes eg-popA{0%,26%{opacity:0;transform:scale(.4)}34%,92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}\n@keyframes eg-popB{0%,56%{opacity:0;transform:scale(.4)}64%,92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}\n@keyframes eg-slideA{0%,26%{transform:translate(0,0)}34%,92%{transform:translate(var(--dx,0px),var(--dy,0px))}100%{transform:translate(0,0)}}\n@keyframes eg-slideB{0%,56%{transform:translate(0,0)}64%,92%{transform:translate(var(--dx,0px),var(--dy,0px))}100%{transform:translate(0,0)}}\n@keyframes eg-colA{0%,24%{fill:var(--c0)}28%,92%{fill:var(--c1)}100%{fill:var(--c0)}}\n@keyframes eg-colB{0%,54%{fill:var(--c0)}58%,92%{fill:var(--c1)}100%{fill:var(--c0)}}\n@keyframes eg-growA{0%,20%{transform:scaleY(0)}36%,92%{transform:scaleY(1)}100%{transform:scaleY(0)}}\n@keyframes eg-pulseL{0%{opacity:.7;transform:scale(.5)}70%,100%{opacity:0;transform:scale(2.6)}}\n@keyframes eg-windA{0%,26%{opacity:0;stroke-dashoffset:60}32%{opacity:.9}92%{opacity:.9;stroke-dashoffset:-60}100%{opacity:0}}\n@keyframes eg-f1{0%,6%{transform:translate(var(--x0),var(--y0));opacity:0}16%,24%{transform:translate(var(--x),var(--y));opacity:1}32%,100%{transform:translate(var(--x),var(--y));opacity:0}}\n@keyframes eg-f2{0%,6%{transform:translate(var(--x0),var(--y0));opacity:0}14%,24%{transform:translate(var(--x),var(--y));opacity:1}30%{transform:translate(var(--x),var(--y));opacity:0}40%{transform:translate(var(--x2),var(--y2));opacity:0}46%,54%{transform:translate(var(--x2),var(--y2));opacity:1}62%,100%{transform:translate(var(--x2),var(--y2));opacity:0}}\n@keyframes eg-tapAB{0%,22%{opacity:0;transform:scale(.3)}25%{opacity:.7}33%{opacity:0;transform:scale(1.6)}52%{opacity:0;transform:scale(.3)}55%{opacity:.7}63%,100%{opacity:0;transform:scale(1.6)}}\n#ebGuide .ctr{transform-origin:center}\n#ebGuide .bot{transform-origin:bottom}\n@keyframes eg-s5wnd{0%,56%{opacity:0;transform:scale(.6)}62%,92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}\n@keyframes eg-predTx{0%,24%{color:#534AB7}28%,92%{color:#fff}100%{color:#534AB7}}",
''].join('\n');

  var dec = (function(){ var t = null; return function(s){ if (s == null) return ''; s = String(s); if (s.indexOf('&') < 0) return s; t = t || document.createElement('textarea'); t.innerHTML = s; return t.value; }; })();
  var esc = function(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };

/* ---------- scenes: viewBox 480x300, sidebar 0-200, map 200-480. Real OSM map tiles (same tile server as the maps)
   and real species avatars from the bird-avatars bucket; the sightings themselves are examples, not live data. ---------- */
const TEAL='#00897b';
const AVB='https://rfjhrosxbaihyrnbmmbl.supabase.co/storage/v1/object/public/bird-avatars/linnuliigid/';
const slug=n=>dec(n).toLowerCase().replace(/\u00f5/g,'o').replace(/\u00e4/g,'a').replace(/\u00f6/g,'o').replace(/\u00fc/g,'u').replace(/\u0161/g,'s').replace(/\u017e/g,'z').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const avUrl=n=>{try{if(typeof window.getDisplayAvatar==='function'){const u=String(window.getDisplayAvatar(dec(n))||'');if(u&&!/placeholder/i.test(u))return u;}}catch(e){}return AVB+slug(n)+'.webp';};
/* avatar disc; clip-path egAv is defined in every scene's <defs> */
const AVC=(cx,cy,r,n,o={})=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#dde4df"/><image href="${esc(avUrl(n))}" x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#egAv)"${o.grey?' style="filter:grayscale(1);opacity:.55"':''}/>${o.ring?`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${o.ring}" stroke-width="${o.rw||2.5}"/>`:''}`;
const DEFS=`<defs><linearGradient id="egFad" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="#0f1b15" stop-opacity="0"/><stop offset=".85" stop-color="#0f1b15" stop-opacity=".93"/></linearGradient><clipPath id="egAv" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath><clipPath id="egTile" clipPathUnits="objectBoundingBox"><rect width="1" height="1" rx=".1"/></clipPath><clipPath id="egMap"><rect x="200" y="0" width="280" height="300"/></clipPath><clipPath id="egMapW"><rect x="200" y="0" width="360" height="300"/></clipPath><linearGradient id="egWnd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b63b0"/><stop offset=".35" stop-color="#3a9fb2"/><stop offset=".62" stop-color="#4fb26a"/><stop offset=".85" stop-color="#c8c049"/><stop offset="1" stop-color="#d9893c"/></linearGradient><radialGradient id="egWnd2"><stop offset="0" stop-color="#d9893c" stop-opacity=".85"/><stop offset="1" stop-color="#d9893c" stop-opacity="0"/></radialGradient><radialGradient id="egWnd3"><stop offset="0" stop-color="#5a4fb0" stop-opacity=".7"/><stop offset="1" stop-color="#5a4fb0" stop-opacity="0"/></radialGradient></defs>`;

/* ---- real map: OpenStreetMap tiles at zoom z+1 drawn at half size (sharp on phones) ---- */
const MAPV={ee:{z:6,c:[58.62,25.0]},eu:{z:4,c:[58.6,22.5]},pal:{z:13,c:[59.4825,24.7215]}};
const wpx=(lat,lon,z)=>{const s=256*Math.pow(2,z),sn=Math.sin(lat*Math.PI/180);return [(lon+180)/360*s,(0.5-Math.log((1+sn)/(1-sn))/(4*Math.PI))*s];};
/* P212o: cam = on a phone the picture glides from the sidebar to the map alone; the map is drawn wider and centred for that */
let cam=false;
const org=m=>{const v=MAPV[m],c=wpx(v.c[0],v.c[1],v.z);return [c[0]-(cam?160:140),c[1]-150];};
const geo=(m,ll)=>{const v=MAPV[m],o=org(m),p=wpx(ll[0],ll[1],v.z);return [Math.round(200+p[0]-o[0]),Math.round(p[1]-o[1])];};
const osm=(m,mg=0)=>{const v=MAPV[m],o=org(m),tz=v.z+1;const x0=Math.floor((o[0]-mg)/128),x1=Math.floor((o[0]+280+mg)/128),y0=Math.floor((o[1]-mg)/128),y1=Math.floor((o[1]+300+mg)/128);
  let s=`<rect x="${200-mg}" y="${-mg}" width="${280+2*mg}" height="${300+2*mg}" fill="#aad3df"/>`;
  for(let tx=x0;tx<=x1;tx++)for(let ty=y0;ty<=y1;ty++)s+=`<image href="https://${'abc'[(tx+ty)%3]}.tile.openstreetmap.org/${tz}/${tx}/${ty}.png" x="${200+tx*128-o[0]}" y="${ty*128-o[1]}" width="128.6" height="128.6"/>`;
  return s;};
const ATTR=`<rect x="404" y="285" width="76" height="11" fill="rgba(255,255,255,.75)"/><text x="477" y="293.5" font-size="7" fill="#4a5852" text-anchor="end">&copy; OpenStreetMap</text>`;
/* map area wrapper: real tiles, clipped to the map half, then overlays, then attribution */
const MAP=(m,inner='',mg=0,slideAttr='')=>`<g clip-path="url(#${cam?'egMapW':'egMap'})"><g ${slideAttr}>${osm(m,cam?80:mg)}${inner}</g></g>${ATTR}`;
const EE={Matsalu:[58.76,23.62],Nigula:[58.01,24.68],Tartu:[58.38,26.73],Parnu:[58.39,24.50],Haapsalu:[58.94,23.54],Saaremaa:[58.27,22.48],Hiiumaa:[58.90,22.62],Tartumaa:[58.62,26.95],Parnumaa:[58.18,24.05],Laanemaa:[59.08,23.80],Voru:[57.84,27.02],Tallinn:[59.43,24.75],Viru:[59.35,26.35]};
const EU={Helsinki:[60.25,24.95],Kuopio:[62.89,27.68],Stockholm:[59.33,18.07],Gotland:[57.50,18.55],Riga:[56.95,24.10],Kurzeme:[56.75,21.90],Vilnius:[54.69,25.28],Klaipeda:[55.71,21.13],Gdansk:[54.35,18.65],Bialowieza:[52.72,23.85],Eesti:[58.62,25.6],Piiter:[59.95,30.30],Oulu:[64.6,26.0]};
const at=(m,k)=>geo(m,(m==='ee'?EE:EU)[k]);
/* avatar map marker like the app's species pins: white (Elurikkus) or teal (eBird) ring */
const PIN=(m,k,n,o={})=>{const [x,y]=Array.isArray(k)?k:at(m,k);return `<g ${o.attr||''}><circle cx="${x}" cy="${y+1.5}" r="${13.5}" fill="rgba(0,0,0,.22)"/>${AVC(x,y,12,n,{ring:o.eb?TEAL:'#fff',rw:3})}${o.fresh?`<circle cx="${x}" cy="${y}" r="16.5" fill="none" stroke="#2d7a4b" stroke-width="2"/>`:''}${o.badge||''}</g>`;};

const side=(inner)=>`<rect x="0" y="0" width="200" height="300" fill="#fff"/><line x1="200" y1="0" x2="200" y2="300" stroke="#dde4df"/>${inner}`;
const search=(txt='')=>`<rect x="10" y="10" width="180" height="28" rx="8" fill="#f2f8f4" stroke="#dde4df"/>
<circle cx="25" cy="24" r="5" fill="none" stroke="#6c7f74" stroke-width="1.6"/><path d="M29 28l3 3" stroke="#6c7f74" stroke-width="1.6" stroke-linecap="round"/>
<text x="38" y="28.5" font-size="12" fill="${txt?'#222a26':'#9aa9a0'}">${txt||'Otsi liiki&hellip;'}</text>`;
const row=(y,name,meta,opts={})=>`<g ${opts.attr||''}>
${AVC(26,y+17,12,name)}${opts.rar?`<circle cx="35" cy="${y+8}" r="6.5" fill="#222a26" stroke="#fff" stroke-width="1.5"/><text x="35" y="${y+10.5}" font-size="6.5" font-weight="800" fill="#fff" text-anchor="middle">${opts.rar}</text>`:''}
<text x="46" y="${y+14}" font-size="12" font-weight="600" fill="#222a26" ${opts.nameAttr||''}>${name}</text>
<text x="46" y="${y+28}" font-size="9.5" fill="#6c7f74">${meta}</text>
${opts.eb?`<rect x="134" y="${y+9}" width="34" height="15" rx="7.5" fill="${TEAL}"/><text x="151" y="${y+19.5}" font-size="8.5" font-weight="700" fill="#fff" text-anchor="middle">eBird</text>`:''}
${opts.plain?'':`<g transform="translate(142 ${y+8})"><rect width="18" height="18" rx="5" fill="#fff" stroke="#dde4df"/><circle cx="9" cy="9" r="5" fill="none" stroke="#6c7f74" stroke-width="1.3"/><circle cx="9" cy="9" r="1.5" fill="#6c7f74"/></g>
<g transform="translate(162 ${y+8})"><g ${opts.bellAttr||''}><path d="M5 12V8.5a4 4 0 0 1 8 0V12l1 1.5H4zM7.5 15a1.5 1.5 0 0 0 3 0" fill="#fff" stroke="#6c7f74" stroke-width="1.3" ${opts.bellPath||''}/></g></g>`}
<g transform="translate(184 ${y+17})"><path d="M-4 -2l4 4 4-4" fill="none" stroke="#6c7f74" stroke-width="1.6" stroke-linecap="round" ${opts.chevAttr||''}/></g>
<line x1="10" y1="${y+38}" x2="190" y2="${y+38}" stroke="#eef2ef"/></g>`;
const fing=(k,ring='tapA')=>`<g class="an fing" style="animation-name:eg-${k}"><circle r="10" fill="rgba(34,42,38,.28)" stroke="#fff" stroke-width="2"/><circle class="an tap" r="14" fill="none" stroke="#2d7a4b" stroke-width="2.5" style="animation-name:eg-${ring}"/></g>`;
const A=(k,extra='')=>`class="an" style="animation-name:eg-${k};${extra}"`;
const an=(k,v='',cls='')=>`class="an ${cls}" style="animation-name:eg-${k};${v}"`;
const F1=(x,y,x0=x-40,y0=y+150)=>`<g class="an" style="animation-name:eg-f1;--x:${x}px;--y:${y}px;--x0:${x0}px;--y0:${y0}px"><circle r="10" fill="rgba(34,42,38,.28)" stroke="#fff" stroke-width="2"/><circle class="an tap" r="14" fill="none" stroke="#2d7a4b" stroke-width="2.5" style="animation-name:eg-tapA"/></g>`;
const F2=(x,y,x2,y2)=>`<g class="an" style="animation-name:eg-f2;--x:${x}px;--y:${y}px;--x2:${x2}px;--y2:${y2}px;--x0:${x-40}px;--y0:${y+150}px"><circle r="10" fill="rgba(34,42,38,.28)" stroke="#fff" stroke-width="2"/><circle class="an tap" r="14" fill="none" stroke="#2d7a4b" stroke-width="2.5" style="animation-name:eg-tapAB"/></g>`;
const T=(x,y,s,t,o='')=>`<text x="${x}" y="${y}" font-size="${s}" fill="#222a26" ${o}>${t}</text>`;
const B='font-weight="700"', G='fill="#6c7f74"', E='text-anchor="end"', M='text-anchor="middle"';
const chip=(x,y,w,t,o={})=>`<rect x="${x}" y="${y}" width="${w}" height="24" rx="12" fill="#fff" stroke="#dde4df" ${o.bg||''}/>${T(x+w/2,y+16,10.5,t,`font-weight="600" ${M} ${o.tx||''}`)}`;
const panel=(x,y,w,h,inner,attr='')=>`<g ${attr}><rect x="${x}" y="${y+3}" width="${w}" height="${h}" rx="12" fill="rgba(31,90,54,.16)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" stroke="#dde4df"/>${inner}</g>`;
const pill=(x,y,t,bg,fg,w=dec(t).length*5.2+12)=>`<rect x="${x}" y="${y}" width="${w}" height="15" rx="7.5" fill="${bg}"/><text x="${x+w/2}" y="${y+10.5}" font-size="8.5" font-weight="700" fill="${fg}" text-anchor="middle">${t}</text>`;
const sw=(x,y,attrT='',attrK='')=>`<rect x="${x}" y="${y}" width="30" height="16" rx="8" fill="#dde4df" ${attrT}/><g ${attrK}><circle cx="${x+8}" cy="${y+8}" r="6" fill="#fff"/></g>`;
const SWON=[an('colA','--c0:#dde4df;--c1:#2d7a4b'),an('slideA','--dx:14px')];
const flake=(x,y,c='#3b5f86')=>`<path d="M${x} ${y-5}v10M${x-4.3} ${y-2.5}l8.6 5M${x-4.3} ${y+2.5}l8.6-5" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`;
const plainRows=(list,y0=56)=>list.map((r,k)=>row(y0+k*40,r[0],r[1],{plain:1,rar:r[2],eb:r[3]})).join('');

/* Linnuliigid example rows: name, meta, place */
const ROWS=[['Kiivitaja','t&auml;na &middot; Matsalu','Matsalu'],['Sookurg','eile &middot; Nigula','Nigula'],['Laulur&auml;stas','2 p &middot; Tartu','Tartu'],['Kuldnokk','3 p &middot; P&auml;rnu','Parnu'],['Hallhaigur','4 p &middot; Hiiumaa','Hiiumaa']];
const stdRows=(n=5)=>ROWS.slice(0,n).map((r,i)=>row(56+i*40,r[0],r[1])).join('');
const stdPins=(n=5,skip=-1)=>ROWS.slice(0,n).map((r,i)=>i===skip?'':PIN('ee',r[2],r[0])).join('');


/* ---- P207c: Windy panel (copy of the app's #windPanel: header, S/M/L/X, coloured wind field with white streaks) ---- */
const WSTR=(w,h,k0)=>{let o='';for(let k=0;k<54;k++){const cx=6+((k*53)%(w-12)),cy=6+((k*31+((k*7)%13))%(h-12)),a=(cy/h-.5)*0.9,dx=Math.cos(a)*22,dy=Math.sin(a)*22-6;
  o+=`<path d="M${(cx-dx/2).toFixed(1)} ${(cy-dy/2).toFixed(1)}q${(dx/2+4).toFixed(1)} ${(dy/2-4).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".95" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="12 22" class="an" style="animation-name:eg-${k0};animation-delay:${(k%9)*28}ms;animation-timing-function:linear"/>`}return o};
const WND=(x,y,w,h,o={})=>{const fx=x+1,fy=y+28,fw=w-2,fh=h-29,k0=o.k||'windA';
  return `<g ${o.attr||''}><rect x="${x}" y="${y+3}" width="${w}" height="${h}" rx="10" fill="rgba(31,90,54,.18)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#fff" stroke="#cbd5d0"/><rect x="${x+1}" y="${y+1}" width="${w-2}" height="26" rx="9" fill="#f8fafc"/>`+
  T(x+10,y+18,9.5,'Tuulekaart - Windy','fill="#334155"')+
  (narrow?`<rect x="${x+w-54}" y="${y+5}" width="46" height="18" rx="6" fill="#fff" stroke="#cbd5d0"/>`+T(x+w-31,y+17.5,8.5,'Tagasi',`font-weight="600" ${M} fill="#334155"`):
  ['S','M','L','X'].map((s,i)=>{const bx=x+w-84+i*20;return `<rect x="${bx}" y="${y+5}" width="17" height="17" rx="5" fill="#fff" stroke="#cbd5d0"/>`+T(bx+8.5,y+17,8.5,s,`font-weight="600" ${M} fill="#334155"`)}).join(''))+
  `<svg x="${fx}" y="${fy}" width="${fw}" height="${fh}" viewBox="200 30 280 240" preserveAspectRatio="xMidYMid slice">${osm('ee')}</svg>`+
  `<svg x="${fx}" y="${fy}" width="${fw}" height="${fh}" viewBox="0 0 ${fw} ${fh}"><rect width="${fw}" height="${fh}" fill="url(#egWnd)" opacity=".62"/>`+
  `<ellipse cx="${fw*.78}" cy="${fh*.25}" rx="${fw*.3}" ry="${fh*.35}" fill="url(#egWnd2)"/><ellipse cx="${fw*.2}" cy="${fh*.8}" rx="${fw*.28}" ry="${fh*.3}" fill="url(#egWnd3)"/>`+
  WSTR(fw,fh,k0)+`</svg></g>`};

/* ---- P207c: Ennustus map layer pins (Hooaeg violet ring + ~% chip + "+N", L&auml;henemas blue ring + name tag) ---- */
const VIO='#7F77DD',VIO9='#534AB7',BLU='#185FA5';
const PPIN=(m,k,n,o={})=>{const [x,y]=Array.isArray(k)?k:at(m,k);const c=o.lah?BLU:VIO;const w=dec(n).length*5+12;
  return `<g ${o.attr||''}><circle cx="${x}" cy="${y+1.5}" r="13.5" fill="rgba(0,0,0,.22)"/>${AVC(x,y,12,n,{ring:c,rw:3})}`+
  (o.pct?`<rect x="${x-16}" y="${y+12}" width="32" height="13" rx="6.5" fill="${VIO9}"/>${T(x,y+21.5,8,'~'+o.pct+'%',`${B} ${M} fill="#fff"`)}`:'')+
  (o.more?`<circle cx="${x+11}" cy="${y-11}" r="7.5" fill="${VIO9}" stroke="#fff" stroke-width="1.5"/>${T(x+11,y-8,7.5,'+'+o.more,`${B} ${M} fill="#fff"`)}`:'')+
  (o.lah?`<rect x="${x-w/2}" y="${y+14}" width="${w}" height="13" rx="6.5" fill="#fff" stroke="${BLU}"/>${T(x,y+23.5,8,n,`font-weight="600" ${M} fill="${BLU}"`)}`:'')+`</g>`};
const PREDPILL=(attr1,attr2)=>`<rect x="378" y="14" width="90" height="24" rx="12" fill="#fff" stroke="${VIO9}" ${attr1}/><g ${attr2}><circle cx="393" cy="26" r="5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="393" cy="26" r="1.6" fill="currentColor"/>${T(432,30,10.5,'Ennustus',`font-weight="600" ${M} fill="currentColor"`)}</g>`;

/* ---- P207c: app tab screens (&Uuml;levaade, Uudised, &Uuml;ritused): content column x 96-384 ---- */
const LK=(x,y,c='#6c7f74')=>`<rect x="${x}" y="${y+4}" width="9" height="7" rx="1.5" fill="${c}"/><path d="M${x+2} ${y+4}v-1.5a2.5 2.5 0 0 1 5 0V${y+4}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
const PAGE=(title,sub='')=>`<rect x="0" y="0" width="480" height="300" fill="#f2f5f3"/><rect x="84" y="0" width="312" height="300" fill="#fff"/>`+T(96,30,17,title,B)+(sub?T(96,46,9.5,sub,G):'');
const tabX=(list)=>{let cw=5.9,pad=14,bw=16,lw=14;const tot=()=>list.reduce((a,t)=>a+dec(t[0]).length*cw+(t[1]!=null?bw:0)+(t[2]?lw:0)+pad+2,0);
  if(tot()>288){cw=5.3;pad=6;bw=13;lw=11}let x=96;const fs=cw>5.5?9.5:8.5;
  return list.map(t=>{const w=dec(t[0]).length*cw+(t[1]!=null?bw:0)+(t[2]?lw:0)+pad;const r={n:t[0],c:t[1],lock:t[2],x,w,cw,fs,p:pad/2,bw};x+=w+2;return r})};
const OVT=[['Eesti',5],['Euroopa',12],['T&otilde;en&auml;osus',8,1],['Naabermaad',null,1]];
const tabsRow=(y,list,act,o={})=>{const L=tabX(list);return `<line x1="96" y1="${y+22}" x2="384" y2="${y+22}" stroke="#dde4df"/>`+L.map((t,i)=>{const on=i===act,tw=dec(t.n).length*t.cw;
  return `<g ${(o.attrs&&o.attrs[i])||''}>`+T(t.x+t.p,y+14,t.fs,t.n,`font-weight="600" fill="${on?'#2d7a4b':'#4a5852'}"`)+(t.c!=null?(()=>{const mint=dec(t.n)===dec('T&otilde;en&auml;osus');return `<rect x="${t.x+t.p+tw+3}" y="${y+5}" width="12" height="12" rx="6" fill="${mint?'#d1fae5':'#dc2626'}"/>`+T(t.x+t.p+tw+9,y+14,7.5,String(t.c),`font-weight="700" ${M} fill="${mint?'#047857':'#fff'}"`)})():'')+
  (t.lock?LK(t.x+t.p+tw+(t.c!=null?t.bw+3:3),y+5):'')+`</g>`}).join('')+(o.under?o.under(L):`<rect x="${L[act].x}" y="${y+20}" width="${L[act].w}" height="2.5" rx="1" fill="#2d7a4b"/>`)};
const OVHEAD=(o={})=>PAGE('&Uuml;levaade','7.&ndash;21. detsember &middot; v&auml;rskendatud 2 tundi tagasi')+
  [['5','haruldust Eestis'],['12','naabermaades'],['3','l&auml;henemas',1]].map(([n,l,lock],i)=>{const x=96+i*98;
   return `<g ${(o.tile&&o.tile(i))||''}><rect x="${x}" y="56" width="92" height="44" rx="10" fill="#fff" stroke="#dde4df"/>`+(lock?LK(x+10,62,'#4a5852')+T(x+24,72,9,'Premium',`font-weight="700" fill="#4a5852"`):T(x+10,76,16,n,B))+T(x+10,92,8.5,l,G)+`</g>`}).join('');
const RARC={'Mega rari':['#222a26','#fff'],'Super rari':['#4a5852','#fff'],'Rari':['#eef2ef','#222a26']};
const OCARD=(y,n,rar,meta,o={})=>`<g ${o.attr||''}><rect x="96" y="${y}" width="288" height="${o.h||62}" rx="10" fill="#fff" stroke="#dde4df"/>${AVC(120,y+22,14,n)}`+
  T(142,y+20,11.5,n,B)+(rar?pill(150+dec(n).length*6.9,y+10,rar,RARC[rar][0],RARC[rar][1]):'')+T(142,y+35,9,meta,G)+
  (o.btn===0?'':`<g ${o.btnAttr||''}><rect x="292" y="${y+38}" width="84" height="18" rx="9" fill="#e4f1e8"/>${T(334,y+50.5,8.5,'N&auml;ita kaardil',`font-weight="600" ${M} fill="#1f5a36"`)}</g>`)+(o.extra||'')+`</g>`;

/* small map window for "N&auml;ita kaardil" (real tiles via the same osm()) */
const MINIMAP=(x,y,w,h,k,n,attr)=>{const [px,py]=at('ee',k);const vw=w*0.72,vh=h*0.72;
  return `<g ${attr}><rect x="${x}" y="${y+3}" width="${w}" height="${h}" rx="12" fill="rgba(31,90,54,.18)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" stroke="#dde4df"/>`+
  `<svg x="${x+5}" y="${y+5}" width="${w-10}" height="${h-10}" viewBox="${px-vw/2} ${py-vh/2} ${vw} ${vh}" preserveAspectRatio="xMidYMid slice">${osm('ee',60)}${PIN('ee',k,n,{fresh:1})}</svg></g>`};

/* news cards: real avatar as thumbnail */
const NCARD=(y,n,title,meta,o={})=>`<g ${o.attr||''}><rect x="96" y="${y}" width="288" height="56" rx="10" fill="#fff" stroke="#dde4df"/><rect x="104" y="${y+8}" width="56" height="40" rx="7" fill="#dde4df"/><image href="${esc(avUrl(n))}" x="104" y="${y+8}" width="56" height="40" preserveAspectRatio="xMidYMid slice" clip-path="url(#egTile)"/>`+
  `<g ${o.tAttr||''}>${T(170,y+22,10.5,title,'font-weight="700"')}</g>`+(o.alt?`<g ${o.altAttr||''}>${T(170,y+22,10.5,o.alt,'font-weight="700"')}</g>`:'')+T(170,y+40,8.5,meta,G)+`</g>`;
const SRC=[['EO&Uuml;'],['Eesti',1],['Soome',1],['Poola',1],['L&auml;ti',1],['Leedu',1]];
const srcChips=(y,act,o={})=>{let x=96;return SRC.map(([n,lock],i)=>{const w=dec(n).length*5.2+14+(lock?11:0),on=i===act;const s=`<g ${(o.attrs&&o.attrs[i])||''}><rect x="${x}" y="${y}" width="${w}" height="20" rx="10" fill="${on?'#2d7a4b':'#fff'}" stroke="${on?'#2d7a4b':'#dde4df'}" ${(o.bg&&o.bg[i])||''}/>`+T(x+7,y+13.5,8.5,n,`font-weight="600" fill="${on?'#fff':'#222a26'}" ${(o.tx&&o.tx[i])||''}`)+(lock?LK(x+w-15,y+4.5,on?'#fff':'#9aa9a0'):'')+`</g>`;if(i===0)srcChips.eou=[x+w/2,y+10];x+=w+4;return s}).join('')};
const TRICON=(x,y,attr='')=>`<g ${attr}><rect x="${x}" y="${y}" width="26" height="22" rx="7" fill="#fff" stroke="#dde4df"/><text x="${x+7}" y="${y+15}" font-size="9" font-weight="700" fill="#4a5852">A</text><text x="${x+14}" y="${y+16}" font-size="9" font-weight="700" fill="#2d7a4b">&#25991;</text></g>`;
const SRCH=(y,txt='',ph='Otsi uudiseid&hellip;')=>`<rect x="96" y="${y}" width="250" height="24" rx="8" fill="#f2f8f4" stroke="#dde4df"/><circle cx="109" cy="${y+12}" r="4.5" fill="none" stroke="#6c7f74" stroke-width="1.5"/><path d="M112.5 ${y+15.5}l3 3" stroke="#6c7f74" stroke-width="1.5" stroke-linecap="round"/>`+T(121,y+16,10,txt||ph,txt?'':'fill="#9aa9a0"');

/* P207c: the map's tool buttons live in the sidebar under the search (#windToggleBar), not on the map */
const SBB=[['Tuulekaart',10,44,62],['Kevadr&auml;nne',76,44,64],['eBird EE',144,44,46],['T&otilde;en&auml;osus',10,66,58],['K&otilde;ik liigid',72,66,60],['Linnukohad',136,66,54]];
const sbBar=(o={})=>`<g>`+SBB.map(([n,x,y,w])=>`<rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="#fff" stroke="#dde4df" ${(o.bg&&o.bg[n])||''}/>`+T(x+w/2,y+12.5,8,n,`font-weight="600" ${M} fill="#4a5852" ${(o.tx&&o.tx[n])||''}`)).join('')+`</g>`;
const sbAt=n=>{const b=SBB.find(q=>dec(q[0])===dec(n));return [b[1]+b[3]/2,b[2]+9]};
const ON=(n,k='colA',kt='colA')=>({bg:{[n]:an(k,'--c0:#fff;--c1:#2d7a4b')},tx:{[n]:an(kt,'--c0:#4a5852;--c1:#fff')}});
const sbRows=(n=5)=>ROWS.slice(0,n).map((r,i)=>row(92+i*40,r[0],r[1])).join('');
/* on a phone the map popups cover the screen, so they move over the sidebar part of the picture */
const NW=(inner)=>narrow?`<g transform="translate(-200 0)">${inner}</g>`:inner;
/* ===== P&otilde;hit&otilde;ed (Linnuliigid) ===== */
const core=[
 {t:'Otsi liiki',p:'Kirjuta liigi nimi otsingukasti. Nimekiri l&uuml;heneb juba esimeste t&auml;htede j&auml;rel.',vb:'0 0 300 250',
  d:()=>side(search('kurg')+`<rect x="37" y="15" width="70" height="18" fill="#f2f8f4" ${A('s1cover')}/>`+
   ROWS.map((r,i)=>row(56+i*40,r[0],r[1],{attr:A(i===1?'s1up':'s1out')})).join(''))+
   MAP('ee',ROWS.map((r,i)=>PIN('ee',r[2],r[0],{attr:A(i===1?'s1pin':'s1out')})).join(''))+fing('s1fing')},
 {t:'Ava liigi rida',p:'Vajuta rea l&otilde;pus olevale noolele. N&auml;ed viimast vaatlust, r&auml;ndeaegu ja kevadist saabumist.',vb:'0 0 300 250',
  d:()=>side(search()+row(56,'Sookurg','eile &middot; Nigula',{chevAttr:A('s2chev','transform-origin:center')})+
   `<g ${A('s2open','transform-origin:top')}><rect x="10" y="96" width="180" height="90" rx="10" fill="#f2f8f4"/>
    <text x="20" y="114" font-size="10" font-weight="700" fill="#222a26">R&auml;ndeajad</text><text x="180" y="114" font-size="9" fill="#6c7f74" text-anchor="end">kevad &middot; s&uuml;gis</text>
    ${Array.from({length:26},(_,k)=>{const v=[0,0,1,3,5,6,4,2,1,0,0,0,0,0,0,0,1,2,4,6,5,3,1,0,0,0][k];return `<rect x="${20+k*6.1}" y="${148-v*5}" width="4.6" height="${2+v*5}" rx="1.5" fill="${v>4?'#2d7a4b':v>0?'#8fc3a0':'#dde4df'}"/>`}).join('')}
    <line x1="${20+5*6.1+2}" y1="118" x2="${20+5*6.1+2}" y2="152" stroke="#b45309" stroke-width="1.5" ${A('s2now')}/>
    <text x="20" y="172" font-size="9.5" fill="#6c7f74">Kevadine saabumine</text><text x="180" y="172" font-size="10" font-weight="700" fill="#222a26" text-anchor="end">24.03</text></g>
   <g ${A('s2down')}>${row(96,'Kiivitaja','t&auml;na &middot; Matsalu')}${row(136,'Laulur&auml;stas','2 p &middot; Tartu')}${row(176,'Kuldnokk','3 p &middot; P&auml;rnu')}</g>`)+
   MAP('ee',PIN('ee','Matsalu','Kiivitaja')+PIN('ee','Nigula','Sookurg',{fresh:1}))+fing('s2fing')},
 {t:'M&auml;rgi liik n&auml;htuks',p:'Vajuta liigi nimele, kui oled linnu sel aastal &auml;ra n&auml;inud. Nimi kriipsutatakse l&auml;bi ja l&uuml;liti &bdquo;Peida n&auml;htud liigid&ldquo; peidab selle nimekirjast ja kaardilt.',vb:'0 0 300 290',
  d:()=>side(search()+`<g ${A('s3hide')}>`+row(56,'Kiivitaja','t&auml;na &middot; Matsalu',{nameAttr:A('s3grey')})+
   `<line x1="46" y1="66" x2="104" y2="66" stroke="#6c7f74" stroke-width="1.6" stroke-dasharray="64" ${A('s3strike')}/></g>`+
   `<g ${A('s3up')}>${row(96,'Sookurg','eile &middot; Nigula')}${row(136,'Laulur&auml;stas','2 p &middot; Tartu')}${row(176,'Kuldnokk','3 p &middot; P&auml;rnu')}</g>`+
   `<rect x="0" y="240" width="200" height="60" fill="#fff"/><line x1="0" y1="240" x2="200" y2="240" stroke="#dde4df"/>
    <text x="14" y="262" font-size="11" fill="#222a26">Peida n&auml;htud liigid</text>
    <rect x="156" y="250" width="30" height="16" rx="8" ${A('s3sw')} fill="#dde4df"/><circle cx="164" cy="258" r="6" fill="#fff" ${A('s3knob')}/>`)+
   MAP('ee',PIN('ee','Matsalu','Kiivitaja',{attr:A('s3hide')})+PIN('ee','Nigula','Sookurg')+PIN('ee','Tartu','Laulur&auml;stas')+PIN('ee','Parnu','Kuldnokk'))+fing('s3fing')},
 {t:'K&otilde;ik liigid',p:'K&uuml;lgriba nupp &bdquo;K&otilde;ik liigid&ldquo; avab k&otilde;ik liigid piltidega ruudustikuna. N&auml;htud liigid on hallid ja loendur n&auml;itab, mitu oled n&auml;inud.',vb:'0 0 270 290',
  d:()=>side(search()+sbBar(ON('K&otilde;ik liigid'))+sbRows())+MAP('ee',stdPins())+NW(
   panel(214,46,254,244,T(228,68,13,'K&otilde;ik liigid',B)+T(454,68,9.5,'n&auml;htud 3 / 9',`${G} ${E}`)+`<rect x="228" y="76" width="226" height="5" rx="2.5" fill="#eef2ef"/><rect x="228" y="76" width="75" height="5" rx="2.5" fill="#2d7a4b"/>`+
    ['Rasvatihane','Talvike','Siidisaba','Hallr&auml;stas','Kuldnokk','Sookurg','Kiivitaja','Punarind','Laulur&auml;stas'].map((n,k)=>{const c=k%3,r=Math.floor(k/3),x=228+c*77,y=90+r*64,seen=[0,3,6].includes(k);
     return `<g ${an('popA',`animation-delay:${k*50}ms`,'ctr')}><rect x="${x}" y="${y}" width="71" height="58" rx="8" fill="#fff" stroke="#dde4df"/><rect x="${x}" y="${y}" width="71" height="38" rx="8" fill="#dde4df"/><image href="${esc(avUrl(n))}" x="${x}" y="${y}" width="71" height="38" preserveAspectRatio="xMidYMid slice" clip-path="url(#egTile)"${seen?' style="filter:grayscale(1);opacity:.55"':''}/>${T(x+6,y+51,8.5,n,`font-weight="600" ${seen?'fill="#8a958f"':''}`)}${seen?`<circle cx="${x+10}" cy="${y+10}" r="7" fill="#fff"/><path d="M${x+6.5} ${y+10}l2.5 2.5 4.5-5" fill="none" stroke="#2d7a4b" stroke-width="1.6"/>`:''}</g>`}).join(''),an('popA','','ctr')))+F1(...sbAt('K&otilde;ik liigid'))},
 {t:'Vaata, kus liiki kohata',p:'Sihtm&auml;rgi ikoon liigi real v&auml;rvib kaardil ruudud, kus liiki praegu k&otilde;ige t&otilde;en&auml;olisemalt kohtab.',vb:'200 20 280 260',
  d:()=>side(search()+row(56,'Sookurg','eile &middot; Nigula')+
   `<rect x="142" y="64" width="18" height="18" rx="5" ${A('s4btn')} fill="#fff" stroke="#2d7a4b"/><circle cx="151" cy="73" r="5" fill="none" stroke="#2d7a4b" stroke-width="1.3"/><circle cx="151" cy="73" r="1.5" fill="#2d7a4b"/>`+
   row(96,'Kiivitaja','t&auml;na &middot; Matsalu')+row(136,'Laulur&auml;stas','2 p &middot; Tartu')+row(176,'Kuldnokk','3 p &middot; P&auml;rnu'))+
   MAP('ee',(()=>{let s='';const P=[[0,1,1,2,1,1,0,0],[1,2,3,3,2,1,1,0],[1,3,4,4,3,2,1,1],[0,2,4,3,2,2,1,0],[0,1,2,2,1,1,0,0]];const C=['#eaf5ef','#cfe3d5','#8fc3a0','#4c9b69','#2d7a4b'];
     P.forEach((r,y)=>r.forEach((v,x)=>{if(v)s+=`<rect x="${214+x*32}" y="${78+y*32}" width="30" height="30" rx="3" fill="${C[v]}" fill-opacity=".72" class="an" style="animation-name:eg-s4cell;animation-delay:${(x+y)*40}ms;transform-origin:center"/>`}));return s})())+
   `<g ${A('s4leg')}><rect x="364" y="258" width="104" height="24" rx="12" fill="#fff" stroke="#dde4df"/><circle cx="378" cy="270" r="5" fill="#2d7a4b"/><text x="388" y="274" font-size="10.5" fill="#222a26">T&otilde;en&auml;osus 72%</text></g>`+fing('s4fing')},
 {t:'Lisa kaardile kihte',p:'K&uuml;lgriba nuppudega lisad kaardile eBirdi vaatlused ja Windy tuulekaardi.',vb:'0 0 290 290',
  d:()=>side(search()+sbBar({bg:{'eBird EE':A('s5ebtn'),'Tuulekaart':A('s5wbtn')},tx:{'eBird EE':A('s5etx'),'Tuulekaart':A('s5wtx')}})+sbRows())+MAP('ee',stdPins(2)+
   [['Saaremaa','Hallhaigur'],['Tallinn','Kiivitaja'],['Tartumaa','Kuldnokk'],['Voru','Sookurg'],['Viru','Laulur&auml;stas']].map(([k,n],i)=>`<g class="an" style="animation-name:eg-s5pin;animation-delay:${i*60}ms">${PIN('ee',k,n,{eb:1})}</g>`).join(''))+
   (narrow?WND(4,4,282,282,{attr:an('s5wnd','','ctr'),k:'s5wind'}):WND(248,12,220,180,{attr:an('s5wnd','','ctr'),k:'s5wind'}))+F2(...sbAt('eBird EE'),...sbAt('Tuulekaart'))},
 {t:'Telli teavitus',p:'Vajuta liigi real kellale. Saad teate, kui liiki on Elurikkuses v&otilde;i eBirdis uuesti n&auml;htud.',vb:'0 0 290 230',
  d:()=>{const [x,y]=at('ee','Nigula');return side(search()+row(56,'Sookurg','eile &middot; Nigula',{bellAttr:A('s6ring','transform-origin:top center'),bellPath:A('s6on')})+
   row(96,'Kiivitaja','t&auml;na &middot; Matsalu')+row(136,'Laulur&auml;stas','2 p &middot; Tartu')+row(176,'Kuldnokk','3 p &middot; P&auml;rnu'))+
   MAP('ee',`<circle cx="${x}" cy="${y}" r="12" fill="#2d7a4b" ${A('s6pulse','transform-origin:center')}/>`+PIN('ee','Nigula','Sookurg')+PIN('ee','Matsalu','Kiivitaja'))+
   `<g transform="translate(${narrow?-200:0} 0)"><g ${A('s6toast')}><rect x="222" y="12" width="240" height="56" rx="14" fill="#fff" stroke="#dde4df"/>
    <image href="/icons/estbirds-96.png" x="234" y="24" width="32" height="32" clip-path="url(#egTile)"/>
    <text x="276" y="36" font-size="10.5" font-weight="700" fill="#222a26">EstBirds</text><text x="450" y="36" font-size="9" fill="#6c7f74" text-anchor="end">n&uuml;&uuml;d</text>
    <text x="276" y="52" font-size="10.5" fill="#4a5852">Sookurg: uus vaatlus t&auml;na</text></g></g>`+fing('s6fing')}},
];

/* ===== Ennustus ja r&auml;nne ===== */
const MIG=[[0,0,1,2,3,3,2,1,0,0,0,0,0,0,0,0,1,2,3,3,2,1,0,0,0,0],[0,1,2,3,3,2,1,1,0,0,0,0,0,0,0,1,1,2,3,2,1,0,0,0,0,0],[0,0,0,1,2,3,3,2,1,0,0,0,0,0,0,0,0,1,2,3,3,2,1,0,0,0]];
const MC=['#eef2ef','#cfe3d5','#8fc3a0','#2d7a4b'];
const rand=[
 {t:'T&otilde;en&auml;osus praegu',p:'K&uuml;lgriba nupp &bdquo;T&otilde;en&auml;osus&ldquo; avab liikide nimekirja koos t&otilde;en&auml;osusega. Kuude riba n&auml;itab, millal liiki k&otilde;ige t&otilde;en&auml;olisemalt kohtab.',vb:'0 0 270 290',
  d:()=>side(search()+sbBar(ON('T&otilde;en&auml;osus'))+sbRows())+MAP('ee',stdPins())+NW(
   panel(214,46,254,236,T(230,70,13,'T&otilde;en&auml;osus',B)+T(230,84,9.5,'praegusel perioodil',G)+
    [['Rasvatihane',96,[9,9,8,7,6,6,6,7,8,9,9,9]],['Talvike',71,[6,7,7,6,5,4,4,4,5,6,7,7]],['Hallr&auml;stas',64,[5,5,6,7,6,4,3,4,6,7,6,5]],['Siidisaba',38,[5,4,3,1,0,0,0,0,1,3,5,6]]].map(([n,pc,m],k)=>{const y=96+k*46;
     return AVC(238,y+12,11,n)+T(256,y+11,11,n,'font-weight="600"')+T(456,y+11,12,pc+'%',`${B} ${E} fill="#2d7a4b"`)+
     m.map((v,j)=>{const h=Math.max(2,v*1.7);return `<rect x="${256+j*13}" y="${y+33-h}" width="9" height="${h}" rx="1.5" fill="${j===11?'#2d7a4b':'#cfe3d5'}"/>`}).join('')+`<line x1="228" y1="${y+41}" x2="456" y2="${y+41}" stroke="#eef2ef"/>`}).join(''),
    an('popA','','ctr')))+F1(...sbAt('T&otilde;en&auml;osus'))},
 {t:'Ennustuse kiht',p:'Nupp &bdquo;Ennustus&ldquo; kaardi paremas &uuml;lanurgas n&auml;itab, kus haruldusi oodata. Lillad m&auml;rgid on hooaja kohad ja protsent n&auml;itab v&otilde;imalust liiki n&auml;ha. Sinised m&auml;rgid on l&auml;henevate lindude viimased vaatlused.',vb:'200 0 280 290',
  d:()=>{const [l1x,l1y]=geo('ee',[57.2,23.6]),[l2x,l2y]=geo('ee',[57.6,23.9]);
   return side(search()+sbBar()+sbRows())+MAP('ee',stdPins(3)+
   [['Saaremaa','Habekakk',34,2],['Hiiumaa','Mustlagle',21,0],['Tallinn','Punanokk-vart',12,0]].map(([k,n,p,mo],i)=>`<g ${an('popA',`animation-delay:${i*90}ms`,'ctr')}>${PPIN('ee',k,n,{pct:p,more:mo})}</g>`).join('')+
   `<g ${an('inA')}><path d="M${l1x} ${l1y}L${l2x} ${l2y}" stroke="${BLU}" stroke-width="2" stroke-dasharray="4 3"/><circle cx="${l1x}" cy="${l1y}" r="4" fill="#fff" stroke="${BLU}" stroke-width="2"/></g>`+
   [[[57.6,23.9],'Stepikotkas'],[[59.83,22.95],'Lumekakk']].map(([ll,n],i)=>`<g ${an('popA',`animation-delay:${200+i*90}ms`,'ctr')}>${PPIN('ee',geo('ee',ll),n,{lah:1})}</g>`).join(''))+
   PREDPILL(an('colA','--c0:#fff;--c1:#534AB7'),an('predTx','color:#534AB7'))+
   `<g ${an('inA')}><rect x="338" y="230" width="130" height="50" rx="10" fill="#fff" stroke="#dde4df"/><circle cx="352" cy="245" r="5" fill="none" stroke="${VIO}" stroke-width="2.5"/>${T(362,248.5,8.5,'Hooaja kohad')}<circle cx="352" cy="264" r="5" fill="none" stroke="${BLU}" stroke-width="2.5"/>${T(362,262,8,'L&auml;henemas:')}${T(362,272,8,'viimased vaatlused')}</g>`+F1(424,26)}},
 {t:'R&auml;ndeajad',p:'Liigi nime all olev riba n&auml;itab aasta kuid. Roheline on kevadr&auml;nne, oran&#382; s&uuml;gisr&auml;nne ja tume joon t&auml;nane p&auml;ev.',vb:'0 40 300 220',
  d:()=>side(search()+[['Sookurg','eile &middot; Nigula'],['Kiivitaja','t&auml;na &middot; Matsalu'],['Laulur&auml;stas','2 p &middot; Tartu']].map((r,k)=>{const y=52+k*58;
    return AVC(26,y+17,12,r[0])+T(46,y+14,12,r[0],'font-weight="600"')+T(46,y+28,9.5,r[1],G)+
     /* P207e: the row strip is 12 months like the app's .sb-mig: green = spring migration, amber = autumn, faded = edge month, dark line = today */
     [[0,0,3,1,1,0,0,4,2,2,0,0],[0,3,1,1,0,0,0,4,2,2,4,0],[0,0,3,1,1,0,0,0,2,2,4,0]][k].map((v,j)=>`<rect x="${46+j*12.5}" y="${y+36}" width="11.5" height="6" rx="1" fill="${['#e3e8e5','#2f7d4f','#b45309','#2f7d4f','#b45309'][v]}"${v>2?' opacity=".45"':''} class="an bot" style="animation-name:eg-growA;animation-delay:${j*30}ms"/>`).join('')+
     `<rect x="${46+150*(355/365)-1}" y="${y+33}" width="2" height="12" rx="1" fill="#1f3a2a" ${an('inA')}/>`+
     (k===2?`<g ${an('popB','','ctr')}>${pill(120,y+5,'hinnang','#eef2ef','#6c7f74')}</g>`:'')+`<line x1="10" y1="${y+52}" x2="190" y2="${y+52}" stroke="#eef2ef"/>`}).join(''))+MAP('ee',stdPins(3))+
   panel(220,40,246,190,AVC(240,60,10,'Sookurg')+T(256,64,12,'R&auml;ndeajad &middot; Sookurg',B)+
    MIG[0].map((v,j)=>`<rect x="${234+j*8.4}" y="${176-v*26-4}" width="6.4" height="${v*26+4}" rx="2" fill="${MC[v]}"/>`).join('')+
    T(234+3*8.4,192,9.5,'algus',`${G} ${M}`)+T(234+4.5*8.4,88,9.5,'tipp',`fill="#2d7a4b" ${B} ${M}`)+T(234+7*8.4,192,9.5,'l&otilde;pp',`${G} ${M}`)+
    T(234+18.5*8.4,88,9.5,'tipp',`fill="#2d7a4b" ${B} ${M}`)+
    `<line x1="${234+25*8.4+3}" y1="90" x2="${234+25*8.4+3}" y2="180" stroke="#b45309" stroke-width="1.6"/>`+T(234+25*8.4+3,214,9.5,'t&auml;na',`fill="#b45309" ${M}`)+
    T(234,214,9.5,'kevad',G)+T(234+16*8.4,214,9.5,'s&uuml;gis',G),an('popB','','ctr'))},
 {t:'Kevadr&auml;nne',p:'K&uuml;lgriba nupp &bdquo;Kevadr&auml;nne&ldquo; n&auml;itab k&uuml;lgribal sel kevadel saabunud liike. Ajajoon n&auml;itab r&auml;ndeaega ja esimest vaatlust.',vb:'0 0 270 290',
  d:()=>side(search()+sbBar(ON('Kevadr&auml;nne'))+`<g ${an('outA')}>${sbRows()}</g>`+
   `<g ${an('inA')}><rect x="8" y="90" width="184" height="206" rx="10" fill="#fff" stroke="#dde4df"/><rect x="8" y="90" width="184" height="40" rx="10" fill="#fbf5ec"/>`+
    T(18,107,11,'Kevadr&auml;nne',`${B} fill="#5b4423"`)+T(18,121,7.5,'Saabumised &middot; Elurikkuse andmetel','fill="#8a6b4f"')+`<path d="M178 102l6 6M184 102l-6 6" stroke="#8a6b4f" stroke-width="1.5" stroke-linecap="round"/>`+
    [['m&auml;rts',28],['aprill',59],['mai',89]].map(([m,d])=>T(48+d*1.3,142,7,m,`${G} ${M}`)).join('')+
    [['Kuldnokk','08.03',20,60,35],['Kiivitaja','12.03',25,70,39],['Sookurg','24.03',40,80,51],['Laulur&auml;stas','29.03',45,85,56]].map(([n,dt,st,e,f],k)=>{const y=148+k*36;
     return AVC(26,y+10,9,n)+T(40,y+13,9.5,n,'font-weight="600"')+T(182,y+13,9,dt,`${B} ${E}`)+
     `<line x1="40" y1="${y+26}" x2="182" y2="${y+26}" stroke="#f0d9b8" stroke-width="2"/><rect x="${40+st*1.3}" y="${y+22}" width="${(e-st)*1.3}" height="8" rx="4" fill="#f6e3c4"/>
     <circle cx="${40+f*1.3}" cy="${y+26}" r="4" fill="#5b4423" ${an('popA',`animation-delay:${k*120}ms`,'ctr')}/>`}).join('')+`</g>`)+
   MAP('ee',stdPins())+F1(...sbAt('Kevadr&auml;nne'))},
 {t:'Oodatavad r&auml;ndajad',p:'Kaardi avamisel n&auml;ed liike, kelle r&auml;ndeaeg praegu k&auml;ib. Nupp &bdquo;&Auml;ra t&auml;na teavitust rohkem kuva&ldquo; peidab akna t&auml;naseks. &Uuml;ksiku liigi saad loendist peita.',vb:'205 10 270 285',still:'-3.1s',
  d:()=>{const rows=[['Siidisaba','r&auml;nde tipp','#e4f1e8','#1f5a36',[1,2,4,6,7,6,5,4]],['Talvike','r&auml;nde algus','#eef6f0','#2d7a4b',[0,1,1,2,3,4,4,5]],['Hallr&auml;stas','tipp m&ouml;&ouml;das','#f1f4f2','#4a5852',[6,7,5,4,3,2,2,1]],['Lumekakk','hinnang','#eef2ef','#6c7f74',[0,1,1,1,2,1,1,0]]];
   const R=(r,k)=>{const y=72+k*44;return AVC(238,y+14,11,r[0])+T(256,y+12,11,r[0],'font-weight="600"')+pill(256,y+18,r[1],r[2],r[3])+
     r[4].map((v,j)=>`<rect x="${366+j*8}" y="${y+26-v*3}" width="6" height="${v*3+2}" rx="1.5" fill="${j===4?'#2d7a4b':'#cfe3d5'}"/>`).join('')+
     `<circle cx="448" cy="${y+14}" r="9" fill="#fff" stroke="#dde4df"/><path d="M${443} ${y+14}c3-4 7-4 10 0c-3 4-7 4-10 0z" fill="none" stroke="#6c7f74" stroke-width="1.2"/><circle cx="448" cy="${y+14}" r="1.6" fill="#6c7f74"/><line x1="228" y1="${y+40}" x2="456" y2="${y+40}" stroke="#eef2ef"/>`};
   return side(search()+sbBar()+sbRows())+MAP('ee',stdPins())+panel(214,20,254,268,T(228,40,9,'Linnuliigid &middot; 21.12&ndash;27.12',G)+T(228,58,13.5,'Oodatavad r&auml;ndajad',B)+T(452,44,16,'&times;',`${G} ${M}`)+
    R(rows[0],0)+`<g ${an('outA')}>${R(rows[1],1)}</g><g ${an('slideA','--dy:-44px')}>${R(rows[2],2)}${R(rows[3],3)}</g>`+
    `<rect x="228" y="252" width="226" height="26" rx="8" fill="#f2f8f4" stroke="#dde4df"/>${T(341,269,10,'&Auml;ra t&auml;na teavitust rohkem kuva',`font-weight="600" ${M}`)}`,an('outB'))+F2(448,130,341,265)}},
 {t:'Tuulekaart',p:'K&uuml;lgriba nupp &bdquo;Tuulekaart&ldquo; avab Windy tuulekaardi. V&auml;rv n&auml;itab tuule kiirust ja valged jooned tuule suunda. P&auml;rituul soodustab lindude r&auml;nnet.',vb:'0 0 270 290',
  d:()=>side(search()+sbBar(ON('Tuulekaart'))+sbRows())+MAP('ee',stdPins())+
   (narrow?WND(4,4,262,282,{attr:an('popA','','ctr')}):WND(236,12,232,196,{attr:an('popA','','ctr')}))+F1(...sbAt('Tuulekaart'))},
];

/* ===== Linnukohad (P212n): the numbers and places are real, Elurikkus as of 24 Dec 2026 ===== */
const HSC=['#b9dcc4','#6fb588','#2f8f5b','#0f5132'],HSH={v:'#2f6fb0',m:'#2a7d46',n:'#b9801c'};
/* [lat, lon, level 0-3]: December and January */
const HSW=[[57.91,22.06,3],[58.24,22.48,3],[58.38,21.83,3],[58.23,24.12,3],[59.43,24.68,3],[58.34,26.78,3],[57.84,26.98,3],[57.78,26.07,3],[58.92,23.47,2],[58.23,24.53,2],[58.93,22.04,2],[59.23,23.51,2],[58.88,22.94,2],[59.18,24.33,2],[58.11,27.04,2],[58.66,25.97,2],[59.43,26.12,2],[58.37,25.62,2],[58.61,23.93,2],[58.21,25.57,1],[59.33,25.33,1],[58.12,25.96,1],[58.89,25.46,1],[58.64,24.48,1],[58.98,24.73,1],[59.33,26.36,1],[58.42,26.24,1],[59.53,25.16,1],[59.37,26.97,0],[58.14,24.97,0],[58.74,26.38,0],[57.97,27.63,0],[59.18,25.17,0],[58.33,25.32,0]];
const HSY=[[57.91,22.06,3],[59.23,23.51,3],[58.93,22.04,3],[58.77,23.46,3],[59.51,26.53,3],[59.44,24.57,3],[58.14,26.11,3],[58.34,26.78,3],[58.12,27.52,3],[58.02,24.45,3],[59.67,25.69,3],[58.16,22.23,3],[58.12,23.98,3],[58.39,24.33,3],[58.57,27.21,3],[58.42,26.24,3],[57.84,26.98,3],[58.63,25.98,3],[59.02,26.22,3],[58.81,25.59,3],[59.43,26.98,2],[58.48,21.87,2],[58.53,22.69,2],[59.16,25.66,2],[58.21,25.53,2],[59.13,23.87,2],[58.64,25.19,2],[58.84,26.94,2],[59.18,24.81,1],[58.98,24.73,1],[57.83,26.53,1],[58.57,24.92,1],[59.41,27.28,1],[58.17,24.93,1],[58.72,22.61,1],[59.01,25.48,1],[58.43,25.03,1],[57.95,27.64,0],[59.36,28.18,0],[57.91,26.33,0]];
const HG='style="fill:#6c7f74"';
const hsDots=(l,k)=>l.map(([a,b,v],i)=>{const [x,y]=geo('ee',[a,b]);return `<circle cx="${x}" cy="${y}" r="${[4,5,6.5,8.5][v]}" fill="${HSC[v]}" stroke="#fff" stroke-width="1.3" ${k?an(k,`animation-delay:${i*12}ms`,'ctr'):''}/>`}).join('');
const hsRow=(y,n,sc,m)=>`<rect x="14" y="${y}" width="34" height="26" rx="7" fill="#0f5132"/>${T(31,y+17.5,12,sc,`${B} ${M} style="fill:#fff"`)}${T(56,y+12,11,n,'font-weight="600"')}${T(56,y+24,8.5,m,HG)}<line x1="14" y1="${y+32}" x2="186" y2="${y+32}" stroke="#eef2ef"/>`;
const hsBox=(inner,attr='')=>`<g ${attr}><rect x="4" y="90" width="192" height="206" rx="10" fill="#fff" stroke="#dde4df"/>${inner}</g>`;
const hsX=(y=108)=>`<circle cx="180" cy="${y}" r="9" fill="#eef2ef"/><path d="M177 ${y-3}l6 6M183 ${y-3}l-6 6" stroke="#4a5852" stroke-width="1.5" stroke-linecap="round"/>`;
const HSL=[['S&otilde;rve s&auml;&auml;r','56','Saaremaa &middot; 56 vaatlusp&auml;eva'],['Kuressaare','46','Saaremaa &middot; 70 vaatlusp&auml;eva'],['Rahuste','45','Saaremaa &middot; 27 vaatlusp&auml;eva'],['T&uuml;rju','45','Saaremaa &middot; 31 vaatlusp&auml;eva']];
const HSLY=[['S&otilde;rve s&auml;&auml;r','174','Saaremaa &middot; 550 vaatlusp&auml;eva'],['P&otilde;&otilde;saspea neem','149','L&auml;&auml;nemaa &middot; 1091 vaatlusp&auml;eva'],['Riguldi','148','L&auml;&auml;nemaa &middot; 536 vaatlusp&auml;eva'],['Ristna','148','Hiiumaa &middot; 322 vaatlusp&auml;eva']];
const hsList=(l,y0,n)=>l.slice(0,n).map((r,i)=>hsRow(y0+i*36,r[0],r[1],r[2])).join('');
/* one month button; on = always on, k = turns on */
const hsMon=(y)=>'JVMAMJJASOND'.split('').map((c,i)=>{const on=i===0||i===11,x=12+i*14.8;return `<rect x="${x}" y="${y}" width="13" height="18" rx="4" fill="${on?'#2d7a4b':'#eef2ef'}" ${on?'':an('colA','--c0:#eef2ef;--c1:#2d7a4b')}/>`+T(x+6.5,y+12.5,8,c,`font-weight="600" ${M} ${on?'style="fill:#fff"':an('colA','--c0:#4a5852;--c1:#fff')}`)}).join('');
/* Paljassaare in May and June: [lat, lon, days, habitat, days with Oobik] */
const HSP=[[59.4722,24.7087,4,'n',5],[59.4718,24.7185,22,'m'],[59.4717,24.7219,34,'v'],[59.4741,24.7078,21,'v'],[59.4746,24.7136,25,'m',6],[59.4735,24.7168,37,'m',15],[59.4734,24.7228,23,'m'],[59.4769,24.7041,18,'n'],[59.4765,24.7076,67,'n',2],[59.476,24.7119,80,'n',6],[59.4762,24.7174,9,'m'],[59.4782,24.7026,44,'n',4],[59.4788,24.7077,21,'v'],[59.4787,24.712,51,'n',3],[59.4808,24.702,24,'v'],[59.4816,24.7076,37,'v'],[59.481,24.7112,28,'n'],[59.483,24.7077,69,'v'],[59.4859,24.7073,18,'v'],[59.4883,24.7071,2,'v']];
const hs=[
 {t:'Leia hea linnukoht',p:'K&uuml;lgriba nupp &bdquo;Linnukohad&ldquo; n&auml;itab, kust leiad k&otilde;ige rohkem liike. Suurem ja tumedam ring t&auml;hendab rohkem liike. &Uuml;ks vaatlusp&auml;ev on &uuml;he vaatleja p&auml;ev &uuml;hes kohas.',vb:'0 0 320 290',
  d:()=>side(search()+sbBar(ON('Linnukohad'))+`<g ${an('outA')}>${sbRows()}</g>`+hsBox(T(14,111,13,'Linnukohad',B)+hsX()+T(14,132,10,'Liigirikkamad kohad',B)+T(14,144,8,'Mitu liiki v&otilde;id n&auml;ha 20 vaatlusp&auml;evaga',HG)+hsList(HSL,152,4),an('inA')))+
   MAP('ee',`<g ${an('outA')}>${stdPins()}</g>`+hsDots(HSW,'popA'))+F1(...sbAt('Linnukohad'))},
 {t:'Vali kuud',p:'&bdquo;Praegu&ldquo; valib selle ja j&auml;rgmise kuu, &bdquo;Terve aasta&ldquo; k&otilde;ik kuud. Kuid saad valida ka &uuml;kshaaval. Nimekiri ja kaart muutuvad kohe.',vb:'0 60 320 235',
  d:()=>side(search()+sbBar()+hsBox(T(14,111,13,'Linnukohad',B)+hsX()+hsMon(122)+
    `<rect x="12" y="146" width="46" height="18" rx="9" fill="#222a26" ${an('colA','--c0:#222a26;--c1:#eef2ef')}/>${T(35,158.5,8.5,'Praegu',`font-weight="600" ${M} ${an('colA','--c0:#fff;--c1:#4a5852')}`)}`+
    `<rect x="64" y="146" width="60" height="18" rx="9" fill="#eef2ef" ${an('colA','--c0:#eef2ef;--c1:#222a26')}/>${T(94,158.5,8.5,'Terve aasta',`font-weight="600" ${M} ${an('colA','--c0:#4a5852;--c1:#fff')}`)}`+
    `<g ${an('outA')}>${hsList(HSL,174,3)}</g><g ${an('inA')}>${hsList(HSLY,174,3)}</g>`))+
   MAP('ee',`<g ${an('outA')}>${hsDots(HSW)}</g><g ${an('inA')}>${hsDots(HSY)}</g>`)+F1(94,155)},
 {t:'Vaata, millal minna',p:'Vajuta kohale nimekirjas v&otilde;i kaardil. N&auml;ed parimaid kuup&auml;evi ja seda, mitu liiki igal kuul n&auml;ha v&otilde;id.',vb:'0 60 320 235',
  d:()=>{const [x,y]=geo('ee',HSW[0]);const bm=[42,26,54,48,119,72,97,114,127,104,93,33];return side(search()+sbBar()+
   hsBox(T(14,111,13,'Linnukohad',B)+hsX()+T(14,132,10,'Liigirikkamad kohad',B)+hsList(HSL,144,4),an('outA'))+
   hsBox(T(14,106,8.5,'&lsaquo; K&otilde;ik kohad',`${B} style="fill:#2d7a4b"`)+hsX()+T(14,122,13,'S&otilde;rve s&auml;&auml;r',B)+T(14,134,8,'Saaremaa &middot; 218 liiki',HG)+T(14,152,10.5,'Millal minna?',B)+
    [['16.&ndash;30. mai',127],['29. aug&ndash;12. sept',131]].map(([d,n],i)=>`<rect x="${14+i*88}" y="159" width="84" height="30" rx="7" fill="#e8f3ec"/>${T(20+i*88,172,8.8,d,B)}${T(20+i*88,183,8,`umbes ${n} liiki`,HG)}`).join('')+
    T(14,204,7.6,'Mitu liiki v&otilde;id n&auml;ha 10 vaatlusp&auml;evaga',HG)+
    bm.map((v,i)=>{const h=v*.42,on=i===0||i===11,bx=14+i*14.4;return `<rect x="${bx}" y="${276-h}" width="12" height="${h}" rx="2" fill="${on?'#2d7a4b':'#a9d3b6'}" class="an bot" style="animation-name:eg-growA;animation-delay:${i*30}ms"/>${T(bx+6,273-h,6.6,v,`${M} style="fill:#4a5852"`)}${T(bx+6,287,7.5,'JVMAMJJASOND'[i],`${M} style="fill:#6c7f74"`)}`}).join(''),an('inA')))+
   MAP('ee',hsDots(HSW)+`<circle cx="${x}" cy="${y}" r="12.5" fill="none" stroke="#222a26" stroke-width="2.5" ${an('inA')}/>`)+F1(100,157)}},
 {t:'Vaata, kus linnud on',p:'Koha avamisel n&auml;itavad ringid, kus linde seal n&auml;hakse. V&auml;rv n&auml;itab, kas tegu on vee-, metsa- v&otilde;i niidulindudega. Vajuta linnule ja n&auml;ed ainult tema kohti.',vb:'0 60 355 235',
  d:()=>side(search()+sbBar()+hsBox(T(14,106,8.5,'&lsaquo; K&otilde;ik kohad',`${B} style="fill:#2d7a4b"`)+hsX()+T(14,122,13,'Paljassaare',B)+
    [['v','Vesi ja rand'],['m','Mets ja aed'],['n','Niit ja roostik']].map(([k,n],i)=>`<circle cx="19" cy="${138+i*13}" r="4" fill="${HSH[k]}"/>${T(28,141+i*13,8.5,n,'style="fill:#4a5852"')}`).join('')+
    T(14,186,10,'K&otilde;ige sagedamini n&auml;htud',B)+[['H&auml;nilane','ee'],['&Ouml;&ouml;bik'],['Tiigi-roolind']].map(([n],i)=>`<rect x="8" y="${192+i*33}" width="184" height="31" rx="7" fill="#fff" ${i===1?an('colA','--c0:#fff;--c1:#e8f3ec'):''}/>${AVC(26,207+i*33,11,n)}${T(44,211+i*33,11,n,'font-weight="600"')}`).join('')))+
   MAP('pal',HSP.map(([a,b,v,h,k])=>{const [x,y]=geo('pal',[a,b]),r=(4+Math.sqrt(v)*.75).toFixed(1);return `<circle cx="${x}" cy="${y}" r="${r}" fill="${HSH[h]}" fill-opacity=".9" stroke="#fff" stroke-width="1.5" ${an('outA')}/>`+(k?`<circle cx="${x}" cy="${y}" r="${(4.5+Math.sqrt(k)*1.5).toFixed(1)}" fill="${HSH.m}" stroke="#fff" stroke-width="1.5" ${an('popA','','ctr')}/>`:'')}).join(''))+F1(90,240,60,300)},
 {t:'Haruldused ja kaitsealused liigid',p:'Koha vaates n&auml;ed ka, millal on seal harulduste aeg ja mitmel aastal on neid n&auml;htud. Kaitsealustest liikidest n&auml;ed ainult nimesid, mitte t&auml;pset kohta.',vb:'0 60 320 235',still:'-3.9s',
  d:()=>side(search()+sbBar()+hsBox(T(14,106,8.5,'&lsaquo; K&otilde;ik kohad',`${B} style="fill:#2d7a4b"`)+hsX()+T(14,122,13,'Paljassaare',B)+T(14,140,10.5,'Harulduste aeg',B)+T(14,151,8,'Septembris ja oktoobris',HG)+
    [['Tundrakiur','parim aeg 10.&ndash;24. sept','4 aastal'],['V&ouml;&ouml;t-lehelind','parim aeg 19. sept&ndash;1. okt','2 aastal']].map(([n,m,a],i)=>`<g ${an('popA',`animation-delay:${i*150}ms`,'ctr')}>${AVC(26,170+i*30,11,n)}${T(43,167+i*30,10.5,n,'font-weight="600"')}${T(43,178+i*30,8,m,HG)}${T(186,167+i*30,8,a,`${HG} ${E}`)}</g>`).join('')+
    `<g ${an('inB')}>${T(14,232,10,'Kaitsealused liigid piirkonnas',B)}${T(14,243,8,'T&auml;pset kohta ei n&auml;idata.',HG)}${['Laululuik','V&auml;ikekoskel'].map((n,i)=>`<rect x="${14+i*88}" y="251" width="84" height="26" rx="13" fill="#eef2ef"/>${AVC(28+i*88,264,9,n)}${T(41+i*88,267.5,9,n,'font-weight="600"')}`).join('')}</g>`))+
   MAP('ee',hsDots(HSW)+(()=>{const [x,y]=geo('ee',[59.478,24.711]);return `<circle cx="${x}" cy="${y}" r="12.5" fill="none" stroke="#222a26" stroke-width="2.5"/>`})())},
];

/* ===== Euroopa ===== */
const euChips=()=>{let x=10,y=46,s='';[['K&otilde;ik',42],['Soome',12],['Rootsi',9],['L&auml;ti',6],['Leedu',4],['Poola',11]].forEach(([n,c],k)=>{const w=dec(n).length*5.6+22;if(x+w>192){x=10;y+=22}
  const on=k===0,tg=k===1;s+=`<rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="${on?'#2d7a4b':'#fff'}" stroke="${on||tg?'#2d7a4b':'#dde4df'}" ${on?an('colA','--c0:#2d7a4b;--c1:#fff'):tg?an('colA','--c0:#fff;--c1:#2d7a4b'):''}/>`+
  T(x+w/2,y+12.5,9.5,`${n} ${c}`,`font-weight="600" ${M} fill="${on?'#fff':'#222a26'}" ${on?an('colA','--c0:#fff;--c1:#222a26'):tg?an('colA','--c0:#222a26;--c1:#fff'):''}`);if(tg)euChips.soome=[x+w/2,y+9];x+=w+5});return s};
const eu=[
 {t:'Vali riik',p:'Riigi nupud k&uuml;lgriba &uuml;laosas j&auml;tavad alles &uuml;he riigi vaatlused. &bdquo;K&otilde;ik&ldquo; n&auml;itab k&otilde;iki riike.',vb:'0 0 300 270',
  d:()=>{const ch=euChips();const [cx,cy]=euChips.soome;const [fx,fy]=geo('eu',[61.8,26.0]);const L=[['Siidisaba','Soome &middot; t&auml;na','',1,0],['Habekakk','Rootsi &middot; eile','SR',0],['Stepikotkas','Poola &middot; 2 p','MR',0],['Lumekakk','Soome &middot; 3 p','R',1,-80],['Punanokk-vart','L&auml;ti &middot; 4 p','SR',0]];
   return side(search()+ch+L.map((r,k)=>`<g ${r[3]?(r[4]?an('slideA',`--dy:${r[4]}px`):''):an('outA')}>${row(96+k*40,r[0],r[1],{plain:1,rar:r[2]})}</g>`).join(''))+
    MAP('eu',`<ellipse cx="${fx}" cy="${fy}" rx="46" ry="66" fill="#2d7a4b" fill-opacity=".22" stroke="#2d7a4b" stroke-width="2" ${an('inA')}/>`+PIN('eu','Helsinki','Siidisaba')+PIN('eu','Kuopio','Lumekakk')+`<g ${an('outA')}>${PIN('eu','Stockholm','Habekakk')+PIN('eu','Gdansk','Stepikotkas')+PIN('eu','Riga','Punanokk-vart')}</g>`)+F1(cx,cy)}},
 {t:'Riigiti v&otilde;i uusim riik',p:'Valik &bdquo;M&auml;rgised&ldquo; m&auml;&auml;rab, kas liigil on m&auml;rk igas riigis v&otilde;i ainult seal, kus teda viimati n&auml;hti.',vb:'0 0 300 250',
  d:()=>{const [hx,hy]=at('eu','Helsinki'),[sx,sy]=at('eu','Stockholm'),[rx,ry]=at('eu','Riga');
   return side(search()+T(14,58,10.5,'M&auml;rgised','font-weight="600"')+`<rect x="14" y="64" width="128" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><g ${an('slideA','--dx:62px')}><rect x="16" y="66" width="62" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/></g>`+
   T(47,80,9.5,'Riigiti',`font-weight="600" ${M}`)+T(110,80,9.5,'Uusim riik',`font-weight="600" ${M}`)+
   row(100,'Siidisaba','3 riiki &middot; uusim Soome',{plain:1})+row(140,'Habekakk','2 riiki &middot; uusim Rootsi',{plain:1,rar:'SR'}))+
   MAP('eu',PIN('eu','Helsinki','Siidisaba',{badge:`<circle cx="${hx}" cy="${hy}" r="16.5" fill="none" stroke="#2d7a4b" stroke-width="2.2" ${an('popA','','ctr')}/>`})+`<g ${an('outA')}>${PIN('eu','Stockholm','Siidisaba')+PIN('eu','Riga','Siidisaba')}</g>`+
   `<g ${an('outA')}>${pill(hx-18,hy+15,'Soome','#fff','#222a26',36)}${pill(sx-18,sy+15,'Rootsi','#fff','#222a26',36)}${pill(rx-14,ry+15,'L&auml;ti','#fff','#222a26',28)}</g>`)+F1(110,76)}},
 {t:'Liigi kaart',p:'M&auml;rgile vajutades n&auml;ed riiki, kohta, vaatluste arvu ja seda, kas liik on r&auml;ndel. Nupp &bdquo;Ava eBirdis&ldquo; avab vaatluse eBirdis.',vb:'200 0 280 290',
  d:()=>{const [hx,hy]=at('eu','Helsinki');return side(search()+plainRows([['Siidisaba','Soome &middot; t&auml;na'],['Habekakk','Rootsi &middot; eile','SR'],['Stepikotkas','Poola &middot; 2 p','MR']]))+
   MAP('eu',PIN('eu','Helsinki','Siidisaba')+PIN('eu','Stockholm','Habekakk')+PIN('eu','Gdansk','Stepikotkas'))+
   panel(222,96,240,156,AVC(248,122,14,'Siidisaba')+T(270,120,13,'Siidisaba',B)+pill(270,126,'r&auml;ndel','#e4f1e8','#1f5a36')+
    [['Riik','Soome'],['vaatlust 7 p','14'],['r&auml;ndel','s&uuml;gis']].map(([l,v],k)=>`<rect x="${234+k*76}" y="146" width="70" height="40" rx="8" fill="#f2f8f4"/>${T(242+k*76,161,8.5,l,G)}${T(242+k*76,178,12,v,B)}`).join('')+
    `<rect x="234" y="200" width="134" height="32" rx="8" fill="${TEAL}" ${an('colB','--c0:#00897b;--c1:#00695f')}/>${T(301,220,11,'Ava eBirdis',`${B} ${M} fill="#fff"`)}
    <rect x="376" y="200" width="38" height="32" rx="8" fill="#fff" stroke="#dde4df"/><rect x="388" y="208" width="11" height="13" rx="2" fill="none" stroke="#4a5852" stroke-width="1.4"/><rect x="392" y="212" width="11" height="13" rx="2" fill="#fff" stroke="#4a5852" stroke-width="1.4"/>`,an('popA','','ctr'))+F2(hx,hy,301,216)}},
 {t:'Mitu allikat, &uuml;ks m&auml;rk',p:'Sama vaatlus eBirdist, Tarsigerist v&otilde;i LOFK-ist on kaardil &uuml;ks m&auml;rk. Katkendjoonega m&auml;rk t&auml;hendab ligikaudset asukohta.',vb:'200 0 280 290',
  d:()=>{const [kx,ky]=at('eu','Klaipeda');const S=[['eBird',TEAL,-30,-10],['Tarsiger','#6d5bd0',26,-16],['LOFK','#b45309',4,26]];const [bx,by]=at('eu','Bialowieza');
   return side(search()+plainRows([['Stepikotkas','Leedu &middot; t&auml;na','MR'],['Habekakk','L&auml;ti &middot; eile','SR'],['Siidisaba','Soome &middot; 2 p']]))+
    MAP('eu',S.map(([n,c,dx,dy])=>`<g ${an('slideA',`--dx:${-dx}px;--dy:${-dy}px`)}>${PIN('eu',[kx+dx,ky+dy],'Stepikotkas',{eb:0,badge:`<circle cx="${kx+dx}" cy="${ky+dy}" r="12" fill="none" stroke="${c}" stroke-width="3"/>`})}</g><g ${an('outA')}>${pill(kx+dx-22,ky+dy+14,n,'#fff',c,44)}</g>`).join('')+
    `<g ${an('popA','','ctr')}><circle cx="${kx}" cy="${ky}" r="17" fill="none" stroke="#222a26" stroke-width="2"/></g>`+
    `<g ${an('popB','','ctr')}><circle cx="${bx}" cy="${by}" r="24" fill="rgba(180,83,9,.14)" stroke="#b45309" stroke-width="1.8" stroke-dasharray="4 3"/>${PIN('eu','Bialowieza','Habekakk')}${pill(bx-29,by+18,'ligikaudne','#fff','#8a4b06',58)}</g>`)+
    panel(214,40,200,70,T(228,62,12,'Stepikotkas',B)+T(228,78,9,'allikad',G)+pill(228,84,'eBird',TEAL,'#fff',40)+pill(272,84,'Tarsiger','#6d5bd0','#fff',52)+pill(328,84,'LOFK','#b45309','#fff',40),an('popB','','ctr'))}},
 {t:'Mitu liiki &uuml;hes kohas',p:'Kui samas kohas on mitu liiki, on kaardil &uuml;ks m&auml;rk ja selle juures arv &bdquo;+N&ldquo;. Vajuta m&auml;rgile ja liigid asetuvad ringikujuliselt selle &uuml;mber.',vb:'200 0 280 290',
  d:()=>{const [cx,cy]=at('eu','Eesti');const D=[[-46,-34,'Siidisaba'],[46,-34,'Habekakk'],[-46,34,'Lumekakk'],[46,34,'Talvike']];
   return side(search()+plainRows([['Siidisaba','Eesti &middot; t&auml;na'],['Habekakk','Eesti &middot; t&auml;na','SR'],['Lumekakk','Eesti &middot; t&auml;na','R'],['Talvike','Eesti &middot; t&auml;na']]))+
    MAP('eu',D.map(([dx,dy])=>`<line x1="${cx}" y1="${cy}" x2="${cx+dx}" y2="${cy+dy}" stroke="#222a26" stroke-width="1.4" ${an('inA')}/>`).join('')+
    D.map(([dx,dy,n])=>`<g ${an('slideA',`--dx:${dx}px;--dy:${dy}px`)}>${PIN('eu',[cx,cy],n)}</g><g ${an('inA')}><rect x="${cx+dx-30}" y="${cy+dy+(dy<0?-30:16)}" width="60" height="14" rx="7" fill="#fff"/>${T(cx+dx,cy+dy+(dy<0?-20:26),9,n,`font-weight="600" ${M}`)}</g>`).join('')+
    `<g ${an('outA')}>${PIN('eu',[cx,cy],'Siidisaba')}<circle cx="${cx+11}" cy="${cy-11}" r="8" fill="#222a26" stroke="#fff" stroke-width="1.5"/>${T(cx+11,cy-7.5,8.5,'+3',`${B} ${M} fill="#fff"`)}</g>`)+F1(cx,cy)}},
 {t:'GPS-saatjaga linnud',p:'L&uuml;liti &bdquo;GPS-saatjaga linnud&ldquo; n&auml;itab saatjaga lindude viimast asukohta. Tundlike liikide t&auml;pset asukohta ei n&auml;idata.',vb:'0 40 300 220',
  d:()=>side(search()+T(14,60,10,'Filtrid',`${B} ${G}`)+
   [['Ainult viimased 7 p&auml;eva',1],['Ainult haruldased',0],['Peida n&auml;htud liigid',1]].map(([n,on],k)=>{const y=72+k*30;return T(14,y+12,10,n)+`<rect x="156" y="${y}" width="30" height="16" rx="8" fill="${on?'#2d7a4b':'#dde4df'}"/><circle cx="${on?178:164}" cy="${y+8}" r="6" fill="#fff"/>`}).join('')+
   T(14,174,10,'GPS-saatjaga linnud','font-weight="600"')+pill(118,163,'Uus','#fdf3e4','#8a4b06',26)+sw(156,162,...SWON)+
   `<line x1="10" y1="196" x2="190" y2="196" stroke="#eef2ef"/>`)+
   MAP('eu',[[[63.6,24.4],'Sookurg'],[[59.1,22.3],'Hallhaigur'],[[57.9,26.8],'Kiivitaja'],[[54.9,23.0],'Sookurg'],[[56.4,16.5],'Hallhaigur']].map(([ll,n],k)=>{const [x,y]=geo('eu',ll);return `<g ${an('popA',`animation-delay:${k*90}ms`,'ctr')}><path d="M${x-34} ${y+20}q16-22 34-20" fill="none" stroke="#1f5a36" stroke-width="1.8" stroke-dasharray="3 3"/>${AVC(x,y,10,n,{ring:'#fff',rw:2.5})}</g>`}).join(''))+F1(171,170)},
];

/* ===== Rariliin ===== */
const RL=[['Habekakk','t&auml;na &middot; Tartumaa','SR',0,'Tartumaa'],['Stepikotkas','eile &middot; Saaremaa','MR',1,'Saaremaa'],['Lumekakk','2 p &middot; Hiiumaa','R',0,'Hiiumaa'],['Mustlagle','3 p &middot; P&auml;rnumaa','R',1,'Parnumaa'],['Punanokk-vart','5 p &middot; L&auml;&auml;nemaa','SR',0,'Laanemaa']];
const rl=[
 {t:'Haruldused &uuml;hes nimekirjas',p:'Rariliin n&auml;itab Eesti haruldaste liikide v&auml;rskeimaid vaatlusi Elurikkusest ja eBirdist. Pildi nurgas on haruldusaste R, SR v&otilde;i MR.',vb:'0 0 320 260',
  d:()=>side(search()+RL.map((r,k)=>`<g ${an('inA',`animation-delay:${-1100+k*220}ms`)}>${row(56+k*40,r[0],r[1],{plain:1,rar:r[2],eb:r[3]})}</g>`).join(''))+
   MAP('ee',RL.map((r,k)=>`<g ${an('popA',`animation-delay:${-1100+k*220}ms`,'ctr')}>${PIN('ee',r[4],r[0],{eb:r[3]})}</g>`).join(''))},
 {t:'Viimased vaatlused',p:'Kaardi avamisel n&auml;ed viimase seitsme p&auml;eva haruldusi. Liigi nimele vajutades liigub kaart selle vaatluseni.',vb:'200 0 280 290',
  d:()=>{const [tx,ty]=at('ee','Tartumaa');const dx=330-tx,dy=190-ty;
   return MAP('ee',RL.map(r=>PIN('ee',r[4],r[0],{eb:r[3],fresh:r[0]==='Habekakk'})).join(''),90,an('slideA',`--dx:${dx}px;--dy:${dy}px`))+side(search()+plainRows(RL.map(r=>[r[0],r[1],r[2],r[3]])))+
   panel(214,16,252,118,T(228,38,12.5,'Viimased vaatlused',B)+T(228,52,9.5,'viimase 7 p&auml;eva jooksul',G)+
    `<rect x="228" y="62" width="104" height="22" rx="11" fill="#e4f1e8" stroke="#2d7a4b"/>${T(280,77,10,'Habekakk &middot; uusim',`font-weight="600" ${M}`)}`+
    `<rect x="338" y="62" width="76" height="22" rx="11" fill="#fff" stroke="#dde4df"/>${T(376,77,10,'Stepikotkas',`font-weight="600" ${M}`)}`+
    `<rect x="228" y="88" width="66" height="22" rx="11" fill="#fff" stroke="#dde4df"/>${T(261,103,10,'Lumekakk',`font-weight="600" ${M}`)}`+
    T(228,126,9,'&Auml;ra t&auml;na teavitust rohkem kuva',`${G} text-decoration="underline"`),an('outA'))+
   panel(250,92,176,70,AVC(268,112,9,'Habekakk')+T(282,116,12,'Habekakk',B)+pill(346,105,'SR','#222a26','#fff',24)+T(264,134,9.5,'Koht &middot; Tartumaa',G)+T(264,150,9.5,'Isendeid &middot; 1',G),an('popB','','ctr'))+F1(270,73)}},
 {t:'Allikas ja j&auml;rjestus',p:'Filtrite all saad valida allika: k&otilde;ik, Elurikkus v&otilde;i eBird. J&auml;rjestuseks vali uusimad ees v&otilde;i t&auml;hestiku j&auml;rgi.',vb:'0 44 300 250',
  d:()=>side(search()+T(14,72,10,'Allikas','font-weight="600"')+`<rect x="62" y="56" width="128" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><g ${an('slideA','--dx:84px')}><rect x="64" y="58" width="40" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/></g>`+
   T(84,72,9,'K&otilde;ik',`font-weight="600" ${M}`)+T(126,72,9,'Elurikkus',`font-weight="600" ${M}`)+T(168,72,9,'eBird',`font-weight="600" ${M}`)+
   T(14,102,10,'J&auml;rjestus','font-weight="600"')+`<rect x="62" y="86" width="128" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><g ${an('slideB','--dx:62px')}><rect x="64" y="88" width="62" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/></g>`+
   T(95,102,9,'Uusim enne',`font-weight="600" ${M}`)+T(158,102,9,'T&auml;hestikuline',`font-weight="600" ${M}`)+
   `<g ${an('slideB','--dy:40px')}>${row(120,'Stepikotkas','eile &middot; Saaremaa',{plain:1,rar:'MR',eb:1})}</g>`+
   `<g ${an('outA')}>${row(160,'Habekakk','t&auml;na &middot; Tartumaa',{plain:1,rar:'SR'})}${row(240,'Lumekakk','2 p &middot; Hiiumaa',{plain:1,rar:'R'})}</g>`+
   `<g ${an('slideA','--dy:-40px')}><g ${an('slideB','--dy:-40px')}>${row(200,'Mustlagle','3 p &middot; P&auml;rnumaa',{plain:1,rar:'R',eb:1})}</g></g>`)+
   MAP('ee',PIN('ee','Saaremaa','Stepikotkas',{eb:1})+PIN('ee','Parnumaa','Mustlagle',{eb:1})+`<g ${an('outA')}>${PIN('ee','Tartumaa','Habekakk')+PIN('ee','Hiiumaa','Lumekakk')}</g>`)+F2(168,68,158,98)},
 {t:'Talverarid',p:'Talverarid on liigid, mis on Eestis haruldased ainult talvel. Nende vaatlused 1. detsembrist veebruari l&otilde;puni on nimekirjas eraldi jaotises. L&uuml;liti n&auml;itab v&otilde;i peidab need.',vb:'0 0 300 300',
  d:()=>side(search()+plainRows(RL.slice(0,2).map(r=>[r[0],r[1],r[2],r[3]]))+`<rect x="0" y="140" width="200" height="34" fill="#f2f8f4"/>`+flake(20,157)+T(32,161,10.5,'Talverarid','font-weight="600"')+sw(156,149,...SWON)+
   `<g ${an('inA')}>${T(14,196,10,'Talverarid',`${B} fill="#3b5f86"`)}</g>`+
   [['Habekakk','Talvine teade','SR'],['Lumekakk','Talvine teade','R']].map((r,k)=>`<g ${an('popA',`animation-delay:${k*140}ms`,'ctr')}>${AVC(26,218+k*40,12,r[0])}${T(46,215+k*40,12,r[0],'font-weight="600"')}${pill(46,221+k*40,r[1],'#e8f0fa','#3b5f86')}</g>`).join(''))+
   MAP('ee',PIN('ee','Tartumaa','Habekakk')+PIN('ee','Saaremaa','Stepikotkas',{eb:1})+[['Voru','Habekakk'],['Laanemaa','Lumekakk']].map(([k,n],i)=>{const [x,y]=at('ee',k);return `<g ${an('popA',`animation-delay:${i*140}ms`,'ctr')}>${PIN('ee',k,n,{badge:`<circle cx="${x+11}" cy="${y-11}" r="7" fill="#fff" stroke="#3b5f86"/>${flake(x+11,y-11)}`})}</g>`}).join(''))+F1(171,157)},
 {t:'Ligikaudne asukoht',p:'Tundliku leiu m&auml;rk on katkendjoonega ja n&auml;itab ainult ligikaudset kohta. T&auml;pse asukoha korral avab nupp &bdquo;Ava Waze\'is&ldquo; teekonna.',vb:'200 0 280 290',
  d:()=>{const [ax,ay]=at('ee','Tartumaa'),[ex,ey]=at('ee','Hiiumaa');
   return side(search()+plainRows(RL.slice(0,4).map(r=>[r[0],r[1],r[2],r[3]])))+
   MAP('ee',`<circle cx="${ax}" cy="${ay}" r="28" fill="rgba(108,127,116,.22)" stroke="#4a5852" stroke-width="1.6" stroke-dasharray="4 3"/>`+
    `<g opacity=".75">${AVC(ax,ay,12,'Habekakk')}</g><circle cx="${ax}" cy="${ay}" r="12" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 3"/>`+PIN('ee','Hiiumaa','Lumekakk'))+
   panel(ax-150,ay+20,172,78,T(ax-136,ay+42,12,'Habekakk',B)+T(ax-136,ay+60,9.5,'Vald &middot; Tartu vald',G)+T(ax-136,ay+84,9.5,'ligikaudne asukoht',`${G} font-style="italic"`),an('midA'))+
   panel(ex+8,ey+18,172,96,T(ex+22,ey+40,12,'Lumekakk',B)+T(ex+22,ey+58,9.5,'Koht &middot; Hiiumaa',G)+`<rect x="${ex+22}" y="${ey+72}" width="120" height="30" rx="8" fill="#33ccff"/>${T(ex+82,ey+91,10.5,'Ava Waze\'is',`${B} ${M} fill="#0b2a3a"`)}`,an('inB'))+F2(ax,ay,ex,ey)}},
];


/* ===== &Uuml;levaade ===== */
const ulevaade=[
 {t:'&Uuml;levaade l&uuml;hidalt',p:'&Uuml;levaade koondab viimase kahe n&auml;dala haruldused Eestis ja naabermaades. &Uuml;lal on nende arv. &Uuml;levaade uueneb kaks korda p&auml;evas.',vb:'90 0 300 300',
  d:()=>OVHEAD({tile:i=>an('popA',`animation-delay:${i*120}ms`,'ctr')})+T(96,122,9.5,'Habekakk on Tartumaal juba kolmandat p&auml;eva.',`fill="#4a5852" ${an('inA')}`)+
   `<g transform="translate(0 18)">${tabsRow(116,OVT,0)}</g>`+
   OCARD(166,'Habekakk','Super rari','Tartumaa &middot; t&auml;na &middot; Elurikkus',{attr:an('inA','animation-delay:150ms')})+OCARD(234,'Stepikotkas','Mega rari','Saaremaa &middot; eile &middot; eBird',{attr:an('inA','animation-delay:300ms')})},
 {t:'Eesti haruldused',p:'Vahekaardil &bdquo;Eesti&ldquo; on viimase kahe n&auml;dala haruldused. Nupp &bdquo;N&auml;ita kaardil&ldquo; n&auml;itab vaatlust kaardil.',vb:'90 0 300 300',
  d:()=>OVHEAD()+tabsRow(110,OVT,0)+OCARD(142,'Habekakk','Super rari','Tartumaa &middot; t&auml;na &middot; Elurikkus',{btnAttr:an('colA')})+OCARD(210,'Stepikotkas','Mega rari','Saaremaa &middot; eile &middot; eBird')+
   MINIMAP(110,128,260,150,'Tartumaa','Habekakk',an('popB','','ctr'))+F1(334,189)},
 {t:'Euroopa haruldused',p:'Vahekaardil &bdquo;Euroopa&ldquo; on haruldused naaberriikidest ja mujalt Euroopast.',vb:'90 0 300 300',
  d:()=>{const L=tabX(OVT);return OVHEAD()+tabsRow(110,OVT,0,{under:()=>`<g ${an('slideA',`--dx:${L[1].x-L[0].x}px`)}><rect x="${L[0].x}" y="130" width="${L[1].w}" height="2.5" rx="1" fill="#2d7a4b"/></g>`})+
   `<g ${an('outA')}>${OCARD(142,'Habekakk','Super rari','Tartumaa &middot; t&auml;na &middot; Elurikkus')+OCARD(210,'Stepikotkas','Mega rari','Saaremaa &middot; eile &middot; eBird')}</g>`+
   `<g ${an('inA')}>${OCARD(142,'Lumekakk','Super rari','Soome &middot; t&auml;na &middot; eBird')+OCARD(210,'Punanokk-vart','Rari','L&auml;ti &middot; eile &middot; eBird')}</g>`+F1(L[1].x+L[1].w/2,124)}},
 {t:'T&otilde;en&auml;osus',p:'Ennustus jagab liigid kolme r&uuml;hma: &bdquo;Juba Eestis&ldquo;, &bdquo;L&auml;henemas&ldquo; ja &bdquo;Hooaeg&ldquo;. Protsent n&auml;itab v&otilde;imalust liiki Eestis n&auml;ha.',vb:'90 0 300 300',pr:1,
  d:()=>{const G3=[['Juba Eestis','Habekakk','Tartumaa &middot; 3 p&auml;eva',60,'V&otilde;imalus, et lind on veel leitav'],['L&auml;henemas','Stepikotkas','L&auml;ti &middot; Kaugus 140 km',25,'V&otilde;imalus n&auml;ha Eestis j&auml;rgmise 2 n&auml;dala jooksul'],['Hooaeg','Lumekakk','Hooaeg: 6 eri aastal',12,'Mitmel aastal igal kuul n&auml;htud']];
   return OVHEAD()+tabsRow(110,OVT,2)+G3.map(([g,n,meta,pc,why],k)=>{const y=140+k*53;
    return `<g ${an('inA',`animation-delay:${k*140}ms`)}>${T(96,y+9,8.5,g,`${B} fill="#534AB7"`)}<rect x="96" y="${y+13}" width="288" height="38" rx="9" fill="#fff" stroke="#dde4df"/>${AVC(114,y+32,11,n)}`+
     T(132,y+28,10.5,n,B)+T(132,y+42,8,meta,G)+`<rect x="330" y="${y+21}" width="46" height="20" rx="10" fill="#efeefb"/>`+T(353,y+35,10,'~'+pc+'%',`${B} ${M} fill="#534AB7"`)+
     (k===2?[2,3,1,0,0,0,0,0,0,1,4,5].map((v,j)=>`<rect x="${250+j*6}" y="${y+44-v*2.4}" width="4" height="${v*2.4+1}" rx="1" fill="${j===11?'#534AB7':'#cfcbf2'}"/>`).join(''):'')+`</g>`}).join('')}},
 {t:'Hinda ennustust',p:'Ennustuse juures vasta k&uuml;simusele &bdquo;Kas ennustus oli &otilde;ige?&ldquo;. L&uuml;hike m&auml;rkus aitab j&auml;rgmist ennustust parandada.',vb:'90 0 300 300',pr:1,
  d:()=>{const R=[['&otilde;ige','#059669'],['osaliselt','#f59e0b'],['vale','#dc2626'],['v&otilde;imatu','#78716c']];
   return OVHEAD()+tabsRow(110,OVT,2)+`<rect x="96" y="140" width="288" height="152" rx="10" fill="#fff" stroke="#dde4df"/>${AVC(120,164,14,'Habekakk')}`+T(142,162,11.5,'Habekakk',B)+T(142,177,9,'Tartumaa &middot; Juba Eestis',G)+
    `<rect x="330" y="152" width="46" height="20" rx="10" fill="#efeefb"/>`+T(353,166,10,'~60%',`${B} ${M} fill="#534AB7"`)+
    T(108,204,9.5,'Kas ennustus oli &otilde;ige?',B)+
    R.map(([l,c],i)=>{const x=108+i*67;return `<rect x="${x}" y="212" width="62" height="22" rx="7" fill="#fff" stroke="#dde4df" ${i===0?an('colA',`--c0:#fff;--c1:${c}`):''}/><circle cx="${x+11}" cy="223" r="3" fill="${c}" ${i===0?an('colA',`--c0:${c};--c1:#fff`):''}/>`+T(x+18,226.5,8.5,l,`font-weight="600" ${i===0?an('colA','--c0:#222a26;--c1:#fff'):''}`)}).join('')+
    `<g ${an('inB')}><rect x="108" y="244" width="264" height="34" rx="7" fill="#fff" stroke="#dde4df"/>${T(116,258,8.5,'Miks? L&uuml;hike m&auml;rkus j&otilde;uab j&auml;rgmise',G)}${T(116,270,8.5,'ennustuse koostamisel Sonnetile.',G)}</g>`+F1(139,223)}},
 {t:'Naabermaad ja saabujad',p:'Vahekaardil &bdquo;Naabermaad&ldquo; on naaberriikide hiljutised haruldused. Jaanuarist juulini lisandub vahekaart &bdquo;Saabujad&ldquo;.',vb:'90 0 300 300',pr:1,
  d:()=>{const L5=[['Eesti'],['Euroopa'],['Saabujad',null,1],['T&otilde;en&auml;osus',null,1],['Naabermaad',null,1]];const L=tabX(L5);
   return OVHEAD()+tabsRow(110,L5,4,{attrs:[0,0,an('popB','','ctr')]})+
    [['Stepikotkas','L&auml;ti &middot; eile &middot; LOFK'],['Lumekakk','Soome &middot; 2 p &middot; Tiira'],['Punanokk-vart','Leedu &middot; 3 p &middot; eBird']].map(([n,m],k)=>OCARD(142+k*50,n,'',m,{h:44,btn:0,attr:an('inA',`animation-delay:${k*120}ms`)})).join('')+
    `<g ${an('popB','','ctr')}><rect x="${L[2].x-2}" y="106" width="${L[2].w+4}" height="30" rx="8" fill="none" stroke="#b45309" stroke-width="1.6" stroke-dasharray="4 3"/></g>`+F1(L[4].x+L[4].w/2,124)}},
];

/* ===== Uudised ===== */
const uudised=[
 {t:'Uudised &uuml;hes kohas',p:'Uudised tulevad EO&Uuml;-lt ja naaberriikide linnu&uuml;hingutelt. Allika nupp j&auml;tab alles &uuml;he allika uudised.',vb:'90 0 300 300',
  d:()=>{const ch=srcChips(44,-1,{bg:[an('colA','--c0:#fff;--c1:#2d7a4b')],tx:[an('colA','--c0:#222a26;--c1:#fff')]});const [ex,ey]=srcChips.eou;
   return PAGE('Uudised')+ch+SRCH(74)+TRICON(352,75)+
    NCARD(110,'Rasvatihane','Talvine linnuvaatlus algab jaanuaris','EO&Uuml; &middot; 2 p')+
    `<g ${an('outA')}>${NCARD(172,'Siidisaba','Siidisabasid on Soomes tavalisest rohkem','BirdLife Suomi &middot; 3 p')}</g>`+
    `<g ${an('slideA','--dy:-62px')}>${NCARD(234,'Kiivitaja','EO&Uuml; kutsub linnuretkele Matsallu','EO&Uuml; &middot; 5 p')}</g>`+F1(ex,ey)}},
 {t:'Eestikeelne t&otilde;lge',p:'Naabermaade uudised on t&otilde;lgitud eesti keelde. Artiklis saad nupuga vahetada t&otilde;lke ja originaali.',vb:'90 0 300 300',pr:1,
  d:()=>PAGE('Uudised')+T(96,58,8.5,'BirdLife Suomi &middot; 3 p',G)+
   `<g ${an('outA')}>${T(96,80,14,'Siidisabasid on Soomes',B)}${T(96,98,14,'tavalisest rohkem',B)}</g><g ${an('inA')}>${T(96,80,14,'Tilhi&auml; on Suomessa',B)}${T(96,98,14,'tavallista enemm&auml;n',B)}</g>`+
   `<rect x="290" y="44" width="94" height="22" rx="11" fill="#e4f1e8" ${an('colA','--c0:#e4f1e8;--c1:#fff')} stroke="#dde4df"/>`+
   `<g ${an('outA')}>${T(337,59,9,'eesti keeles',`font-weight="600" ${M} fill="#2d7a4b"`)}</g><g ${an('inA')}>${T(337,59,9,'originaal',`font-weight="600" ${M}`)}</g>`+
   `<rect x="96" y="112" width="288" height="96" rx="10" fill="#dde4df"/><image href="${esc(avUrl('Siidisaba'))}" x="96" y="112" width="288" height="96" preserveAspectRatio="xMidYMid slice" clip-path="url(#egTile)"/>`+
   [0,1,2,3].map(k=>`<rect x="96" y="${222+k*16}" width="${[288,270,280,170][k]}" height="7" rx="3.5" fill="#e6ebe8"/>`).join('')+F1(337,55)},
 {t:'Viimased ja arhiiv',p:'Vaade &bdquo;Viimased&ldquo; n&auml;itab viimase kahe n&auml;dala uudiseid. Vanemad uudised liiguvad ise vaatesse &bdquo;Arhiiv&ldquo;.',vb:'90 0 300 300',
  d:()=>PAGE('Uudised')+`<rect x="96" y="44" width="150" height="26" rx="8" fill="#eef2ef"/><rect x="99" y="47" width="72" height="20" rx="6" fill="#fff" ${an('outA')}/><rect x="171" y="47" width="72" height="20" rx="6" fill="#fff" ${an('inA')}/>`+
   T(135,61,9.5,'Viimased','font-weight="600" text-anchor="middle"')+T(207,61,9.5,'Arhiiv','font-weight="600" text-anchor="middle"')+
   `<g ${an('outA')}>${NCARD(82,'Rasvatihane','Talvine linnuvaatlus algab jaanuaris','EO&Uuml; &middot; 2 p')}${NCARD(144,'Siidisaba','Siidisabasid on Soomes tavalisest rohkem','BirdLife Suomi &middot; 3 p')}</g>`+
   `<g ${an('inA')}>${NCARD(82,'Sookurg','S&uuml;gisr&auml;nde kokkuv&otilde;te','EO&Uuml; &middot; 4 n&auml;dalat')}${NCARD(144,'Kiivitaja','Linnuretk Saaremaale','EO&Uuml; &middot; 2 kuud')}</g>`+F1(207,57)},
 {t:'Otsing ja artikkel',p:'Otsing leiab uudised m&auml;rks&otilde;na j&auml;rgi. Uudisele vajutades avaneb artikkel ja nupp &bdquo;Ava originaal&ldquo; viib algallikasse.',vb:'90 0 300 300',
  d:()=>PAGE('Uudised')+srcChips(44,-1)+`<g ${an('outB')}>`+SRCH(74)+`<g ${an('inA')}>${SRCH(74,'vaatlus')}</g>`+TRICON(352,75)+
   NCARD(110,'Rasvatihane','Talvine linnuvaatlus algab jaanuaris','EO&Uuml; &middot; 2 p')+`<g ${an('outA')}>${NCARD(172,'Siidisaba','Siidisabasid on Soomes tavalisest rohkem','BirdLife Suomi &middot; 3 p')}${NCARD(234,'Kiivitaja','EO&Uuml; kutsub linnuretkele Matsallu','EO&Uuml; &middot; 5 p')}</g></g>`+
   `<g ${an('inB')}><rect x="84" y="0" width="312" height="300" fill="#fff"/>${T(96,30,9,'&lsaquo; Uudised',`font-weight="600" fill="#2d7a4b"`)}${T(96,56,14,'Talvine linnuvaatlus algab',B)}${T(96,74,14,'jaanuaris',B)}${T(96,90,8.5,'EO&Uuml; &middot; 2 p',G)}`+
   `<rect x="96" y="100" width="288" height="92" rx="10" fill="#dde4df"/><image href="${esc(avUrl('Rasvatihane'))}" x="96" y="100" width="288" height="92" preserveAspectRatio="xMidYMid slice" clip-path="url(#egTile)"/>`+
   [0,1,2].map(k=>`<rect x="96" y="${204+k*15}" width="${[288,276,200][k]}" height="7" rx="3.5" fill="#e6ebe8"/>`).join('')+
   `<rect x="96" y="256" width="116" height="28" rx="8" fill="#2d7a4b"/>${T(154,274,10,'Ava originaal',`${B} ${M} fill="#fff"`)}</g>`+F2(200,86,240,140)},
];

/* ===== &Uuml;ritused ===== */
const EVS=[['Rasvatihane','Talvine linnuvaatlus','L 09.01 &middot; &uuml;le Eesti','EO&Uuml;'],['Kiivitaja','Linnuretk Matsallu','P 17.01 &middot; Matsalu','EstBirding'],['Sookurg','Kevadr&auml;nde vaatlus','L 23.01 &middot; P&auml;rnu','Muu']];
const ECHIPS=[['K&otilde;ik'],['EstBirding'],['EO&Uuml;'],['Muu']];
const evChips=(y,o={})=>{let x=96;return ECHIPS.map(([n],i)=>{const w=dec(n).length*5.6+18;const s=`<rect x="${x}" y="${y}" width="${w}" height="20" rx="10" fill="${i===0?'#2d7a4b':'#fff'}" stroke="${i===0?'#2d7a4b':'#dde4df'}" ${(o.bg&&o.bg[i])||''}/>`+T(x+w/2,y+13.5,9,n,`font-weight="600" ${M} fill="${i===0?'#fff':'#222a26'}" ${(o.tx&&o.tx[i])||''}`);if(i===2)evChips.eou=[x+w/2,y+10];x+=w+5;return s}).join('')};
const EVHEAD=(o={})=>PAGE('&Uuml;ritused')+`<rect x="96" y="44" width="160" height="24" rx="12" fill="#f2f8f4" stroke="#dde4df"/><rect x="98" y="46" width="78" height="20" rx="10" fill="#fff" stroke="#2d7a4b"/>`+T(137,60,9,'Tulevased',`font-weight="600" ${M}`)+T(216,60,9,'M&ouml;&ouml;dunud',`font-weight="600" ${M} fill="#6c7f74"`)+evChips(76,o);
const ECARD=(y,e,o={})=>`<g ${o.attr||''}><rect x="96" y="${y}" width="288" height="48" rx="10" fill="#fff" stroke="#dde4df"/><rect x="104" y="${y+7}" width="34" height="34" rx="7" fill="#f2f8f4"/>`+
  T(121,y+21,7.5,dec(e[2]).split(' ')[0],`${B} ${M} fill="#2d7a4b"`)+T(121,y+34,10,dec(e[2]).split(' ')[1].slice(0,2),`${B} ${M}`)+T(148,y+21,10.5,e[1],'font-weight="700"')+T(148,y+36,8.5,e[2],G)+pill(384-dec(e[3]).length*5.2-20,y+8,e[3],'#eef2ef','#4a5852')+`</g>`;
const uritused=[
 {t:'Tulevased &uuml;ritused',p:'&Uuml;ritused on kuude kaupa ja j&auml;rgmine &uuml;ritus on esile t&otilde;stetud. Nupud j&auml;tavad alles EstBirdingu, EO&Uuml; v&otilde;i muud &uuml;ritused.',vb:'90 0 300 300',
  d:()=>{const hd=EVHEAD({bg:[an('colA','--c0:#2d7a4b;--c1:#fff'),0,an('colA','--c0:#fff;--c1:#2d7a4b')],tx:[an('colA','--c0:#fff;--c1:#222a26'),0,an('colA','--c0:#222a26;--c1:#fff')]});const [ex,ey]=evChips.eou;
   return hd+`<rect x="96" y="106" width="288" height="66" rx="12" fill="#e4f1e8"/>`+T(108,124,8.5,'J&auml;rgmine',`${B} fill="#1f5a36"`)+T(108,144,13,'Talvine linnuvaatlus',B)+T(108,162,9,'L 09.01 &middot; &uuml;le Eesti &middot; EO&Uuml;',G)+
    T(96,192,10,'jaanuar',`${B} ${G}`)+`<g ${an('outA')}>${ECARD(200,EVS[1])}</g><g ${an('slideA','--dy:-52px')}>${ECARD(252,EVS[2],{attr:an('outA')})}</g>`+
    `<g ${an('inA')}>${ECARD(200,EVS[0])}</g>`+F1(ex,ey)}},
 {t:'&Uuml;rituse leht',p:'&Uuml;ritusele vajutades n&auml;ed aega, kohta ja kirjeldust. &bdquo;Lisa kalendrisse&ldquo; salvestab &uuml;rituse kalendrisse ja &bdquo;Ava kaardil&ldquo; n&auml;itab kohta kaardil.',vb:'90 0 300 300',
  d:()=>{const [mx,my]=at('ee','Matsalu');return EVHEAD()+`<g ${an('outA')}>${ECARD(106,EVS[1])}${ECARD(158,EVS[0])}${ECARD(210,EVS[2])}</g>`+
   `<g ${an('inA')}><rect x="84" y="0" width="312" height="300" fill="#fff"/>${T(96,26,9,'&lsaquo; K&otilde;ik &uuml;ritused',`font-weight="600" fill="#2d7a4b"`)}${T(96,52,15,'Linnuretk Matsallu',B)}${pill(96,60,'EstBirding','#eef2ef','#4a5852')}`+
   T(96,96,9.5,'P 17.01 &middot; kell 9.00&ndash;14.00')+T(96,112,9.5,'Matsalu, L&auml;&auml;nemaa')+[0,1].map(k=>`<rect x="96" y="${124+k*14}" width="${[288,210][k]}" height="7" rx="3.5" fill="#e6ebe8"/>`).join('')+
   `<svg x="96" y="156" width="288" height="86" viewBox="${mx-80} ${my-24} 160 48" preserveAspectRatio="xMidYMid slice">${osm('ee',60)}<circle cx="${mx}" cy="${my}" r="5" fill="#2d7a4b" stroke="#fff" stroke-width="2"/></svg>`+
   `<rect x="96" y="252" width="140" height="30" rx="8" fill="#2d7a4b" ${an('colB','--c0:#2d7a4b;--c1:#1f5a36')}/>${T(166,271,10,'Lisa kalendrisse',`${B} ${M} fill="#fff"`)}<rect x="244" y="252" width="140" height="30" rx="8" fill="#fff" stroke="#dde4df"/>${T(314,271,10,'Ava kaardil',`${B} ${M}`)}</g>`+F2(240,130,166,267)}},
];

/* ===== Ideed ja vead (P226h): Pesa, list, forms and answer as they look in the app; the items are examples ===== */
const IST={k:['Kaalumisel','#fbeec5','#5c4400'],p:['Plaanis','#dbe8f8','#1b4a80'],a:['Arenduses','#e7dff7','#4b2e83']};
const ichip=(x,y,k)=>pill(x,y,IST[k][0],IST[k][1],IST[k][2]);
const ivote=(x,y,n,on)=>`<rect x="${x}" y="${y}" width="32" height="40" rx="8" fill="${on?'#2d7a4b':'#fff'}" stroke="${on?'#2d7a4b':'#9aa8a0'}"/><path d="M${x+11} ${y+15}l5-5 5 5" fill="none" stroke="${on?'#fff':'#222a26'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`+T(x+16,y+31,11.5,n,`${B} ${M} ${on?'style="fill:#fff"':''}`);
const icard=(y,n,title,meta,st,o={})=>`<g ${o.attr||''}><rect x="96" y="${y}" width="288" height="56" rx="10" fill="#fff" stroke="#dde4df"/>${ivote(104,y+8,n,o.on)}${o.dot?`<circle cx="149" cy="${y+16.5}" r="4" fill="#2d7a4b"/>`:''}${T(o.dot?158:145,y+20,11,title,B)}${T(145,y+33,8.5,meta,G)}${ichip(145,y+37,st)}</g>`;
const IHEAD=(btn,act=0,o={})=>PAGE('')+T(96,30,9,'&lsaquo;',B)+T(108,31,15,'Ideed ja vead',B)+`<rect x="308" y="14" width="76" height="25" rx="7" fill="#2d7a4b"/>`+T(346,30,9.5,btn,`${B} ${M} style="fill:#fff"`)+
  `<rect x="96" y="48" width="288" height="26" rx="8" fill="#eef2ef"/><rect x="${act?241:99}" y="51" width="140" height="20" rx="6" fill="#fff"/>`+T(169,65,9.5,'Ideed',`font-weight="600" ${M} ${act?G:''}`)+T(311,65,9.5,'Vead',`font-weight="600" ${M} ${act?'':G}`);
const IL=[['14','Linnu h&auml;&auml;l liigi juurde','Linnuliigid &middot; 3 kommentaari','k'],['10','Lemmikpaigad kaardile','Kaart &middot; 1 kommentaar','p'],['7','Tumedam kaart &ouml;&ouml;sel','Kaart &middot; 0 kommentaari','a']];
const ibox=(y,h,txt='',o={})=>`<rect x="96" y="${y}" width="288" height="${h}" rx="8" fill="#fff" stroke="#9aa8a0"/>`+(txt?`<g ${o.attr||''}>${T(106,y+17,10.5,txt)}</g>`:'');
const IBUB='<path d="M12 21a9 9 0 1 0-8-4.900L3 21l4.900-1A9 9 0 0 0 12 21zM12 8.500v7M8.500 12h7" fill="none" stroke="#2d7a4b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const prow=(y,t,m,ic,x='')=>`<rect x="96" y="${y}" width="288" height="50" rx="10" fill="#fff" stroke="#dde4df"/><rect x="105" y="${y+9}" width="32" height="32" rx="8" fill="#e4f1e8"/>${ic}${T(147,y+22,11.5,t,B)}${T(147,y+37,9,m,G)}<path d="M370 ${y+20}l5 5-5 5" fill="none" stroke="#6c7f74" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>${x}`;
const ideed=[
 {t:'Ideed ja vead on Pesas',p:'Ava Pesa ja vajuta real &bdquo;Ideed ja vead&ldquo;. Arv rea l&otilde;pus n&auml;itab, mitu uut asja seal on.',vb:'90 0 300 300',
  d:()=>PAGE('Pesa')+`<rect x="96" y="44" width="288" height="66" rx="10" fill="#5c3a22"/>`+T(112,82,17,'Pesakast',`${B} style="fill:#ffd34d"`)+
   prow(120,'Minu liigid maakonniti','Sinu n&auml;htud liigid',`<path d="M121 137v20M113 140h14l3 3-3 3h-14zM129 149h-14l-3 3 3 3h14z" fill="none" stroke="#2d7a4b" stroke-width="1.7" stroke-linejoin="round"/>`)+
   prow(178,'Ideed ja vead','Paku ideid ja teata vigadest',`<g transform="translate(111 193) scale(.83)">${IBUB}</g>`,`<rect x="322" y="195" width="38" height="16" rx="8" fill="#2d7a4b"/>`+T(341,206.5,9,'2 uut',`${B} ${M} style="fill:#fff"`))+
   prow(236,'Seaded','Teavitused ja konto',`<circle cx="121" cy="261" r="4" fill="none" stroke="#2d7a4b" stroke-width="1.8"/><circle cx="121" cy="261" r="8.500" fill="none" stroke="#2d7a4b" stroke-width="2.600" stroke-dasharray="3.300 3.375"/>`)+
   `<g ${an('inA')}>${IHEAD('Lisa idee')}${icard(84,...IL[0],{dot:1})}${icard(146,...IL[1])}${icard(208,...IL[2],{dot:1})}</g>`+F1(240,203)},
 {t:'Anna oma h&auml;&auml;l',p:'Meeldib idee v&otilde;i on sul sama viga? Vajuta noolega nuppu. Uuesti vajutades v&otilde;tad h&auml;&auml;le tagasi.',vb:'90 0 300 300',
  d:()=>IHEAD('Lisa idee')+icard(84,...IL[0])+icard(146,...IL[1])+icard(208,...IL[2])+`<g ${an('inA')}>${ivote(104,92,'15',1)}</g>`+F1(120,112)},
 {t:'Lisa oma idee',p:'Kirjuta pealkiri &uuml;he lausega. Kui sarnane idee on juba olemas, n&auml;ed seda kohe ja saad anda sellele oma h&auml;&auml;le.',vb:'90 0 300 300',
  d:()=>PAGE('')+T(96,30,9,'&lsaquo;',B)+T(108,31,15,'Lisa idee',B)+T(96,58,10,'Pealkiri','font-weight="600"')+ibox(64,27)+`<g ${an('outA')}>${T(106,81,10.5,'&Uuml;he lausega',G)}</g><g ${an('inA')}>${T(106,81,10.5,'Linnulaulu kuulamine')}</g>`+
   `<g ${an('outA')}>${T(96,114,10,'Kirjeldus','font-weight="600"')}${ibox(120,62)}${T(96,204,10,'Teema','font-weight="600"')}${ibox(210,27,'Linnuliigid')}</g>`+
   `<g ${an('inA')}><rect x="96" y="100" width="288" height="78" rx="10" fill="#e4efe7"/>${T(107,118,10.5,'Sarnased ideed',`${B} style="fill:#1d3f2b"`)}${T(107,131,8.5,'Kui sama asi on juba siin, anna sellele oma h&auml;&auml;l.','style="fill:#1d3f2b"')}${T(107,157,10,'Linnu h&auml;&auml;l liigi juurde','font-weight="600" text-decoration="underline" style="fill:#1d3f2b"')}<rect x="330" y="140" width="44" height="28" rx="7" fill="#fff" stroke="#7d9385"/><path d="M340 156l4-4 4 4" fill="none" stroke="#1d3f2b" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>${T(361,158,10,'14',`${B} ${M}`)}${T(96,200,10,'Kirjeldus','font-weight="600"')}${ibox(206,40)}</g>`+
   `<rect x="96" y="256" width="288" height="32" rx="9" fill="#2d7a4b"/>`+T(240,276.5,11.5,'Saada idee',`${B} ${M} style="fill:#fff"`)+F1(170,78)},
 {t:'Teata veast',p:'Kirjuta, mis juhtus, ja lisa kuni kolm pilti. Pilte n&auml;evad ainult sina ja administraatorid. Veateksti n&auml;evad k&otilde;ik.',vb:'90 0 300 300',
  d:()=>PAGE('')+T(96,30,9,'&lsaquo;',B)+T(108,31,15,'Teata veast',B)+T(96,56,10,'Pealkiri','font-weight="600"')+ibox(62,27,'Kaart ei avane')+T(96,108,10,'Mis juhtus?','font-weight="600"')+ibox(114,46,'Vajutasin kaardile, aga leht j&auml;i halliks.')+
   T(96,179,10,'Pildid','font-weight="600"')+T(127,179,9,'kuni 3',G)+
   `<g ${an('slideA','--dx:62px')}><rect x="96" y="186" width="54" height="54" rx="9" fill="#fff" stroke="#9aa8a0" stroke-dasharray="4 3"/>${T(123,216,8.5,'Lisa pilt',`font-weight="600" ${M} style="fill:#2d7a4b"`)}</g>`+
   `<g ${an('popA','','ctr')}><rect x="96" y="186" width="54" height="54" rx="9" fill="#cfd8d3"/><rect x="111" y="191" width="24" height="44" rx="4" fill="#8b9991"/><rect x="113" y="196" width="20" height="33" fill="#b9c4be"/><circle cx="143" cy="193" r="7" fill="#14231b"/><path d="M140.500 190.500l5 5M145.500 190.500l-5 5" stroke="#fff" stroke-width="1.500" stroke-linecap="round"/></g>`+
   `<rect x="96" y="252" width="288" height="32" rx="9" fill="#2d7a4b"/>`+T(240,272.5,11.5,'Saada veateade',`${B} ${M} style="fill:#fff"`)+F1(123,213)},
 {t:'Vastus ja olek',p:'Olek n&auml;itab, kuidas asi edeneb. Kui teavitused on lubatud, saad vastuse, uue oleku ja kommentaari kohta teate.',vb:'90 0 300 300',
  d:()=>PAGE('')+T(96,30,9,'&lsaquo;',B)+`<g ${an('outA')}>${ichip(108,20,'k')}</g><g ${an('inA')}>${ichip(108,20,'p')}</g>`+ivote(96,48,'15',1)+T(138,64,14,'Linnu h&auml;&auml;l liigi juurde',B)+T(138,80,9,'Sina, 3 p&auml;eva tagasi',G)+
   `<g ${an('inA')}><rect x="96" y="102" width="288" height="48" rx="10" fill="#e4efe7"/>${T(107,120,9.5,'Ametlik vastus',`${B} style="fill:#1d3f2b"`)}${T(107,137,10,'Ait&auml;h, hea idee! V&otilde;tsime selle plaani.','style="fill:#1d3f2b"')}</g>`+
   `<g ${an('slideA','--dy:58px')}>${T(96,118,10.5,'Kommentaarid',B)}<rect x="96" y="128" width="190" height="34" rx="10" fill="#f2f5f3"/>${T(106,142,9,'Mari',B)}${T(106,155,9.5,'V&auml;ga hea m&otilde;te!')}</g>`+
   `<rect x="96" y="256" width="250" height="30" rx="15" fill="#fff" stroke="#9aa8a0"/>`+T(110,275,10,'Kirjuta kommentaar',G)+`<circle cx="369" cy="271" r="15" fill="#2d7a4b"/><path d="M363 271l13-6-5 13-2-5z" fill="none" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/>`+
   `<g ${an('popA','','ctr')}><rect x="90" y="6" width="300" height="39" rx="11" fill="#222a26"/><rect x="109" y="15" width="22" height="22" rx="6" fill="#2d7a4b"/><path d="M116 28v-3a4 4 0 0 1 8 0v3l1.500 2h-11z" fill="#fff"/>${T(140,23,10,'Sinu ideele vastati',`${B} style="fill:#fff"`)}${T(140,37,9,'Linnu h&auml;&auml;l liigi juurde','style="fill:#d5dcd8"')}</g>`},
];

/* ===== P239 Harulduste leiud: the dark pages /leiud and /leid as they look in the app; the finds and names are examples ===== */
const FBG='#0f1b15',FCD='#1c2c24',FFG='#f1f5ef',FMU='#b2c5b8',MEGA='#b89eff',SUP='#ff6a57';
const FT=(x,y,s,t,o='')=>T(x,y,s,t,`style="fill:${FFG}" ${o}`), FM=(x,y,s,t,o='')=>T(x,y,s,t,`style="fill:${FMU}" ${o}`);
const FPAGE=`<rect x="0" y="0" width="480" height="300" fill="#f2f5f3"/><rect x="84" y="0" width="312" height="300" fill="${FBG}"/>`;
const FBACK=(x,y)=>`<circle cx="${x}" cy="${y}" r="12" fill="${FCD}"/><path d="M${x+2} ${y-5}l-5 5 5 5" fill="none" stroke="${FFG}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
/* photo tile, darker at the bottom like the app's */
const FPH=(x,y,w,h,n,r=14)=>`<svg x="${x}" y="${y}" width="${w}" height="${h}" style="width:${w}px;height:${h}px;border-radius:0;box-shadow:none;background:none"><rect width="${w}" height="${h}" rx="${r}" fill="${FCD}"/><clipPath id="egF${x}-${y}"><rect width="${w}" height="${h}" rx="${r}"/></clipPath><g clip-path="url(#egF${x}-${y})"><image href="${esc(avUrl(n))}" width="${w}" height="${h}" preserveAspectRatio="xMidYMin slice"/><rect width="${w}" height="${h}" fill="url(#egFad)"/></g></svg>`;
const FCH=(x,y,t,c)=>`<rect x="${x}" y="${y}" width="${dec(t).length*5.5+14}" height="16" rx="8" fill="${c}"/>${T(x+7,y+11.5,9,t,`${B} style="fill:#160d22"`)}`;
const FTILE=(x,y,n,where,when,t,c)=>FPH(x,y,140,96,n,10)+FCH(x+8,y+8,t,c)+FT(x+9,y+68,11.5,n,B)+FM(x+9,y+80,8.5,where)+FM(x+9,y+90,8.5,when);
const FMI=[['Meeldib',4,'M0 6C-8 0-7-6-3.5-6-1.500-6 0-4 0-3 0-4 1.500-6 3.500-6 7-6 8 0 0 6z'],['Olen teel',2,'M-8 4v-4l2.500-5h11l2.500 5v4zM-5 4v2M5 4v2M-8 0h16'],['N&auml;gin',5,'M-8 0q8-9 16 0-8 9-16 0zM0-2.500a2.500 2.500 0 1 0 .01 0'],['Ei leidnud',1,'M0-7a7 7 0 1 0 .01 0M-2.700-2.700l5.400 5.400M2.700-2.700l-5.400 5.400']];
const FMARK=(k,x,y,on,n=FMI[k][1])=>`<circle cx="${x}" cy="${y}" r="21" fill="${on?MEGA:FCD}"/><g transform="translate(${x} ${y})"><path d="${FMI[k][2]}" fill="none" stroke="${on?'#160d22':FFG}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></g>`+FT(x,y+35,11,n,`${B} ${M}`)+FM(x,y+46,9,FMI[k][0],M);
const FHERO=(h)=>FPH(84,0,312,h,'Kuninghahk',0)+FBACK(110,24)+FCH(300,16,'Megaharuldus',MEGA)+FT(98,h-26,21,'Kuninghahk',B)+FT(98,h-10,10.5,'S&otilde;rve s&auml;&auml;r, Saare maakond','font-weight="600"');
const FFACE=(x,y,l,c)=>`<circle cx="${x}" cy="${y}" r="12" fill="${c}"/>${T(x,y+4,11,l,`${B} ${M} style="fill:#fff"`)}`;
const leiud=[
 {t:'Leiud &Uuml;levaate alguses',p:'&bdquo;Harulduste leiud&ldquo; avab viimase 60 p&auml;eva mega- ja superharuldused ning Eestile uued liigid.',vb:'90 0 300 300',
  d:()=>PAGE('&Uuml;levaade','7.&ndash;21. detsember &middot; v&auml;rskendatud 2 tundi tagasi')+FPH(96,54,288,76,'Kuninghahk',12)+FT(107,72,14,'Harulduste leiud',B)+FCH(107,82,'Mega',MEGA)+FT(107,111,11.5,'Kuninghahk',B)+FT(107,123,9,'S&otilde;rve s&auml;&auml;r, Saaremaa. T&auml;na')+
   `<rect x="338" y="61" width="38" height="17" rx="8.5" fill="#fff"/>${T(357,73,9.5,'3 uut',`${B} ${M} style="fill:#12201a"`)}<circle cx="366" cy="114" r="10" fill="${FFG}"/><path d="M364 109.500l4.500 4.500-4.500 4.500" fill="none" stroke="${FBG}" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>`+
   tabsRow(138,OVT,0)+OCARD(168,'Habekakk','Super rari','Tartumaa &middot; t&auml;na &middot; Elurikkus')+OCARD(236,'Stepikotkas','Mega rari','Saaremaa &middot; eile &middot; eBird')+
   `<g ${an('inA')}>${FPAGE}${FBACK(108,22)}${FT(128,27,15,'Harulduste leiud',B)}${FPH(96,44,288,146,'Kuninghahk')}${FCH(106,54,'Megaharuldus',MEGA)}${FT(108,150,19,'Kuninghahk',B)}${FT(108,164,9.5,'S&otilde;rve s&auml;&auml;r, Saare maakond. T&auml;na, 2 vaatlejat')}${T(108,180,9.5,'2 on teel, 6 s&otilde;numit',`${B} style="fill:${MEGA}"`)}${FTILE(96,198,'Tundrakaur','P&auml;rnumaa','12.12','Super',SUP)}${FTILE(244,198,'Lumehani','L&auml;&auml;nemaa','03.12','Super',SUP)}</g>`+F1(240,92)},
 {t:'Leiu leht',p:'N&auml;ed linnu pilti, kohta ja viimast vaatlust. &bdquo;Juhata kohale&ldquo; avab teekonna ja &bdquo;Kaart&ldquo; n&auml;itab leiukohta Rariliini kaardil. Kui vestlus on suletud, siis &bdquo;Juhata kohale&ldquo; nuppu enam ei ole.',vb:'90 0 300 300',
  d:()=>FPAGE+FHERO(150)+FT(98,168,10.5,'T&auml;na kell 9.20, 1 lind, 2 vaatlejat')+FM(98,182,9,'Allikas: Elurikkus.')+
   `<g ${an('popA','animation-duration:6s','ctr')}><rect x="93" y="189" width="172" height="38" rx="19" fill="none" stroke="${MEGA}" stroke-width="2"/></g><g ${an('popB','','ctr')}><rect x="267" y="189" width="122" height="38" rx="19" fill="none" stroke="${MEGA}" stroke-width="2"/></g>`+
   `<rect x="96" y="192" width="166" height="32" rx="16" fill="${FFG}"/>${T(186,212,11,'Juhata kohale',`${B} ${M}`)}<path d="M126 213l12-12-4.500 13-2.500-5z" fill="none" stroke="#222a26" stroke-width="1.500" stroke-linejoin="round"/>`+
   `<rect x="270" y="192" width="116" height="32" rx="16" fill="${FCD}"/>${FT(338,212,11,'Kaart',`${B} ${M}`)}<g transform="translate(298 199) scale(.75)"><path d="M12 21c-4.500-4.600-7-8-7-11a7 7 0 0 1 14 0c0 3-2.500 6.400-7 11z" fill="none" stroke="${FFG}" stroke-width="2"/><circle cx="12" cy="10" r="2.500" fill="${FFG}"/></g>`+
   [0,1,2,3].map(k=>FMARK(k,130+k*73,252,0)).join('')+F2(179,208,328,208)},
 {t:'M&auml;rgi, kuidas l&auml;ks',p:'Vali &bdquo;Olen teel&ldquo;, &bdquo;N&auml;gin&ldquo; v&otilde;i &bdquo;Ei leidnud&ldquo;. Arvule vajutades n&auml;ed, kes mida m&auml;rkis.',vb:'90 0 300 300',
  d:()=>FPAGE+FHERO(150)+FT(98,168,10.5,'T&auml;na kell 9.20, 1 lind, 2 vaatlejat')+
   `<g transform="translate(0 -44)">${[0,1,3].map(k=>FMARK(k,130+k*73,252,0)).join('')}<g ${an('outA')}>${FMARK(2,276,252,0)}</g><g ${an('inA')}>${FMARK(2,276,252,1,6)}</g></g>`+
   `<g ${an('inB')}><rect x="84" y="96" width="312" height="204" rx="16" fill="${FBG}" stroke="#30473b"/>${FT(98,122,14,'Kes mida m&auml;rkis',B)}`+
   FMI.map((m,k)=>`<rect x="${98+k*73}" y="134" width="67" height="38" rx="10" fill="${k===2?MEGA:FCD}"/>${T(131.5+k*73,151,12,k===2?6:m[1],`${B} ${M} style="fill:${k===2?'#160d22':FFG}"`)}${T(131.5+k*73,164,8.5,m[0],`font-weight="600" ${M} style="fill:${k===2?'#160d22':FFG}"`)}`).join('')+
   [['S','Sina','T&auml;na kell 11.05','#2d7a4b'],['M','Mari','T&auml;na kell 10.40','#8a5a2b'],['J','Jaan','T&auml;na kell 9.50','#3b5f86']].map((f,k)=>FFACE(112,196+k*36,f[0],f[3])+FT(132,194+k*36,12,f[1],B)+FM(132,207+k*36,9.5,f[2])+(k?`<rect x="318" y="${184+k*36}" width="66" height="24" rx="12" fill="${FCD}"/>${FT(351,200+k*36,10,'Kirjuta',`${B} ${M}`)}`:'')).join('')+`</g>`+F2(276,208,276,243)},
 {t:'R&auml;&auml;gi teistega',p:'K&uuml;si vestluses, kas lind on veel kohal, v&otilde;i lisa pilt. Vestlus suletakse, kui lindu pole viis p&auml;eva n&auml;htud, hiljemalt kahe n&auml;dala p&auml;rast.',vb:'90 0 300 300',
  d:()=>FPAGE+FBACK(108,22)+FT(128,27,14,'Kuninghahk',B)+FT(98,60,13,'Vestlus',B)+FM(147,60,9.5,'avatud 26. detsembrini')+FM(98,75,9.5,'Sinu nimi vestluses on Linnus&otilde;ber.')+
   FFACE(110,112,'M','#8a5a2b')+`<rect x="128" y="88" width="186" height="38" rx="12" fill="${FCD}"/>${FM(138,102,9,'Mari')}${FT(138,117,11,'Lind on sadamas muuli juures.')}`+
   `<g ${an('inA')}><rect x="214" y="138" width="170" height="26" rx="12" fill="#28503c"/>${FT(224,155,11,'Ait&auml;h! J&otilde;uan tunni p&auml;rast.')}</g>`+
   `<g ${an('inB')}>${FFACE(110,238,'J','#3b5f86')}<rect x="128" y="174" width="150" height="76" rx="12" fill="${FCD}"/>${FM(138,188,9,'Jaan')}${FPH(136,193,134,50,'Kuninghahk',8)}</g>`+
   `<rect x="96" y="262" width="204" height="28" rx="14" fill="${FCD}"/>${FM(110,280,11,'Kirjuta s&otilde;num')}<circle cx="322" cy="276" r="14" fill="${FCD}"/><path d="M315 271h3l1.500-2h5l1.500 2h3v10h-14zM322 273.500a2.500 2.500 0 1 0 .01 0" fill="none" stroke="${FFG}" stroke-width="1.400" stroke-linejoin="round"/><circle cx="358" cy="276" r="14" fill="${MEGA}"/><path d="M352 276l13-6-5 13-2-5z" fill="none" stroke="#160d22" stroke-width="1.600" stroke-linejoin="round"/>`+F1(358,276,330,300)},
 {t:'Harulduste teated',p:'Vali Seadetes, millistest haruldustest teate saad. Eesti leiu teade avab kohe leiu lehe.',vb:'90 0 300 300',
  d:()=>PAGE('')+T(96,30,9,'&lsaquo;',B)+T(108,31,15,'Seaded',B)+T(96,62,10,'Harulduste teated',`font-weight="600" ${G}`)+`<rect x="96" y="70" width="288" height="184" rx="12" fill="#fff" stroke="#dde4df"/>`+
   [['Eestile uus liik','Liik, mida pole Eestis varem kohatud'],['Megaharuldused','N&auml;iteks kuninghahk ja tundrar&uuml;&uuml;t'],['Superharuldused','N&auml;iteks mesilasen&auml;pp ja v&auml;lja-v&auml;ikel&otilde;oke'],['Haruldused naabermaades','Mega- ja superharuldused Eesti l&auml;hedal']].map((r,k)=>(k?`<line x1="96" y1="${70+k*46}" x2="384" y2="${70+k*46}" stroke="#eef2ef"/>`:'')+T(108,89+k*46,11.5,r[0],'font-weight="600"')+T(108,103+k*46,9,r[1],G)+(k===1?sw(340,131,...SWON):k===0?sw(340,85,'style="fill:#2d7a4b"','transform="translate(14 0)"'):sw(340,85+k*46))).join('')+
   `<g ${an('popB','','ctr')}><rect x="90" y="6" width="300" height="42" rx="11" fill="#222a26"/>${AVC(112,27,13,'Kuninghahk')}${T(134,24,10.5,'Megaharuldus: kuninghahk',`${B} style="fill:#fff"`)}${T(134,38,9.5,'S&otilde;rve s&auml;&auml;r, Saare maakond, 21.12','style="fill:#d5dcd8"')}</g>`+F1(355,139)},
];

/* ===== P239 Pesa ja Pesakast: pictures from the app's own pixel drawings (guide-pesakast.png, 32 px each with 2 px of space round it); numbers are examples =====
   County shapes: simplified from src/features/pesa/countyMap.ts (amCharts 5 geodata, countyMap-LICENSE.txt); the amCharts link in the scene must stay. */
const SPS='/maps/shared/guide-pesakast.png';
const SP=(i,x,y,w,st='')=>`<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="${i*36+2} 2 32 32" style="width:${w}px;height:${w}px;border-radius:0;box-shadow:none;background:none;${st}"><image href="${SPS}" width="648" height="36" style="image-rendering:pixelated"/></svg>`;
const PCR='#ffeec9',PGO='#ffd34d',LVC=['#d98f52','#d5dee5','#ffd34d','#7fe6cd','#6fb4ff','#ff8a70'],LVN=['P&ouml;ialpoiss','Paskn&auml;&auml;r','Ronk','Merikotkas','Kassikakk','Suitsup&auml;&auml;suke'];
const PT=(x,y,s,t,o='',c=PCR)=>T(x,y,s,t,`style="fill:${c}" ${o}`);
const WOOD=(x,y,w,h,r=8)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#5b3a21" stroke="#0f0905" stroke-width="2"/><path d="M${x+3} ${y+h-6}V${y+3}H${x+w-6}" fill="none" stroke="#8a5f38" stroke-width="2"/><path d="M${x+w-3} ${y+6}V${y+h-3}H${x+6}" fill="none" stroke="#3d2514" stroke-width="2"/>`;
const GOLD=(x,y,w,h,t,s=11)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#ffc93c" stroke="#0f0905" stroke-width="1.500"/>${T(x+w/2,y+h/2+s*.36,s,t,`${B} ${M} style="fill:#20140b"`)}`;
const PDARK=(x,y,w,h,t,s=10.5)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#24483b" stroke="#0c1f18" stroke-width="1.500"/>${PT(x+w/2,y+h/2+s*.36,s,t,`${B} ${M}`)}`;
const HOLE=(x,y,r,i,ring,st)=>`<circle cx="${x}" cy="${y}" r="${r+5}" fill="#0f0905"/><circle cx="${x}" cy="${y}" r="${r+4}" fill="${ring}"/><circle cx="${x}" cy="${y}" r="${r}" fill="#1c110a" stroke="#0f0905"/>${SP(i,x-r*.8,y-r*.8,r*1.6,st)}`;
const LVB=(l,x,y,r,off)=>`<circle cx="${x}" cy="${y}" r="${r+3.500}" fill="#0f0905"/><circle cx="${x}" cy="${y}" r="${r+2.500}" fill="${off?'#7b6148':LVC[l]}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${off?'#2a190d':'#7d9f86'}"/>${SP(10+l,x-r*.8,y-r*.8,r*1.6,off?'filter:brightness(0) opacity(.55)':'')}`;
const PKP=(t,back=1)=>`<rect x="0" y="0" width="480" height="300" fill="#f2f5f3"/><rect x="84" y="0" width="312" height="300" fill="#17332a"/>`+(back?`<path d="M104 17l-6 6 6 6" fill="none" stroke="${PCR}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>`:'')+PT(114,29,17,t,B,PGO);
const PSH=(t,sub,i,ring,y=0)=>`<rect x="84" y="${y}" width="312" height="${300-y}" rx="12" fill="#5b3a21" stroke="#0f0905" stroke-width="2"/>${HOLE(118,y+36,19,i,ring)}${PT(152,y+32,14.5,t,B,PGO)}${PT(152,y+48,9.5,sub)}<circle cx="374" cy="${y+22}" r="12" fill="#3d2514"/><path d="M370 ${y+18}l8 8M378 ${y+18}l-8 8" stroke="${PCR}" stroke-width="1.800" stroke-linecap="round"/><line x1="85" y1="${y+68}" x2="395" y2="${y+68}" stroke="#3d2514" stroke-width="1.500"/>`;
/* framed bird photo with the rarity mark */
const RMK={R:'#f59e0b',SR:'#dc2626',MR:'#7c3aed'};
const PPH=(x,y,w,h,n,frame,o={})=>`<rect x="${x-1.500}" y="${y-1.500}" width="${w+3}" height="${h+3}" fill="#0f0905"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${frame}"/><svg x="${x+4}" y="${y+4}" width="${w-8}" height="${h-8}" style="width:${w-8}px;height:${h-8}px;border-radius:0;box-shadow:none;background:#1c110a"><image href="${esc(avUrl(n))}" width="${w-8}" height="${h-8}" preserveAspectRatio="xMidYMid slice"${o.dark?' style="filter:grayscale(1) brightness(.42)"':''}/></svg>`+
  (o.r?`<rect x="${x+w-o.r.length*7-5}" y="${y-5}" width="${o.r.length*7+9}" height="14" fill="${RMK[o.r]}" stroke="#0f0905" stroke-width="1.500"/>${T(x+w-o.r.length*3.5-.5,y+5.5,9.5,o.r,`${B} ${M} style="fill:${o.r==='R'?'#20140b':'#fff'}"`)}`:'')+(o.name===0?'':PT(x+w/2,y+h+13,9,n,`${B} ${M}`));
const CTY=[[175,53,'M153 18L156 25L154 25L151 22ZM223 23L221 27L223 29L224 35L225 35L226 37L229 52L227 53L226 51L220 50L218 52L216 52L213 55L210 53L204 54L207 59L203 66L202 69L205 71L203 74L201 72L200 73L200 79L199 80L197 80L197 82L190 77L189 74L190 72L182 70L180 67L175 65L173 58L172 58L168 58L168 61L164 58L160 58L158 62L156 61L157 66L155 67L156 68L156 71L152 71L145 72L146 75L143 76L143 78L138 79L137 78L135 79L134 78L131 82L131 80L135 76L132 73L132 69L128 67L124 67L121 68L117 63L115 63L115 60L112 60L112 53L115 52L117 51L120 53L128 51L132 52L132 47L128 44L128 41L137 46L139 46L138 42L136 41L144 37L145 33L146 32L151 33L155 36L158 34L161 36L162 35L161 33L164 31L164 33L168 35L170 31L168 28L168 23L173 24L176 30L179 30L179 29L187 31L188 30L188 28L186 27L187 26L190 29L193 27L197 30L202 30L203 30L203 28L207 27L208 25L205 18L206 14L206 17L214 23L215 22L217 19L215 15L216 12L220 17L221 22Z'],[54,96,'M52 72L57 74L58 80L65 81L70 84L70 87L74 92L77 98L75 99L72 96L69 99L66 98L61 100L59 102L59 104L56 112L50 113L46 111L46 109L47 108L44 102L44 97L41 92L30 93L28 91L23 89L23 87L31 88L37 86L41 88L43 85L45 85L44 83L47 81L46 78L51 77ZM66 99L66 102L63 104L61 103L63 100Z'],[303,63,'M283 95L279 92L272 93L271 87L269 85L274 82L275 68L277 67L281 67L282 62L280 59L277 57L276 54L272 56L272 50L273 47L275 46L270 43L272 41L270 39L272 38L274 39L272 29L282 36L305 35L316 38L324 38L327 40L333 40L340 33L348 40L348 44L344 51L340 51L333 55L332 62L327 68L324 82L311 80L296 82L286 88Z'],[256,114,'M283 95L283 102L290 107L294 113L289 114L286 117L285 122L285 121L283 121L277 118L277 124L274 126L269 128L267 126L266 130L264 130L260 127L257 129L250 128L244 133L240 133L240 135L233 130L233 126L232 127L230 125L230 123L226 121L219 121L221 119L220 112L223 108L223 106L226 104L228 106L230 105L230 101L238 98L238 94L240 92L246 91L246 90L250 89L252 94L254 94L256 92L258 87L260 86L262 88L268 84L271 87L272 93L279 92Z'],[214,93,'M207 54L213 60L216 60L219 58L221 60L223 60L230 62L232 62L233 64L228 70L228 74L234 76L235 79L239 82L241 89L240 92L238 94L238 98L230 100L230 105L228 106L226 104L223 106L223 108L220 113L214 115L213 117L205 119L203 121L198 121L192 119L195 111L190 109L191 105L189 101L191 101L194 95L192 92L195 89L196 85L194 83L200 79L200 73L201 72L203 74L205 71L202 69L203 66L207 59L204 54Z'],[114,96,'M112 57L112 60L115 60L115 63L117 63L121 68L124 67L128 67L132 69L132 73L135 76L131 80L130 84L133 89L136 98L134 98L133 103L130 105L131 107L133 108L134 106L135 108L133 112L128 114L126 113L125 114L126 118L123 121L120 119L119 121L122 126L117 126L113 128L111 127L108 128L106 127L106 128L103 124L102 126L100 125L101 122L100 113L104 111L101 109L102 108L104 109L108 109L108 107L113 106L113 104L112 102L110 104L107 103L102 105L97 104L100 101L101 101L97 91L96 91L96 87L98 88L106 84L107 85L108 84L106 81L104 80L103 84L98 83L95 78L97 78L96 73L99 74L100 71L102 72L99 60L101 58L104 59L108 56L110 58ZM83 77L88 79L91 77L94 82L93 84L85 83L83 85L82 85L80 78Z'],[249,58,'M272 29L274 39L272 38L270 39L272 41L270 43L275 46L273 47L272 50L272 56L276 54L277 57L280 59L282 62L281 67L277 67L275 68L274 82L262 88L260 86L258 87L256 92L254 94L252 94L250 89L246 90L246 91L240 92L239 82L235 79L233 75L228 74L228 70L233 64L232 62L230 62L223 60L221 60L219 58L216 60L213 60L207 54L210 53L213 55L216 52L218 52L220 50L226 51L227 53L229 52L226 37L225 35L224 35L223 29L221 27L221 25L225 22L225 18L227 17L227 20L229 21L230 20L230 16L232 18L234 16L237 21L246 20L249 24L254 24L259 28L262 27L264 24L268 26Z'],[293,182,'M310 163L313 172L317 174L316 178L317 181L321 182L321 186L319 187L321 190L325 193L328 192L328 196L326 199L306 198L303 200L299 198L302 193L295 190L291 186L288 188L289 192L283 190L283 188L275 190L269 188L265 189L262 188L262 182L263 180L262 175L265 170L266 169L266 164L271 163L272 165L276 164L280 157L280 158L286 159L288 156L289 158L293 155L293 157L299 158L299 160Z'],[144,134,'M126 167L127 167L127 169L124 172L124 167ZM133 112L136 114L138 113L147 116L150 114L152 110L155 108L157 109L156 111L161 109L162 106L167 108L169 108L172 106L175 108L175 115L176 115L178 111L183 109L190 109L195 111L193 118L190 120L191 125L180 134L180 139L178 148L178 150L186 150L188 154L193 154L192 162L188 162L188 165L185 166L186 170L182 170L182 172L180 175L181 178L180 180L170 185L169 183L165 184L165 186L163 187L160 186L159 188L157 186L154 188L151 190L150 194L148 196L145 195L152 175L151 161L152 156L157 152L157 149L152 144L144 144L142 146L140 154L135 155L132 158L130 157L128 153L122 149L121 151L120 150L117 146L116 148L112 147L109 137L110 131L109 130L107 130L106 128L106 127L108 128L111 127L113 128L117 126L121 126L122 126L119 121L120 119L123 121L126 118L125 114L126 113L128 114Z'],[163,93,'M131 82L134 78L135 79L137 78L138 79L143 78L143 76L146 75L145 72L152 71L156 71L156 68L155 67L157 66L156 61L158 62L160 58L164 58L168 61L168 58L172 58L173 58L175 65L180 67L182 70L190 72L189 74L190 77L197 82L194 83L196 85L195 89L192 92L194 95L191 101L189 101L191 105L190 109L178 111L176 115L175 115L175 108L172 106L169 108L167 108L162 106L161 109L156 111L157 109L155 108L152 110L150 114L147 116L138 113L136 114L133 112L135 108L134 106L133 108L130 105L133 103L134 98L136 98L133 89L130 84Z'],[49,147,'M84 113L92 117L92 119L92 121L94 124L94 128L91 128L91 127L89 129L87 127L86 129L85 129L81 124L80 124L77 122L78 120L81 119L81 114ZM49 119L51 118L55 124L58 122L60 125L63 119L70 120L77 126L80 127L81 130L87 132L90 137L88 137L88 135L87 135L87 136L85 137L87 139L86 140L82 135L81 136L82 138L79 141L77 139L78 142L76 143L76 145L74 146L72 144L71 145L72 147L71 147L69 152L67 151L64 153L64 156L58 154L58 156L60 160L58 161L54 159L55 157L53 158L52 160L52 159L50 160L49 157L48 160L44 158L43 160L37 162L34 165L35 169L30 181L31 184L26 189L22 190L20 185L23 182L25 175L26 174L29 176L29 172L32 169L32 167L24 164L21 157L19 159L12 154L12 151L14 152L16 151L14 150L15 148L17 151L18 148L20 148L20 142L17 140L15 135L12 134L13 132L14 134L16 134L16 130L20 131L25 140L26 140L27 134L31 130L32 127L34 133L36 133L37 130L36 126L46 124Z'],[270,149,'M294 113L298 129L298 140L299 142L301 141L304 142L307 145L306 146L308 151L307 152L309 156L310 163L299 160L299 158L297 157L293 157L293 155L289 158L288 156L286 159L280 158L280 157L276 164L272 165L271 163L266 164L266 169L265 170L261 166L258 166L255 168L253 166L251 165L249 169L247 168L246 171L236 170L234 149L242 141L240 135L240 133L244 133L250 128L257 129L260 127L264 130L266 130L267 126L269 128L277 124L277 118L283 121L285 121L285 122L286 117L289 114Z'],[241,193,'M236 170L246 171L247 168L249 169L251 165L253 166L255 168L258 166L261 166L265 170L262 175L263 180L262 186L253 188L253 189L254 192L253 195L255 197L254 198L254 202L255 204L258 203L256 208L258 212L255 217L258 219L257 224L249 224L245 220L245 216L242 212L242 210L239 207L233 204L235 197L222 196L220 191L218 190L216 192L210 188L212 182L212 179L216 179L218 175L221 174L224 172L225 167L228 172Z'],[209,152,'M220 112L221 119L219 121L226 121L230 123L230 125L232 127L233 126L233 130L240 135L242 141L234 149L236 170L228 172L225 167L224 172L221 174L218 175L216 179L212 179L212 182L210 186L210 185L205 184L202 182L204 182L203 181L198 179L194 174L193 176L195 179L195 182L193 182L191 180L190 174L185 174L181 178L180 173L182 172L182 170L186 170L185 166L188 165L188 162L192 162L192 157L193 156L193 154L188 154L186 150L178 150L180 134L191 125L190 120L192 119L195 121L203 121Z'],[281,211,'M262 186L265 189L269 188L275 190L283 188L283 190L289 192L288 188L291 186L295 190L302 193L299 198L303 200L306 198L314 199L313 203L311 204L312 211L308 210L304 215L306 220L302 224L303 229L299 227L291 226L287 224L286 221L282 222L281 218L278 220L276 223L268 225L264 229L264 230L263 228L261 230L258 229L257 224L258 222L256 222L258 219L255 217L258 212L256 208L258 203L255 204L254 202L254 198L255 197L253 195L254 192L253 189L253 188Z']];
const CNR=[84,31,22,40,19,112,17,28,96,14,73,146,9,35,0],LND=['#1f2f33','#6f8f57','#86b06a','#b6c95f','#7fe6cd'];
const PBAR=(x,y,w,k)=>`<rect x="${x}" y="${y}" width="${w}" height="10" rx="2" fill="#1c110a"/><rect x="${x+2}" y="${y+2}" width="${(w-4)*k}" height="6" fill="#57b277"/>`;
const PHUB=()=>PAGE('Pesa')+WOOD(96,42,288,74,9)+HOLE(134,79,22,0,'#c79a5f')+PT(170,72,18,'Pesakast',B,PGO)+PT(170,87,10,'1 muna ootab sind')+PBAR(170,96,120,.62)+PT(298,105,9.5,'158/256 taset','font-weight="600"')+
   prow(124,'Minu liigid maakonniti','253 liiki, 14 maakonda','','').replace('fill="#e4f1e8"','fill="none"')+SP(1,104,132,34)+
   prow(180,'Ideed ja vead','Paku ideid ja teata vigadest',`<g transform="translate(111 195) scale(.83)">${IBUB}</g>`)+
   prow(236,'Seaded','Teavitused, vaatleja nimi, konto',`<circle cx="121" cy="261" r="4" fill="none" stroke="#2d7a4b" stroke-width="1.8"/><circle cx="121" cy="261" r="8.500" fill="none" stroke="#2d7a4b" stroke-width="2.600" stroke-dasharray="3.300 3.375"/>`);
const PTABS=(act)=>[['Karj&auml;&auml;r'],['2026'],['Haruldused']].map((t,k)=>(k===act?GOLD:PDARK)(96+k*98,44,92,28,t[0])).join('');
const PTIL=(x,y,i,n,num,l,o={})=>WOOD(x,y,92,104,6)+HOLE(x+46,y+34,20,i,LVC[l],o.st||'')+(o.egg?'':LVB(l,x+68,y+54,9))+PT(x+46,y+78,9.5,n,`${B} ${M}`)+PT(x+46,y+92,9.5,num,M,'#ffe0a0');
const pesa=[
 {t:'Pesa on sinu nurk',p:'Pesas on sinu saavutused, liigid maakonniti, ideed ja vead ning seaded.',vb:'90 0 300 300',
  d:()=>PHUB()+[[42,74],[124,50],[180,50],[236,50]].map((r,k)=>`<rect x="93" y="${r[0]-3}" width="294" height="${r[1]+6}" rx="12" fill="none" stroke="#ffc93c" stroke-width="3" class="an" style="animation-name:eg-midA;animation-delay:${k*1.5-7.5}s"/>`).join('')},
 {t:'Lisa vaatleja nimi',pr:1,p:'Kirjuta oma nimi nii, nagu see on Elurikkuses. Pesakast teeb sinu vaatlustest saavutused ja neid n&auml;ed ainult sina.',vb:'90 0 300 300',
  d:()=>PKP('Pesakast')+WOOD(96,44,288,244,9)+SP(0,212,54,56)+PT(240,130,13,'Lisa oma Elurikkuse vaatleja nimi',`${B} ${M}`)+PT(112,158,10.5,'Vaatleja nimi','font-weight="600"')+`<rect x="112" y="165" width="256" height="32" rx="6" fill="#fff" stroke="#0f0905" stroke-width="1.500"/><g ${an('outA')}>${T(122,185,11.5,'Eesnimi Perekonnanimi',G)}</g><g ${an('inA')}>${T(122,185,11.5,'Mari Maasikas')}</g>`+GOLD(112,208,256,32,'Salvesta',12)+
   `<g ${an('inB')}><rect x="112" y="250" width="256" height="28" rx="6" fill="#24483b"/>${PT(240,268,10.5,'Loeme sinu vaatlusi &hellip;',M)}</g>`+F2(180,182,240,224)},
 {t:'V&otilde;ta muna vastu',pr:1,p:'Uus tase ootab sind munas. Koputa munale ja sealt koorub taseme lind.',vb:'90 0 300 300',
  d:()=>`<rect x="0" y="0" width="480" height="300" fill="#f2f5f3"/><rect x="84" y="0" width="312" height="300" fill="#17332a"/>`+
   `<g ${an('outB')}><g ${an('outA')}>${PT(240,42,18,'Muna on valmis!',`${B} ${M}`,PGO)}${PT(240,64,11,'Koputa munale, et see kooruks.',M)}${SP(3,180,86,120)}</g><g ${an('midA')}>${PT(240,42,18,'Kohe koorub &hellip;',`${B} ${M}`,PGO)}${SP(4,180,86,120)}</g></g>`+
   `<g ${an('popB','','ctr')}><circle cx="240" cy="136" r="66" fill="#0f0905"/><circle cx="240" cy="136" r="63" fill="${LVC[0]}"/><circle cx="240" cy="136" r="52" fill="#7d9f86" stroke="#0f0905" stroke-width="2"/>${SP(10,196,92,88)}</g>`+
   `<g ${an('inB')}>${PT(240,42,20,'Koorus!',`${B} ${M}`,PGO)}${PT(240,226,15,'P&ouml;ialpoiss',`${B} ${M}`,LVC[0])}${PT(240,243,11,'Kahlajad, 5 liiki',M)}${GOLD(160,256,160,30,'Pesakasti',12)}</g>`+F1(240,150)},
 {t:'Iga tase on lind',pr:1,p:'Esimene tase on p&ouml;ialpoiss ja k&otilde;rgeim suitsup&auml;&auml;suke. Tasemed viivad sind ka uue tiitlini.',vb:'90 0 300 300',
  d:()=>PKP('Pesakast')+WOOD(96,42,288,62,8)+`<rect x="106" y="51" width="44" height="44" rx="5" fill="#1c110a"/><g ${an('outB')}>${SP(16,109,54,38)}${PT(162,79,15,'Kogenud vaatleja',B,PGO)}</g><g ${an('inB')}>${SP(17,109,54,38)}${PT(162,79,15,'Legend',B,PGO)}</g>${PT(162,62,9.5,'Sinu tiitel')}${PBAR(162,86,210,.72)}`+
   LVN.map((n,k)=>{const x=144+(k%3)*96,y=142+Math.floor(k/3)*86;return `<g class="an ctr" style="animation-name:eg-popA;animation-delay:${k*180-700}ms">${LVB(k,x,y,22)}</g>${PT(x,y+42,10.5,n,`${B} ${M}`,LVC[k])}`}).join('')},
 {t:'Vaata, keda otsida',pr:1,p:'Linnur&uuml;hm n&auml;itab piltidega, keda sa pole veel n&auml;inud. T&auml;hed R, SR ja MR on haruldastel liikidel.',vb:'90 0 300 300',
  d:()=>PKP('Pesakast')+PT(98,64,14,'Linnur&uuml;hmad',B)+PTIL(96,76,2,'Kahlajad','35/40',2)+PTIL(194,76,8,'Kakud','5/8',2)+PTIL(292,76,9,'Tihased','9',3)+PTIL(96,188,5,'Eesti liigid','253/300',2)+PTIL(194,188,6,'Vaatlused','1671/2500',2)+PTIL(292,188,7,'Haruldused','33/75',3)+
   `<g ${an('inA')}>${PSH('Kahlajad','Tildrid, r&uuml;did, t&uuml;llid ja teised.',2,LVC[2])}<rect x="96" y="78" width="288" height="38" rx="7" fill="#24483b"/>${LVB(3,116,97,11)}${PT(138,94,11.5,'Merikotkani on puudu 5 liiki',B,LVC[3])}${PT(138,107,9,'Loeb iga liik, mida sa pole veel n&auml;inud.')}${PT(98,138,13,'Veel n&auml;gemata',B,LVC[3])}`+
   ['K&otilde;vernokk-r&uuml;di','Leeter&uuml;di','Mudanepp','Pl&uuml;tt','V&auml;rbr&uuml;di','Lammitilder'].map((n,k)=>PPH(98+(k%3)*98,148+Math.floor(k/3)*76,88,54,n,'#7b6148',{r:k>3?'R':''})).join('')+`</g>`+F1(142,120)},
 {t:'Lisa vanad vaatlused',pr:1,p:'N&auml;gid lindu, aga vaatlus j&auml;i sisestamata? Ava &bdquo;Eesti liigid&ldquo;, vajuta &bdquo;Lisa n&auml;htud liike&ldquo; ja vali kuup&auml;ev v&otilde;i aasta.',vb:'90 0 300 300',
  d:()=>PSH('Eesti liigid','Mitu linnuliiki oled Eestis n&auml;inud.',5,LVC[2])+
   `<g ${an('outA')}><rect x="96" y="80" width="288" height="42" rx="7" fill="#24483b"/>${PT(240,101,17,'253',`${B} ${M}`,PGO)}${PT(240,115,9,'liiki n&auml;htud',M)}<rect x="96" y="132" width="288" height="52" rx="7" fill="#ffc93c" stroke="#0f0905" stroke-width="1.500"/>${T(120,166,24,'+',`${B} ${M} style="fill:#20140b"`)}${T(140,152,12,'Lisa n&auml;htud liike',`${B} style="fill:#20140b"`)}${T(140,166,9,'Oled lindu n&auml;inud, aga vaatlus j&auml;i','style="fill:#20140b"')}${T(140,177,9,'sisestamata? Lisa ta siia.','style="fill:#20140b"')}</g>`+
   `<g ${an('inA')}><g ${an('outB')}>${PT(98,90,13,'Vali linnud',B,PGO)}${['K&otilde;vernokk-r&uuml;di','Leeter&uuml;di','Mudanepp','Pl&uuml;tt','V&auml;rbr&uuml;di','Lammitilder'].map((n,k)=>PPH(98+(k%3)*98,100+Math.floor(k/3)*76,88,54,n,k===1?LVC[3]:'#7b6148')).join('')}<rect x="194" y="98" width="17" height="17" fill="${LVC[3]}" stroke="#0f0905"/><path d="M198 106.500l3 3 5.500-6" fill="none" stroke="#0f0905" stroke-width="2"/>${GOLD(96,260,288,30,'Edasi, valitud 1',12)}</g></g>`+
   `<g ${an('inB')}>${PT(98,90,13,'Millal n&auml;gid?',B,PGO)}<rect x="96" y="102" width="288" height="104" rx="7" fill="#3d2514"/>${PPH(108,122,92,64,'Leeter&uuml;di',LVC[3],{name:0})}${PT(214,126,12,'Leeter&uuml;di',B)}<rect x="214" y="136" width="80" height="24" rx="6" fill="#24483b"/>${PT(254,152,9.5,'Kuup&auml;ev',`${B} ${M}`)}<rect x="294" y="136" width="80" height="24" rx="6" fill="${LVC[3]}"/>${T(334,152,9.5,'Ainult aasta',`${B} ${M} style="fill:#0f0905"`)}<rect x="214" y="166" width="160" height="28" rx="6" fill="${PCR}"/>${T(224,184,11.5,'2018','style="fill:#20140b"')}${GOLD(96,260,288,30,'Lisa 1 liik',12)}</g>`+F2(240,158,240,275)},
 {t:'Liigid maakonniti',pr:1,p:'Kaart n&auml;itab, mitu liiki oled igas maakonnas n&auml;inud. Vajuta maakonnale ja n&auml;ed, keda seal veel otsida.',vb:'90 0 300 300',
  d:()=>PKP('Minu liigid maakonniti')+`<rect x="92" y="44" width="296" height="204" rx="8" fill="#12303a" stroke="#0f0905" stroke-width="2"/><g transform="translate(97 47) scale(.8)">${CTY.map((c,k)=>{const n=CNR[k],l=n>=150?4:n>=75?3:n>=25?2:n?1:0;return `<path d="${c[2]}" fill="${LND[l]}" stroke="#0f1d18" stroke-width="1.600" stroke-linejoin="round"${k===8?` ${an('colA',`--c0:${LND[3]};--c1:#ffd34d`)}`:''}/>`}).join('')}${CTY.map((c,k)=>CNR[k]?`<text x="${c[0]}" y="${c[1]+6}" font-size="14" font-weight="700" text-anchor="middle" fill="#fff" stroke="#0f1d18" stroke-width="3" paint-order="stroke">${CNR[k]}</text>`:`<text x="${c[0]}" y="${c[1]+5}" font-size="18" font-weight="700" text-anchor="middle" fill="${PGO}">?</text>`).join('')}</g>`+
   PT(386,262,8.5,'Kaardi piirid: <a href="https://www.amcharts.com/" target="_blank" rel="noopener noreferrer"><tspan text-decoration="underline">amCharts</tspan></a>',E)+
   `<g ${an('inB')}>${PSH('P&auml;rnumaa','Ronk, 96 liiki',1,LVC[2],96)}${PT(98,184,13,'Veel n&auml;gemata',B,LVC[3])}${['Mudanepp','Leeter&uuml;di','Pl&uuml;tt'].map((n,k)=>PPH(98+k*98,196,88,62,n,'#7b6148')).join('')}</g>`+F1(212,160)},
 {t:'Aasta ja haruldused',pr:1,p:'Iga aasta kohta on oma vaade. Vahekaart &bdquo;Haruldused&ldquo; n&auml;itab sinu leide ja seda, keda praegu otsida.',vb:'90 0 300 300',
  d:()=>PKP('Pesakast')+`<g ${an('outA')}>${PTABS(1)}</g><g ${an('inA')}>${PTABS(2)}</g>`+
   `<g ${an('outA')}>${PDARK(170,82,26,24,'&lsaquo;',15)}${PT(240,101,18,'2026',`${B} ${M}`,PGO)}<g transform="rotate(180 297 94)">${PDARK(284,82,26,24,'&lsaquo;',15)}</g>${WOOD(96,116,288,172,8)}${PT(110,138,13,'Sinu linnuaasta',B,PGO)}<rect x="108" y="148" width="264" height="92" fill="#8fc6df"/><path d="M108 216q60-22 130-8t134-10v42H108z" fill="#5f9a5a"/>${[14,8,22,30,52,40,26,20,34,28,12,10].map((h,k)=>`<rect x="${116+k*22}" y="${232-h}" width="5" height="${h}" fill="#5b3a21"/><circle cx="${118.5+k*22}" cy="${229-h}" r="3.500" fill="${k===4?'#e5432f':'#20140b'}"/>`).join('')}${['J','V','M','A','M','J','J','A','S','O','N','D'].map((m,k)=>PT(118.5+k*22,254,9,m,M)).join('')}${PT(110,276,10,'Iga lind postil on &uuml;ks vaatlusp&auml;ev.')}</g>`+
   `<g ${an('inA')}>${PT(98,96,14,'Otsi praegu',B)}${[['Punakurk-kaur','R','2.&ndash;14. jaanuar'],['Tundrakaur','SR','5.&ndash;20. jaanuar']].map((r,k)=>WOOD(96+k*147,106,141,92,7)+PPH(106+k*147,116,121,48,r[0],'#3d2514',{r:r[1],name:0})+PT(107+k*147,178,10.5,r[0],B)+PT(107+k*147,191,9,r[2],'','#ffe0a0')).join('')}${PT(98,220,14,'Sinu kogu',B)}${PT(168,220,14,'33',B,PGO)}${['Habekakk','S&ouml;&ouml;dik&auml;nn','Punajalg-pistrik'].map((n,k)=>PPH(98+k*98,230,88,56,n,LVC[[2,1,3][k]],{r:['SR','R','R'][k],name:0})).join('')}</g>`+F1(338,58)},
];

/* ===== Rakendus ===== */
const app=[
 {t:'Vaheta kaarti',p:'Kaardi &uuml;laservas vahetad kaarti: Linnuliigid, Euroopa v&otilde;i Rariliin.',vb:'200 0 280 290',
  d:()=>side(`<g ${an('outA')}>${T(14,30,15,'Linnuliigid',B)}${stdRows(4)}</g>`+
   `<g ${an('midA')}>${T(14,30,15,'Euroopa',B)}${plainRows([['Siidisaba','Soome &middot; t&auml;na'],['Habekakk','Rootsi &middot; eile','SR'],['Stepikotkas','Poola &middot; 2 p','MR'],['Lumekakk','Soome &middot; 3 p','R']])}</g>`+
   `<g ${an('inB')}>${T(14,30,15,'Rariliin',B)}${plainRows(RL.slice(0,4).map(r=>[r[0],r[1],r[2],r[3]]))}</g>`)+
   MAP('ee',`<g ${an('outA')}>${stdPins(4)}</g><g ${an('inB')}>${PIN('ee','Tartumaa','Habekakk')+PIN('ee','Saaremaa','Stepikotkas',{eb:1})+PIN('ee','Hiiumaa','Lumekakk')}</g>`+
    `<g ${an('midA')}>${osm('eu')}${PIN('eu','Helsinki','Siidisaba')+PIN('eu','Stockholm','Habekakk')+PIN('eu','Gdansk','Stepikotkas')}</g>`)+
   `<rect x="226" y="12" width="232" height="28" rx="14" fill="#fff" stroke="#dde4df"/><g ${an('slideA','--dx:77px')}><g ${an('slideB','--dx:77px')}><rect x="229" y="15" width="74" height="22" rx="11" fill="#e4f1e8" stroke="#2d7a4b"/></g></g>`+
   T(266,30,10,'Linnuliigid',`font-weight="600" ${M}`)+T(342,30,10,'Euroopa',`font-weight="600" ${M}`)+T(419,30,10,'Rariliin',`font-weight="600" ${M}`)+F2(342,26,419,26)},
 {t:'Juhend igal vahekaardil',p:'Linnu ja k&uuml;sim&auml;rgiga nupp avab selle juhendi. See on olemas kaartidel ja iga lehe pealkirja juures.',vb:'90 0 300 300',
  d:()=>PAGE('Uudised')+srcChips(44,-1)+NCARD(76,'Rasvatihane','Talvine linnuvaatlus algab jaanuaris','EO&Uuml; &middot; 2 p')+NCARD(138,'Siidisaba','Siidisabasid on Soomes tavalisest rohkem','BirdLife Suomi &middot; 3 p')+
   `<circle cx="370" cy="24" r="13" fill="#e4f1e8"/><g transform="translate(360.4 14.4) scale(.8)" fill="none" stroke="#2d7a4b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path fill="#2d7a4b" stroke="none" d="M15.6 12.6l-1.9-.6c-.5-1.2-1.7-1.9-3-1.8-1.9.2-3.3 1.8-3.4 3.7L2.4 19.6l4.3-1.4c.9 1 2.3 1.6 3.7 1.5 2.9-.2 4.9-2.9 4.6-5.9z"/><path d="M14 2.5h7a1.5 1.5 0 0 1 1.5 1.5v4.4a1.5 1.5 0 0 1-1.5 1.5h-3.5l-2.3 2v-2H14a1.5 1.5 0 0 1-1.5-1.5V4a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M16.2 5.1a1.3 1.3 0 1 1 1.9 1.1c-.4.2-.6.5-.6.9" stroke-width="1.8"/></g><circle cx="370" cy="24" r="13" fill="none" stroke="#2d7a4b" stroke-width="2" class="an ctr" style="animation:eg-pulseL 1.6s ease-out infinite"/>`+
   panel(110,60,264,170,`<rect x="124" y="74" width="30" height="30" rx="8" fill="#2d7a4b"/>`+T(164,88,12,'EstBirds &mdash; juhend',B)+T(164,101,8.5,'P&otilde;hit&otilde;ed saad selgeks minutiga.',G)+
    [['&Uuml;levaade',0],['Uudised',1],['&Uuml;ritused',0]].map(([n,on],i)=>{const x=124+i*76;return `<rect x="${x}" y="114" width="70" height="22" rx="11" fill="${on?'#2d7a4b':'#fff'}" stroke="${on?'#2d7a4b':'#dde4df'}"/>`+T(x+35,129,9.5,n,`font-weight="600" ${M} fill="${on?'#fff':'#222a26'}"`)}).join('')+
    `<rect x="124" y="146" width="236" height="72" rx="8" fill="#f2f8f4"/>`+[0,1,2].map(k=>`<rect x="134" y="${158+k*16}" width="${[200,170,120][k]}" height="7" rx="3.5" fill="#dde4df"/>`).join(''),an('popA','','ctr'))+F1(370,24)},
 {t:'N&auml;htud liigid ise l&auml;bi',pr:1,p:'L&uuml;lita Seadetes sisse &bdquo;Kriipsuta n&auml;htud liigid automaatselt l&auml;bi&ldquo;. Siis kriipsutab rakendus sinu Elurikkuse ja eBirdi vaatluste liigid kaardil ise l&auml;bi.',vb:'0 0 290 230',
  d:()=>side(`<g ${an('outB')}>`+T(14,32,15,'Seaded',B)+T(14,60,10,'Kaart',`${B} ${G}`)+`<rect x="10" y="70" width="180" height="58" rx="10" fill="#fff" stroke="#dde4df"/>`+T(20,88,10,'Kriipsuta n&auml;htud liigid','font-weight="600"')+T(20,101,10,'automaatselt l&auml;bi','font-weight="600"')+T(20,117,8.5,'T&auml;navu n&auml;htud: 178 liiki',G)+sw(154,91,...SWON)+
   `<rect x="10" y="138" width="180" height="74" rx="10" fill="#fff" stroke="#dde4df"/>`+T(20,156,10,'Elurikkuse vaatleja nimi','font-weight="600"')+T(20,170,9.5,'Mari Maasikas',G)+T(20,190,10,'eBirdi nimi','font-weight="600"')+T(20,204,9.5,'Mari Maasikas',G)+`</g>`+
   `<g ${an('inB')}>${search()}${stdRows(4)}${[0,1,3].map(i=>`<rect x="46" y="${66+i*40}" width="${[46,49,0,54][i]}" height="1.600" fill="#222a26"/>`).join('')}</g>`)+
   MAP('ee',stdPins(4))+F1(169,99)},
 {t:'Ilma v&otilde;rguta',p:'Ilma internetita n&auml;ed viimati laaditud vaatlusi, kaarte, uudiseid ja &uuml;ritusi. Kui &uuml;hendus taastub, tulevad uued andmed.',vb:'200 0 280 290',
  d:()=>side(search()+sbBar()+sbRows())+MAP('ee',stdPins()+`<g ${an('inB')}>${PIN('ee','Tallinn','Sookurg',{fresh:1})}</g>`)+
   `<g ${an('popA','','ctr')}><circle cx="440" cy="40" r="20" fill="#fff" stroke="#dde4df"/><path d="M428 38a17 17 0 0 1 24 0M432 43a11 11 0 0 1 16 0" fill="none" stroke="#6c7f74" stroke-width="2" stroke-linecap="round"/><circle cx="440" cy="49" r="2" fill="#6c7f74"/><path d="M428 28l24 24" stroke="#b45309" stroke-width="2.4" stroke-linecap="round"/></g>`+
   `<g ${an('popB','','ctr')}><circle cx="440" cy="40" r="20" fill="#fff" stroke="#2d7a4b"/><path d="M428 38a17 17 0 0 1 24 0M432 43a11 11 0 0 1 16 0" fill="none" stroke="#2d7a4b" stroke-width="2" stroke-linecap="round"/><circle cx="440" cy="49" r="2" fill="#2d7a4b"/></g>`},
 {t:'Sinu asukoht',p:'Seadetes, mille leiad Pesast, saad sisse l&uuml;litada valiku &bdquo;N&auml;ita minu asukohta&ldquo;. Siis n&auml;ed oma asukohta Linnuliikide kaardil.',vb:'0 0 300 240',
  d:()=>{const [ux,uy]=at('ee','Tartu');return side(T(14,32,15,'Seaded',B)+T(14,60,10,'Kaart',`${B} ${G}`)+`<rect x="10" y="70" width="180" height="58" rx="10" fill="#fff" stroke="#dde4df"/><rect x="20" y="84" width="28" height="28" rx="7" fill="#e4f1e8"/>`+
   `<path d="M34 106s6-5 6-10a6 6 0 0 0-12 0c0 5 6 10 6 10z" fill="none" stroke="#2d7a4b" stroke-width="1.6"/>`+T(56,96,10,'N&auml;ita minu asukohta','font-weight="600"')+T(56,110,8.5,'GPS Linnuliigid (EE)',G)+T(56,121,8.5,'kaardil',G)+
   sw(156,90,...SWON)+`<rect x="10" y="138" width="180" height="58" rx="10" fill="#fff" stroke="#dde4df"/><rect x="20" y="152" width="28" height="28" rx="7" fill="#e4f1e8"/>`+T(56,164,10,'Elurikkuse vaatleja nimi','font-weight="600"')+T(56,179,8.5,'Liigiinfo n&auml;itab sinu vaatlust',G))+
   MAP('ee',stdPins(4)+`<g ${an('inA')}><circle cx="${ux}" cy="${uy}" r="10" fill="#2a7de1" class="an ctr" style="animation:eg-pulseL 1.6s ease-out infinite"/></g><circle cx="${ux}" cy="${uy}" r="7" fill="#2a7de1" stroke="#fff" stroke-width="2.5" ${an('popA','','ctr')}/>`)+F1(171,98)}},
];

const TOPICS=[{id:'core',n:'P&otilde;hit&otilde;ed',s:core,pr:1},{id:'rand',n:'Ennustus ja r&auml;nne',s:rand,pr:1},{id:'hs',n:'Linnukohad',s:hs,pr:1,cam:1},{id:'eu',n:'Euroopa',s:eu,pr:1},{id:'rl',n:'Rariliin',s:rl},{id:'ulevaade',n:'&Uuml;levaade',s:ulevaade},{id:'leiud',n:'Harulduste leiud',s:leiud,pr:1},{id:'uudised',n:'Uudised',s:uudised},{id:'uritused',n:'&Uuml;ritused',s:uritused},{id:'pesa',n:'Pesa ja Pesakast',s:pesa},{id:'ideed',n:'Ideed ja vead',s:ideed},{id:'app',n:'Rakendus',s:app}];

const IC={
 map:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
 trend:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
 chart:'<path d="M4 20V11M10 20V5M16 20v-8M21 20H3"/>',
 news:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
 cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>'};
IC.idea='<path d="M12 21a9 9 0 1 0-8-4.900L3 21l4.900-1A9 9 0 0 0 12 21z"/><path d="M12 8.500v7M8.500 12h7"/>';
IC.find='<path d="M2 12q10-11 20 0-10 11-20 0z"/><circle cx="12" cy="12" r="3"/>';
IC.nest='<path d="M3 13h18c0 4.500-4 7-9 7s-9-2.500-9-7z"/><path d="M7.500 13c0-4 1.700-7 3.500-7s3 2 3.300 7"/><path d="M13.700 8.600c.500-.700 1.100-1.100 1.800-1.100 1.500 0 2.500 2.500 2.500 5.500"/>';
IC.pin='<path d="M12 21c-4.500-4.600-7-8-7-11a7 7 0 0 1 14 0c0 3-2.500 6.400-7 11z"/><circle cx="12" cy="10" r="2.500"/>';
const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const REF=[
 ['map','Linnuliikide kaart','Otsing, liigi rida, m&auml;rgid kaardil',[
  ['Otsing','Leiab liigi eesti nime j&auml;rgi. Otsingukast on k&uuml;lgriba &uuml;laosas.'],
  ['Liigi rida','Igal liigil on oma rida: pilt, nimi ja viimane vaatlus. Nime all olev riba n&auml;itab r&auml;ndekuid ja t&auml;nast p&auml;eva.'],
  ['Haruldusaste','Pildi nurgas olev t&auml;ht n&auml;itab haruldust: R on haruldane, SR v&auml;ga haruldane ja MR eriti haruldane liik.'],
  ['Nupud real','Ava Elurikkuses, GBIF, t&otilde;en&auml;osuse kaart, teavituse kell ja nool, mis avab rea.'],
  ['Avatud rida','Rea avamisel n&auml;ed nuppu &bdquo;Arvuta t&otilde;en&auml;osus&ldquo;, liigiinfot, kevadist saabumist, r&auml;ndeaegu ning viimase vaatluse kohta ja andmeid.'],
  ['N&auml;htud liigid','Nimele vajutades m&auml;rgid liigi n&auml;htuks. Filtrite all olev l&uuml;liti &bdquo;Peida n&auml;htud liigid&ldquo; peidab need nimekirjast ja kaardilt.'],
  ['K&otilde;ik liigid','K&uuml;lgriba nupp &bdquo;K&otilde;ik liigid&ldquo; avab k&otilde;ik liigid piltidega ruudustikuna. N&auml;htud liigid on hallid ja loendur n&auml;itab, mitu oled n&auml;inud.'],
  ['Filtrid','L&uuml;liti &bdquo;7p&ldquo; j&auml;tab alles viimase seitsme p&auml;eva vaatlused. Nupp &bdquo;Uuenda Elurikkusest&ldquo; laadib vaatlused kohe uuesti. Viimase uuenduse aeg on kirjas samas.'],
  ['eBird EE','K&uuml;lgriba nupp &bdquo;eBird EE&ldquo; lisab kaardile eBirdi vaatlused Eestist. Need on eraldi m&auml;rgiga.'],
  ['M&auml;rgid kaardil','T&auml;nase vaatluse m&auml;rgil on vilkuv roheline r&otilde;ngas, eilse m&auml;rgil heleroheline r&otilde;ngas. Kui l&uuml;liti &bdquo;7p&ldquo; on sees, on vanemad m&auml;rgid tuhmimad. V&auml;rskemad m&auml;rgid on pealmised.'],
  ['Tundlikud liigid','Tundlike liikide puhul n&auml;idatakse ainult valda v&otilde;i leiukohta. Pesapaiku ei n&auml;idata kunagi.']]],
 ['trend','Ennustus ja r&auml;nne','T&otilde;en&auml;osus, r&auml;ndeajad, kevadr&auml;nne',[
  ['T&otilde;en&auml;osus','K&uuml;lgriba nupp &bdquo;T&otilde;en&auml;osus&ldquo; avab liikide nimekirja koos t&otilde;en&auml;osusega praegusel perioodil. Iga liik on eraldi real.'],
  ['T&otilde;en&auml;osuse kaart','Sihtm&auml;rgi ikoon v&auml;rvib kaardil ruudud selle j&auml;rgi, kui t&otilde;en&auml;oliselt liiki seal praegu kohtab.'],
  ['R&auml;ndeajad','Avatud real n&auml;ed kevad- ja s&uuml;gisr&auml;nde aega n&auml;dalate kaupa: algust, tippu ja l&otilde;ppu. Hall silt &bdquo;hinnang&ldquo; t&auml;hendab, et aeg on hinnatud.'],
  ['Kevadr&auml;nne','K&uuml;lgriba nupp &bdquo;Kevadr&auml;nne&ldquo; n&auml;itab k&uuml;lgribal sel kevadel saabunud liike ja nende esimest vaatlust Elurikkuses.'],
  ['Oodatavad r&auml;ndajad','Kaardi avamisel n&auml;ed liike, kelle r&auml;ndeaeg praegu k&auml;ib. Nupp &bdquo;&Auml;ra t&auml;na teavitust rohkem kuva&ldquo; peidab akna t&auml;naseks. &Uuml;ksiku liigi saad loendist peita.'],
  ['Ennustuse kiht','Nupp &bdquo;Ennustus&ldquo; kaardi paremas &uuml;lanurgas lisab kaardile hooaja kohad ja l&auml;henevad linnud. Lillad m&auml;rgid on hooaja kohad koos v&otilde;imalusega protsentides, sinised on l&auml;henevate lindude viimased vaatlused.'],
  ['Tuulekaart','K&uuml;lgriba nupp &bdquo;Tuulekaart&ldquo; avab kaardi nurgas Windy tuulekaardi. V&auml;rv n&auml;itab tuule kiirust ja valged jooned suunda. Nupud S, M ja L muudavad akna suurust, X sulgeb selle. Telefonis avaneb tuulekaart kogu ekraanil.']]],
 ['pin','Linnukohad','Head kohad, kuud, parimad kuup&auml;evad',[
  ['Linnukohad','K&uuml;lgriba nupp &bdquo;Linnukohad&ldquo; n&auml;itab Eesti liigirikkamaid linnukohti. Andmed on Elurikkuse viimase kolme aasta vaatlused. Linnum&auml;rgid on sel ajal kaardilt peidetud.'],
  ['Vaatlusp&auml;ev','&Uuml;he vaatleja p&auml;ev &uuml;hes kohas. Koha arv n&auml;itab, mitu liiki v&otilde;id seal n&auml;ha sama arvu vaatlusp&auml;evadega. Nii saab v&otilde;rrelda kohti, kus k&auml;iakse palju ja kus k&auml;iakse v&auml;he.'],
  ['Kuud','&bdquo;Praegu&ldquo; valib selle ja j&auml;rgmise kuu, &bdquo;Terve aasta&ldquo; k&otilde;ik kuud. Kuid saad valida ka &uuml;kshaaval.'],
  ['Millal minna?','Koha parimad kuup&auml;evad ja liikide arv kuude kaupa. Viirutatud kuudel on vaatlusp&auml;evi veel v&auml;he ja arv n&auml;itab seni n&auml;htud liike.'],
  ['Ringid koha sees','Sinine on vesi ja rand, roheline mets ja aed, kollakaspruun niit ja roostik. Vajuta ringile ja n&auml;ed selle linde. Vajuta linnule ja n&auml;ed tema kohti.'],
  ['Harulduste aeg','Haruldused, keda on koha &uuml;mbruses valitud kuudel n&auml;htud v&auml;hemalt kahel aastal. N&auml;ed nende parimat aega Eestis ja viimast vaatlust.'],
  ['Kaitsealused liigid','N&auml;ed, milliseid kaitsealuseid liike on umbes 10 km ulatuses n&auml;htud. T&auml;pset kohta ei n&auml;idata.'],
  ['Vaatlejad','Koha ja ringi juures on kirjas, mitu vaatlejat seal aastas k&auml;ib.'],
  ['Raamatum&auml;rkmed','Pruunid m&auml;rgid kaardil on l&uuml;hikesed m&auml;rkmed linnuraamatust. Nupp &bdquo;Raamatum&auml;rkmed&ldquo; avab nende nimekirja.'],
  ['Tagasi','Rist ja telefoni tagasinupp viivad &uuml;he sammu tagasi. Kui avad Linnukohad tunni aja jooksul uuesti, oled samas kohas.']]],
 ['globe','Euroopa','Riigid, m&auml;rgised, allikad',[
  ['Riigid','Riigi nupud j&auml;tavad alles &uuml;he riigi vaatlused. &bdquo;K&otilde;ik&ldquo; n&auml;itab k&otilde;iki riike.'],
  ['M&auml;rgised','&bdquo;Riigiti&ldquo; paneb liigile m&auml;rgi igasse riiki, &bdquo;Uusim riik&ldquo; ainult sinna, kus teda viimati n&auml;hti.'],
  ['Filtrid','L&uuml;litid &bdquo;Ainult viimased 7 p&auml;eva&ldquo;, &bdquo;Ainult haruldased&ldquo; ja &bdquo;Peida n&auml;htud liigid&ldquo; kitsendavad nimekirja ja kaarti.'],
  ['Liigi kaart','Riik, koht, vaatluste arv ja kas liik on r&auml;ndel. Nupp &bdquo;Ava eBirdis&ldquo; avab vaatluse eBirdis, teine nupp kopeerib koordinaadid.'],
  ['Allikad','eBird, Tarsiger ja LOFK. Sama vaatlus mitmest allikast on &uuml;ks m&auml;rk. Asukohata vaatlused on ainult nimekirjas.'],
  ['Ligikaudne asukoht','Katkendjoonega m&auml;rk t&auml;hendab, et asukoht on teada ainult piirkonna t&auml;psusega.'],
  ['Mitu liiki &uuml;hes kohas','Arv &bdquo;+N&ldquo; m&auml;rgi juures t&auml;hendab mitut liiki samas kohas. Vajutamisel asetuvad liigid ringikujuliselt m&auml;rgi &uuml;mber.'],
  ['GPS-saatjaga linnud','L&uuml;liti n&auml;itab saatjaga lindude viimast asukohta. Tundlike liikide t&auml;pset asukohta ei n&auml;idata.']]],
 ['star','Rariliin','Haruldused, allikas, talverarid',[
  ['Haruldused','Eesti haruldaste liikide v&auml;rskeimad vaatlused Elurikkusest ja eBirdist. Haruldusaste on pildi nurgas: R, SR v&otilde;i MR.'],
  ['Viimased vaatlused','Kaardi avamisel n&auml;ed viimase seitsme p&auml;eva haruldusi. Nupp &bdquo;N&auml;ita kaardil&ldquo; viib nendeni ja &bdquo;&Auml;ra t&auml;na teavitust rohkem kuva&ldquo; peidab akna t&auml;naseks.'],
  ['Allikas','Valik &bdquo;Allikas&ldquo; n&auml;itab k&otilde;iki vaatlusi v&otilde;i ainult Elurikkuse v&otilde;i eBirdi omi.'],
  ['J&auml;rjestus','&bdquo;Uusim enne&ldquo; paneb v&auml;rskeimad vaatlused ette, &bdquo;T&auml;hestikuline&ldquo; sorteerib nime j&auml;rgi.'],
  ['Talverarid','Talverarid on liigid, mis on Eestis haruldased ainult talvel. Nende vaatlused 1. detsembrist veebruari l&otilde;puni on nimekirjas eraldi jaotises. L&uuml;liti &bdquo;Talverarid&ldquo; n&auml;itab v&otilde;i peidab need.'],
  ['Liigi kaart','Koht, vaatleja, k&auml;itumine ja isendite arv. T&auml;pse asukoha korral avab nupp &bdquo;Ava Waze\'is&ldquo; teekonna.'],
  ['Ligikaudne asukoht','Tundliku leiu m&auml;rk on katkendjoonega ja Waze\'i nuppu pole.']]],
 ['chart','&Uuml;levaade','Arvud, haruldused, ennustus',[
  ['Arvud &uuml;lal','Viimase kahe n&auml;dala haruldused Eestis ja naabermaades ning l&auml;henevad linnud. &Uuml;levaade uueneb kaks korda p&auml;evas.'],
  ['Eesti','Viimase kahe n&auml;dala haruldused Eestis. Nupp &bdquo;N&auml;ita kaardil&ldquo; n&auml;itab vaatlust kaardil.'],
  ['Euroopa','Haruldused naaberriikidest ja mujalt Euroopast.'],
  ['T&otilde;en&auml;osus','Liigid kolmes r&uuml;hmas: &bdquo;Juba Eestis&ldquo;, &bdquo;L&auml;henemas&ldquo; ja &bdquo;Hooaeg&ldquo;. Protsent n&auml;itab v&otilde;imalust liiki Eestis n&auml;ha.',1],
  ['Kas ennustus oli &otilde;ige?','Hinda ennustust: &otilde;ige, osaliselt, vale v&otilde;i v&otilde;imatu. M&auml;rkus aitab j&auml;rgmist ennustust parandada.',1],
  ['Naabermaad','Naaberriikide hiljutised haruldused.',1],
  ['Saabujad','Jaanuarist juulini n&auml;ed sel aastal saabunud liike.',1]]],
 ['find','Harulduste leiud','Leiu leht, m&auml;rkimine, vestlus, teated',[
  ['Kus see on','&bdquo;Harulduste leiud&ldquo; on &Uuml;levaate alguses. Seal on viimase 60 p&auml;eva mega- ja superharuldused ning Eestile uued liigid.',1],
  ['Leiu leht','Pilt, koht, viimase vaatluse aeg, lindude ja vaatlejate arv. Nupp &bdquo;Juhata kohale&ldquo; avab teekonna, &bdquo;Kaart&ldquo; n&auml;itab leiukohta Rariliini kaardil. Kui vestlus on suletud, siis &bdquo;Juhata kohale&ldquo; nuppu enam ei ole.',1],
  ['M&auml;rkimine','&bdquo;Meeldib&ldquo;, &bdquo;Olen teel&ldquo;, &bdquo;N&auml;gin&ldquo; ja &bdquo;Ei leidnud&ldquo;. Arvule vajutades n&auml;ed, kes mida m&auml;rkis, ja saad talle vestluses kirjutada.',1],
  ['Vestlus','Kirjutada ja pilte lisada saab, kuni lindu on viimase viie p&auml;eva jooksul n&auml;htud, k&otilde;ige kauem kaks n&auml;dalat. Siis vestlus suletakse ja s&otilde;numid kustutatakse.',1],
  ['Sinu nimi vestluses','Nime valid ise ja saad seda hiljem muuta. E-posti teised ei n&auml;e.',1],
  ['Sobimatu s&otilde;num','S&otilde;numi k&otilde;rval olev nupp avab valiku &bdquo;Teata sobimatust s&otilde;numist&ldquo;. Oma s&otilde;numi saad sealt kustutada.',1],
  ['Kaitsealused liigid','N&auml;ed ainult maakonda. Vestlust ja pilte seal pole, sest need v&otilde;iksid koha avaldada.',1],
  ['Harulduste teated','Vali Seadetes, millistest haruldustest teate saad: Eestile uus liik, megaharuldused, superharuldused v&otilde;i haruldused naabermaades.',1],
  ['Kui tihti teade tuleb','Sama liigi kohta tuleb samas maakonnas kuni kaks teadet p&auml;evas. Kui liik leitakse uues maakonnas, saad teate kohe.',1]]],
 ['news','Uudised','Allikad, arhiiv, t&otilde;lge, otsing',[
  ['Allikad','EO&Uuml; ja naaberriikide linnu&uuml;hingud. Allika nupp j&auml;tab alles &uuml;he allika uudised.'],
  ['Naaberriikide uudised','Naaberriikide linnu&uuml;hingute uudised.',1],
  ['T&otilde;lge','V&otilde;&otilde;rkeelsed uudised on t&otilde;lgitud eesti keelde. Artiklis vahetab nupp t&otilde;lke ja originaali.'],
  ['Viimased ja arhiiv','Vaade &bdquo;Viimased&ldquo; n&auml;itab viimase kahe n&auml;dala uudiseid. Vanemad uudised liiguvad ise vaatesse &bdquo;Arhiiv&ldquo;.'],
  ['Otsing','Leiab uudised m&auml;rks&otilde;na j&auml;rgi.'],
  ['Artikkel','Nupp &bdquo;Ava originaal&ldquo; avab uudise algallikas. Nupp &bdquo;Lae rohkem&ldquo; n&auml;itab vanemaid uudiseid.'],
  ['Teised uudisteallikad','Loendi l&otilde;pus on lingid teistele uudisteallikatele.']]],
 ['cal','&Uuml;ritused','Tulevased, allikad, &uuml;rituse leht',[
  ['Tulevased ja m&ouml;&ouml;dunud','Valik &bdquo;Tulevased&ldquo; v&otilde;i &bdquo;M&ouml;&ouml;dunud&ldquo; vahetab vaadet. &Uuml;ritused on kuude kaupa.'],
  ['Allikas','Nupud &bdquo;EstBirding&ldquo;, &bdquo;EO&Uuml;&ldquo; ja &bdquo;Muu&ldquo; j&auml;tavad alles &uuml;he allika &uuml;ritused.'],
  ['&Uuml;rituse leht','Aeg, koht, kirjeldus ja kaart. &bdquo;Lisa kalendrisse&ldquo; salvestab &uuml;rituse kalendrisse, &bdquo;Ava kaardil&ldquo; n&auml;itab kohta.']]],
 ['nest','Pesa ja Pesakast','Saavutused, tasemed, maakonnad, haruldused',[
  ['Pesa','Sinu oma nurk: Pesakast, Minu liigid maakonniti, Ideed ja vead ning Seaded.'],
  ['Pesakast','Saavutused sinu Elurikkuse vaatlustest. Vaja on ainult vaatleja nime, t&auml;pselt nii, nagu see on Elurikkuses. Tulemusi n&auml;ed ainult sina.',1],
  ['Esimene lugemine','Kui vaatlusi on palju, v&otilde;tab lugemine aega. Pesakast n&auml;itab, kui kaugel see on ja millal andmed j&auml;rgmine kord uuenevad.',1],
  ['Munad','Kui j&otilde;uad uuele tasemele, ootab sind muna. Koputa munale v&otilde;i vajuta &bdquo;V&otilde;ta k&otilde;ik vastu&ldquo;. Vastu v&otilde;etud tase j&auml;&auml;b alles.',1],
  ['Tasemed','P&ouml;ialpoiss, paskn&auml;&auml;r, ronk, merikotkas, kassikakk ja suitsup&auml;&auml;suke. V&auml;ikestes linnur&uuml;hmades on tasemeid v&auml;hem.',1],
  ['Tiitel','Tasemed kokku annavad tiitli algajast elava legendini. Aastavahetusel tiitel ei kao.',1],
  ['Linnur&uuml;hmad','28 r&uuml;hma. Iga r&uuml;hm n&auml;itab, keda sa pole veel n&auml;inud. Kui pool r&uuml;hma on koos, n&auml;itab punane h&uuml;&uuml;um&auml;rk seal uut liiki.',1],
  ['Lisa n&auml;htud liike','&bdquo;Eesti liikide&ldquo; all saad lisada linnud, kelle vaatlus j&auml;i Elurikkusesse sisestamata. Pane juurde kuup&auml;ev v&otilde;i v&auml;hemalt aasta.',1],
  ['Aasta','Aasta saavutused algavad iga 1. jaanuaril uuesti. Varasemad aastad j&auml;&auml;vad alles ja neid saad nooltega vaadata.',1],
  ['Haruldused','Sinu leitud haruldused, veel leidmata liigid ja &bdquo;Otsi praegu&ldquo; koos parimate kuup&auml;evadega.',1],
  ['Minu liigid maakonniti','Liikide arv igas maakonnas, kokku ja aastate kaupa. Maakonnale vajutades n&auml;ed, keda sa seal veel n&auml;inud pole.',1],
  ['Kaitsealused liigid','Neid n&auml;ed nimega, aga vaatluskohta ei n&auml;idata. K&otilde;ige t&auml;psem koht on maakond.',1]]],
 ['idea','Ideed ja vead','H&auml;&auml;letamine, sinu idee, veateade, olekud',[
  ['Kus see on','Pesas on rida &bdquo;Ideed ja vead&ldquo;. Arv rea l&otilde;pus n&auml;itab, mitu uut asja seal on. Loendis on uue asja ees roheline t&auml;pp.'],
  ['H&auml;&auml;letamine','Igal inimesel on &uuml;ks h&auml;&auml;l iga idee ja vea kohta. Uuesti vajutades v&otilde;tad h&auml;&auml;le tagasi.'],
  ['Sinu idee','Nupp &bdquo;Lisa idee&ldquo; avab vormi. Pealkirja kirjutades n&auml;ed sarnaseid ideid.'],
  ['Veateade','Nupp &bdquo;Teata veast&ldquo; on vigade loendis. Rakendus lisab ise versiooni, viimase lehe, seadme ja sinu taseme. Asukohta ega e-posti see ei lisa.'],
  ['Pildid','Veateatele saad lisada kuni kolm pilti. Neid n&auml;evad ainult sina ja administraatorid.'],
  ['Ideede olekud','Uus, Kaalumisel, Plaanis, Arenduses, Valmis, Juba olemas ja Ei tee.'],
  ['Vigade olekud','Uus, Vajab infot, Kinnitatud, Parandamisel, Parandatud, Ei ole viga ja Ei tee.'],
  ['Kommentaarid','Kommenteerida saavad k&otilde;ik, kes on sisse loginud. Teised n&auml;evad sinu nime, mille valid ise. E-posti ei n&auml;idata.'],
  ['Teavitused','Kui teavitused on lubatud, saad teate, kui sinu ideele v&otilde;i veateatele vastatakse, selle olek muutub v&otilde;i keegi seda kommenteerib.'],
  ['Sobimatu sisu','Kolme punktiga nupp avab valiku &bdquo;Teata sobimatust sisust&ldquo;. Oma idee, veateate ja kommentaari saad sealt kustutada.'],
  ['Kaitsealused liigid','Teksti n&auml;evad k&otilde;ik. &Auml;ra kirjuta kaitsealuse liigi ega pesa t&auml;pset asukohta.']]],
 ['bell','Rakendus ja seaded','Kaardi valik, teavitused, v&otilde;rguta kasutus',[
  ['Kaardi valik','Kaartide vahel liigud kaardi &uuml;laservas olevate nuppudega.'],
  ['Juhend','Linnu ja k&uuml;sim&auml;rgiga nupp avab selle juhendi kaartidel ja iga lehe pealkirja juures.'],
  ['Tagasinupp','Telefoni tagasinupp sulgeb avatud akna v&otilde;i viib &uuml;he sammu tagasi.'],
  ['Premium','Lukuga t&auml;histatud funktsioonid on Premium-kasutajatele.'],
  ['Teavitused','Kell liigi real l&uuml;litab teavituse sisse. Teade tuleb, kui liiki on n&auml;htud uuel p&auml;eval, ka siis, kui rakendus on suletud.'],
  ['Brauseri luba','Esimesel korral k&uuml;sib brauser luba. Teavituste olekut n&auml;ed seadetes.'],
  ['V&otilde;rguta kasutus','Ilma internetita n&auml;itab rakendus viimati laaditud andmeid ja kaarte.'],
  ['Seaded','Seaded avad Pesast. L&uuml;liti &bdquo;N&auml;ita minu asukohta&ldquo; lisab sinu asukoha kaardile.'],
  ['Elurikkuse vaatleja nimi','Lisab liigiinfosse sinu viimase vaatluse. Nimi salvestub kontole ja on olemas k&otilde;igis sinu seadmetes. Kui sind on kirja pandud kahel kujul, lisa ka teine nimi.'],
  ['eBirdi nimi','Kirjuta nimi t&auml;pselt nii, nagu eBird seda n&auml;itab. Loetakse ainult Eestis tehtud avalikke nimekirju.',1],
  ['N&auml;htud liigid ise l&auml;bi','Kui lisad vaatluse Elurikkusesse v&otilde;i eBirdi, kriipsutab rakendus liigi Linnuliikide ja Euroopa kaardil ise l&auml;bi. Selleks v&otilde;ib kuluda kuni 8 tundi. K&auml;sitsi tagasi toodud liike ei muudeta.',1]]],
];



const WHY=[
 ['Eesti andmed &uuml;hes kohas','Elurikkus, eBird ja ennustus &uuml;hel kaardil. Ei pea mitme lehe vahel h&uuml;ppama.'],
 ['Iga liik eraldi','Igal liigil on oma rida, t&otilde;en&auml;osus ja r&auml;ndeajad. Koondnumbrid ei peida midagi &auml;ra.'],
 ['Tundlikud liigid on kaitstud','Pesapaiku ei n&auml;idata. Tundlike liikide asukoht on ainult valla v&otilde;i leiukoha t&auml;psusega.'],
];
const whyIll=[
 ()=>{const P=['Matsalu','Tartu','Nigula'].map(k=>at('ee',k)),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
  /* P207g: frame all three pins (the fixed box cut the Tartu pin) */
  return `<svg class="ill" viewBox="${cx-126} ${cy-58} 252 116">${DEFS}${MAP('ee',PIN('ee','Matsalu','Kiivitaja')+PIN('ee','Tartu','Laulur&auml;stas',{eb:1})+PIN('ee','Nigula','Sookurg'))}</svg>`},
 ()=>`<svg class="ill" viewBox="0 0 240 110">${DEFS}<rect width="240" height="110" fill="#f2f8f4"/>${['Sookurg','Kiivitaja','Kuldnokk'].map((n,k)=>`${AVC(26,24+k*31,11,n)}<text x="44" y="${28+k*31}" font-size="11" font-weight="600" fill="#222a26">${n}</text><rect x="150" y="${18+k*31}" width="72" height="12" rx="6" fill="#dde4df"/><rect x="150" y="${18+k*31}" width="${[56,30,44][k]}" height="12" rx="6" fill="#2d7a4b"/>`).join('')}</svg>`,
 ()=>{const [x,y]=at('ee','Tartumaa'),vx=Math.min(Math.max(x-126,200),480-252);return `<svg class="ill" viewBox="${vx} ${y-58} 252 116">${DEFS}${MAP('ee',`<circle cx="${x}" cy="${y}" r="34" fill="rgba(45,122,75,.22)" stroke="#2d7a4b" stroke-width="1.8" stroke-dasharray="4 3"/><path d="M${x} ${y-22}l22 8v13c0 13-9 21-22 25-13-4-22-12-22-25V${y-14}z" fill="#2d7a4b"/><path d="M${x-9} ${y+1}l6 6 12-13" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)}</svg>`}];


  /* decode every data string once (the file stores Estonian as entities) */
  TOPICS.forEach(function(t){ t.n = dec(t.n); t.s.forEach(function(s){ s.t = dec(s.t); s.p = dec(s.p); }); });
  REF.forEach(function(r){ r[1] = dec(r[1]); r[2] = dec(r[2]); r[3].forEach(function(it){ it[0] = dec(it[0]); it[1] = dec(it[1]); }); });
  WHY.forEach(function(w){ w[0] = dec(w[0]); w[1] = dec(w[1]); });

  var EMAIL = 'estbirds@gmail.com', INSTAGRAM = 'estbirds';
  var ICO_LOCK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var PR = ' <em class="pr">' + ICO_LOCK + 'Premium</em>';
  var REF_OPEN = { core: 0, rand: 1, hs: 2, eu: 3, rl: 4, ulevaade: 5, leiud: 6, uudised: 7, uritused: 8, pesa: 9, ideed: 10, app: 11 };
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
        '<div class="ccard"><h4>Kirjuta EstBirdsi arendajale</h4><p>Tagasiside, koost&ouml;&ouml;pakkumine v&otilde;i lihtsalt tervitus &ndash; k&otilde;ige kiiremini j&otilde;uab kohale e-kiri. Iga kiri loetakse l&auml;bi.</p>' +
        '<div class="btns"><a href="mailto:' + EMAIL + '">Saada e-kiri</a><a class="sec" href="https://www.instagram.com/' + INSTAGRAM + '/" target="_blank" rel="noopener">Ava Instagram</a></div></div>' +
        '<div class="clist">' +
        '<a class="cl" href="mailto:' + EMAIL + '"><i>' + ICO_MAIL + '</i><div><strong>E-post</strong><small>' + EMAIL + '</small></div></a>' +
        '<a class="cl" href="https://www.instagram.com/' + INSTAGRAM + '/" target="_blank" rel="noopener"><i>' + ICO_IG + '</i><div><strong>Instagram</strong><small>@' + INSTAGRAM + '</small></div></a>' +
        '<div class="best"><b>Ideed ja vead</b> saad saata Pesas, real &bdquo;Ideed ja vead&ldquo;. Seal n&auml;ed ka vastust. <b>Meediap&auml;ringud</b> saada e-kirjaga.</div>' +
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
        '<div class="stext"><span class="n">' + esc(topic.n) + ' &middot; samm ' + (i + 1) + '/' + S.length + ((s.pr || topic.pr) ? PR : '') + '</span><h3>' + esc(s.t) + '</h3><p>' + esc(s.p) + '</p></div></div>';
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
        var vb = (narrow && S[k].vb) ? S[k].vb : '0 0 480 300', vp = vb.split(' ');
        cam = !!(narrow && topic.cam);
        sv.innerHTML = k === i ? '<svg class="scene" viewBox="' + vb + '" style="--still:' + (S[k].still || '-3.9s') + ';--ar:' + (vp[2] / vp[3]).toFixed(3) + '" role="img" aria-label="' + esc(S[k].t) + '">' + DEFS + (cam ? '<g class="cam">' : '<g>') + S[k].d() + '</g></svg>' : '';
        sl.querySelector('.loop').classList.toggle('two', cam);
        var l = sl.querySelector('.loop i'); l.style.animation = 'none'; void l.offsetWidth; l.style.animation = '';
      });
      cur = i;
    }
    Array.prototype.forEach.call(q('.dots').children, function(d, k){ d.setAttribute('aria-current', k === i ? 'true' : 'false'); });
    var ti = TOPICS.indexOf(topic), nt = TOPICS[ti + 1], last = i === S.length - 1;
    q('.ebg-prev').disabled = (i === 0 && ti === 0);
    q('.ebg-next').innerHTML = last ? (nt ? 'J&auml;rgmine teema: ' + esc(nt.n) : 'K&otilde;ik funktsioonid') : 'Edasi';
    /* P207d: offsetLeft is measured from the overlay, not the track; on a wide window that overshot by more than half a slide and the snap skipped a step */
    if (scroll && slides[i]) { var sx = slides[i].offsetLeft - slides[0].offsetLeft; try { track.scrollTo({ left: sx, behavior: 'smooth' }); } catch (e) { track.scrollLeft = sx; } }
    /* P207c: on a phone the buttons sit below the scene; bring the scene back into view when it was scrolled past */
    if (scroll) { var sc = q('.ebg-scroll'), tr = track.getBoundingClientRect(), sr = sc.getBoundingClientRect(); if (tr.top < sr.top) sc.scrollTop -= (sr.top - tr.top) + 8; }
    /* P207h: on a phone, when the pinned nav covers this step's text, lift the page just enough (never past the top of the picture) */
    if (scroll && narrow && slides[i]) { var sc2 = q('.ebg-scroll'), tp = slides[i].querySelector('.stext p').getBoundingClientRect(), nv = q('.tnav').getBoundingClientRect(), t2 = track.getBoundingClientRect(), s2 = sc2.getBoundingClientRect(), d = tp.bottom + 6 - nv.top; if (d > 0) sc2.scrollTop += Math.min(d, Math.max(0, t2.top - s2.top - 4)); }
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
        hit.map(function(it){ return '<div class="it"><dt>' + hl(it[0], qq) + (it[2] ? PR : '') + '</dt><dd>' + hl(it[1], qq) + '</dd></div>'; }).join('') + '</dl></details>';
    }).join('');
    q('.accs').innerHTML = any ? html : '<p class="empty">Midagi ei leitud. Proovi m&otilde;nda teist s&otilde;na.</p>';
  }

  function build(){
    if (root) return root;
    if (!document.getElementById('ebGuideCss')){ var st = document.createElement('style'); st.id = 'ebGuideCss'; st.textContent = CSS; document.head.appendChild(st); }
    root = document.createElement('div');
    root.id = 'ebGuide';
    root.className = 'hidden-in-export' + (premium ? ' is-prem' : '');
    root.innerHTML = shell();
    document.body.appendChild(root);
    q('.topics').innerHTML = TOPICS.map(function(t){ return '<button type="button" role="tab" data-id="' + t.id + '">' + esc(t.n) + (t.pr ? '<span class="lk" title="Premium">' + ICO_LOCK + '</span>' : '') + '<small>' + t.s.length + '</small></button>'; }).join('');
    q('.why').innerHTML = WHY.map(function(w, i){ return '<article>' + whyIll[i]() + '<h4>' + esc(w[0]) + '</h4><p>' + esc(w[1]) + '</p></article>'; }).join('');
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
  /* the Linnuliigid and Euroopa maps are premium-only, so their guide hides the Premium tags; the React tabs call setPremium() */
  var premium = /\/maps\/(linnuliigid|europe)\//.test(location.pathname);
  function setPremium(on){ premium = !!on; if (root) root.classList.toggle('is-prem', premium); }
  window.EBGuide = { open: open, close: close, isOpen: isOpen, setPremium: setPremium };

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
