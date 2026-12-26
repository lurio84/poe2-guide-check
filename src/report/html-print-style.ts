/**
 * R-11-html on paper (spec/R-11.md): the whole report in dark ink on white. Every rule is !important because
 * the screen styles, the art layer included, are more specific and come later. The rows and cards the page
 * folds away are shown here; the closed sections are opened by the page script on `beforeprint`.
 */
export const PRINT_CSS = String.raw`
@page{margin:12mm}
:root{color-scheme:light!important;--z:1!important}
html{zoom:.86!important;background:#fff!important}
*,*::before,*::after{color:#1A1A1A!important;background:none!important;border-color:#BDB7AC!important;box-shadow:none!important;text-shadow:none!important;filter:none!important;animation:none!important;transition:none!important}
body{min-height:0!important}
main{max-width:none!important;padding:0!important}
.bar{position:static!important;border:0!important}
.bar-in{height:auto!important;padding:0 0 10px!important}

/* controls of the page, and the art: its pictures are backgrounds, which paper leaves as empty boxes */
.how,.att-open,.keys,.toolbar,.more,.vg-toggle,.list-empty,.scrim,.panel,.fold-chev,.fold-ico,.brand-mark,.dbar,
.th,.gi,.gs,.iside-art,.slot-empty,.top-mods::before,.top-head::before,.top-head::after,.head::after,.row.sel::before{display:none!important}

/* what stays grey or keeps its meaning by colour */
.basis dt,.notice,.block-note,.block-note *,.vg-sub,.row-key,.count,.fold-meta,.side-k,.mod-k,.on-build,.mod-count,.chips-k{color:#555!important}
.gain .metric-val,.c-m.gain .num,.vc-m.gain .vc-m-v{color:#2F5400!important}
.loss .metric-val,.c-m.loss .num,.vc-m.loss .vc-m-v{color:#9B1C12!important}
.att-kind{color:#8A3B00!important}

/* one column of cards, rows under each other, nothing cut */
.head{display:block!important;padding-bottom:10px!important}
.summary{margin-top:14px!important}
.top-grid{display:block!important}
.top{padding-bottom:12px!important;margin-bottom:12px!important}
.top-label{min-height:0!important}
.iside>.side-v{font-size:15px!important}
.iside>.side-v,.gside{padding:24px 10px 10px!important;min-height:0!important}
.vg-grid,.vg-grid[hidden]{display:grid!important;gap:10px!important;grid-template-columns:repeat(2,minmax(0,1fr))!important}
.list-head,.row,.row[hidden]{position:static!important;display:grid!important;grid-template-columns:18px 26px minmax(0,1fr) 108px 76px 72px 72px!important;gap:0 12px!important;align-items:center!important;min-height:0!important;padding:5px 2px!important}
.list-head>*,.row>*{grid-column:auto!important;grid-row:auto!important;padding:0!important}
.list-head>.h-num,.row>.c-m{text-align:right!important}
.row>.c-verdict{padding-left:7px!important;border-color:#555!important}
.cv-w,.cv-s{color:#1A1A1A!important}
.row>.c-m::before{content:none!important}
.list-head>.h-flags,.row>.c-flags:empty{display:none!important}
.row>.c-flags{grid-column:3/-1!important;grid-row:2!important;padding-top:3px!important}
.list:has(.row)~.ranked-settings .list-head{display:none!important}
.ranked-settings[hidden]{display:block!important}
.list,.list[hidden]{display:block!important;border:0!important}
.c-name.has-th{display:block!important}
.chip.chip-long{white-space:normal!important;text-wrap:wrap!important}
.done-box{border-color:#555!important}
.done-box::after{border-color:#1A1A1A!important}
.row.done .row-name,.row.done .c-m .num,.row.done .cv-w,.top.done .top-label,.vcard.done .vc-label{opacity:1!important}
.tbl-wrap{overflow:visible!important;border:0!important}
.tbl th,.tbl td{white-space:normal!important}
.fold summary{padding:10px 0!important}
.fold-body{max-width:none!important;padding:0 0 14px!important}

/* page breaks */
.top,.vcard,.row,.attention,.tbl tr,.md-list li,.checklist li{break-inside:avoid!important}
.block-head,.vg-head,.fold summary,.fold-body h3,.list-head,.profiles-cap{break-after:avoid!important}
`;
