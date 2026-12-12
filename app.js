/* Chart Studio editor: projects, the data sheet, column bindings, the settings panel, live preview and exports.
   All drawing is done by charts.js (window.FL); this file only edits the project object and hands it over. */
(function () {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props, parent) => { const n = document.createElement(tag); if (props) Object.assign(n, props); if (parent) parent.appendChild(n); return n; };
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const slug = s => (s || "chart").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "chart";
const BIND_CLASSES = ["b0", "b1", "b2", "b3", "b4", "b5"];
const D3_SRC = "https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js";
const SANKEY_SRC = "https://cdn.jsdelivr.net/npm/d3-sankey@0.12.3/dist/d3-sankey.min.js";
const XLSX_SRC = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";

// ------------------------------------------------------------------ storage (browser only; never required)
const STORE = "chartstudio.v1";
const store = {
  read() { try { return JSON.parse(localStorage.getItem(STORE)) || { projects: {}, current: null }; } catch (e) { return { projects: {}, current: null }; } },
  write(db) { try { localStorage.setItem(STORE, JSON.stringify(db)); return true; } catch (e) { return false; } },
};
let db = store.read();
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    project.updated = Date.now();
    db.projects[project.id] = project;
    db.current = project.id;
    if (!store.write(db)) toast("Could not save in this browser (storage is full or blocked). Export a project file to keep your work.");
  }, 250);
}

function newProject(tpl, sample) {
  const smp = sample !== false && window.SAMPLES[tpl];
  const p = { id: uid(), name: smp ? smp.name : "Untitled chart", template: tpl, created: Date.now(), updated: Date.now(),
    data: smp ? clone(smp.data) : [["Label", "Value"], ["A", "10"], ["B", "20"], ["C", "15"]], bindings: {}, settings: {}, size: "responsive" };
  p.bindings = smp ? clone(smp.bindings) : FL.autoBind(tpl, p.data);
  p.settings = smp ? clone(smp.settings) : {};
  return p;
}

// ------------------------------------------------------------------ state & history
let project;
let view = "preview";
const hist = { stack: [], i: -1, key: null, t: 0 };
function snapshot() { const { updated, ...rest } = project; return JSON.stringify(rest); }
function resetHistory() { hist.stack = [snapshot()]; hist.i = 0; hist.key = null; updateUndo(); }
// record a change; edits with the same key within a second (typing in one field) collapse into one step
function commit(key, opts) {
  opts = opts || {};
  const snap = snapshot();
  if (snap === hist.stack[hist.i]) { refresh(opts); return; }
  const now = Date.now();
  if (key && key === hist.key && now - hist.t < 1200 && hist.i > 0) hist.stack[hist.i] = snap;
  else { hist.stack = hist.stack.slice(0, hist.i + 1); hist.stack.push(snap); if (hist.stack.length > 150) hist.stack.shift(); hist.i = hist.stack.length - 1; }
  hist.key = key; hist.t = now;
  updateUndo();
  save();
  refresh(opts);
}
function undo() { if (hist.i <= 0) return; hist.i--; restore(); }
function redo() { if (hist.i >= hist.stack.length - 1) return; hist.i++; restore(); }
function restore() {
  const p = JSON.parse(hist.stack[hist.i]);
  const tplChanged = p.template !== project.template;
  project = { ...p, updated: Date.now() };
  hist.key = null;
  updateUndo(); save();
  refresh({ settings: true, bindings: true, grid: true, tplChanged });
}
function updateUndo() { $("#btnUndo").disabled = hist.i <= 0; $("#btnRedo").disabled = hist.i >= hist.stack.length - 1; }

// what needs redrawing after a change
function refresh(o) {
  o = o || {};
  $("#tplName").textContent = FL.templates[project.template].name;
  if (document.activeElement !== $("#projName")) $("#projName").value = project.name;
  if (o.settings) renderSettings();
  if (o.bindings || o.grid) renderBindings();
  if (o.grid) { if (activeSheet && !sheetObj()) activeSheet = null; grid.render(); renderSheetTabs(); }
  else if (o.gridHeads) grid.renderHeads();
  updatePreview();
  updateSettingsVisibility();
  renderLinkBanner();
  updateLicBadge();
  renderFromCanvas();
  if (view === "canvas" && window.StudioPlayground) window.StudioPlayground.refresh();
  if (view === "data") scheduleLive();
  if (view === "preview" && window.StudioDrawer) window.StudioDrawer.refresh("preview");
}

// ------------------------------------------------------------------ preview
const SIZES = [
  ["responsive", "Fit", null], ["mobile", "Phone", [375]], ["tablet", "Tablet", [768]], ["desktop", "Desktop", [1200]],
  ["square", "1:1", [1080, 1080]], ["portrait", "4:5", [1080, 1350]], ["slide", "16:9", [1920, 1080]], ["story", "9:16", [1080, 1920]],
];
let inst = null;
function frameFor() { const z = SIZES.find(x => x[0] === project.size) || SIZES[0]; return z[2]; }
// the size a chart has in the Preview (CSS px, header and footer included), so the Canvas shows it at exactly that
// size: a fixed frame (1:1, 16:9…) is that frame; otherwise the Preview chart as it is on screen, or (not on screen,
// another chart, or fresh) drawn off screen at the Preview's width. p: another chart { template, data, bindings, settings }
let previewW = 0;
function previewSize(p, fresh) {
  const z = frameFor();
  if (z && z[1]) return { w: z[0], h: z[1] };
  const r = $("#chartHost") && $("#chartHost").firstElementChild;
  if (r && r.offsetWidth > 100) previewW = r.offsetWidth;
  if (!p && !fresh && r && r.offsetWidth > 100 && r.offsetHeight > 60) return { w: r.offsetWidth, h: r.offsetHeight };
  const w = z ? z[0] : previewW || 1000, host = el("div");
  host.style.cssText = `position:fixed;left:-30000px;top:0;width:${w}px`;
  document.body.appendChild(host);
  let out = { w, h: Math.round(w * 0.6) };
  try { const i = FL.mount(host, p || project, { static: true, still: true, frame: [w] }); const rr = host.firstElementChild; if (rr && rr.offsetHeight > 60) out = { w, h: rr.offsetHeight }; i.destroy(); } catch (e) { }
  host.remove();
  return out;
}
function updatePreview() {
  const frame = frameFor();
  const host = $("#chartHost"), outer = $("#frameOuter");
  outer.classList.toggle("responsive", !frame);
  // zoomed in on a chart that fits the window: it keeps the width it had, only magnified
  host.style.width = frame ? frame[0] + "px" : viewZoom > 1 && zoomBaseW ? zoomBaseW + "px" : "";
  // editable: double-click axes to set ranges, drag labels; both come back here as settings patches
  // each time it is drawn on screen, its width is kept: the Canvas puts charts on at the Preview's size
  if (!inst) inst = FL.mount(host, project, { frame, editable: true, still: true, onPictureAxis: (kind, ev) => openPictureAxis(kind, ev), onRender: () => { fitStage(); warnings(); renderColorList(); picKeyChanged(); const r = host.firstElementChild; if (r && r.offsetWidth > 100) previewW = r.offsetWidth; },
    onSettings: patch => { project.settings = { ...project.settings, ...patch }; commit(null, { settings: true }); },
    onPart: (part, ev, key, fresh) => openPartPop(part, ev, key, fresh),
    onCell: (r, c, v) => editCell("main", r, c, v) });
  else inst.update(project, { frame });
  fitStage();
  syncFreeBtn();
}
// the Free layout switch above the preview (shown for charts that have Free layout)
function syncFreeBtn() {
  const b = $("#btnFree"); if (!b) return;
  const can = FL.schema(project.template).some(sec => sec.items.some(it => it.key === "freeLayout"));
  b.hidden = !can;
  const on = !!(project.settings && project.settings.freeLayout);
  b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on);
  b.textContent = on ? "Free layout: on" : "Free layout";
  // the grid to line parts up on: beside the switch while Free layout is on
  const gw = $("#gridWrap"); if (gw) gw.hidden = !can || !on;
  const gb = $("#btnGrid"); if (gb) { gb.textContent = freeGrid ? `Grid: ${freeGrid} px ▾` : "Grid ▾"; gb.classList.toggle("on", !!freeGrid); }
  if (inst && inst.setFreeGrid) inst.setFreeGrid(freeGrid);
  // parts removed in Free layout are gone from the chart: one button puts them all back
  const ub = $("#btnUnhide"), nr = can && on && inst && inst.removedParts ? inst.removedParts() : 0;
  if (ub) { ub.hidden = !nr; ub.textContent = `Bring back removed (${nr})`; }
}
// the grid's spacing in Free layout (0: none); a preference of this browser, not part of the chart
let freeGrid = (() => { try { return +localStorage.getItem("chartstudio.freeGrid") || 0; } catch (e) { return 0; } })();
// ------------------------------------------------------------------ click a part of the chart: its options, right there
// The chart reports the part clicked (axis, legend, footer, header, the chart itself, a note); a small popup shows the
// settings for that part, with a link to the full panel.
// a font menu: grouped, each font's name written in it, and one this computer lacks marked as shown by a stand-in
const fontHere = (() => { const c = document.createElement("canvas").getContext("2d"), seen = new Map(), w = f => { c.font = `40px ${f}`; return c.measureText("Handgloves 0123 Wq").width; };
  return stack => { if (seen.has(stack)) return seen.get(stack); const first = stack.split(",")[0].trim(); const ok = ["monospace", "serif", "sans-serif"].some(b => w(`${first}, ${b}`) !== w(b)); seen.set(stack, ok); return ok; }; })();
function fontOptions(sel, options) {
  for (const [val, text] of options.filter(o => !FL.fonts[o[0]])) el("option", { value: val, textContent: text }, sel);
  for (const [g, list] of FL.fontGroups) {
    const og = el("optgroup", { label: g }, sel);
    for (const [k, l, stack] of list) { const o = el("option", { value: k, textContent: l + (fontHere(stack) ? "" : " (a stand-in here)") }, og); o.style.fontFamily = stack; }
  }
  const show = () => { sel.style.fontFamily = FL.fonts[sel.value] || ""; };
  sel.addEventListener("change", show); setTimeout(show);
}
function partSpec(part, key) {
  const tpl = FL.templates[project.template];
  const items = FL.schema(project.template).flatMap(sec => sec.items.filter(i => i.key && i.type !== "button").map(i => ({ ...i, section: sec.section })));
  const pick = keys => keys.map(k => items.find(i => i.key === k)).filter(Boolean);
  if (part === "axis") {
    const own = items.filter(i => i.key.startsWith(key) || ["grid", "axisLabels"].includes(i.key) || (key === "val" && i.key === "yTitle"));
    own.push(...pick(["fontAxis"]).map(i => ({ ...i, label: "Font of the axes" })));
    return { title: (inst && inst.axes[key] && inst.axes[key].label) || "Axis", items: own, section: (own.find(i => i.key.startsWith(key)) || own[0] || {}).section };
  }
  if (part === "legend") return { title: "Legend and colours", items: pick(["legend", "palette", "customColors", "highlight", "tooltips", "fontLegend"]), section: "Colours" };
  if (part === "footer") return { title: "Footer", items: pick(["source", "sourceUrl", "note", "fontFoot"]), section: "Footer" };
  if (part === "header") return { title: "Header", items: pick(["kicker", "title", "subtitle", "align", "fontTitle", "fontSub"]), section: "Header" };
  const main = tpl.settings[0];
  return { title: main.section, items: [...main.items.filter(i => i.key && i.type !== "button").slice(0, 8).map(i => ({ ...i, section: main.section })), ...pick(["theme", "palette", "font", "fontLabels"])], section: main.section };
}
function partPopEl() {
  let pop = $("#partPop");
  if (!pop) {
    pop = el("div", { id: "partPop", className: "part-pop", hidden: true }, $("#view-preview .stage-wrap"));
    document.addEventListener("pointerdown", e => { if (!pop.hidden && !pop.contains(e.target) && !$("#chartHost").contains(e.target)) pop.hidden = true; }, true);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !pop.hidden) pop.hidden = true; });
  }
  return pop;
}
function placePop(pop, ev) {
  const wrap = $("#view-preview .stage-wrap"), r = wrap.getBoundingClientRect();
  pop.hidden = false;
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let x = ev.clientX - r.left + 14, y = ev.clientY - r.top + 10;
  if (x + w > r.width - 8) x = Math.max(8, ev.clientX - r.left - w - 14);
  if (y + h > r.height - 8) y = Math.max(46, r.height - h - 8);
  pop.style.left = x + "px"; pop.style.top = y + "px";
}
// key: a setting in the group "All settings" opens
function popHead(pop, title, key) {
  const head = el("div", { className: "part-head" }, pop);
  el("b", { textContent: title }, head);
  if (key) {
    const all = el("button", { type: "button", className: "linkish", textContent: "All settings", title: "Open this section in the settings panel" }, head);
    all.onclick = () => {
      pop.hidden = true; renderSettings();
      const f = $("#settingsPanel").querySelector(`.field[data-key="${CSS.escape(key)}"]`), det = f && f.closest("details.sec");
      if (det) { paneTab.preview = PREVIEW_TABS.of(det.querySelector("summary").textContent.trim()); previewTabs(); det.open = true; det.scrollIntoView({ block: "start", behavior: "smooth" }); det.classList.add("flash"); setTimeout(() => det.classList.remove("flash"), 1200); }
    };
  }
  const x = el("button", { type: "button", className: "btn icon", textContent: "✕", title: "Close (Esc)" }, head);
  x.onclick = () => { pop.hidden = true; };
  return el("div", { className: "part-body" }, pop);
}
function openPartPop(part, ev, key, fresh) {
  if (view !== "preview") return;
  if (part === "note-off") { const pp = $("#partPop"); if (pp && pp.dataset.kind === "note") pp.hidden = true; return; }
  if (part === "note") return openNotePop(ev, key, fresh);
  if (part === "streamnote") return openStreamNotePop(ev, key);
  if (part === "chart") return;
  const P = partSpec(part, key);
  if (!P.items.length) return;
  const pop = partPopEl(); pop.textContent = ""; pop.dataset.kind = part;
  const body = popHead(pop, P.title, P.items[0].key);
  const refs = [];
  const T = {
    idPrefix: "pp_",
    get template() { return project.template; },
    get settings() { return project.settings; },
    set(k, v, c) { project.settings = { ...project.settings, [k]: v }; commit(c ? "set:" + k : null, { settings: true }); },
    replace(next) { project.settings = next; commit(null, { settings: true }); },
    get inst() { return inst; },
    after: null,
  };
  const st = { ...FL.defaults(project.template), ...project.settings };
  for (const it of P.items) body.appendChild(field(it, st, T, refs));
  T.after = () => { const s2 = { ...FL.defaults(project.template), ...project.settings }; for (const [f, show] of refs) f.hidden = !show(s2); };
  T.after();
  placePop(pop, ev);
}
// a streamgraph's written note, clicked on the chart: its words, date and stream, or out it goes. Each is one line of
// "Notes on the chart" (settings.streamNotes: "date | stream | words"), so the box in the pane changes with it
function openStreamNotePop(ev, ln) {
  const lines = () => String(project.settings.streamNotes || "").split("\n");
  const parse = l => { const a = String(l || "").split("|").map(x => x.trim()); return a.length >= 3 ? { date: a[0], stream: a[1], text: a.slice(2).join(" | ") } : { date: a[0] || "", stream: "", text: a[1] || "" }; };
  if (lines()[ln] == null) return;
  const save = list => { project.settings = { ...project.settings, streamNotes: list.join("\n") }; commit(null, { settings: true }); };
  const pop = partPopEl(); pop.textContent = ""; pop.dataset.kind = "streamnote";
  const body = popHead(pop, "Note on the chart", "streamNotes"), n = parse(lines()[ln]);
  const inp = (label, value, put) => {
    const f = el("div", { className: "field" }, body); el("label", { textContent: label }, f);
    const i = el("input", { type: "text", value }, f);
    i.onchange = () => { const L = lines(), c = parse(L[ln]); put(c, i.value.trim()); L[ln] = [c.date, c.stream, c.text].filter((x, k) => k !== 1 || x).join(" | "); save(L); };
    return i;
  };
  inp("Words", n.text, (c, v) => { c.text = v; });
  inp("Date", n.date, (c, v) => { c.date = v; });
  // the stream it points at: one of the chart's streams, or none (it then points at the top edge)
  const f = el("div", { className: "field" }, body); el("label", { textContent: "Points at" }, f);
  const sel = el("select", {}, f), names = (inst && inst.colorList || []).map(c => c.name).filter(x => x && x !== "Every mark");
  el("option", { value: "", textContent: "The top edge (no stream)" }, sel);
  // (a note may name its stream by the start of it, "Sun" for "Sun & Moon", as the chart reads it)
  const lo = n.stream.toLowerCase(), match = n.stream ? names.find(x => x.toLowerCase() === lo) || names.find(x => x.toLowerCase().startsWith(lo)) : "";
  for (const nm of [...names, ...(n.stream && !match ? [n.stream] : [])]) el("option", { value: nm, textContent: nm, selected: nm === (match || n.stream) }, sel);
  sel.onchange = () => { const L = lines(), c = parse(L[ln]); c.stream = sel.value; L[ln] = [c.date, c.stream, c.text].filter((x, k) => k !== 1 || x).join(" | "); save(L); };
  el("p", { className: "tipline", textContent: "These notes are written in the Chart tab under Notes, one per line; the sample came with them." }, body);
  const acts = el("div", { className: "part-acts" }, body);
  const del = el("button", { type: "button", className: "btn small danger", textContent: "Remove this note" }, acts);
  del.onclick = () => { save(lines().filter((_, k) => k !== ln)); pop.hidden = true; };
  const all = el("button", { type: "button", className: "btn small danger", textContent: "Remove every note" }, acts);
  all.onclick = () => { save([]); pop.hidden = true; toast("Every note on the chart is gone. Undo brings them back."); };
  const done = el("button", { type: "button", className: "btn small primary", textContent: "Done" }, acts);
  done.onclick = () => { pop.hidden = true; };
  placePop(pop, ev);
}
// a note's own popup: its words, style, colour and width
function openNotePop(ev, id, fresh) {
  const n = FL.cardNotes(project.settings).find(x => x.id === id); if (!n) return;
  const upd = (patch, coalesce) => {
    project.settings = { ...project.settings, notes: FL.cardNotes(project.settings).map(x => x.id === id ? { ...x, ...patch } : x) };
    commit(coalesce ? "note:" + id : null, { settings: true });
  };
  const pop = partPopEl(); pop.textContent = ""; pop.dataset.kind = "note";
  const body = popHead(pop, n.type === "band" ? "Highlight band" : "Note", null);
  // a callout or an arrow is a line: its words go in a label (only older ones that have words can edit them here)
  const line = !n.type || n.type === "callout" || n.type === "arrow";
  if (!line || n.text) {
    const f1 = el("div", { className: "note-words" }, body);
    el("span", { className: "muted", textContent: n.text ? `“${n.text.length > 60 ? n.text.slice(0, 60) + "…" : n.text}”` : "No words yet" }, f1);
    const eb = el("button", { type: "button", className: "btn small", textContent: n.text ? "Edit words" : "Add words", title: "Or press Enter or F2 with the note selected" }, f1);
    eb.onclick = () => { pop.hidden = true; if (inst && inst.editNote) inst.editNote(id); };
  }
  if (n.type !== "band") {
    const f2 = el("div", { className: "field" }, body); el("label", { textContent: "Style" }, f2);
    const seg = el("div", { className: "seg" }, f2);
    for (const [k, l] of [["callout", "Line"], ["arrow", "Arrow"], ["circle", "Circle round it"], ["label", "Words only"]]) {
      const b = el("button", { type: "button", textContent: l }, seg); b.setAttribute("aria-checked", String((n.type || "callout") === k));
      b.onclick = () => { upd({ type: k }); openNotePop(ev, id); };
    }
  }
  // colours in plain rows: the chart's own, plain greys for this background, and those other notes already use (so
  // notes stay alike); any other colour is one click further
  const f3 = el("div", { className: "field" }, body); el("label", { textContent: "Colour" }, f3);
  const hex = c => { const d = d3.color(c || ""); return d ? d.formatHex() : null; }, cur = hex(n.color) || "";
  const own = [...String(project.settings.colorOverrides || "").matchAll(/[:=]\s*(#?[0-9a-f]{6}|#?[0-9a-f]{3})\s*$/gim)].map(m => m[1][0] === "#" ? m[1] : "#" + m[1]);
  const pal = FL.paletteFor({ ...FL.defaults(project.template), ...project.settings });
  const th = FL.themes[{ ...FL.defaults(project.template), ...project.settings }.theme], dark = !!(th && th.bg && d3.hsl(th.bg).l < 0.5);
  const uniq = list => [...new Set(list.map(hex).filter(Boolean))];
  const used = uniq(FL.cardNotes(project.settings).filter(x => x.id !== id).map(x => x.color));
  const rows = [["", ["auto"]], ["The chart's colours", uniq([...own, ...pal.slice(0, 6)])], ["Plain", dark ? ["#ffffff", "#d6d4cc", "#9a988f", "#5c5b55"] : ["#1d1d1b", "#55544f", "#8a8984", "#c9c7bf"]], ["On other notes", used]];
  for (const [title, cols] of rows) {
    if (!cols.length) continue;
    if (title) el("div", { className: "note-sw-h", textContent: title }, f3);
    const sw = el("div", { className: "note-sw" }, f3);
    for (const c of cols) {
      const a = c === "auto", b = el("button", { type: "button", title: a ? "Automatic: the chart's text colour" : c, className: a ? "auto" : "", textContent: a ? "A" : "" }, sw);
      if (a) el("span", { className: "note-sw-l", textContent: "Automatic" }, sw); else b.style.background = c;
      b.setAttribute("aria-pressed", String(a ? !cur : cur === c));
      b.onclick = () => { upd({ color: a ? "" : c }); openNotePop(ev, id); };
    }
  }
  const anyRow = el("div", { className: "note-sw note-any" }, f3);
  const any = el("input", { type: "color", value: cur || "#2a78d6", title: "Any other colour" }, anyRow); el("span", { className: "note-sw-l", textContent: "Any other colour" }, anyRow);
  any.onchange = () => { upd({ color: any.value }); openNotePop(ev, id); };
  if (n.type !== "band") {
    // handwritten: a pen's line and lettering, so the note reads as someone's remark on the chart
    const fh = el("div", { className: "field" }, body); el("label", { textContent: "Look" }, fh);
    const hs = el("div", { className: "seg" }, fh);
    for (const [k, l] of [[false, "Typeset"], [true, "Handwritten"]]) { const b = el("button", { type: "button", textContent: l }, hs); b.setAttribute("aria-checked", String(!!n.hand === k)); b.onclick = () => { upd({ hand: k }); openNotePop(ev, id); }; }
    if (n.type === "circle") {
      const fr = el("div", { className: "field" }, body);
      const lab = el("label", { textContent: "Size of the circle" }, fr); const out = el("output", { textContent: n.r || 22 }, lab);
      const rr = el("input", { type: "range", min: 8, max: 120, step: 1, value: n.r || 22 }, fr);
      rr.oninput = () => { out.textContent = rr.value; upd({ r: +rr.value }, true); };
    }
    // one click makes every note match this one, and notes added later follow (settings.noteLook)
    const same = el("button", { type: "button", className: "btn small note-same", textContent: "Make every note look like this", title: "Its colour and its look (typeset or handwritten), for every note now and any added later" }, body);
    same.onclick = () => {
      const look = { color: n.color || "", hand: !!n.hand };
      project.settings = { ...project.settings, noteLook: look, notes: FL.cardNotes(project.settings).map(x => x.type === "band" ? x : { ...x, color: look.color, hand: look.hand }) };
      commit(null, { settings: true }); toast("Every note now has this colour and look; new notes will too."); openNotePop(ev, id);
    };
    const f4 = el("div", { className: "field" }, body);
    const lab = el("label", { textContent: "Width of the words" }, f4); const out = el("output", { textContent: n.w || 170 }, lab);
    const r = el("input", { type: "range", min: 80, max: 400, step: 10, value: n.w || 170 }, f4);
    r.oninput = () => { out.textContent = r.value; upd({ w: +r.value }, true); };
  }
  el("p", { className: "tipline", textContent: (n.type === "band" ? "Drag the band to move it, or its edges to resize it." : "Drag the words, the dot or arrowhead, the line (moves it all) or the small square (bends it).") + " Enter or F2 edits the words · Delete removes · arrow keys nudge (Shift: more) · Ctrl+D copies · Esc lets go." }, body);
  const acts = el("div", { className: "part-acts" }, body);
  const del = el("button", { type: "button", className: "btn small danger", textContent: "Delete" }, acts);
  del.onclick = () => { project.settings = { ...project.settings, notes: FL.cardNotes(project.settings).filter(x => x.id !== id) }; commit(null, { settings: true }); pop.hidden = true; };
  const done = el("button", { type: "button", className: "btn small primary", textContent: "Done" }, acts);
  done.onclick = () => { pop.hidden = true; };
  placePop(pop, ev);
}
// "+ Note": the next click on the chart places it (a drag, for a band)
function startNote(type) {
  if (!inst || !inst.startNote) return;
  inst.startNote(type);
  toast(type === "band" ? "Drag across the chart to highlight a stretch (sideways for a range of years or bars, up and down for a range of values). Esc cancels." : "Click the bar, point or place the note should point at. Esc cancels.");
}

// scale fixed-size frames down to fit the stage, without changing the chart's own layout
function fitStage() {
  const frame = frameFor();
  const host = $("#chartHost"), outer = $("#frameOuter"), stage = $("#stage");
  stage.classList.toggle("zoomed", viewZoom > 1);
  syncZoomChip();
  if (!frame) {
    if (viewZoom > 1 && zoomBaseW) {
      host.style.width = zoomBaseW + "px"; host.style.transform = `scale(${viewZoom})`;
      outer.style.maxWidth = "none"; outer.style.width = zoomBaseW * viewZoom + "px"; outer.style.height = host.offsetHeight * viewZoom + "px";
      $("#sizeReadout").textContent = "";   // the Zoomed … · Fit button says how far
    } else { host.style.transform = ""; outer.style.width = ""; outer.style.height = ""; outer.style.maxWidth = ""; $("#sizeReadout").textContent = ""; }
    return;
  }
  const availW = stage.clientWidth - 56, availH = stage.clientHeight - 56;
  const w = frame[0], h = host.offsetHeight;
  let k = Math.min(1, availW / w);
  if (frame[1]) k = Math.min(k, availH / h);
  k = Math.max(0.1, k) * viewZoom;
  host.style.transform = `scale(${k})`;
  outer.style.width = w * k + "px"; outer.style.height = h * k + "px";
  $("#sizeReadout").textContent = `${w} × ${frame[1] || Math.round(h)} px · ${Math.round(k * 100)}%`;
}
// ---- zoom. The view: the Preview magnified so small parts can be picked, dragged and edited (the chart itself is
// unchanged). The axes: a box drawn on the chart becomes each number axis's from and to.
let viewZoom = 1, zoomBaseW = 0;
const ZOOM_MAX = 8;
const chartScale = () => { const h = $("#chartHost"); return h.offsetWidth ? h.getBoundingClientRect().width / h.offsetWidth : 1; };
function syncZoomChip() {
  const b = $("#btnZoomFit"); if (!b) return;
  b.hidden = viewZoom <= 1;
  b.textContent = `Zoomed ${Math.round(viewZoom * 100)}% · Fit`;
}
// zoom to viewZoom z (1 = fit), keeping the chart point (px, py, unscaled px) under the screen point (sx, sy)
function setViewZoom(z, px, py, sx, sy) {
  const stage = $("#stage"), host = $("#chartHost");
  z = Math.max(1, Math.min(ZOOM_MAX, z));
  if (z > 1 && viewZoom <= 1 && !frameFor()) zoomBaseW = $("#frameOuter").clientWidth;
  if (z <= 1) zoomBaseW = 0;
  viewZoom = z;
  // the frame takes its new size first, so the chart is drawn at its own width, not the magnified one
  fitStage(); updatePreview();
  if (px == null) return;
  const hr = host.getBoundingClientRect(), k = chartScale();
  stage.scrollLeft += hr.left + px * k - sx; stage.scrollTop += hr.top + py * k - sy;
}
function zoomBy(f) {
  const stage = $("#stage"), sr = stage.getBoundingClientRect(), hr = $("#chartHost").getBoundingClientRect(), k = chartScale();
  const sx = sr.left + stage.clientWidth / 2, sy = sr.top + stage.clientHeight / 2;
  setViewZoom(viewZoom * f, (sx - hr.left) / k, (sy - hr.top) / k, sx, sy);
}
// a box (screen px) to fill the stage with
function zoomToBox(r) {
  const stage = $("#stage"), sr = stage.getBoundingClientRect(), hr = $("#chartHost").getBoundingClientRect(), k = chartScale();
  const bx = (r.left - hr.left) / k, by = (r.top - hr.top) / k, bw = r.width / k, bh = r.height / k;
  const fitK = k / viewZoom, want = Math.min((stage.clientWidth - 56) / bw, (stage.clientHeight - 56) / bh);
  setViewZoom(want / fitK, bx + bw / 2, by + bh / 2, sr.left + stage.clientWidth / 2, sr.top + stage.clientHeight / 2);
}
// the number axes the chart registered (not names, not dates): each one's direction and its from / to settings
function zoomableAxes() {
  const out = [];
  for (const [key, ax] of Object.entries((inst && inst.axes) || {})) {
    const sc = ax.scale, K = k => ax.keys ? ax.keys[k] : key + k;
    if (!sc || !sc.invert || sc.bandwidth || !ax.dir || !K("Min") || !K("Max")) continue;
    if (sc.domain().some(v => v instanceof Date)) continue;
    out.push({ key, ax, sc, K });
  }
  return out;
}
function zoomAxesToBox(r) {
  const svg = $("#chartHost .fl-plot > svg"), axes = zoomableAxes();
  if (!svg || !axes.length) { toast("This chart has no number axes to set. Zoom in on an area instead."); return; }
  const m = svg.getScreenCTM().inverse(), at = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(m); };
  const a = at(r.left, r.top), b = at(r.right, r.bottom), nice = v => String(+(+v).toPrecision(4));
  const patch = {};
  for (const { ax, sc, K } of axes) {
    const v = ax.dir === "x" ? [sc.invert(a.x), sc.invert(b.x)] : [sc.invert(b.y), sc.invert(a.y)];
    if (!v.every(Number.isFinite)) continue;
    patch[K("Min")] = nice(Math.min(...v)); patch[K("Max")] = nice(Math.max(...v));
  }
  if (!Object.keys(patch).length) return;
  project.settings = { ...project.settings, ...patch };
  commit("axis-zoom", { settings: true });
  toast("The axes now run over that area. Zoom, then Axes back to automatic, undoes it (or Ctrl+Z).");
}
function axesAuto() {
  const patch = {};
  for (const { K } of zoomableAxes()) { patch[K("Min")] = ""; patch[K("Max")] = ""; }
  if (!Object.keys(patch).length) { toast("This chart has no number axes to set."); return; }
  project.settings = { ...project.settings, ...patch };
  commit("axis-auto", { settings: true });
}
// draw a box over the chart: "view" zooms in on it, "axes" sets the axes to it; a click (no box) zooms in 2x there
function startZoomBox(mode) {
  const wrap = $("#view-preview .stage-wrap"), stage = $("#stage");
  let layer = $("#zoomLayer");
  if (!layer) layer = el("div", { id: "zoomLayer", className: "zoom-layer" }, wrap);
  layer.hidden = false; layer.textContent = "";
  layer.style.top = stage.offsetTop + "px";
  el("div", { className: "zoom-hint", textContent: mode === "axes" ? "Drag a box over the part of the chart the axes should show. Esc cancels." : "Drag a box over the part to zoom in on, or click a spot. Esc cancels." }, layer);
  const box = el("div", { className: "zoom-box" }, layer);
  let start = null;
  const end = () => { layer.hidden = true; removeEventListener("keydown", esc, true); };
  const esc = e => { if (e.key === "Escape") { e.preventDefault(); end(); } };
  addEventListener("keydown", esc, true);
  layer.onpointerdown = e => { start = [e.clientX, e.clientY]; layer.setPointerCapture(e.pointerId); };
  layer.onpointermove = e => {
    if (!start) return;
    const lr = layer.getBoundingClientRect(), x0 = Math.min(start[0], e.clientX), y0 = Math.min(start[1], e.clientY);
    Object.assign(box.style, { display: "block", left: x0 - lr.left + "px", top: y0 - lr.top + "px", width: Math.abs(e.clientX - start[0]) + "px", height: Math.abs(e.clientY - start[1]) + "px" });
  };
  layer.onpointerup = e => {
    if (!start) return;
    const r = new DOMRect(Math.min(start[0], e.clientX), Math.min(start[1], e.clientY), Math.abs(e.clientX - start[0]), Math.abs(e.clientY - start[1]));
    const m = mode; end();
    if (r.width < 8 || r.height < 8) {
      if (m === "view") { const hr = $("#chartHost").getBoundingClientRect(), k = chartScale(); setViewZoom(viewZoom * 2, (r.left - hr.left) / k, (r.top - hr.top) / k, r.left, r.top); }
      return;
    }
    if (m === "axes") zoomAxesToBox(r); else zoomToBox(r);
  };
}
new ResizeObserver(() => fitStage()).observe($("#stage"));
new ResizeObserver(() => fitStage()).observe($("#chartHost"));

function renderSizeSeg() {
  const seg = $("#sizeSeg"); seg.textContent = "";
  for (const [key, label, fr] of SIZES) {
    const b = el("button", { type: "button", textContent: label, title: fr ? (fr[1] ? `${fr[0]} × ${fr[1]} px (export size)` : `${fr[0]} px wide`) : "Fit the available space" }, seg);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String((project.size || "responsive") === key));
    b.onclick = () => { project.size = key; viewZoom = 1; zoomBaseW = 0; $$("button", seg).forEach(x => x.setAttribute("aria-checked", String(x === b))); commit("size"); };
  }
}

// ------------------------------------------------------------------ settings panel (generated from the template's schema)
const openSections = new Set(["Title and footer"]);
let fieldRefs = [];
// ---- a pane's sections under a few tabs: one tab's sections on show at a time, so a pane is a screenful instead of a
// long scroll. cfg = { id (the pane, to remember its tab), order: [tab names], of: section title -> tab name }.
// Called again whenever the pane is drawn or its sections come and go; a search shows every tab's matches at once
const paneTab = {}, paneHelp = {};
function paneTabs(panel, cfg) {
  if (!panel) return;
  // a section's opening or closing paragraph of explanation waits, with every setting's help line, behind the "?"
  for (const b of panel.querySelectorAll(":scope > details.sec > .sec-body, :scope > .pic-panel > details.sec > .sec-body"))
    for (const n of [b.firstElementChild, b.lastElementChild]) if (n && n.matches("p.tipline")) n.classList.add("help");
  // (a picture chart's own sections sit together in a box of their own, .pic-panel)
  const secs = [...panel.querySelectorAll(":scope > details.sec, :scope > .pic-panel > details.sec")];
  const old = panel.querySelector(":scope > .pane-tabs"); if (old) old.remove();
  const title = d => d.dataset.sec || (d.querySelector(":scope > summary") || {}).textContent || "";
  const tabOf = d => cfg.of(title(d).trim()) || cfg.order[0];
  const live = d => !d.hidden && !d.classList.contains("no-match");
  const tabs = cfg.order.filter(t => secs.some(d => live(d) && tabOf(d) === t));
  for (const d of secs) d.classList.remove("tab-off", "tab-solo");
  panel.classList.toggle("tabbed", tabs.length > 1);
  panel.classList.toggle("show-help", tabs.length < 2 || !!paneHelp[cfg.id]);
  if (tabs.length < 2) return;
  const cur = tabs.includes(paneTab[cfg.id]) ? paneTab[cfg.id] : tabs[0];
  const row = el("div", { className: "pane-tabs" }); row.setAttribute("role", "tablist");
  (secs[0].parentNode === panel ? secs[0] : secs[0].parentNode).before(row);
  for (const t of tabs) {
    const b = el("button", { type: "button", textContent: t }, row);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(t === cur));
    b.onclick = () => { paneTab[cfg.id] = t; paneTabs(panel, cfg); panel.scrollTop = 0; };
  }
  if (panel.querySelector("details.sec .help")) {
    const q = el("button", { type: "button", className: "help-toggle", textContent: "?", title: paneHelp[cfg.id] ? "Hide the explanations" : "Show what each setting does" }, row);
    q.setAttribute("aria-pressed", String(!!paneHelp[cfg.id]));
    q.onclick = () => { paneHelp[cfg.id] = !paneHelp[cfg.id]; paneTabs(panel, cfg); };
  }
  const mine = secs.filter(d => tabOf(d) === cur);
  for (const d of secs) d.classList.toggle("tab-off", !mine.includes(d));
  // a tab with one section is just that section, open, without its heading; with several, the first starts open
  const shown = mine.filter(live);
  if (shown.length === 1) { shown[0].classList.add("tab-solo"); if (!panel.classList.contains("searching")) shown[0].open = true; }
  else if (shown.length && !shown.some(d => d.open) && !panel.classList.contains("searching")) shown[0].open = true;
}
// the Preview's tabs: the chart's own settings, its words, its axes, its colours, its look
const PREVIEW_TAB = { "Arrangement": "Chart", "Title and footer": "Text", "Fonts": "Text", "Number format": "Text", "Legend and popups": "Text", "Labels and key": "Text", "Key below the picture": "Text", "Text": "Text", "Text inside": "Text",
  "Axes": "Axes", "Axis up the side": "Axes", "Axis along the bottom": "Axes", "Axes: how they look": "Axes", "Colours": "Colours", "Picture colours": "Colours", "Colour": "Colours", "Look and size": "Look" };
const PREVIEW_TABS = { id: "preview", order: ["Chart", "Text", "Axes", "Colours", "Look"], of: t => PREVIEW_TAB[t] || "Chart" };
const previewTabs = () => paneTabs($("#settingsPanel"), PREVIEW_TABS);
function renderSettings() {
  const panel = $("#settingsPanel");
  const scroll = panel.scrollTop;
  panel.textContent = "";
  fieldRefs = [];
  const s = { ...FL.defaults(project.template), ...project.settings };
  const top = el("div", { className: "settings-top" }, panel);
  el("div", { className: "notice info", id: "warnBox", hidden: true }, top);
  const moved = el("div", { className: "notice info moved", id: "movedBox", hidden: true }, top);
  el("span", null, moved);
  const reset = el("button", { type: "button", className: "linkish", textContent: "Put them back" }, moved);
  // labels dragged, and parts moved in Free layout, all go back; their colours, names and hides stay
  reset.onclick = () => {
    const tidy = FL.schema(project.template).flatMap(sec => sec.items).find(it => it.key === "parts");
    project.settings = { ...project.settings, labelOffsets: {}, ...(tidy ? { parts: tidy.value(project.settings) } : {}) };
    commit(null, { settings: true });
  };
  searchBox(panel, top, settingsQuery, q => { settingsQuery = q; });
  const first = (FL.panelGroups(project.template)[0] || {}).name;
  buildGroups(panel, project.template, name => { const o = openSections.has(name) || name === first; if (o) openSections.add(name); return o; },
    (name, open) => open ? openSections.add(name) : openSections.delete(name), it => field(it, s));
  foldExtras(panel, s);
  for (const det of panel.querySelectorAll(":scope > details.sec[data-picture]")) det.replaceWith(pictureSection(projectTarget));
  pictureColours(panel, projectTarget);
  panel.scrollTop = scroll;
  updateSettingsVisibility();
  renderColorList();
  if (settingsQuery) filterSettings(panel, settingsQuery);
  previewTabs();
}
// an axis's seldom-used settings (what its numbers are, ticks of your own, your own words for them) sit folded under
// one line, open when any of them is in use or was opened before
const moreOpen = new Set();
function foldExtras(panel, s) {
  for (const box of panel.querySelectorAll(".sec-body, .sec-body > .sub")) {
    const fs = [...box.querySelectorAll(":scope > .field")].filter(f => /(Units|TicksAt|Labels)$/.test(f.dataset.key || ""));
    if (fs.length < 2) continue;
    const id = fs[0].dataset.key, m = el("details", { className: "more" });
    const all = box.querySelectorAll(":scope > .field"); all[all.length - 1].after(m);
    el("summary", { textContent: "Units, and ticks of your own" }, m);
    for (const f of fs) m.appendChild(f);
    m.open = moreOpen.has(id) || fs.some(f => { const v = s[f.dataset.key]; return v != null && v !== "" && v !== "auto"; });
    m.addEventListener("toggle", () => { if (m.dataset.wasOpen == null) m.open ? moreOpen.add(id) : moreOpen.delete(id); });
  }
}
let settingsQuery = "";
// typing filters every field by its label, help, key and choices; empty shows the panel as it was
function searchBox(panel, parent, initial, remember) {
  const wrap = el("div", { className: "set-search" }, parent);
  const inp = el("input", { type: "search", placeholder: "Find a setting (axis, colour, legend, decimals…)", value: initial || "", spellcheck: false }, wrap);
  inp.setAttribute("aria-label", "Find a setting");
  inp.addEventListener("input", () => { remember(inp.value); filterSettings(panel, inp.value); });
  inp.addEventListener("keydown", e => { if (e.key === "Escape") { inp.value = ""; remember(""); filterSettings(panel, ""); } });
  return inp;
}
function filterSettings(panel, q) {
  q = q.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  panel.classList.toggle("searching", !!words.length);
  let hits = 0;
  for (const det of panel.querySelectorAll("details.sec")) {
    let any = false;
    for (const f of det.querySelectorAll(".sec-body > .field, .sec-body > .sub > .field, .sec-body details.more > .field")) {
      const sub = f.closest(".sub") ? f.closest(".sub").dataset.name || "" : "";
      const ok = !words.length || words.every(w => (f.dataset.search || "").includes(w) || det.dataset.name.includes(w) || sub.includes(w));
      f.classList.toggle("no-match", !ok);
      if (ok && !f.hidden) any = true;
    }
    det.classList.toggle("no-match", !!words.length && !any);
    if (words.length) { if (det.dataset.wasOpen == null) det.dataset.wasOpen = det.open ? "1" : ""; det.open = any; }
    else if (det.dataset.wasOpen != null) { det.open = det.dataset.wasOpen === "1"; delete det.dataset.wasOpen; }
    if (any) hits++;
  }
  // a folded group opens for a match, and goes back as it was after
  for (const m of panel.querySelectorAll("details.more")) {
    if (words.length) { if (m.dataset.wasOpen == null) m.dataset.wasOpen = m.open ? "1" : ""; m.open = [...m.querySelectorAll(":scope > .field")].some(f => !f.hidden && !f.classList.contains("no-match")); }
    else if (m.dataset.wasOpen != null) { const o = m.dataset.wasOpen === "1"; m.open = o; setTimeout(() => { delete m.dataset.wasOpen; }, 0); }
  }
  hideEmptySubs(panel);
  let none = panel.querySelector(".set-none");
  if (words.length && !hits) { if (!none) none = el("p", { className: "tipline set-none", textContent: "No setting matches. Try another word." }, panel); }
  else if (none) none.remove();
  if (panel.id === "settingsPanel") previewTabs();
}
function setSetting(key, value, coalesce) {
  project.settings = { ...project.settings, [key]: value };
  commit(coalesce ? "set:" + key : null);
}
// what a settings panel edits: the project's chart here; the Playground passes its own for a chart on its canvas
const projectTarget = {
  get template() { return project.template; },
  get settings() { return project.settings; },
  get bindings() { return project.bindings; },
  get data() { return project.data; },
  set(key, value, coalesce) { setSetting(key, value, coalesce); },
  replace(next) { project.settings = next; commit(null, { settings: true }); },
  get inst() { return inst; },
};
// the panel's groups (FL.panelGroups), one fold each, with small headings inside (X axis, Y axis...); touches and
// motion are the Canvas's, so a group or heading with nothing else goes
function buildGroups(container, tplKey, isOpen, onToggle, makeField) {
  const onCanvas = new Set(FL.canvasItems(tplKey).map(it => it.key));
  for (const grp of FL.panelGroups(tplKey)) {
    const subs = grp.subs.map(sub => ({ ...sub, items: sub.items.filter(it => !onCanvas.has(it.key)) })).filter(sub => grp.picture || sub.items.length);
    if (!subs.length) continue;
    const det = el("details", { className: "sec" }, container);
    det.dataset.name = grp.name.toLowerCase();
    if (grp.picture) det.dataset.picture = "1";
    det.open = isOpen(grp.name);
    det.addEventListener("toggle", () => onToggle(grp.name, det.open));
    el("summary", { textContent: grp.name }, det);
    const body = el("div", { className: "sec-body" }, det);
    for (const sub of subs) {
      const box = sub.name ? el("div", { className: "sub" }, body) : body;
      if (sub.name) { box.dataset.name = sub.name.toLowerCase(); el("div", { className: "sub-head", textContent: sub.name }, box); }
      for (const it of sub.items) box.appendChild(makeField(plainLabel(it)));
    }
  }
}
// a heading whose settings are all hidden (they only apply to another choice) goes with them
function hideEmptySubs(root) {
  const live = f => !f.hidden && !f.classList.contains("no-match");
  for (const m of root.querySelectorAll("details.more")) m.hidden = ![...m.querySelectorAll(":scope > .field")].some(live);
  for (const sub of root.querySelectorAll(".sec-body > .sub")) sub.hidden = ![...sub.querySelectorAll(":scope > .field, :scope > details.more > .field")].some(live);
}
function field(it, s, T, refs) {
  T = T || projectTarget; refs = refs || fieldRefs;
  if (it.key === "colorOverrides" && T === projectTarget) return colorListField(it, s);
  const setSetting = (k, v, c) => { T.set(k, v, c); if (T.after) T.after(); };
  const project = { settings: T.settings }, inst = T.inst;
  const f = el("div", { className: "field" });
  const id = (T === projectTarget ? "f_" : T.idPrefix || "pf_") + it.key;
  const v = s[it.key];
  if (it.type === "colcheck") {
    // a tick for the chart's own details and one per column of its table, in the table's order
    el("div", { className: "lab", textContent: it.label }, f);
    const heads = ((T.data || [])[0] || []).map(h => String(h == null ? "" : h).trim()).filter(Boolean);
    const cur = Array.isArray(v) ? v : ["__own"], box = el("div", { className: "col-checks" }, f);
    for (const [k, l] of [["__own", "The chart's own details"], ...heads.map(h => [h, h])]) {
      const lab = el("label", {}, box), inp = el("input", { type: "checkbox", checked: cur.includes(k) }, lab);
      inp.dataset.col = k; lab.append(l);
      inp.onchange = () => setSetting(it.key, [...box.querySelectorAll("input:checked")].map(x => x.dataset.col));
    }
  } else if (it.type === "button") {
    // an action: sets the key to a fixed value (for example, clears hand-made changes)
    el("label", { textContent: it.label }, f);
    const bt = el("button", { type: "button", className: "btn small", textContent: it.text || it.label }, f);
    // the value can be worked out from the current settings (Tidy up keeps colours and names, drops the moves)
    bt.onclick = () => setSetting(it.key, typeof it.value === "function" ? it.value(T.settings || {}) : JSON.parse(JSON.stringify(it.value)));
  } else if (it.type === "toggle") {
    const lab = el("label", { className: "toggle", htmlFor: id }, f);
    lab.appendChild(document.createTextNode(it.label));
    const sw = el("span", { className: "switch" }, lab);
    const inp = el("input", { type: "checkbox", id, checked: !!v }, sw);
    el("span", null, sw);
    inp.onchange = () => setSetting(it.key, inp.checked);
  } else {
    const lab = el("label", { htmlFor: id, textContent: it.label }, f);
    let inp;
    if (it.type === "select") {
      inp = el("select", { id }, f);
      if (it.fontPick && FL.fontGroups) fontOptions(inp, it.options);
      else for (const [val, text] of it.options) el("option", { value: val, textContent: text }, inp);
      inp.value = String(v);
      inp.onchange = () => {
        // "My own boundaries" starts from the boundaries the map is using now, so there is something to edit
        if (it.key === "steps" && inp.value === "custom" && !String(project.settings.breaks || "").trim() && inst && inst.mapBreaks) {
          T.replace({ ...project.settings, steps: "custom", breaks: inst.mapBreaks.map(b => String(+b.toPrecision(4))).join("; ") });
          return;
        }
        // "Fixed interval" starts with a round interval that gives about five steps over the current range
        if (it.key === "steps" && inp.value === "interval" && !String(project.settings.stepEvery || "").trim() && inst && inst.mapDomain) {
          const [lo, hi] = inst.mapDomain;
          T.replace({ ...project.settings, steps: "interval", stepEvery: String(d3.tickStep(lo, hi, 5)) });
          return;
        }
        setSetting(it.key, inp.value);
      };
      if (it.key === "palette") el("div", { className: "pal-strip", id: "palStrip" }, f);
    } else if (it.type === "range") {
      const out = el("output", { textContent: v }, lab);
      inp = el("input", { type: "range", id, min: it.min, max: it.max, step: it.step, value: v }, f);
      inp.oninput = () => { out.textContent = inp.value; setSetting(it.key, +inp.value, true); };
    } else if (it.type === "color") {
      // simple colours to click, then any colour (the full picker) plus the hex code, all kept in step
      const sws = swatchRow(f, easyColours(inst), v, c => { pick.value = c; inp.value = c; setSetting(it.key, c, true); });
      const row = el("div", { className: "color-row" }, f);
      const pick = el("input", { type: "color", id, value: /^#[0-9a-f]{6}$/i.test(v || "") ? v : it.default, title: "Any colour" }, row);
      inp = el("input", { type: "text", value: v ?? it.default, spellcheck: false }, row);
      inp.setAttribute("aria-label", it.label + " hex code");
      pick.oninput = () => { inp.value = pick.value; sws.mark(pick.value); setSetting(it.key, pick.value, true); };
      inp.oninput = () => { if (/^#?[0-9a-f]{6}$/i.test(inp.value.trim())) { const h = "#" + inp.value.trim().replace("#", ""); pick.value = h; sws.mark(h); setSetting(it.key, h, true); } };
    } else if (it.type === "number") {
      inp = el("input", { type: "number", id, value: v, min: it.min ?? "" }, f);
      inp.oninput = () => setSetting(it.key, inp.value === "" ? it.default : +inp.value, true);
    } else if (it.type === "textarea") {
      inp = el("textarea", { id, value: v ?? "", placeholder: it.placeholder || "", rows: 2 }, f);
      inp.oninput = () => setSetting(it.key, inp.value, true);
    } else {
      inp = el("input", { type: "text", id, value: v ?? "", placeholder: it.placeholder || "", spellcheck: it.key === "title" || it.key === "subtitle" }, f);
      inp.oninput = () => setSetting(it.key, inp.value, true);
    }
  }
  if (it.help) el("div", { className: "help", textContent: it.help }, f);
  // a setting for a column that isn't picked yet (a filter's first button) waits until it is; a panel without
  // bindings (a canvas chart's own) shows it
  const picked = () => { const b = T.bindings; return !it.needs || !b || b[it.needs] != null; };
  if (it.show || it.needs) refs.push([f, s2 => picked() && (!it.show || it.show(s2))]);
  f.dataset.key = it.key;
  f.dataset.search = [it.label, it.fullLabel || "", it.key, it.help || "", ...(it.options || []).map(o => o[1])].join(" ").toLowerCase();
  return f;
}
// simple colours beside the full colour picker: the chart's palette, then white, grey and black
function easyColours(I) {
  const hex = c => { const d = d3.color(c || ""); return d ? d.formatHex() : null; };
  return [...new Set([...((I && I.pal) || []).slice(0, 10), "#ffffff", "#8a8984", "#1d1d1b"].map(hex).filter(Boolean))];
}
// a row of swatches; pick(colour) on a click; row.mark(colour) shows which is picked
function swatchRow(parent, colours, cur, pick) {
  const row = el("div", { className: "pg-swatches easy-sws" }, parent);
  const btns = colours.map(c => { const b = el("button", { type: "button", className: "pg-sw", title: c }, row); b.style.background = c; b.setAttribute("aria-label", c); b.onclick = e => { e.preventDefault(); row.mark(c); pick(c); }; return b; });
  row.mark = c => btns.forEach((b, i) => b.setAttribute("aria-pressed", String(colours[i] === String(c || "").toLowerCase())));
  row.mark(cur);
  return row;
}
// ---- the colour of each name the chart colours (its groups, series, slices…), picked right there; the same
// "Name: #colour" lines as typing them, which stay one click away
const COLOR_LIST_MAX = 16;
let colorListAll = false, colorListOpen = null;
function colorListField(it, s) {
  const f = el("div", { className: "field" });
  el("div", { className: "lab", textContent: "Colour of each name" }, f);
  el("div", { className: "col-list", id: "colorList" }, f);
  const more = el("details", { className: "col-typed" }, f);
  el("summary", { textContent: "Type colours instead" }, more);
  const ta = el("textarea", { value: s.colorOverrides || "", placeholder: it.placeholder, rows: 3 }, more);
  ta.oninput = () => setSetting("colorOverrides", ta.value, true);
  f.dataset.key = it.key;
  f.dataset.search = "colour of each name colour overrides pick colours type colours";
  return f;
}
const overrideKey = l => ((l.match(/^\s*(.+?)\s*[:=]\s*#?[0-9a-f]{3}/i) || [])[1] || "").toLowerCase();
function setNameColor(key, color, coalesce) {
  const name = key === "__single" ? "*" : key;
  const lines = String(project.settings.colorOverrides || "").split("\n").filter(l => l.trim() && overrideKey(l) !== name.toLowerCase());
  if (color) lines.push(`${name}: ${color}`);
  setSetting("colorOverrides", lines.join("\n"), coalesce);
}
function renderColorList() {
  const box = $("#colorList"); if (!box) return;
  const f = box.closest(".field"), ta = f.querySelector("textarea"), list = (inst && inst.colorList) || [];
  if (ta && document.activeElement !== ta) ta.value = project.settings.colorOverrides || "";
  const own = new Set(String(project.settings.colorOverrides || "").split("\n").map(overrideKey).filter(Boolean));
  const hex = c => { const d = d3.color(c || ""); return d ? d.formatHex() : "#888888"; };
  box.hidden = !list.length;
  f.querySelector(".lab").hidden = !list.length;
  // while a colour is being picked, only the others follow (rebuilding would close the picker)
  if (box.contains(document.activeElement)) {
    for (const inp of box.querySelectorAll("input[type=color]")) { const c = list.find(x => x.key === inp.dataset.key); if (c && inp !== document.activeElement) inp.value = hex(c.color); }
    return;
  }
  box.textContent = "";
  const shown = colorListAll ? list : list.slice(0, COLOR_LIST_MAX);
  const easy = easyColours(inst);
  for (const c of shown) {
    const row = el("div", { className: "col-row" }, box);
    // the square opens any colour (the full picker); the name opens simple colours under it
    const inp = el("input", { type: "color", value: hex(c.color), title: "Any colour for " + c.name }, row);
    inp.dataset.key = c.key;
    inp.oninput = () => setNameColor(c.key, inp.value, true);
    inp.onchange = () => { inp.blur(); renderColorList(); };
    const nm = el("button", { type: "button", className: "col-name", textContent: c.name + " ▾", title: "Simple colours for " + c.name }, row);
    nm.setAttribute("aria-expanded", String(colorListOpen === c.key));
    nm.onclick = () => { colorListOpen = colorListOpen === c.key ? null : c.key; renderColorList(); };
    if (own.has(c.key === "__single" ? "*" : c.key.toLowerCase())) {
      const x = el("button", { type: "button", className: "linkish", textContent: "Reset", title: "Back to the palette's colour" }, row);
      x.onclick = e => { e.preventDefault(); setNameColor(c.key, null); };
    }
    if (colorListOpen === c.key) swatchRow(box, easy, hex(c.color), col => { colorListOpen = null; setNameColor(c.key, col); });
  }
  if (list.length > COLOR_LIST_MAX) {
    const all = el("button", { type: "button", className: "linkish", textContent: colorListAll ? "Show fewer" : `Show all ${list.length}` }, box);
    all.onclick = () => { colorListAll = !colorListAll; renderColorList(); };
  }
}
// a picture from the Canvas: its settings are the Canvas's own panel (playground.js), drawn for the chart's picture.
// What differs from the picture made without them is kept in settings.pic, so the chart's palette, text size and
// number format still apply to everything not changed there
const PIC_KEEP_OUT = new Set(["id", "type", "x", "y", "w", "h", "at", "src", "focus", "colors", "fmt", "step", "anim", "dur"]);
// a picture's own colour settings (data art's colour column, a pictogram's one colour or one per row) open the
// chart's Colours group, so every colour choice sits in one place
function pictureColours(panel, T) {
  if (!FL.templates[T.template] || !FL.templates[T.template].picture) return;
  const body = panel.querySelector(':scope > details.sec[data-name="colours"] > .sec-body');
  if (body) body.prepend(pictureSection(T, { colour: true }));
}
function pictureSection(T, opts) {
  const host = el("div", { className: "pic-panel" + (opts && opts.colour ? " pic-colour" : "") }), SP = window.StudioPlayground;
  // the panel is first drawn as the page loads, before playground.js has: fill it in once it has
  if (!SP || !SP.picturePanel) {
    el("p", { className: "tipline", textContent: "Loading the picture's settings…" }, host);
    const fill = () => { if (host.isConnected && window.StudioPlayground && window.StudioPlayground.picturePanel) host.replaceWith(pictureSection(T, opts)); };
    if (document.readyState === "complete") setTimeout(fill, 0); else addEventListener("load", fill, { once: true });
    return host;
  }
  const draw = () => {
    host.textContent = "";
    const item = picCopy(T);
    SP.picturePanel(host, item, (path, rebuild) => { savePicture(T, item, path, !rebuild); if (rebuild) redrawPictures(); }, redrawPictures, opts);
  };
  host.__draw = draw;
  draw();
  return host;
}
// data art's key is known once the picture is drawn: when its lines differ from what the panel lists, the panel
// is drawn again (unless a field in it is being typed in)
let picKeySeen = null;
function picKeyChanged() {
  const k = JSON.stringify((inst && inst.picKey) || null); if (k === picKeySeen) return;
  picKeySeen = k;
  const a = document.activeElement; if (a && a.closest && a.closest(".pic-panel") && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  redrawPictures();
}
// the picture's panels on screen (the Colours group's part and the rest) are redrawn together, so they never disagree
function redrawPictures() { for (const h of document.querySelectorAll(".pic-panel")) if (h.__draw) h.__draw(); }
// a panel's copy of the picture, remembering how it looked when drawn: a save writes back only what was changed
// through this copy, key by key, so one copy can never undo a change made through another (or the axis box)
function picCopy(T) {
  const item = FL.pictureItem(pictureProject(T), T.inst);
  Object.defineProperty(item, "__seen", { value: JSON.parse(JSON.stringify(item)), writable: true, configurable: true });
  // what the drawn picture put in its key (data art), for the panel's list of key lines
  if (T.inst && T.inst.picKey) Object.defineProperty(item, "__key", { value: T.inst.picKey, configurable: true });
  return item;
}
// a picture chart as a project (its own chart, or a chart of the canvas worked on through T), with extra settings
function pictureProject(T, extra) {
  return T === projectTarget ? { ...project, settings: { ...project.settings, ...(extra || {}) } }
    : { template: T.template, data: T.data || project.data, bindings: T.bindings || project.bindings, settings: { ...T.settings, ...(extra || {}) }, playground: project.playground };
}
// what a picture's settings changed: everything that now differs from the picture made without them, into settings.pic
function savePicture(T, item, path, coalesce) {
  if (path === "at" && T.inst) T.inst.picStep = item.at;
  const plain = FL.pictureItem(pictureProject(T, { pic: {} }), T.inst), seen = item.__seen || {};
  const pic = { ...(((T.settings || {}).pic && typeof T.settings.pic === "object") ? T.settings.pic : {}) };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keys = new Set([...Object.keys(item), ...Object.keys(seen)].filter(k => !same(item[k], seen[k])));
  if (path != null) keys.add(String(path).split(".")[0]);
  for (const k of keys) {
    if (PIC_KEEP_OUT.has(k)) continue;
    if (item[k] === undefined || same(item[k], plain[k])) delete pic[k]; else pic[k] = JSON.parse(JSON.stringify(item[k]));
  }
  Object.defineProperty(item, "__seen", { value: JSON.parse(JSON.stringify(item)), writable: true, configurable: true });
  T.set("pic", pic, coalesce); if (T.after) T.after();
}
// a double-click on a picture's axis in the Preview (data art's axis along the bottom or up the side, or a title):
// its settings in a box beside the pointer, as on the canvas, saved as the panel saves them
function openPictureAxis(kind, ev) {
  const SP = window.StudioPlayground; if (!SP || !SP.artAxisPop) return;
  const T = projectTarget, item = picCopy(T);
  Object.defineProperty(item, "__panel", { configurable: true, value: { done: (path, rebuild) => { savePicture(T, item, path, !rebuild); if (rebuild) redrawPictures(); }, redraw: () => renderSettings() } });
  SP.artAxisPop(item, kind, ev);
}
// the "Signature:" before a setting's name is the Canvas's word; in the Preview the setting is just what it does
const plainLabel = it => /^Signature:/.test(it.label || "") ? { ...it, label: it.label.replace(/^Signature:\s*/, "").replace(/^./, c => c.toUpperCase()) } : it;
function updateSettingsVisibility() {
  const s = { ...FL.defaults(project.template), ...project.settings };
  for (const [f, show] of fieldRefs) f.hidden = !show(s);
  hideEmptySubs($("#settingsPanel"));
  previewTabs();
  // preview of the colours the chart will use, in order
  const strip = $("#palStrip");
  if (strip) {
    strip.textContent = "";
    for (const c of FL.paletteFor(s)) { const sw = el("span", { title: c }, strip); sw.style.background = c; }
  }
}
function warnings() {
  const box = $("#warnBox"); if (!box) return;
  const msgs = FL.check(project);
  if (inst && inst.overflow) msgs.push(`${inst.overflow} group${inst.overflow > 1 ? "s are" : " is"} beyond the palette and drawn grey. Pick the Extended palette, click a mark in the preview to colour it, or use fewer groups.`);
  box.hidden = !msgs.length;
  box.className = "notice";
  box.textContent = msgs.join(" ");
  renderMsgs(msgs);
  const mv = $("#movedBox");
  const n = Object.keys(project.settings.labelOffsets || {}).length;
  const m = Object.values(project.settings.parts || {}).filter(o => o && (o.dx || o.dy)).length;
  if (mv) { mv.hidden = !n && !m; mv.firstChild.textContent = m ? `${n + m} part${n + m > 1 ? "s" : ""} moved by hand. ` : `${n} label${n > 1 ? "s" : ""} moved by hand. Double-click one to reset it, or `; }
}

// ------------------------------------------------------------------ column bindings (data view, right panel)
function bindingClass(col) {
  if (!onMain()) return null;
  const tpl = FL.templates[project.template];
  for (let k = 0; k < tpl.bindings.length; k++) {
    const v = project.bindings[tpl.bindings[k].key];
    if (Array.isArray(v) ? v.includes(col) : v === col) return { cls: BIND_CLASSES[k % 6], label: tpl.bindings[k].label.replace(/\s*\(.*\)$/, "") };
  }
  return null;
}
function renderBindings() {
  const panel = $("#bindingsPanel");
  panel.textContent = "";
  if (!onMain()) { renderSheetPanel(panel); livePreviewBox(panel); return; }
  const tpl = FL.templates[project.template];
  const headers = (project.data[0] || []).map((h, i) => `${FL.colName(i)}: ${String(h ?? "").trim() || "untitled"}`);
  const head = el("div", { className: "bind-head" }, panel);
  el("h3", { textContent: "Select columns to visualise" }, head);
  el("p", { textContent: `${tpl.name} · the first row of the sheet holds the column names.` }, head);
  tpl.bindings.forEach((bd, k) => {
    const box = el("div", { className: "bind" }, panel);
    const lab = el("div", { className: "bind-label" }, box);
    el("span", { className: `dot` }, lab).style.background = `var(--${BIND_CLASSES[k % 6]}i)`;
    lab.appendChild(document.createTextNode(bd.label));
    if (bd.optional) el("span", { className: "opt", textContent: "optional" }, lab);
    const cur = project.bindings[bd.key];
    if (bd.type === "column") {
      const sel = el("select", null, box);
      sel.setAttribute("aria-label", bd.label);
      if (bd.optional) el("option", { value: "", textContent: "— none —" }, sel);
      headers.forEach((h, i) => el("option", { value: i, textContent: h }, sel));
      sel.value = cur == null ? "" : String(cur);
      sel.onchange = () => { project.bindings = { ...project.bindings, [bd.key]: sel.value === "" ? null : +sel.value }; commit(null, { gridHeads: true }); };
    } else {
      columnsDropdown(box, { id: "data|" + bd.key, cur: project.bindings[bd.key], data: project.data, prefer: bd.prefer, tint: k, ordered: bd.ordered,
        set: next => { project.bindings = { ...project.bindings, [bd.key]: next }; commit(null, { bindings: true, gridHeads: true }); } });
      const tools = el("div", { className: "chip-tools" }, box);
      const allNum = el("button", { type: "button", textContent: bd.prefer === "number" ? "All number columns" : "All text columns" }, tools);
      allNum.onclick = () => {
        const body = project.data.slice(1);
        const want = bd.prefer === "number" ? t => t === "number" : t => t === "text" || t === "date" || t === "year";
        const used = new Set(); tpl.bindings.forEach(o => { if (o.key !== bd.key) { const v = project.bindings[o.key]; (Array.isArray(v) ? v : [v]).forEach(x => x != null && used.add(x)); } });
        const cols = headers.map((_, i) => i).filter(i => !used.has(i) && want(FL.columnType(body.map(r => r[i]))));
        project.bindings = { ...project.bindings, [bd.key]: cols };
        commit(null, { bindings: true, gridHeads: true });
      };
      const none = el("button", { type: "button", textContent: "Clear" }, tools);
      none.onclick = () => { project.bindings = { ...project.bindings, [bd.key]: [] }; commit(null, { bindings: true, gridHeads: true }); };
    }
    if (bd.help) el("div", { className: "help", textContent: bd.help }, box);
  });
  rowsControl(panel, { id: "data", data: project.data, bindings: project.bindings, template: project.template, settings: project.settings,
    set: patch => { project.settings = { ...project.settings, ...patch }; commit(null, { bindings: true }); } });
  el("div", { className: "msgs", id: "bindMsgs" }, panel);
  warnings();
  const users = window.StudioPlayground ? window.StudioPlayground.usersOf("main") : 0;
  if (users) el("p", { className: "tipline bind-users", textContent: `This sheet also feeds ${users} picture${users > 1 ? "s" : ""} on the Canvas.` }, panel);
  livePreviewBox(panel);
}
// a list that drops down under its button and stays open while things are ticked; a click anywhere else closes it.
// Shift-click ticks (or unticks) everything from the one clicked last to this one. Long lists get a search box.
// o: { id (unique per list), items [{ v, text, tag, faint }], cur (ticked v's), empty (button text), tint, set(next),
// ordered (the order of ticking counts, as for a sankey's stages: numbered, and kept in that order) }
let openPick = null;            // { id, scroll, q }: which list is open, so it stays open when its panel redraws
const pickAnchor = {};          // the item clicked last in each list, where a shift-click range starts
function pickList(parent, o) {
  const set = new Set(o.cur || []), items = o.items, order = (o.cur || []).filter(v => items.some(it => it.v === v));
  const wrap = el("div", { className: "mpick" }, parent);
  const btn = el("button", { type: "button", className: "mpick-btn" }, wrap);
  btn.setAttribute("aria-haspopup", "listbox");
  const tags = el("span", { className: "mpick-tags" }, btn);
  const on = o.ordered ? order.map(v => items.find(it => it.v === v)) : items.filter(it => set.has(it.v));
  if (!on.length) el("span", { className: "muted", textContent: o.empty }, tags);
  for (const it of on.slice(0, 40)) {
    const t = el("span", { className: "mpick-tag" }, tags);
    if (o.ordered) el("i", { className: "mpick-n", textContent: order.indexOf(it.v) + 1 }, t);
    if (o.tint != null) { t.style.background = `var(--${BIND_CLASSES[o.tint % 6]})`; t.style.color = `var(--${BIND_CLASSES[o.tint % 6]}i)`; }
    if (it.tag) el("b", { textContent: it.tag }, t);
    t.appendChild(document.createTextNode(it.text));
  }
  if (on.length > 40) el("span", { className: "muted", textContent: `and ${on.length - 40} more` }, tags);
  el("span", { className: "mpick-caret", textContent: "\u25be" }, btn);
  const list = el("div", { className: "mpick-list", role: "listbox" }, wrap);
  list.setAttribute("aria-multiselectable", "true");
  const isOpen = openPick && openPick.id === o.id;
  list.hidden = !isOpen;
  btn.setAttribute("aria-expanded", String(!list.hidden));
  btn.onclick = () => {
    const open = list.hidden;
    closePicks();
    if (open) { openPick = { id: o.id, scroll: 0, q: "" }; list.hidden = false; btn.setAttribute("aria-expanded", "true"); if (q) q.focus(); }
  };
  let q = null;
  const rows = [];
  if (items.length > 12) {
    q = el("input", { type: "search", className: "mpick-q", placeholder: "Search", value: isOpen ? openPick.q || "" : "" }, list);
    q.oninput = () => { if (openPick) openPick.q = q.value; filter(); };
  }
  items.forEach((it, i) => {
    const row = el("div", { className: "mpick-row" + (it.faint ? " other" : ""), role: "option" }, list);
    row.setAttribute("aria-selected", String(set.has(it.v)));
    el("input", { type: "checkbox", checked: set.has(it.v), tabIndex: -1 }, row);
    if (o.ordered && set.has(it.v)) el("i", { className: "mpick-n", textContent: order.indexOf(it.v) + 1 }, row);
    if (it.tag) el("b", { textContent: it.tag }, row);
    el("span", { textContent: it.text }, row);
    row.onmousedown = ev => { if (ev.shiftKey) ev.preventDefault(); };   // no text selection on shift-click
    row.onclick = ev => {
      const next = new Set(set), turnOn = !next.has(it.v), a = pickAnchor[o.id];
      // a range covers the items showing (a search hides the rest)
      const shown = rows.filter(r => !r.row.hidden).map(r => r.i);
      const ia = a != null ? shown.indexOf(a) : -1, ib = shown.indexOf(i);
      const range = ev.shiftKey && ia >= 0 ? shown.slice(Math.min(ia, ib), Math.max(ia, ib) + 1) : [i];
      for (const j of range) turnOn ? next.add(items[j].v) : next.delete(items[j].v);
      pickAnchor[o.id] = i;
      openPick = { id: o.id, scroll: list.scrollTop, q: q ? q.value : "" };
      // in order of ticking: what stays keeps its place, what is new goes at the end
      if (o.ordered) o.set([...order.filter(v => next.has(v)), ...range.map(j => items[j].v).filter(v => next.has(v) && !set.has(v))]);
      else o.set(items.filter(x => next.has(x.v)).map(x => x.v));
    };
    rows.push({ row, i, text: (it.tag ? it.tag + " " : "") + it.text });
  });
  const filter = () => { const w = (q && q.value || "").trim().toLowerCase(); for (const r of rows) r.row.hidden = !!w && !r.text.toLowerCase().includes(w); };
  if (q) filter();
  if (!list.hidden) list.scrollTop = openPick.scroll;
}
// the columns of a sheet as a pickList (o.cur: column indexes; columns of the other kind shown fainter)
function columnsDropdown(parent, o) {
  const body = o.data.slice(1);
  const fits = i => { const t = FL.columnType(body.map(r => r[i])); return o.prefer === "number" ? t === "number" : t !== "number"; };
  const items = (o.data[0] || []).map((h, i) => ({ v: i, tag: FL.colName(i), text: String(h ?? "").trim() || "untitled", faint: !fits(i) }));
  pickList(parent, { ...o, items, cur: (Array.isArray(o.cur) ? o.cur : []).filter(i => i < items.length), empty: o.ordered ? "Choose columns, in order" : "Choose columns" });
}
// which rows the chart shows: all, the largest N names, or names picked by hand (FL's pickRows draws them).
// o: { id, data, bindings, template, settings, set(patch) }
function rowsControl(parent, o) {
  const st = o.settings || {}, mode = st.rowsMode || "all", headers = (o.data[0] || []).map(h => String(h ?? "").trim());
  const body = o.data.slice(1).filter(r => r && r.some(c => String(c ?? "").trim() !== ""));
  const tpl = FL.templates[o.template], b = {};
  for (const bd of tpl.bindings) b[bd.key] = o.bindings[bd.key] ?? null;
  const by = FL.rowsNameCol(headers, b, st), names = [...new Set(body.map(r => String(r[by] ?? "").trim()).filter(Boolean))];
  const box = el("div", { className: (o.field ? "field" : "bind") + " rows-pick" }, parent);
  el(o.field ? "label" : "div", { className: o.field ? "" : "bind-label", textContent: "Rows" }, box);
  const sel = el("select", null, box);
  sel.setAttribute("aria-label", "Rows to show");
  for (const [k, t] of [["all", `All rows (${body.length})`], ["top", "Only the largest…"], ["pick", "Only the ones I pick…"]]) el("option", { value: k, textContent: t }, sel);
  sel.value = mode;
  sel.onchange = () => o.set({ rowsMode: sel.value, rowsTop: st.rowsTop || 10 });
  if (mode === "all") return;
  // the names: from the chart's own name column unless another is picked
  const nw = el("label", { className: "rows-by" }, box);
  nw.appendChild(document.createTextNode("Names from "));
  const bs = el("select", null, nw);
  el("option", { value: "", textContent: `${FL.colName(FL.rowsNameCol(headers, b, {}))}: ${headers[FL.rowsNameCol(headers, b, {})] || "untitled"} (the chart's names)` }, bs);
  headers.forEach((h, i) => el("option", { value: h, textContent: `${FL.colName(i)}: ${h || "untitled"}` }, bs));
  bs.value = st.rowsBy && headers.includes(st.rowsBy) ? st.rowsBy : "";
  bs.onchange = () => o.set({ rowsBy: bs.value, rowsPick: [] });
  if (mode === "top") {
    const tw = el("label", { className: "rows-by" }, box);
    tw.appendChild(document.createTextNode("How many "));
    const n = el("input", { type: "number", min: 1, step: 1, value: st.rowsTop || 10 }, tw);
    n.onchange = () => { const v = Math.max(1, Math.floor(+n.value) || 1); o.set({ rowsTop: v }); };
    const vc = FL.rowsValueCol(b);
    el("div", { className: "help", textContent: vc == null ? "Pick the chart's value column first: it ranks the rows." :
      `Ranked by ${headers[vc] || FL.colName(vc)}, largest first, out of ${names.length} names. Rows with the same name are added up and kept together.` }, box);
    return;
  }
  pickList(box, { id: o.id + "|rows", items: names.map(n => ({ v: n, text: n })), cur: (st.rowsPick || []).filter(n => names.includes(n)),
    empty: "Choose the rows to show", set: next => o.set({ rowsPick: next }) });
  el("div", { className: "help", textContent: (st.rowsPick || []).length ? `${(st.rowsPick || []).filter(n => names.includes(n)).length} of ${names.length} names shown. Rows with the same name come together.`
    : `Nothing picked yet, so all ${names.length} names are shown.` }, box);
}
function closePicks() {
  openPick = null;
  document.querySelectorAll(".mpick-list").forEach(l => { l.hidden = true; });
  document.querySelectorAll(".mpick-btn").forEach(b => b.setAttribute("aria-expanded", "false"));
}
document.addEventListener("pointerdown", ev => { if (openPick && !ev.target.closest(".mpick")) closePicks(); }, true);
document.addEventListener("keydown", ev => { if (openPick && ev.key === "Escape") closePicks(); });

// the right panel for a sheet that isn't the main one: what it is and what uses it
function renderSheetPanel(panel) {
  const t = sheetObj();
  const head = el("div", { className: "bind-head" }, panel);
  el("h3", { textContent: t.name }, head);
  el("p", { textContent: t.title || "A sheet for pictures and charts on the Canvas. The chart in Preview uses the ★ main sheet." }, head);
  if (t.note) el("p", { className: "tipline", textContent: t.note }, head);
  if (t.source) el("p", { className: "tipline", textContent: "From " + t.source }, head);
  // the column pickers belong to the main sheet; say so where people look for them
  const chart = el("div", { className: "notice" }, panel);
  chart.textContent = `Columns for the ${FL.templates[project.template].name.toLowerCase()} are picked on the ★ main sheet. To chart this sheet, make it the main sheet.`;
  const go = el("div", { className: "bind" }, panel);
  const mk = el("button", { type: "button", className: "btn small primary", textContent: "Use this sheet for the chart" }, go);
  mk.onclick = () => { const b = [...document.querySelectorAll("#sheetTabs .sheet-act")].find(x => x.textContent === "Use for the chart"); if (b) b.click(); };
  const back = el("button", { type: "button", className: "btn small", textContent: `Go to ★ ${mainName()}` }, go);
  back.onclick = () => setActiveSheet("main");
  const box = el("div", { className: "bind" }, panel);
  el("div", { className: "bind-label", textContent: "Used by" }, box);
  const list = window.StudioPlayground ? window.StudioPlayground.usersList(t.id) : [];
  if (!list.length) el("div", { className: "help", textContent: "Nothing yet." }, box);
  for (const u of list) { const b = el("button", { type: "button", className: "chip", textContent: u.name, title: "Show it on the Canvas" }, el("div", { className: "chips" }, box)); b.onclick = () => { setView("canvas"); window.StudioPlayground.select([u.id]); }; }
  const acts = el("div", { className: "bind" }, panel);
  const pic = el("button", { type: "button", className: "btn small", textContent: "Make a picture from this sheet" }, acts);
  pic.onclick = () => { setView("canvas"); window.StudioPlayground.addFromSheet(t.id); };
}
// a small live copy of the chart (and of the Playground canvas) under the column pickers, so editing data shows its effect
let liveT = null, liveInst = null;
function livePreviewBox(panel) {
  const box = el("div", { className: "live" }, panel);
  const h = el("div", { className: "live-head" }, box);
  el("b", { textContent: "Live preview" }, h);
  el("span", { className: "muted", textContent: "updates as you edit" }, h);
  const c = el("button", { type: "button", className: "live-card", id: "liveChart", title: "Open the chart in Preview" }, box);
  c.onclick = () => setView("preview");
  if (window.StudioPlayground && window.StudioPlayground.hasItems()) {
    const p = el("button", { type: "button", className: "live-card", id: "livePg", title: "Open the Canvas" }, box);
    p.onclick = () => setView("canvas");
  }
  scheduleLive();
}
function scheduleLive() {
  clearTimeout(liveT);
  liveT = setTimeout(drawLive, 180);
}
function drawLive() {
  const c = $("#liveChart"); if (!c || view !== "data") return;
  const W = 640, k = (c.clientWidth || 290) / W;
  if (liveInst && liveInst.destroy) liveInst.destroy();
  c.textContent = "";
  const inner = el("div", { className: "live-inner" }, c);
  inner.style.width = W + "px"; inner.style.transform = `scale(${k})`;
  const p = clone(project); delete p.playground;
  p.settings = { ...(p.settings || {}), animDuration: 0 };
  try { liveInst = FL.mount(inner, p, { static: true, still: true }); } catch (e) { inner.textContent = "The chart can't be drawn from this sheet yet."; }
  requestAnimationFrame(() => { c.style.height = Math.ceil(inner.offsetHeight * k) + "px"; });
  el("span", { className: "live-tag", textContent: FL.templates[project.template].name }, c);
  const pg = $("#livePg");
  if (pg && window.StudioPlayground) { pg.textContent = ""; window.StudioPlayground.thumb(pg); el("span", { className: "live-tag", textContent: "Canvas" }, pg); }
}
function renderMsgs(msgs) {
  const box = $("#bindMsgs"); if (!box) return;
  box.textContent = "";
  for (const m of msgs) el("div", { className: "notice", textContent: m }, box);
}

// ------------------------------------------------------------------ sheets
// project.data is the main sheet: it feeds the chart. project.tables holds more sheets ({ id, name, data, title, source }),
// used by Playground pictures (which can also use the main sheet). The grid edits whichever sheet is active.
let activeSheet = null;
const extraSheets = () => project.tables || (project.tables = []);
const sheetObj = () => (activeSheet && extraSheets().find(t => t.id === activeSheet)) || null;
const gd = () => { const t = sheetObj(); return t ? t.data : project.data; };
const sd = v => { const t = sheetObj(); if (t) t.data = v; else project.data = v; };
const onMain = () => !sheetObj();
const mainName = () => project.sheetName || "Main sheet";
function sheetsList() { return [{ id: "main", name: mainName(), data: project.data, main: true, title: project.settings && project.settings.title }, ...extraSheets()]; }
function setActiveSheet(id) {
  activeSheet = id && id !== "main" && extraSheets().some(t => t.id === id) ? id : null;
  grid.sel = { r: 0, c: 0, r2: 0, c2: 0 };
  grid.render(); renderBindings(); renderSheetTabs(); renderLinkBanner();
}
function addSheet(name, rows, meta) {
  const names = new Set(sheetsList().map(t => t.name));
  let n = String(name || "Sheet").slice(0, 40), k = 2; const base = n;
  while (names.has(n)) n = `${base} ${k++}`;
  const t = { id: "t" + uid(), name: n, data: tidy((rows || [[""]]).map(r => r.map(v => (v == null ? "" : String(v))))), ...(meta || {}) };
  extraSheets().push(t);
  return t;
}
// one cell typed in a data drawer (Preview or Playground)
function editCell(id, r, c, v) {
  const main = !id || id === "main";
  if (main && project.link) { linkedGuard(); return false; }
  const t = main ? null : extraSheets().find(x => x.id === id); if (!main && !t) return false;
  const data = (main ? project.data : t.data).map(row => row.slice());
  while (data.length <= r) data.push([]);
  while (data[r].length <= c) data[r].push("");
  data[r][c] = v;
  if (main) project.data = tidy(data); else t.data = tidy(data);
  commit("cell:" + id + ":" + r + ":" + c, { grid: true, bindings: true });
  return true;
}
function renderSheetTabs() {
  const bar = $("#sheetTabs"); if (!bar) return;
  bar.textContent = "";
  for (const t of sheetsList()) {
    const on = t.main ? !sheetObj() : activeSheet === t.id;
    const b = el("button", { type: "button", className: "sheet-tab" + (on ? " on" : ""), title: t.main ? "The main sheet: it feeds the chart in Preview. Double-click to rename." : "Double-click to rename" }, bar);
    if (t.main) el("span", { className: "sheet-star", textContent: "★" }, b);
    b.append(t.name);
    const users = window.StudioPlayground ? window.StudioPlayground.usersOf(t.id) : 0;
    if (users) el("span", { className: "sheet-n", textContent: users, title: `${users} picture${users > 1 ? "s" : ""} on the Canvas use this sheet` }, b);
    b.onclick = () => setActiveSheet(t.id);
    b.ondblclick = () => {
      const n = prompt("Name of this sheet", t.name); if (!n || !n.trim()) return;
      if (t.main) project.sheetName = n.trim(); else t.name = n.trim();
      commit("sheet-name", { grid: true, bindings: true });
    };
  }
  const add = el("button", { type: "button", className: "sheet-tab add", textContent: "+ Empty sheet", title: "Add an empty sheet" }, bar);
  add.onclick = () => {
    const t = addSheet("Sheet " + (extraSheets().length + 2), [["Label", "Value"], ["", ""]]);
    activeSheet = t.id; commit("sheet-add", { grid: true, bindings: true });
  };
  const imp = el("button", { type: "button", className: "sheet-tab add", textContent: "+ From a file…", title: "Import an Excel or CSV file as new sheets (one per sheet of a workbook)" }, bar);
  imp.onclick = () => { const inp = el("input", { type: "file", accept: ".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.ods" }); inp.onchange = () => inp.files[0] && importAsSheets(inp.files[0]); inp.click(); };
  const t = sheetObj();
  if (t) {
    el("span", { className: "spacer" }, bar);
    const mk = el("button", { type: "button", className: "sheet-act", textContent: "Use for the chart", title: "Make this the main sheet, so the chart in Preview shows it" }, bar);
    mk.onclick = () => {
      if (project.link && !confirm(`The main sheet comes from the dataset “${project.link.title}”. Unlink it and swap?`)) return;
      project.link = null;
      const old = { id: "t" + uid(), name: mainName(), data: project.data };
      keepOnCanvas(old.id);
      project.sheetName = t.name; project.data = t.data;
      // pictures that used either sheet keep showing the same numbers
      if (window.StudioPlayground) window.StudioPlayground.swapSheetRefs(t.id, old.id);
      project.tables = extraSheets().filter(x => x.id !== t.id).concat(old);
      project.bindings = FL.autoBind(project.template, project.data, null, { values: false });
      placeKept();
      activeSheet = null; commit("sheet-main", { grid: true, bindings: true });
      toast(`“${t.name}” now feeds the chart.`);
    };
    const del = el("button", { type: "button", className: "sheet-act danger", textContent: "Delete sheet" }, bar);
    del.onclick = () => {
      const users = window.StudioPlayground ? window.StudioPlayground.usersOf(t.id) : 0;
      if (!confirm(users ? `${users} picture(s) on the Canvas use “${t.name}”. Delete it anyway? (Undo brings it back.)` : `Delete “${t.name}”? (Undo brings it back.)`)) return;
      project.tables = extraSheets().filter(x => x.id !== t.id);
      activeSheet = null; commit("sheet-del", { grid: true, bindings: true });
    };
  }
}
// a file read into new sheets (every sheet of a workbook); lines above the table become the sheet's title and note
async function readSheetsFromFile(file) {
  const name = file.name.toLowerCase();
  let books;
  if (/\.(xlsx|xlsm|xls|ods)$/.test(name)) {
    if (!window.XLSX) await loadScript(XLSX_SRC);
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    books = wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }) }));
  } else books = [{ name: file.name.replace(/\.[^.]+$/, ""), rows: parseTable(await file.text()) }];
  const out = [];
  for (const b of books) {
    let rows = (b.rows || []).map(r => (r || []).map(c => String(c == null ? "" : c).trim())).filter(r => r.some(Boolean));
    const start = rows.findIndex(r => r.filter(Boolean).length >= 2);
    if (start < 0) continue;
    const titleLines = rows.slice(0, start).map(r => r.filter(Boolean).join(" ")).filter(Boolean);
    rows = rows.slice(start);
    const w = Math.max(0, ...rows.map(r => r.length)), keep = [...Array(w).keys()].filter(c => rows.some(r => r[c]));
    rows = rows.map(r => keep.map(c => r[c] || ""));
    if (rows.length < 2) continue;
    out.push({ name: b.name, rows, title: titleLines[0] || "", note: titleLines.slice(1).join(" "), source: file.name });
  }
  return out;
}
async function importAsSheets(file, opts) {
  try {
    const got = await readSheetsFromFile(file);
    if (!got.length) { toast("No table found in that file."); return []; }
    const made = got.map(g => addSheet(g.name, g.rows, { title: g.title, note: g.note, source: g.source }));
    if (!(opts && opts.quiet)) activeSheet = made[0].id;
    commit("sheet-import", { grid: true, bindings: true });
    if (!(opts && opts.quiet)) toast(made.length > 1 ? `Added ${made.length} sheets from ${file.name}.` : `Added the sheet “${made[0].name}”.`);
    return made;
  } catch (e) { toast("Could not read that file: " + e.message); return []; }
}

// ------------------------------------------------------------------ the data sheet
const grid = {
  sel: { r: 0, c: 0, r2: 0, c2: 0 },
  editing: null,
  MAX_ROWS: 3000,
  dims() {
    const rows = gd().length, cols = Math.max(0, ...gd().map(r => r.length));
    return { rows, cols, showRows: Math.min(rows, this.MAX_ROWS) + 20, showCols: cols + 3 };
  },
  render() {
    const t = $("#grid");
    const { rows, cols, showRows, showCols } = this.dims();
    const types = [];
    for (let c = 0; c < cols; c++) types.push(FL.columnType(gd().slice(1).map(r => r[c])));
    const thead = el("thead"), tr = el("tr", null, thead);
    el("th", { className: "corner" }, tr);
    for (let c = 0; c < showCols; c++) el("th", null, tr).dataset.c = c;
    const tbody = el("tbody");
    const frag = document.createDocumentFragment();
    for (let r = 0; r < showRows; r++) {
      const row = el("tr", null, frag);
      el("th", { textContent: r + 1 }, row).dataset.r = r;
      const src = gd()[r] || [];
      for (let c = 0; c < showCols; c++) {
        const v = src[c];
        const td = el("td", { textContent: v == null ? "" : String(v) }, row);
        td.dataset.r = r; td.dataset.c = c;
        if (r > 0 && (types[c] === "number")) td.classList.add("num");
        if (r >= rows || c >= cols) td.classList.add("spare");
      }
    }
    tbody.appendChild(frag);
    t.textContent = "";
    t.append(thead, tbody);
    this.renderHeads();
    paintColWidths();
    this.paintSel();
    $("#gridInfo").textContent = (sheetObj() ? `${sheetObj().name}: ` : "") + `${Math.max(0, rows - 1)} rows × ${cols} columns` + (rows > this.MAX_ROWS ? ` · showing the first ${this.MAX_ROWS}` : "");
  },
  renderHeads() {
    const ths = $$("#grid thead th[data-c]");
    const { cols } = this.dims();
    ths.forEach(th => {
      const c = +th.dataset.c;
      th.textContent = FL.colName(c);
      th.className = "";
      $$(`#grid td[data-c="${c}"]`).forEach(td => BIND_CLASSES.forEach(k => td.classList.remove(k)));
      if (c >= cols) return;
      const b = bindingClass(c);
      if (b) {
        el("span", { className: "tag " + b.cls, textContent: b.label }, th);
        $$(`#grid tbody tr:first-child td[data-c="${c}"]`).forEach(td => td.classList.add(b.cls));
      }
    });
  },
  cell(r, c) { return $(`#grid td[data-r="${r}"][data-c="${c}"]`); },
  norm() {
    const s = this.sel;
    return { r0: Math.min(s.r, s.r2), r1: Math.max(s.r, s.r2), c0: Math.min(s.c, s.c2), c1: Math.max(s.c, s.c2) };
  },
  paintSel() {
    $$("#grid .sel, #grid .cur, #grid .colsel, #grid .rowsel").forEach(n => n.classList.remove("sel", "cur", "colsel", "rowsel"));
    const { r0, r1, c0, c1 } = this.norm();
    if ((r1 - r0 + 1) * (c1 - c0 + 1) < 20000)
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const td = this.cell(r, c); if (td) td.classList.add("sel"); }
    const cur = this.cell(this.sel.r, this.sel.c);
    if (cur) { cur.classList.add("cur"); }
    for (let c = c0; c <= c1; c++) { const th = $(`#grid thead th[data-c="${c}"]`); if (th) th.classList.add("colsel"); }
    for (let r = r0; r <= r1; r++) { const th = $(`#grid tbody th[data-r="${r}"]`); if (th) th.classList.add("rowsel"); }
    this.showCell(); showStats(); placeFill();
  },
  // the bar above the sheet, as in Excel: which cell is picked, its column's name, and all it holds, to read or change
  showCell() {
    const ref = $("#cellRef"), box = $("#cellText"); if (!ref || !box) return;
    const { r0, r1, c0, c1 } = this.norm(), at = (r, c) => FL.colName(c) + (r + 1);
    ref.textContent = r0 === r1 && c0 === c1 ? at(this.sel.r, this.sel.c) : `${at(r0, c0)}:${at(r1, c1)}`;
    const head = this.sel.r > 0 ? String((gd()[0] || [])[this.sel.c] ?? "").trim() : "";
    $("#cellCol").textContent = head; $("#cellCol").hidden = !head;
    if (document.activeElement === box) return;
    box.value = String((gd()[this.sel.r] || [])[this.sel.c] ?? "");
    box.dataset.r = this.sel.r; box.dataset.c = this.sel.c;
    fitCellText();
  },
  move(dr, dc, extend) {
    const { showRows, showCols } = this.dims();
    const s = this.sel;
    if (extend) { s.r2 = clamp(s.r2 + dr, 0, showRows - 1); s.c2 = clamp(s.c2 + dc, 0, showCols - 1); }
    else { s.r = clamp(s.r + dr, 0, showRows - 1); s.c = clamp(s.c + dc, 0, showCols - 1); s.r2 = s.r; s.c2 = s.c; }
    this.paintSel();
    const td = this.cell(extend ? s.r2 : s.r, extend ? s.c2 : s.c);
    if (td) td.scrollIntoView({ block: "nearest", inline: "nearest" });
  },
  startEdit(initial) {
    const td = this.cell(this.sel.r, this.sel.c); if (!td) return;
    const ed = $("#cellEditor"), sc = $("#gridScroll");
    const tr = td.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    Object.assign(ed.style, { left: tr.left - sr.left + sc.scrollLeft + "px", top: tr.top - sr.top + sc.scrollTop + "px", width: Math.max(tr.width, 140) + "px", height: tr.height + "px" });
    ed.hidden = false; $("#gridFill").hidden = true;
    ed.value = initial != null ? initial : (gd()[this.sel.r] || [])[this.sel.c] ?? "";
    this.editing = { r: this.sel.r, c: this.sel.c };
    ed.focus();
    if (initial == null) ed.select(); else ed.setSelectionRange(ed.value.length, ed.value.length);
    $("#cellText").value = ed.value; fitCellText();
  },
  endEdit(save, dr, dc) {
    if (!this.editing) return;
    const ed = $("#cellEditor");
    const { r, c } = this.editing;
    this.editing = null;
    ed.hidden = true;
    if (save) setCells(r, c, [[ed.value]]);
    $("#gridScroll").focus({ preventScroll: true });
    if (dr || dc) this.move(dr || 0, dc || 0); else placeFill();
  },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// the cell bar grows with long words (up to a few lines; it scrolls after that)
function fitCellText() { const box = $("#cellText"); if (!box) return; box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight, 140) + "px"; }
{
  const box = $("#cellText");
  // typing here changes the cell: Enter keeps it and goes down, Shift+Enter starts a new line, Esc puts it back
  const keep = down => { const r = +box.dataset.r, c = +box.dataset.c, now = String((gd()[r] || [])[c] ?? ""); if (box.value !== now) setCells(r, c, [[box.value]]); if (down) { $("#gridScroll").focus({ preventScroll: true }); grid.move(1, 0); } };
  box.addEventListener("input", fitCellText);
  box.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); keep(true); }
    else if (e.key === "Escape") { e.preventDefault(); box.value = String((gd()[+box.dataset.r] || [])[+box.dataset.c] ?? ""); fitCellText(); $("#gridScroll").focus({ preventScroll: true }); }
  });
  box.addEventListener("blur", () => keep(false));
  $("#cellEditor").addEventListener("input", () => { box.value = $("#cellEditor").value; fitCellText(); });
}

// write a block of values at (r, c), growing the sheet as needed, then trim empty edges
// a chart linked to a dataset gets its sheet from there; editing it by hand would be overwritten
function linkedGuard() {
  if (!project.link || !onMain()) return false;
  toast(`This sheet comes from the dataset “${project.link.title}”. Save a new version in the catalog, or unlink it to edit it by hand.`);
  return true;
}
function setCells(r, c, block) {
  if (linkedGuard()) return;
  const data = gd().map(row => row.slice());
  const width = Math.max(...data.map(x => x.length), c + Math.max(...block.map(b => b.length)));
  while (data.length < r + block.length) data.push([]);
  block.forEach((vals, i) => vals.forEach((v, j) => { const row = data[r + i]; while (row.length < width) row.push(""); row[c + j] = v; }));
  sd(tidy(data));
  commit(null, { grid: true, bindings: true });
}
function tidy(data) {
  data = data.map(r => r.map(v => (v == null ? "" : String(v))));
  while (data.length > 1 && data[data.length - 1].every(v => v.trim() === "")) data.pop();
  let width = Math.max(0, ...data.map(r => r.length));
  while (width > 1 && data.every(r => (r[width - 1] ?? "").trim() === "")) width--;
  return data.map(r => { const x = r.slice(0, width); while (x.length < width) x.push(""); return x; });
}
// keep bindings pointing at the same columns after inserting, deleting or moving columns
function remapBindings(map) {
  if (!onMain()) return;
  const nb = {};
  for (const [k, v] of Object.entries(project.bindings)) {
    if (Array.isArray(v)) nb[k] = v.map(map).filter(x => x != null);
    else nb[k] = v == null ? null : map(v);
  }
  project.bindings = nb;
}
const ops = {
  rowAbove() { const { r0 } = grid.norm(); const d = gd().slice(); d.splice(r0, 0, Array(d[0].length).fill("")); sd(d); commitGrid(); },
  rowBelow() { const { r1 } = grid.norm(); const d = gd().slice(); d.splice(Math.min(r1 + 1, d.length), 0, Array(d[0].length).fill("")); sd(d); commitGrid(); grid.move(1, 0); },
  colLeft() { const { c0 } = grid.norm(); sd(gd().map(r => { const x = r.slice(); x.splice(c0, 0, ""); return x; })); remapBindings(i => i >= c0 ? i + 1 : i); commitGrid(); },
  colRight() { const { c1 } = grid.norm(), at = c1 + 1; sd(gd().map(r => { const x = r.slice(); while (x.length < at) x.push(""); x.splice(at, 0, ""); return x; })); remapBindings(i => i >= at ? i + 1 : i); commitGrid(); grid.move(0, 1); },
  // (from the menu the clipboard is reached as the keys reach it: copy and cut through the sheet's own events)
  copy() { $("#gridScroll").focus({ preventScroll: true }); document.execCommand("copy"); },
  cut() { $("#gridScroll").focus({ preventScroll: true }); document.execCommand("cut"); },
  paste() {
    if (!navigator.clipboard || !navigator.clipboard.readText) { toast("Press Ctrl+V to paste here."); return; }
    navigator.clipboard.readText().then(t => pasteText(t), () => toast("The browser kept the clipboard to itself: press Ctrl+V to paste here."));
  },
  clear() { clearSel(); },
  fillDown() { fillSel("down"); }, fillRight() { fillSel("right"); },
  delRows() { const { r0, r1 } = grid.norm(); if (r0 >= gd().length) return; const d = gd().filter((_, i) => i < r0 || i > r1); sd(d.length ? d : [[""]]); commitGrid(); },
  delCols() {
    const { c0, c1 } = grid.norm(); const n = c1 - c0 + 1;
    sd(gd().map(r => r.filter((_, i) => i < c0 || i > c1)));
    remapBindings(i => i < c0 ? i : i > c1 ? i - n : null); commitGrid();
  },
  sortAsc() { sortBy(1); }, sortDesc() { sortBy(-1); },
  transpose() {
    const d = gd(); const w = Math.max(...d.map(r => r.length));
    sd(Array.from({ length: w }, (_, c) => d.map(r => r[c] ?? "")));
    if (onMain()) project.bindings = FL.autoBind(project.template, project.data, null, { values: false });
    commitGrid();
  },
};
function sortBy(dir) {
  const c = grid.sel.c;
  const [head, ...body] = gd();
  const num = FL.columnType(body.map(r => r[c])) === "number";
  body.sort((a, b) => {
    const x = a[c] ?? "", y = b[c] ?? "";
    if (num) { const nx = FL.parseNum(x), ny = FL.parseNum(y); if (isNaN(nx)) return 1; if (isNaN(ny)) return -1; return (nx - ny) * dir; }
    return String(x).localeCompare(String(y), undefined, { numeric: true }) * dir;
  });
  sd([head, ...body]);
  commitGrid();
}
function commitGrid() { sd(tidy(gd())); commit(null, { grid: true, bindings: true }); }
// the row and column buttons above the sheet go through here
Object.keys(ops).forEach(k => { const f = ops[k]; ops[k] = (...a) => { if (!linkedGuard()) f(...a); }; });

function parseTable(text) {
  text = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  const first = text.split("\n")[0] || "";
  const delim = first.includes("\t") ? "\t" : (first.split(";").length > first.split(",").length ? ";" : ",");
  return d3.dsvFormat(delim).parseRows(text);
}

// ---- Excel's habits on the sheet: filling, clearing, pasting into a selection, the sum line, column widths
// the selection, kept to cells that hold the sheet (not the spare rows and columns past it)
const cellAt = (r, c) => String((gd()[r] || [])[c] ?? "");
function clearSel() {
  const { r0, r1, c0, c1 } = grid.norm(), d = grid.dims(), rr1 = Math.min(r1, d.rows - 1), cc1 = Math.min(c1, d.cols - 1);
  if (rr1 < r0 || cc1 < c0) return;
  setCells(r0, c0, Array.from({ length: rr1 - r0 + 1 }, () => Array(cc1 - c0 + 1).fill("")));
}
// what comes next after these values, as Excel fills: numbers in step carry on (1, 2 → 3, 4; 2019, 2020 → 2021),
// dates by their step (2024-01, 2024-04 → 2024-07), words ending in a number count on (Q1 → Q2, Week 3 → Week 4);
// a single number, and anything else, repeats
function fillSeries(src, n) {
  const num = v => { const x = FL.parseNum(v); return v.trim() !== "" && Number.isFinite(x) ? x : null; };
  const dec = v => (String(v).split(".")[1] || "").replace(/\D.*$/, "").length;
  if (src.length >= 2 && src.every(v => num(v) != null)) {
    const xs = src.map(num), step = (xs[xs.length - 1] - xs[0]) / (xs.length - 1), d = Math.max(...src.map(dec));
    if (Number.isFinite(step)) return Array.from({ length: n }, (_, k) => (xs[xs.length - 1] + step * (k + 1)).toFixed(d));
  }
  const ym = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;
  if (src.length >= 2 && src.every(v => ym.test(v.trim()))) {
    const ps = src.map(v => v.trim().match(ym)), days = !!ps[0][3];
    if (ps.every(p => !!p[3] === days)) {
      const p2 = x => String(x).padStart(2, "0");
      if (days) {
        const ts = ps.map(p => Date.UTC(+p[1], +p[2] - 1, +p[3])), step = (ts[ts.length - 1] - ts[0]) / (ts.length - 1);
        return Array.from({ length: n }, (_, k) => { const t = new Date(ts[ts.length - 1] + step * (k + 1)); return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`; });
      }
      const ms = ps.map(p => +p[1] * 12 + (+p[2] - 1)), step = Math.round((ms[ms.length - 1] - ms[0]) / (ms.length - 1));
      return Array.from({ length: n }, (_, k) => { const m = ms[ms.length - 1] + step * (k + 1); return `${Math.floor(m / 12)}-${p2(m % 12 + 1)}`; });
    }
  }
  const tail = /^(.*?\D)(\d+)$/, ts = src.map(v => v.match(tail));
  if (ts.every(Boolean) && ts.every(t => t[1] === ts[0][1])) {
    const xs = ts.map(t => +t[2]), step = xs.length > 1 ? Math.round((xs[xs.length - 1] - xs[0]) / (xs.length - 1)) : 1, w = ts[ts.length - 1][2].length;
    return Array.from({ length: n }, (_, k) => ts[0][1] + String(xs[xs.length - 1] + step * (k + 1)).padStart(ts[0][2][0] === "0" ? w : 0, "0"));
  }
  return Array.from({ length: n }, (_, k) => src[k % src.length]);
}
// fill from the selection out to (r, c): down, up, right or left, whichever way it reaches past the selection
function fillTo(r, c) {
  const { r0, r1, c0, c1 } = grid.norm();
  const dir = r > r1 ? "down" : r < r0 ? "up" : c > c1 ? "right" : c < c0 ? "left" : null;
  if (!dir) return false;
  const vert = dir === "down" || dir === "up", n = vert ? (dir === "down" ? r - r1 : r0 - r) : (dir === "right" ? c - c1 : c0 - c);
  // each column (or row) of the selection carries on by itself
  const lines = [];
  for (let k = vert ? c0 : r0; k <= (vert ? c1 : r1); k++) {
    let src = []; for (let j = vert ? r0 : c0; j <= (vert ? r1 : c1); j++) src.push(vert ? cellAt(j, k) : cellAt(k, j));
    if (dir === "up" || dir === "left") src = src.reverse();
    let out = fillSeries(src, n); if (dir === "up" || dir === "left") out = out.reverse();
    lines.push(out);
  }
  // as a block of rows, at its top left corner
  const block = vert ? Array.from({ length: n }, (_, i) => lines.map(l => l[i])) : lines;
  setCells(dir === "down" ? r1 + 1 : vert ? r : r0, dir === "right" ? c1 + 1 : vert ? c0 : c, block);
  grid.sel = { r: Math.min(r0, r), c: Math.min(c0, c), r2: Math.max(r1, r), c2: Math.max(c1, c) };
  if (vert) { grid.sel.c = c0; grid.sel.c2 = c1; } else { grid.sel.r = r0; grid.sel.r2 = r1; }
  grid.paintSel();
  return true;
}
// Ctrl+D, Ctrl+R: the first row (column) of the selection copied over the rest of it
function fillSel(dir) {
  const { r0, r1, c0, c1 } = grid.norm(), down = dir === "down";
  if (down ? r1 === r0 : c1 === c0) { if (down ? r0 === 0 : c0 === 0) return; grid.sel = down ? { ...grid.sel, r: r0 - 1, r2: r0 } : { ...grid.sel, c: c0 - 1, c2: c0 }; return fillSel(dir); }
  const block = Array.from({ length: down ? r1 - r0 : r1 - r0 + 1 }, (_, i) => Array.from({ length: down ? c1 - c0 + 1 : c1 - c0 }, (_, j) => down ? cellAt(r0, c0 + j) : cellAt(r0 + i, c0)));
  setCells(down ? r0 + 1 : r0, down ? c0 : c0 + 1, block);
}
// a paste: a block goes in at the selection's corner; a single value fills the whole selection
function pasteText(text) {
  if (!text) return;
  const block = parseTable(text), { r0, r1, c0, c1 } = grid.norm();
  if (block.length === 1 && block[0].length === 1 && (r1 > r0 || c1 > c0)) {
    const d = grid.dims(), rr1 = Math.min(r1, d.rows + 19), cc1 = Math.min(c1, d.cols + 2);
    setCells(r0, c0, Array.from({ length: rr1 - r0 + 1 }, () => Array(cc1 - c0 + 1).fill(block[0][0])));
    return;
  }
  setCells(r0, c0, block);
  toast(`Pasted ${block.length} row${block.length > 1 ? "s" : ""}.`);
}
// the line under the cell bar: how many cells are picked, and the sum and average of the numbers among them
function showStats() {
  const out = $("#gridStats"); if (!out) return;
  const { r0, r1, c0, c1 } = grid.norm(), d = grid.dims();
  let n = 0, k = 0, sum = 0;
  if ((r1 - r0 + 1) * (c1 - c0 + 1) > 1)
    for (let r = Math.max(r0, 1); r <= Math.min(r1, d.rows - 1); r++) for (let c = c0; c <= Math.min(c1, d.cols - 1); c++) {
      const v = cellAt(r, c); if (v.trim() === "") continue; n++;
      const x = FL.parseNum(v); if (Number.isFinite(x)) { k++; sum += x; }
    }
  const f = x => (Math.abs(x) >= 1e15 ? x.toExponential(3) : +x.toFixed(6)).toLocaleString();
  out.textContent = !n ? "" : k ? `Count ${n} · Sum ${f(sum)} · Average ${f(sum / k)}` : `Count ${n}`;
}
// column widths, dragged at a column's edge (double-click it to fit): for this sheet, in this browser
const COLW_KEY = "chartstudio.colwidths";
const colWidths = () => { try { const all = JSON.parse(localStorage.getItem(COLW_KEY) || "{}"); return all[project.id + ":" + (activeSheet || "main")] || {}; } catch (e) { return {}; } };
function setColWidth(c, w) {
  try {
    const all = JSON.parse(localStorage.getItem(COLW_KEY) || "{}"), key = project.id + ":" + (activeSheet || "main");
    all[key] = { ...(all[key] || {}), [c]: w == null ? undefined : Math.round(clamp(w, 40, 900)) };
    localStorage.setItem(COLW_KEY, JSON.stringify(all));
  } catch (e) { }
  paintColWidths();
}
function paintColWidths() {
  let st = $("#gridColW"); if (!st) { st = el("style", { id: "gridColW" }); document.head.appendChild(st); }
  st.textContent = Object.entries(colWidths()).filter(([, w]) => w).map(([c, w]) => `#grid [data-c="${c}"]{width:${w}px;min-width:${w}px;max-width:${w}px}`).join("\n");
}
// the width that shows a column's longest cell whole
function fitColumn(c) {
  const m = document.createElement("canvas").getContext("2d"), td = grid.cell(0, c) || $("#grid td");
  const cs = td ? getComputedStyle(td) : null; m.font = cs ? `700 ${cs.fontSize} ${cs.fontFamily}` : "700 13px system-ui";
  let w = 60; const rows = gd(), last = Math.min(rows.length, 2000);
  for (let r = 0; r < last; r++) w = Math.max(w, m.measureText(cellAt(r, c)).width);
  setColWidth(c, w + 22);
}
// the small square at the selection's bottom right corner, dragged to fill
function placeFill() {
  const h = $("#gridFill"), sc = $("#gridScroll"); if (!h) return;
  const { r1, c1 } = grid.norm(), td = grid.cell(r1, c1);
  if (!td || grid.editing) { h.hidden = true; return; }
  const tr = td.getBoundingClientRect(), sr = sc.getBoundingClientRect();
  h.hidden = false; h.style.left = tr.right - sr.left + sc.scrollLeft - 4 + "px"; h.style.top = tr.bottom - sr.top + sc.scrollTop - 4 + "px";
}

// sheet events
(function wireGrid() {
  const sc = $("#gridScroll"), ed = $("#cellEditor");
  let dragging = false, filling = null, sizing = null;
  const fillBox = $("#gridFillBox"), fillH = $("#gridFill");
  // a column's right edge, under the pointer: dragged to size the column
  const edgeOf = (th, e) => th && th.dataset.c != null && th.closest("thead") && e.clientX > th.getBoundingClientRect().right - 6 ? +th.dataset.c : null;
  sc.addEventListener("mousemove", e => { if (dragging || filling || sizing) return; const th = e.target.closest("th"); sc.style.cursor = edgeOf(th, e) != null ? "col-resize" : ""; });
  sc.addEventListener("mousedown", e => {
    const td = e.target.closest("td"), th = e.target.closest("th");
    if (e.target === ed) return;
    if (grid.editing) grid.endEdit(true);
    // the fill handle: drag out from the selection
    if (e.target === fillH) { filling = { r: grid.norm().r1, c: grid.norm().c1 }; e.preventDefault(); return; }
    const edge = edgeOf(th, e);
    if (edge != null) { sizing = { c: edge, x0: e.clientX, w0: th.getBoundingClientRect().width }; e.preventDefault(); return; }
    if (td) {
      const r = +td.dataset.r, c = +td.dataset.c;
      if (e.shiftKey) { grid.sel.r2 = r; grid.sel.c2 = c; } else grid.sel = { r, c, r2: r, c2: c };
      dragging = true;
    } else if (th && th.dataset.c != null) {
      const c = +th.dataset.c; const last = grid.dims().showRows - 1;
      if (e.shiftKey) { grid.sel.c2 = c; grid.sel.r = 0; grid.sel.r2 = last; } else grid.sel = { r: 0, c, r2: last, c2: c };
    } else if (th && th.dataset.r != null) {
      const r = +th.dataset.r; const last = grid.dims().showCols - 1;
      if (e.shiftKey) { grid.sel.r2 = r; grid.sel.c = 0; grid.sel.c2 = last; } else grid.sel = { r, c: 0, r2: r, c2: last };
    } else return;
    grid.paintSel();
    sc.focus({ preventScroll: true });
    e.preventDefault();
  });
  sc.addEventListener("mouseover", e => {
    const td = e.target.closest("td"); if (!td) return;
    if (filling) {
      // the dashed box: the selection grown down, up, right or left to the cell under the pointer (one way at a time)
      const { r0, r1, c0, c1 } = grid.norm(), r = +td.dataset.r, c = +td.dataset.c;
      const dv = r > r1 ? r - r1 : r < r0 ? r0 - r : 0, dh = c > c1 ? c - c1 : c < c0 ? c0 - c : 0;
      if (dv >= dh) { filling.r = r; filling.c = c1; } else { filling.r = r1; filling.c = c; }
      const a = grid.cell(Math.min(r0, filling.r), Math.min(c0, filling.c)), b = grid.cell(Math.max(r1, filling.r), Math.max(c1, filling.c));
      if (a && b) { const sr = sc.getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); fillBox.hidden = false; Object.assign(fillBox.style, { left: ra.left - sr.left + sc.scrollLeft + "px", top: ra.top - sr.top + sc.scrollTop + "px", width: rb.right - ra.left + "px", height: rb.bottom - ra.top + "px" }); }
      return;
    }
    if (!dragging) return;
    grid.sel.r2 = +td.dataset.r; grid.sel.c2 = +td.dataset.c; grid.paintSel();
  });
  window.addEventListener("mousemove", e => { if (sizing) setColWidth(sizing.c, sizing.w0 + e.clientX - sizing.x0); });
  window.addEventListener("mouseup", () => {
    dragging = false; sizing = null;
    if (filling) { const f = filling; filling = null; fillBox.hidden = true; if (!linkedGuard()) fillTo(f.r, f.c); sc.focus({ preventScroll: true }); }
  });
  sc.addEventListener("dblclick", e => {
    // a column's edge: fit the column to its longest cell
    const th = e.target.closest("th"), edge = edgeOf(th, e);
    if (edge != null) { fitColumn(edge); return; }
    // the fill handle: down as far as the data in the column beside the selection goes
    if (e.target === fillH) {
      const { r1, c0, c1 } = grid.norm(), d = grid.dims(), has = c => c >= 0 && c < d.cols && cellAt(r1 + 1, c).trim() !== "";
      const side = has(c0 - 1) ? c0 - 1 : has(c1 + 1) ? c1 + 1 : null; if (side == null) return;
      let end = r1 + 1; while (end + 1 < d.rows && cellAt(end + 1, side).trim() !== "") end++;
      if (!linkedGuard()) fillTo(end, c1);
      return;
    }
    if (e.target.closest("td")) grid.startEdit();
  });
  sc.addEventListener("scroll", () => placeFill(), { passive: true });
  sc.addEventListener("keydown", e => {
    if (e.target === ed) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "y")) return;
    if ((e.ctrlKey || e.metaKey) && k === "a") { e.preventDefault(); const d = grid.dims(); grid.sel = { r: 0, c: 0, r2: d.rows - 1, c2: d.cols - 1 }; grid.paintSel(); return; }
    const mod = e.ctrlKey || e.metaKey, moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    // Ctrl with an arrow: to the edge of the block of filled cells (or the next one), as in Excel; with Shift, selecting
    if (moves[k] && mod) {
      e.preventDefault();
      const [dr, dc] = moves[k], s = grid.sel, d = grid.dims(), from = e.shiftKey ? [s.r2, s.c2] : [s.r, s.c];
      const full = (r, c) => r >= 0 && c >= 0 && r < d.rows && c < d.cols && cellAt(r, c).trim() !== "";
      let [r, c] = from; const inside = (r, c) => r >= 0 && c >= 0 && r < d.showRows && c < d.showCols;
      if (full(r, c) && full(r + dr, c + dc)) { while (full(r + dr, c + dc)) { r += dr; c += dc; } }
      else { r += dr; c += dc; while (inside(r, c) && !full(r, c)) { r += dr; c += dc; } if (!inside(r, c)) { r = dr ? (dr > 0 ? Math.max(0, d.rows - 1) : 0) : r - dr; c = dc ? (dc > 0 ? Math.max(0, d.cols - 1) : 0) : c - dc; } }
      grid.move(r - from[0], c - from[1], e.shiftKey); return;
    }
    if (moves[k]) { e.preventDefault(); grid.move(...moves[k], e.shiftKey); return; }
    if (k === "Tab") { e.preventDefault(); grid.move(0, e.shiftKey ? -1 : 1); return; }
    // Enter goes down (Shift+Enter up), as in Excel; F2 or a double-click changes the cell
    if (k === "Enter") { e.preventDefault(); grid.move(e.shiftKey ? -1 : 1, 0); return; }
    if (k === "F2") { e.preventDefault(); grid.startEdit(); return; }
    if (k === "Home" || k === "End" || k === "PageUp" || k === "PageDown") {
      e.preventDefault();
      const s = grid.sel, d = grid.dims(), at = e.shiftKey ? [s.r2, s.c2] : [s.r, s.c], page = Math.max(1, Math.floor(sc.clientHeight / 27) - 2);
      const to = k === "Home" ? (mod ? [0, 0] : [at[0], 0]) : k === "End" ? (mod ? [Math.max(0, d.rows - 1), Math.max(0, d.cols - 1)] : [at[0], Math.max(0, (gd()[at[0]] || []).length - 1)])
        : [clamp(at[0] + (k === "PageDown" ? page : -page), 0, d.showRows - 1), at[1]];
      grid.move(to[0] - at[0], to[1] - at[1], e.shiftKey); return;
    }
    if (mod && (k === "d" || k === "D")) { e.preventDefault(); ops.fillDown(); return; }
    if (mod && (k === "r" || k === "R")) { e.preventDefault(); ops.fillRight(); return; }
    if (k === "Delete" || k === "Backspace") { e.preventDefault(); ops.clear(); return; }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); grid.startEdit(k); }
  });
  ed.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); grid.endEdit(true, e.shiftKey ? -1 : 1, 0); }
    else if (e.key === "Tab") { e.preventDefault(); grid.endEdit(true, 0, e.shiftKey ? -1 : 1); }
    else if (e.key === "Escape") { e.preventDefault(); grid.endEdit(false); }
  });
  ed.addEventListener("blur", () => { if (grid.editing) grid.endEdit(true); });
  // the selection as the clipboard takes it: tabs between cells, a line a row (as every spreadsheet reads it)
  const selText = () => {
    const { r0, r1, c0, c1 } = grid.norm(), d = grid.dims(), lines = [];
    for (let r = r0; r <= Math.min(r1, d.rows - 1); r++) lines.push(Array.from({ length: Math.min(c1, d.cols - 1) - c0 + 1 }, (_, j) => cellAt(r, c0 + j)).join("\t"));
    return lines.join("\n");
  };
  sc.addEventListener("copy", e => { if (grid.editing) return; e.clipboardData.setData("text/plain", selText()); e.preventDefault(); });
  // cut: copied, then cleared (it only copied before)
  sc.addEventListener("cut", e => {
    if (grid.editing || linkedGuard()) return;
    e.clipboardData.setData("text/plain", selText()); e.preventDefault(); clearSel();
  });
  sc.addEventListener("paste", e => {
    if (grid.editing) return;
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    e.preventDefault();
    pasteText(text);
  });
  $$("[data-op]").forEach(b => b.addEventListener("click", () => ops[b.dataset.op]()));
})();

// ------------------------------------------------------------------ importing data
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s); });
}
async function importFile(file) {
  const name = file.name.toLowerCase();
  let rows, meta = null;
  try {
    if (!name.endsWith(".json")) {
      // the first table of the file; lines above it become the title; more sheets of a workbook become more sheets
      const got = await readSheetsFromFile(file);
      if (!got.length) throw new Error("no table found");
      rows = got[0].rows; meta = got[0];
      for (const g of got.slice(1)) addSheet(g.name, g.rows, { title: g.title, note: g.note, source: g.source });
      if (got.length > 1) toast(`Loaded “${got[0].name}”; the file's other sheets are in the tabs under the grid.`);
    } else {
      const j = JSON.parse(await file.text());
      if (j && j.template && j.data) { openProject({ ...j, id: uid() }); toast("Opened the project file."); return; }
      if (Array.isArray(j) && j.length && typeof j[0] === "object" && !Array.isArray(j[0])) {
        const cols = [...new Set(j.flatMap(o => Object.keys(o)))];
        rows = [cols, ...j.map(o => cols.map(c => o[c] ?? ""))];
      } else if (j.columns && j.rows) rows = [j.columns, ...j.rows];
      else if (Array.isArray(j)) rows = j;
      else throw new Error("Expected a list of records or {columns, rows}.");
    }
  } catch (e) { toast("Could not read that file: " + e.message); return; }
  // a sample (or untitled) chart takes its title and source from the file; your own words are never overwritten
  if (meta && onMain() && isFreshProject()) {
    const st = { ...project.settings };
    if (meta.title) st.title = meta.title;
    if (meta.note) st.subtitle = meta.note;
    st.source = meta.source || st.source;
    project.settings = st;
  }
  replaceData(rows, file.name.replace(/\.[^.]+$/, ""));
}
function replaceData(rows, name) {
  if (!onMain()) {
    sd(tidy(rows.map(r => r.map(v => (v == null ? "" : String(v))))));
    grid.sel = { r: 0, c: 0, r2: 0, c2: 0 };
    commit(null, { grid: true, bindings: true });
    toast(`Loaded ${gd().length - 1} rows into “${sheetObj().name}”.`);
    return;
  }
  if (project.link) {
    if (!confirm(`This chart is linked to the dataset “${project.link.title}”. Unlink it and use this data instead?`)) return;
    project.link = null;
  }
  keepOnCanvas("copy");
  project.data = tidy(rows.map(r => r.map(v => (v == null ? "" : String(v)))));
  project.bindings = FL.autoBind(project.template, project.data, null, { values: false });
  if (name && /^untitled/i.test(project.name)) project.name = name;
  grid.sel = { r: 0, c: 0, r2: 0, c2: 0 };
  placeKept();
  commit(null, { grid: true, bindings: true });
  toast(`Loaded ${project.data.length - 1} rows. Choose the columns to show on the right.`);
}

// ------------------------------------------------------------------ templates dialog
let minis = [];
// on the Canvas a pick adds a chart ("box": into the box drawn for it); a chart's kind is changed in the Preview
let tplMode = "add";
// "the next shape of this chart": the chart picked becomes a shape this chart changes into on the Canvas (same sheet),
// and opens in the Preview to be set up like any chart
let tplShape = false;
function openTemplates(mode) {
  const dlg = $("#dlgTemplates"), box = $("#tplGrid");
  const SP = window.StudioPlayground, target = view === "canvas" && SP ? SP.templateTarget() : null;
  if (mode === "shape") tplShape = true; else if (!dlg.open) tplShape = false;
  if (mode === "box") tplMode = "box";
  else if (target && !dlg.open) tplMode = "add";
  if (tplMode === "box" && !(SP && SP.chartBox())) tplMode = "add";
  // a box drawn on the canvas is forgotten when the dialog closes without a pick
  if (!dlg._boxHook) { dlg._boxHook = true; dlg.addEventListener("close", () => { if (tplMode === "box") { tplMode = "add"; if (window.StudioPlayground) window.StudioPlayground.clearChartBox(); } }); }
  let modeBox = dlg.querySelector(".tpl-mode");
  if (!modeBox) { modeBox = el("div", { className: "tpl-mode" }); box.before(modeBox); }
  modeBox.textContent = "";
  modeBox.hidden = !(target && target.charts) && tplMode !== "box";
  if (tplMode === "box") el("p", { className: "tipline", textContent: "Pick the chart for the box you drew. “Use my data” draws the ★ main sheet; “Sample data” brings its own sheet." }, modeBox);
  else if (!modeBox.hidden) {
    const seg = el("div", { className: "seg" }, modeBox);
    for (const [k, l] of [["add", "Add a new chart to the canvas"], ["change", "Change the selected chart"]]) {
      const b = el("button", { type: "button", textContent: l, disabled: k === "change" }, seg);
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(k === "add"));
      if (k === "change") b.title = "Click a chart on the canvas first";
      else b.onclick = () => openTemplates();
    }
  }
  let shapeBox = dlg.querySelector(".tpl-shape");
  if (!shapeBox) { shapeBox = el("label", { className: "tpl-shape" }); box.before(shapeBox); }
  shapeBox.textContent = "";
  shapeBox.hidden = tplMode === "box" || !SP || !SP.addShapeFromTemplate;
  if (tplMode === "box") tplShape = false;
  if (!shapeBox.hidden) {
    const cb = el("input", { type: "checkbox", checked: tplShape }, shapeBox);
    el("b", { textContent: "Make it the next shape of this chart" }, shapeBox);
    el("span", { textContent: "On the Canvas this chart changes into it, each mark moving to its new place. It uses the same data, and you set it up in the Preview like any chart." }, shapeBox);
    cb.onchange = () => { tplShape = cb.checked; openTemplates(); };
  }
  // the kind that a pick would replace: none when adding to the canvas or making a shape
  const current = tplShape || tplMode === "box" || (target && target.charts) ? null : project.template;
  const pick = (key, useSample) => {
    if (tplShape) { dlg.close(); SP.addShapeFromTemplate(key); return; }
    if (tplMode === "box") SP.addChart(key, useSample, SP.chartBox());
    else if (!target || !target.charts) switchTemplate(key, useSample);
    else SP.addChart(key, useSample);
    dlg.close();
  };
  minis.forEach(m => m.destroy()); minis = [];
  box.textContent = "";
  let group = "";
  for (const [key, tpl] of Object.entries(FL.templates)) {
    // the Canvas's pictures come after the charts, under a heading of their own
    if ((tpl.group || "") !== group) { group = tpl.group || ""; if (group) el("h4", { className: "tpl-group", textContent: group === "Pictures" ? "Pictures: the Canvas's data pictures, as charts" : group }, box); }
    const card = el("div", { className: "tpl-card" + (key === current ? " current" : "") }, box);
    const thumb = el("div", { className: "tpl-thumb" }, card);
    const mini = el("div", { className: "frame-mini" }, thumb);
    const info = el("div", { className: "tpl-info" }, card);
    el("b", { textContent: tpl.name }, info);
    el("span", { textContent: tpl.blurb }, info);
    const btns = el("div", { className: "tpl-btns" }, info);
    const mine = el("button", { className: "btn primary", textContent: tplShape ? "Make it the next shape" : key === current ? "Current" : "Use my data", disabled: key === current || (tplShape && (!!tpl.picture || key === "race")) }, btns);
    const smp = el("button", { className: "btn", textContent: "Sample data", hidden: tplShape }, btns);
    mine.onclick = () => pick(key, false);
    smp.onclick = () => pick(key, true);
    const sp = window.SAMPLES[key];
    setTimeout(() => {
      try { minis.push(FL.mount(mini, { template: key, data: sp.data, bindings: sp.bindings, settings: { ...sp.settings, title: "", subtitle: "", kicker: "", source: "", note: "", animDuration: 0, autoplay: false, padding: 14, tooltips: false } }, { static: true, still: true })); }
      catch (e) { console.error(e); }
    }, 0);
  }
  if (!dlg.open) dlg.showModal();
}
// the canvas box showing the Preview chart follows whatever it becomes (another kind, other data). Only "New chart,
// same canvas" keeps the chart that was there, as a chart of its own, and puts the next one beside it: keepOnCanvas
// before the change (keep: see keepPreviewChart), placeKept after it and before the commit, so both are one undo step
let keptChart = null, keepNext = false;
function keepOnCanvas(keep) {
  const SP = window.StudioPlayground; keptChart = keepNext && SP && !fromCanvas() ? SP.keepPreviewChart(keep) : null;
  keepNext = false;
  // other data: the rows picked from the old data mean nothing for it (the kept chart has its own copy of them)
  if (keep !== "main") { const st = { ...project.settings }; for (const k of FL.ROW_KEYS) delete st[k]; project.settings = st; }
}
function placeKept() {
  if (keptChart && window.StudioPlayground.addPreviewChart(keptChart)) toast("The canvas page grew to fit the new chart, at its Preview size.");
  keptChart = null;
}
function switchTemplate(key, useSample) {
  if (useSample || key !== project.template) keepOnCanvas(useSample ? "copy" : "main");
  const prevSettings = project.settings;
  if (useSample) {
    const smp = window.SAMPLES[key];
    project.template = key;
    project.data = clone(smp.data);
    project.bindings = clone(smp.bindings);
    project.settings = { ...pickShared(prevSettings, true), ...clone(smp.settings) };
    if (/^untitled/i.test(project.name) || Object.values(window.SAMPLES).some(x => x.name === project.name)) project.name = smp.name;
  } else {
    project.template = key;
    project.bindings = FL.autoBind(key, project.data, project.bindings);
    project.settings = pickShared(prevSettings, false);
  }
  // on the Canvas, the chart picked has to appear there even when the canvas has no chart box yet
  if (view === "canvas" && window.StudioPlayground && window.StudioPlayground.showProjectChart()) toast(`${FL.templates[key].name} put on the canvas.`);
  placeKept();
  commit(null, { settings: true, bindings: true, grid: true });
}
// keep the look (theme, header, number format...) when changing template; drop template-only settings
function pickShared(s, styleOnly) {
  const keep = {};
  const shared = new Set(FL.schema("__none").flatMap(x => x.items.map(i => i.key)));
  const styleKeys = new Set(["theme", "font", "baseSize", "padding", "transparent", "palette", "customColors", "align", "tooltips", "animDuration", "legend"]);
  for (const k in s) if (shared.has(k) && (!styleOnly || styleKeys.has(k))) keep[k] = s[k];
  // (+ Note notes go with the chart to its new kind; a streamgraph's written notes are its own)
  if (!styleOnly && FL.cardNotes(s).length) keep.notes = FL.cardNotes(s);
  // which rows to show is about the data, so it stays when only the kind of chart changes
  if (!styleOnly) for (const k of FL.ROW_KEYS) if (k in s) keep[k] = s[k];
  return keep;
}

// ------------------------------------------------------------------ projects dialog
function openProjects() {
  const list = $("#projList"); list.textContent = "";
  const items = Object.values(db.projects).sort((a, b) => b.updated - a.updated);
  for (const p of items) {
    const li = el("li", { className: p.id === project.id ? "current" : "" }, list);
    const info = el("div", { className: "pi" }, li);
    el("b", { textContent: p.name }, info);
    el("small", { textContent: `${(FL.templates[p.template] || {}).name || p.template} · ${new Date(p.updated).toLocaleString()}` }, info);
    info.onclick = () => openFromDialog(db.projects[p.id]);
    const dup = el("button", { className: "btn small", textContent: "Duplicate", title: "Make a copy and open it" }, li);
    dup.onclick = () => {
      const c = { ...clone(db.projects[p.id]), id: uid(), name: p.name + " (copy)", updated: Date.now() };
      delete c.libraryId;
      openFromDialog(c);
      toast(`Opened “${c.name}”. The original is unchanged.`);
    };
    const del = el("button", { className: "btn small danger", textContent: "Delete" }, li);
    del.onclick = () => {
      if (!confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
      delete db.projects[p.id]; store.write(db);
      if (p.id === project.id) { const rest = Object.values(db.projects); openProject(rest[0] || newProject("bar")); }
      openProjects();
    };
  }
  renderLibrary();
  if (!$("#dlgProjects").open) $("#dlgProjects").showModal();
}
// a chart chosen in the Projects dialog opens in Preview, so the chart shows rather than its sheet
function openFromDialog(p) {
  openProject(p);
  $("#dlgProjects").close();
  setView("preview");
}
// ---- the chart library: finished charts kept on disk by serve.py (charting/charts/), shared by every browser
const LIB = "/api/charts";
async function libReq(method, path, body) {
  const r = await fetch(LIB + (path || ""), { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || r.statusText);
  return out;
}
async function renderLibrary() {
  const list = $("#libList"); list.textContent = "";
  let items;
  try { items = await libReq("GET"); }
  catch (e) { el("li", { className: "lib-empty", textContent: "The library needs the Chart Studio server (Open Chart Studio.bat)." }, list); return; }
  if (!items.length) el("li", { className: "lib-empty", textContent: "Nothing yet. Open a chart and click “Save this chart to the library”." }, list);
  for (const m of items) {
    const li = el("li", { className: project.libraryId === m.id ? "current" : "" }, list);
    const info = el("div", { className: "pi", title: "Open your own copy to edit" }, li);
    el("b", { textContent: m.name || m.title || m.id }, info);
    el("small", { textContent: `${(FL.templates[m.template] || {}).name || m.template} · ${m.rows} rows · saved ${m.saved ? new Date(m.saved).toLocaleString() : ""}` }, info);
    info.onclick = async () => {
      try {
        const p = await libReq("GET", "/" + m.id);
        openFromDialog({ ...p, id: uid(), libraryId: m.id, updated: Date.now() });
        toast(`Opened a copy of “${p.name}”. Edits stay in this browser until you save it to the library again.`);
      } catch (e) { toast("Could not open it: " + e.message); }
    };
    const del = el("button", { className: "btn small danger", textContent: "Remove" }, li);
    del.onclick = async () => {
      if (!confirm(`Remove “${m.name}” from the library? It is moved to charts/_trash/.`)) return;
      try { await libReq("DELETE", "/" + m.id); renderLibrary(); } catch (e) { toast("Could not remove it: " + e.message); }
    };
  }
}
async function saveToLibrary() {
  let id = null;
  if (project.libraryId) id = confirm(`Replace the library's copy of “${project.name}” with this version?\n\nOK replaces it; Cancel saves it as a new library chart.`) ? project.libraryId : null;
  try {
    const p = clone(project); delete p.libraryId;
    const out = await libReq("POST", "", { project: p, id });
    project.libraryId = out.id; save();
    toast(`Saved “${out.name}” to the library (charting/charts/${out.id}.chart.json).`);
    renderLibrary();
  } catch (e) { toast("Could not save to the library: " + e.message); }
}
// an SVG exported by Chart Studio carries its project, so it can be opened and edited again
const SVG_META = "chart-studio-project";
function projectFromSVG(text) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const m = doc.getElementById(SVG_META);
  if (!m) throw new Error("this SVG wasn't exported by Chart Studio, so it has no chart inside to edit");
  return JSON.parse(m.textContent);
}
// the first pie sample stored shares (Housing = 32 with a % suffix), so "Value" labels matched "Percent";
// an unedited copy of it is swapped for the current sample, which stores money amounts
const OLD_PIE_SAMPLE = '[["Category","Share"],["Housing","32"],["Food","18"],["Transport","14"],["Health","9"],["Leisure","8"],["Education","7"],["Other","12"]]';
function upgradeSample(p) {
  if (p.template !== "pie" || JSON.stringify(p.data) !== OLD_PIE_SAMPLE) return p;
  const smp = window.SAMPLES.pie, st = { ...p.settings };
  if (st.suffix === "%") delete st.suffix;
  if (st.subtitle === "Share of monthly spending, %") st.subtitle = smp.settings.subtitle;
  return { ...p, data: clone(smp.data), bindings: clone(smp.bindings), settings: { prefix: smp.settings.prefix, ...st } };
}
// a timeline edited by hand before Free layout existed opens with Free layout on, so it works exactly as before
function migrateFreeLayout(p) {
  const st = p.settings || {};
  if (p.template === "timeline" && st.freeLayout === undefined && (Object.keys(st.tlEdits || {}).length || Object.keys(st.tlAxis || {}).length)) p.settings = { ...st, freeLayout: true };
  return p;
}
// a streamgraph's written notes kept under settings.notes (before 2026-11-30), or split into letters by a + Note added
// to it, go back under settings.streamNotes: the project's own settings, a Canvas chart's own and each shape's
function migrateNotes(p) {
  p.settings = FL.migrateNotes(p.settings);
  for (const it of (p.playground && p.playground.items) || []) {
    if (it.chart && it.chart.settings) it.chart.settings = FL.migrateNotes(it.chart.settings);
    for (const sh of it.shapes || []) if (sh.settings) sh.settings = FL.migrateNotes(sh.settings);
  }
  return p;
}
function openProject(p) {
  // a chart kind this copy doesn't have (the web edition leaves some out): a fresh chart instead of a broken one
  if (!FL.templates[p.template]) { toast(`This chart's kind (${p.template}) isn't available here.`); p = newProject("bar"); }
  activeSheet = null;
  const fresh = !inst || p.template !== (project && project.template);
  project = migrateNotes(migrateFreeLayout({ size: "responsive", ...clone(upgradeSample(p)) }));
  db.projects[project.id] = project; db.current = project.id; store.write(db);
  if (inst && fresh) { inst.destroy(); inst = null; }
  renderSizeSeg();
  resetHistory();
  refresh({ settings: true, bindings: true, grid: true });
  if (project.link) refreshLinked(false);
}

// ------------------------------------------------------------------ export
function download(name, blob) {
  const a = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function doExport(kind) {
  if (kind !== "json" && !licenceOk()) return;
  // a GIF is what the Canvas plays, so from the Preview it goes there
  if ((kind === "gif" || kind === "mp4" || kind === "scroll") && view !== "canvas" && window.StudioPlayground) setView("canvas");
  if (view === "canvas" && kind !== "json" && window.StudioPlayground) return window.StudioPlayground.exportAs(kind);
  const base = slug(project.settings.title || project.name);
  if (kind === "json") { download(base + ".chart.json", new Blob([JSON.stringify(project, null, 1)], { type: "application/json" })); return; }
  if (kind === "svg" || kind === "png") {
    if (view !== "preview") setView("preview");
    await new Promise(r => setTimeout(r, Math.max(50, +((project.settings || {}).animDuration ?? 600)) + 120));
    const svg = inst.toSVG();
    if (kind === "svg") {
      // the project rides along inside the SVG, so "Open chart file…" can bring the chart back to edit
      const meta = JSON.stringify({ ...project, libraryId: undefined }).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      download(base + ".svg", new Blob([svg.replace(/<\/svg>\s*$/, `<metadata id="${SVG_META}">${meta}</metadata>\n</svg>`)], { type: "image/svg+xml" }));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      const k = 2, c = document.createElement("canvas");
      c.width = img.width * k; c.height = img.height * k;
      const g = c.getContext("2d"); g.scale(k, k); g.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob(b => download(base + ".png", b), "image/png");
    };
    img.onerror = () => toast("Could not render the PNG.");
    img.src = url;
    return;
  }
  if (kind === "html") {
    let runtime;
    try { runtime = (await (await fetch("units.js", { cache: "no-store" })).text()) + "\n" + (await (await fetch("charts.js", { cache: "no-store" })).text()); }
    catch (e) { toast("Open the studio through its launcher (Open Chart Studio.bat) so it can read charts.js for the export."); return; }
    const needSankey = project.template === "sankey";
    // map exports carry their outlines inline (only maps do, so other embeds stay small)
    let geo = "";
    const pic = !!FL.templates[project.template].picture;
    const geoFile = { map: "geo/india-states.js", world: "geo/world-countries.js" }[project.template] || (pic && /^(india|state:)/.test(project.settings.icon || "") ? "geo/india-states.js" : null);
    if (geoFile) {
      try { geo = await (await fetch(geoFile, { cache: "no-store" })).text(); }
      catch (e) { toast(`Could not read ${geoFile} for the export.`); return; }
      geo = `<script>\n${geo.replace(/<\/script/gi, "<\\/script")}\n<\/script>\n`;
    }
    // a picture from the Canvas carries the Canvas runtime (its drawings and icons) as well
    if (pic) {
      try { for (const f of ["pg-icons.js", "playground-render.js", "pg-scenes.js"]) geo += `<script>\n${(await (await fetch(f, { cache: "no-store" })).text()).replace(/<\/script/gi, "<\\/script")}\n<\/script>\n`; }
      catch (e) { toast("Could not read the Canvas runtime for the export."); return; }
    }
    const { id, created, updated, ...rest } = project;
    const json = JSON.stringify({ ...rest, size: undefined }).replace(/</g, "\\u003c");
    const title = (project.settings.title || project.name).replace(/[<&]/g, "");
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>html,body{margin:0;background:transparent}</style>
<script src="${D3_SRC}"><\/script>
${needSankey ? `<script src="${SANKEY_SRC}"><\/script>\n` : ""}</head>
<body>
<div id="chart"></div>
${geo}<script>
${runtime.replace(/<\/script/gi, "<\\/script")}
<\/script>
<script>
FL.mount(document.getElementById("chart"), ${json}, { embed: true, still: true });
<\/script>
</body>
</html>
`;
    download(base + ".html", new Blob([html], { type: "text/html" }));
    $("#embedCode").value = `<iframe src="${base}.html" title="${title.replace(/"/g, "&quot;")}" data-chart-studio loading="lazy" style="width:100%;height:520px;border:0"></iframe>
<script>addEventListener("message",function(e){var h=e.data&&e.data.chartStudioHeight;if(!h)return;document.querySelectorAll("iframe[data-chart-studio]").forEach(function(f){if(f.contentWindow===e.source)f.style.height=h+"px"})});<\/script>`;
    $("#dlgEmbed").showModal();
  }
}

// ------------------------------------------------------------------ chrome
// ---- a chart from the Canvas, worked on in the Preview. It becomes the Preview chart (its sheet the ★ main sheet),
// and its box on the canvas follows it, so every change shows there; the chart the Preview showed before stays on
// the canvas as a chart of its own. A bar over the preview says so and leads back.
let editingFrom = null;
const canvasItem = id => ((project.playground && project.playground.items) || []).find(i => i.id === id);
const fromCanvas = () => { const it = editingFrom && canvasItem(editingFrom); return it && it.type === "chart" && (!it.chart || it.chart.follow !== false) ? it : null; };
function takeToPreview(id) {
  const SP = window.StudioPlayground, it = canvasItem(id);
  if (!it || it.type !== "chart") return;
  const c = it.chart || {};
  if (c.follow === false) {
    const sid = c.sheet || "main", t = sid !== "main" && extraSheets().find(x => x.id === sid);
    if (t && project.link && !confirm(`The ★ main sheet comes from the dataset “${project.link.title}”. This chart draws “${t.name}”, which becomes the main sheet. Unlink the dataset and go on?`)) return;
    if (t) {
      project.link = null;
      const old = { id: "t" + uid(), name: mainName(), data: project.data };
      SP.keepPreviewChart(old.id);
      project.sheetName = t.name; project.data = t.data;
      SP.swapSheetRefs(t.id, old.id);
      project.tables = extraSheets().filter(x => x.id !== t.id).concat(old);
    } else SP.keepPreviewChart("main");
    project.template = c.template || project.template;
    project.bindings = JSON.parse(JSON.stringify(c.bindings || FL.autoBind(project.template, project.data, null)));
    project.settings = JSON.parse(JSON.stringify(c.settings || {}));
    it.chart = { follow: true };
  }
  editingFrom = id; activeSheet = null;
  commit(null, { settings: true, bindings: true, grid: true, tplChanged: true });
  setView("preview");
}
// the Preview's chart and the shapes it becomes on the Canvas: a click puts that shape in the Preview to work on
function renderShapeStrip() {
  const bar = $("#shapeStrip"), SP = window.StudioPlayground; if (!bar) return;
  const info = view === "preview" && SP && SP.shapesInfo ? SP.shapesInfo() : null;
  bar.hidden = !info;
  if (!info) return;
  bar.textContent = "";
  el("b", { textContent: "Shapes of this chart" }, bar);
  info.names.forEach((name, i) => {
    const b = el("button", { type: "button", className: "chip" + (i === info.at ? " on" : ""), textContent: `${i + 1} ${name}`, title: i === info.at ? "The shape you are working on" : "Work on this shape" }, bar);
    b.onclick = () => { if (i !== info.at) SP.shapeToPreview(i); };
  });
  const add = el("button", { type: "button", className: "chip add", textContent: "+ Next shape", title: "Pick the kind of chart this one becomes next" }, bar);
  add.onclick = () => openTemplates("shape");
  el("span", { textContent: `You are working on shape ${info.at + 1}. When each one plays is set on the Canvas.` }, bar);
  const go = el("button", { type: "button", className: "btn small", textContent: "Open the Canvas" }, bar);
  go.onclick = () => setView("canvas");
}
function renderFromCanvas() {
  renderShapeStrip();
  const bar = $("#fromCanvas"); if (!bar) return;
  const it = view === "preview" && fromCanvas();
  bar.hidden = !it;
  if (!it) return;
  bar.textContent = "";
  el("span", { textContent: "Editing a chart from the Canvas: every change shows there too." }, bar);
  const back = el("button", { type: "button", className: "btn small primary", textContent: "← Back to Canvas" }, bar);
  back.onclick = () => { const id = editingFrom; setView("canvas"); if (window.StudioPlayground) window.StudioPlayground.select([id]); };
}
function setView(v) {
  if (v === "playground") v = "canvas";   // the Playground tab became the Canvas
  if (v === "canvas") editingFrom = null;
  view = v;
  const pp = $("#partPop"); if (pp) pp.hidden = true;
  $$(".tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.view === v)));
  $("#view-preview").hidden = v !== "preview";
  $("#view-data").hidden = v !== "data";
  $("#view-playground").hidden = v !== "canvas";
  document.body.dataset.view = v;
  renderFromCanvas();
  if (v === "preview") { updatePreview(); if (window.StudioDrawer) window.StudioDrawer.refresh("preview"); }
  else if (v === "canvas") { if (window.StudioPlayground) window.StudioPlayground.enter(); }
  else { grid.render(); renderBindings(); $("#gridScroll").focus({ preventScroll: true }); }
}
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 3600); }

$$(".tabs button").forEach(b => b.onclick = () => setView(b.dataset.view));
$("#projName").addEventListener("input", e => { project.name = e.target.value || "Untitled chart"; commit("name"); });
$("#btnTemplate").onclick = () => openTemplates();
$("#btnUndo").onclick = undo;
$("#btnRedo").onclick = redo;
const zoomBtn = $("#btnZoom"), zoomMenu = $("#zoomMenu");
zoomBtn.onclick = e => { e.stopPropagation(); zoomMenu.hidden = !zoomMenu.hidden; };
document.addEventListener("click", e => { if (!zoomMenu.hidden && !zoomMenu.contains(e.target)) zoomMenu.hidden = true; });
$$("[data-zoom]").forEach(b => b.onclick = () => {
  zoomMenu.hidden = true;
  const z = b.dataset.zoom;
  if (z === "view" || z === "axes") startZoomBox(z);
  else if (z === "in") zoomBy(1.5); else if (z === "out") zoomBy(1 / 1.5); else if (z === "fit") setViewZoom(1);
  else if (z === "axesAuto") axesAuto();
});
$("#btnZoomFit").onclick = () => setViewZoom(1);
// Ctrl + mouse wheel over the chart zooms in and out round the pointer
$("#stage").addEventListener("wheel", e => {
  if (!e.ctrlKey || view !== "preview") return;
  e.preventDefault();
  const hr = $("#chartHost").getBoundingClientRect(), k = chartScale();
  setViewZoom(viewZoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), (e.clientX - hr.left) / k, (e.clientY - hr.top) / k, e.clientX, e.clientY);
}, { passive: false });
$("#btnFree").onclick = () => {
  const on = !(project.settings && project.settings.freeLayout);
  project.settings = { ...project.settings, freeLayout: on };
  commit(null, { settings: true });
  toast(on ? "Free layout on: click any part to select it, drag or use the arrows to move it, double-click text to rename." : "Free layout off. Everything you moved or changed stays.");
};
$("#btnUnhide").onclick = () => { if (inst && inst.bringBackParts) inst.bringBackParts(); };
const gridBtn = $("#btnGrid"), gridMenu = $("#gridMenu");
gridBtn.onclick = e => { e.stopPropagation(); gridMenu.hidden = !gridMenu.hidden; };
$$("[data-grid]").forEach(b => b.onclick = () => {
  gridMenu.hidden = true; freeGrid = +b.dataset.grid || 0;
  try { localStorage.setItem("chartstudio.freeGrid", String(freeGrid)); } catch (e) { }
  syncFreeBtn();
});
document.addEventListener("click", e => { if (!gridMenu.hidden && !gridMenu.contains(e.target) && e.target !== gridBtn) gridMenu.hidden = true; });
$("#btnStory").onclick = () => { if (window.StudioPlayground) StudioPlayground.storyFromPreview(); };
const noteBtn = $("#btnNote"), noteMenu = $("#noteMenu");
noteBtn.onclick = e => { e.stopPropagation(); noteMenu.hidden = !noteMenu.hidden; };
$$("[data-note-type]").forEach(b => b.onclick = () => { noteMenu.hidden = true; startNote(b.dataset.noteType); });
document.addEventListener("click", e => { if (!noteMenu.hidden && !noteMenu.contains(e.target) && e.target !== noteBtn) noteMenu.hidden = true; });
$("#btnProjects").onclick = openProjects;
$("#btnNew").onclick = () => { $("#dlgProjects").close(); openProject(newProject("bar")); openTemplates(); };
// a new chart in the same project: the one in Preview stays on the canvas and the new one goes beside it
$("#btnNewHere").onclick = () => {
  $("#dlgProjects").close();
  const SP = window.StudioPlayground;
  if (SP && view !== "canvas") { SP.ensurePreviewChart(); commit("canvas-chart"); }
  // the chart picked next goes beside this one, which stays on the canvas; closing without a pick keeps nothing
  if (SP && SP.shapesSettle()) commit(null, { settings: true, bindings: true, grid: true, tplChanged: true });
  keepNext = true;
  const dlg = $("#dlgTemplates");
  dlg.addEventListener("close", () => setTimeout(() => { keepNext = false; }, 0), { once: true });
  openTemplates();
};
$("#btnImport").onclick = () => $("#projInput").click();
$("#btnSaveLib").onclick = saveToLibrary;
$("#projInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const text = await f.text();
    const p = /\.svg$/i.test(f.name) || /^\s*(<\?xml|<svg)/.test(text) ? projectFromSVG(text) : JSON.parse(text);
    if (!p.template || !p.data) throw new Error("not a Chart Studio project");
    if (!FL.templates[p.template]) throw new Error(`its kind of chart (${p.template}) isn't available here`);
    openFromDialog({ ...p, id: uid(), updated: Date.now() }); toast("Chart opened, ready to edit.");
  }
  catch (err) { toast("Could not open that file: " + err.message); }
};
$("#btnUpload").onclick = () => $("#fileInput").click();
$("#fileInput").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) importFile(f); };
$("#btnPaste").onclick = () => { $("#pasteArea").value = ""; $("#dlgPaste").showModal(); $("#pasteArea").focus(); };
$("#btnPasteGo").onclick = () => { const t = $("#pasteArea").value.trim(); if (!t) return; $("#dlgPaste").close(); replaceData(parseTable(t)); };
$("#btnSaveDs").onclick = () => window.StudioCatalog && window.StudioCatalog.saveFromSheet();
$("#btnSample").onclick = () => { switchTemplate(project.template, true); toast("Loaded the sample data for this template."); };
$("#btnCopyEmbed").onclick = async () => { try { await navigator.clipboard.writeText($("#embedCode").value); toast("Copied."); } catch (e) { $("#embedCode").select(); document.execCommand("copy"); toast("Copied."); } };
$$("dialog [data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());
$$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
// one Library: the dialogs for charts and for datasets switch to each other from their tabs
$$("[data-lib]").forEach(b => b.onclick = () => {
  b.closest("dialog").close();
  if (b.dataset.lib === "datasets") { if (window.StudioCatalog) window.StudioCatalog.openCatalog(); }
  else openProjects();
});
// the Data tab's row and column tools: a menu above the sheet, and the same menu on right-click
const rowsBtn = $("#btnRowsCols"), rowsMenu = $("#rowsMenu");
rowsBtn.onclick = e => { e.stopPropagation(); rowsMenu.style.cssText = ""; rowsMenu.hidden = !rowsMenu.hidden; rowsBtn.setAttribute("aria-expanded", String(!rowsMenu.hidden)); };
$("#gridScroll").addEventListener("contextmenu", e => {
  const td = e.target.closest("td[data-r]"); if (!td) return;
  e.preventDefault();
  const r = +td.dataset.r, c = +td.dataset.c, n = grid.norm();
  if (r < n.r0 || r > n.r1 || c < n.c0 || c > n.c1) { grid.sel = { r, c, r2: r, c2: c }; grid.paintSel(); }
  rowsMenu.hidden = false;
  rowsMenu.style.cssText = `position:fixed;left:${Math.min(innerWidth - 300, e.clientX)}px;top:${Math.min(innerHeight - 330, e.clientY)}px;right:auto`;
});
rowsMenu.addEventListener("click", e => { if (e.target.closest("[data-op]")) rowsMenu.hidden = true; });
document.addEventListener("click", e => { if (!rowsMenu.hidden && !rowsMenu.contains(e.target) && e.target !== rowsBtn) rowsMenu.hidden = true; });
const exportBtn = $("#btnExport"), exportMenu = $("#exportMenu");
exportBtn.onclick = e => { e.stopPropagation(); exportMenu.hidden = !exportMenu.hidden; exportBtn.setAttribute("aria-expanded", String(!exportMenu.hidden)); };
document.addEventListener("click", () => { exportMenu.hidden = true; exportBtn.setAttribute("aria-expanded", "false"); });
$$("[data-export]").forEach(b => b.onclick = () => { exportMenu.hidden = true; doExport(b.dataset.export); });
document.addEventListener("keydown", e => {
  const typing = e.target.closest("input, textarea, select") && e.target.id !== "gridScroll";
  if (typing) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
});
// dropping a file anywhere loads it into the sheet
document.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
document.addEventListener("drop", e => {
  const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault();
  importFile(f).then(() => setView("data"));
});

// ------------------------------------------------------------------ datasets: linked charts
const isFreshProject = () => /^untitled/i.test(project.name) || Object.values(window.SAMPLES).some(x => x.name === project.name);
function linkDataset(link, rows) {
  const fresh = isFreshProject();
  project.link = link;
  delete project.prep;
  keepOnCanvas("copy");
  project.data = tidy(rows.map(r => r.map(v => (v == null ? "" : String(v)))));
  project.bindings = FL.autoBind(project.template, project.data, null, { values: false });
  if (fresh) {
    const st = pickShared(project.settings, true);
    st.title = link.title || ""; if (link.unit) st.subtitle = link.unit; if (link.source) st.source = link.source;
    project.settings = st;
    project.name = link.title || project.name;
  }
  grid.sel = { r: 0, c: 0, r2: 0, c2: 0 };
  placeKept();
  commit(null, { grid: true, bindings: true, settings: true });
  setView("data");
  toast(`This chart now uses the dataset “${link.title}” and refreshes when it gets a new version.`);
}
// names of the columns each binding points at, so they can be found again after the columns move
function boundNames(head) {
  const out = {};
  for (const [k, v] of Object.entries(project.bindings || {})) out[k] = Array.isArray(v) ? v.map(i => head[i]) : v == null ? null : head[v];
  return out;
}
function remapByName(names, head) {
  const nb = {}, lost = [];
  for (const [k, v] of Object.entries(names)) {
    if (Array.isArray(v)) { nb[k] = v.map(n => head.indexOf(n)).filter(i => i >= 0); if (nb[k].length < v.length) lost.push(...v.filter(n => !head.includes(n))); }
    else if (v == null) nb[k] = null;
    else { const i = head.indexOf(v); nb[k] = i >= 0 ? i : null; if (i < 0) lost.push(v); }
  }
  return { bindings: nb, lost };
}
async function refreshLinked(force) {
  if (!project.link || !window.StudioCatalog) { renderLinkBanner(); return; }
  const pid = project.id;
  let r;
  try { r = await window.StudioCatalog.refreshProject(project, force); } catch (e) { r = { error: "Could not read the dataset: " + e.message }; }
  if (!r || project.id !== pid || !project.link) return;
  project.link.missing = !!r.missing;
  project.link.error = r.error || null;
  if (r.meta) { project.link.licence = r.meta.licence || null; project.link.title = r.meta.title; project.link.source = r.meta.source; }
  if (r.rows) {
    const names = boundNames(project.data[0] || []);
    project.data = tidy(r.rows.map(row => row.map(v => (v == null ? "" : String(v)))));
    const { bindings, lost } = remapByName(names, project.data[0] || []);
    project.bindings = bindings;
    project.link.loadedVersion = r.meta.latest;
    commit(null, { grid: true, bindings: true });
    if (lost.length) toast(`Updated from “${r.meta.title}”, but ${lost.join(", ")} ${lost.length > 1 ? "are" : "is"} no longer in it. Pick the columns again in the Data tab.`);
    else if (r.changed) toast(`Updated from “${r.meta.title}” (version ${r.meta.latest}).`);
  } else save();
  renderLinkBanner();
  updateLicBadge();
}
function renderLinkBanner() {
  const b = $("#linkBanner");
  if (!b) return;
  const L = project.link;
  b.hidden = !L;
  b.textContent = "";
  if (!L) return;
  const txt = el("span", null, b);
  txt.appendChild(document.createTextNode("Linked to the dataset "));
  el("b", { textContent: `“${L.title}”` }, txt);
  txt.appendChild(document.createTextNode(` (version ${L.loadedVersion}). It refreshes when the dataset gets a new version; the sheet is read-only. `));
  if (window.StudioCatalog) window.StudioCatalog.licBadge(b, L.licence);
  if (L.missing) el("span", { className: "link-warn", textContent: " The dataset is no longer in the catalog; the last copy is kept." }, b);
  if (L.error) el("span", { className: "link-warn", textContent: " " + L.error }, b);
  const acts = el("span", { className: "link-acts" }, b);
  const cat = el("button", { className: "btn small", textContent: "Catalog" }, acts);
  cat.onclick = () => window.StudioCatalog && window.StudioCatalog.openCatalog();
  const un = el("button", { className: "btn small", textContent: "Unlink" }, acts);
  un.onclick = () => { if (!confirm("Unlink this chart? It keeps the current data, which you can then edit by hand, but it stops refreshing.")) return; project.link = null; commit(null, { grid: true }); toast("Unlinked. The sheet can be edited again."); };
}
function updateLicBadge() {
  const b = $("#licBadge");
  if (!b) return;
  const lic = project.link && project.link.licence;
  const st = lic ? lic.status : null;
  b.hidden = !project.link || st === "open";
  b.className = "lic lic-" + (st || "unknown");
  b.textContent = st === "restricted" ? `Restricted data${lic.name ? ": " + lic.name : ""}` : "Data licence not checked";
}
// before an export: a chart built on restricted data asks first
function licenceOk() {
  const lic = project.link && project.link.licence;
  if (!lic || lic.status !== "restricted") return true;
  return confirm(`This chart uses “${project.link.title}”, marked restricted${lic.name ? " (" + lic.name + ")" : ""}. Exports are for your own use until you have permission to publish. Export anyway?`);
}

// what the other parts of the studio (catalog, drawer, playground, assistant) need from the editor
window.Studio = { paneTabs, setPaneTab: (id, tab) => { paneTab[id] = tab; }, get project() { return project; }, get view() { return view; }, commit: (key, o) => commit(key, o), undo, switchTemplate, pickShared, openTemplates,
  sheets: sheetsList, addSheet, takeToPreview, previewSize, editCell, importAsSheets, readSheetsFromFile, setActiveSheet, get activeSheet() { return activeSheet || "main"; }, bindingClass, mainName, toast, setView, download,
  linkDataset, refreshLinked, projects: () => Object.values(db.projects), previewPicRef: () => inst && inst.lastPicRef || null, openProjectById: id => db.projects[id] && openProject(db.projects[id]) };

// ------------------------------------------------------------------ start
if (!window.d3) {
  document.body.innerHTML = '<p style="padding:2em;font:16px system-ui">Chart Studio needs an internet connection the first time to load its charting library (d3).</p>';
  return;
}
const startP = db.current && db.projects[db.current] ? db.projects[db.current] : newProject("bar");
openProject(startP);
if (location.hash === "#data") setView("data");
else if (/^#playground/.test(location.hash)) setView("canvas");
else if (location.hash === "#canvas") setView("canvas");
else if (location.hash === "#datasets") addEventListener("load", () => window.StudioCatalog && window.StudioCatalog.openCatalog());
else if (location.hash === "#templates") openTemplates();
})();
