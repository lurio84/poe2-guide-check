/** R-11-html: inline stylesheet of report.html (d-mix design: dark, gold accent, game tooltip cards). */
export const HTML_CSS = String.raw`
:root{
  --font:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
  --display:"Palatino Linotype","Book Antiqua",Palatino,"URW Palladio L",Georgia,serif;
  --r-s:3px;
  --ease:cubic-bezier(.2,.8,.2,1);
  --bg:#121110;--surface:#1A1815;--sunken:#211E1A;--line:#2C2823;--line-2:#3E382F;
  --text:#E8DFD0;--text-2:#BDB4A6;--muted:#938B7F;
  --gold:#F5C451;--gold-hi:#FFD36B;--gold-line:#8A6D2C;--gold-faint:rgba(245,196,81,.10);--gold-glow:rgba(245,196,81,.22);
  --gain:#AFC46A;--loss:#E85C50;--flat:#5E584F;
  --caution:#FF8F4A;--caution-bg:rgba(255,143,74,.08);--caution-line:rgba(255,143,74,.40);
  --hover:#1F1C18;--sel:#26221C;--scrim:rgba(0,0,0,.5);
  color-scheme:dark;
}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;color:var(--text);font:14px/1.5 var(--font);-webkit-font-smoothing:antialiased;
  background:radial-gradient(1400px 520px at 50% -160px,rgba(245,196,81,.06),transparent 70%),var(--bg);min-height:100vh}
code{font-family:inherit;font-size:inherit}
button{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:2px}
.num,.metric-val,.tbl td.num,.fcount,.count,.c-rank,.progress-n{font-variant-numeric:tabular-nums}

.bar{position:sticky;top:0;z-index:30;background:linear-gradient(#1A1712,#131210);border-bottom:1px solid var(--line-2);box-shadow:0 1px 0 rgba(245,196,81,.07),0 8px 24px -8px rgba(0,0,0,.6)}
.bar-in{max-width:1760px;margin:0 auto;padding:0 40px;height:60px;display:flex;align-items:center;gap:32px}
.brand{display:flex;align-items:baseline;gap:10px;white-space:nowrap}
.nw{white-space:nowrap}
.brand-mark{align-self:center;width:13px;height:13px;transform:rotate(45deg);border:1px solid var(--gold-hi);background:linear-gradient(135deg,var(--gold-hi),#A8761F);box-shadow:0 0 10px var(--gold-glow)}
.brand-name{font:600 21px/1 var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}
.brand-sub{font-size:12px;color:var(--muted)}
kbd{font:500 11px/1 var(--font);min-width:18px;height:18px;padding:0 5px;display:inline-flex;align-items:center;justify-content:center;border-radius:3px;border:1px solid var(--line-2);border-bottom-width:2px;color:var(--gold);background:var(--sunken)}
.keys{margin-left:auto;display:flex;gap:12px;align-items:center;color:var(--muted);font-size:12.5px;white-space:nowrap}
.keys span{display:inline-flex;gap:4px;align-items:center}

main{max-width:1760px;margin:0 auto;padding:30px 40px 80px}

.head{display:grid;grid-template-columns:minmax(0,1fr);padding-bottom:16px;border-bottom:1px solid var(--line);position:relative}
.head::after{content:"";position:absolute;left:0;bottom:-4px;width:7px;height:7px;transform:rotate(45deg);background:var(--gold-line)}
.who h1{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;font-weight:400}
.who-skill{font:600 30px/1.05 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--gold);text-shadow:0 0 24px rgba(245,196,81,.18)}
.who-vs{font:400 17px/1.4 var(--font);color:var(--text-2)}
.vs{color:var(--muted);font-style:italic;font-family:var(--display)}
.basis{margin:10px 0 0;display:flex;flex-direction:column;gap:3px;font-size:13px}
.basis div{display:flex;gap:6px}
.basis dt{color:var(--muted)}
.basis dd{margin:0;color:var(--text)}
.guide-sets{margin-top:6px;font-size:13px}
.guide-sets summary{width:fit-content;color:var(--gold);cursor:pointer}
.guide-sets .basis{margin-top:6px}
.standing{margin:12px 0 0;max-width:1300px;color:var(--text);font-size:21px;line-height:1.35;font-weight:500;text-wrap:pretty}
.standing b{color:var(--gold-hi);font-weight:600;white-space:nowrap}
.in-short{margin:0 0 10px;max-width:1100px;color:var(--text);font-size:14px;line-height:1.45}
/* the scenario of the cards on one line, the rest one click away */
.scenario{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 22px;margin-top:10px}
.scenario .basis{flex-flow:row wrap;gap:2px 22px;margin:0}
.who .summary-list{margin-top:8px}
.how{margin:0;font-size:13px}
.how a{color:var(--gold);text-decoration-color:var(--gold-line);text-underline-offset:3px}
.how a:hover{color:var(--gold-hi)}
.measured{margin-top:34px;border-top:1px solid var(--line);scroll-margin-top:70px}
.fold-measured .basis{margin-top:0}
.fold-measured .basis dt{flex:none}
/* a small list inside the section, not a section of its own */
.fold-measured .guide-sets summary{display:list-item;list-style:disclosure-closed inside;padding:0;background:none}
.fold-measured .guide-sets[open] summary{list-style-type:disclosure-open}
.set-notes{display:flex;flex-direction:column;gap:4px}
.set-notes .att-kind{color:var(--gold)}
.notice.ggg{max-width:1100px;margin:24px auto 0;padding:0 16px;text-align:center}
.notice{margin:16px 0 0;color:var(--muted);font-size:12px}
.help-line{max-width:1100px;margin:24px auto 0;padding:0 16px;text-align:center}
.help-line code{font:inherit;overflow-wrap:anywhere;user-select:all}
.tool-footer{max-width:1100px;margin:24px auto;padding:0 16px;text-align:center}
.summary{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.summary .md-p{margin:0}
.summary-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;font-size:13px;color:var(--text-2)}
.summary-list strong{color:var(--muted);font-weight:500}
.summary-list code{color:var(--gold);font-weight:600}
.profiles-cap{margin:8px 0 0;font:600 15px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}

.tbl-wrap{overflow-x:auto;container-type:inline-size;background:linear-gradient(90deg,var(--bg,#12100d),transparent) 0 0/24px 100% no-repeat local,linear-gradient(270deg,var(--bg,#12100d),transparent) 100% 0/24px 100% no-repeat local,linear-gradient(90deg,rgba(0,0,0,.85),transparent) 0 0/16px 100% no-repeat scroll,linear-gradient(270deg,rgba(0,0,0,.85),transparent) 100% 0/16px 100% no-repeat scroll}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{font-weight:500;color:var(--muted);text-align:left;padding:6px 10px;border-bottom:1px solid var(--line-2);white-space:nowrap}
.tbl td{padding:6px 10px;border-bottom:1px solid var(--line);vertical-align:top}
.tbl tr:last-child td{border-bottom:0}
.tbl .num{text-align:right;white-space:nowrap}
.tbl code{color:var(--text);word-break:break-word}
.tbl-config td:nth-child(2) code{white-space:nowrap;word-break:normal}
.tbl-profiles td,.tbl-profiles th{padding:5px 7px}
.tbl-profiles th,.tbl-profiles th.num{white-space:normal;text-wrap:balance;vertical-align:bottom}
/* one-line headers whenever the table has room for them */
@container (min-width:560px){.tbl-profiles td:first-child{white-space:nowrap}}
@container (min-width:636px){.tbl-profiles th,.tbl-profiles th.num{white-space:nowrap}}
.tbl-profiles td{color:var(--text-2)}
.tbl-profiles.hl-realistic tbody tr:nth-child(2) td{color:var(--gold);font-weight:600;background:var(--gold-faint)}

.attention{margin-top:16px;border:1px solid var(--caution-line);border-left:3px solid var(--caution);background:var(--caution-bg);border-radius:var(--r-s);padding:10px 14px;display:flex;flex-direction:column;gap:4px}
.att{margin:0;display:flex;gap:12px;align-items:baseline;font-size:13.5px}
.att-kind{flex:none;font:600 14px var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--caution);min-width:96px}
.att-text{color:var(--text)}
/* a warning in one line, its full text one click away */
.att-more>summary{list-style:none;cursor:pointer}
.att-open{white-space:nowrap;margin-left:4px;color:var(--text-2);font-size:12.5px;text-decoration:underline;text-decoration-color:var(--gold-line);text-underline-offset:3px}
.att-more>summary:hover .att-open,.att-more[open] .att-open{color:var(--gold)}
.att-full{margin:2px 0 6px 108px;max-width:1100px;font-size:13px;line-height:1.45;color:var(--text-2)}

.block-head{display:flex;align-items:baseline;gap:16px;margin:34px 0 14px;flex-wrap:wrap}
.block-head h2{margin:0;font:600 24px/1.15 var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold);display:flex;gap:10px;align-items:baseline}
.count{font:500 14px var(--font);color:var(--muted);letter-spacing:0}
.block-note{margin:0;color:var(--muted);font-size:13px}
.block-note span{display:block}
.summary-note{margin:14px 0 0;color:var(--muted);font-size:13px}
.empty{color:var(--muted)}

.top-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.top{background:linear-gradient(180deg,#1D1A16,#171512);border:1px solid var(--line-2);border-radius:var(--r-s);padding:0 0 18px;cursor:pointer;display:flex;flex-direction:column;gap:14px;transition:border-color .15s,transform .2s var(--ease),box-shadow .2s;position:relative;box-shadow:0 0 0 1px #000,0 12px 28px -18px rgba(0,0,0,.8);animation:rise .45s var(--ease) both}
.top:nth-child(2){animation-delay:.06s}
.top:nth-child(3){animation-delay:.12s}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.top:hover{border-color:var(--gold-line);transform:translateY(-2px);box-shadow:0 0 0 1px #000,0 0 22px -8px var(--gold-glow)}
.top.sel{border-color:var(--gold)}
.top-head{display:flex;align-items:center;gap:14px;padding:14px 20px 13px;background:linear-gradient(180deg,rgba(245,196,81,.09),transparent);border-bottom:1px solid var(--gold-line);position:relative}
.top-head::before,.top-head::after{content:"";position:absolute;bottom:-4px;width:7px;height:7px;transform:rotate(45deg);background:var(--gold-line)}
.top-head::before{left:-4px}
.top-head::after{right:-4px}
.top-label{margin:0;font:600 20px/1.25 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--gold-hi);flex:1;min-width:0;overflow-wrap:anywhere;text-wrap:balance;display:flex;align-items:center;min-height:2.5em}
/* room for two lines in every top card, so the three headers (and their corner ornaments) line up */
.top-label>.top-rank,.vc-label>.top-rank{flex:none;margin-right:.3em}
/* titles and row names are the buttons that open the panel */
.row-name,.card-open{appearance:none;background:none;border:0;margin:0;padding:0;font:inherit;letter-spacing:inherit;text-align:left;cursor:pointer;min-width:0}
.card-open{color:inherit;overflow-wrap:anywhere}
.top:has(.card-open:focus-visible),.vcard:has(.card-open:focus-visible){outline:2px solid var(--gold);outline-offset:2px}
.card-open:focus-visible{outline:none}
.top-rank{color:var(--gold);margin-right:4px}
.top-metrics,.top-sides,.top-mods,.top .chips{margin:0 20px}
.top-metrics,.p-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:6px 28px;align-items:end}
.on-build{grid-column:1/-1;font-size:12px;color:var(--muted)}
/* metric: the signed number is the hero, a thin framed bar under it (DOM order name, bar, value kept for the text) */
.metric{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"name val" "bar bar";gap:7px 10px;align-items:baseline;min-width:0}
.metric-name{grid-area:name;font:600 14px var(--display);font-variant:small-caps;letter-spacing:.06em;color:var(--text-2)}
.metric-val{grid-area:val;font:600 30px/1 var(--display);text-align:right;white-space:nowrap;letter-spacing:.01em;text-shadow:0 1px 0 #000,0 0 14px rgba(0,0,0,.9)}
.metric .dbar{grid-area:bar}
.metric .sep{display:inline-block;width:0;overflow:hidden;vertical-align:top}
.metric.gain .metric-val{color:var(--gain);text-shadow:0 1px 0 #000,0 0 12px rgba(175,196,106,.22)}
.metric.loss .metric-val{color:var(--loss);text-shadow:0 1px 0 #000,0 0 12px rgba(216,68,58,.28)}
.metric.flat .metric-val{color:var(--muted)}
.metric.txt .metric-val{font-size:17px;line-height:1.25;white-space:normal}
.sep{color:var(--muted);font-weight:400}
.top-sides{display:flex;flex-direction:column;gap:4px;font-size:13px;padding-top:12px;border-top:1px solid var(--line)}
.side{display:grid;grid-template-columns:52px minmax(0,1fr);gap:8px}
.side-k{color:var(--muted)}
.side-v{color:var(--text);overflow-wrap:anywhere}
.side.side-wide{grid-template-columns:minmax(0,1fr);gap:0;flex-basis:100%;flex-direction:column}
.top-mods{list-style:none;padding:0;display:flex;flex-direction:column;gap:3px;font-size:13px;color:#A9A9F7}
.top-mods li{padding-left:14px;position:relative}
.mods-2col{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:3px 18px;align-items:start;grid-auto-flow:row dense}
.mods-2col .m-guide{grid-column:1}
.mods-2col .m-you{grid-column:2}
.mods-2col .m-both{grid-column:1/-1}
.mods-2col .mods-cap{font-weight:600;color:var(--text-2);font-variant:small-caps;letter-spacing:.05em;padding-left:0}
.mods-2col .mods-cap::before{content:none}
.top-mods li::before{content:"";position:absolute;left:2px;top:.6em;width:5px;height:5px;transform:rotate(45deg);background:var(--gold-line)}
.mod-count{margin:-8px 20px 0;font-size:12px;color:var(--muted)}
.vcard .mod-count{margin:-3px 14px 0}
.mod-k,.chips-k{color:var(--muted);font-size:12px}
.chips{position:relative;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.chip{font-size:12px;line-height:1.35;padding:2px 7px;border-radius:2px;background:var(--sunken);color:var(--text-2);border:1px solid var(--line-2);overflow-wrap:anywhere}
.chip.chip-long{display:block;max-width:100%;min-width:0;white-space:nowrap;text-wrap:nowrap;overflow:hidden;text-overflow:ellipsis}
.chip-warn{background:var(--caution-bg);border-color:var(--caution-line);color:var(--caution);font-weight:600}
.fsep{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* bar: bevelled bronze frame with diamond end caps, centre notch, textured fill */
.dbar{position:relative;display:block;height:8px;margin:0 7px;background:linear-gradient(#050404,#14110D);border:1px solid #6B5430;box-shadow:0 0 0 1px #000,inset 0 1px 2px rgba(0,0,0,.9),0 1px 0 rgba(255,220,150,.06)}
.dbar::after{content:"";position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;margin-left:-.5px;background:#8A6D3B;box-shadow:0 0 0 1px rgba(0,0,0,.6);z-index:2}
.dbar-cap{position:absolute;top:50%;width:8px;height:8px;margin-top:-4px;transform:rotate(45deg);background:linear-gradient(135deg,#C9A45A,#5A4220);box-shadow:0 0 0 1px #000;z-index:3}
.dbar-cap.l{left:-6px}
.dbar-cap.r{right:-6px}
.dbar-fill{position:absolute;top:1px;bottom:1px;width:var(--w);transform:scaleX(0);transition:transform .7s var(--ease)}
.dbar-fill.pos{left:50%;transform-origin:left}
.dbar-fill.neg{right:50%;transform-origin:right}
.dbar-fill.gain{background:repeating-linear-gradient(115deg,rgba(255,255,255,.07) 0 2px,transparent 2px 5px),linear-gradient(180deg,#D9E39A,#8FA548 45%,#4D5E22);box-shadow:0 0 6px rgba(175,196,106,.3)}
.dbar-fill.loss{background:repeating-linear-gradient(115deg,rgba(255,255,255,.06) 0 2px,transparent 2px 5px),linear-gradient(180deg,#E8705F,#A32519 45%,#4E0B06);box-shadow:0 0 6px rgba(216,68,58,.35)}
.dbar-fill.flat{background:var(--flat)}
.grown .dbar-fill,.no-js .dbar-fill{transform:scaleX(1)}
.dbar-lg{height:8px}

.toolbar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:10px}
.filters{display:flex;gap:4px;flex-wrap:wrap}
.filter{border:1px solid var(--line-2);background:var(--surface);border-radius:var(--r-s);padding:5px 12px;cursor:pointer;display:flex;gap:7px;align-items:center;color:var(--text-2);font-size:13px;transition:background .15s,border-color .15s,color .15s}
.filter:hover{border-color:var(--gold-line);color:var(--text)}
.filter.on{background:linear-gradient(#2A2418,#201C15);border-color:var(--gold-line);color:var(--gold-hi);box-shadow:inset 0 -2px 0 var(--gold)}
.fcount{font-size:11.5px;opacity:.7}
.sort{display:flex;gap:4px;align-items:center}
.sort-k{font-size:12.5px;color:var(--muted);margin-right:2px}
.sort-btn,.more,.vg-toggle{border:1px solid var(--line-2);background:var(--surface);border-radius:var(--r-s);padding:5px 12px;cursor:pointer;color:var(--text-2);font:inherit;font-size:13px;transition:background .15s,border-color .15s,color .15s}
.sort-btn:hover,.more:hover,.vg-toggle:hover{border-color:var(--gold-line);color:var(--text)}
.sort-btn:disabled{cursor:default;opacity:.6;border-color:var(--line-2);color:var(--text-2)}
.sort-btn.on{background:linear-gradient(#2A2418,#201C15);border-color:var(--gold-line);color:var(--gold-hi);box-shadow:inset 0 -2px 0 var(--gold)}
.no-js .sort{visibility:hidden;position:absolute;left:-9999px}
.more:not([hidden]){display:block;margin:12px auto 0}
.vg-toggle{margin-left:auto}
.vg-keep .vg-head{cursor:default}
.search{position:relative;display:flex;align-items:center;margin-left:auto}
.search-input{width:300px;height:32px;border-radius:var(--r-s);border:1px solid var(--line-2);background:#0F0E0C;color:var(--text);padding:0 34px 0 12px;font:inherit;font-size:13px;transition:border-color .15s,width .25s var(--ease),box-shadow .15s}
.search-input::placeholder{color:var(--muted)}
.search-input:focus{outline:none;border-color:var(--gold);box-shadow:0 0 0 3px var(--gold-faint);width:360px}
.search kbd{position:absolute;right:8px}
.progress{font-size:12.5px;color:var(--muted);white-space:nowrap}
.progress-n{color:var(--gold);font-weight:600}

.list-head:not([hidden]),.row:not([hidden]){display:grid;grid-template-columns:28px 34px minmax(0,2.1fr) 136px 112px 104px 104px minmax(0,1.4fr);gap:14px;align-items:center;padding:0 14px}
.list-head{font:600 13px var(--display);font-variant:small-caps;letter-spacing:.05em;color:var(--muted);padding-bottom:8px;border-bottom:1px solid var(--gold-line)}
.list-head>.h-num{text-align:right}
.list{list-style:none;margin:0;padding:0}
.row{min-height:48px;padding-top:7px;padding-bottom:7px;border-bottom:1px solid var(--line);cursor:pointer;position:relative;transition:background .12s}
.row:hover{background:var(--hover)}
.row.sel{background:linear-gradient(90deg,rgba(245,196,81,.10),var(--sel) 40%)}
.row.sel::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--gold);box-shadow:0 0 8px var(--gold-glow)}
.row,.top,.vcard{scroll-margin:76px 0 16px}
.ranked-settings{margin-top:30px}
.ranked-settings .vg-head{margin-bottom:0}
.ranked-settings .list-head{margin-top:12px}
.ranked-settings .vg-sub{flex:1 1 320px}
.c-rank{color:var(--muted);font:600 14px var(--display);text-align:right}
.c-name{display:flex;flex-direction:column;min-width:0}
.row-name{overflow-wrap:break-word;word-break:normal;color:var(--text)}
.row-key{color:var(--muted);font-size:12px;overflow-wrap:break-word;word-break:normal}
.c-cat{color:var(--text-2);font-size:12.5px;overflow-wrap:break-word;word-break:normal}
.c-verdict{border-left:3px solid var(--cv);padding:1px 0 1px 9px;font-size:13px;line-height:1.3;min-width:0}
.cv-w{color:var(--cvt,var(--cv));font-weight:600}
.cv-s{display:block;color:var(--text-2);font-size:12px}
.row.done .cv-w{opacity:.45}
.cv-adopt{--cv:var(--gain)}
.cv-keep{--cv:var(--flat);--cvt:var(--text)}
.cv-wait{--cv:#E0A83C;--cvt:#E9BE66}
.cv-none{--cv:var(--flat);--cvt:var(--muted)}
.cv-setting{--cv:#8F8FF5;--cvt:#B4B4FF}
.c-m{display:block;text-align:right}
.c-m .num{font:600 16px var(--display);white-space:nowrap}
.c-m .num.txt{font:400 12px/1.3 var(--font);white-space:normal;display:block}
.c-m.gain .num{color:var(--gain)}
.c-m.loss .num{color:var(--loss)}
.c-m.flat .num{color:var(--muted);font-weight:400}
.c-flags{position:relative;display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0;padding:4px 0}
.c-flags .chip{padding:4px 10px;max-width:100%;min-width:0}
.row.done .row-name,.row.done .c-m .num,.top.done .top-label{opacity:.45;text-decoration:line-through;text-decoration-color:var(--muted)}
.list-empty{color:var(--muted);padding:28px 14px;margin:0}

.done-toggle{display:inline-flex;cursor:pointer;position:relative}
.done-toggle input,.checklist input{position:absolute;opacity:0;pointer-events:none}
.done-box{width:16px;height:16px;border-radius:2px;border:1.5px solid var(--line-2);display:inline-grid;place-items:center;transition:background .15s,border-color .15s;flex:none;background:#0F0E0C}
.done-box::after{content:"";width:8px;height:4px;border-left:2px solid var(--bg);border-bottom:2px solid var(--bg);transform:rotate(-45deg) scale(0);margin-top:-2px;transition:transform .18s var(--ease)}
.done-toggle:hover .done-box{border-color:var(--gold-line)}
input:checked + .done-box{background:var(--gold);border-color:var(--gold);box-shadow:0 0 8px var(--gold-glow)}
input:checked + .done-box::after{transform:rotate(-45deg) scale(1)}
input:focus-visible + .done-box{outline:2px solid var(--gold);outline-offset:2px}

.folds{margin-top:40px;border-top:1px solid var(--gold-line)}
.fold{border-bottom:1px solid var(--line)}
.fold summary{list-style:none;display:flex;align-items:center;gap:14px;padding:15px 4px;cursor:pointer}
.fold summary:hover .fold-title{color:var(--gold-hi)}
.fold-title{margin:0;font:600 19px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold);transition:color .15s}
.fold-meta{color:var(--muted);font-size:12.5px}
.fold-chev{margin-left:auto;width:8px;height:8px;border-right:1.5px solid var(--gold-line);border-bottom:1.5px solid var(--gold-line);transform:rotate(45deg);transition:transform .2s var(--ease)}
.fold[open] .fold-chev{transform:rotate(225deg)}
.fold-body{padding:0 4px 24px;max-width:1400px}
.fold-zero{margin-top:14px;border-top:1px solid var(--line)}
.fold-zero .fold-title{font:inherit;font-size:14px;font-variant:normal;letter-spacing:0;color:var(--text-2)}
.fold-body h3{font:600 16px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold);margin:22px 0 8px}
.md-p{color:var(--text-2);font-size:13px;margin:10px 0;white-space:pre-wrap}
.md-quote{color:var(--caution);font-size:13px;margin:10px 0}
.md-list{margin:0;padding-left:18px;font-size:13px;color:var(--text-2)}
.checklist{list-style:none;margin:0;padding:0;columns:2 560px;column-gap:40px}
.checklist li{break-inside:avoid;padding:4px 0}
.checklist label{display:flex;gap:10px;align-items:flex-start;cursor:pointer;font-size:13px;color:var(--text-2);position:relative}
.checklist .done-box{margin-top:2px}
.checklist input:checked ~ .cl-text{color:var(--muted);text-decoration:line-through}

.scrim{position:fixed;inset:0;background:var(--scrim);opacity:0;pointer-events:none;transition:opacity .2s;z-index:40}
.scrim.on{opacity:1;pointer-events:auto}
.panel{position:fixed;top:0;right:0;bottom:0;width:clamp(560px,44vw,900px);max-width:100vw;background:linear-gradient(180deg,#1B1915,#151310);border-left:1px solid var(--gold-line);box-shadow:-24px 0 48px -16px rgba(0,0,0,.7);z-index:50;transform:translateX(104%);visibility:hidden;transition:transform .32s var(--ease),visibility 0s linear .32s;display:flex;flex-direction:column}
.panel.on{transform:none;visibility:visible;transition:transform .32s var(--ease)}
.p-head{padding:22px 28px 18px;border-bottom:1px solid var(--gold-line);display:flex;gap:16px;align-items:flex-start;background:linear-gradient(180deg,rgba(245,196,81,.07),transparent)}
.p-title{flex:1;min-width:0}
.p-title h2{margin:0 0 6px;font:600 27px/1.2 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--gold-hi);overflow-wrap:anywhere}
.p-sub{display:flex;gap:12px;align-items:center;color:var(--muted);font-size:12.5px;flex-wrap:wrap}
.p-sub code{color:var(--text-2);overflow-wrap:anywhere}
.p-close{border:1px solid var(--line-2);background:var(--sunken);border-radius:var(--r-s);padding:4px 6px 4px 10px;display:flex;gap:8px;align-items:center;cursor:pointer;color:var(--text-2)}
.p-close:hover{border-color:var(--gold-line);color:var(--text)}
.p-body:focus-visible{outline-offset:-3px}
.p-body{overflow-y:auto;padding:20px 28px 40px;display:flex;flex-direction:column;gap:22px}
.p-metrics{padding:14px 22px 16px;border:1px solid var(--line);background:#14120F;border-radius:var(--r-s)}
.p-metrics .metric-val{font-size:32px}
.p-metrics .metric.txt .metric-val{font-size:17px;line-height:1.25;white-space:normal;overflow-wrap:anywhere}
/* panel is narrow: name above value so a long name never meets the number */
.p-metrics{align-items:stretch}
.p-metrics .metric{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr auto;grid-template-areas:"name" "val" "bar"}
.p-metrics .metric-name{overflow-wrap:anywhere}
.p-metrics .metric-val{text-align:left}
.p-sec h3{margin:0 0 8px;font:600 16px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}
.p-sides{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.p-sides ul{margin:0;padding-left:16px;font-size:13.5px}
.p-sides .none{color:var(--muted);font-size:13px}
.p-mods{list-style:none;margin:0;padding:0;font-size:13.5px;display:flex;flex-direction:column;gap:4px;color:#A9A9F7}
.p-lines{margin:0;padding-left:16px;font-size:12.5px;color:var(--text-2);display:flex;flex-direction:column;gap:3px}
.p-tag{font-size:13px;color:var(--text-2);overflow-wrap:anywhere}

.cmp{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
.cmp-col{display:flex;flex-direction:column;gap:10px;min-width:0}
.cmp-cap{font:600 14px var(--display);font-variant:small-caps;letter-spacing:.05em;color:var(--text-2)}
.tt{--tone:#6F6656;--tone-hi:#D8D2C4;--tone-bg:rgba(255,255,255,.05);background:rgba(6,5,4,.97);border:1px solid var(--tone);color:#C8C8C8;font:13.5px/1.4 var(--font);box-shadow:0 0 0 1px #000,0 12px 28px -14px rgba(0,0,0,.8);text-align:center}
.tt.r-unique{--tone:#B5652A;--tone-hi:#E09A5A;--tone-bg:rgba(181,101,42,.30)}
.tt.r-rare{--tone:#8D7D33;--tone-hi:#EDD978;--tone-bg:rgba(231,210,108,.14)}
.tt.r-magic{--tone:#4D4D96;--tone-hi:#9E9EFF;--tone-bg:rgba(143,143,245,.14)}
.tt-slot{text-align:left;font-size:12px;color:var(--muted);padding:4px 10px;background:#0D0B09;border-bottom:1px solid rgba(255,255,255,.05)}
.tt-head{position:relative;padding:9px 12px 8px;background:linear-gradient(180deg,var(--tone-bg),rgba(0,0,0,0) 90%);border-bottom:1px solid var(--tone)}
.tt-head::before,.tt-head::after{content:"";position:absolute;bottom:-4px;width:7px;height:7px;background:var(--tone);transform:rotate(45deg)}
.tt-head::before{left:-4px}
.tt-head::after{right:-4px}
.tt-name,.tt-base{font:600 18px/1.25 var(--display);font-variant:small-caps;letter-spacing:.02em;color:var(--tone-hi)}
.tt-base{font-weight:400;font-size:15.5px}
/* property block, game order: one property per line, label grey, value white (blue when raised) */
.tt-props,.tt-req{padding:7px 12px 3px;font-size:13.5px;line-height:1.5;color:#7F7F7F}
.tt-req{padding:3px 12px}
.tt-cls{color:#7F7F7F}
.tt-pk{color:#7F7F7F}
.tt-pv{color:#F2EFE8}
.tt-pv.aug{color:#8888FF}
.tt-rule{height:1px;margin:5px 34px;background:linear-gradient(90deg,transparent,#8A6D2C 22%,#D9B45E 50%,#8A6D2C 78%,transparent)}
.tt-mods{padding:3px 8px;display:flex;flex-direction:column;gap:1px}
.tt-mods:last-child{padding-bottom:10px}
.tt-mod{position:relative;color:#8F8FF5;padding:1px 14px;line-height:1.45}
.tt-mod.imp{color:#B9B4E8}
.tt-mod.same{opacity:.72}
.tt-mod.diff::before{content:"";position:absolute;left:3px;top:.62em;width:5px;height:5px;transform:rotate(45deg);background:var(--gold);box-shadow:0 0 6px var(--gold-glow)}
.tt-badge{font-size:10.5px;color:#A79C88;margin-right:6px;border:1px solid #3A3328;padding:0 4px;vertical-align:1px}
.tt-state{color:#8F8FF5;font-weight:600;padding:2px 0 9px}
.tt-corrupt{color:#E0483A}
.tt-empty{padding:26px 10px;color:#8D8577;font-style:italic}
.cmp-legend{display:flex;gap:16px;font-size:12px;color:var(--muted);margin-top:10px}
.cmp-legend span{display:inline-flex;gap:6px;align-items:center}
.lg{width:12px;height:12px;background:#060504;border:1px solid #4A4237;opacity:.7}
.lg.diff{width:7px;height:7px;margin:0 2px;transform:rotate(45deg);border:0;background:var(--gold);opacity:1}

/* R-11-verdict-html: verdict line on top cards; secondary groups (keep-yours, no verdict, config) */
.verdict{margin:0 20px;padding:7px 10px;font-size:13px;line-height:1.4;border:1px solid var(--line-2);border-left:3px solid var(--gain);background:rgba(175,196,106,.07);border-radius:2px;color:var(--text)}
.verdict-k{color:#A39B8E;font-size:12px}
.v-adopt .verdict-v{color:var(--gain);font-weight:600}
.v-depends,.v-none{border-left-color:#E0A83C;background:rgba(224,168,60,.07)}
.v-depends .verdict-v{color:#E9BE66;font-weight:600}
.vgroup{margin-top:34px}
.vg-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin-bottom:12px;padding-bottom:7px;border-bottom:1px solid var(--line-2)}
.vg-title{margin:0;font:600 18px/1.2 var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}
.vg-sub{margin:0;font-size:12.5px;color:var(--muted)}
.vg-keep{--vc:var(--gain);--vc-bg:rgba(175,196,106,.06)}
.vg-none{--vc:#E0A83C;--vc-bg:rgba(224,168,60,.06)}
.vg-config{--vc:#8F8FF5;--vc-t:#B4B4FF;--vc-bg:rgba(143,143,245,.06)}
.vg-grid:not([hidden]){display:grid;grid-template-columns:repeat(auto-fill,minmax(min(380px,100%),1fr));gap:12px}
.vcard{background:linear-gradient(180deg,#1B1814,#161411);border:1px solid var(--line-2);border-top:2px solid var(--vc);border-radius:var(--r-s);cursor:pointer;display:flex;flex-direction:column;gap:8px;padding:0 0 11px;position:relative;box-shadow:0 0 0 1px #000;transition:border-color .15s,box-shadow .2s;min-width:0}
.vcard:hover{border-color:var(--gold-line);border-top-color:var(--vc);box-shadow:0 0 0 1px #000,0 0 16px -8px var(--gold-glow)}
.vc-head{display:flex;align-items:center;gap:10px;padding:9px 14px 8px;background:linear-gradient(180deg,var(--vc-bg),transparent);border-bottom:1px solid var(--line)}
.vc-label{display:flex;align-items:baseline;margin:0;font:600 15px/1.25 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--text);flex:1;min-width:0;overflow-wrap:anywhere}
.vc-head>.th{--s:32px}
.vc-metrics{margin:0 14px;font-size:13px;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}
.vc-m-n{font:600 12px var(--display);font-variant:small-caps;letter-spacing:.06em;color:var(--text-2)}
.vc-m-v{font:600 15px var(--display)}
.vc-m.gain .vc-m-v{color:var(--gain)}
.vc-m.loss .vc-m-v{color:var(--loss)}
.vc-m.flat .vc-m-v{color:var(--muted)}
.vc-m .sep{display:inline-block;width:0;overflow:hidden;vertical-align:top}
.vcard .verdict{margin:0 14px;padding:5px 9px;font-size:12.5px;border-left-color:var(--vc);background:var(--vc-bg)}
.vcard .verdict-v{color:var(--vc-t,var(--vc));font-weight:600}
.cfg-sides{flex-direction:row;flex-wrap:wrap;gap:2px 0}
.cfg-sides .side{display:flex;gap:6px;min-width:0}
.cfg-sides .side.side-wide{gap:0}
.cfg-sides .side:not(.side-wide):not(:last-child):not(:has(+.side-wide))::after{content:"\00B7";margin:0 8px 0 2px;color:var(--muted)}
.vcard .top-sides,.vcard .top-mods,.vcard .chips{margin:0 14px}
.vcard .top-sides{font-size:12.5px;padding-top:8px;gap:3px}
.vcard .top-mods{font-size:12.5px}
.vcard.done .vc-label{opacity:.45;text-decoration:line-through;text-decoration-color:var(--muted)}
.vcard.sel{border-color:var(--gold)}
@media (max-width:1100px){.vg-grid{grid-template-columns:1fr}}

@media (max-width:1500px){
  .list-head:not([hidden]),.row:not([hidden]){grid-template-columns:28px 30px minmax(0,2fr) 128px 92px 88px 80px minmax(0,1.25fr)}
}
@media (max-width:1100px){
  .top-grid{grid-template-columns:1fr}
  .top-label{min-height:0}
  .keys{position:absolute;left:-9999px}
}
/* tablet: the name gets the room of the Flags column; a row's flags go under it */
@media (min-width:641px) and (max-width:1100px){
  .list-head:not([hidden]),.row:not([hidden]){grid-template-columns:28px 26px minmax(0,1fr) 122px 78px 74px 70px;column-gap:12px;row-gap:0}
  .list-head>.h-flags{position:absolute;left:-9999px}
  .row>.c-flags{grid-column:3/-1;grid-row:2;padding:4px 0 2px 52px}
  .row>.c-flags:empty{padding:0}
}
/* phone (<=640px): single column, no sideways page scroll; desktop rules above stay untouched */
@media (max-width:640px){
  .bar-in{padding:0 14px;height:52px;gap:12px}
  .brand-name{font-size:18px}
  main{padding:18px 14px 56px}
  .head{grid-template-columns:minmax(0,1fr);gap:20px}
  .who-skill{font-size:28px}
  .who-vs{font-size:15px}
  .who h1{gap:6px}
  /* Profiles: the name on its own line over its four numbers, so no name wraps */
  .tbl-profiles tr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
  .tbl-profiles td:first-child,.tbl-profiles th:first-child{grid-column:1/-1;text-align:left;white-space:nowrap;padding-bottom:0;border-bottom:0}
  .tbl-profiles th:first-child{position:absolute;left:-9999px}
  .who .who-skill .gi{width:44px;height:44px;margin-right:12px}
  .basis{margin-top:10px;gap:1px;font-size:12.5px}
  .standing{margin-top:8px;font-size:16px;line-height:1.35}
  .attention{margin-top:12px;padding:8px 10px}
  .attention .att{display:block;font-size:13px;line-height:1.4}
  .attention .att-kind{min-width:0;margin-right:4px}
  .att-full{margin-left:0}
  .notice{margin-top:10px}
  .basis div{display:block}
  .basis dt,.basis dd{display:inline}
  .basis dd,.att-text,.summary-list li{overflow-wrap:anywhere}
  .att{flex-wrap:wrap;gap:2px 12px}
  .block-head h2{font-size:21px}
  .top-head{padding:12px 14px 11px}
  .top-metrics,.top-sides,.top-mods,.top .chips,.mod-count,.verdict{margin-left:14px;margin-right:14px}
  .metric-val,.p-metrics .metric-val{font-size:26px}
  .vg-grid{grid-template-columns:minmax(0,1fr)}
  .mods-2col{grid-template-columns:minmax(0,1fr)}
  .mods-2col .m-you,.mods-2col .m-guide,.mods-2col .m-both{grid-column:1}
  .mods-2col .mods-cap.m-you{margin-top:6px}
  .toolbar{gap:10px}
  .search{margin-left:0;flex:1 1 100%}
  .search-input,.search-input:focus{width:100%}
  .list-head{position:absolute;left:-9999px}
  .row:not([hidden]){grid-template-columns:28px 26px minmax(0,1fr) minmax(0,1fr);gap:4px 10px;align-items:start;padding:10px 12px}
  .row>:first-child{grid-column:1;grid-row:1}
  .row>.c-rank{grid-column:2;grid-row:1;padding-top:2px}
  .row>.c-name{grid-column:3/-1;grid-row:1}
  .row>.c-verdict{grid-column:3;grid-row:2}
  .row>.c-cat{grid-column:4;grid-row:2;padding-top:1px}
  .row>.c-dps{grid-column:3;grid-row:3;text-align:left}
  .row>.c-ehp{grid-column:4;grid-row:3;text-align:left}
  .row>.c-flags{grid-column:3/-1;grid-row:4}
  .row>.c-dps::before{content:"DPS ";color:var(--muted);font-size:12px}
  body.avg-hit .row>.c-dps::before{content:"Avg hit "}
  .row>.c-ehp::before{content:"EHP ";color:var(--muted);font-size:12px}
  .row>.c-ehp:has(.txt)::before{content:none}
  .c-dps .num.txt{display:inline}
  .row>.c-flags:empty{padding:0;height:0}
  .row .c-flags{padding:2px 0 0}
  .fold summary{flex-wrap:wrap;gap:4px 12px}
  .fold-title{font-size:17px}
  .fold-body{padding:0 2px 20px}
  .fold-body .tbl-wrap,.fold-body pre{max-width:100%}
  .checklist{columns:1}
  .panel{width:100vw}
  .p-head{padding:16px 14px 14px;gap:10px}
  .p-title h2{font-size:22px}
  .p-body{padding:16px 14px 32px}
  .p-metrics{padding:12px 14px}
  .p-sides,.cmp{grid-template-columns:minmax(0,1fr)}
  .tt{max-width:100%;overflow-wrap:anywhere}
}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{transition:none!important;animation:none!important}
  .dbar-fill{transform:scaleX(1)}
}
`;
