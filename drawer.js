/* Chart Studio — the data drawer: the sheet shown under the Preview chart, so the numbers stay in view while you
   work on the chart. It marks the columns the chart uses and lets you edit cells in place (they go through app.js,
   with undo, and the chart redraws straight away).

   create(host, opts) → { refresh() }
   opts.key           where its open/closed state and height are remembered
   opts.describe(id)  → { line: [text], roles: { col: { label, cls } } } */
(function () {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props, parent) => { const n = document.createElement(tag); if (props) Object.assign(n, props); if (parent) parent.appendChild(n); return n; };
const ST = () => window.Studio;
const MAX_ROWS = 400;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem("chartstudio.drawer." + k)); return v == null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem("chartstudio.drawer." + k, JSON.stringify(v)); } catch (e) { } };

function create(host, opts) {
  const st = load(opts.key, { open: opts.startOpen !== false, h: 230 });
  let picked = null; // a sheet the user clicked in the tabs (else the main sheet)
  const root = el("div", { className: "drawer" + (st.open ? "" : " closed") }, host);
  const grip = el("div", { className: "dr-grip", title: "Drag to resize" }, root);
  const bar = el("div", { className: "dr-bar" }, root);
  const toggle = el("button", { type: "button", className: "dr-toggle" }, bar);
  const tabs = el("div", { className: "dr-tabs" }, bar);
  const info = el("span", { className: "dr-info" }, bar);
  el("span", { className: "spacer" }, bar);
  const btns = el("div", { className: "dr-btns" }, bar);
  const body = el("div", { className: "dr-body" }, root);
  const line = el("div", { className: "dr-line" }, body);
  const scroll = el("div", { className: "dr-scroll" }, body);
  const table = el("table", { className: "dr-table" }, scroll);
  body.style.height = st.h + "px";

  const setOpen = o => { st.open = o; save(opts.key, st); root.classList.toggle("closed", !o); refresh(); };
  toggle.onclick = () => setOpen(!st.open);
  // resizing by the top edge
  grip.addEventListener("pointerdown", e => {
    if (!st.open) return;
    const y0 = e.clientY, h0 = body.offsetHeight;
    grip.setPointerCapture(e.pointerId);
    const mv = ev => { body.style.height = Math.max(90, Math.min(innerHeight * 0.7, h0 + y0 - ev.clientY)) + "px"; };
    const up = () => { grip.removeEventListener("pointermove", mv); grip.removeEventListener("pointerup", up); st.h = body.offsetHeight; save(opts.key, st); };
    grip.addEventListener("pointermove", mv); grip.addEventListener("pointerup", up);
  });

  const current = () => picked && ST().sheets().some(t => t.id === picked) ? picked : "main";
  function refresh() {
    if (!host.isConnected || host.closest("[hidden]")) return;
    const sheets = ST().sheets(), id = current(), sh = sheets.find(t => t.id === id) || sheets[0];
    const data = sh.data || [[]];
    toggle.textContent = (st.open ? "▾ " : "▸ ") + "Data";
    toggle.title = st.open ? "Hide the data" : "Show the data under the picture";
    tabs.textContent = "";
    for (const t of sheets) {
      const b = el("button", { type: "button", className: "dr-tab" + (t.id === id ? " on" : ""), title: t.main ? "The main sheet (feeds the chart)" : t.title || t.name }, tabs);
      if (t.main) el("span", { className: "sheet-star", textContent: "★" }, b);
      b.append(t.name);
      b.onclick = () => { picked = t.id; if (!st.open) setOpen(true); else refresh(); };
    }
    const nRows = Math.max(0, data.length - 1), nCols = Math.max(0, ...data.map(r => r.length));
    info.textContent = [sh.title, sh.source ? "from " + sh.source : "", `${nRows} rows × ${nCols} columns`].filter(Boolean).join(" · ");
    btns.textContent = "";
    const open = el("button", { type: "button", className: "btn small", textContent: "Open in Data tab", title: "Edit this sheet with the full spreadsheet tools" }, btns);
    open.onclick = () => { ST().setView("data"); ST().setActiveSheet(id); };
    if (!st.open) return;
    const d = opts.describe(id);
    line.textContent = d.line.join("");
    drawTable(id, data, d);
  }
  function drawTable(id, data, d) {
    const keepTop = scroll.scrollTop, keepLeft = scroll.scrollLeft;
    table.textContent = "";
    const head = data[0] || [], cols = Math.max(1, ...data.map(r => r.length)), roles = d.roles || {};
    const thead = el("thead", {}, table), tr = el("tr", {}, thead);
    el("th", { className: "dr-corner" }, tr);
    for (let c = 0; c < cols; c++) {
      const th = el("th", {}, tr);
      const role = roles[c];
      if (role) { th.classList.add("role", role.cls); el("span", { className: "dr-role", textContent: role.label }, th); }
      el("span", { className: "dr-colname", textContent: String(head[c] == null ? "" : head[c]) || "(no name)" }, th);
      th.ondblclick = () => editCell(th, id, 0, c);
    }
    const tbody = el("tbody", {}, table);
    const n = Math.min(data.length - 1, MAX_ROWS);
    for (let r = 1; r <= n; r++) {
      const row = data[r] || [];
      const tr2 = el("tr", {}, tbody);
      el("th", { textContent: r }, tr2);
      for (let c = 0; c < cols; c++) {
        const v = row[c] == null ? "" : String(row[c]);
        const td = el("td", { textContent: v }, tr2);
        if (roles[c]) td.classList.add(roles[c].cls);
        if (v !== "" && isFinite(+v.replace(/[,\s%₹$]/g, ""))) td.classList.add("num");
        td.ondblclick = () => editCell(td, id, r, c);
      }
    }
    const foot = el("tr", { className: "dr-foot" }, tbody);
    const ftd = el("td", { colSpan: cols + 1 }, foot);
    if (data.length - 1 > MAX_ROWS) ftd.append(`Showing the first ${MAX_ROWS} of ${data.length - 1} rows. `);
    const add = el("button", { type: "button", className: "linkish", textContent: "+ Add a row" }, ftd);
    add.onclick = () => ST().editCell(id, data.length, 0, "");
    ftd.append(" · Double-click a cell to change it.");
    scroll.scrollTop = keepTop; scroll.scrollLeft = keepLeft;
  }
  function editCell(cell, id, r, c) {
    if (cell.querySelector("input")) return;
    const old = cell.textContent;
    cell.textContent = "";
    const inp = el("input", { type: "text", value: old, className: "dr-input", spellcheck: false }, cell);
    inp.focus(); inp.select();
    let done = false;
    const finish = ok => {
      if (done) return; done = true;
      if (ok && inp.value !== old) { if (!ST().editCell(id, r, c, inp.value)) cell.textContent = old; }
      else cell.textContent = old;
    };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); finish(true); } else if (e.key === "Escape") finish(false); };
    inp.onblur = () => finish(true);
  }
  return { refresh };
}

// ---- under the Preview chart: the main sheet, with the chart's columns marked the same way as in the Data tab
const drawers = {};
function attachPreview() {
  const host = $("#view-preview .stage-wrap");
  if (!host || drawers.preview) return;
  // under the Preview chart the sheet starts closed (▸ Data opens it); the Data tab has the full sheet
  drawers.preview = create(host, {
    key: "preview-closed", startOpen: false,
    describe(id) {
      if (id !== "main") return { line: ["The chart uses the ★ main sheet. Use “Open in Data tab” and “Use for the chart” to switch."] };
      const roles = {};
      const data = ST().project.data || [[]];
      for (let c = 0; c < (data[0] || []).length; c++) { const b = ST().bindingClass(c); if (b) roles[c] = { label: b.label, cls: "bind-" + b.cls }; }
      return { roles, line: Object.keys(roles).length ? ["Coloured columns feed the chart. Change a number and watch the chart move."] : ["No columns are picked for the chart yet: choose them in the Data tab."] };
    },
  });
}
function refresh(which) {
  if (which === "preview") { attachPreview(); if (drawers.preview) drawers.preview.refresh(); }
}
window.StudioDrawer = { refresh };
if (ST() && ST().view === "preview") refresh("preview");
})();
