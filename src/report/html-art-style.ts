/**
 * R-11-html art layer: stylesheet appended before </body> with the art (html-art.ts). Ported from the approved
 * v3 mock: PoE2-like stone/parchment skin, item tooltips, gem sockets, passive frames. Image classes and the
 * frame variables come from the manifest at report time; the defaults below keep every rule valid without art.
 */
export const ART_CSS = String.raw`
:root{--noise:none;--sep-unique:none;--sep-rare:none;--sep-magic:none;--sep-white:none;--sep-gem:none;
  --pf-normal:none;--pf-notable:none;--pf-keystone:none;--pf-socket:none;--gem-bg:none;--slot-frame:none;
  --sep-normal:var(--sep-white);--sep-none:var(--sep-white)}
/* ===== v2 decoration layer: PoE2-like stone/parchment skin, item tooltips, sockets, passives ===== */
:root{
  --rar-unique:#C9793A;--rar-rare:#F2E46E;--rar-magic:#8C8CFF;--rar-normal:#C8C8C8;--rar-gem:#1BA29B;
  --att-str:#D8553F;--att-dex:#5DBB5A;--att-int:#5E8FF0;--att-none:#9A9286;
  --mod-blue:#8888FF;--mod-imp:#9C978E;--mod-white:#E6E1D6;
  --stone:#17140F;--stone-2:#1D1913;--ink:#0B0A08;
  --bevel:inset 0 1px 0 rgba(255,236,190,.05),inset 0 0 0 1px rgba(0,0,0,.55),inset 0 0 36px rgba(0,0,0,.55);
}
body{background:var(--noise),radial-gradient(1500px 600px at 50% -200px,rgba(245,196,81,.08),transparent 70%),radial-gradient(1200px 900px at 50% 120%,rgba(0,0,0,.6),transparent 70%),linear-gradient(#15130F,#100E0C)}
.bar{background:var(--noise),linear-gradient(#1C1812,#110F0C)}

/* ---------- generic frames ---------- */
.ia{display:block;flex:none;background-position:center;background-size:contain;background-repeat:no-repeat}
.hf{background-repeat:no-repeat,no-repeat,repeat-x;background-position:left center,right center,center center;background-size:auto 100%,auto 100%,auto 100%}
.stone{background:var(--noise),linear-gradient(180deg,var(--stone-2),var(--stone));box-shadow:var(--bevel),0 0 0 1px #000}

/* ---------- gem sockets ---------- */
.gi,.gs{--ac:var(--att-none)}
.a-str{--ac:var(--att-str)}.a-dex{--ac:var(--att-dex)}.a-int{--ac:var(--att-int)}
.a-str-dex{--ac:#C9A24A}.a-str-int{--ac:#B06BC8}.a-dex-int{--ac:#3FB3B0}
.gi{display:inline-block;flex:none;width:24px;height:24px;background-size:118%;background-position:center;border-radius:50%;vertical-align:-7px;margin-right:7px;
  box-shadow:0 0 0 1px #000,0 0 0 2.5px color-mix(in srgb,var(--ac),#000 25%),0 0 0 3.5px #000,0 0 10px -1px var(--ac)}
.gs{display:inline-block;flex:none;width:12px;height:12px;border-radius:50%;margin:0 7px 0 2px;vertical-align:-1px;
  background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.85) 0,color-mix(in srgb,var(--ac),#fff 25%) 22%,var(--ac) 48%,color-mix(in srgb,var(--ac),#000 60%) 100%);
  box-shadow:0 0 0 1px #000,0 0 0 2px #4A4235,0 0 7px -1px var(--ac)}
.gx{white-space:nowrap}
.gx.sup{color:var(--text-2)}
.cm{color:var(--muted)}

/* ---------- inline names ---------- */
.ix{font-weight:600}
.ix.r-unique,.ix.r-unique *{color:var(--rar-unique)}.ix.r-rare{color:var(--rar-rare)}.ix.r-magic{color:var(--rar-magic)}.ix.r-normal{color:var(--rar-normal)}
.row.done .ix,.row.done .gx{color:inherit}

/* ---------- thumbs (rows, card heads, panel head) ---------- */
.th{--s:40px;position:relative;flex:none;width:var(--s);height:var(--s);display:grid;place-items:center;border-radius:3px;
  background:radial-gradient(70% 70% at 50% 40%,var(--glow,rgba(255,255,255,.05)),transparent 75%),#0C0B09;
  box-shadow:inset 0 0 0 1px #000,inset 0 0 12px rgba(0,0,0,.9),0 0 0 1px var(--ring,#3A332A)}
.th .ia{width:88%;height:88%}
.th.r-unique{--ring:#6E3F1D;--glow:rgba(201,121,58,.28)}.th.r-rare{--ring:#6A6231;--glow:rgba(242,228,110,.13)}.th.r-magic{--ring:#3C3C80;--glow:rgba(140,140,255,.16)}
.th-gem,.th-pas{border-radius:50%}
.th-gem{--ring:color-mix(in srgb,var(--ac),#000 20%);box-shadow:0 0 0 1px #000,0 0 0 3px var(--ring),0 0 0 4px #000,0 0 14px -3px var(--ac)}
.th-gem .gi{width:100%;height:100%;margin:0;box-shadow:none;vertical-align:0}
.th-gem .gs{width:46%;height:46%;margin:0}
.th-pas{background:#050403;box-shadow:0 0 0 1px #000,0 0 0 3px #5B5042,0 0 0 4px #000}
.th-pas.k-notable{box-shadow:0 0 0 1px #000,0 0 0 3px #9C7A3A,0 0 0 4px #000,0 0 0 5px #4C3B1C,0 0 12px -2px rgba(245,196,81,.35)}
.th-pas.k-keystone{box-shadow:0 0 0 1px #000,0 0 0 2px #C9A45A,0 0 0 4px #3A2C14,0 0 0 5px #C9A45A,0 0 16px -2px rgba(245,196,81,.5)}
.th-pas.k-socket{border-radius:3px}
.pi{display:block;width:100%;height:100%;border-radius:50%;background-size:cover;background-position:center}
.th-cfg::before,.th-loop::before{font:600 calc(var(--s) * .5)/1 "Segoe UI Symbol",var(--display);color:var(--gold);text-shadow:0 0 8px rgba(245,196,81,.4)}
.th-cfg{--ring:#5E4A24;background:radial-gradient(circle at 50% 40%,#2A2216,#0C0B09 75%)}
.th-cfg::before{content:"\2699"}
.th-cfg.quest::before{content:"\2756"}
.th-cfg.sum::before{content:"\2211"}
.th-loop::before{content:"\21BB";color:var(--text-2)}
/* PoB slot icons are 16x16 white glyphs: tinted mask, integer scale */
.sg{display:block;width:32px;height:32px;background:var(--sgc,#8A7F6C);-webkit-mask:var(--m) center/100% no-repeat;mask:var(--m) center/100% no-repeat;image-rendering:pixelated;opacity:.85}
.r-unique .sg{--sgc:#B26A33}.r-rare .sg{--sgc:#C9BC5A}.r-magic .sg{--sgc:#7B7BE0}
/* jewels, charms, flasks: no PoB art, CSS-drawn */
.jw{display:block;width:56%;height:56%;clip-path:polygon(50% 0,93% 25%,93% 75%,50% 100%,7% 75%,7% 25%);
  background:radial-gradient(circle at 36% 28%,rgba(255,255,255,.9),transparent 22%),linear-gradient(150deg,color-mix(in srgb,var(--jc),#fff 30%),var(--jc) 45%,color-mix(in srgb,var(--jc),#000 55%));filter:drop-shadow(0 0 5px var(--jc))}
.jw-emerald{--jc:#2FA35A}.jw-sapphire{--jc:#3D6FE0}.jw-ruby{--jc:#D0383C}.jw-diamond{--jc:#CFE0EE}.jw-other{--jc:#C9A04A}
.vial{position:relative;display:block;width:38%;height:62%;margin-top:12%;border-radius:30% 30% 40% 40%/18% 18% 30% 30%;border:1px solid rgba(255,255,255,.35);
  background:linear-gradient(transparent 32%,var(--vc) 32%,color-mix(in srgb,var(--vc),#000 50%));box-shadow:0 0 8px -1px var(--vc)}
.vial::before{content:"";position:absolute;left:28%;right:28%;top:-22%;height:22%;background:#6B5A3C;border-radius:2px 2px 0 0}
.vial.life{--vc:#C8363A}.vial.mana{--vc:#3E62D6}.vial.charm{--vc:#C9A04A}

/* ---------- ranked list ---------- */
.list{background:var(--noise),linear-gradient(180deg,rgba(29,25,19,.75),rgba(20,18,15,.6));box-shadow:var(--bevel);border:1px solid #000;border-top:0}
.c-name.has-th{display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;align-items:center}
.row{min-height:56px}
.row:nth-child(even):not(.sel){background:rgba(255,255,255,.012)}
.row:hover{background:linear-gradient(90deg,rgba(245,196,81,.05),transparent 60%)}
.c-rank{font-size:15px;color:#A08E6B}

/* ---------- top 3 hero cards ---------- */
.top{background:var(--noise),linear-gradient(180deg,#201B14,#15120E);box-shadow:var(--bevel),0 0 0 1px #000,0 16px 30px -18px rgba(0,0,0,.9)}
.top-head{gap:12px;padding:12px 18px 11px;background:linear-gradient(180deg,rgba(245,196,81,.12),rgba(245,196,81,.02))}
.top-head>.th{--s:40px}
.top-head .top-label{font-size:19px}
.top .metric-name{font-size:14.5px}
.top-sides.with-items,.top-sides.with-gems{display:grid;grid-template-columns:1fr 1fr;align-content:start;gap:12px;padding-top:14px}
.top-sides.with-items>:not(.iside),.top-sides.with-gems>:not(.gside){grid-column:1/-1}
.iside{position:relative;display:flex;flex-direction:column;align-items:stretch;min-width:0;border:1px solid #000;border-radius:2px;overflow:hidden;
  background:var(--noise),radial-gradient(75% 65% at 50% 42%,var(--glow,rgba(255,255,255,.04)),transparent 78%),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 30px rgba(0,0,0,.8)}
.iside.r-unique{--glow:rgba(201,121,58,.26)}.iside.r-rare{--glow:rgba(242,228,110,.12)}.iside.r-magic{--glow:rgba(140,140,255,.14)}
.iside>.side-k{position:absolute;left:9px;top:6px;font:600 12.5px var(--display);font-variant:small-caps;letter-spacing:.06em;color:#A89B80;z-index:1}
.iside-art{display:flex;gap:6px;align-items:center;justify-content:center;height:150px;padding:22px 10px 6px}
.iside-art .ia{width:150px;height:118px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.85))}
.iside-art.n2 .ia{width:46%}
.iside-art .th{--s:84px;background:transparent;box-shadow:none}
.iside-art .th .sg{width:64px;height:64px;opacity:.5}
.iside-art .th .jw{width:60%;height:60%}
.iside>.side-v{display:block;text-align:center;min-height:48px;padding:13px 40px 11px;font:600 16px/1.2 var(--display);font-size:clamp(12px,1.05vw,16px);font-variant:small-caps;letter-spacing:.02em;color:var(--text);overflow-wrap:normal;word-break:normal;hyphens:none}
.iside>.side-v .ix{font:inherit}
.iside.r-white>.side-v,.iside.r-none>.side-v{color:var(--text-2)}
.iside-empty{color:#6F675A;font:italic 13px var(--font);margin-top:4px}
/* gem sides: skill panel */
.gside{display:block;position:relative;min-width:0;padding:30px 12px 12px;border:1px solid #000;border-radius:2px;background:var(--noise),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 30px rgba(0,0,0,.8)}
.gside>.side-k{position:absolute;left:9px;top:6px;font:600 12.5px var(--display);font-variant:small-caps;letter-spacing:.06em;color:#A89B80}
.gside>.side-v{display:block;overflow-wrap:normal;word-break:normal;hyphens:none}
.skp{display:flex;flex-direction:column;gap:6px;font-size:13.5px}
.skp .gx{display:flex;align-items:center;white-space:normal}
.skp .gx.act{font:600 15.5px/1.2 var(--display);font-variant:small-caps;letter-spacing:.02em;color:var(--gold-hi);margin-bottom:4px}
.skp .gx.act .gi,.skp .gx.act .gs{width:40px;height:40px;margin-right:12px}
.grp-note{display:block;text-align:center;color:var(--text-2)}
.grp-with .nb{white-space:nowrap}
.grp-with .nb .gi{width:18px;height:18px;margin-left:5px;vertical-align:-4px}
.grp-with .nb .gs{width:12px;height:12px;margin-left:5px}
.skp .gx.sup{position:relative;margin-left:19px;padding-left:22px;color:var(--text-2)}
.skp .gx.sup::before{content:"";position:absolute;left:0;top:-9px;bottom:50%;width:12px;border-left:2px solid #5A4C33;border-bottom:2px solid #5A4C33;border-bottom-left-radius:4px}
.skp .gx.sup .gs{width:13px;height:13px}
.skp .cm{display:none}
.skp-none{color:#6F675A;font-style:italic;display:grid;place-items:center;min-height:80px}
/* top mods as a tooltip block */
.top-mods{position:relative;padding:12px 12px 10px;background:rgba(5,4,3,.7);border:1px solid #000;box-shadow:inset 0 0 0 1px #2A251D;color:var(--mod-blue);gap:4px}
.top-mods::before{content:"";position:absolute;left:10%;right:10%;top:-1px;height:8px;background:var(--sep-top,none) center/100% 100% no-repeat}
.top-mods li::before{background:#5A4C33}
.mod-k{color:#6F675A}
.mod-who{color:#A89B80}
.mod-who.you{color:#7FB8B0}

/* ---------- panel ---------- */
.panel{background:var(--noise),linear-gradient(180deg,#1C1813,#12100D)}
.p-head{align-items:center;gap:18px}
.p-head>.th{--s:60px}
.p-head>.th .sg{width:48px;height:48px}
.p-metrics{background:var(--noise),#100E0B;box-shadow:var(--bevel);border-color:#000}
/* in-game item tooltip */
.tt{background:rgba(4,3,2,.96);border:1px solid color-mix(in srgb,var(--tone),#000 25%);box-shadow:0 0 0 1px #000,0 14px 30px -14px rgba(0,0,0,.9);color:var(--mod-blue)}
.tt.r-unique{--tone:#AF6025;--name:#D08540}.tt.r-rare{--tone:#C8B85A;--name:#FFFF77}.tt.r-magic{--tone:#6A6AD8;--name:#9A9AFF}.tt.r-normal,.tt.r-white{--tone:#8A8A8A;--name:#E0E0E0}
.tt-slot{background:#0A0907;font-size:11.5px;color:#8F8575;letter-spacing:.02em}
.tt-art{height:132px;display:grid;place-items:center;background:radial-gradient(55% 70% at 50% 55%,color-mix(in srgb,var(--tone),transparent 72%),transparent 80%),#080706;border-bottom:1px solid #000}
.tt-art .ia{width:120px;height:118px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.9))}
.tt-art .th{--s:96px;background:transparent;box-shadow:none}
.tt-art .th .sg{width:64px;height:64px;opacity:.55}
.tt-head{min-height:62px;padding:8px 52px;display:flex;flex-direction:column;justify-content:center;border-bottom:0;background-color:#000}
.tt-head::before,.tt-head::after{display:none}
.tt.r-magic .tt-head,.tt.r-normal .tt-head{min-height:42px}
.tt-name,.tt-base{color:var(--name);text-shadow:0 1px 2px #000,0 0 10px rgba(0,0,0,.8)}
.tt-name{font-size:18.5px}
.tt-base{font-size:16px;font-weight:600}
.tt-mod{color:var(--mod-blue)}
.tt-mod.imp{color:var(--mod-imp)}
.tt-mod.same{opacity:.72}
.tt-state{color:var(--mod-blue);letter-spacing:.02em}
.tt-corrupt{color:#D20000}
.tt-empty{padding:12px 10px 26px}
.cmp-cap{font-size:15px;color:#A89B80}
/* gem lists in the panel */
.p-sides ul.skp{list-style:none;padding:12px 12px 12px 12px;margin:0;border:1px solid #000;background:var(--noise),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 24px rgba(0,0,0,.8)}
.p-sides ul.skp li{display:flex;align-items:center}
.p-sides ul.skp li.act{font:600 16.5px/1.2 var(--display);font-variant:small-caps;color:var(--gold-hi);margin-bottom:6px}
.p-sides ul.skp li.act .gi,.p-sides ul.skp li.act .gs{width:44px;height:44px;margin-right:14px}
.p-sides ul.skp li.sup{position:relative;margin-left:21px;padding:2px 0 2px 24px;color:var(--text-2)}
.p-sides ul.skp li.sup::before{content:"";position:absolute;left:0;top:-10px;bottom:50%;width:14px;border-left:2px solid #5A4C33;border-bottom:2px solid #5A4C33;border-bottom-left-radius:4px}
.p-sides ul.skp li.sup .gs{width:14px;height:14px}
.p-sides .gx{display:inline-flex;align-items:center}
/* passive card (tree entries) */
.pas-card{display:grid;grid-template-columns:auto minmax(0,1fr);gap:18px;align-items:center;padding:14px 16px;border:1px solid #000;background:var(--noise),radial-gradient(60% 120% at 0 50%,rgba(245,196,81,.08),transparent 70%),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 30px rgba(0,0,0,.8)}
.pas-card>.th{--s:84px}
.pas-head{min-height:54px;padding:6px 60px;display:flex;flex-direction:column;justify-content:center;text-align:center}
.pas-name{font:600 19px/1.2 var(--display);font-variant:small-caps;letter-spacing:.03em;color:#E8D9B0;text-shadow:0 1px 2px #000}
.pas-kind{font-size:12px;color:#A89B80;letter-spacing:.04em}
/* config: two plaques */
.p-sides.cfg>div{padding:10px 14px;border:1px solid #000;background:var(--noise),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920}
.p-sides.cfg ul{list-style:none;padding:0;color:var(--mod-blue)}
.p-sides.cfg li.unset{color:#6F675A;font-style:italic}

/* ---------- folds ---------- */
.fold summary{padding:14px 8px;background:linear-gradient(90deg,rgba(245,196,81,.05),transparent 50%)}
.fold-ico{flex:none;width:30px;height:30px;display:grid;place-items:center}
.fold-ico .th{--s:28px}
.fold-ico .th::before{font-size:15px}
.fold-body{padding:6px 8px 26px}
.fold-body .tbl-wrap{border:1px solid #000;background:var(--noise),rgba(14,12,10,.85);box-shadow:inset 0 0 0 1px #2A251D,inset 0 0 30px rgba(0,0,0,.6)}
.fold-body .tbl th{font:600 13px var(--display);font-variant:small-caps;letter-spacing:.05em;color:#A89B80;border-bottom-color:var(--gold-line);background:rgba(245,196,81,.04)}
.fold-body .tbl tbody tr:nth-child(even) td{background:rgba(255,255,255,.015)}
.fold-body .tbl td .th{--s:24px;display:inline-grid;vertical-align:-7px;margin-right:10px}
.fold-body .tbl td .gi{width:20px;height:20px;vertical-align:-5px}
.cl-kind{display:inline-block;font-size:11.5px;line-height:1.3;padding:0 6px;margin-right:2px;border-radius:2px;border:1px solid #3A332A;background:#0E0C0A;color:#A89B80}
.cl-kind.k-tree,.cl-kind.k-ascendancy{color:#D9C27A;border-color:#5A4C2A}
.cl-kind.k-item,.cl-kind.k-jewel,.cl-kind.k-anoint{color:#D08540;border-color:#5A3A20}
.cl-kind.k-skill-group,.cl-kind.k-support,.cl-kind.k-gem-level{color:#62C3BC;border-color:#24504C}
.cl-kind.k-config{color:#9A9AFF;border-color:#33336A}
.attention{background:var(--noise),var(--caution-bg)}
/* ---------- fixes / polish pass 2 ---------- */
.who-skill{display:flex;align-items:center;min-width:0}
.who-skill .gx{display:inline-flex;align-items:center;white-space:normal}
.who-skill .gi{width:44px;height:44px;margin-right:14px;vertical-align:0;box-shadow:0 0 0 1px #000,0 0 0 3px #8A6D2C,0 0 0 4px #000,0 0 22px -2px var(--gold-glow)}
.gside>.side-v.skp-none{display:grid}
.iside .ix.r-unique{color:#E8975A}
.iside>.side-v,.tt-name,.tt-base{text-shadow:0 1px 2px #000,0 0 8px #000,0 0 14px rgba(0,0,0,.9)}
.r-none .sg,.iside.r-none .sg{--sgc:#5E574C}
.summary .tbl-wrap{border:1px solid #000;background:var(--noise),rgba(14,12,10,.85);box-shadow:inset 0 0 0 1px #2A251D,inset 0 0 30px rgba(0,0,0,.6)}
.summary .tbl th{font:600 13px var(--display);font-variant:small-caps;letter-spacing:.05em;color:#A89B80;border-bottom-color:var(--gold-line)}
.cl-kind.k-attribute,.cl-kind.k-passive-choice,.cl-kind.k-weapon-set-node{color:#D9C27A;border-color:#5A4C2A}
.fold-body>.md-list{list-style:none;padding:12px 16px;border:1px solid #000;background:var(--noise),rgba(14,12,10,.85);box-shadow:inset 0 0 0 1px #2A251D}
.fold-body>.md-list li{position:relative;padding:2px 0 2px 16px}
.fold-body>.md-list li::before{content:"";position:absolute;left:2px;top:.75em;width:5px;height:5px;transform:rotate(45deg);background:var(--gold-line)}
.iside>.side-v{flex:1}
.top .skp .gx.act{font-size:17px}
.top .skp .gx.act .gi,.top .skp .gx.act .gs{width:68px;height:68px;margin-right:14px}
.top .skp .gx.sup{margin-left:33px;font-size:14px}
.top .skp .gx.sup::before{top:-12px}
.top .skp{gap:8px}
.c-name.has-th>.th-gem~.row-name>.gx.act:first-child>.gi{display:none}

/* ================= v3 ================= */
/* passive nodes: icon clipped to the hole of the game's own frame (PoB2 tree sheets, allocated state) */
/* the frame fits the thumb box (same box as item and gem thumbs); the icon shrinks into the frame's hole */
.th-pas{--pf:var(--pf-normal);--pi:62%;border-radius:50%;box-shadow:none;background:radial-gradient(circle closest-side,#0A0806 calc(var(--pi) + 2%),transparent calc(var(--pi) + 5%))}
.th-pas.k-notable{--pf:var(--pf-notable);--pi:50%}
.th-pas.k-keystone{--pf:var(--pf-keystone);--pi:48%}
.th-pas.k-socket{--pf:var(--pf-socket);--pi:58%;border-radius:50%}
.th-pas::after{content:"";position:absolute;inset:0;background:var(--pf) center/contain no-repeat;pointer-events:none}
.th-pas .pi{width:var(--pi);height:var(--pi)}
.pas-card>.th-pas{--s:112px}
/* empty slot the report names (an off-hand next to a two-handed weapon is omitted instead) */
.slot-empty{display:grid;place-items:center;align-content:center;gap:6px;width:92px;height:112px;border:1px dashed #5E5241;border-radius:3px;
  background:repeating-linear-gradient(135deg,rgba(255,255,255,.018) 0 6px,transparent 6px 12px),#090807;box-shadow:inset 0 0 0 3px #090807,inset 0 0 20px rgba(0,0,0,.9)}
.slot-empty .sg{width:32px;height:32px;--sgc:#6A604F;opacity:.6}
.slot-empty .se-l{font:600 11.5px/1.25 var(--display);font-variant:small-caps;letter-spacing:.05em;color:#857A68;text-align:center;padding:0 6px}
.slot-empty .se-l::before{content:"Empty";display:block;color:#A89B80}
.slot-empty .se-l::after{content:attr(data-s)}
.tt-art .slot-empty{height:100px}
/* top-3 gem card: the socket panel grows to the card height, game gem backdrop */
/* the card's spare height goes to the gem panels, not between the lines under them */
.top-sides.with-gems{flex:1;align-items:stretch;grid-template-rows:1fr;grid-auto-rows:min-content}
.top .gside{display:flex;flex-direction:column;justify-content:center;padding:34px 10px 18px;
  background:linear-gradient(180deg,rgba(14,12,10,.2),#0E0C0A 85%),var(--gem-bg) center 30%/150% auto no-repeat,var(--noise),#0E0C0A}
.top .gside>.side-v.skp{align-items:stretch}
.top .skp .gx.act{flex-direction:column;text-align:center;justify-content:center;margin-bottom:14px;font-size:19px}
.top .skp .gx.act .gi,.top .skp .gx.act .gs{width:104px;height:104px;margin:0 0 10px;filter:drop-shadow(0 0 14px color-mix(in srgb,var(--ac,#888),transparent 50%))}
.top .skp .gx.sup{margin-left:6px;padding:5px 0 5px 24px;font-size:14px;border-bottom:1px solid rgba(255,255,255,.03)}
.top .skp .gx.sup .gi,.top .skp .gx.sup .gs{width:24px;height:24px;margin-right:8px}
.top .skp .gx.sup::before{top:-14px;width:16px}
.skp .gx.sup .gi{width:18px;height:18px;margin-right:6px}
/* supports listed without their skill: no line to hang from */
.skp:not(:has(.act))>.sup{margin-left:0;padding-left:0}
.top .skp:not(:has(.act)) .gx.sup{margin-left:0;padding-left:4px}
.skp:not(:has(.act)) .sup::before{content:none}
.p-sides ul.skp li.sup .gi{width:22px;height:22px;margin-right:8px}
.top .gside>.side-v.skp-none{flex:1}
.top .gside>.side-v.skp-none{align-content:center;gap:10px}
/* a gem card with no active skill in either box: each support is drawn large, like the item art of the cards
   beside it, several side by side where they fit. Screen only: paper has no gem art and keeps the list. */
@media screen{
  .top-sides.with-gems:not(:has(.act)) .gside>.side-v.skp{display:flex;flex-flow:row wrap;justify-content:center;align-items:flex-start;align-content:center;gap:14px 4px}
  .top-sides.with-gems:not(:has(.act)) .gx.sup{flex:1 1 76px;max-width:128px;flex-direction:column;gap:6px;margin:0;padding:0;border:0;text-align:center}
  .top-sides.with-gems:not(:has(.act)) .gx.sup .gi,.top-sides.with-gems:not(:has(.act)) .gx.sup .gs{width:calc(72px / var(--z));height:calc(72px / var(--z));margin:0}
  .top-sides.with-gems:not(:has(.act)) .gx.sup:only-child .gi,.top-sides.with-gems:not(:has(.act)) .gx.sup:only-child .gs{width:calc(104px / var(--z));height:calc(104px / var(--z))}
}
/* config / quest / loop markers: no game art exists; the glyph sits in the game's own small-passive frame */
.th-cfg,.th-loop{border-radius:50%;box-shadow:none;background:radial-gradient(circle closest-side,#15110C 69%,transparent 71%)}
.th-cfg::after,.th-loop::after{content:"";position:absolute;inset:0;background:var(--pf-normal) center/contain no-repeat;pointer-events:none}
.th-cfg::before,.th-loop::before{font-size:calc(var(--s) * .38)}
.gi.gi-sup{background-size:contain;background-repeat:no-repeat;border-radius:0;box-shadow:none;filter:drop-shadow(0 1px 2px #000)}
.th-gem .gi.gi-sup{width:82%;height:82%}
/* ================= product port: maintainer fixes, fallbacks, scale ================= */
/* item tooltip properties (game order, built in item-tooltip.ts): grey label, white value, blue when raised */
.tt-props,.tt-req{font-size:14px}
.tt-slot.tt-dup{display:none}
.tt-art{position:relative}
.tt-sockets{position:absolute;right:10px;bottom:8px;display:flex;gap:5px}
.tt-sockets i{width:11px;height:11px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#3A332A,#0B0907 70%);box-shadow:0 0 0 1px #000,0 0 0 2px #6B5430,inset 0 1px 2px rgba(0,0,0,.9)}
/* mod kinds in their game colour (no tags); the differing-mod highlight stays */
.tt .tt-mod.m-enchant,.tt .tt-mod.m-crafted{color:#B4B4FF}
.tt .tt-mod.m-rune{color:#CDA669}
.tt .tt-mod.m-fractured{color:#A29162}
.tt .tt-mod.m-desecrated{color:#D9A86A}
.tt .tt-mod.m-mutated{color:#C88CE6}
/* no art shipped (or none for this report): the v2 CSS rings and glyph plates stand in for the game frames */
.art-off .th-pas{background:#050403;box-shadow:0 0 0 1px #000,0 0 0 3px #5B5042,0 0 0 4px #000}
.art-off .th-pas.k-notable{box-shadow:0 0 0 1px #000,0 0 0 3px #9C7A3A,0 0 0 4px #000,0 0 12px -2px rgba(245,196,81,.35)}
.art-off .th-pas.k-keystone{box-shadow:0 0 0 1px #000,0 0 0 2px #C9A45A,0 0 0 4px #3A2C14,0 0 0 5px #C9A45A}
.art-off .th-pas:not(:has(.pi))::before{content:"";position:absolute;inset:30%;border-radius:50%;background:radial-gradient(circle at 40% 35%,#E8D9B0,#8A6D2C 60%,#3A2C14)}
.art-off .th-cfg,.art-off .th-loop{box-shadow:0 0 0 1px #000,0 0 0 2px #5E4A24,0 0 0 3px #000}
/* an item with neither art nor a slot glyph: a gem-cut plate in its rarity colour */
.ph{display:block;width:44%;height:44%;transform:rotate(45deg);border:2px solid var(--phc,#8A7F6C);background:radial-gradient(circle at 35% 35%,color-mix(in srgb,var(--phc,#8A7F6C),#fff 35%),color-mix(in srgb,var(--phc,#8A7F6C),#000 55%));box-shadow:0 0 10px -2px var(--phc,#8A7F6C)}
.r-unique .ph{--phc:#C9793A}.r-rare .ph{--phc:#E0D060}.r-magic .ph{--phc:#8C8CFF}
/* everything ~16 % larger on wide screens (the approved v3 sizes read small at 1920 px); narrower
   screens keep more columns of room instead (at 1536 px a 1.16 zoom squeezed the ranked names) */
@media (min-width:1800px){html{zoom:1.16}.panel{width:clamp(560px,40vw,820px)}}
@media (min-width:1600px) and (max-width:1799px){html{zoom:1.08}}
/* ================= ui audit: stored resolution, inline icons ================= */
/* --z mirrors the page zoom above, so calc(N px / var(--z)) is N screen pixels on a 1x screen */
:root{--z:1}
@media (min-width:1800px){:root{--z:1.16}}
@media (min-width:1600px) and (max-width:1799px){:root{--z:1.08}}
/* game art is never drawn above its stored size (--nw/--nh, written per image by html-art.ts) on a 1x screen;
   a capped image stays centred in its box (thumbs are grids, art boxes centre their content) */
.ia,.gi,.pi{max-width:calc(var(--nw,9999px) / var(--z));max-height:calc(var(--nh,9999px) / var(--z))}
/* skill icons fill their round socket at their own scale (118 % zoomed them past the stored pixels) */
.gi{background-size:cover}
.gi.gi-sup{background-size:contain}
/* top-3 skill card: the active skill at the skill icon's stored size (88 px game 4k icon) */
.top .skp .gx.act .gi,.top .skp .gx.act .gs{width:calc(88px / var(--z));height:calc(88px / var(--z))}
.top .gside{background-size:auto,min(150%,calc(var(--gem-bg-w,9999px) / var(--z))) auto,auto}
/* passive card: the frame at most at its stored size (PoB2 frames: 96 / 128 / 160 px) */
.pas-card>.th-pas{--s:min(112px,calc(var(--pfw,9999px) / var(--z)));--pfw:var(--pf-normal-w)}
.pas-card>.th-pas.k-notable{--pfw:var(--pf-notable-w)}
.pas-card>.th-pas.k-keystone{--pfw:var(--pf-keystone-w)}
.pas-card>.th-pas.k-socket{--pfw:var(--pf-socket-w)}
/* the separator over a top card's mods keeps the game image's width instead of stretching it */
.top-mods::before{left:50%;right:auto;width:min(80%,calc(364px / var(--z)));transform:translateX(-50%)}
/* wrapped text keeps more than one word on its last line (mods, flags, the long gem-set keys) */
.verdict,.top-mods li,.tt-mod,.chip,.p-tag,.p-lines li,.p-sides li,.cl-text{text-wrap:pretty}
.gw,.chip .nb{white-space:nowrap}
.row-name .gx,.row-name .gw{white-space:normal}
/* PoB2's 16 px slot glyphs stay at whole-pixel multiples (2x, 3x, 4x) whatever the page zoom */
.sg,.slot-empty .sg{width:calc(32px / var(--z));height:calc(32px / var(--z))}
.p-head>.th .sg{width:calc(48px / var(--z));height:calc(48px / var(--z))}
.iside-art .th .sg,.tt-art .th .sg{width:calc(64px / var(--z));height:calc(64px / var(--z))}
/* inline icons in running text: sized to the line, centred on it, even gaps on both sides. "middle" centres on
   the x-height (about 3 px below the text's middle at these sizes), so the offsets centre on the cap height (.35em) */
.gx>.gi,.gx>.gs{vertical-align:middle}
.p-sides .gx{display:inline}
.p-tag .gx>.gi,.p-lines .gx>.gi,.p-sides li .gx>.gi,.row-name .gx>.gi,.tbl td .gx>.gi{width:1.4em;height:1.4em;margin:0 .4em 0 .3em;vertical-align:-.35em}
.p-tag .gx>.gs,.p-lines .gx>.gs,.p-sides li .gx>.gs,.row-name .gx>.gs,.tbl td .gx>.gs{width:.85em;height:.85em;margin:0 .4em 0 .25em;vertical-align:-.08em}
/* passive thumbs are inline grids (their baseline comes from the icon inside): centred on the box, nudged up to the cap height */
.fold-body .tbl td .th,.th-inl{vertical-align:middle;top:-.18em}
.th-inl{--s:28px;display:inline-grid;margin-right:9px}
/* phone (<=640px): art-layer rules that sit after the base stylesheet */
@media (max-width:640px){
  .row{min-height:0}
  .c-name.has-th{grid-template-columns:36px minmax(0,1fr)}
  .top-sides.with-items,.top-sides.with-gems{grid-template-columns:minmax(0,1fr)}
  .top-sides.with-gems:not(:has(.act)){grid-template-rows:1fr 1fr}
  .pas-card{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center}
  .pas-head{padding:6px 12px}
  .panel{width:100vw}
}
`;
