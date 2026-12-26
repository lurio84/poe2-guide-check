/**
 * R-11-html art layer: page script appended after the main script (html-art.ts). Reads the icon map
 * (#poe2gc-icons) and the report rows (#poe2gc-data); only wraps or adds elements around the report's own
 * text, never rewrites or removes it. No network. Plain strings only (no template literals).
 */
export const ART_JS = String.raw`
(() => {
  const D = JSON.parse(document.getElementById("poe2gc-icons").textContent);
  const ROWS = JSON.parse(document.getElementById("poe2gc-data").textContent).rows;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reEsc = (s) => s.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
  if (!Object.keys(D.frames).length) document.documentElement.classList.add("art-off");
  const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const gemNames = Object.keys(D.gems).sort((a, b) => b.length - a.length);
  const gemRe = gemNames.length ? new RegExp("(?<![\\w'])(" + gemNames.map(reEsc).join("|") + ")(?![\\w'])", "g") : null;
  const rowType = (i) => (document.querySelector('.row[data-i="' + i + '"]') || {}).dataset?.type || "";
  // same key as itemKey() in html-art.ts
  const keyOf = (it) => it.rarity + "|" + it.name + "|" + it.base;
  const rar = (it) => (it ? it.rarity.toLowerCase() : "none");
  const isGem = (i) => /\bgems\b/.test(rowType(i));

  // ---------- art primitives ----------
  function artEl(it) {
    const c = it && own(D.items, keyOf(it));
    if (!c) return null;
    const s = el("span", "ia " + c);
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", it.name);
    return s;
  }
  function slotKind(slot, it) {
    const s = String(slot || "").toLowerCase().replace(/^your /, "");
    const b = String((it && (it.base || it.name)) || "").toLowerCase();
    if (s.startsWith("jewel socket") || /\b(emerald|sapphire|ruby|diamond|time-lost)\b/.test(b)) return "jewel";
    if (s.startsWith("charm") || / charm$/.test(b)) return "charm";
    if (s.startsWith("flask") || /flask/.test(b)) return "flask";
    if (s.startsWith("ring 2")) return "ring_right";
    if (s.startsWith("ring")) return "ring_left";
    if (s.startsWith("amulet")) return "amulet";
    if (s.startsWith("belt")) return "belt";
    if (s.startsWith("body")) return "body_armour";
    if (s.startsWith("boots")) return "boots";
    if (s.startsWith("gloves")) return "gloves";
    if (s.startsWith("helmet")) return "helmet";
    if (s.startsWith("weapon 2")) return /quiver/.test(b) ? "quiver" : /focus|shield|buckler/.test(b) ? "shield" : "weapon_2";
    if (s.startsWith("weapon")) return /bow/.test(b) ? "bow" : "weapon";
    return "";
  }
  function glyphEl(slot, it) {
    const k = slotKind(slot, it);
    if (k === "jewel") {
      const b = String((it && it.base) || "").toLowerCase();
      const c = /emerald/.test(b) ? "emerald" : /sapphire/.test(b) ? "sapphire" : /ruby/.test(b) ? "ruby" : /diamond/.test(b) ? "diamond" : "other";
      return el("span", "jw jw-" + c);
    }
    if (k === "charm") return el("span", "vial charm");
    if (k === "flask") return el("span", "vial " + (/mana/i.test((it && (it.base || it.name)) || "") ? "mana" : "life"));
    if (k && own(D.slots, k)) return el("span", "sg " + own(D.slots, k));
    return null;
  }
  // an empty off-hand next to a two-handed main hand is not drawn (decided in html-art.ts: D.no2h)
  const offhandOf2H = (i, side, k) => own(D.no2h, i + "|" + side + "|" + k) === 1;
  // an empty slot the report names: PoB's own slot art in a dashed inventory cell, labelled by CSS (no DOM text)
  function emptySlot(s) {
    const box = el("span", "slot-empty");
    box.setAttribute("aria-hidden", "true");
    const lbl = String(s.slot || "").replace(/^your /, "");
    const k = slotKind(s.slot, null);
    if (k && own(D.slots, k)) box.append(el("span", "sg " + own(D.slots, k)));
    const l = el("span", "se-l"); l.dataset.s = lbl; box.append(l);
    return box;
  }
  function itemThumb(sides) {
    // sides: [{slot,item}] in preference order
    const th = el("span", "th th-item");
    th.setAttribute("aria-hidden", "true");
    for (const s of sides) { const a = s.item && artEl(s.item); if (a) { th.classList.add("r-" + rar(s.item)); th.append(a); return th; } }
    for (const s of sides) { const g = glyphEl(s.slot, s.item); if (g) { th.classList.add("r-" + rar(s.item)); th.append(g); return th; } }
    for (const s of sides) if (s.item) { th.classList.add("r-" + rar(s.item)); th.append(el("span", "ph")); return th; }
    th.classList.add("th-loop");
    return th;
  }
  function gemIcon(name) {
    const g = own(D.gems, name);
    const i = el("span", (g.c ? "gi " + g.c + (g.s ? " gi-sup" : "") : "gs") + " a-" + g.a);
    i.setAttribute("aria-hidden", "true");
    return i;
  }
  function gemThumb(name) {
    const g = own(D.gems, name);
    const th = el("span", "th th-gem a-" + g.a);
    th.setAttribute("aria-hidden", "true");
    th.append(gemIcon(name));
    return th;
  }
  function pasThumb(id) {
    const n = own(D.tree, id);
    if (!n) return null;
    const th = el("span", "th th-pas k-" + n.k);
    th.setAttribute("aria-hidden", "true");
    if (n.c) th.append(el("span", "pi " + n.c));
    return th;
  }
  function firstGem(text) {
    if (!gemRe) return null;
    const found = [...String(text).matchAll(gemRe)].map((m) => m[1]);
    return found.find((n) => own(D.gems, n) && !own(D.gems, n).s) || found[0] || null;
  }
  function thumbFor(i) {
    const r = ROWS[i];
    if (!r) return null;
    if (r.items) {
      const all = [...r.items.guide, ...r.items.user];
      return itemThumb(all.filter((s) => s.item).concat(all));
    }
    const m = /^node:(\d+)$/.exec(r.key);
    if (m && own(D.tree, m[1])) return pasThumb(m[1]);
    if (/\bconfig\b/.test(rowType(i)) || /^config:/.test(r.key)) {
      const th = el("span", "th th-cfg" + (/quest/i.test(r.key) ? " quest" : ""));
      th.setAttribute("aria-hidden", "true");
      return th;
    }
    const g = firstGem(r.name);
    if (g) return gemThumb(g);
    if (isGem(i)) { const th = el("span", "th th-gem a-none"); th.setAttribute("aria-hidden", "true"); th.append(el("span", "gs a-none")); return th; }
    const path = /^Path to (.+): \d+ passive points$/.exec(r.name);
    const target = path && own(D.treeNames, path[1]);
    if (target) return pasThumb(target);
    if (/\btree\b/.test(rowType(i))) { const th = el("span", "th th-pas k-normal"); th.setAttribute("aria-hidden", "true"); return th; }
    const th = el("span", "th th-loop");
    th.setAttribute("aria-hidden", "true");
    return th;
  }

  // ---------- text wrapping (only adds spans around existing text) ----------
  // "after": text that belongs to the gem ("(disabled)") and stays in its node, so no line break parts them
  const OFF = " (disabled)";
  function gemNode(name, after) {
    const g = own(D.gems, name);
    const s = el("span", "gx" + (g.s ? " sup" : " act"));
    s.append(gemIcon(name), name + (after || ""));
    return s;
  }
  function itemNode(name, rarity) {
    const s = el("span", "ix r-" + rarity.toLowerCase());
    s.textContent = name;
    return s;
  }
  function wrap(root, re, make) {
    if (!root || !re) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) =>
      n.parentElement.closest(".gx,.ix,.chip,.tt,.cl-kind,.mv,.grp-note") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const t of nodes) {
      re.lastIndex = 0;
      const parts = t.nodeValue.split(re);
      if (parts.length < 2) continue;
      const frag = document.createDocumentFragment();
      // a "+ " / "- " sign before a gem stays on the gem's line (no orphaned sign at a line end)
      let lead = "";
      parts.forEach((p, k) => {
        if (k % 2) {
          const off = make === gemNode && (parts[k + 1] || "").startsWith(OFF);
          if (off) parts[k + 1] = parts[k + 1].slice(OFF.length);
          const g = make(p, off ? OFF : "");
          if (lead) { const w = el("span", "gw"); w.append(lead, g); frag.append(w); lead = ""; } else frag.append(g);
          return;
        }
        const m = make === gemNode && k + 1 < parts.length ? /(?:^|\s)([+\u2212\u2013-] ?)$/.exec(p) : null;
        if (m) { const cut = p.length - m[1].length; if (cut) frag.append(p.slice(0, cut)); lead = m[1]; } else if (p) frag.append(p);
      });
      t.replaceWith(frag);
    }
  }
  const gems = (root) => wrap(root, gemRe, gemNode);
  function itemsOfRow(r) {
    const m = new Map();
    for (const side of ["guide", "user"]) for (const s of (r.items?.[side] || [])) if (s.item && s.item.name && s.item.name !== "—") m.set(s.item.name, s.item.rarity);
    return m;
  }
  function items(root, r) {
    const m = itemsOfRow(r);
    if (!m.size) return;
    const re = new RegExp("(" + [...m.keys()].sort((a, b) => b.length - a.length).map(reEsc).join("|") + ")", "g");
    wrap(root, re, (name) => itemNode(name, m.get(name)));
  }
  // long keys without spaces (gem-set-swap:...) get break chances after "+" and before "->" instead of anywhere
  function softBreaks(root) {
    for (const c of root.querySelectorAll(".chip:not(.chip-long)")) {
      if (c.dataset.wb) continue;
      c.dataset.wb = "1";
      for (const t of [...c.childNodes]) {
        if (t.nodeType !== 3 || !/\S{30}/.test(t.nodeValue)) continue;
        const frag = document.createDocumentFragment();
        t.nodeValue.split(/(?<=\+)|(?=->)/).forEach((p, k) => {
          if (k) frag.append(el("wbr"));
          if (!p.startsWith("->")) { frag.append(p); return; }
          const arrow = el("span", "nb"); arrow.textContent = "->"; frag.append(arrow, p.slice(2));
        });
        t.replaceWith(frag);
      }
    }
  }
  softBreaks(document);

  // wrap ", " separators between gem nodes so a skill panel can stack them
  function commas(root) {
    for (const t of [...root.childNodes]) if (t.nodeType === 3 && /^\s*,\s*$/.test(t.nodeValue)) { const s = el("span", "cm"); s.textContent = t.nodeValue; t.replaceWith(s); }
  }

  // A paired skill group's "You" text ("your X group, without these gems", "Y (disabled)"): the group's own
  // icon and full name with plain text under it, never a gem name replaced inside the sentence.
  const groupRe = /^((?:(?!your )[^,]+? \(disabled\)(?:, |$))*)(?:your (?:(.+?) )?group( \(disabled\)|,? without .+)?)?$/;
  function groupText(root, rowName) {
    const m = groupRe.exec(root.textContent.trim());
    if (!m || (!m[1] && !m[2])) return false;
    const note = (text) => { const n = el("span", "grp-note"); n.textContent = text; return n; };
    const head = (name, icon) => { const s = el("span", "gx act"); if (icon) s.append(gemIcon(icon)); s.append(name); return s; };
    const parts = [];
    for (const off of m[1].split(", ").filter(Boolean)) {
      const name = off.replace(/ \(disabled\)$/, "");
      parts.push(own(D.gems, name) ? gemNode(name, " (disabled)") : head(off, null));
    }
    if (m[2]) parts.push(head(m[2], own(D.gems, m[2]) ? m[2] : firstGem(m[2]) || firstGem(rowName)), note("your group" + (m[3] || "")));
    else if (/your group/.test(root.textContent)) parts.push(note(root.textContent.slice(root.textContent.indexOf("your group"))));
    root.textContent = "";
    root.append(...parts);
    return true;
  }

  // The Guide side of the same paired group: the group's icon and name, then "with <the gems>".
  const groupOf = (text) => groupRe.exec(text.trim())?.[2];
  function guideGroup(root, group, names, rowName) {
    const icon = own(D.gems, group) ? group : firstGem(group) || firstGem(rowName);
    const head = el("span", "gx act");
    if (icon) head.append(gemIcon(icon));
    head.append(group);
    // Yours is disabled: the guide's side lists the whole group, its own gem included.
    const others = names.filter((name) => name !== group);
    const note = el("span", "grp-note grp-with");
    if (others.length) note.append("with ");
    others.forEach((name, k) => {
      const one = el("span", "nb");
      if (own(D.gems, name)) one.append(gemIcon(name));
      one.append(name);
      note.append(k ? ", " : "", one);
    });
    root.textContent = "";
    root.append(head, note);
  }

  // ---------- header ----------
  gems(document.querySelector(".who-skill"));

  // ---------- ranked list: thumb + coloured names ----------
  for (const li of document.querySelectorAll(".row")) {
    const i = +li.dataset.i, r = ROWS[i];
    if (isGem(i)) gems(li.querySelector(".row-name"));
    else if (r.items) items(li.querySelector(".row-name"), r);
    const th = thumbFor(i);
    const cn = li.querySelector(".c-name");
    if (th && cn) { cn.prepend(th); cn.classList.add("has-th"); }
  }

  // ---------- top 3 hero cards ----------
  const SEP = (it) => "var(--sep-" + (it ? rar(it) : "white") + ")";
  for (const card of document.querySelectorAll(".top")) {
    const i = +card.dataset.i, r = ROWS[i];
    const head = card.querySelector(".top-head");
    const th = thumbFor(i);
    if (th && head) head.prepend(th);
    const sidesEl = card.querySelector(".top-sides");
    const lines = [...sidesEl.querySelectorAll(".side")];
    const lineOf = (lbl) => lines.find((l) => l.querySelector(".side-k")?.textContent === lbl + ":");
    if (isGem(i)) {
      let built = 0;
      const group = groupOf(lineOf("You")?.querySelector(".side-v").textContent || "");
      for (const lbl of ["Guide", "You"]) {
        const line = lineOf(lbl);
        if (!line) continue;
        const v = line.querySelector(".side-v");
        if (lbl === "Guide" && group) guideGroup(v, group, v.textContent.split(", "), r.name);
        else if (!groupText(v, r.name)) gems(v);
        line.className = "side gside";
        if (v.querySelector(".gx")) { commas(v); v.classList.add("skp"); }
        else { v.classList.add("skp-none"); }
        built++;
      }
      if (built) sidesEl.classList.add("with-gems");
      continue;
    }
    if (!r.items) continue;
    let built = 0;
    for (const [side, lbl] of [["guide", "Guide"], ["user", "You"]]) {
      const line = lineOf(lbl);
      if (!line) continue;
      const slots = r.items[side];
      const its = slots.map((s) => s.item).filter(Boolean);
      line.className = "side iside r-" + (its[0] ? rar(its[0]) : "none");
      const shown = slots.filter((s, k) => !offhandOf2H(i, side, k));
      const artBox = el("div", "iside-art" + (shown.length > 1 ? " n2" : ""));
      artBox.setAttribute("aria-hidden", "true");
      for (const s of shown) {
        const a = s.item && artEl(s.item);
        if (a) artBox.append(a);
        else if (!s.item) { if (its.length) artBox.append(emptySlot(s)); }
        else { const t = itemThumb([s]); t.classList.remove("th-loop"); artBox.append(t); }
      }
      if (!its.length) artBox.append(Object.assign(el("span", "iside-empty"), { textContent: (slots[0] && slots[0].only) || "Empty slot" }));
      line.prepend(artBox);
      const v = line.querySelector(".side-v");
      items(v, r);
      const hr = its[0] ? rar(its[0]) : "white";
      v.classList.add("hf", "hf-" + (own(D.frames, hr) ? hr : "white"));
      built++;
    }
    if (built) {
      sidesEl.classList.add("with-items");
      sidesEl.prepend(...sidesEl.querySelectorAll(".iside"));
      const first = r.items.guide.find((s) => s.item) || r.items.user.find((s) => s.item);
      const mods = card.querySelector(".top-mods");
      if (mods) mods.style.setProperty("--sep-top", SEP(first && first.item));
    }
  }
  // ---------- secondary verdict cards (keep-yours / config): same thumbnail as the ranked row ----------
  for (const card of document.querySelectorAll(".vcard")) {
    const head = card.querySelector(".vc-head");
    const th = thumbFor(+card.dataset.i);
    if (th && head) head.prepend(th);
  }
  // "Guide has:" / "You have:" prefixes in mod lines
  for (const li of document.querySelectorAll(".top-mods li, .vc-mods li")) {
    const t = [...li.childNodes].find((n) => n.nodeType === 3 && /^\s*(Guide has:|You have:)/.test(n.nodeValue));
    if (!t) continue;
    const m = /^(\s*)(Guide has:|You have:)([\s\S]*)$/.exec(t.nodeValue);
    const w = el("span", "mod-who" + (m[2] === "You have:" ? " you" : ""));
    w.textContent = m[2];
    t.replaceWith(m[1], w, m[3]);
  }

  // ---------- folds ----------
  const FOLD_ICO = { Config: "th th-cfg", Spirit: "th th-gem a-int", Tree: "th th-pas k-notable", Checklist: "th th-loop", Limits: "th th-cfg quest", "How this was measured": "th th-cfg sum" };
  for (const f of document.querySelectorAll("details.fold")) {
    const title = f.querySelector(".fold-title")?.textContent || "";
    const ico = el("span", "fold-ico");
    ico.setAttribute("aria-hidden", "true");
    const th = el("span", FOLD_ICO[title] || "th th-loop");
    if (title === "Spirit") {
      // first Spirit-table skill that has gem art; the generic socket dot only if none has
      const g = [...f.querySelectorAll(".fold-body tbody td:first-child")].map((td) => td.textContent.trim()).find((n) => own(D.gems, n) && own(D.gems, n).c);
      if (g) { th.className = "th th-gem a-" + own(D.gems, g).a; th.append(gemIcon(g)); } else th.append(el("span", "gs a-int"));
    }
    if (title === "Tree" && D.foldTree) th.append(el("span", "pi " + D.foldTree));
    ico.append(th);
    f.querySelector("summary").prepend(ico);
    const body = f.querySelector(".fold-body");
    if (title === "Spirit") for (const td of body.querySelectorAll("tbody td:first-child")) gems(td);
    if (title === "Tree") for (const td of body.querySelectorAll("tbody td:first-child")) {
      const id = own(D.treeNames, td.textContent.trim());
      if (!/^(Level|Passive points|Ascendancy points|Weapon set \d points)/.test(td.textContent.trim()) && td.closest("table").querySelector("th")?.textContent.trim() === "Path") {
        const t = (id && pasThumb(id)) || Object.assign(el("span", "th th-pas k-normal"), { ariaHidden: "true" });
        td.prepend(t);
      }
    }
    if (title === "Checklist") for (const s of body.querySelectorAll(".cl-text")) {
      const t = s.firstChild;
      const m = t && t.nodeType === 3 && /^([a-z][a-z-]*)(?= \(|:)/.exec(t.nodeValue);
      if (!m) continue;
      const k = el("span", "cl-kind k-" + m[1]);
      k.textContent = m[1];
      t.nodeValue = t.nodeValue.slice(m[1].length);
      s.prepend(k);
    }
  }

  // ---------- detail panel (rebuilt by openPanel on every open) ----------
  const pBody = document.querySelector(".p-body");
  const pHead = document.querySelector(".p-head");
  function tooltipDecor(tt, s, i, side, k) {
    if (tt.dataset.dec) return;
    tt.dataset.dec = "1";
    const it = s && s.item;
    const r = it ? rar(it) : "white";
    tt.style.setProperty("--sep", "var(--sep-" + (own(D.frames, r) ? r : "white") + ")");
    const head = tt.querySelector(".tt-head");
    if (head) head.classList.add("hf", "hf-" + (own(D.frames, r) ? r : "white"));
    const band = el("div", "tt-art");
    band.setAttribute("aria-hidden", "true");
    const a = it && artEl(it);
    if (a) band.append(a);
    else if (!it) { if (!offhandOf2H(i, side, k)) band.append(emptySlot(s)); }
    else { const t = itemThumb([s]); t.classList.remove("th-loop"); if (t.firstChild) band.append(t); }
    // sockets as small dots over the art (the property block no longer lists them as text)
    const n = Math.min(6, +tt.dataset.sockets || 0);
    if (band.firstChild && n) {
      const dots = el("span", "tt-sockets");
      for (let k = 0; k < n; k++) dots.append(el("i"));
      band.append(dots);
    }
    if (band.firstChild) tt.querySelector(".tt-slot").after(band);
  }
  function skillList(ul) {
    if (ul.classList.contains("skp")) return;
    const lis = [...ul.children];
    if (!lis.length || !lis.every((li) => own(D.gems, li.textContent.trim()))) { gems(ul); return; }
    ul.classList.add("skp");
    for (const li of lis) {
      const name = li.textContent.trim();
      li.className = own(D.gems, name).s ? "sup" : "act";
      li.prepend(gemIcon(name));
    }
  }
  let busy = false;
  function decoratePanel() {
    if (busy) return;
    busy = true;
    try { decorate(); } finally { busy = false; }
  }
  function decorate() {
    const m = /Rank (\d+)/.exec(document.querySelector(".p-sub")?.textContent || "");
    if (!m) return;
    const i = +m[1] - 1, r = ROWS[i];
    if (!r) return;
    softBreaks(pBody);
    pHead.querySelector(":scope > .th")?.remove();
    const th = thumbFor(i);
    if (th) pHead.prepend(th);
    if (isGem(i)) {
      for (const el2 of pBody.querySelectorAll(".p-tag,.p-lines")) gems(el2);
      const uls = [...pBody.querySelectorAll(".p-sides ul")];
      const group = uls[1] && [...uls[1].children].map((li) => groupOf(li.textContent)).find(Boolean);
      if (group && !uls[0].querySelector(".grp-note")) {
        const li = el("li", "grp");
        guideGroup(li, group, [...uls[0].children].map((c) => c.textContent.trim()), r.name);
        uls[0].textContent = "";
        uls[0].append(li);
      }
      for (const ul of uls) {
        for (const li of ul.children) if (!li.querySelector(".grp-note") && groupText(li, r.name)) li.classList.add("grp");
        skillList(ul);
      }
      return;
    }
    const nm = /^node:(\d+)$/.exec(r.key);
    if (nm && own(D.tree, nm[1]) && !pBody.querySelector(".pas-card")) {
      const n = own(D.tree, nm[1]);
      const card = el("div", "p-sec pas-card");
      card.append(pasThumb(nm[1]));
      const h = el("div", "pas-head hf hf-pas-" + n.k);
      const nn = el("div", "pas-name"); nn.textContent = r.name; // the report's own name; tree data gives icon and ring only
      const kk = el("div", "pas-kind"); kk.textContent = { notable: "Notable passive", keystone: "Keystone", normal: "Passive skill", socket: "Jewel socket" }[n.k] || "Passive";
      h.append(nn, kk);
      card.append(h);
      pBody.querySelector(".p-metrics").after(card);
    }
    if (/\btree\b/.test(rowType(i))) for (const li of pBody.querySelectorAll(".p-sides li")) {
      if (li.querySelector(".th")) continue;
      const id = own(D.treeNames, li.textContent.replace(/\s*\(\d+ nodes?\)\s*$/, "").trim());
      const t = id && pasThumb(id);
      if (t) { t.classList.add("th-inl"); li.prepend(t); }
    }
    if (/\bconfig\b/.test(rowType(i))) {
      const ps = pBody.querySelector(".p-sides");
      if (ps) { ps.classList.add("cfg"); for (const li of ps.querySelectorAll("li")) if (/^(not set|unset|\(not set\))$/.test(li.textContent.trim())) li.classList.add("unset"); }
    }
    if (!r.items) return;
    for (const el2 of pBody.querySelectorAll(".p-tag,.p-sides")) items(el2, r);
    const cols = pBody.querySelectorAll(".cmp-col");
    ["guide", "user"].forEach((side, c) => {
      const tts = cols[c] ? cols[c].querySelectorAll(".tt") : [];
      r.items[side].forEach((s, k) => { if (tts[k]) tooltipDecor(tts[k], s, i, side, k); });
    });
  }
  new MutationObserver(decoratePanel).observe(pBody, { childList: true });
})();
`;
