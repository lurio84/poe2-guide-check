/**
 * R-11-html: inline script of report.html. Reads the embedded JSON (#poe2gc-data); no network, no eval.
 * Plain string concatenation only (no template literals), so it embeds verbatim in a TS String.raw.
 */
export const HTML_JS = String.raw`
(() => {
  "use strict";
  const DATA = JSON.parse(document.getElementById("poe2gc-data").textContent);
  const ROWS = DATA.rows;
  const KEY = DATA.storageKey;
  const DPS_LABEL = DATA.dpsLabel || "DPS";
  const root = document.querySelector("main");
  const rowEls = [...root.querySelectorAll(".row")];
  const topEls = [...root.querySelectorAll(".top, .vcard")];
  const panel = document.querySelector(".panel");
  const scrim = document.querySelector(".scrim");
  const pBody = panel.querySelector(".p-body");
  const list = root.querySelector(".list");
  // conditions and settings: a group of its own under the changes, never sorted among them
  const settings = root.querySelector(".ranked-settings");
  const isSetting = (r) => "setting" in r.dataset;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let selIdx = -1;
  let openRow = null;
  let lastFocus = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // plain-language help for the known flags (shown as chip tooltip and as a line under the chips)
  // the raw key behind a label is only in the chip's tooltip (chipTitle), never in the visible text
  function chipTitle(f, r) {
    const raw = r.rawKeys && r.rawKeys[f];
    return [flagHelp(f), raw ? "Key: " + raw : ""].filter(Boolean).join(" ");
  }
  function flagHelp(f) {
    if (f === "illegal") return "Adds a support to a skill group that already has 5 supports in your build, so it can't be done as-is.";
    if (f === "ambiguous") return "Several identical rows could not be told apart, so this number can't be tied to one specific change.";
    if (f === "ambiguous-replacement") return "It is unclear which of your items the guide's replaces, so this number can't be tied to one specific change.";
    if (f.indexOf("slots swapped together") === 0) return "Several slots swapped together as one change.";
    if (f === "support replaced") return "One support of a skill replaced by another.";
    if (f.indexOf("loop unranked") === 0) return "This tool also measured the named change by re-running Path of Building; it is not ranked because it showed +0.0 % or only moves something outside DPS and EHP.";
    if (f.indexOf("its PoB config option") === 0) return "Path of Building only asks for this option while the skill is in the build, so its own change is listed here instead of in a row of its own.";
    if (f.indexOf("loop") === 0) return "Measured by this tool re-running Path of Building with the change applied, not read from PoB's Compare tab.";
    if (f === "partial-guide-skipped-support") return "The guide's version of this skill group was rebuilt without a support gem Path of Building does not know yet, so its gain may be understated.";
    if (f === "partial-guide-understated") return "The guide's weapon was rebuilt from the .build file without runes, quality or implicits, so its " + (DATA.dpsLabel ? "average hit" : "DPS") + " gain may be understated.";
    if (f === "supports swapped together") return "Several supports of one skill replaced as one change.";
    return "";
  }

  // done state: one Set per report, key derived from the report (guide + user identity)
  // the app shows the report in a frame without storage: there the marks last as long as the page
  let doneHere = [];
  function loadDone() { try { return new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { return new Set(doneHere); } }
  function saveDone(set) { doneHere = [...set]; try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch {} }
  function syncDone() {
    const set = loadDone();
    for (const inp of document.querySelectorAll("input[data-done]")) inp.checked = set.has(inp.dataset.done);
    for (const el of [...rowEls.filter((r) => !isSetting(r)), ...topEls]) el.classList.toggle("done", set.has(ROWS[+el.dataset.i].id));
    const p = root.querySelector(".progress-n");
    if (p) p.textContent = ROWS.filter((r) => r.rank && set.has(r.id)).length;
    const c = document.querySelector(".cl-progress");
    if (c) c.textContent = document.querySelectorAll(".checklist input:checked").length;
  }
  function toggleDone(id, on) {
    const set = loadDone();
    if (on === undefined ? !set.has(id) : on) set.add(id); else set.delete(id);
    saveDone(set);
    syncDone();
  }
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("input[data-done]")) toggleDone(t.dataset.done, t.checked);
  });
  document.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest(".done-toggle")) e.stopPropagation(); }, true);
  window.addEventListener("storage", (e) => { if (e.key === KEY) syncDone(); });
  syncDone();

  // bars grow in once
  document.documentElement.classList.remove("no-js");
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("grown")));

  // a table wider than its box scrolls sideways: only then it is a stop for the keyboard
  const tables = [...root.querySelectorAll(".tbl-wrap")];
  const markTables = () => { for (const t of tables) if (t.scrollWidth > t.clientWidth) t.tabIndex = 0; else t.removeAttribute("tabindex"); };
  window.addEventListener("resize", markTables);
  document.addEventListener("toggle", markTables, true);
  markTables();

  // "How this was measured" in the header opens its section; without this script the link only goes there
  const how = root.querySelector(".how a");
  const measured = root.querySelector("#measured details");
  if (how && measured) how.addEventListener("click", (e) => {
    e.preventDefault();
    measured.open = true;
    measured.parentElement.scrollIntoView({ block: "start" });
    measured.querySelector("summary").focus({ preventScroll: true });
  });

  // paper gets every section: the closed ones open for the print and close again after it
  let openedForPrint = [];
  window.addEventListener("beforeprint", () => {
    const closed = [...root.querySelectorAll("details:not([open])")];
    for (const d of closed) d.open = true;
    openedForPrint.push(...closed);
  });
  window.addEventListener("afterprint", () => {
    for (const d of openedForPrint) d.open = false;
    openedForPrint = [];
  });

  // filters + search
  const empty = document.createElement("p");
  empty.className = "list-empty";
  empty.textContent = "No difference matches this filter. Clear the search or pick All.";
  empty.hidden = true;
  if (list) list.after(empty);
  const search = root.querySelector(".search-input");
  const filters = [...root.querySelectorAll(".filter")];
  const TOP_N = 10;
  const more = document.createElement("button");
  more.type = "button";
  more.className = "more";
  more.hidden = true;
  if (list) list.after(more);
  const sortBtns = [...root.querySelectorAll(".sort-btn")];
  let expanded = false;
  let sortKey = "";
  let sortDir = 0;
  // what the search looks in: names, keys and flags (data-search), plus every mod of both items
  const hay = new Map(rowEls.map((el) => {
    const it = ROWS[+el.dataset.i].items;
    const mods = (it ? [...it.guide, ...it.user] : []).flatMap((s) => (s.item ? [...s.item.runeMods, ...s.item.implicits, ...s.item.explicits] : [])).map((m) => m.text);
    return [el, (el.dataset.search + "\n" + mods.join("\n")).toLowerCase()];
  }));
  function visibleRows() { return rowEls.filter((r) => !r.hidden); }
  // filter + search first, then the top-N cut over the (sorted) matching changes; rows are only ever hidden, never removed
  function applyFilter() {
    const on = filters.find((b) => b.classList.contains("on"));
    const f = on ? on.dataset.filter : "all";
    const q = search ? search.value.trim().toLowerCase() : "";
    let n = 0;
    let nSettings = 0;
    for (const r of rowEls) {
      const ok = (f === "all" || r.dataset.type.split(" ").includes(f)) && (!q || hay.get(r).includes(q));
      if (isSetting(r)) {
        if (ok) nSettings++;
        r.hidden = !ok;
        continue;
      }
      if (ok) n++;
      r.hidden = !ok || (!expanded && n > TOP_N);
    }
    const hiddenByCut = Math.max(0, n - TOP_N);
    {
      more.hidden = hiddenByCut === 0;
      more.setAttribute("aria-expanded", String(expanded));
      more.textContent = expanded ? "Show top " + TOP_N : "Show all " + n + (nSettings ? " changes" : "");
    }
    if (settings) settings.hidden = nSettings === 0;
    list.hidden = n === 0;
    // the column heads stand over the first list that has rows
    for (const h of root.querySelectorAll(".list-head")) h.hidden = h.closest(".ranked-settings") ? n > 0 : n === 0;
    empty.hidden = n + nSettings > 0 || rowEls.length === 0;
    setSel(-1);
  }
  // sort the full list, then the cut applies on the new order; no key = the report's own order
  function applySort() {
    const by = sortKey && sortDir ? (r) => sortDir * (parseFloat(r.dataset[sortKey]) || 0) : () => 0;
    const sorted = rowEls.slice().sort((a, b) => isSetting(a) - isSetting(b) || by(a) - by(b) || +a.dataset.i - +b.dataset.i);
    rowEls.splice(0, rowEls.length, ...sorted);
    for (const r of rowEls) r.parentNode.append(r);
    for (const b of sortBtns) {
      const on = b.dataset.sort === sortKey && sortDir !== 0;
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("on", on);
      b.querySelector(".sort-dir").textContent = on ? (sortDir < 0 ? " \u2193" : " \u2191") : "";
    }
    applyFilter();
  }
  for (const b of sortBtns) b.addEventListener("click", () => {
    // click cycles: biggest first, smallest first, back to the report order
    if (sortKey !== b.dataset.sort) { sortKey = b.dataset.sort; sortDir = -1; }
    else if (sortDir === -1) sortDir = 1;
    else { sortKey = ""; sortDir = 0; }
    applySort();
  });
  more.addEventListener("click", () => { expanded = !expanded; applyFilter(); });
  for (const b of filters) b.addEventListener("click", () => {
    for (const x of filters) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }
    applyFilter();
  });
  if (search) search.addEventListener("input", applyFilter);
  if (list) applyFilter();
  // the whole row or card is a click target; for the keyboard its name is a button (Enter and Space click it)
  const opener = (el) => el.querySelector(".row-name, .card-open");
  for (const r of rowEls) r.addEventListener("click", () => { setSel(visibleRows().indexOf(r)); openPanel(+r.dataset.i, opener(r)); });
  for (const t of topEls) t.addEventListener("click", () => openPanel(+t.dataset.i, opener(t)));
  // the selected row is the one with the focus: it follows Tab, and ends when the focus or a click goes elsewhere
  document.addEventListener("focusin", (e) => {
    if (openRow !== null) return;
    const r = e.target.closest(".row");
    if (!r) setSel(-1);
    else if (visibleRows()[selIdx] !== r) setSel(visibleRows().indexOf(r));
  });
  document.addEventListener("click", (e) => { if (openRow === null && !e.target.closest(".row, .panel, .scrim")) setSel(-1); });

  // "Yours is better": collapsed behind its header (with the count) until clicked; config group stays open
  for (const g of root.querySelectorAll(".vg-keep")) {
    const head = g.querySelector(".vg-head");
    const grid = g.querySelector(".vg-grid");
    if (!head || !grid) continue;
    const n = grid.querySelectorAll(".vcard").length;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vg-toggle";
    btn.setAttribute("aria-expanded", "false");
    const set = (open) => {
      grid.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = (open ? "Hide " : "Show ") + n + (n === 1 ? " entry" : " entries");
    };
    btn.addEventListener("click", () => set(grid.hidden));
    head.append(btn);
    set(false);
  }

  function setSel(i) {
    const rows = visibleRows();
    for (const r of rowEls) r.classList.remove("sel");
    selIdx = Math.max(-1, Math.min(i, rows.length - 1));
    if (selIdx >= 0) {
      const r = rows[selIdx];
      r.classList.add("sel");
      r.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
      if (openRow !== null) openPanel(+r.dataset.i, opener(r));
      else if (!r.contains(document.activeElement)) opener(r).focus({ preventScroll: true });
    }
  }

  // detail panel
  function cls(v) { return v > 0 ? "gain" : v < 0 ? "loss" : "flat"; }
  // thin framed bar under the number: bevelled frame, end caps and a textured fill (no flat colour)
  function bar(v, label) {
    const w = String(label).includes("not measured") ? 0 : Math.min(50, (Math.abs(v) / DATA.maxAbs) * 50);
    return '<span class="dbar dbar-lg" aria-hidden="true"><span class="dbar-cap l"></span><span class="dbar-cap r"></span><span class="dbar-fill ' + (v >= 0 ? "pos" : "neg") + " " + cls(parseFloat(label)) + '" style="--w:' + w.toFixed(3) + '%"></span></span>';
  }
  // game tooltip order (laid out by item-tooltip.ts): class, Quality, defences, Item Level | Requires | runes + implicits | explicits
  function tooltip(side, other) {
    const it = side.item;
    if (!it) return '<div class="tt"><div class="tt-slot">' + esc(side.slot) + '</div><div class="tt-empty">' + esc(side.only || "Empty slot") + '</div></div>';
    const otherSet = new Set(other.flatMap((o) => (o.item ? [...o.item.runeMods, ...o.item.implicits, ...o.item.explicits].map((m) => m.norm) : [])));
    // rune, enchant, fractured... mods in the game's colour for that kind instead of a tag
    const mods = (xs, kind) => xs.map((m) => '<div class="tt-mod ' + kind + (otherSet.has(m.norm) ? " same" : " diff") +
      m.badges.map((b) => " m-" + esc(b)).join("") + '"' + (m.badges.length ? ' title="' + esc(m.badges.join(", ")) + '"' : "") + ">" + esc(m.text) + "</div>").join("");
    const prop = (p) => '<div class="tt-p"><span class="tt-pk">' + esc(p[0]) + ':</span> <span class="tt-pv' + (p[2] ? " aug" : "") + '">' + esc(p[1]) + "</span></div>";
    const blocks = [];
    const props = (it.cls ? '<div class="tt-cls">' + esc(it.cls) + "</div>" : "") + it.props.map(prop).join("");
    if (props) blocks.push('<div class="tt-props">' + props + "</div>");
    if (it.req) blocks.push('<div class="tt-req"><span class="tt-pk">Requires:</span> <span class="tt-pv">' + esc(it.req) + "</span></div>");
    if (it.runeMods.length || it.implicits.length) blocks.push('<div class="tt-mods tt-imps">' + mods(it.runeMods, "rn") + mods(it.implicits, "imp") + "</div>");
    if (it.explicits.length) blocks.push('<div class="tt-mods">' + mods(it.explicits, "exp") + "</div>");
    if (it.states.length) blocks.push('<div class="tt-state">' + it.states.map((x) => "<div" + (/corrupted/i.test(x) ? ' class="tt-corrupt"' : "") + ">" + esc(x) + "</div>").join("") + "</div>");
    return '<div class="tt r-' + esc(it.rarity.toLowerCase()) + '" data-sockets="' + it.sockets + '"><div class="tt-slot' + (it.cls && it.cls === side.slot ? " tt-dup" : "") + '">' + esc(side.slot) + "</div>" +
      '<div class="tt-head"><div class="tt-name">' + esc(it.name) + "</div>" + (it.base ? '<div class="tt-base">' + esc(it.base) + "</div>" : "") + "</div>" +
      blocks.join('<div class="tt-rule" aria-hidden="true"></div>') + "</div>";
  }
  function openPanel(i, from) {
    const r = ROWS[i];
    if (!r) return;
    const wasClosed = openRow === null;
    lastFocus = from || document.activeElement;
    openRow = i;
    const d = r.detail;
    panel.querySelector(".p-title h2").textContent = d.label || r.name;
    panel.querySelector(".p-sub").innerHTML = (r.rank ? "<span>Rank " + r.rank + " of " + ROWS.filter((x) => x.rank).length + "</span>" : "<span>Not a change to make</span>") + "<span>" + esc(r.category) + "</span>";
    const names = (xs) => (xs.length ? "<ul>" + xs.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>" : '<div class="none">(none)</div>');
    let h = '<div class="p-metrics grown">' +
      '<div class="metric ' + cls(parseFloat(r.dps)) + (isNaN(parseFloat(r.dps)) ? " txt" : "") + '"><span class="metric-name">' + esc(DPS_LABEL) + ' on your build</span>' + bar(r.dpsV, r.dps) + '<span class="metric-val">' + esc(r.dps) + "</span></div>" +
      '<div class="metric ' + cls(parseFloat(r.ehp)) + (isNaN(parseFloat(r.ehp)) ? " txt" : "") + '"><span class="metric-name">EHP on your build</span>' + bar(r.ehpV, r.ehp) + '<span class="metric-val">' + esc(r.ehp) + "</span></div></div>";
    if (r.keepNote) h += '<div class="p-sec"><div class="p-tag p-keep">' + esc(r.keepNote) + "</div></div>";
    if (r.remarks) h += '<div class="p-sec">' + r.remarks.map((x) => '<div class="p-tag">' + esc(x) + "</div>").join("") + "</div>";
    h += '<div class="p-sec"><h3>Difference</h3><div class="p-tag">' + esc(r.name) + "</div></div>";
    h += '<div class="p-sec p-sides"><div><h3>Guide</h3>' + names(d.guide) + "</div><div><h3>You</h3>" + names(d.user) + "</div></div>";
    if (r.items) {
      h += '<div class="p-sec"><h3>Item comparison</h3><div class="cmp"><div class="cmp-col"><span class="cmp-cap">Guide</span>' +
        r.items.guide.map((s) => tooltip(s, r.items.user)).join("") + "</div>" +
        '<div class="cmp-col"><span class="cmp-cap">You</span>' + r.items.user.map((s) => tooltip(s, r.items.guide)).join("") + "</div></div>" +
        '<div class="cmp-legend"><span><i class="lg diff"></i>Mod only on this side</span><span><i class="lg"></i>Mod on both sides (dimmed)</span></div></div>';
    } else if (d.mods && d.mods.length) {
      h += '<div class="p-sec"><h3>Mods</h3><ul class="p-mods">' + d.mods.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ul></div>";
    }
    const helps = r.flags.map((f) => [f, flagHelp(f)]).filter((x) => x[1]);
    h += '<div class="p-sec"><h3>Flags</h3>' + (r.flags.length ? '<div class="chips">' + r.flags.map((f) => '<span class="chip' + (f === "illegal" ? " chip-warn" : "") + '"' + (chipTitle(f, r) ? ' title="' + esc(chipTitle(f, r)) + '"' : "") + ">" + esc(f) + "</span>").join("") + "</div>" + (helps.length ? '<ul class="p-lines flag-help">' + helps.map((x) => "<li><b>" + esc(x[0]) + "</b>: " + esc(x[1]) + "</li>").join("") + "</ul>" : "") : '<div class="p-tag">No flags.</div>') + "</div>";
    if (r.checklist.length) h += '<div class="p-sec"><h3>Checklist entries</h3><ul class="p-lines">' + r.checklist.map((l) => "<li>" + esc(l) + "</li>").join("") + "</ul></div>";
    else if (r.noChecklist) h += '<div class="p-sec"><h3>Checklist entries</h3><div class="p-tag">' + esc(r.noChecklist) + "</div></div>";
    pBody.innerHTML = h;
    pBody.scrollTop = 0;
    panel.classList.add("on");
    scrim.classList.add("on");
    panel.setAttribute("aria-hidden", "false");
    for (const t of topEls) t.classList.toggle("sel", +t.dataset.i === i);
    if (wasClosed) closeBtn.focus({ preventScroll: true });
  }
  const closeBtn = panel.querySelector(".p-close");
  // Tab stays inside the open panel
  function trapTab(e) {
    const stops = [...panel.querySelectorAll('button, a[href], input, [tabindex="0"]')];
    const at = stops.indexOf(document.activeElement);
    if (at > (e.shiftKey ? 0 : -1) && at < stops.length - (e.shiftKey ? 0 : 1)) return;
    e.preventDefault();
    stops[e.shiftKey ? stops.length - 1 : 0].focus();
  }
  // with the panel open the scrolling keys move its content, never the page behind it
  function scrollPanel(e) {
    const page = pBody.clientHeight * 0.9;
    const by = { ArrowDown: 60, ArrowUp: -60, PageDown: page, PageUp: -page, Home: -pBody.scrollHeight, End: pBody.scrollHeight }[e.key];
    if (by === undefined) return false;
    e.preventDefault();
    pBody.scrollBy({ top: by, behavior: reduced() ? "auto" : "smooth" });
    return true;
  }
  function closePanel() {
    if (openRow === null) return;
    openRow = null;
    panel.classList.remove("on");
    scrim.classList.remove("on");
    panel.setAttribute("aria-hidden", "true");
    for (const t of topEls) t.classList.remove("sel");
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  scrim.addEventListener("click", closePanel);
  closeBtn.addEventListener("click", closePanel);

  // keyboard: / search, j k move (arrows too, once a row is selected), Enter or Space open, x done, Esc close
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // a key event can target the document itself (no focused element), which has no matches()
    const el = e.target instanceof Element ? e.target : document.body;
    const typing = el.matches("input[type=search], input[type=text], textarea");
    if (e.key === "Escape") {
      if (typing) { el.blur(); return; }
      if (openRow !== null) { closePanel(); return; }
      if (selIdx >= 0) el.blur();
      setSel(-1);
      return;
    }
    if (openRow !== null) {
      if (e.key === "Tab") { trapTab(e); return; }
      if (scrollPanel(e)) return;
    }
    if (typing) {
      if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); el.blur(); setSel(0); }
      return;
    }
    if (e.key === "/") { e.preventDefault(); if (search) { search.focus(); search.select(); } return; }
    const arrows = selIdx >= 0;
    if (e.key === "j" || (arrows && e.key === "ArrowDown")) { e.preventDefault(); setSel(selIdx + 1); return; }
    if (e.key === "k" || (arrows && e.key === "ArrowUp")) { e.preventDefault(); setSel(selIdx <= 0 ? 0 : selIdx - 1); return; }
    if (e.key === "x") {
      const own = el.closest(".row, .top, .vcard") || visibleRows()[selIdx];
      const i = openRow !== null ? openRow : own ? +own.dataset.i : -1;
      // a setting has a box on its card only: its row in the list is nothing to do
      const card = (openRow !== null ? lastFocus : el).closest(".top, .vcard");
      if (i >= 0 && (ROWS[i].rank || card)) toggleDone(ROWS[i].id);
    }
  });
})();
`;
