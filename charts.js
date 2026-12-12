/* Chart Studio runtime.
   Renders a project ({template, data, bindings, settings}) into a responsive, animated chart with a header,
   controls, legend, tooltips and footer. The editor uses it for the live preview, and exported embeds inline
   this whole file, so it depends on nothing but d3 (and d3-sankey for the sankey template). */
(function (global) {
"use strict";
const d3 = global.d3;

// ------------------------------------------------------------------ themes, palettes, fonts
// Categorical orders are validated as sets (see svgpipe/themes.py); they are never cycled. Groups past the
// palette's length get the neutral "other" colour and the editor warns about it.
const LIGHT = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
const DARK = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"];
const NEON = ["#2ecc8a", "#f08a24", "#e8366d", "#2fa8f0", "#c8c030", "#a259e6", "#f5f5f5", "#8d8c84"];
// eight more hues for the "Extended" palette. Past eight, colours get harder to tell apart, so this is an
// opt-in for charts that genuinely need more groups; labels or a legend should carry identity too.
const LIGHT_EXT = ["#0f8b8d", "#8d5b2c", "#23395d", "#7c8a1c", "#9c4f96", "#5b7083", "#6aa84f", "#5bb4e5"];
const DARK_EXT = ["#26a6a8", "#b07d4a", "#7d93b0", "#9aa83a", "#c072b9", "#8b9aab", "#8fd15a", "#6cc3f0"];
const NEON_EXT = ["#7fd1c7", "#ffb4a2", "#b8a1ff", "#ffd166", "#06d6a0", "#ef476f", "#c9ada7", "#90e0ef"];
const THEMES = {
  light: { label: "Light", bg: "#ffffff", bg2: null, surface: "#ffffff", ink: "#0b0b0b", ink2: "#52514e", muted: "#8a8984",
    grid: "#e6e5e1", axis: "#a9a8a2", pal: LIGHT, ext: LIGHT_EXT, other: "#b5b4ae", btn: "#f1f0ec" },
  dark: { label: "Dark", bg: "#1a1a19", bg2: null, surface: "#1a1a19", ink: "#ffffff", ink2: "#c3c2b7", muted: "#8d8c84",
    grid: "#2e2e2c", axis: "#5a5a56", pal: DARK, ext: DARK_EXT, other: "#5c5b57", btn: "#2a2a28" },
  midnight: { label: "Midnight", bg: "#2b0f30", bg2: "#4d1a45", surface: "#3a1440", ink: "#ffffff", ink2: "#e7d3ea", muted: "#b79ac0",
    grid: "#5f2f5c", axis: "#8a5a86", pal: NEON, ext: NEON_EXT, other: "#7d5a80", btn: "#4a1d4c" },
};
const PALETTES = {
  default: null,
  cbsafe: ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#56B4E9", "#CC79A7"],
  grey: ["#1a1a1a", "#4d4d4d", "#7a7a7a", "#a3a3a3", "#c2c2c2", "#dcdcdc"],
  tableau: ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac"],
};
// the categorical colours a chart will use for these settings
function paletteFor(s) {
  const theme = THEMES[s.theme] || THEMES.light;
  let pal = s.palette === "custom" ? String(s.customColors || "").split(/[\s,]+/).map(c => c.trim()).filter(c => /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c)).map(c => c[0] === "#" ? c : "#" + c)
    : s.palette === "extended" ? theme.pal.concat(theme.ext)
    : PALETTES[s.palette] || theme.pal;
  return pal.length ? pal : theme.pal;
}
// fonts, grouped as the font menus show them; each has stand-ins, so a computer without it still shows something close
// (pg-beats.js keeps the same list for pages without this file)
const FONT_GROUPS = [
  ["Plain", [["system", "System UI", "system-ui, 'Segoe UI', Roboto, Arial, sans-serif"], ["segoe", "Segoe UI", "'Segoe UI', system-ui, sans-serif"], ["arial", "Arial", "Arial, Helvetica, sans-serif"],
    ["helvetica", "Helvetica", "'Helvetica Neue', Helvetica, Arial, sans-serif"], ["calibri", "Calibri", "Calibri, Carlito, 'Segoe UI', sans-serif"], ["candara", "Candara", "Candara, 'Segoe UI', sans-serif"],
    ["corbel", "Corbel", "Corbel, 'Segoe UI', sans-serif"], ["trebuchet", "Trebuchet", "'Trebuchet MS', 'Segoe UI', sans-serif"], ["verdana", "Verdana", "Verdana, Geneva, sans-serif"],
    ["tahoma", "Tahoma", "Tahoma, Verdana, sans-serif"], ["century", "Century Gothic", "'Century Gothic', 'Avenir Next', Futura, sans-serif"], ["franklin", "Franklin Gothic", "'Franklin Gothic Medium', 'Arial Narrow', sans-serif"],
    ["bahnschrift", "Bahnschrift (narrow)", "Bahnschrift, 'DIN Alternate', 'Arial Narrow', sans-serif"], ["impact", "Heavy (Arial Black)", "'Arial Black', 'Segoe UI Black', Impact, sans-serif"], ["impactc", "Impact", "Impact, 'Arial Narrow Bold', sans-serif"]]],
  ["With serifs", [["georgia", "Georgia", "Georgia, 'Times New Roman', serif"], ["times", "Times New Roman", "'Times New Roman', Times, serif"], ["cambria", "Cambria", "Cambria, Georgia, serif"],
    ["constantia", "Constantia", "Constantia, Georgia, serif"], ["palatino", "Palatino", "'Palatino Linotype', Palatino, 'Book Antiqua', serif"], ["garamond", "Garamond", "Garamond, 'EB Garamond', Georgia, serif"],
    ["bookman", "Bookman", "'Bookman Old Style', Bookman, Georgia, serif"], ["rockwell", "Rockwell (slab)", "Rockwell, 'Roboto Slab', 'Courier New', serif"]]],
  ["Typewriter", [["mono", "Consolas", "Consolas, 'Courier New', monospace"], ["courier", "Courier New", "'Courier New', Courier, monospace"], ["lucida", "Lucida Console", "'Lucida Console', Monaco, monospace"]]],
  ["Handwritten", [["print", "Segoe Print", "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive"], ["script", "Segoe Script", "'Segoe Script', 'Brush Script MT', cursive"], ["inkfree", "Ink Free", "'Ink Free', 'Segoe Print', cursive"], ["comic", "Comic Sans", "'Comic Sans MS', 'Comic Neue', cursive"]]],
];
const FONTS = Object.fromEntries(FONT_GROUPS.flatMap(g => g[1].map(f => [f[0], f[2]])));
FONTS.segoe = "'Segoe UI', Arial, sans-serif";
// the kinds of words that can each have a font of their own: setting key, CSS name, what the menu calls it
const FONT_PARTS = [["fontTitle", "title", "Title"], ["fontSub", "sub", "Kicker and subtitle"], ["fontAxis", "axis", "Axes: numbers, names and titles"], ["fontLabels", "labels", "Words on the chart: labels, values, names"], ["fontLegend", "legend", "Key"], ["fontFoot", "foot", "Source and footer"], ["fontNotes", "notes", "Notes and call-outs"]];
const FONT_OPTIONS = FONT_GROUPS.flatMap(g => g[1].map(f => [f[0], f[1]]));

// ------------------------------------------------------------------ small utilities
const str = v => (v == null ? "" : String(v).trim());
// two kinds of notes: a streamgraph's written ones ("date | stream | text", settings.streamNotes) and the notes put on
// any chart with + Note (settings.notes, a list). Before 2026-11-30 the streamgraph kept its text in settings.notes
// too, and a + Note added to such a chart split that text into single letters; both are read back here
const cardNotes = s => s && Array.isArray(s.notes) ? s.notes.filter(n => n && typeof n === "object") : [];
const streamNotesOf = s => !s ? "" : s.streamNotes != null ? String(s.streamNotes) : typeof s.notes === "string" ? s.notes
  : Array.isArray(s.notes) ? s.notes.filter(n => typeof n === "string").join("") : "";
// settings saved the old way, put right: the written notes under streamNotes, only real notes left in notes
function migrateNotes(s) {
  if (!s || typeof s !== "object" || s.notes == null || (Array.isArray(s.notes) && s.notes.every(n => n && typeof n === "object"))) return s;
  const text = streamNotesOf(s), out = { ...s }, real = cardNotes(s);
  if (s.streamNotes == null && text) out.streamNotes = text;
  if (real.length) out.notes = real; else delete out.notes;
  return out;
}
const colName = i => { let s = ""; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

function parseNum(v) {
  if (typeof v === "number") return v;
  let s = str(v);
  if (!s) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/−/g, "-").replace(/[,\s$€£₹¥%]/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
  const n = +s;
  return neg ? -n : n;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function parseDate(v) {
  const s = str(v);
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)) || (m = s.match(/^(\d{4})\/(\d{1,2})(?:\/(\d{1,2}))?$/)))
    return new Date(+m[1], +m[2] - 1, m[3] ? +m[3] : 1);
  if ((m = s.match(/^([A-Za-z]{3})[a-z]*\.?[\s-]+(\d{4})$/))) {
    const i = MONTHS.indexOf(m[1].toLowerCase());
    if (i >= 0) return new Date(+m[2], i, 1);
  }
  if ((m = s.match(/^(\d{4})\s*Q([1-4])$/i))) return new Date(+m[1], (+m[2] - 1) * 3, 1);
  return null;
}

// "number", "year", "date" or "text" for a column of raw cells
function columnType(cells) {
  const vals = cells.map(str).filter(Boolean);
  if (!vals.length) return "empty";
  const share = f => vals.filter(f).length / vals.length;
  if (share(v => /^\d{4}$/.test(v)) === 1 && vals.every(v => +v > 1000 && +v < 3000)) return "year";
  if (share(v => !isNaN(parseNum(v))) >= 0.8) return "number";
  if (share(v => parseDate(v)) >= 0.8) return "date";
  return "text";
}

let _canvas;
function measure(text, size, weight, family) {
  _canvas = _canvas || document.createElement("canvas");
  const c = _canvas.getContext("2d");
  c.font = `${weight || 400} ${size}px ${family}`;
  return c.measureText(text).width;
}
function fit(text, maxW, size, weight, family) {
  if (measure(text, size, weight, family) <= maxW) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (measure(text.slice(0, mid) + "…", size, weight, family) <= maxW) lo = mid; else hi = mid - 1; }
  return lo ? text.slice(0, lo) + "…" : "";
}
function contrastInk(hex) {
  const c = d3.color(hex); if (!c) return "#ffffff";
  const { r, g, b } = c.rgb();
  const lum = [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
  return L > 0.45 ? "#0b0b0b" : "#ffffff";
}
// bar path with only the end away from the baseline rounded; same command structure for every input so
// transitions interpolate cleanly
function rpath(x, y, w, h, r, side) {
  w = Math.max(0, w); h = Math.max(0, h);
  r = Math.max(0, Math.min(r, side === "right" || side === "left" ? Math.min(w, h / 2) : Math.min(h, w / 2)));
  switch (side) {
    case "right": return `M${x},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x}Z`;
    case "left": return `M${x + w},${y}V${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
    case "top": return `M${x},${y + h}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h}Z`;
    default: return `M${x},${y}H${x + w}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}Z`;
  }
}
// a parent's children put in a fixed order of kinds (by class), whatever order updates added them in: an update keeps
// the marks it had and adds new ones after them, so without this, what covers what would depend on the chart's past
function orderKids(node, classes) {
  if (!node) return;
  const rank = n => { const i = classes.findIndex(c => n.classList && n.classList.contains(c)); return i < 0 ? classes.length : i; };
  const kids = [...node.children], sorted = kids.slice().sort((a, b) => rank(a) - rank(b));
  if (sorted.some((n, i) => n !== kids[i])) for (const n of sorted) node.appendChild(n);
}
function layer(parent, cls, tag) {
  let g = parent.select(`:scope > ${tag || "g"}.${cls}`);
  if (g.empty()) g = parent.append(tag || "g").attr("class", cls);
  return g;
}
// ---- signature touches (each chart's own finish): defs with unique ids, and a pointer-free layer redrawn each time
let sigUid = 0;
const clampV = (v, a, b) => Math.max(a, Math.min(b, v));
const sigId = name => `sig-${name}-${++sigUid}`;
const sigDefs = svg => layer(svg, "sigdefs", "defs");
const sigLayer = (svg, cls) => { const g = layer(svg, cls).attr("pointer-events", "none"); g.selectAll("*").remove(); return g; };
// a soft glow behind a mark: the blurred mark under the crisp one
function glowFilter(svg, sd) { const id = sigId("glow"), f = sigDefs(svg).append("filter").attr("id", id).attr("x", "-20%").attr("y", "-40%").attr("width", "140%").attr("height", "180%"); f.append("feGaussianBlur").attr("in", "SourceGraphic").attr("stdDeviation", sd || 3.5).attr("result", "b"); const mg = f.append("feMerge"); mg.append("feMergeNode").attr("in", "b"); mg.append("feMergeNode").attr("in", "SourceGraphic"); return `url(#${id})`; }
// a short labelled pointer at a spot: a ring, a line up (or down) and the words, kept inside [x0, x1]
function storyMark(g, x, y, text, col, o) {
  const up = o.up !== false, L = o.len || 22, fs = o.fs, tw = measure(text, fs, 650, o.font);
  const ty = up ? y - L : y + L, tx = Math.max(o.x0 + tw / 2, Math.min(o.x1 - tw / 2, x));
  g.append("circle").attr("cx", x).attr("cy", y).attr("r", 6.5).attr("fill", "none").attr("stroke", col).attr("stroke-width", 1.6);
  g.append("path").attr("d", `M${x},${y + (up ? -7 : 7)}L${x},${ty + (up ? 4 : -4)}`).attr("stroke", col).attr("stroke-width", 1.2);
  g.append("text").attr("x", tx).attr("y", up ? ty - 2 : ty + fs * 0.9).attr("text-anchor", "middle").attr("font-size", fs).attr("font-weight", 650).attr("font-family", o.font)
    .attr("fill", o.ink).attr("stroke", o.halo).attr("stroke-width", o.halo === "none" ? 0 : 4).attr("paint-order", "stroke").attr("stroke-linejoin", "round").text(text);
}
const numOrNull = v => { if (v == null || str(v) === "") return null; const n = parseNum(v); return Number.isFinite(n) ? n : null; };
// a value scale that honours the author's ${p}Min / ${p}Max / ${p}Step settings; open ends are rounded out
function axisScale(base, lo, hi, s, p, nice) {
  const isLog = typeof base.base === "function", kind = axisKind(s, p);
  let mn = axisNum(s[p + "Min"], kind), mx = axisNum(s[p + "Max"], kind);
  const st = axisNum(s[p + "Step"], kind);
  if (isLog) { if (mn != null && mn <= 0) mn = null; if (mx != null && mx <= 0) mx = null; }
  // a single bound on the wrong side of the data (a maximum below every value) still gives a usable axis
  if (mn != null && mx == null && mn >= hi) { lo = mn; hi = mn + Math.max(1, Math.abs(mn) * 0.1); }
  if (mx != null && mn == null && mx <= lo) { hi = mx; lo = mx - Math.max(1, Math.abs(mx) * 0.1); }
  let a = mn ?? lo, b = mx ?? hi, fa = mn != null, fb = mx != null;
  if (a > b) { [a, b] = [b, a]; [fa, fb] = [fb, fa]; }
  if (a === b) b = a + 1;
  base.domain([a, b]);
  if (nice !== false && !(fa && fb)) { const n = base.copy().nice().domain(); base.domain([fa ? a : n[0], fb ? b : n[1]]); }
  base._step = !isLog && st > 0 ? st : null;
  base._fixed = mn != null || mx != null;
  // units: where its ticks go and how they read
  base._units = kind; base._log = isLog;
  base._at = s[p + "TicksAt"] && UNITS() ? UNITS().parseList(s[p + "TicksAt"], kind) : null;
  base._labels = s[p + "Labels"] && UNITS() ? UNITS().parseLabels(s[p + "Labels"], kind) : null;
  return base;
}
function ticksOf(sc, n) {
  const [a, b] = sc.domain(), st = sc._step;
  if (sc._at && sc._at.length) { const lo = Math.min(a, b), hi = Math.max(a, b), at = sc._at.filter(v => v >= lo - Math.abs(lo) * 1e-9 && v <= hi + Math.abs(hi) * 1e-9); if (at.length) return at; }
  if (!st && sc._units && UNITS()) { const t = UNITS().ticks(Math.min(a, b), Math.max(a, b), sc._units, { log: sc._log, max: n }); if (t.length >= 2) return t; }
  if (st && (b - a) / st <= 80) {
    const out = [];
    for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) out.push(+v.toPrecision(12));
    return out;
  }
  return sc.ticks(n);
}
// min / max / step fields for one axis; the same keys are set by double-clicking the axis in the editor
// (units.js: an axis's numbers can be times, distances, weights or file sizes, written in the unit that reads best;
// its minimum, maximum and step may be typed with units, "10 s", "2 days"; its ticks may be exactly where asked)
const UNITS = () => global.FL_UNITS;
const RANGE = (p, name, note) => [
  { key: p + "Units", label: `${name}: the numbers are`, type: "select", default: "auto", get options() { return UNITS() ? UNITS().OPTIONS : [["auto", "Automatic"]]; },
    help: "Automatic reads the column's name: seconds, minutes or hours are written as times (10 s, 1 min, 1 h, 1 day)." },
  { key: p + "Min", label: `${name}: minimum`, type: "text", default: "", placeholder: "Auto (e.g. 0 or 10 s)" },
  { key: p + "Max", label: `${name}: maximum`, type: "text", default: "", placeholder: "Auto (e.g. 2 days)" },
  { key: p + "Step", label: `${name}: step between ticks`, type: "text", default: "", placeholder: "Auto (e.g. 1 h)", help: note || "Or double-click the axis in the preview." },
  { key: p + "TicksAt", label: `${name}: ticks exactly at`, type: "text", default: "", placeholder: "e.g. 1 min, 1 h, 10 h, 1 day" },
  { key: p + "Labels", label: `${name}: own words for ticks`, type: "textarea", default: "", placeholder: "One per line, e.g.\n1 day = a full day" },
];
// what an axis's numbers are: picked, or guessed from its column's name (s.__guess, set as the chart is drawn)
const axisKind = (s, p) => UNITS() ? UNITS().resolve(s[p + "Units"], s.__guess && s.__guess[p]) : null;
const axisNum = (v, kind) => { const n = numOrNull(v); return n != null ? n : kind && UNITS() ? (x => isFinite(x) ? x : null)(UNITS().parse(v, kind)) : null; };

// space labels (sorted by .y) so neighbours are at least gap(a, b) apart and centres stay within [lo, hi];
// lo / hi may be functions of the label (for labels of different heights)
function spread(items, gap, lo, hi) {
  const L = it => typeof lo === "function" ? lo(it) : lo, Hh = it => typeof hi === "function" ? hi(it) : hi;
  items.sort((a, c) => a.y - c.y);
  for (let i = 0; i < items.length; i++) items[i].y = Math.max(items[i].y, i ? items[i - 1].y + gap(items[i - 1], items[i]) : L(items[i]));
  for (let i = items.length - 1; i >= 0; i--) items[i].y = Math.min(items[i].y, i < items.length - 1 ? items[i + 1].y - gap(items[i], items[i + 1]) : Hh(items[i]));
  return items;
}

function uniqueNames(list) {
  const seen = new Map();
  return list.map(n => { const k = seen.get(n) || 0; seen.set(n, k + 1); return k ? `${n} (${k + 1})` : n; });
}

// ------------------------------------------------------------------ number formatting
function decimalsFor(values) {
  const v = values.filter(Number.isFinite);
  for (let k = 0; k <= 3; k++) if (v.every(x => Math.abs(x * 10 ** k - Math.round(x * 10 ** k)) < 1e-6)) return k;
  return 2;
}
function makeFormat(s, values) {
  const auto = s.decimals === "auto" || s.decimals === "" || s.decimals == null;
  const dec = auto ? decimalsFor(values || []) : Math.max(0, Math.min(6, +s.decimals));
  const base = d3.format(`${s.thousands ? "," : ""}.${dec}f`);
  const f = v => {
    if (v == null || !Number.isFinite(v)) return "–";
    const a = Math.abs(v);
    let out;
    if (s.compact && a >= 1000) {
      const [div, suf] = a >= 1e12 ? [1e12, "T"] : a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : [1e3, "K"];
      const n = a / div;
      out = (auto ? d3.format(n < 10 ? ".1~f" : n < 100 ? ".1~f" : ".0f")(n) : d3.format(`.${dec}f`)(n)) + suf;
    } else out = base(a);
    if (+out.replace(/[^\d.]/g, "") === 0) v = 0;
    return (v < 0 ? "−" : "") + (s.prefix || "") + out + (s.suffix || "");
  };
  f.axis = ticks => {
    if (!s.compact) return makeFormat({ ...s, decimals: decimalsFor(ticks) }, ticks);
    // compact ticks get the decimals each needs in its own unit (500K, 1.5M), with trailing zeros dropped
    const unit = a => a >= 1e12 ? 1e12 : a >= 1e9 ? 1e9 : a >= 1e6 ? 1e6 : a >= 1e3 ? 1e3 : 1;
    const dec = Math.min(2, decimalsFor(ticks.map(v => v / unit(Math.abs(v)))));
    return v => {
      if (v == null || !Number.isFinite(v)) return "–";
      const a = Math.abs(v), u = unit(a);
      return (v < 0 ? "−" : "") + (s.prefix || "") + d3.format(`.${dec}~f`)(a / u) + ({ 1e12: "T", 1e9: "B", 1e6: "M", 1e3: "K" }[u] || "") + (s.suffix || "");
    };
  };
  return f;
}

// ------------------------------------------------------------------ settings shared by every template
const SHARED = [
  { section: "Layout", items: [
    { key: "theme", label: "Theme", type: "select", default: "light", options: [["light", "Light"], ["dark", "Dark"], ["midnight", "Midnight"]] },
    { key: "baseSize", label: "Text size", type: "range", min: 11, max: 22, step: 1, default: 14 },
    { key: "padding", label: "Outer padding", type: "range", min: 0, max: 48, step: 2, default: 20 },
    { key: "height", label: "Chart height", type: "select", default: "auto", options: [["auto", "Automatic"], ["300", "300 px"], ["400", "400 px"], ["500", "500 px"], ["600", "600 px"], ["800", "800 px"]],
      help: "At fixed sizes (square, slide...) automatic fills the frame." },
    { key: "transparent", label: "Transparent background", type: "toggle", default: false },
  ] },
  // one font for all the words; a word (or every word like it) gets its own in Free layout, by double-clicking it.
  // The kinds of words (FONT_PARTS) are set from the popups of the title, an axis, the key and the footer
  { section: "Fonts", items: [
    { key: "font", label: "Font", type: "select", fontPick: true, default: "system", options: FONT_OPTIONS,
      help: "For one word, or every word like it: turn on Free layout and double-click the word." },
  ] },
  { section: "Font parts", items: FONT_PARTS.map(([key, , label]) => ({ key, label: label + " font", type: "select", fontPick: true, default: "", options: [["", "The same as the chart's font"], ...FONT_OPTIONS] })) },
  { section: "Header", items: [
    { key: "kicker", label: "Kicker", type: "text", default: "", placeholder: "Small line above the title" },
    { key: "title", label: "Title", type: "text", default: "" },
    { key: "subtitle", label: "Subtitle", type: "textarea", default: "" },
    { key: "align", label: "Alignment", type: "select", default: "left", options: [["left", "Left"], ["center", "Centre"]] },
  ] },
  { section: "Colours", items: [
    { key: "palette", label: "Palette", type: "select", default: "default", options: [["default", "Theme default (8)"], ["extended", "Extended (16)"], ["tableau", "Tableau (10)"], ["cbsafe", "Colour-blind safe (6)"], ["grey", "Greys, for print (6)"], ["custom", "Custom"]],
      help: "Click any bar, slice, line, node or legend entry in the preview to set its colour." },
    { key: "customColors", label: "Custom colours", type: "text", default: "", placeholder: "#1a73e8, #e8710a, ...", show: s => s.palette === "custom" },
    { key: "colorOverrides", label: "Colour overrides", type: "textarea", default: "", placeholder: "One per line:\nIndia: #e8366d\n*: #2a78d6 (every mark)" },
    { key: "highlight", label: "Highlight", type: "text", default: "", placeholder: "Names, comma separated", help: "Everything else fades back." },
  ] },
  { section: "Number format", items: [
    { key: "prefix", label: "Prefix", type: "text", default: "", placeholder: "$" },
    { key: "suffix", label: "Suffix", type: "text", default: "", placeholder: "%" },
    { key: "decimals", label: "Decimal places", type: "select", default: "auto", options: [["auto", "Automatic"], ["0", "0"], ["1", "1"], ["2", "2"], ["3", "3"]] },
    { key: "compact", label: "Compact (1.2K, 3.4M)", type: "toggle", default: false },
    { key: "thousands", label: "Thousands separator", type: "toggle", default: true },
  ] },
  { section: "Legend & popups", items: [
    { key: "legend", label: "Legend", type: "select", default: "auto", options: [["auto", "Shown when there are two or more names"], ["show", "Always shown, even for one name"], ["hide", "Hidden"]] },
    { key: "tooltips", label: "Popups when you point at a mark", type: "toggle", default: true,
      help: "Point at a bar, line or point in the preview to see one. They show in the interactive HTML export too." },
    // what a popup lists: the chart's own details ("__own") and any columns of the table, ticked by name
    { key: "tipCols", label: "Popups show", type: "colcheck", default: ["__own"], show: s => s.tooltips,
      help: "Tick the columns to show for each mark; untick the chart's own details to show only yours." },
    // needs: shown only once that column is picked in the Data tab
    // "All" shows every row at once: on for pictures; off for the rest, where a map or bars by year would draw each name twice
    { key: "filterAll", label: "An “All” button in the filter", type: "toggle", default: tpl => !!tpl.picture, needs: "filter", help: "Shows every row at once." },
    { key: "filterStart", label: "Filter starts on", type: "select", default: "first", options: [["first", "First value"], ["last", "Last value"], ["all", "All"]], needs: "filter", help: "Which filter button is picked when the chart opens." },
    { key: "filterPlay", label: "Play button for the filter", type: "toggle", default: true },
    { key: "animDuration", label: "Animation (ms)", type: "range", min: 0, max: 2000, step: 50, default: 600 },
  ] },
  { section: "Footer", items: [
    { key: "source", label: "Source name", type: "text", default: "" },
    { key: "sourceUrl", label: "Source link", type: "text", default: "", placeholder: "https://" },
    { key: "note", label: "Note", type: "textarea", default: "" },
  ] },
];

// Free layout: per chart; "Tidy up" puts moved parts back and keeps their colours, names and hides
const FREE_ITEMS = [
  { key: "freeLayout", label: "Free layout: move and edit every part", type: "toggle", default: false,
    help: "In the preview: click a part to select it (Ctrl/Shift adds; right-click for “Select all like this”), drag or use the arrows to move it, double-click text to rename, Delete hides, Esc lets go. Switching it off keeps what you did." },
  { key: "parts", label: "Moved parts", type: "button", text: "Tidy up (put them back)", default: {},
    value: s => Object.fromEntries(Object.entries((s && s.parts) || {}).map(([k, o]) => { const c = { ...o }; delete c.dx; delete c.dy; return [k, c]; }).filter(([, o]) => Object.keys(o).length)) },
];

// colour by a column of groups: marks of a group share its colour, and the legend names the groups
const COLOR_BY = { key: "color", label: "Colour by", type: "column", prefer: "text", optional: true,
  help: "A column of groups (regions, outcomes): everything in a group gets the group's colour." };
// small multiples: one small chart per group (a column's values) or per value column, in a grid
const SPLIT_BINDING = { key: "split", label: "Small charts, one per", type: "column", prefer: "text", optional: true,
  help: "A column of countries, regions or groups: one small chart for each, side by side." };
const SPLIT_ITEMS = [
  { key: "splitSeries", label: "One small chart per value column", type: "toggle", default: false, help: "Or pick a column under “Small charts, one per” in the Data tab." },
  { key: "splitCols", label: "Charts per row", type: "select", default: "auto", options: [["auto", "Automatic"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"]] },
  { key: "splitScale", label: "Scale", type: "select", default: "shared", options: [["shared", "The same in every chart (compare sizes)"], ["own", "Each chart its own (compare shapes)"]] },
  { key: "splitOrder", label: "Order of the charts", type: "select", default: "data", options: [["data", "Data order"], ["desc", "Largest first"], ["alpha", "A to Z"]] },
];

// axis settings reused by the cartesian templates
const AXES = (extra) => ({ section: "Axes", items: [
  { key: "grid", label: "Gridlines", type: "toggle", default: true },
  { key: "axisLabels", label: "Axis numbers", type: "toggle", default: true },
  ...(extra || []),
] });

// what a filter button does to the scale: fit the rows shown (exports vs imports), or one scale for every button (years)
const FILTER_SCALE = (what, dflt) => ({ key: "filterScale", label: "When a filter button is picked", type: "select", default: dflt,
  options: [["fit", `Fit the ${what} to the rows shown`], ["same", `Keep one ${what} for every button`]], needs: "filter" });
const scaleRows = ctx => ctx.s.filterScale === "fit" ? ctx.rows : ctx.allRows;

// ------------------------------------------------------------------ templates
const TEMPLATES = {};

// ---- bar & column -------------------------------------------------------------------------------------
function barTemplate(horizontal) {
  return {
    name: horizontal ? "Bar chart" : "Column chart",
    blurb: horizontal ? "Compare categories; grouped, stacked or 100%" : "Vertical bars, good for a short time series",
    bindings: [
      { key: "label", label: "Labels", type: "column", prefer: horizontal ? "text" : "any" },
      { key: "values", label: "Values", type: "columns", prefer: "number", min: 1 },
      { key: "color", label: "Colour by", type: "column", prefer: "text", optional: true, help: "A category column (single value column only)" },
      { key: "filter", label: "Filter", type: "column", prefer: "text", optional: true, help: "Adds buttons that switch between groups of rows" },
      SPLIT_BINDING,
    ],
    settings: [
      { section: "Bars", items: [
        { key: "mode", label: "Layout", type: "select", default: "grouped", options: [["grouped", "Grouped"], ["stacked", "Stacked"], ["stacked100", "Stacked 100%"]] },
        { key: "sort", label: "Sort", type: "select", default: horizontal ? "desc" : "none", options: [["none", "Data order"], ["desc", "Largest first"], ["asc", "Smallest first"], ["alpha", "A to Z"]] },
        { key: "topN", label: "Show at most (0 = all)", type: "number", default: 0, min: 0 },
        { key: "corners", label: "Bar ends", type: "select", default: "rounded", options: [["square", "Square"], ["rounded", "Rounded"], ["pill", "Pill"]] },
        { key: "barPadding", label: "Space between bars", type: "range", min: 0, max: 0.7, step: 0.05, default: horizontal ? 0.25 : 0.2 },
        { key: "labels", label: "Value labels", type: "toggle", default: true },
        { key: "labelColor", label: "Value labels in bar colour", type: "toggle", default: false },
      ] },
      { section: "Signature", items: [
        { key: "refLine", label: "A line across at", type: "select", default: "none", options: [["none", "Nothing"], ["mean", "The average"], ["median", "The median (the middle value)"]] },
        { key: "target", label: "A target at", type: "text", default: "", placeholder: "a number, e.g. 50" },
        { key: "targetLabel", label: "The target is called", type: "text", default: "Target" },
        { key: "aboveColor", label: "Colour the bars that reach the target", type: "toggle", default: false, help: "Bars at or past it keep their colour; the rest go grey." },
      ] },
      AXES([{ key: "valTitle", label: "Value axis title", type: "text", default: "", placeholder: "none (e.g. % growth)", help: "Written above the value axis, as on a line chart." },
        ...RANGE("val", "Value axis"), ...(horizontal ? [] : [{ key: "catEvery", label: "Category axis: name every", type: "select", default: "1",
        options: [["1", "Every bar"], ["2", "Every 2nd bar"], ["3", "Every 3rd bar"], ["4", "Every 4th bar"], ["5", "Every 5th bar"], ["6", "Every 6th bar"], ["10", "Every 10th bar"], ["12", "Every 12th bar"]],
        help: "For long runs of years or months: fewer names, kept upright." }])]),
      { section: "Small charts", items: SPLIT_ITEMS },
      { section: "Free layout", items: FREE_ITEMS },
    ],
    split: true,
    render: ctx => renderBars(ctx, horizontal),
    free: true,
    legend: ctx => barLegend(ctx),
  };
}
TEMPLATES.bar = barTemplate(true);
TEMPLATES.column = barTemplate(false);

function barData(ctx) {
  const { s, rows, b, headers } = ctx;
  const series = b.values.map(i => headers[i]);
  const names = uniqueNames(rows.map(r => str(r[b.label])));
  let data = rows.map((r, k) => ({ name: names[k], group: b.color != null && series.length === 1 ? str(r[b.color]) : null,
    vals: b.values.map(i => parseNum(r[i])) })).filter(d => d.name !== "");
  const mode = series.length > 1 ? s.mode : "grouped";
  const total = d => mode === "grouped" ? d3.max(d.vals.filter(Number.isFinite)) ?? -Infinity : d3.sum(d.vals.filter(Number.isFinite));
  if (s.sort === "desc") data.sort((a, c) => total(c) - total(a));
  else if (s.sort === "asc") data.sort((a, c) => total(a) - total(c));
  else if (s.sort === "alpha") data.sort((a, c) => a.name.localeCompare(c.name));
  if (+s.topN > 0 && data.length > +s.topN) {
    const keep = new Set(data.slice(0, +s.topN));
    data.forEach(d => { if (ctx.hl.has(d.name.toLowerCase())) keep.add(d); });
    data = data.filter(d => keep.has(d));
  }
  for (const d of data) {
    let pos = 0, neg = 0;
    const sumAbs = d3.sum(d.vals, v => Number.isFinite(v) ? Math.abs(v) : 0) || 1;
    d.total = mode === "grouped" ? null : d3.sum(d.vals.filter(Number.isFinite));
    d.segs = d.vals.map((v, j) => {
      const val = Number.isFinite(v) ? v : 0;
      const sv = mode === "stacked100" ? (val / sumAbs) * 100 : val;
      let a, z;
      if (mode === "grouped") { a = 0; z = sv; }
      else if (sv >= 0) { a = pos; z = pos += sv; } else { a = neg; z = neg += sv; }
      return { key: series[j], series: series[j], j, row: d, v, a, z, missing: !Number.isFinite(v) };
    });
    // which segment carries the rounded end (outermost non-zero on each side)
    if (mode !== "grouped") {
      const lastPos = d.segs.filter(g => g.z > g.a).pop(), lastNeg = d.segs.filter(g => g.z < g.a).pop();
      d.segs.forEach(g => { g.end = g === lastPos || g === lastNeg; });
    } else d.segs.forEach(g => { g.end = true; });
  }
  return { data, series, mode };
}

function barLegend(ctx) {
  const { series } = barData(ctx);
  if (series.length > 1) return series.map(n => ({ name: n, color: ctx.colorOf(n) }));
  if (ctx.b.color != null) {
    const groups = [...new Set(ctx.rows.map(r => str(r[ctx.b.color])).filter(Boolean))];
    return groups.map(n => ({ name: n, color: ctx.colorOf(n) }));
  }
  return [];
}

// signature for bars: an average (or median) line and a target line, each named on the chart
function barRefLines(ctx, data, mode, sc, horizontal, box) {
  const { s, svg, theme, fs, font } = ctx, g = sigLayer(svg, "barref");
  const vals = mode === "grouped" ? data.flatMap(d => d.segs.map(q => q.v)).filter(Number.isFinite) : data.map(d => d.total).filter(Number.isFinite);
  const lines = [];
  if (s.refLine === "mean" && vals.length) lines.push({ v: d3.mean(vals), name: "Average", dash: "5 4" });
  if (s.refLine === "median" && vals.length) lines.push({ v: d3.median(vals), name: "Median", dash: "5 4" });
  const tv = numOrNull(s.target); if (tv != null) lines.push({ v: tv, name: str(s.targetLabel) || "Target", dash: null, strong: true });
  const halo = s.transparent ? "none" : theme.bg;
  for (const L of lines) {
    const p = sc(L.v); if (!Number.isFinite(p)) continue;
    const col = L.strong ? theme.ink : theme.ink2, txt = `${L.name} ${ctx.fmt(L.v)}`;
    if (horizontal) g.append("path").attr("d", `M${p},${box.y0 - 4}V${box.y1}`).attr("stroke", col).attr("stroke-width", L.strong ? 2 : 1.4).attr("stroke-dasharray", L.dash);
    else g.append("path").attr("d", `M${box.x0},${p}H${box.x1}`).attr("stroke", col).attr("stroke-width", L.strong ? 2 : 1.4).attr("stroke-dasharray", L.dash);
    const tw = measure(txt, fs * 0.82, 650, font);
    g.append("text").attr("x", horizontal ? Math.min(p + 4, box.x1 - tw) : box.x1 - 2).attr("y", horizontal ? box.y0 - 6 : p - 5).attr("text-anchor", horizontal ? "start" : "end")
      .attr("font-size", fs * 0.82).attr("font-weight", 650).attr("fill", col).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3.5).attr("paint-order", "stroke").text(txt);
  }
  return tv;
}
function renderBars(ctx, horizontal) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  const { data, series, mode } = barData(ctx);
  if (!data.length) return ctx.empty("Add a label column and at least one value column.");
  const segKey = g => g.row.group != null ? g.row.group : series.length > 1 ? g.series : "__single";
  const segColor = g => (series.length === 1 && ctx.override(g.row.name)) || ctx.colorOf(segKey(g));
  const muted = g => ctx.hl.size && !ctx.hl.has(g.row.name.toLowerCase()) && !ctx.hl.has(g.series.toLowerCase()) && !(g.row.group && ctx.hl.has(g.row.group.toLowerCase()));
  const vals = data.flatMap(d => d.segs.flatMap(g => [g.a, g.z]));
  const lo = Math.min(0, d3.min(vals)), hi = Math.max(0, d3.max(vals));
  const fmt = mode === "stacked100" ? makeFormat({ ...s, prefix: "", suffix: "%", decimals: 0 }) : ctx.fmt;
  const labelOf = g => mode === "grouped" ? fmt(g.v) : null;
  const totalLabel = d => mode === "stacked" ? ctx.fmt(d.total) : null;
  const valueTexts = data.flatMap(d => mode === "grouped" ? d.segs.map(labelOf) : mode === "stacked" ? [totalLabel(d)] : []);
  const valueW = s.labels && valueTexts.length ? d3.max(valueTexts, v => measure(v, fs, 600, font)) + 8 : 0;
  const rr = g => s.corners === "square" || !g.end ? 0 : s.corners === "pill" ? 999 : 4;
  const showAxis = s.axisLabels && !(s.labels && mode === "grouped" && !s.grid);

  if (horizontal) {
    const nameW = Math.min(d3.max(data, d => measure(d.name, fs, 400, font)) + 10, W * 0.38);
    const vt = s.valTitle ? fs * 1.35 : 0;
    const m = { top: (showAxis ? fs + 10 : 4) + vt, right: Math.max(valueW, 8), bottom: 4, left: nameW };
    const rowH = Math.max(series.length > 1 && mode === "grouped" ? series.length * Math.max(10, fs * 0.9) + 10 : fs * 2.1, 18);
    const H = ctx.fixedH ? ctx.fixedH : data.length * rowH / (1 - s.barPadding * 0.4) + m.top + m.bottom;
    ctx.size(H);
    const y = d3.scaleBand(data.map(d => d.name), [m.top, H - m.bottom]).paddingInner(+s.barPadding).paddingOuter(+s.barPadding / 2);
    const inner = d3.scaleBand(series, [0, y.bandwidth()]).padding(mode === "grouped" && series.length > 1 ? 0.1 : 0);
    const x = axisScale(d3.scaleLinear().range([m.left, W - m.right]), lo, hi, s, "val").clamp(true);
    drawValueAxis(ctx, x, "x", m.top, H - m.bottom, showAxis, mode === "stacked100" ? fmt : null);
    ctx.axisHit("val", m.left - 6, 0, W - m.left - m.right + 12, m.top + 2, "Value axis", x);
    layer(svg, "vtitle", "text").attr("x", m.left).attr("y", fs * 0.9).attr("fill", theme.muted).attr("font-size", fs * 0.86).text(s.valTitle || "");

    const rowsSel = layer(svg, "marks").selectAll("g.row").data(data, d => d.name).join(
      e => e.append("g").attr("class", "row").attr("opacity", 0).attr("transform", d => `translate(0,${y(d.name)})`),
      u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
    rowsSel.transition(t).attr("opacity", 1).attr("transform", d => `translate(0,${y(d.name)})`);
    rowsSel.each(function (d) {
      const row = d3.select(this);
      const bh = mode === "grouped" ? inner.bandwidth() : y.bandwidth();
      const by = g => mode === "grouped" ? inner(g.series) : 0;
      const gap = mode === "grouped" ? 0 : 1;
      row.selectAll("path.seg").data(d.segs, g => g.key).join(
        e => e.append("path").attr("class", "seg").attr("d", g => rpath(x(0), by(g), 0, bh, rr(g), g.z < g.a ? "left" : "right")),
        // a series taken out is no longer in the band scale: shrink its bar where it was last drawn
        u => u, x_ => x_.transition(t).attr("d", function () { return rpath(x(0), this.__at || 0, 0, this.__size || bh, 0, "right"); }).remove())
        .each(function (g) { this.__at = by(g); this.__size = bh; })
        .call(ctx.hover, g => barTip(ctx, g, fmt))
        .attr("data-ck", segKey).attr("data-ck2", g => series.length === 1 ? g.row.name : null)
        .attr("data-part", g => `bar|${g.row.name}|${g.series}`).attr("data-move", "y")
        .transition(t)
        .attr("fill", g => muted(g) ? theme.other : segColor(g)).attr("opacity", g => muted(g) ? 0.55 : 1)
        .attr("d", g => {
          const x0 = x(Math.min(g.a, g.z)), x1 = x(Math.max(g.a, g.z));
          const w = Math.max(0, x1 - x0 - (g.end ? 0 : gap));
          return rpath(x0 + (g.z < g.a && !g.end ? gap : 0), by(g), w, bh, rr(g), g.z < g.a ? "left" : "right");
        });
      row.selectAll("text.name").data([d]).join("text").attr("class", "name").attr("data-part", `cat|${d.name}`)
        .attr("x", m.left - 8).attr("y", y.bandwidth() / 2).attr("dy", "0.35em").attr("text-anchor", "end")
        .attr("fill", ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) ? theme.muted : theme.ink)
        .attr("font-weight", ctx.hl.has(d.name.toLowerCase()) ? 700 : 400)
        .text(fit(d.name, m.left - 9, fs, 400, font));
      const labs = !s.labels ? [] : mode === "grouped" ? d.segs.filter(g => !g.missing) : mode === "stacked" ? [{ key: "__total", total: true, v: d.total, z: d3.max(d.segs, g => g.z), a: 0, row: d, series: "" }] : [];
      row.selectAll("text.val").data(labs, g => g.key).join(
        e => e.append("text").attr("class", "val").attr("x", x(0)).attr("opacity", 0),
        u => u, x_ => x_.remove())
        .attr("data-lk", g => `val|${d.name}|${g.total ? "__total" : g.series}`).attr("data-part", g => `vlabel|${d.name}|${g.total ? "__total" : g.series}`)
        .attr("y", g => (g.total ? 0 : by(g)) + (g.total ? y.bandwidth() : bh) / 2).attr("dy", "0.35em")
        .attr("font-weight", 600)
        .attr("text-anchor", g => (g.z < 0 ? "end" : "start"))
        .attr("fill", g => s.labelColor && !g.total ? segColor(g) : theme.ink2)
        .transition(t).attr("opacity", g => muted({ ...g, row: d, series: g.series || "" }) ? 0.5 : 1)
        .attr("x", g => x(g.z) + (g.z < 0 ? -5 : 5))
        .tween("text", function (g) { return ctx.numTween(this, g.v, g.total ? ctx.fmt : fmt); });
    });
    const tvH = barRefLines(ctx, data, mode, x, true, { x0: m.left, x1: W - m.right, y0: m.top, y1: H - m.bottom });
    // bars short of the target go grey (a style, so the bars' own animation is left alone)
    const segstvH = layer(svg, "marks").selectAll("path.seg").style("fill", null);
    if (s.aboveColor && tvH != null) segstvH.filter(g => (mode === "grouped" ? g.v : g.row.total) < tvH).style("fill", theme.other);
  } else {
    const H = ctx.fixedH || Math.max(260, Math.min(520, W * 0.56));
    ctx.size(H);
    const yTmp = axisScale(d3.scaleLinear(), lo, hi, s, "val");
    const tmpTicks = ticksOf(yTmp, 5);
    const tickW = showAxis ? (d3.max(tmpTicks, v => measure((mode === "stacked100" ? fmt : ctx.fmt.axis(tmpTicks))(v), fs * 0.86, 400, font)) || 0) + 10 : 0;
    const maxName = d3.max(data, d => measure(d.name, fs * 0.9, 400, font));
    const band0 = (W - tickW) / data.length, every = Math.max(1, +s.catEvery || 1);
    const rotate = maxName > band0 * every * 0.95;
    const m = { top: (s.labels ? fs + 8 : 8) + (s.valTitle ? fs * 1.4 : 0), right: 4, bottom: rotate ? Math.min(maxName * 0.72 + 14, H * 0.32) : fs + 14, left: tickW };
    const x = d3.scaleBand(data.map(d => d.name), [m.left, W - m.right]).paddingInner(+s.barPadding).paddingOuter(+s.barPadding / 2);
    const inner = d3.scaleBand(series, [0, x.bandwidth()]).padding(mode === "grouped" && series.length > 1 ? 0.08 : 0);
    const y = axisScale(d3.scaleLinear().range([H - m.bottom, m.top]), lo, hi, s, "val").clamp(true);
    drawValueAxis(ctx, y, "y", m.left, W - m.right, showAxis, mode === "stacked100" ? fmt : null);
    ctx.axisHit("val", 0, m.top - 6, Math.max(m.left, 28), H - m.top - m.bottom + 12, "Value axis", y);
    layer(svg, "vtitle", "text").attr("x", 0).attr("y", fs * 0.9).attr("fill", theme.muted).attr("font-size", fs * 0.86).text(s.valTitle || "");
    const colsSel = layer(svg, "marks").selectAll("g.row").data(data, d => d.name).join(
      e => e.append("g").attr("class", "row").attr("opacity", 0).attr("transform", d => `translate(${x(d.name)},0)`),
      u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
    colsSel.transition(t).attr("opacity", 1).attr("transform", d => `translate(${x(d.name)},0)`);
    colsSel.each(function (d) {
      const col = d3.select(this);
      const bw = mode === "grouped" ? inner.bandwidth() : x.bandwidth();
      const bx = g => mode === "grouped" ? inner(g.series) : 0;
      const gap = mode === "grouped" ? 0 : 1;
      col.selectAll("path.seg").data(d.segs, g => g.key).join(
        e => e.append("path").attr("class", "seg").attr("d", g => rpath(bx(g), y(0), bw, 0, rr(g), g.z < g.a ? "bottom" : "top")),
        u => u, x_ => x_.transition(t).attr("d", function () { return rpath(this.__at || 0, y(0), this.__size || bw, 0, 0, "top"); }).remove())
        .each(function (g) { this.__at = bx(g); this.__size = bw; })
        .call(ctx.hover, g => barTip(ctx, g, fmt))
        .attr("data-ck", segKey).attr("data-ck2", g => series.length === 1 ? g.row.name : null)
        .attr("data-part", g => `bar|${g.row.name}|${g.series}`).attr("data-move", "x")
        .transition(t)
        .attr("fill", g => muted(g) ? theme.other : segColor(g)).attr("opacity", g => muted(g) ? 0.55 : 1)
        .attr("d", g => {
          const y0 = y(Math.max(g.a, g.z)), y1 = y(Math.min(g.a, g.z));
          const h = Math.max(0, y1 - y0 - (g.end ? 0 : gap));
          return rpath(bx(g), y0 + (g.z > g.a && !g.end ? gap : 0), bw, h, rr(g), g.z < g.a ? "bottom" : "top");
        });
      const nm = col.selectAll("text.name").data(data.indexOf(d) % every === 0 ? [d] : []).join("text").attr("class", "name").attr("data-part", `cat|${d.name}`)
        .attr("fill", ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) ? theme.muted : theme.ink)
        .attr("font-size", fs * 0.9)
        .attr("font-weight", ctx.hl.has(d.name.toLowerCase()) ? 700 : 400);
      if (rotate) nm.attr("text-anchor", "end").attr("transform", `translate(${x.bandwidth() / 2},${H - m.bottom + 10}) rotate(-40)`).attr("x", 0).attr("y", 0).attr("dy", "0.35em")
        .text(fit(d.name, (m.bottom - 14) / 0.72, fs * 0.9, 400, font));
      else nm.attr("text-anchor", "middle").attr("transform", null).attr("x", x.bandwidth() / 2).attr("y", H - m.bottom + 6).attr("dy", "0.9em")
        .text(fit(d.name, x.step() * every - 2, fs * 0.9, 400, font));
      const labs = !s.labels ? [] : mode === "grouped" ? d.segs.filter(g => !g.missing) : mode === "stacked" ? [{ key: "__total", total: true, v: d.total, z: d3.max(d.segs, g => g.z), a: 0, row: d, series: "" }] : [];
      const lfs = mode === "grouped" && series.length > 1 ? Math.min(fs * 0.8, bw * 0.9) : fs * 0.86;
      col.selectAll("text.val").data(labs, g => g.key).join(
        e => e.append("text").attr("class", "val").attr("y", y(0)).attr("opacity", 0),
        u => u, x_ => x_.remove())
        .attr("data-lk", g => `val|${d.name}|${g.total ? "__total" : g.series}`).attr("data-part", g => `vlabel|${d.name}|${g.total ? "__total" : g.series}`)
        .attr("x", g => (g.total ? x.bandwidth() : bw) / 2 + (g.total ? 0 : bx(g))).attr("text-anchor", "middle")
        .attr("font-size", lfs).attr("font-weight", 600)
        .attr("fill", g => s.labelColor && !g.total ? segColor(g) : theme.ink2)
        .transition(t).attr("opacity", 1)
        .attr("y", g => y(g.z) + (g.z < 0 ? lfs + 4 : -5))
        .tween("text", function (g) { return ctx.numTween(this, g.v, g.total ? ctx.fmt : fmt); });
    });
    const tvV = barRefLines(ctx, data, mode, y, false, { x0: m.left, x1: W - m.right, y0: m.top, y1: H - m.bottom });
    // bars short of the target go grey (a style, so the bars' own animation is left alone)
    const segstvV = layer(svg, "marks").selectAll("path.seg").style("fill", null);
    if (s.aboveColor && tvV != null) segstvV.filter(g => (mode === "grouped" ? g.v : g.row.total) < tvV).style("fill", theme.other);
  }
}

function barTip(ctx, g, fmt) {
  const d = g.row;
  const rows = d.segs.map(x => ({ name: x.series, value: x.missing ? "–" : fmt === ctx.fmt ? ctx.fmt(x.v) : `${ctx.fmt(x.v)}`, color: d.group != null ? ctx.colorOf(d.group) : ctx.colorOf(d.segs.length > 1 ? x.series : "__single"), active: x === g }));
  if (d.total != null && d.segs.length > 1) rows.push({ name: "Total", value: ctx.fmt(d.total), strong: true });
  return { title: d.name + (d.group ? ` · ${d.group}` : ""), rows };
}

// value axis + gridlines for bars/columns/lines (x for horizontal bars, y otherwise)
function drawValueAxis(ctx, scale, dir, a0, a1, showLabels, fmtOverride) {
  const { svg, t, theme, s, fs } = ctx;
  let ticks = ticksOf(scale, dir === "x" ? Math.max(2, Math.floor(ctx.W / 110)) : 5);
  const isLog = typeof scale.base === "function";
  // a log axis keeps 1, 2, 5 times each power of ten (only the powers when even that is crowded), each number written
  // with just the decimals it needs (0.01, 0.1, 1, 10)
  if (isLog && ticks.length > 6 && !scale._units && !scale._at) {
    const lead = v => +d3.format(".0e")(v).split("e")[0];
    ticks = ticks.filter(v => [1, 2, 5].includes(lead(v)));
    if (ticks.length > 9) ticks = ticks.filter(v => lead(v) === 1);
  }
  const f0 = fmtOverride || (scale._units && UNITS() ? v => UNITS().format(v, scale._units, "tick") : isLog ? v => ctx.fmt.axis([v])(v) : ctx.fmt.axis(ticks));
  const f = scale._labels && scale._labels.length ? v => UNITS().tickLabel(v, null, scale._labels, f0) : f0;
  const g = layer(svg, "axis");
  g.lower();
  const sel = g.selectAll("g.tick").data(ticks, v => v).join(
    e => {
      const n = e.append("g").attr("class", "tick").attr("opacity", 0)
        .attr("transform", v => dir === "x" ? `translate(${scale(v)},0)` : `translate(0,${scale(v)})`);
      n.append("line"); n.append("text");
      return n;
    }, u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  sel.transition(t).attr("opacity", 1).attr("transform", v => dir === "x" ? `translate(${scale(v)},0)` : `translate(0,${scale(v)})`);
  sel.select("line")
    .attr("stroke", v => v === 0 ? theme.axis : theme.grid).attr("stroke-width", 1)
    .attr("opacity", v => v === 0 || s.grid ? 1 : 0)
    .attr("x1", dir === "x" ? 0 : a0).attr("x2", dir === "x" ? 0 : a1)
    .attr("y1", dir === "x" ? a0 : 0).attr("y2", dir === "x" ? a1 : 0);
  sel.select("text").attr("data-part", v => `tick|${dir}|${v}`).attr("fill", theme.muted).attr("font-size", fs * 0.86)
    .attr("opacity", showLabels ? 1 : 0)
    .attr("text-anchor", dir === "x" ? "middle" : "end")
    .attr("x", dir === "x" ? 0 : a0 - 6).attr("y", dir === "x" ? a0 - 8 : 0).attr("dy", dir === "x" ? 0 : "0.32em")
    .text(f);
}

// ---- line & area --------------------------------------------------------------------------------------
TEMPLATES.line = {
  name: "Line chart",
  blurb: "Change over time for one to eight series",
  bindings: [
    { key: "x", label: "X axis (time)", type: "column", prefer: "date" },
    { key: "values", label: "Values", type: "columns", prefer: "number", min: 1 },
    SPLIT_BINDING,
  ],
  settings: [
    { section: "Lines", items: [
      { key: "kind", label: "Chart type", type: "select", default: "line", options: [["line", "Line"], ["area", "Line with area"], ["stacked", "Stacked area"]] },
      { key: "curve", label: "Curve", type: "select", default: "monotone", options: [["linear", "Straight"], ["monotone", "Smooth"], ["step", "Step"]] },
      { key: "lineWidth", label: "Line width", type: "range", min: 1, max: 6, step: 0.5, default: 2.5 },
      { key: "markers", label: "Point markers", type: "select", default: "auto", options: [["auto", "When few points"], ["on", "Always"], ["off", "Never"]] },
      { key: "endLabels", label: "Name lines at their ends", type: "select", default: "auto", options: [["auto", "Up to 6 series"], ["on", "Always"], ["off", "Never"]] },
      { key: "yZero", label: "Y axis starts at zero", type: "toggle", default: true },
    ] },
    { section: "Signature", items: [
      { key: "storyPoints", label: "Point out", type: "select", default: "none", options: [["none", "Nothing"], ["peak", "The highest point"], ["peaklow", "The highest and the lowest"], ["all", "Highest, lowest and the latest"]],
        help: "Rings and labels found from the data, on the highlighted line (else the first)." },
      { key: "lineGlow", label: "Glowing lines", type: "toggle", default: false },
      { key: "fadeFill", label: "Colour fading down to the axis", type: "toggle", default: false },
    ] },
    AXES([{ key: "yTitle", label: "Y axis title", type: "text", default: "" }, ...RANGE("val", "Y axis"),
      ...RANGE("x", "X axis", "X range works when the X column holds numbers or years. Or double-click an axis in the preview."),
      { key: "xEvery", label: "X axis: label every", type: "select", default: "0", options: [["0", "Automatic"], ["1", "Every point"], ["2", "Every 2nd point"], ["3", "Every 3rd point"], ["4", "Every 4th point"], ["5", "Every 5th point"], ["6", "Every 6th point"], ["12", "Every 12th point"]],
        help: "When the X column holds names or months (text)." },
      { key: "xDateEvery", label: "X axis: a date every", type: "select", default: "", options: [["", "Automatic"], ["1m", "Month"], ["3m", "Quarter"], ["6m", "Half year"], ["1y", "Year"], ["2y", "2 years"], ["5y", "5 years"], ["10y", "10 years"]],
        help: "When the X column holds dates." }]),
    { section: "Small charts", items: SPLIT_ITEMS },
  ],
  render: renderLine,
  split: true,
  legend: ctx => ctx.b.values.map(i => ({ name: ctx.headers[i], color: ctx.colorOf(ctx.headers[i]), shape: "line" })),
};

function lineData(ctx) {
  const { rows, b, headers } = ctx;
  const xt = columnType(rows.map(r => r[b.x]));
  const xOf = r => xt === "date" ? parseDate(r[b.x]) : xt === "year" || xt === "number" ? parseNum(r[b.x]) : str(r[b.x]);
  let pts = rows.map(r => ({ x: xOf(r), label: str(r[b.x]), vals: b.values.map(i => parseNum(r[i])) }))
    .filter(p => p.x != null && p.x !== "" && !(typeof p.x === "number" && isNaN(p.x)));
  if (xt !== "text") pts.sort((a, c) => a.x - c.x);
  const series = b.values.map(i => headers[i]);
  return { pts, series, xt };
}

function renderLine(ctx) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  const { pts, series, xt } = lineData(ctx);
  if (pts.length < 2) return ctx.empty("A line needs an X column and at least two rows of values.");
  const stacked = s.kind === "stacked";
  let stackedVals = null;
  if (stacked) {
    stackedVals = pts.map(p => { let acc = 0; return p.vals.map(v => [acc, acc += Number.isFinite(v) ? Math.max(0, v) : 0]); });
  }
  const H = ctx.fixedH || Math.max(260, Math.min(520, W * 0.55));
  ctx.size(H);
  const all = stacked ? stackedVals.flat(2) : pts.flatMap(p => p.vals).filter(Number.isFinite);
  let lo = d3.min(all), hi = d3.max(all);
  if (s.yZero || stacked || s.kind === "area") lo = Math.min(0, lo);
  if (lo === hi) { hi += 1; lo -= lo === 0 ? 0 : 1; }
  const yTmp = axisScale(d3.scaleLinear(), lo, hi, s, "val");
  const ticks = ticksOf(yTmp, 5);
  const yf = ctx.fmt.axis(ticks);
  const tickW = s.axisLabels ? (d3.max(ticks, v => measure(yf(v), fs * 0.86, 400, font)) || 0) + 10 : 4;
  const endOn = s.endLabels === "on" || (s.endLabels === "auto" && series.length <= 6);
  const endW = endOn ? Math.min(d3.max(series, n => measure(n, fs * 0.9, 600, font)) + 14, W * 0.3) : 10;
  const m = { top: s.yTitle ? fs + 14 : 10, right: endW, bottom: fs + 16, left: tickW };
  const y = axisScale(d3.scaleLinear().range([H - m.bottom, m.top]), lo, hi, s, "val");
  let x;
  if (xt === "date") x = d3.scaleTime(d3.extent(pts, p => p.x), [m.left, W - m.right]);
  else if (xt === "text") x = d3.scalePoint(pts.map(p => p.x), [m.left, W - m.right]);
  else { const [e0, e1] = d3.extent(pts, p => p.x); x = axisScale(d3.scaleLinear().range([m.left, W - m.right]), e0, e1, s, "x", false); }
  drawValueAxis(ctx, y, "y", m.left, W - m.right, s.axisLabels);
  ctx.axisHit("val", 0, m.top - 6, Math.max(m.left, 28), H - m.top - m.bottom + 12, "Y axis", y);
  if (xt === "number" || xt === "year") ctx.axisHit("x", m.left - 10, H - m.bottom + 2, W - m.left - m.right + 20, m.bottom - 2, "X axis", x);
  const clipped = y._fixed || x._fixed;
  // x axis
  const xg = layer(svg, "xaxis");
  let xticks, xfmt;
  if (xt === "text") {
    const every = +s.xEvery > 0 ? +s.xEvery : Math.ceil(pts.length / Math.max(2, Math.floor((W - m.left - m.right) / (d3.max(pts, p => measure(p.label, fs * 0.86, 400, font)) + 16))));
    xticks = pts.filter((p, i) => i % every === 0).map(p => p.x); xfmt = v => v;
  } else if (xt === "date") {
    const de = /^(\d+)([my])$/.exec(s.xDateEvery || "");
    const iv = de ? (de[2] === "m" ? d3.timeMonth : d3.timeYear).every(+de[1]) : null;
    xticks = iv ? x.ticks(iv) : x.ticks(Math.max(2, Math.floor(W / 120)));
    if (xticks.length > 60) xticks = x.ticks(Math.max(2, Math.floor(W / 120)));
    xfmt = de && de[2] === "y" ? d3.timeFormat("%Y") : x.tickFormat();
  }
  else { xticks = ticksOf(x, Math.max(2, Math.floor(W / 100))).filter(v => x._step && xt !== "year" ? true : Number.isInteger(v)); xfmt = xt === "year" ? d3.format("d") : ctx.fmt.axis(xticks); }
  xg.selectAll("text").data(xticks, v => +v || v).join("text").attr("data-part", v => `tick|xl|${+v || v}`).attr("fill", theme.muted).attr("font-size", fs * 0.86)
    .attr("text-anchor", "middle").attr("y", H - m.bottom + fs + 4)
    .transition(t).attr("x", v => x(v)).text(xfmt);
  layer(svg, "ytitle", "text").attr("x", m.left - tickW).attr("y", fs * 0.9).attr("fill", theme.muted).attr("font-size", fs * 0.86).text(s.yTitle || "");

  const curve = s.curve === "step" ? d3.curveStepAfter : s.curve === "monotone" ? (xt === "text" ? d3.curveMonotoneX : d3.curveMonotoneX) : d3.curveLinear;
  const muted = n => ctx.hl.size && !ctx.hl.has(n.toLowerCase());
  const sdata = series.map((name, j) => ({ name, j, points: pts.map((p, k) => ({ x: p.x, v: p.vals[j], y0: stacked ? stackedVals[k][j][0] : lo, y1: stacked ? stackedVals[k][j][1] : p.vals[j] })) }));
  const line = d3.line().defined(p => Number.isFinite(p.v)).curve(curve).x(p => x(p.x)).y(p => y(p.y1));
  const [d0, d1] = y.domain();
  const area = d3.area().defined(p => Number.isFinite(p.v)).curve(curve).x(p => x(p.x)).y0(p => y(stacked ? p.y0 : Math.max(d0, Math.min(0, d1)))).y1(p => y(p.y1));
  ctx.clip(layer(svg, "marks"), clipped ? [m.left - 6, m.top - 6, W - m.left - m.right + 12, H - m.top - m.bottom + 12] : null);
  const order = [...sdata].sort((a, c) => (muted(c.name) ? 0 : 1) - (muted(a.name) ? 0 : 1));
  const gs = layer(svg, "marks").selectAll("g.series").data(order, d => d.name).join(e => { const n = e.append("g").attr("class", "series"); n.append("path").attr("class", "area"); n.append("path").attr("class", "line"); return n; }, u => u, x_ => x_.remove());
  gs.order();
  const first = ctx.first;
  // signature: a fill that fades from the line's colour down to the axis
  const fadeOf = new Map();
  if (s.fadeFill && !stacked) for (const d of sdata) {
    const id = sigId("fade"), gr = sigDefs(svg).append("linearGradient").attr("class", "fade").attr("id", id).attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 1);
    gr.append("stop").attr("offset", 0).attr("stop-color", muted(d.name) ? theme.other : ctx.colorOf(d.name)).attr("stop-opacity", muted(d.name) ? 0.08 : 0.32);
    gr.append("stop").attr("offset", 1).attr("stop-color", muted(d.name) ? theme.other : ctx.colorOf(d.name)).attr("stop-opacity", 0);
    fadeOf.set(d.name, `url(#${id})`);
  }
  gs.select("path.area").attr("fill", d => fadeOf.get(d.name) || (muted(d.name) ? theme.other : ctx.colorOf(d.name)))
    .transition(t).attr("opacity", fadeOf.size ? 1 : s.kind === "line" ? 0 : stacked ? (muted("x") ? 0.85 : 0.85) : 0.14)
    .attr("d", d => area(d.points));
  const lp = gs.select("path.line").attr("fill", "none").attr("stroke-linejoin", "round").attr("stroke-linecap", "round")
    .attr("stroke", d => muted(d.name) ? theme.other : ctx.colorOf(d.name)).attr("stroke-width", d => muted(d.name) ? Math.max(1, s.lineWidth * 0.6) : s.lineWidth)
    .attr("filter", s.lineGlow ? glowFilter(svg, Math.max(2.5, s.lineWidth * 1.4)) : null);
  if (first && ctx.dur) {
    lp.attr("d", d => line(d.points)).each(function () {
      const L = this.getTotalLength();
      d3.select(this).attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L).transition(t).duration(ctx.dur * 1.6).ease(d3.easeCubicOut).attr("stroke-dashoffset", 0).on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
    });
  } else lp.attr("stroke-dasharray", null).transition(t).attr("d", d => line(d.points));
  const showMarkers = s.markers === "on" || (s.markers === "auto" && pts.length <= 24);
  gs.selectAll("circle.pt").data(d => showMarkers ? d.points.filter(p => Number.isFinite(p.v)).map(p => ({ ...p, name: d.name })) : [], p => +p.x || p.x)
    .join(e => e.append("circle").attr("class", "pt").attr("r", 0).attr("cx", p => x(p.x)).attr("cy", p => y(p.y1)), u => u, x_ => x_.remove())
    .attr("data-part", p => `point|${p.name}|${+p.x || p.x}`).attr("data-move", "none")
    .attr("fill", p => muted(p.name) ? theme.other : ctx.colorOf(p.name)).attr("stroke", theme.surface).attr("stroke-width", 1.5)
    .transition(t).attr("r", Math.max(3, s.lineWidth + 1)).attr("cx", p => x(p.x)).attr("cy", p => y(p.y1));

  // end labels, nudged apart so they never overlap
  const ends = endOn ? sdata.map(d => { const last = [...d.points].reverse().find(p => Number.isFinite(p.v)); return last ? { name: d.name, y: y(last.y1), x: x(last.x) } : null; }).filter(Boolean) : [];
  const gapY = fs * 1.05;
  spread(ends, () => gapY, fs * 0.5, H - fs * 0.5);
  layer(svg, "endlabels").selectAll("text").data(ends, d => d.name).join("text")
    .attr("data-lk", d => `end|${d.name}`).attr("font-weight", 600).attr("font-size", fs * 0.9).attr("dy", "0.35em")
    .attr("fill", d => muted(d.name) ? theme.muted : theme.ink)
    .transition(t).attr("x", d => d.x + 8).attr("y", d => d.y)
    .text(d => fit(d.name, m.right - 12, fs * 0.9, 600, font));

  // signature: the highest, lowest and latest points of one line, found and labelled
  const story = sigLayer(svg, "storypts");
  if (s.storyPoints && s.storyPoints !== "none") {
    const sd = sdata.find(d => ctx.hl.has(d.name.toLowerCase())) || sdata[0], fin = sd.points.filter(p => Number.isFinite(p.v));
    const when = p => xt === "date" ? d3.timeFormat(p.x.getDate() === 1 ? (p.x.getMonth() === 0 ? "%Y" : "%b %Y") : "%d %b %Y")(p.x) : str(p.x);
    const want = [["Highest", d3.greatest(fin, p => p.v), true]];
    if (s.storyPoints !== "peak") want.push(["Lowest", d3.least(fin, p => p.v), false]);
    if (s.storyPoints === "all") want.push(["Latest", fin[fin.length - 1], true]);
    const seen = new Set(), col = muted(sd.name) ? theme.muted : ctx.colorOf(sd.name);
    for (const [word, p, up] of want) {
      if (!p || seen.has(p)) continue; seen.add(p);
      const px = x(p.x), py = y(p.y1), roomUp = py - m.top > fs * 2.6;
      storyMark(story, px, py, `${word}: ${ctx.fmt(p.v)} (${when(p)})`, col, { up: up ? roomUp : !(H - m.bottom - py > fs * 2.6) ? true : false, fs: fs * 0.82, font, ink: theme.ink, halo: s.transparent ? "none" : theme.bg, x0: m.left, x1: W - m.right + endW * 0.5, len: fs * 1.5 });
    }
    story.attr("opacity", 0).transition(t).delay(ctx.first ? ctx.dur * 1.2 : 0).attr("opacity", 1);
  }

  // crosshair: snaps to the nearest x and lists every series
  const ov = layer(svg, "overlay", "rect").attr("x", m.left).attr("y", m.top).attr("width", Math.max(0, W - m.left - m.right)).attr("height", Math.max(0, H - m.top - m.bottom)).attr("fill", "transparent");
  const ch = layer(svg, "crosshair").attr("pointer-events", "none");
  const xs = pts.map(p => x(p.x));
  ov.on("pointermove", ev => {
    if (!s.tooltips) return;
    const [mx] = d3.pointer(ev, svg.node());
    let i = d3.minIndex(xs, v => Math.abs(v - mx));
    const p = pts[i];
    ch.selectAll("line").data([0]).join("line").attr("x1", xs[i]).attr("x2", xs[i]).attr("y1", m.top).attr("y2", H - m.bottom).attr("stroke", theme.axis).attr("stroke-width", 1);
    ch.selectAll("circle").data(sdata.filter(d => Number.isFinite(p.vals[d.j]))).join("circle").attr("r", 4.5).attr("cx", xs[i]).attr("cy", d => y(stacked ? stackedVals[i][d.j][1] : p.vals[d.j]))
      .attr("fill", d => ctx.colorOf(d.name)).attr("stroke", theme.surface).attr("stroke-width", 2);
    const rowsT = sdata.map(d => ({ name: d.name, value: ctx.fmt(p.vals[d.j]), color: ctx.colorOf(d.name), shape: "line", v: p.vals[d.j] }))
      .sort((a, c) => (Number.isFinite(c.v) ? c.v : -Infinity) - (Number.isFinite(a.v) ? a.v : -Infinity));
    ctx.tip.show(ev, { title: xt === "date" ? d3.timeFormat(p.x.getDate() === 1 ? "%b %Y" : "%d %b %Y")(p.x) : p.label, rows: rowsT });
  }).on("pointerleave", () => { ch.selectAll("*").remove(); ctx.tip.hide(); })
    .on("click", ev => {
      if (!ctx.opts.editable) return;
      const [mx, my] = d3.pointer(ev, svg.node());
      const i = d3.minIndex(xs, v => Math.abs(v - mx)), p = pts[i];
      const best = d3.least(sdata.filter(d => Number.isFinite(p.vals[d.j])), d => Math.abs(y(stacked ? stackedVals[i][d.j][1] : p.vals[d.j]) - my));
      if (best) ctx.pickColor(best.name, null, ev, ctx.colorOf(best.name));
    });
  gs.attr("data-ck", d => d.name);
}

// ---- streamgraph --------------------------------------------------------------------------------------
TEMPLATES.stream = {
  name: "Streamgraph",
  blurb: "Many series flowing around a centre line, with notes that point at the moments that matter",
  bindings: [
    { key: "x", label: "X axis (time)", type: "column", prefer: "date" },
    { key: "values", label: "Values (one stream per column)", type: "columns", prefer: "number", optional: true,
      help: "For a table that is already counted: a time column plus one number column per stream." },
    { key: "group", label: "Or: streams from this column", type: "column", prefer: "text", optional: true,
      help: "For one row per item (a day, an event, a sale): each value in this column becomes a stream, counting its rows per period. With a Values column picked too, adds that up instead." },
  ],
  settings: [
    { section: "Streams", items: [
      { key: "bucket", label: "Group dates by", type: "select", default: "auto", options: [["auto", "Automatic"], ["none", "Don't group"], ["month", "Month"], ["quarter", "Quarter"], ["year", "Year"]],
        help: "When streams come from a column: rows are counted per period." },
      { key: "maxStreams", label: "Most streams", type: "select", default: "9", options: [["5", "5"], ["7", "7"], ["9", "9"], ["12", "12"], ["16", "16"], ["0", "All"]],
        help: "When streams come from a column: the smallest groups join “Other”." },
      { key: "offset", label: "Shape", type: "select", default: "wiggle", options: [["wiggle", "Flowing (streamgraph)"], ["silhouette", "Centred"], ["expand", "Share of each period (100%)"], ["zero", "Stacked from zero"]] },
      { key: "order", label: "Stream order", type: "select", default: "insideOut", options: [["insideOut", "Biggest in the middle"], ["data", "Column order"], ["desc", "Biggest at the bottom"]] },
      { key: "smooth", label: "Smoothing", type: "select", default: "1", options: [["1", "None"], ["2", "Average of 2 points"], ["3", "Average of 3 points"], ["4", "Average of 4 points"], ["6", "Average of 6 points"], ["12", "Average of 12 points"]],
        help: "A rolling average evens out noise. Popups always show the actual numbers." },
      { key: "streamCurve", label: "Curve", type: "select", default: "basis", options: [["basis", "Very smooth"], ["monotone", "Smooth"], ["linear", "Straight"]] },
      { key: "streamGap", label: "Gap between streams", type: "range", min: 0, max: 3, step: 0.5, default: 0.5 },
      { key: "streamLabels", label: "Name streams inside them", type: "toggle", default: true, help: "Where a stream is thick enough for its name." },
      { key: "watercolor", label: "Signature: watercolour", type: "toggle", default: false, help: "Soft, slightly ragged edges and colours that mix where streams meet, like paint on paper." },
      { key: "scaleKey", label: "Scale key", type: "toggle", default: true, help: "A bar showing how thick a stream is for a round number. Uses the number format's prefix and suffix." },
    ] },
    { section: "Notes", items: [
      { key: "streamNotes", label: "Notes on the chart", type: "textarea", default: "", placeholder: "One per line: date | stream | text\n2017-08 | Eclipses | Great American Eclipse",
        help: "The stream is optional: without it the note points at the top edge. With quarters or years, a date falls in the period that contains it." },
      { key: "noteDates", label: "Show the date under each note", type: "toggle", default: true },
    ] },
    { section: "Axes", items: [
      { key: "grid", label: "Gridlines", type: "toggle", default: true },
      { key: "xDateEvery", label: "X axis: a date every", type: "select", default: "", options: [["", "Automatic"], ["1m", "Month"], ["3m", "Quarter"], ["6m", "Half year"], ["1y", "Year"], ["2y", "2 years"], ["5y", "5 years"], ["10y", "10 years"]],
        help: "When the X column holds dates." },
    ] },
  ],
  render: renderStream,
  legend: ctx => streamData(ctx).series.map(name => ({ name, color: ctx.colorOf(name) })),
};

// periods for grouping dates: the start of each, a step, and a label
const BUCKETS = {
  month: { floor: d3.timeMonth.floor, every: d3.timeMonth, label: d3.timeFormat("%b %Y") },
  quarter: { floor: d => new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1), every: d3.timeMonth.every(3), label: d => `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}` },
  year: { floor: d3.timeYear.floor, every: d3.timeYear, label: d3.timeFormat("%Y") },
};
// {pts, series, xt, label}: wide tables are read as they are; with a "streams from" column, rows are counted
// (or a value column summed) per period and group
function streamData(ctx) {
  const { rows, b, s } = ctx;
  if (b.group == null) {
    const out = lineData(ctx);
    // name periods the way the data steps: quarters, years, or months
    const gaps = out.xt === "date" ? out.pts.slice(1).map((p, i) => d3.timeMonth.count(out.pts[i].x, p.x)) : [];
    const step = gaps.length ? d3.median(gaps) : 0;
    const bk = step === 3 ? BUCKETS.quarter : step === 12 ? BUCKETS.year : step === 1 ? BUCKETS.month : null;
    return { ...out, label: p => bk ? bk.label(p.x) : out.xt === "date" ? d3.timeFormat(p.x.getDate() === 1 ? "%b %Y" : "%d %b %Y")(p.x) : p.label };
  }
  const xt = columnType(rows.map(r => r[b.x]));
  const valCol = b.values.length ? b.values[0] : null;
  const keyOf = r => xt === "date" ? parseDate(r[b.x]) : xt === "year" || xt === "number" ? parseNum(r[b.x]) : str(r[b.x]);
  const items = rows.map(r => ({ x: keyOf(r), g: str(r[b.group]) || "(blank)", v: valCol == null ? 1 : parseNum(r[valCol]) }))
    .filter(d => d.x != null && d.x !== "" && !(typeof d.x === "number" && isNaN(d.x)) && Number.isFinite(d.v));
  let bk = null;
  if (xt === "date" && items.length) {
    const [a, z] = d3.extent(items, d => d.x), months = d3.timeMonth.count(a, z);
    const distinct = new Set(items.map(d => +d.x)).size;
    const want = s.bucket === "auto" ? (distinct <= 60 ? "none" : months <= 120 ? "month" : months <= 360 ? "quarter" : "year") : s.bucket;
    bk = BUCKETS[want] || null;
    if (bk) items.forEach(d => { d.x = bk.floor(d.x); });
  }
  // groups by size; past the limit they join "Other"
  const totals = d3.rollup(items, v => d3.sum(v, d => d.v), d => d.g);
  let groups = [...totals.keys()].sort((p, q) => totals.get(q) - totals.get(p));
  const max = +s.maxStreams || Infinity;
  if (groups.length > max) {
    const keep = new Set(groups.filter(g => g !== "Other").slice(0, max - 1));
    items.forEach(d => { if (!keep.has(d.g)) d.g = "Other"; });
    groups = [...keep, "Other"];
  } else if (groups.includes("Other")) groups = [...groups.filter(g => g !== "Other"), "Other"];
  // every period, including empty ones, so streams thin to nothing instead of jumping
  const kx = x => x instanceof Date ? +x : x;
  let xsAll;
  if (bk) { const [a, z] = d3.extent(items, d => +d.x); xsAll = bk.every.range(new Date(a), new Date(z + 1)); }
  else if (xt === "text") xsAll = [...new Set(items.map(d => d.x))];
  else xsAll = [...new Set(items.map(d => kx(d.x)))].sort((p, q) => p - q).map(v => xt === "date" ? new Date(v) : v);
  const sum = d3.rollup(items, v => d3.sum(v, d => d.v), d => kx(d.x), d => d.g);
  const pts = xsAll.map(x => { const m = sum.get(kx(x)); return { x, label: String(x), vals: groups.map(g => (m && m.get(g)) || 0) }; });
  const label = p => bk ? bk.label(p.x) : xt === "date" ? d3.timeFormat("%d %b %Y")(p.x) : String(p.x);
  return { pts, series: groups, xt, label };
}

function renderStream(ctx) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  if (ctx.b.group == null && !ctx.b.values.length) return ctx.empty("Pick number columns under “Values”, or a column under “Or: streams from this column” to count rows (for one row per day or event).");
  const { pts, series, xt, label: periodLabel } = streamData(ctx);
  if (pts.length < 2) return ctx.empty("A streamgraph needs at least two periods on the X axis.");
  const n = series.length, N = pts.length;
  const raw = pts.map(p => p.vals.map(v => Number.isFinite(v) ? Math.max(0, v) : 0));
  // centred rolling average; the window shrinks at the ends instead of inventing values
  const k = Math.max(1, Math.min(N, +s.smooth || 1)), back = Math.floor((k - 1) / 2);
  const vals = k === 1 ? raw : raw.map((_, i) => {
    const a = Math.max(0, i - back), b = Math.min(N, i - back + k);
    return d3.range(n).map(j => d3.mean(raw.slice(a, b), r => r[j]));
  });
  const offset = { silhouette: d3.stackOffsetSilhouette, expand: d3.stackOffsetExpand, zero: d3.stackOffsetNone }[s.offset] || d3.stackOffsetWiggle;
  const order = s.order === "data" ? d3.stackOrderNone : s.order === "desc" ? d3.stackOrderDescending : d3.stackOrderInsideOut;
  const layers = d3.stack().keys(d3.range(n)).value((r, j) => r[j]).offset(offset).order(order)(vals);
  const byJ = []; layers.forEach(l => { byJ[l.key] = l; });
  let yMin = d3.min(layers, l => d3.min(l, d => d[0])), yMax = d3.max(layers, l => d3.max(l, d => d[1]));
  if (!(yMax > yMin)) { yMin = 0; yMax = 1; }
  const yMid = (yMin + yMax) / 2;
  const H = ctx.fixedH || Math.max(300, Math.min(580, W * 0.56));
  ctx.size(H);

  const m = { left: 2, right: 2 };
  let x;
  if (xt === "date") x = d3.scaleTime(d3.extent(pts, p => p.x), [m.left, W - m.right]);
  else if (xt === "text") x = d3.scalePoint(pts.map(p => p.x), [m.left, W - m.right]);
  else x = d3.scaleLinear(d3.extent(pts, p => p.x), [m.left, W - m.right]);
  const xs = pts.map(p => x(p.x));
  const fmtDate = d => xt === "date" ? d3.timeFormat(d.getDate() === 1 ? "%b %Y" : "%d %b %Y")(d) : String(d);

  // notes: "date | stream | text" or "date | text". A date belongs to the last period starting on or before it.
  const nfs = fs * 0.84, dfs = fs * 0.74;
  const notes = String(streamNotesOf(s)).split("\n").map((l, ln) => Object.assign(l.split("|").map(str), { ln })).filter(a => a.length >= 2 && a[0] && a[a.length - 1]).map((a, idx) => {
    const text = a.length >= 3 ? a.slice(2).join(" | ") : a[1], sname = a.length >= 3 ? a[1].toLowerCase() : "";
    let i = -1, when = a[0];
    if (xt === "date") {
      const d = parseDate(a[0]);
      if (!d) return null;
      const step = pts[N - 1].x - pts[N - 2].x;
      if (d < pts[0].x || +d >= +pts[N - 1].x + step) return null;
      i = d3.bisectRight(pts.map(p => +p.x), +d) - 1;
      when = fmtDate(d);
    } else if (xt === "text") i = pts.findIndex(p => p.label.toLowerCase() === a[0].toLowerCase());
    else { const v = parseNum(a[0]); if (Number.isFinite(v)) i = d3.bisectRight(pts.map(p => p.x), v) - 1; }
    if (i < 0) return null;
    let j = sname ? series.findIndex(nm => nm.toLowerCase() === sname) : -1;
    if (j < 0 && sname) j = series.findIndex(nm => nm.toLowerCase().startsWith(sname));
    const lay = j >= 0 ? byJ[j][i] : null;
    const top = !lay || (lay[0] + lay[1]) / 2 >= yMid;
    const w = Math.max(measure(text, nfs, 650, font), s.noteDates ? measure(when, dfs, 400, font) : 0);
    return { key: "note" + idx, ln: a.ln, i, j, text, when, top, w, ax: xs[i], lx: Math.max(w / 2, Math.min(W - w / 2, xs[i])) };
  }).filter(Boolean);
  // rows: no two labels overlap, and no leader passes through a label nearer the streams
  const gapX = fs * 0.8, MAXR = W < 560 ? 2 : 4;
  for (const side of [true, false]) {
    const placed = [];
    for (const nt of notes.filter(q => q.top === side).sort((a, c) => a.ax - c.ax)) {
      const l0 = nt.lx - nt.w / 2 - gapX / 2, l1 = nt.lx + nt.w / 2 + gapX / 2;
      let r = 0;
      for (; r < MAXR; r++) {
        if (placed.every(p => p.row === r ? (l1 <= p.lx - p.w / 2 - gapX / 2 || l0 >= p.lx + p.w / 2 + gapX / 2)
          : p.row > r ? (p.ax < l0 || p.ax > l1) : (nt.ax < p.lx - p.w / 2 - 4 || nt.ax > p.lx + p.w / 2 + 4))) break;
      }
      if (r < MAXR) { nt.row = r; placed.push(nt); } else nt.num = true;
    }
  }
  // notes that found no room become numbered dots, explained in a key under the axis
  const numbered = notes.filter(q => q.num).sort((a, c) => a.ax - c.ax);
  numbered.forEach((q, i) => { q.n = i + 1; });
  const keyFs = fs * 0.8, keyLines = [];
  for (const q of numbered) {
    const item = `${q.n}  ${q.text}${s.noteDates ? `, ${q.when}` : ""}`, iw = measure(item, keyFs, 400, font) + fs;
    const last = keyLines[keyLines.length - 1];
    if (last && last.w + iw <= W) { last.items.push(item); last.w += iw; } else keyLines.push({ items: [item], w: iw });
  }
  const keyH = keyLines.length ? keyLines.length * keyFs * 1.35 + fs * 0.3 : 0;
  const rowH = (s.noteDates ? nfs + dfs * 1.25 : nfs) + fs * 0.5;
  const rowsTop = d3.max(notes.filter(q => q.top && !q.num), q => q.row + 1) || 0, rowsBot = d3.max(notes.filter(q => !q.top && !q.num), q => q.row + 1) || 0;
  const axisH = fs + 14 + keyH;
  const top = 6 + rowsTop * rowH + (rowsTop ? fs * 0.4 : 0), bottom = axisH + rowsBot * rowH + (rowsBot ? fs * 0.4 : 0);
  const y = d3.scaleLinear([yMin, yMax], [H - bottom, top]);

  // x axis and gridlines
  let xticks, xfmt;
  if (xt === "text") {
    const every = Math.ceil(N / Math.max(2, Math.floor(W / (d3.max(pts, p => measure(p.label, fs * 0.86, 400, font)) + 16))));
    xticks = pts.filter((p, i) => i % every === 0).map(p => p.x); xfmt = v => v;
  } else if (xt === "date") {
    const de = /^(\d+)([my])$/.exec(s.xDateEvery || "");
    const iv = de ? (de[2] === "m" ? d3.timeMonth : d3.timeYear).every(+de[1]) : null;
    xticks = iv ? x.ticks(iv) : x.ticks(Math.max(2, Math.floor(W / 90)));
    if (xticks.length > 60) xticks = x.ticks(Math.max(2, Math.floor(W / 90)));
    xfmt = (de && de[2] === "y") || xticks.every(d => d.getMonth() === 0) ? d3.timeFormat("%Y") : x.tickFormat();
  } else { xticks = x.ticks(Math.max(2, Math.floor(W / 90))).filter(v => xt !== "year" || Number.isInteger(v)); xfmt = xt === "year" ? d3.format("d") : ctx.fmt.axis(xticks); }
  const halfW = v => measure(String(xfmt(v)), fs * 0.86, 400, font) / 2;
  xticks = xticks.filter(v => x(v) - halfW(v) >= -1 && x(v) + halfW(v) <= W + 1);
  const gg = layer(svg, "grid"); gg.lower();
  gg.selectAll("line").data(s.grid ? xticks : [], v => +v || v).join("line").attr("stroke", theme.grid).attr("stroke-width", 1)
    .attr("y1", top - (rowsTop ? fs * 0.4 : 0)).attr("y2", H - axisH + 2).attr("x1", v => x(v)).attr("x2", v => x(v));
  layer(svg, "xaxis").selectAll("text").data(xticks, v => +v || v).join("text").attr("fill", theme.muted).attr("font-size", fs * 0.86)
    .attr("text-anchor", "middle").attr("y", H - axisH + fs + 4).transition(t).attr("x", v => x(v)).text(xfmt);
  layer(svg, "notekey").selectAll("text").data(keyLines).join("text").attr("font-size", keyFs).attr("fill", theme.ink2)
    .attr("x", 0).attr("y", (d, i) => H - keyH + fs * 0.3 + keyFs * (i + 0.95) * 1.35 - keyFs * 0.35).text(d => d.items.join("   "));

  // streams
  const muted = j => ctx.hl.size && !ctx.hl.has(series[j].toLowerCase());
  const colorJ = j => muted(j) ? theme.other : ctx.colorOf(series[j]);
  const curve = s.streamCurve === "linear" ? d3.curveLinear : s.streamCurve === "monotone" ? d3.curveMonotoneX : d3.curveBasis;
  const area = d3.area().curve(curve).x((d, i) => xs[i]).y0(d => y(d[0])).y1(d => y(d[1]));
  const centre = pts.map((_, i) => (d3.min(layers, l => l[i][0]) + d3.max(layers, l => l[i][1])) / 2);
  const flat = d3.area().curve(curve).x((d, i) => xs[i]).y0((d, i) => y(centre[i])).y1((d, i) => y(centre[i]));
  const sg = layer(svg, "marks");
  const paths = sg.selectAll("path.stream").data(layers, l => series[l.key]).join(e => e.append("path").attr("class", "stream").attr("d", l => flat(l)), u => u, x_ => x_.remove())
    .attr("data-ck", l => series[l.key]).attr("fill", l => colorJ(l.key))
    .attr("stroke", s.transparent ? "none" : theme.surface).attr("stroke-width", s.watercolor ? 0 : +s.streamGap || 0).attr("stroke-linejoin", "round")
    .attr("fill-opacity", s.watercolor ? 0.78 : null).style("mix-blend-mode", s.watercolor && s.theme !== "dark" && s.theme !== "midnight" ? "multiply" : null);
  // signature: watercolour, a gently ragged, softened edge (turbulence moves the edge a little, a slight blur softens it)
  if (s.watercolor) {
    const id = sigId("wc"), f = sigDefs(svg).append("filter").attr("id", id).attr("x", "-5%").attr("y", "-10%").attr("width", "110%").attr("height", "120%");
    f.append("feTurbulence").attr("type", "fractalNoise").attr("baseFrequency", "0.022 0.05").attr("numOctaves", 3).attr("seed", 7).attr("result", "n");
    f.append("feDisplacementMap").attr("in", "SourceGraphic").attr("in2", "n").attr("scale", 7).attr("xChannelSelector", "R").attr("yChannelSelector", "G").attr("result", "d");
    f.append("feGaussianBlur").attr("in", "d").attr("stdDeviation", 0.8);
    sg.attr("filter", `url(#${id})`);
  } else sg.attr("filter", null);
  (ctx.first && ctx.dur ? paths.transition(t).duration(ctx.dur * 1.5).ease(d3.easeCubicOut) : paths.transition(t)).attr("d", l => area(l));

  // names inside streams: at the spot where the stream stays thickest across the label's width
  const labels = [];
  if (s.streamLabels) for (const l of layers) {
    const name = series[l.key], lfs = fs * 0.86, w = measure(name, lfs, 650, font) + 8;
    let best = null;
    for (let i = 0; i < N; i++) {
      if (xs[i] - w / 2 < m.left || xs[i] + w / 2 > W - m.right) continue;
      const span = d3.range(N).filter(q => Math.abs(xs[q] - xs[i]) <= w / 2);
      const thin = d3.min(span, q => y(l[q][0]) - y(l[q][1]));
      if (!best || thin > best.thin) best = { i, thin };
    }
    if (best && best.thin >= lfs * 1.15) {
      const span = d3.range(N).filter(q => Math.abs(xs[q] - xs[best.i]) <= w / 2);
      labels.push({ name, j: l.key, x: xs[best.i], y: d3.mean(span, q => y((l[q][0] + l[q][1]) / 2)), size: Math.min(fs * 1.05, Math.max(lfs, best.thin * 0.42)) });
    }
  }
  layer(svg, "streamlabels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(labels, d => d.name).join("text")
    .attr("data-part", d => `slabel|${d.name}`).attr("text-anchor", "middle").attr("dy", "0.35em").attr("font-weight", 650).attr("font-size", d => d.size)
    .attr("fill", d => contrastInk(colorJ(d.j))).attr("fill-opacity", d => muted(d.j) ? 0.7 : 0.92).text(d => d.name)
    .attr("opacity", ctx.first && ctx.dur ? 0 : 1).attr("x", d => d.x).attr("y", d => d.y)
    .transition(t).delay(ctx.first ? ctx.dur * 1.1 : 0).attr("opacity", 1);

  // notes: a dot on the stream, a leader, and the text in a row above or below
  for (const nt of notes) {
    const lay = nt.j >= 0 ? byJ[nt.j][nt.i] : null;
    nt.ay = lay ? y((lay[0] + lay[1]) / 2) : y(d3.max(layers, l => l[nt.i][1]));
    nt.ty = nt.top ? top - (rowsTop ? fs * 0.4 : 0) - (nt.row + 1) * rowH + nfs * 0.85
      : H - axisH - (rowsBot ? fs * 0.1 : 0) - (rowsBot - nt.row) * rowH + nfs * 0.85 + fs * 0.25;
    nt.ly = nt.top ? nt.ty + (s.noteDates ? dfs * 1.25 : 0) + fs * 0.3 : nt.ty - nfs * 0.95;
  }
  // (in the editor a note is clicked to change or remove it: its line of the "Notes on the chart" box)
  const editN = !!(ctx.opts.editable && ctx.opts.onPart), ng = layer(svg, "notes").attr("pointer-events", editN ? null : "none");
  const ns = ng.selectAll("g.note").data(notes.filter(q => !q.num), d => d.key).join(e => { const g = e.append("g").attr("class", "note"); g.append("line"); g.append("circle"); g.append("text").attr("class", "nt"); g.append("text").attr("class", "nd"); return g; });
  ns.attr("opacity", ctx.first && ctx.dur ? 0 : 1).transition(t).delay(ctx.first ? ctx.dur * 1.3 : 0).attr("opacity", 1);
  ns.select("line").attr("stroke", theme.ink).attr("stroke-opacity", 0.55).attr("stroke-width", 1)
    .attr("x1", d => d.ax).attr("x2", d => d.ax).attr("y1", d => d.ly).attr("y2", d => d.ay);
  ns.select("circle").attr("r", 3.5).attr("fill", theme.ink).attr("stroke", theme.surface).attr("stroke-width", 1.5).attr("cx", d => d.ax).attr("cy", d => d.ay);
  ns.select("text.nt").attr("text-anchor", "middle").attr("font-size", nfs).attr("font-weight", 650).attr("fill", theme.ink)
    .attr("x", d => d.lx).attr("y", d => d.ty).text(d => d.text);
  ns.select("text.nd").attr("text-anchor", "middle").attr("font-size", dfs).attr("fill", theme.muted)
    .attr("x", d => d.lx).attr("y", d => d.ty + dfs * 1.25).text(d => s.noteDates ? d.when : "");
  const nb = ng.selectAll("g.numnote").data(numbered, d => d.key).join(e => { const g = e.append("g").attr("class", "numnote"); g.append("circle"); g.append("text"); return g; });
  // (notes in the sheet's order, the numbered ones after: an update adds new ones last, and one can sit over another)
  ns.order(); nb.order(); orderKids(ng.node(), ["note", "numnote"]);
  for (const sel of [ns, nb]) sel.style("cursor", editN ? "pointer" : null).on("click", editN ? (ev, d) => { ev.stopPropagation(); ctx.opts.onPart("streamnote", ev, d.ln); } : null)
    .on("pointerdown", editN ? ev => ev.stopPropagation() : null);
  ns.selectAll("title").remove(); if (editN) ns.append("title").text("Click to change or remove this note");
  nb.attr("opacity", ctx.first && ctx.dur ? 0 : 1).transition(t).delay(ctx.first ? ctx.dur * 1.3 : 0).attr("opacity", 1);
  nb.select("circle").attr("r", fs * 0.62).attr("fill", theme.ink).attr("stroke", theme.surface).attr("stroke-width", 1.5).attr("cx", d => d.ax).attr("cy", d => d.ay);
  nb.select("text").attr("text-anchor", "middle").attr("dy", "0.35em").attr("font-size", fs * 0.72).attr("font-weight", 700).attr("fill", theme.surface)
    .attr("x", d => d.ax).attr("y", d => d.ay).text(d => d.n);

  // scale key, in whichever corner the streams leave free
  const kg = layer(svg, "scalekey").attr("pointer-events", "none");
  kg.selectAll("*").remove();
  if (s.scaleKey && s.offset !== "expand") {
    const ppu = (H - top - bottom) / (yMax - yMin), want = Math.min(60, (H - top - bottom) * 0.18) / ppu;
    const p10 = 10 ** Math.floor(Math.log10(want)), kv = [5, 2, 1].map(f => f * p10).find(v => v <= want) || p10;
    const kh = kv * ppu, label = ctx.fmt(kv), lw = measure(label, fs * 0.8, 400, font) + 14;
    const yTopAt = i => y(d3.max(layers, l => l[i][1])), yBotAt = i => y(d3.min(layers, l => l[i][0]));
    const near = edge => d3.range(N).filter(i => edge === "l" ? xs[i] <= m.left + lw + 8 : xs[i] >= W - m.right - lw - 8);
    const corners = ["l", "r"].flatMap(e => { const idx = near(e); return [
      { e, v: "t", room: d3.min(idx, i => yTopAt(i)) - top }, { e, v: "b", room: H - bottom - d3.max(idx, i => yBotAt(i)) }]; });
    const c = d3.greatest(corners, q => q.room);
    if (c && c.room >= kh + 6) {
      const kx = c.e === "l" ? m.left + 4 : W - m.right - lw + 4, ky = c.v === "t" ? top + 2 : H - bottom - kh - 2;
      kg.append("rect").attr("x", kx).attr("y", ky).attr("width", 5).attr("height", kh).attr("rx", 1.5).attr("fill", theme.ink2).attr("fill-opacity", 0.75);
      kg.append("text").attr("x", kx + 10).attr("y", ky + kh / 2).attr("dy", "0.35em").attr("font-size", fs * 0.8).attr("fill", theme.ink2).text(label);
    }
  }

  // hover: the stream under the pointer, with every stream's actual value at that point
  const ov = layer(svg, "overlay", "rect").attr("x", 0).attr("y", top).attr("width", W).attr("height", Math.max(0, H - top - bottom)).attr("fill", "transparent");
  const ch = layer(svg, "crosshair").attr("pointer-events", "none");
  const at = ev => {
    const [mx, my] = d3.pointer(ev, svg.node());
    const i = d3.minIndex(xs, v => Math.abs(v - mx));
    const v = y.invert(my), l = layers.find(q => v >= q[i][0] && v <= q[i][1]);
    return { i, j: l ? l.key : null };
  };
  const reset = () => { paths.attr("fill-opacity", 1); ch.selectAll("*").remove(); ctx.tip.hide(); };
  ov.on("pointermove", ev => {
    if (!s.tooltips) return;
    const { i, j } = at(ev);
    paths.attr("fill-opacity", l => j == null || l.key === j ? 1 : 0.4);
    ch.selectAll("line").data([0]).join("line").attr("x1", xs[i]).attr("x2", xs[i]).attr("y1", top).attr("y2", H - bottom).attr("stroke", theme.ink).attr("stroke-opacity", 0.5).attr("stroke-width", 1);
    const total = d3.sum(raw[i]);
    const rows = [...layers].reverse().map(l => ({ name: series[l.key], value: ctx.fmt(pts[i].vals[l.key]) + (total > 0 ? `  ${Math.round(100 * raw[i][l.key] / total)}%` : ""),
      color: colorJ(l.key), active: l.key === j }));
    ctx.tip.show(ev, { title: periodLabel(pts[i]), sub: `Total ${ctx.fmt(total)}${k > 1 ? " (streams smoothed)" : ""}`, rows });
  }).on("pointerleave", reset)
    .on("click", ev => { if (!ctx.opts.editable) return; const { j } = at(ev); if (j != null) ctx.pickColor(series[j], null, ev, ctx.colorOf(series[j])); });
  kg.raise(); ov.raise(); ch.raise(); ng.raise();
}

// ---- flowing timeline ---------------------------------------------------------------------------------
TEMPLATES.timeline = {
  name: "Flowing timeline",
  blurb: "One line flowing through time, a card for every event: result, facts, photo and story. Drag, flip and edit in place",
  bindings: [
    { key: "date", label: "Date", type: "column", prefer: "date" },
    { key: "label", label: "Title", type: "column", prefer: "text" },
    { key: "color", label: "Result / category", type: "column", prefer: "text", optional: true, help: "Shown as a coloured badge on each card. Words like success, partial and fail get ✓, ◐ and ✗." },
    { key: "sub", label: "Second line", type: "column", prefer: "text", optional: true, help: "Under the title (who, where)." },
    { key: "facts", label: "Facts on the card", type: "columns", prefer: "any", optional: true, help: "Each picked column becomes a “name value” line on the card. Empty cells are skipped." },
    { key: "detail", label: "Story", type: "column", prefer: "text", optional: true, help: "A sentence or two; the card shows the first lines, the popup all of it." },
    { key: "longStory", label: "Full story (click to read)", type: "column", prefer: "text", optional: true, help: "Longer text that opens in a panel when a card or dot is clicked or tapped, with Previous and Next. Not shown on the card. A blank line starts a new paragraph." },
    { key: "image", label: "Photo", type: "column", prefer: "text", optional: true, help: "Cells holding an image link (https://…) or a data URI." },
    { key: "height", label: "Line height from", type: "column", prefer: "number", optional: true, help: "A number that lifts the line (flight time, distance, sales). Used when Flow → Shape is “Follow the height column”." },
    { key: "feature", label: "Feature rows by", type: "column", prefer: "text", optional: true, help: "Rows whose value is listed under Cards → Feature values get a bold card and a bigger dot." },
  ],
  settings: [
    { section: "Flow", items: [
      { key: "tlBox", label: "On the Canvas", type: "select", default: "height", options: [["height", "As tall as its box, scrolls sideways"], ["full", "Full size, as in the Preview (scrolls)"], ["whole", "The whole timeline in its box"]],
        help: "How the live timeline sits in its box on the Canvas. Pictures and exports of the canvas show the whole timeline." },
      { key: "direction", label: "Direction", type: "select", default: "across", options: [["across", "Across: time runs left to right"], ["down", "Down: time runs top to bottom (phones)"]],
        help: "Down suits phones and tall images: the line runs down the middle, cards sit left and right. Room for the line sets the width of its lane." },
      { key: "flowShape", label: "Shape of the line", type: "select", default: "auto", options: [["auto", "Automatic (height column, else wave)"], ["height", "Follow the height column"], ["wave", "Gentle wave"], ["zigzag", "Zig-zag towards each card"], ["flat", "Straight across"]],
        help: "Then drag any dot in the preview to move the line up or down by hand." },
      { key: "flowCurve", label: "Curve", type: "select", default: "monotone", options: [["monotone", "Smooth"], ["basis", "Very smooth"], ["natural", "Loose and flowing"], ["linear", "Straight lines"], ["step", "Steps"]] },
      { key: "waveHeight", label: "Wave height (%)", type: "range", min: 0, max: 100, step: 5, default: 55, show: s => s.flowShape === "wave" || s.flowShape === "zigzag" || s.flowShape === "auto" },
      { key: "bandHeight", label: "Room for the line (0 = automatic)", type: "range", min: 0, max: 420, step: 10, default: 0 },
      { key: "spacing", label: "Spacing", type: "select", default: "time", options: [["time", "True time: every year the same width"], ["fit", "By date, stretched where events crowd"], ["even", "Evenly, one step per event"]],
        help: "True time keeps the axis honest; busy stretches stack their cards in rows instead." },
    ] },
    { section: "Time axis", items: [
      { key: "yearMarks", label: "Show the time axis", type: "toggle", default: true },
      { key: "xFrom", label: "From", type: "text", default: "", placeholder: "First event", help: "A year (1959), a month (1961-03) or a date (1961-05-05). Events outside the range are left out. Or double-click the axis in the preview." },
      { key: "xTo", label: "To", type: "text", default: "", placeholder: "Last event" },
      { key: "xMarks", label: "Marks", type: "select", default: "years", options: [["years", "Years (1960)"], ["years2", "Every 2 years"], ["years5", "Every 5 years"], ["halves", "Half years (H1'60)"], ["quarters", "Quarters (Q1'60)"], ["months", "Months (Jan, with the year below)"], ["auto", "Automatic (as fine as fits)"], ["custom", "Custom…"]] },
      { key: "xMinor", label: "Light marks in between", type: "select", default: "months", options: [["months", "Months"], ["quarters", "Quarters"], ["none", "None"]],
        help: "Faint ticks with small names between the main marks, so distances along the line read as time." },
      { key: "xStartAt", label: "Start the axis at", type: "select", default: "year", options: [["year", "1 January of the first year"], ["month", "The start of the first month"], ["event", "The first event"]],
        help: "When From is empty. Starting on 1 January gives the first year the same Jan and year marks as the others." },
      { key: "monthFormat", label: "Month names", type: "select", default: "short", options: [["short", "Jan"], ["full", "January"], ["letter", "J"], ["number", "01"]],
        help: "In the preview, click any month or year label to rename, move or hide just that one; drag it sideways to move it." },
      { key: "namesUnderCards", label: "Month names behind cards", type: "select", default: "hide", options: [["hide", "Leave them out"], ["show", "Show them anyway"]],
        help: "A name you have edited always shows. In the preview, click a month's dashed rule to reach a name that is left out." },
      { key: "monthSide", label: "Month names (Down)", type: "select", default: "right", options: [["right", "Right of the line"], ["left", "Left of the line"]] },
      { key: "monthGap", label: "Month names: distance from the line", type: "range", min: -80, max: 160, step: 2, default: 8,
        help: "From the edge of the line's lane; below 0 moves them into the lane. In the preview, drag any single name to move just that one (double-click it to put it back)." },
      { key: "yearPos", label: "Years (Down)", type: "select", default: "line", options: [["line", "On the line"], ["right", "Right of the line"], ["left", "Left of the line"]] },
      { key: "yearGap", label: "Years: distance from the line", type: "range", min: -80, max: 160, step: 2, default: 8, show: s => s.yearPos === "left" || s.yearPos === "right",
        help: "Each year can be dragged on its own in the preview too." },
      { key: "xStep", label: "A mark every", type: "text", default: "", placeholder: "1", show: s => s.xMarks === "custom", help: "In years: 1, 3, 10, or 0.25 for quarters, 1/12 for months. Double-clicking the axis sets this too." },
      { key: "tlWidth", label: "Timeline length (0 = just enough)", type: "range", min: 0, max: 9000, step: 100, default: 0, help: "Automatic makes it as long as the cards need. Longer spreads the years out. Across: the width (the chart scrolls sideways); down: the height." },
      { key: "cardRows", label: "Card rows on each side", type: "select", default: "2", options: [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]], help: "More rows keep a busy year compact; fewer make the chart wider. (Across only; down uses one column each side.)" },
    ] },
    { section: "Height scale", items: [
      { key: "heightTitle", label: "Height scale title", type: "text", default: "", placeholder: "Time in flight" },
      { key: "heightScale", label: "Height scale", type: "select", default: "log", options: [["log", "Logarithmic (wide ranges)"], ["linear", "Linear"]] },
      { key: "heightFormat", label: "Height values are", type: "select", default: "number", options: [["number", "Numbers"], ["seconds", "Seconds (shown as min, h, days)"]] },
      { key: "hGuides", label: "Scale lines and values", type: "select", default: "faint", options: [["faint", "Faint"], ["stronger", "Stronger"]], help: "Stronger keeps the scale readable on a white page or a phone." },
      { key: "hMin", label: "Height scale: from", type: "text", default: "", placeholder: "Automatic",
        help: "A number, or with seconds a time like 10 s, 5 min, 2 h or 3 days. Or double-click the scale in the preview." },
      { key: "hMax", label: "Height scale: to", type: "text", default: "", placeholder: "Automatic", help: "Higher than the data leaves headroom above the line." },
      { key: "hStep", label: "Height scale: guide lines at", type: "text", default: "", placeholder: "Automatic",
        help: "A list shows exactly those values: 1 min, 1 h, 1 day. A number makes even steps (1000) on a linear scale, or ×N steps (10) on a logarithmic one. “none” hides the guides." },
    ] },
    { section: "Line & dots", items: [
      { key: "lineWidth", label: "Line width", type: "range", min: 1, max: 16, step: 1, default: 5 },
      { key: "lineColor", label: "Line colour", type: "select", default: "gradient", options: [["gradient", "Fades through the result colours"], ["soft", "Soft grey"], ["ink", "Text colour"], ["custom", "My colour"]] },
      { key: "lineCustom", label: "My line colour", type: "color", default: "#2a78d6", show: s => s.lineColor === "custom" },
      { key: "lineOpacity", label: "Line strength", type: "range", min: 0.15, max: 1, step: 0.05, default: 0.6, help: "Lower is lighter, so the dots and cards stand out." },
      { key: "lineDash", label: "Line style", type: "select", default: "solid", options: [["solid", "Solid"], ["dashed", "Dashed"], ["dotted", "Dotted"]] },
      { key: "dotSize", label: "Dot size", type: "range", min: 3, max: 18, step: 1, default: 8 },
      { key: "dotStyle", label: "Dots", type: "select", default: "icon", options: [["icon", "Filled, with ✓ ◐ ✗"], ["filled", "Filled"], ["ring", "Rings"]] },
    ] },
    { section: "Signature", items: [
      { key: "tlComet", label: "A light travelling along the line", type: "toggle", default: false, help: "Keeps moving in HTML pages; a picture shows it standing still." },
      { key: "tlPulse", label: "Ripples round", type: "select", default: "none", options: [["none", "Nothing"], ["feat", "The featured events"], ["last", "The latest event"], ["all", "Every event"]] },
    ] },
    { section: "Cards", items: [
      { key: "cardStyle", label: "Card style", type: "select", default: "card", options: [["card", "Card with border"], ["shadow", "Card with shadow"], ["plain", "Just the text"]] },
      { key: "cardSides", label: "Cards sit", type: "select", default: "auto", options: [["auto", "Automatic (one side on narrow screens, when Down)"], ["both", "On both sides of the line"], ["one", "On one side (Down only)"]] },
      { key: "cardWidth", label: "Card width", type: "range", min: 110, max: 300, step: 5, default: 184, help: "Down with cards on one side: they fill the width instead." },
      { key: "cardRadius", label: "Corner rounding", type: "range", min: 0, max: 20, step: 1, default: 10 },
      { key: "cardGap", label: "Distance from the line", type: "range", min: 6, max: 90, step: 2, default: 20 },
      { key: "titleSize", label: "Title size", type: "range", min: 9, max: 24, step: 1, default: 13 },
      { key: "textSize", label: "Text size", type: "range", min: 8, max: 18, step: 1, default: 11 },
      { key: "showBadge", label: "Result badge", type: "toggle", default: true },
      { key: "showDate", label: "Date", type: "toggle", default: true },
      { key: "showSub", label: "Second line", type: "toggle", default: true },
      { key: "showFacts", label: "Facts", type: "toggle", default: true },
      { key: "storyLines", label: "Story lines on the card", type: "select", default: "3", options: [["0", "None"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["6", "6"], ["10", "10"]] },
      { key: "storySource", label: "Source under each full story", type: "text", default: "", placeholder: "Source: …", help: "Shown at the foot of the story panel (Columns → Full story)." },
      { key: "photos", label: "Photos", type: "toggle", default: true },
      { key: "photoHeight", label: "Photo height", type: "range", min: 40, max: 200, step: 5, default: 100 },
      { key: "featureValues", label: "Feature values", type: "text", default: "", placeholder: "Astronaut, Milestone", help: "Comma separated. Empty: any filled cell in the Feature column counts." },
    ] },
    { section: "Hand edits", items: [
      FREE_ITEMS[0],
      { key: "tlEdits", label: "Changes made in the preview", type: "button", text: "Reset them all", value: {}, default: {},
        help: "In the preview: drag a dot up or down to move the line; drag a card to put it anywhere; click a card or dot for above / below, hide and reset; click any text on a card (or the chart title) to edit it. Text edits go into the sheet." },
      { key: "tlAxis", label: "Time labels renamed, moved or hidden", type: "button", text: "Reset them all", value: {}, default: {} },
    ] },
  ],
  render: renderTimeline,
  legend: ctx => timelineCats(ctx).map(name => ({ name, color: ctx.colorOf(name), shape: "dot" })),
};

function timelineCats(ctx) {
  const { rows, b } = ctx;
  if (b.color == null) return [];
  const withDate = rows.filter(r => parseDate(r[b.date])).sort((p, q) => parseDate(p[b.date]) - parseDate(q[b.date]));
  return [...new Set(withDate.map(r => str(r[b.color])).filter(Boolean))];
}
// lines of text no wider than maxW, at most n (the last one ends in … when cut)
const resultIcon = v => /fail|lost|abort|no\b/i.test(v) ? "✗" : /partial|mixed|some/i.test(v) ? "◐" : /success|yes|done|won|ok\b/i.test(v) ? "✓" : "●";
function fmtSeconds(v) {
  if (!Number.isFinite(v)) return "–";
  if (v < 60) return `${+v.toFixed(0)} s`;
  if (v < 3600) return `${+(v / 60).toFixed(v < 600 ? 1 : 0)} min`;
  if (v < 86400) return `${+(v / 3600).toFixed(v < 36000 ? 1 : 0)} h`;
  const d = +(v / 86400).toFixed(1);
  return `${d} day${d === 1 ? "" : "s"}`;
}
// "90", "5 min", "2 h", "3 days" -> a number (times in seconds); null when blank or unreadable
function parseAmount(v) {
  const t = str(v).toLowerCase();
  if (!t) return null;
  const n = parseNum(t);
  if (Number.isFinite(n)) return n;
  const m = t.match(/^(-?[\d.]+)\s*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?)$/);
  if (!m) return null;
  const unit = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[m[2][0]];
  return +m[1] * unit;
}
// "1959" or 1959.5 -> that point in time; "1961-03", "Mar 1961", "1961-05-05" -> that date; else null
function parseWhen(v) {
  const t = str(v);
  if (!t) return null;
  if (/^-?\d{3,4}(\.\d+)?$/.test(t)) { const y = +t, y0 = Math.floor(y); const a = new Date(y0, 0, 1), z = new Date(y0 + 1, 0, 1); return new Date(+a + (y - y0) * (z - a)); }
  return parseDate(t);
}
const yearFloat = d => { const y = d.getFullYear(), a = new Date(y, 0, 1), z = new Date(y + 1, 0, 1); return y + (d - a) / (z - a); };
// "1", "0.25", "1/12", "quarter" -> years per mark
function parseYears(v) {
  const t = str(v).toLowerCase();
  if (!t) return null;
  const w = { year: 1, years: 1, quarter: 0.25, quarters: 0.25, month: 1 / 12, months: 1 / 12, decade: 10, "half year": 0.5 }[t];
  if (w) return w;
  const f = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (f) return +f[1] / +f[2];
  const n = parseNum(t);
  return n > 0 ? n : null;
}
// the label for a time-axis mark, given the years between marks
function markLabel(d, step) {
  const yy = "'" + String(d.getFullYear()).slice(-2);
  if (step >= 1) return String(d.getFullYear());
  if (Math.abs(step - 0.25) < 1e-6) return `Q${Math.floor(d.getMonth() / 3) + 1}${yy}`;
  if (Math.abs(step - 0.5) < 1e-6) return `H${d.getMonth() < 6 ? 1 : 2}${yy}`;
  return d3.timeFormat("%b")(d);
}
// light marks between the main ones: every month or quarter in [a0, a1] that isn't a main mark and leaves room
function minorMarks(kind, step, majors, a0, a1, posAt, room) {
  const m = kind === "quarters" ? 3 : kind === "months" ? 1 : 0;
  if (!m || m / 12 >= step - 1e-9) return [];
  const taken = new Set(majors.map(d => +d)), out = [];
  for (const d of d3.timeMonth.every(m).range(d3.timeDay.floor(a0), a1)) {
    if (taken.has(+d) || d < a0) continue;
    if (out.length && Math.abs(posAt(d) - posAt(out[out.length - 1])) < room) continue;
    out.push(d);
  }
  return out;
}
// the range's start gets a mark of its own when the regular marks begin later (a timeline from April 1959 still
// names 1959); marks then carry ._start so its month can be named only when it really is the 1st
function withStart(marks, a0) {
  if (!marks.length || +marks[0] - +a0 > 3 * 864e5) { const d = new Date(a0); d._start = true; return [d, ...marks]; }
  return marks;
}
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

let tlUid = 0;
function renderTimeline(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers } = ctx;
  const editable = !!(ctx.opts.editable && ctx.opts.onSettings);
  const edits = s.tlEdits && typeof s.tlEdits === "object" ? s.tlEdits : {};
  // height scale lines and values: the grid colour by default, or part way to the axis colour when asked
  const strongG = s.hGuides === "stronger";
  const guideStroke = strongG ? d3.interpolateRgb(theme.grid, theme.axis)(0.45) : theme.grid;
  const guideInk = strongG ? d3.interpolateRgb(theme.muted, theme.ink2)(0.45) : theme.muted;
  const featureSet = new Set(String(s.featureValues || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean));
  const isFeat = r => {
    if (b.feature == null) return false;
    const v = str(r[b.feature]).toLowerCase();
    return featureSet.size ? featureSet.has(v) : v !== "" && !/^(no|false|0)$/.test(v);
  };
  const data = (ctx.inst.project && ctx.inst.project.data) || [];
  const ev = ctx.rows.map((r, i) => ({ i, row: r, sheetRow: data.indexOf(r), date: parseDate(r[b.date]), label: str(r[b.label]), sub: b.sub != null && s.showSub ? str(r[b.sub]) : "",
    cat: b.color != null ? str(r[b.color]) : "", img: b.image != null && s.photos ? str(r[b.image]) : "", feat: isFeat(r),
    detail: b.detail != null ? str(r[b.detail]) : "", long: b.longStory != null ? str(r[b.longStory]) : "", hv: b.height != null ? parseNum(r[b.height]) : NaN,
    facts: s.showFacts ? (b.facts || []).map(c => ({ k: headers[c], v: str(r[c]), col: c })).filter(f => f.v) : [] }))
    .filter(e => e.date && e.label).sort((p, q) => p.date - q.date);
  const xFrom = parseWhen(s.xFrom), xTo = parseWhen(s.xTo);
  if (xFrom || xTo) for (let k = ev.length - 1; k >= 0; k--) if ((xFrom && ev[k].date < xFrom) || (xTo && ev[k].date > xTo)) ev.splice(k, 1);
  if (ev.length < 2) return ctx.empty(xFrom || xTo ? "Fewer than two events fall inside Time axis → From / To." : "A timeline needs a date column and at least two rows with a date and a title.");
  ev.forEach((e, k) => {
    if (!/^(https?:\/\/|data:image\/)/i.test(e.img)) e.img = "";
    e.key = `${isoDay(e.date)}|${e.label}`;
    e.ed = edits[e.key] || {};
    e.up = e.ed.side ? e.ed.side === "up" : k % 2 === 0;
    e.hidden = !!e.ed.hide;
  });
  const N = ev.length;
  const colorOf = e => e.cat ? ctx.colorOf(e.cat) : ctx.colorOf("__single");
  const muted = e => ctx.hl.size && !ctx.hl.has(e.label.toLowerCase()) && !ctx.hl.has(e.cat.toLowerCase());
  const fmtD = d3.timeFormat("%-d %b %Y");
  const saveEdit = (e, patch) => {
    const next = { ...edits, [e.key]: { ...e.ed, ...patch } };
    for (const k of Object.keys(next[e.key])) if (next[e.key][k] == null || next[e.key][k] === 0 || next[e.key][k] === false) delete next[e.key][k];
    if (!Object.keys(next[e.key]).length) delete next[e.key];
    ctx.opts.onSettings({ tlEdits: next });
  };

  // ---- cards: measured first, so the spacing can make room for them
  const down = s.direction === "down";
  const KX = down ? "vcx" : "cx", KY = down ? "vcy" : "cy";  // hand-moved cards keep separate offsets per direction
  const shape = s.flowShape === "auto" || !s.flowShape ? (b.height != null && ev.some(e => Number.isFinite(e.hv)) ? "height" : "wave") : s.flowShape;
  const hasH = shape === "height" && b.height != null && ev.some(e => Number.isFinite(e.hv));
  const laneGap = Math.min(+s.cardGap || 20, 24);
  // down on a narrow screen: the line runs along the left and every card gets the rest of the width
  const oneSide = down && (s.cardSides === "one" || (s.cardSides !== "both" && W < 640));
  if (oneSide) ev.forEach(e => { e.up = false; });
  const laneW = !down ? 0 : +s.bandHeight > 0 ? Math.min(+s.bandHeight, W * 0.5)
    : hasH ? (oneSide ? Math.max(92, Math.min(130, W * 0.25)) : Math.max(96, Math.min(150, W * 0.22))) : shape === "flat" ? 24 : oneSide ? 40 : Math.max(44, W * 0.12);
  const CW = oneSide ? Math.max(120, Math.min(440, W - laneW - laneGap - 14))
    : down ? Math.max(96, Math.min(+s.cardWidth || 184, (W - laneW - laneGap * 2 - 4) / 2))
    : Math.min(+s.cardWidth || 184, Math.max(110, W * 0.62));
  const plain = s.cardStyle === "plain", pad = plain ? 2 : 10, inner = CW - pad * 2;
  const PH = +s.photoHeight || 100, nStory = +s.storyLines || 0;
  const tf = +s.titleSize || 13, ff = +s.textSize || 11, sf = ff * 1.06, bf = ff * 0.95;
  ev.forEach(e => {
    const parts = [];
    if (e.img) parts.push({ kind: "photo", h: PH });
    if ((s.showBadge && e.cat) || s.showDate) {
      const bw = s.showBadge && e.cat ? measure(`${resultIcon(e.cat)} ${e.cat}`, bf, 700, font) + 14 : 0, dw = s.showDate ? measure(fmtD(e.date), bf, 400, font) : 0;
      const stacked = bw && dw && bw + dw + 10 > inner;
      parts.push({ kind: "top", h: stacked ? bf * 3.4 : bf * 1.9, stacked });
    }
    const tsz = e.feat ? tf * 1.08 : tf;
    wrapText(e.label, inner, tsz, 750, font, 2).forEach(text => parts.push({ kind: "text", text, size: tsz, weight: 750, fill: theme.ink, h: tsz * 1.25, col: b.label }));
    if (e.sub) wrapText(e.sub, inner, sf, 500, font, 2).forEach(text => parts.push({ kind: "text", text, size: sf, weight: 500, fill: theme.ink2, h: sf * 1.3, col: b.sub }));
    if (e.facts.length) parts.push({ kind: "gap", h: ff * 0.4 });
    e.facts.forEach(f => parts.push({ kind: "fact", k: f.k, v: fit(f.v, inner - Math.min(inner * 0.5, measure(f.k, ff, 400, font) + 8), ff, 600, font), h: ff * 1.4, col: f.col }));
    if (nStory && e.detail) {
      parts.push({ kind: "gap", h: ff * 0.4 });
      wrapText(e.detail, inner, ff, 400, font, nStory).forEach(text => parts.push({ kind: "text", text, size: ff, weight: 400, fill: theme.ink2, h: ff * 1.38, col: b.detail }));
    }
    e.parts = parts;
    e.h = d3.sum(parts, p => p.h) + pad * (e.img ? 1 : 1.6);
  });

  let laneMid = W / 2, laneHalf = 0, acrossStep = 1;
  // guide values for the height scale: the author's list (kept as typed), an even or ×N step, "none", or round
  // values never closer than pxMin
  const heightGuides = (sc, log, pxMin) => {
    const [a, z] = sc.domain(), lo = Math.min(a, z), hi = Math.max(a, z), txt = str(s.hStep).toLowerCase();
    const inRange = v => v >= lo * (lo > 0 ? 0.999 : 1) - 1e-9 && v <= hi * 1.001 + 1e-9;
    if (/^(none|off|no|hide)$/.test(txt)) return [];
    if (/[,;]/.test(txt) || /[a-z]/.test(txt)) {
      const list = txt.split(/[,;]/).map(parseAmount).filter(v => v != null && (!log || v > 0) && inRange(v));
      if (list.length) return [...new Set(list)].sort((p, q) => p - q);
    }
    const step = parseAmount(txt);
    if (step > 0 && !log) return d3.range(Math.ceil(lo / step - 1e-9) * step, hi + step * 1e-9, step).slice(0, 80);
    if (step > 1 && log) { const out = []; for (let v = 10 ** Math.floor(Math.log10(lo)); v <= hi * 1.001 && out.length < 60; v *= step) if (inRange(v)) out.push(+v.toPrecision(12)); if (out.length) return out; }
    const cands = s.heightFormat === "seconds" ? [1, 10, 60, 600, 3600, 36000, 86400, 864000, 8640000, 86400000] : log ? sc.ticks(6).filter(v => /^[125]/.test(String(v))) : sc.ticks(5);
    const out = [];
    for (const v of cands.filter(inRange).sort((p, q) => p - q)) if (!out.length || Math.abs(sc(v) - sc(out[out.length - 1])) >= pxMin) out.push(v);
    return out;
  };
  // years between time-axis marks: the author's choice, else the finest round step that leaves room for a label
  // where the axis starts when no From is set: 1 January of the first event's year (every year then begins alike)
  const snapStart = d => s.xStartAt === "event" ? d : s.xStartAt === "month" ? d3.timeMonth.floor(d) : d3.timeYear.floor(d);
  const MARK_STEPS = { years: 1, years2: 2, years5: 5, halves: 0.5, quarters: 0.25, months: 1 / 12 };
  const axisStepFor = (pxPerYear, room) => {
    const m = s.xMarks || "years";
    if (m === "custom") return parseYears(s.xStep) || 1;
    if (m !== "auto") return MARK_STEPS[m] || 1;
    return parseYears(s.xStep) || [0.25, 0.5, 1, 2, 5, 10, 20, 50].find(st => st * pxPerYear >= (room || fs * 5)) || 100;
  };
  let TW, H, xAt, yAt, baseY, baseX, heightAxis = null, bandTop = 0, bandBot = 0, axisH = 0, lead = +s.cardGap || 20, t0, t1, shown;
  const gg = layer(svg, "tl-guides"); gg.lower(); gg.selectAll("*").remove();
  layer(svg, "tl-glabels").selectAll("*").remove();
  const plot = svg.node().parentNode;
  if (!down) {
  // ---- x: true time (one px-per-day scale, so every year is as wide as the next), stretched, or even
  const mL = CW / 2 + 6, mR = CW / 2 + 6, gapX = 10, rowsMax = Math.max(1, +s.cardRows || 2);
  t0 = xFrom || snapStart(ev[0].date); t1 = xTo || ev[N - 1].date;
  const days = Math.max(1, (t1 - t0) / 864e5);
  // cards on one side go into rows: each wants to sit over its dot; it takes the first row with room within
  // half a card of that spot, else the row where it lands closest
  const pack = () => {
    let ok = true;
    for (const up of [true, false]) {
      const rows = [];
      for (const e of ev.filter(q => q.up === up && !q.hidden)) {
        const want = e.x - CW / 2;
        let best = null;
        for (let r = 0; r < rowsMax; r++) {
          const left = Math.max(want, rows[r] == null ? -Infinity : rows[r] + gapX);
          if (left - want <= CW * 0.5) { best = { r, left }; break; }
          if (!best || left < best.left) best = { r, left };
        }
        if (best.left - want > CW * 0.5) ok = false;
        rows[best.r] = best.left + CW;
        e.tier = best.r; e.bx = best.left;
      }
    }
    return ok;
  };
  if (s.spacing === "even" || s.spacing === "fit") {
    const minGap = CW / 2 + 10;
    const dts = ev.slice(1).map((e, k) => Math.max(0, (e.date - ev[k].date) / 864e5));
    const span = Math.max((+s.tlWidth || W) - mL - mR, minGap * (N - 1));
    let gaps;
    if (s.spacing === "even") gaps = dts.map(() => span / (N - 1));
    else {
      let lo = 0, hi = 1;
      const tot = k => d3.sum(dts, d => Math.max(minGap, d * k));
      while (tot(hi) < span && hi < 1e6) hi *= 2;
      for (let it = 0; it < 50; it++) { const m2 = (lo + hi) / 2; if (tot(m2) < span) lo = m2; else hi = m2; }
      gaps = dts.map(d => Math.max(minGap, d * hi));
    }
    let acc = mL;
    ev.forEach((e, k) => { if (k) acc += gaps[k - 1]; e.x = acc; });
    TW = Math.max(W, acc + mR);
    pack();
  } else {
    const place = k => { ev.forEach(e => { e.x = mL + (e.date - t0) / 864e5 * k; }); return pack(); };
    let k = Math.max(1e-6, (W - mL - mR) / days);
    if (+s.tlWidth > 0) { k = Math.max(1e-6, (+s.tlWidth - mL - mR) / days); place(k); }
    else if (!place(k)) {
      // widen until every card finds a row near its dot
      let lo = k, hi = k * 2;
      while (!place(hi) && hi < k * 400) { lo = hi; hi *= 2; }
      for (let it = 0; it < 30; it++) { const m2 = (lo + hi) / 2; if (place(m2)) hi = m2; else lo = m2; }
      k = hi; place(k);
    }
    TW = Math.max(W, mL + days * k + mR);
  }
  // where any moment falls on the x axis (between events when the spacing isn't true time)
  xAt = d => {
    if (s.spacing !== "even" && s.spacing !== "fit") return mL + (d - t0) / 864e5 * ((TW - mL - mR) / days || 1);
    if (d <= ev[0].date) return ev[0].x; if (d >= ev[N - 1].date) return ev[N - 1].x;
    const j = ev.findIndex(e => e.date >= d), a = ev[j - 1], z = ev[j];
    return a.x + (d - a.date) / ((z.date - a.date) || 1) * (z.x - a.x);
  };

  // ---- y: the line's band, between the two rows of cards
  const bandH = +s.bandHeight > 0 ? +s.bandHeight : hasH ? Math.max(150, fs * 11) : shape === "flat" ? fs * 2.5 : fs * 6;
  shown = ev.filter(e => !e.hidden);
  const gapY = fs * 0.6;
  const tierH = up => d3.range(rowsMax).map(r => d3.max(shown.filter(e => e.up === up && e.tier === r), e => e.h) || 0);
  const tUp = tierH(true), tDown = tierH(false);
  const stack = hs => d3.sum(hs) + gapY * Math.max(0, hs.filter(h => h > 0).length - 1);
  const upH = stack(tUp), downH = stack(tDown);
  acrossStep = axisStepFor((xAt(new Date(+t0 + 365.25 * 864e5)) - xAt(t0)) || 1);
  const minorStep = { months: 1 / 12, quarters: 0.25 }[s.xMinor || "months"] || 0;
  axisH = s.yearMarks ? (acrossStep < 0.25 - 1e-6 || (minorStep && minorStep < acrossStep - 1e-9) ? fs * 2.9 : fs * 1.7) : 0;  // months get a row; years go below
  bandTop = 6 + upH + lead; bandBot = bandTop + bandH;
  const mid = (bandTop + bandBot) / 2;
  if (hasH) {
    const pos = ev.map(e => e.hv).filter(v => Number.isFinite(v) && v > 0);
    const log = s.heightScale !== "linear" && pos.length && d3.min(pos) > 0;
    // the range: the data's, unless the author set a from / to (anything outside sits on the edge)
    let lo = log ? d3.min(pos) : 0, hi = log ? d3.max(pos) : (d3.max(ev, e => Number.isFinite(e.hv) ? e.hv : 0) || 1);
    const fixLo = parseAmount(s.hMin), fixHi = parseAmount(s.hMax);
    if (fixLo != null && (!log || fixLo > 0)) lo = fixLo;
    if (fixHi != null && (!log || fixHi > 0)) hi = fixHi;
    if (lo > hi) [lo, hi] = [hi, lo];
    if (lo === hi) hi = lo * 10 || 1;
    const sc = (log ? d3.scaleLog([lo, hi], [bandBot - fs, bandTop + fs]) : d3.scaleLinear([lo, hi], [bandBot - fs, bandTop + fs])).clamp(true);
    if (!log && fixLo == null && fixHi == null) sc.nice();
    baseY = e => Number.isFinite(e.hv) && (!log || e.hv > 0) ? sc(e.hv) : bandBot - fs;
    const fmtH = s.heightFormat === "seconds" ? fmtSeconds : ctx.fmt;
    const guides = heightGuides(sc, log, fs * 1.3);
    gg.selectAll("line").data(guides).join("line").attr("x1", 0).attr("x2", TW).attr("y1", v => sc(v)).attr("y2", v => sc(v)).attr("stroke", guideStroke).attr("stroke-dasharray", "2 4");
    // labels sit above the line (with a halo), so a line running along the left edge never hides them
    layer(svg, "tl-glabels").selectAll("text.gv").data(guides).join("text").attr("class", "gv").attr("x", 4).attr("y", v => sc(v) - 4).attr("font-size", fs * 0.72)
      .attr("fill", guideInk).attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke").attr("stroke-linejoin", "round").text(fmtH);
    gg.selectAll("text.gt").data(s.heightTitle ? [s.heightTitle] : []).join("text").attr("class", "gt").attr("x", 4).attr("y", bandTop - 2)
      .attr("font-size", fs * 0.76).attr("font-weight", 650).attr("fill", theme.ink2).text(d => "↑ " + d);
    heightAxis = () => ctx.axisHit("h", 0, bandTop - fs, Math.max(56, fs * 4), bandH + fs * 2, "Height scale", sc);
  } else {
    const amp = bandH * 0.5 * ((s.waveHeight ?? 55) / 100);
    baseY = shape === "flat" ? () => mid : shape === "zigzag" ? e => mid + (e.up ? -amp : amp)
      : (e => mid - amp * Math.sin(0.5 + (e.x - mL) / Math.max(1, TW - mL - mR) * Math.PI * Math.max(2, Math.round(N / 4))));
  }
  ev.forEach(e => { e.y = baseY(e) + (+e.ed.dy || 0); });
  H = bandBot + axisH + lead + downH + 8;
  // card boxes: in their row on their side of the line, then wherever they were dragged
  const below = (hs, r) => d3.sum(hs.slice(0, r)) + gapY * hs.slice(0, r).filter(h => h > 0).length;
  ev.forEach(e => {
    if (e.bx == null) e.bx = e.x - CW / 2;
    e.by = e.up ? bandTop - lead - below(tUp, e.tier || 0) - e.h : bandBot + axisH + lead + below(tDown, e.tier || 0);
    e.cx = e.bx + (+e.ed.cx || 0);
    e.cy = e.by + (+e.ed.cy || 0);
  });
  } else {
    // ---- down: time runs top to bottom on one px-per-day scale; the line runs down a lane in the middle and the
    // cards sit in a column on each side, each as close to its dot's height as the cards above it allow
    shown = ev.filter(e => !e.hidden);
    t0 = xFrom || snapStart(ev[0].date); t1 = xTo || ev[N - 1].date;
    const days = Math.max(1, (t1 - t0) / 864e5), gapV = fs * 0.6;
    const lineX = oneSide ? 8 + laneW / 2 : W / 2, laneL = lineX - laneW / 2, laneR = lineX + laneW / 2;
    // room for the upright scale labels, and for a year pill right at the top
    const scaleBase = 10 + (hasH ? fs * 4.2 + (s.heightTitle ? fs * 1.5 : 0) : 0);  // the scale labels end here
    const topPad = scaleBase + (s.yearMarks ? fs * 1.1 : 0);
    const packV = () => {
      let ok = true;
      for (const left of oneSide ? [false] : [true, false]) {
        let last = -Infinity;
        for (const e of shown.filter(q => q.up === left)) {
          const want = e.y - fs * 0.9, top = Math.max(want, last + gapV);
          if (top - want > Math.max(e.h * 1.1, fs * 5)) ok = false;
          e.by = top; e.bx = left ? laneL - laneGap - CW : laneR + laneGap;
          last = top + e.h;
        }
      }
      return ok;
    };
    let k, byK = false;  // byK: dots sit on one px-per-day scale (true time), so marks use it too
    const place = kk => { ev.forEach(e => { e.y = topPad + (e.date - t0) / 864e5 * kk; }); return packV(); };
    if (s.spacing === "even") {
      const stepE = Math.max(fs * 3, (d3.max(shown, e => e.h) || 60) / 2 + gapV);
      ev.forEach((e, i) => { e.y = topPad + i * stepE; });
      packV();
    } else if (+s.tlWidth > 0) { k = Math.max(1e-6, (+s.tlWidth - topPad - 20) / days); place(k); byK = true; }
    else if (s.spacing === "fit") {
      // by date, but pushed down wherever the card before (on the same side) needs the room: every card sits
      // beside its dot; quiet stretches keep some of their length, busy ones grow. Years are not to scale.
      const kf = (d3.sum(shown, e => e.h) + gapV * shown.length) / (oneSide ? 1 : 2) / days * 0.4;
      const lastBottom = { true: -Infinity, false: -Infinity };
      let prev = -Infinity;
      ev.forEach(e => {
        let y = topPad + (e.date - t0) / 864e5 * kf;
        if (!e.hidden) { y = Math.max(y, lastBottom[e.up] + gapV + fs * 0.9); lastBottom[e.up] = y - fs * 0.9 + e.h; }
        e.y = prev = Math.max(y, prev + 2);
      });
      packV();
    } else {
      // as short as possible while every card stays near its dot
      let lo = 1e-4, hi = 0.5;
      while (!place(hi) && hi < 1e4) { lo = hi; hi *= 2; }
      for (let it = 0; it < 30; it++) { const m2 = (lo + hi) / 2; if (place(m2)) hi = m2; else lo = m2; }
      k = hi; place(k); byK = true;
    }
    yAt = d => {
      if (byK) return topPad + (d - t0) / 864e5 * k;
      if (d <= ev[0].date) return ev[0].y; if (d >= ev[N - 1].date) return ev[N - 1].y;
      const j = ev.findIndex(e => e.date >= d), a = ev[j - 1], z = ev[j];
      return a.y + (d - a.date) / ((z.date - a.date) || 1) * (z.y - a.y);
    };
    // across the lane: the height column, a wave, a zig-zag towards each card, or straight
    if (hasH) {
      const pos = ev.map(e => e.hv).filter(v => Number.isFinite(v) && v > 0);
      const log = s.heightScale !== "linear" && pos.length && d3.min(pos) > 0;
      let lo = log ? d3.min(pos) : 0, hi = log ? d3.max(pos) : (d3.max(ev, e => Number.isFinite(e.hv) ? e.hv : 0) || 1);
      const fixLo = parseAmount(s.hMin), fixHi = parseAmount(s.hMax);
      if (fixLo != null && (!log || fixLo > 0)) lo = fixLo;
      if (fixHi != null && (!log || fixHi > 0)) hi = fixHi;
      if (lo > hi) [lo, hi] = [hi, lo];
      if (lo === hi) hi = lo * 10 || 1;
      const sc = (log ? d3.scaleLog([lo, hi], [laneL + fs * 0.5, laneR - fs * 0.5]) : d3.scaleLinear([lo, hi], [laneL + fs * 0.5, laneR - fs * 0.5])).clamp(true);
      if (!log && fixLo == null && fixHi == null) sc.nice();
      baseX = e => Number.isFinite(e.hv) && (!log || e.hv > 0) ? sc(e.hv) : laneL + fs * 0.5;
      const fmtH = s.heightFormat === "seconds" ? fmtSeconds : ctx.fmt;
      // the same guide rule as across, written upright over the top of the lane
      const guides = heightGuides(sc, log, fs * 0.78);
      layer(svg, "tl-guides").selectAll("line").data(guides).join("line").attr("x1", v => sc(v)).attr("x2", v => sc(v)).attr("y1", topPad - 2).attr("y2", 1e5)
        .attr("stroke", guideStroke).attr("stroke-dasharray", "2 4");
      layer(svg, "tl-glabels").selectAll("text.gv").data(guides).join("text").attr("class", "gv")
        .attr("transform", v => `translate(${sc(v) + fs * 0.26},${scaleBase - 5}) rotate(-90)`).attr("text-anchor", "start")
        .attr("font-size", fs * 0.72).attr("fill", guideInk).attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke").text(fmtH);
      layer(svg, "tl-glabels").selectAll("text.gt").data(s.heightTitle ? [s.heightTitle] : []).join("text").attr("class", "gt").attr("x", oneSide ? laneL : lineX).attr("y", 10 + fs * 0.9)
        .attr("text-anchor", oneSide ? "start" : "middle").attr("font-size", fs * 0.76).attr("font-weight", 650).attr("fill", theme.ink2)
        .attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke").text(d => d + " →");
      heightAxis = () => ctx.axisHit("h", laneL, 0, laneW, topPad, "Height scale", sc);
    } else {
      const amp = laneW * 0.5 * ((s.waveHeight ?? 55) / 100);
      const yEnd = ev[N - 1].y || 1;
      baseX = shape === "flat" ? () => lineX : shape === "zigzag" ? e => lineX + (e.up ? -amp : amp)
        : (e => lineX + amp * Math.sin(0.5 + e.y / yEnd * Math.PI * Math.max(2, Math.round(N / 4))));
    }
    ev.forEach(e => { e.x = baseX(e) + (+e.ed.vdx || 0); });
    ev.forEach(e => { e.cx = (e.bx ?? laneR + laneGap) + (+e.ed[KX] || 0); e.cy = (e.by ?? e.y) + (+e.ed[KY] || 0); });
    TW = W; laneMid = lineX; laneHalf = laneW / 2;
    H = Math.max(ev[N - 1].y, d3.max(shown, e => e.cy + e.h) || 0) + 16;
    layer(svg, "tl-guides").selectAll("line").attr("y2", H - 4);
  }
  // a fixed box (a Playground picture, a fixed export size) shows the whole timeline scaled to fit, like a picture;
  // otherwise it is drawn at full size and scrolls
  const fitBox = !!ctx.fixedH;
  // a live chart on the Canvas (opts.onCanvas) fills its box's height instead, and scrolls sideways like the Preview,
  // so its cards stay readable however long the timeline is
  // (pictures of the canvas, for Play, Present and the exports, always show the whole timeline)
  const box = fitBox && ctx.opts.onCanvas && ctx.opts.editable ? s.tlBox || "height" : "whole";
  const kH = box === "full" ? 1 : box === "height" ? Math.min(1, (ctx.fixedH - 16) / H) : 0, scrollH = kH > 0 && (TW * kH > W + 1 || H * kH > ctx.fixedH + 1);
  if (scrollH) svg.attr("width", TW * kH).attr("height", H * kH).attr("viewBox", `0 0 ${TW} ${H}`).attr("preserveAspectRatio", "xMinYMin meet");
  else if (fitBox) svg.attr("width", W).attr("height", ctx.fixedH).attr("viewBox", `0 0 ${TW} ${H}`).attr("preserveAspectRatio", "xMidYMin meet");
  else svg.attr("width", TW).attr("height", H).attr("viewBox", `0 0 ${TW} ${H}`).attr("preserveAspectRatio", null);
  if (heightAxis) heightAxis();  // double-click the scale's labels to set its range
  if (plot) { plot.style.overflowX = (TW > W + 1 && !fitBox) || scrollH ? "auto" : ""; plot.style.overflowY = scrollH && H * kH > ctx.fixedH + 1 ? "auto" : "hidden"; }

  // ---- the line
  const curves = { basis: d3.curveBasis, natural: d3.curveCatmullRom.alpha(0.5), linear: d3.curveLinear, step: d3.curveStepAfter };
  const lineGen = d3.line().curve(curves[s.flowCurve] || (down ? d3.curveMonotoneY : d3.curveMonotoneX));
  const pathOf = () => lineGen(down ? [[ev[0].x, Math.max(0, ev[0].y - fs * 1.6)], ...ev.map(e => [e.x, e.y]), [ev[N - 1].x, H]] : [[0, ev[0].y], ...ev.map(e => [e.x, e.y]), [TW, ev[N - 1].y]]);
  const uid = "tl" + (++tlUid);
  const defs = layer(svg, "tl-defs", "defs");
  defs.selectAll("*").remove();
  const gradient = s.lineColor === "gradient" || !s.lineColor;
  const stroke = s.lineColor === "ink" ? theme.ink2 : s.lineColor === "soft" ? theme.grid : s.lineColor === "custom" ? (s.lineCustom || "#2a78d6") : `url(#${uid}-grad)`;
  if (gradient) {
    const gr = defs.append("linearGradient").attr("id", uid + "-grad").attr("gradientUnits", "userSpaceOnUse").attr("x1", 0).attr("x2", down ? 0 : TW).attr("y1", 0).attr("y2", down ? H : 0);
    gr.selectAll("stop").data(ev).join("stop").attr("offset", e => down ? e.y / H : e.x / TW).attr("stop-color", e => muted(e) ? theme.other : colorOf(e));
  }
  if (s.cardStyle === "shadow") {
    const f = defs.append("filter").attr("id", uid + "-sh").attr("x", "-20%").attr("y", "-20%").attr("width", "140%").attr("height", "150%");
    f.append("feDropShadow").attr("dx", 0).attr("dy", 2).attr("stdDeviation", 3.5).attr("flood-color", "#000").attr("flood-opacity", s.theme === "light" ? 0.14 : 0.45);
  }
  const lw = +s.lineWidth || 5;
  const dash = s.lineDash === "dashed" ? `${lw * 3} ${lw * 2}` : s.lineDash === "dotted" ? `0 ${lw * 2}` : null;
  const lg0 = layer(svg, "tl-line");
  const d0 = pathOf();
  const halo = lg0.selectAll("path.halo").data([0]).join("path").attr("class", "halo").attr("d", d0).attr("fill", "none")
    .attr("stroke", theme.surface).attr("stroke-width", lw + 6).attr("stroke-linecap", "round").attr("stroke-opacity", s.transparent || dash ? 0 : 1);
  const line = lg0.selectAll("path.main").data([0]).join("path").attr("class", "main").attr("d", d0).attr("fill", "none")
    .attr("stroke", stroke).attr("stroke-width", lw).attr("stroke-linecap", "round").attr("stroke-opacity", Math.max(0.05, Math.min(1, +(s.lineOpacity ?? 0.6)))).attr("stroke-dasharray", dash);
  const animate = ctx.first && ctx.dur && !dash;
  if (animate) {
    const L = line.node().getTotalLength();
    line.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L).transition(t).duration(ctx.dur * 3).ease(d3.easeCubicInOut)
      .attr("stroke-dashoffset", 0).on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
  }
  // the time axis: marks at even steps (a year, a quarter, a month...), a baseline under the band
  const yg = layer(svg, "tl-years"); yg.lower(); yg.selectAll("*").remove();
  layer(svg, "tl-year0", "text").remove();
  let xScaleYears = null;
  // ---- time labels: every month name and year/quarter label can be renamed, moved sideways or hidden on its own
  // (settings.tlAxis = { "tm|1960-03-01": { text, dx, adx, hide } }; dx when time runs down, adx when across)
  const axEd = s.tlAxis && typeof s.tlAxis === "object" ? s.tlAxis : {};
  const monthName = d => s.monthFormat === "full" ? d3.timeFormat("%B")(d) : s.monthFormat === "letter" ? d3.timeFormat("%b")(d)[0]
    : s.monthFormat === "number" ? d3.timeFormat("%m")(d) : d3.timeFormat("%b")(d);
  const tkText = (key, def) => { const t = axEd[key] && axEd[key].text; return t != null && String(t).trim() !== "" ? String(t) : def; };
  const tkDx = key => +((axEd[key] || {})[down ? "dx" : "adx"]) || 0;
  const tkDy = key => +((axEd[key] || {})[down ? "dy" : "ady"]) || 0;
  const tkHide = key => !!(axEd[key] || {}).hide;
  const tkEdited = key => !!axEd[key];
  const tLabels = [];   // [selection, key fn, default-text fn, date fn] for the editor below
  if (s.yearMarks && down) {
    const a0 = new Date(t0), a1 = new Date(t1);
    // years per mark: the author's, else the finest of quarter, half, year... whose pills don't crowd
    const minGapPx = d3.min(d3.range(1, 9).map(q => yAt(new Date(+a0 + q * 91.3 * 864e5)) - yAt(new Date(+a0 + (q - 1) * 91.3 * 864e5)))) || 1;
    const step = (s.xMarks || "years") === "auto" && !parseYears(s.xStep) ? ([0.25, 0.5, 1, 2, 5, 10, 20, 50].find(st => minGapPx * st * 4 >= fs * 2.2) || 100) : axisStepFor(1);
    const iv = step >= 1 ? d3.timeYear.every(Math.round(step)) : d3.timeMonth.every(Math.max(1, Math.round(step * 12)));
    let marks = iv.range(d3.timeDay.offset(a0, -1), d3.timeDay.offset(a1, 1)).filter(d => d >= d3.timeDay.floor(a0) && d <= a1).slice(0, 400);
    marks = withStart(marks, a0);
    // never two pills on top of each other (spacing that isn't true time can squeeze a stretch)
    const keep = []; for (const d of marks) if (!keep.length || yAt(d) - yAt(keep[keep.length - 1]) >= fs * 1.7) keep.push(d);
    marks = keep;
    const major = d => step >= 1 || d.getMonth() === 0;
    yg.selectAll("line.mk").data(marks.filter(major)).join("line").attr("class", "mk").attr("x1", 0).attr("x2", W)
      .attr("y1", d => yAt(d)).attr("y2", d => yAt(d)).attr("stroke", theme.grid).attr("stroke-width", 1);
    const minors = minorMarks(s.xMinor || "months", step, marks, a0, a1, yAt, fs * 1.3);
    // month names on the side of the lane the author picked, at the distance they picked
    const laneL0 = laneMid - laneHalf, laneR0 = laneMid + laneHalf;
    const right = (s.monthSide || "right") === "right", gapM = +(s.monthGap ?? 8);
    const mnX = right ? laneR0 + gapM : laneL0 - gapM, anchor = right ? "start" : "end";
    // a faint dashed rule across the lane to the names; a wide clear copy makes it easy to click in the editor
    const ruleX = [right ? laneL0 : mnX + 3, right ? mnX - 3 : laneR0].sort((p, q) => p - q);
    yg.selectAll("line.mn").data(minors).join("line").attr("class", "mn").attr("x1", Math.min(ruleX[0], laneL0)).attr("x2", Math.max(ruleX[1], laneR0))
      .attr("y1", d => yAt(d)).attr("y2", d => yAt(d)).attr("stroke", theme.grid).attr("stroke-width", 1).attr("stroke-dasharray", "2 3");
    // every year's January is named (and the start of the range when it falls on a 1st), unless the year itself
    // sits on that side; a name that would sit under a card is left out unless the author has touched it
    const yearSide = s.yearPos === "left" || s.yearPos === "right" ? s.yearPos : null;
    const janD = minors.length && step >= 1 && yearSide !== (right ? "right" : "left") ? marks.filter(d => d.getMonth() === 0 || (d._start && d.getDate() === 1)) : [];
    const names = [...minors, ...janD].map(d => ({ d, key: `tm|${isoDay(d)}` }));
    const nameText = n => tkText(n.key, monthName(n.d)), nameX = n => mnX + tkDx(n.key);
    const under = n => {
      const w = measure(nameText(n), fs * 0.66, 650, font) + 4, x0n = anchor === "start" ? nameX(n) : nameX(n) - w, y = yAt(n.d);
      return shown.some(e => e.cy - 4 <= y && y <= e.cy + e.h + 4 && e.cx < x0n + w && e.cx + CW > x0n);
    };
    const visible = names.filter(n => !tkHide(n.key) && (tkEdited(n.key) || s.namesUnderCards === "show" || !under(n)));
    const mt = yg.selectAll("text.mn").data(visible, n => n.key).join("text").attr("class", "mn tlab").attr("x", nameX).attr("y", n => yAt(n.d) + tkDy(n.key)).attr("dy", "0.34em")
      .attr("text-anchor", anchor).attr("font-size", fs * 0.66).attr("font-weight", n => n.d.getMonth() === 0 ? 650 : 400)
      .attr("fill", n => n.d.getMonth() === 0 ? theme.ink2 : theme.muted).attr("fill-opacity", 0.85).text(nameText);
    tLabels.push([mt, n => n.key, n => monthName(n.d), n => n.d]);
    // hidden or covered names stay reachable in the editor through their rule
    if (ctx.opts.editable && s.freeLayout) {
      const hits = yg.selectAll("line.mnh").data(names, n => n.key).join("line").attr("class", "mnh").attr("x1", Math.min(ruleX[0], laneL0)).attr("x2", Math.max(ruleX[1], laneR0) + 30)
        .attr("y1", n => yAt(n.d)).attr("y2", n => yAt(n.d)).attr("stroke", "transparent").attr("stroke-width", 10).style("cursor", "pointer");
      tLabels.push([hits, n => n.key, n => monthName(n.d), n => n.d, true]);
    } else yg.selectAll("line.mnh").remove();
    const items = marks.map(d => ({ d, key: `ty|${isoDay(d)}` })).filter(n => !tkHide(n.key));
    const pills = layer(svg, "tl-glabels").selectAll("g.yp").data(items, n => n.key).join(en => { const g = en.append("g").attr("class", "yp tlab"); g.append("rect"); g.append("text"); return g; });
    const lab = n => tkText(n.key, markLabel(n.d, step)), pf = n => major(n.d) ? fs * 0.86 : fs * 0.74, pw = n => major(n.d) ? 750 : 550;
    const gapYr = +(s.yearGap ?? 8), pillW = n => measure(lab(n), pf(n), pw(n), font) + 12;
    const pillX = n => (yearSide === "right" ? laneR0 + gapYr + pillW(n) / 2 : yearSide === "left" ? laneL0 - gapYr - pillW(n) / 2 : laneMid) + tkDx(n.key);
    pills.select("text").attr("x", pillX).attr("y", n => yAt(n.d) + tkDy(n.key)).attr("dy", "0.36em").attr("text-anchor", "middle").attr("font-size", pf).attr("font-weight", pw)
      .attr("fill", n => major(n.d) ? theme.ink2 : theme.muted).text(lab);
    pills.select("rect").attr("x", n => pillX(n) - pillW(n) / 2).attr("y", n => yAt(n.d) + tkDy(n.key) - pf(n) * 0.82).attr("width", pillW)
      .attr("height", n => pf(n) * 1.64).attr("rx", n => pf(n) * 0.82).attr("fill", theme.surface).attr("stroke", n => major(n.d) ? theme.axis : theme.grid);
    tLabels.push([pills, n => n.key, n => markLabel(n.d, step), n => n.d]);
    if (ctx.opts.editable && s.freeLayout) {
      const yh = yg.selectAll("line.yph").data(marks.map(d => ({ d, key: `ty|${isoDay(d)}` })), n => n.key).join("line").attr("class", "yph")
        .attr("x1", 0).attr("x2", W).attr("y1", n => yAt(n.d)).attr("y2", n => yAt(n.d)).attr("stroke", "transparent").attr("stroke-width", 8).style("cursor", "pointer");
      tLabels.push([yh, n => n.key, n => markLabel(n.d, step), n => n.d, true]);
    } else yg.selectAll("line.yph").remove();
  }
  if (s.yearMarks && !down) {
    const a0 = new Date(t0), a1 = new Date(t1);
    const step = acrossStep;
    const iv = step >= 1 ? d3.timeYear.every(Math.round(step)) : d3.timeMonth.every(Math.max(1, Math.round(step * 12)));
    let marks = iv.range(d3.timeDay.offset(a0, -1), d3.timeDay.offset(a1, 1)).filter(d => d >= d3.timeDay.floor(a0) && d <= a1);
    if (marks.length > 400) marks = marks.filter((_, i) => i % Math.ceil(marks.length / 400) === 0);
    marks = withStart(marks, a0);
    // years alone when marks are a year or more apart; otherwise every mark is a month (Jan too) and the
    // year sits on a line below, under each January and under the first mark
    const months = step < 0.25 - 1e-6;
    const ax = bandBot + fs * 0.35, x0 = xAt(a0), x1 = xAt(a1);
    yg.append("line").attr("x1", x0).attr("x2", x1).attr("y1", ax).attr("y2", ax).attr("stroke", theme.axis).attr("stroke-width", 1);
    yg.selectAll("line.mk").data(marks).join("line").attr("class", "mk").attr("x1", d => xAt(d)).attr("x2", d => xAt(d))
      .attr("y1", d => step < 1 && d.getMonth() !== 0 ? ax : bandTop - lead * 0.3).attr("y2", ax + fs * 0.35)
      .attr("stroke", d => step < 1 && d.getMonth() !== 0 ? theme.axis : theme.grid).attr("stroke-width", 1);
    const minorsX = minorMarks(s.xMinor || "months", step, marks, a0, a1, xAt, fs * 1.8);
    const twoRows = minorsX.length && step >= 1;
    const majors = marks.map(d => ({ d, key: `ty|${isoDay(d)}` })).filter(n => !tkHide(n.key));
    const majorText = n => tkText(n.key, months ? monthName(n.d) : markLabel(n.d, step));
    const ml = yg.selectAll("text.ml").data(majors, n => n.key).join("text").attr("class", "ml tlab").attr("x", n => xAt(n.d) + tkDx(n.key)).attr("y", n => (twoRows ? ax + fs * 2.45 : ax + fs * 1.2) + tkDy(n.key))
      .attr("text-anchor", "middle").attr("font-size", n => months ? fs * 0.78 : step >= 1 || n.d.getMonth() === 0 ? fs * 0.95 : fs * 0.82)
      .attr("font-weight", n => months ? 400 : step >= 1 || n.d.getMonth() === 0 ? 700 : 500).attr("fill", theme.muted).text(majorText);
    tLabels.push([ml, n => n.key, n => months ? monthName(n.d) : markLabel(n.d, step), n => n.d]);
    yg.selectAll("line.mn").data(minorsX).join("line").attr("class", "mn").attr("x1", d => xAt(d)).attr("x2", d => xAt(d))
      .attr("y1", ax).attr("y2", ax + fs * 0.25).attr("stroke", theme.axis).attr("stroke-opacity", 0.6).attr("stroke-width", 1);
    // with light months showing, every January keeps its name on the month row and the year moves to the row below
    const janX = twoRows ? marks.filter(d => d.getMonth() === 0 || (d._start && d.getDate() === 1)) : [];
    const mnames = [...minorsX, ...janX].map(d => ({ d, key: `tm|${isoDay(d)}` })).filter(n => !tkHide(n.key));
    const mn = yg.selectAll("text.mn").data(mnames, n => n.key).join("text").attr("class", "mn tlab").attr("x", n => xAt(n.d) + tkDx(n.key)).attr("y", n => ax + fs * 1.1 + tkDy(n.key))
      .attr("text-anchor", "middle").attr("font-size", fs * 0.64).attr("fill", n => n.d.getMonth() === 0 ? theme.ink2 : theme.muted).attr("font-weight", n => n.d.getMonth() === 0 ? 650 : 400)
      .attr("fill-opacity", 0.8).text(n => tkText(n.key, monthName(n.d)));
    tLabels.push([mn, n => n.key, n => monthName(n.d), n => n.d]);
    const yearsBelow = months ? marks.filter((d, i) => d.getMonth() === 0 || i === 0).map(d => ({ d, key: `tyb|${isoDay(d)}` })).filter(n => !tkHide(n.key)) : [];
    const my = yg.selectAll("text.my").data(yearsBelow, n => n.key).join("text").attr("class", "my tlab").attr("x", n => xAt(n.d) + tkDx(n.key)).attr("y", n => ax + fs * 2.45 + tkDy(n.key))
      .attr("text-anchor", "middle").attr("font-size", fs * 0.95).attr("font-weight", 700).attr("fill", theme.muted).text(n => tkText(n.key, String(n.d.getFullYear())));
    tLabels.push([my, n => n.key, n => String(n.d.getFullYear()), n => n.d]);
    // the axis in years, for the double-click range box
    xScaleYears = d3.scaleLinear([yearFloat(a0), yearFloat(a1)], [x0, x1]);
    xScaleYears._step = step;
  }
  // the editor for one time label. Click a label (or a month's rule, for a name that is hidden) to select it; drag it
  // sideways to move it. While one is selected: ←/→ move it (Shift: further), ↑/↓ go to the previous / next label of
  // the same kind, Enter or just typing renames, Delete hides, Esc closes. A click anywhere else closes it too.
  if (ctx.opts.editable && ctx.opts.onSettings && plot && s.freeLayout) {
    const saveAx = (key, patch) => {
      const cur = { ...(axEd[key] || {}), ...patch };
      for (const k of Object.keys(cur)) if (cur[k] == null || cur[k] === "" || cur[k] === 0 || cur[k] === false) delete cur[k];
      const next = { ...axEd };
      if (Object.keys(cur).length) next[key] = cur; else delete next[key];
      ctx.opts.onSettings({ tlAxis: next });
    };
    const dxKey = down ? "dx" : "adx", dyKey = down ? "dy" : "ady";
    let box = plot.querySelector(":scope > .tl-axed");
    if (!box) { box = document.createElement("div"); box.className = "tl-tools tl-axed"; plot.appendChild(box); }
    box.hidden = true;
    // the clear click strips go under the labels, so clicking a label (Jan on a year's rule) reaches the label
    for (const t of tLabels) if (t[4]) t[0].lower();
    // every label by key: the drawn one if it is showing, else its click strip (hidden or covered names)
    const byKey = new Map();
    for (const [sel, keyOf, defOf, dateOf, hitOnly] of tLabels)
      for (const node of sel.nodes()) { const n = node.__data__, key = keyOf(n); if (!hitOnly || !byKey.has(key)) byKey.set(key, { key, def: defOf(n), d: dateOf(n), node, hit: !!hitOnly }); }
    const kindOf = key => key.split("|")[0];
    const posOf = node => {
      const pr = plot.getBoundingClientRect(), k = pr.width / plot.offsetWidth || 1, r = node.getBoundingClientRect();
      return [(r.left + r.width / 2 - pr.left) / k + plot.scrollLeft, (r.bottom - pr.top) / k];
    };
    const unmark = () => d3.select(svg.node()).selectAll(".tl-lsel").classed("tl-lsel", false);
    const closeEd = () => { box.hidden = true; plot.__tlAx = null; unmark(); };
    const openEd = key => {
      const it = byKey.get(key);
      if (!it) { closeEd(); return; }
      plot.__tlAx = { key };
      unmark();
      if (!it.hit) d3.select(it.node).classed("tl-lsel", true);
      box.textContent = "";
      const cur = axEd[key] || {};
      const title = document.createElement("b"); title.textContent = d3.timeFormat(key.startsWith("tm") ? "%b %Y" : "%Y")(it.d); box.appendChild(title);
      const inp = document.createElement("input"); inp.type = "text"; inp.value = cur.text || ""; inp.placeholder = it.def; inp.size = Math.max(5, it.def.length + 2);
      inp.title = "Rename this label (empty = automatic). Enter saves, Esc cancels.";
      inp.addEventListener("keydown", e => {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); inp.blur(); }
        else if (e.key === "Escape") { e.preventDefault(); inp.value = cur.text || ""; inp.blur(); }
      });
      inp.addEventListener("change", () => saveAx(key, { text: inp.value.trim() || null }));
      box.appendChild(inp);
      const btn = (text, title, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.title = title; b.onclick = e => { e.stopPropagation(); fn(e); }; box.appendChild(b); return b; };
      const nudge = (k, sign, e) => saveAx(key, { [k]: Math.round((+cur[k] || 0) + sign * (e.shiftKey ? 10 : 2)) });
      btn("◀", "Move left (Shift: further)", e => nudge(dxKey, -1, e));
      btn("▶", "Move right (Shift: further)", e => nudge(dxKey, 1, e));
      btn("▲", "Move up (Shift: further)", e => nudge(dyKey, -1, e));
      btn("▼", "Move down (Shift: further)", e => nudge(dyKey, 1, e));
      btn(cur.hide ? "Show" : "Hide", cur.hide ? "Show this label again (Delete)" : "Hide just this label (Delete)", () => saveAx(key, { hide: !cur.hide }));
      if (Object.keys(cur).length) btn("Reset", "Back to the automatic name and place", () => { const next = { ...axEd }; delete next[key]; ctx.opts.onSettings({ tlAxis: next }); });
      box.hidden = false;
      const at = posOf(it.node);
      box.style.left = Math.max(plot.scrollLeft + 4, Math.min(plot.scrollLeft + plot.clientWidth - box.offsetWidth - 4, at[0] - box.offsetWidth / 2)) + "px";
      box.style.top = Math.max(0, at[1] + 8) + "px";
    };
    for (const [sel, keyOf, , , hitOnly] of tLabels) {
      sel.style("cursor", hitOnly ? "pointer" : "move").attr("pointer-events", hitOnly ? "stroke" : null).style("translate", null);
      sel.on("click.tlax", (ev, n) => { ev.stopPropagation(); if (ev.currentTarget.__tlMoved) return; openEd(keyOf(n)); });
      if (hitOnly) continue;
      sel.call(d3.drag().on("start", function () { this.__tlMoved = false; this.__dx = 0; this.__dy = 0; })
        .on("drag", function (ev) {
          this.__dx += ev.dx; this.__dy += ev.dy;
          if (Math.abs(this.__dx) + Math.abs(this.__dy) > 2) this.__tlMoved = true;
          this.style.translate = `${this.__dx}px ${this.__dy}px`;
        })
        .on("end", function (ev, n) {
          const moved = this.__tlMoved, key = keyOf(n), cur = axEd[key] || {};
          setTimeout(() => { this.__tlMoved = false; }, 0);
          if (moved) { plot.__tlAx = { key }; saveAx(key, { [dxKey]: Math.round((+cur[dxKey] || 0) + this.__dx), [dyKey]: Math.round((+cur[dyKey] || 0) + this.__dy) }); }
        }));
    }
    // keys and outside clicks: one listener of each per chart, replaced on every redraw
    const typing = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (plot.__tlAxKeys) document.removeEventListener("keydown", plot.__tlAxKeys);
    plot.__tlAxKeys = e => {
      if (!plot.isConnected) { document.removeEventListener("keydown", plot.__tlAxKeys); return; }
      if (!plot.__tlAx || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = plot.__tlAx.key, cur = axEd[key] || {};
      const mv = { ArrowLeft: [dxKey, -1], ArrowRight: [dxKey, 1], ArrowUp: [dyKey, -1], ArrowDown: [dyKey, 1] }[e.key];
      if (mv) {
        e.preventDefault();
        saveAx(key, { [mv[0]]: Math.round((+cur[mv[0]] || 0) + mv[1] * (e.shiftKey ? 10 : 2)) });
      } else if (e.key === "Tab") {
        // Tab / Shift+Tab: the next / previous label of the same kind
        e.preventDefault();
        const same = [...byKey.values()].filter(v => kindOf(v.key) === kindOf(key)).sort((p, q) => p.d - q.d);
        const i = same.findIndex(v => v.key === key), j = i + (e.shiftKey ? -1 : 1);
        if (same[j]) openEd(same[j].key);
      } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); saveAx(key, { hide: !cur.hide }); }
      else if (e.key === "Escape") { e.preventDefault(); closeEd(); }
      else if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); const i = box.querySelector("input"); if (i) { i.focus(); i.select(); } }
      else if (e.key.length === 1 && e.key !== " ") { const i = box.querySelector("input"); if (i) { e.preventDefault(); i.focus(); i.value = e.key; } }
    };
    document.addEventListener("keydown", plot.__tlAxKeys);
    if (plot.__tlAxOut) document.removeEventListener("pointerdown", plot.__tlAxOut, true);
    plot.__tlAxOut = e => {
      if (!plot.isConnected) { document.removeEventListener("pointerdown", plot.__tlAxOut, true); return; }
      if (plot.__tlAx && !box.contains(e.target) && !(e.target.closest && e.target.closest(".tlab, .mnh, .yph"))) closeEd();
    };
    document.addEventListener("pointerdown", plot.__tlAxOut, true);
    if (plot.__tlAx) openEd(plot.__tlAx.key);
  }

  // ---- leaders, cards and dots
  const delayOf = e => animate ? ctx.dur * 3 * (down ? e.y / H : e.x / TW) : 0;
  const leaderEnd = e => {
    if (down) {
      const ey = Math.max(e.cy + 8, Math.min(e.cy + e.h - 8, e.y));
      return [e.x < e.cx ? e.cx : e.x > e.cx + CW ? e.cx + CW : (e.up ? e.cx + CW : e.cx), ey];
    }
    const ex = Math.max(e.cx + 8, Math.min(e.cx + CW - 8, e.x));
    return [ex, e.y < e.cy ? e.cy : e.y > e.cy + e.h ? e.cy + e.h : (e.up ? e.cy + e.h : e.cy)];
  };
  const ldg = layer(svg, "tl-leaders");
  const leaders = ldg.selectAll("line").data(shown, e => e.key).join("line").attr("stroke", e => colorOf(e)).attr("stroke-opacity", 0.55).attr("stroke-width", 1.2)
    .attr("x1", e => e.x).attr("y1", e => e.y).attr("x2", e => leaderEnd(e)[0]).attr("y2", e => leaderEnd(e)[1]);
  const cg = layer(svg, "tl-cards");
  const cards = cg.selectAll("g.card").data(shown, e => e.key).join("g").attr("class", "card").attr("data-row", e => e.label);
  cards.selectAll("*").remove();
  cards.each(function (e) {
    const g = d3.select(this), c = colorOf(e), cx = e.cx;
    const r = +s.cardRadius;
    const top = e.cy;
    if (!plain) g.append("rect").attr("class", "cbox").attr("x", cx).attr("y", top).attr("width", CW).attr("height", e.h).attr("rx", Number.isFinite(r) ? r : 10)
      .attr("fill", theme.surface).attr("stroke", e.feat ? c : s.cardStyle === "shadow" ? "none" : theme.grid).attr("stroke-width", e.feat ? 2 : 1)
      .attr("filter", s.cardStyle === "shadow" ? `url(#${uid}-sh)` : null);
    else g.append("rect").attr("class", "cbox").attr("x", cx).attr("y", top).attr("width", CW).attr("height", e.h).attr("fill", "transparent");
    let y = top + (e.img ? 0 : pad * 0.8);
    const rr = Math.min(Number.isFinite(r) ? r : 10, 12);
    for (const p of e.parts) {
      if (p.kind === "photo") {
        const id = `${uid}-p${e.i}`;
        defs.append("clipPath").attr("id", id).append("path")
          .attr("d", plain ? `M${cx},${y}h${CW}v${PH}h${-CW}z` : `M${cx + 1},${y + 1 + rr}a${rr},${rr} 0 0 1 ${rr},${-rr}h${CW - 2 - rr * 2}a${rr},${rr} 0 0 1 ${rr},${rr}v${PH - 1 - rr}h${-(CW - 2)}z`);
        g.append("image").attr("href", e.img).attr("x", cx + 1).attr("y", y + 1).attr("width", CW - 2).attr("height", PH - 1)
          .attr("preserveAspectRatio", "xMidYMid slice").attr("clip-path", `url(#${id})`);
        y += PH + pad * 0.6;
      } else if (p.kind === "top") {
        if (s.showBadge && e.cat) {
          const txt = `${resultIcon(e.cat)} ${e.cat}`, w = measure(txt, bf, 700, font) + 14, bc = muted(e) ? theme.other : c;
          const bg = g.append("g").attr("class", "badge").attr("data-ck", e.cat).attr("data-col", b.color);
          bg.append("rect").attr("x", cx + pad).attr("y", y).attr("width", w).attr("height", bf * 1.55).attr("rx", bf * 0.78).attr("fill", bc);
          bg.append("text").attr("x", cx + pad + 7).attr("y", y + bf * 1.12).attr("font-size", bf).attr("font-weight", 700).attr("fill", contrastInk(bc)).text(txt);
        }
        if (s.showDate) g.append("text").attr("class", "ed").attr("data-col", b.date).attr("x", p.stacked ? cx + pad : cx + CW - pad).attr("y", y + bf * (p.stacked ? 2.75 : 1.12)).attr("text-anchor", p.stacked ? "start" : "end")
          .attr("font-size", bf).attr("fill", theme.muted).text(fmtD(e.date));
        y += p.h;
      } else if (p.kind === "text") {
        y += p.h;
        g.append("text").attr("class", "ed").attr("data-col", p.col).attr("x", cx + pad).attr("y", y - p.h * 0.25).attr("font-size", p.size).attr("font-weight", p.weight).attr("fill", p.fill).text(p.text);
      } else if (p.kind === "fact") {
        y += p.h;
        const tx = g.append("text").attr("class", "ed").attr("data-col", p.col).attr("x", cx + pad).attr("y", y - p.h * 0.3).attr("font-size", ff);
        tx.append("tspan").attr("fill", theme.muted).text(p.k + "  ");
        tx.append("tspan").attr("fill", theme.ink).attr("font-weight", 600).text(p.v);
      } else y += p.h;
    }
  });
  cards.attr("opacity", animate ? 0 : e => muted(e) ? 0.45 : 1).transition(t).delay(e => delayOf(e) + ctx.dur * 0.2).attr("opacity", e => muted(e) ? 0.45 : 1);
  const dg = layer(svg, "tl-dots");
  const dots = dg.selectAll("g.dot").data(ev, e => e.key).join(en => { const g = en.append("g").attr("class", "dot"); g.append("circle"); g.append("text"); return g; });
  const ds = +s.dotSize || 8, rOf = e => (e.feat ? ds * 1.3 : ds) + lw * 0.25;
  const ring = s.dotStyle === "ring";
  dots.select("circle").attr("cx", e => e.x).attr("cy", e => e.y).attr("fill", e => ring ? theme.surface : muted(e) ? theme.other : colorOf(e))
    .attr("stroke", e => ring ? (muted(e) ? theme.other : colorOf(e)) : theme.surface).attr("stroke-width", e => ring ? Math.max(2.5, rOf(e) * 0.4) : 2.5)
    .attr("stroke-dasharray", e => e.hidden ? "3 2" : null).attr("r", animate ? 0 : rOf);
  dots.select("text").attr("x", e => e.x).attr("y", e => e.y).attr("dy", "0.36em").attr("text-anchor", "middle").attr("font-size", e => rOf(e) * 1.05).attr("font-weight", 800)
    .attr("fill", e => contrastInk(muted(e) ? theme.other : colorOf(e))).attr("pointer-events", "none")
    .text(e => s.dotStyle === "icon" && e.cat ? resultIcon(e.cat) : "").attr("opacity", animate ? 0 : 1);
  dots.select("circle").transition(t).delay(delayOf).duration(animate ? 450 : ctx.dur).ease(d3.easeBackOut).attr("r", rOf);
  dots.select("text").transition(t).delay(e => delayOf(e) + (animate ? 250 : 0)).attr("opacity", 1);
  // signature: a light that travels the line, and ripples spreading from chosen events (SMIL, so HTML exports keep them)
  const tsg = sigLayer(svg, "tlsig"); dg.node().parentNode.insertBefore(tsg.node(), dg.node());
  if (s.tlComet) {
    const Lp = line.node().getTotalLength() || 1, dur = clampV(Lp / 110, 6, 40), glowF = glowFilter(svg, 4), cc = s.lineColor === "custom" ? (s.lineCustom || "#2a78d6") : colorOf(ev[N - 1]);
    for (let i = 0; i < 2; i++) {
      const c = tsg.append("g");
      c.append("circle").attr("r", lw * 1.6 + 3).attr("fill", cc).attr("opacity", 0.55).attr("filter", glowF);
      c.append("circle").attr("r", lw * 0.6 + 1.5).attr("fill", s.theme === "light" || !s.theme ? "#fff" : theme.ink);
      c.append("animateMotion").attr("path", d0).attr("dur", dur + "s").attr("begin", (-i * dur / 2) + "s").attr("repeatCount", "indefinite").attr("calcMode", "linear");
      // hidden until the motion runs, so it never sits parked at the top left of the picture
      c.attr("opacity", 0).append("set").attr("attributeName", "opacity").attr("to", 1).attr("begin", "0s");
    }
  }
  const pulse = s.tlPulse || "none";
  const rip = pulse === "none" ? [] : pulse === "all" ? ev : pulse === "last" ? [ev[N - 1]] : ev.filter(e => e.feat);
  for (const [i, e] of rip.entries()) {
    if (muted(e)) continue;
    for (let k = 0; k < 2; k++) {
      const c = tsg.append("circle").attr("cx", e.x).attr("cy", e.y).attr("r", rOf(e)).attr("fill", "none").attr("stroke", colorOf(e)).attr("stroke-width", 2).attr("opacity", 0);
      const begin = (-((i * 0.37 + k * 1.3) % 2.6)).toFixed(2) + "s";
      c.append("animate").attr("attributeName", "r").attr("values", `${rOf(e)};${rOf(e) * 3.4}`).attr("dur", "2.6s").attr("begin", begin).attr("repeatCount", "indefinite");
      c.append("animate").attr("attributeName", "opacity").attr("values", "0.7;0").attr("dur", "2.6s").attr("begin", begin).attr("repeatCount", "indefinite");
    }
  }

  // ---- popups
  // with a full story, the card already shows the facts, so the popup just points to the story
  const storied = editable && s.freeLayout ? [] : shown.filter(e => e.long);
  const tipFor = e => e.long && storied.includes(e)
    ? { title: e.label, color: colorOf(e), sub: "Click or tap to read the story", rows: [{ name: "Date", value: fmtD(e.date) }] }
    : { title: e.label, color: colorOf(e), sub: e.detail,
      rows: [{ name: "Date", value: fmtD(e.date) }, ...(e.cat ? [{ name: headers[b.color], value: `${resultIcon(e.cat)} ${e.cat}`, color: colorOf(e) }] : []),
        ...(b.sub != null && str(e.row[b.sub]) ? [{ name: headers[b.sub], value: str(e.row[b.sub]) }] : []), ...e.facts.map(f => ({ name: f.k, value: f.v }))] };
  ctx.hover(dots, tipFor);
  if (!editable || !s.freeLayout) ctx.hover(cards, tipFor);
  if (storied.length) {
    const has = e => storied.includes(e);
    const go = (ev, e) => { if (!has(e)) return; ev.stopPropagation(); ctx.tip.hide(); openStory(storied.indexOf(e)); };
    cards.classed("has-story", has).on("click.story", go)
      .attr("tabindex", e => has(e) ? 0 : null).attr("role", e => has(e) ? "button" : null)
      .attr("aria-label", e => has(e) ? `${e.label}, ${fmtD(e.date)}. Read the story` : null)
      .on("keydown.story", (ev, e) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(ev, e); } });
    dots.classed("has-story", has).on("click.story", go);
  }
  // the story panel sits on the page (not in the chart), as a side panel or, on phones, a sheet from the bottom
  function openStory(i) {
    if (document.__flStoryClose) document.__flStoryClose();
    const back = document.activeElement, n = storied.length;
    const wrap = el("div", "fl-story-wrap", document.body);
    for (const [k, v] of Object.entries({ surface: theme.surface, ink: theme.ink, ink2: theme.ink2, muted: theme.muted, grid: theme.grid, font }))
      wrap.style.setProperty("--fl-" + k, v);
    const shade = el("div", "fl-story-back", wrap);
    const box = el("div", "fl-story", wrap);
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", `${uid}-story-h`);
    const x = el("button", "fl-story-x", box); x.type = "button"; x.setAttribute("aria-label", "Close"); x.textContent = "×";
    const body = el("div", "fl-story-body", box);
    const nav = el("div", "fl-story-nav", box);
    const prev = el("button", "", nav), pos = el("span", "fl-story-pos", nav), next = el("button", "", nav);
    prev.type = next.type = "button"; prev.textContent = "← Previous"; next.textContent = "Next →";
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const fill = () => {
      const e = storied[i];
      body.textContent = ""; body.scrollTop = 0;
      if (e.img) { const im = el("img", "fl-story-photo", body); im.src = e.img; im.alt = ""; }
      const meta = el("div", "fl-story-meta", body);
      if (e.cat) { const bd = el("span", "fl-story-badge", meta); bd.style.background = colorOf(e); bd.textContent = `${resultIcon(e.cat)} ${e.cat}`; }
      el("span", "", meta).textContent = fmtD(e.date);
      const h = el("h2", "", body); h.id = `${uid}-story-h`; h.textContent = e.label;
      if (b.sub != null && str(e.row[b.sub])) el("div", "fl-story-sub", body).textContent = str(e.row[b.sub]);
      const txt = el("div", "fl-story-text", body);
      e.long.split(/\n\s*\n/).forEach(par => { el("p", "", txt).textContent = par.trim(); });
      if (e.facts.length) {
        const f = el("div", "fl-story-facts", body);
        e.facts.forEach((fc, k) => { if (k) f.appendChild(document.createTextNode(" · ")); f.appendChild(document.createTextNode(fc.k + " ")); el("b", "", f).textContent = fc.v; });
      }
      if (s.storySource) el("div", "fl-story-src", body).textContent = s.storySource;
      pos.textContent = `${i + 1} of ${n}`;
      prev.disabled = i === 0; next.disabled = i === n - 1;
      cards.classed("story-on", c => c.key === e.key);
      // bring the card into view behind the panel: centred beside the side panel, near the top above a phone's sheet
      const node = cards.filter(c => c.key === e.key).node();
      if (node && node.isConnected) {
        const r = node.getBoundingClientRect(), sheet = innerWidth <= 640;
        scrollTo({ top: Math.max(0, scrollY + r.top - (sheet ? 16 : Math.max(16, (innerHeight - r.height) / 2))) });
      }
    };
    const step = d => { const j = i + d; if (j >= 0 && j < n) { i = j; fill(); } };
    const keys = ev => {
      if (ev.key === "Escape") { ev.preventDefault(); close(); }
      else if (ev.key === "ArrowLeft") step(-1);
      else if (ev.key === "ArrowRight") step(1);
      else if (ev.key === "Tab") {  // keep focus inside the panel
        const f = [...box.querySelectorAll("button:not(:disabled)")];
        if (!f.length) return;
        if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
        else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
      }
    };
    function close() {
      document.removeEventListener("keydown", keys);
      wrap.remove(); document.body.style.overflow = overflow;
      cards.classed("story-on", false);
      document.__flStoryClose = null;
      if (back && back.focus && back.isConnected) back.focus({ preventScroll: true });
    }
    document.__flStoryClose = close;
    x.onclick = close; shade.onclick = close;
    prev.onclick = () => step(-1); next.onclick = () => step(1);
    document.addEventListener("keydown", keys);
    fill();
    x.focus({ preventScroll: true });
  }
  ldg.lower(); yg.lower(); gg.lower(); layer(svg, "tl-glabels").raise(); cg.raise(); dg.raise();
  if (xScaleYears && !down) ctx.axisHit("x", 0, bandBot, TW, axisH, "Time axis", xScaleYears, { Min: "xFrom", Max: "xTo", Step: "xStep", set: {}, unset: { xMarks: "years" }, stepSet: { xMarks: "custom" } });
  dg.raise();  // dots stay on top of the axis hit areas, so they can still be dragged
  if (!editable || !plot || !s.freeLayout) {
    // guided: no hand editing, so no editors or listeners left from free layout
    if (plot) { for (const k of ["__tlAxKeys", "__tlCardKeys"]) if (plot[k]) document.removeEventListener("keydown", plot[k]); for (const k of ["__tlAxOut", "__tlCardOut"]) if (plot[k]) document.removeEventListener("pointerdown", plot[k], true); plot.querySelectorAll(":scope > .tl-tools").forEach(b => { if (!b.classList.contains("fl-pbox") && !b.classList.contains("fl-pmenu")) b.hidden = true; }); plot.__tlSel = null; plot.__tlAx = null; }
    return;
  }

  // ---- hand editing (editor only): drag dots and cards, a small toolbar, text edited in place
  cards.style("cursor", "grab");
  dots.style("cursor", down ? "ew-resize" : "ns-resize");
  cards.selectAll(".ed").style("cursor", "text");
  const redrawLine = () => { const d = pathOf(); line.attr("d", d); halo.attr("d", d); };
  const scaleK = () => (plot.getBoundingClientRect().width / plot.offsetWidth) || 1;
  dots.call(d3.drag().on("start", function () { ctx.tip.hide(); d3.select(this).raise(); this.__moved = 0; })
    .on("drag", function (event, e) {
      if (down) { e.x = Math.max(4, Math.min(W - 4, e.x + event.dx)); this.__moved += Math.abs(event.dx); }
      else { e.y = Math.max(4, Math.min(H - 4, e.y + event.dy)); this.__moved += Math.abs(event.dy); }
      d3.select(this).select("circle").attr("cx", e.x).attr("cy", e.y); d3.select(this).select("text").attr("x", e.x).attr("y", e.y);
      leaders.filter(q => q === e).attr("x1", e.x).attr("y1", e.y).attr("x2", leaderEnd(e)[0]).attr("y2", leaderEnd(e)[1]);
      redrawLine();
    })
    .on("end", function (event, e) {
      if (this.__moved > 2) saveEdit(e, down ? { vdx: Math.round(e.x - baseX(e)) } : { dy: Math.round(e.y - baseY(e)) });
      else select(e);
    }));
  cards.call(d3.drag().filter(ev0 => !ev0.button)
    .on("start", function (event) { ctx.tip.hide(); this.__moved = 0; this.__down = event.sourceEvent && event.sourceEvent.target; d3.select(this).raise(); })
    .on("drag", function (event, e) {
      this.__moved += Math.abs(event.dx) + Math.abs(event.dy);
      if (this.__moved < 4) return;
      e.cx += event.dx; e.cy += event.dy;
      d3.select(this).attr("transform", `translate(${e.cx - (e.bx + (+e.ed[KX] || 0))},${e.cy - (e.by + (+e.ed[KY] || 0))})`).style("cursor", "grabbing");
      leaders.filter(q => q === e).attr("x2", leaderEnd(e)[0]).attr("y2", leaderEnd(e)[1]);
    })
    .on("end", function (event, e) {
      if (this.__moved >= 4) { saveEdit(e, { [KX]: Math.round(e.cx - e.bx), [KY]: Math.round(e.cy - e.by) }); return; }
      const target = this.__down;  // where the press started: the text or badge that was clicked
      const ed = target && target.closest && target.closest(".ed");
      if (ed && ctx.opts.onCell && ed.getAttribute("data-col") !== null) editText(e, ed);
      else if (!(target && target.closest && target.closest(".badge"))) select(e);
    }));

  // toolbar for the selected event
  let bar = plot.querySelector(":scope > .tl-tools:not(.tl-axed):not(.fl-pbox):not(.fl-pmenu)");
  if (!bar) { bar = document.createElement("div"); bar.className = "tl-tools"; plot.appendChild(bar); }
  bar.hidden = true;
  const closeBar = () => { bar.hidden = true; plot.__tlSel = null; cards.classed("tl-csel", false); dots.classed("tl-csel", false); };
  function select(e) {
    plot.__tlSel = e.key;
    cards.classed("tl-csel", c => c.key === e.key); dots.classed("tl-csel", c => c.key === e.key);
    bar.textContent = "";
    const btn = (text, title, fn) => { const x = document.createElement("button"); x.type = "button"; x.textContent = text; x.title = title; x.onclick = ev2 => { ev2.stopPropagation(); closeBar(); fn(); }; bar.appendChild(x); };
    const name = document.createElement("b"); name.textContent = e.label; bar.appendChild(name);
    const flip = down ? (e.up ? "→ Right of the line" : "← Left of the line") : (e.up ? "↓ Below the line" : "↑ Above the line");
    if (!e.hidden && !oneSide) btn(flip, "Move the card to the other side", () => saveEdit(e, { side: e.up ? "down" : "up", [KX]: null, [KY]: null }));
    btn(e.hidden ? "Show card" : "Hide card", e.hidden ? "Bring the card back" : "Keep the dot, hide the card", () => saveEdit(e, { hide: !e.hidden }));
    if (Object.keys(e.ed).length) btn("Reset", "Undo the hand changes to this event", () => { const next = { ...edits }; delete next[e.key]; ctx.opts.onSettings({ tlEdits: next }); });
    bar.hidden = false;
    const left = Math.max(plot.scrollLeft + 4, Math.min(plot.scrollLeft + plot.clientWidth - bar.offsetWidth - 4, (e.hidden ? e.x : e.cx + CW / 2) - bar.offsetWidth / 2));
    const top = e.hidden ? e.y + 16 : e.up ? Math.max(0, e.cy - bar.offsetHeight - 6) : e.cy + e.h + 6;
    bar.style.left = left + "px"; bar.style.top = top + "px";
  }
  const sel = plot.__tlSel && ev.find(e => e.key === plot.__tlSel);
  if (sel) select(sel);
  // a click anywhere outside the card, its dot and the toolbar closes the toolbar
  svg.on("click.tlsel", null);
  if (plot.__tlCardOut) document.removeEventListener("pointerdown", plot.__tlCardOut, true);
  plot.__tlCardOut = event => {
    if (!plot.isConnected) { document.removeEventListener("pointerdown", plot.__tlCardOut, true); return; }
    if (plot.__tlSel && !bar.contains(event.target) && !(event.target.closest && event.target.closest(".card, .dot"))) closeBar();
  };
  document.addEventListener("pointerdown", plot.__tlCardOut, true);
  // keys for the selected card: arrows move it (Shift: further), Delete hides or shows it, Esc closes
  if (plot.__tlCardKeys) document.removeEventListener("keydown", plot.__tlCardKeys);
  plot.__tlCardKeys = k => {
    if (!plot.isConnected) { document.removeEventListener("keydown", plot.__tlCardKeys); return; }
    const t = k.target;
    if (!plot.__tlSel || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) || k.ctrlKey || k.metaKey || k.altKey) return;
    const e = ev.find(q => q.key === plot.__tlSel);
    if (!e) return;
    const step = k.shiftKey ? 10 : 2, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[k.key];
    if (mv && !e.hidden) { k.preventDefault(); saveEdit(e, { [KX]: Math.round((+e.ed[KX] || 0) + mv[0]), [KY]: Math.round((+e.ed[KY] || 0) + mv[1]) }); }
    else if (k.key === "Delete" || k.key === "Backspace") { k.preventDefault(); saveEdit(e, { hide: !e.hidden }); }
    else if (k.key === "Escape") { k.preventDefault(); closeBar(); }
  };
  document.addEventListener("keydown", plot.__tlCardKeys);

  // text edited in place: the whole cell, written back to the sheet
  function editText(e, node) {
    const col = +node.getAttribute("data-col");
    const isDate = col === b.date;
    const value = isDate ? isoDay(e.date) : str(e.row[col]);
    const pr = plot.getBoundingClientRect(), k = scaleK();
    const nb = node.getBoundingClientRect();
    const box = document.createElement(col === b.detail ? "textarea" : "input");
    box.className = "tl-edit";
    box.value = value;
    const x = (nb.left - pr.left) / k + plot.scrollLeft - 4, y = (nb.top - pr.top) / k - 3;
    const w = isDate ? 120 : Math.max(CW - pad * 2 + 8, nb.width / k + 8);
    Object.assign(box.style, { left: (isDate ? x + nb.width / k - 116 : Math.min(x, e.cx + pad - 4)) + "px", top: y + "px", width: w + "px",
      fontSize: (+node.getAttribute("font-size") || ff) + "px", fontWeight: node.getAttribute("font-weight") || 400 });
    if (box.tagName === "TEXTAREA") box.rows = 4;
    plot.appendChild(box);
    box.focus(); box.select();
    let done = false;
    const finish = save => {
      if (done) return; done = true;
      const v = box.value.trim();
      box.remove();
      if (!save || v === value) return;
      if (isDate && !parseDate(v)) return;
      // a new title or date makes a new key for this event's hand edits; carry them over
      if ((col === b.label || isDate) && edits[e.key]) {
        const nk = col === b.label ? `${isoDay(e.date)}|${v}` : `${isoDay(parseDate(v))}|${e.label}`;
        const next = { ...edits, [nk]: edits[e.key] }; delete next[e.key];
        ctx.opts.onSettings({ tlEdits: next });
      }
      ctx.opts.onCell(e.sheetRow, col, v);
    };
    box.addEventListener("keydown", ev2 => { if (ev2.key === "Escape") finish(false); else if (ev2.key === "Enter" && !(box.tagName === "TEXTAREA" && ev2.shiftKey)) { ev2.preventDefault(); finish(true); } });
    box.addEventListener("blur", () => finish(true));
  }
}

// ---- scatter & bubble ---------------------------------------------------------------------------------
TEMPLATES.scatter = {
  name: "Scatter & bubble",
  blurb: "Two measures against each other; size, colour and a filter to animate",
  bindings: [
    { key: "x", label: "X values", type: "column", prefer: "number" },
    { key: "y", label: "Y values", type: "column", prefer: "number" },
    { key: "size", label: "Size", type: "column", prefer: "number", optional: true },
    { key: "color", label: "Colour by", type: "column", prefer: "text", optional: true },
    { key: "label", label: "Name", type: "column", prefer: "text", optional: true, help: "Used for popups and to animate points between filter values" },
    { key: "filter", label: "Filter / time", type: "column", prefer: "any", optional: true },
  ],
  settings: [
    { section: "Points", items: [
      { key: "minR", label: "Smallest radius", type: "range", min: 2, max: 20, step: 1, default: 4 },
      { key: "maxR", label: "Largest radius", type: "range", min: 6, max: 70, step: 1, default: 34 },
      { key: "opacity", label: "Opacity", type: "range", min: 0.2, max: 1, step: 0.05, default: 0.85 },
      { key: "pointLabels", label: "Point names", type: "select", default: "auto", options: [["auto", "Where they fit"], ["highlight", "Highlighted only"], ["none", "None"]] },
      { key: "logX", label: "Log scale X", type: "toggle", default: false },
      { key: "logY", label: "Log scale Y", type: "toggle", default: false },
    ] },
    { section: "Signature", items: [
      { key: "trend", label: "Trend line", type: "select", default: "none", options: [["none", "None"], ["line", "Straight (least squares), with how well it fits"]],
        help: "On log axes the fit is made on the logs, so the line stays straight. A trend shows how the two move together, not why." },
      { key: "quadrants", label: "Split into four at the medians", type: "toggle", default: false },
      { key: "qTR", label: "Top right says", type: "text", default: "", placeholder: "automatic" }, { key: "qTL", label: "Top left says", type: "text", default: "", placeholder: "automatic" },
      { key: "qBR", label: "Bottom right says", type: "text", default: "", placeholder: "automatic" }, { key: "qBL", label: "Bottom left says", type: "text", default: "", placeholder: "automatic" },
    ] },
    AXES([{ key: "xTitle", label: "X axis title", type: "text", default: "", placeholder: "Column name" }, { key: "yTitle", label: "Y axis title", type: "text", default: "", placeholder: "Column name" },
      ...RANGE("x", "X axis", "Steps are ignored on log scales. Or double-click an axis in the preview."), ...RANGE("val", "Y axis"), FILTER_SCALE("axes", "same")]),
  ],
  render: renderScatter,
  legend: ctx => ctx.b.color == null ? [] : [...new Set(ctx.allRows.map(r => str(r[ctx.b.color])).filter(Boolean))].map(n => ({ name: n, color: ctx.colorOf(n), shape: "dot" })),
};

function renderScatter(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers } = ctx;
  const keyNames = b.label != null ? uniqueNames(ctx.rows.map(r => str(r[b.label]))) : null;
  const pts = ctx.rows.map((r, i) => ({ key: keyNames ? keyNames[i] : `#${i}`, name: keyNames ? keyNames[i] : "", x: parseNum(r[b.x]), y: parseNum(r[b.y]),
    size: b.size != null ? parseNum(r[b.size]) : NaN, group: b.color != null ? str(r[b.color]) : null }))
    .filter(p => Number.isFinite(p.x) && Number.isFinite(p.y) && (!s.logX || p.x > 0) && (!s.logY || p.y > 0));
  if (!pts.length) return ctx.empty("Choose two number columns for X and Y.");
  const H = ctx.fixedH || Math.max(300, Math.min(600, W * 0.62));
  ctx.size(H);
  // by default the scales use every row (all filter values) so the frame stays still while points move
  const sr = scaleRows(ctx);
  const allX = sr.map(r => parseNum(r[b.x])).filter(v => Number.isFinite(v) && (!s.logX || v > 0));
  const allY = sr.map(r => parseNum(r[b.y])).filter(v => Number.isFinite(v) && (!s.logY || v > 0));
  const allS = b.size != null ? sr.map(r => parseNum(r[b.size])).filter(v => Number.isFinite(v) && v > 0) : [];
  const r = b.size != null ? d3.scaleSqrt([0, d3.max(allS) || 1], [s.minR, s.maxR]) : () => Math.max(s.minR, 5);
  const ySc = axisScale(s.logY ? d3.scaleLog() : d3.scaleLinear(), ...d3.extent(allY), s, "val");
  const yTicks = ticksOf(ySc, 5);
  const yf = s.logY ? ctx.fmt.axis(yTicks.filter((v, i, a) => a.length < 8 || /^[125]/.test(String(v)))) : ctx.fmt.axis(yTicks);
  const tickW = s.axisLabels ? (d3.max(yTicks, v => measure(yf(v), fs * 0.86, 400, font)) || 0) + 10 : 6;
  const pad = b.size != null ? s.maxR * 0.6 : 10;
  const m = { top: fs + 16, right: 12 + pad * 0.5, bottom: fs * 2 + 22, left: tickW + 4 };
  const x = axisScale((s.logX ? d3.scaleLog() : d3.scaleLinear()).range([m.left + pad * 0.5, W - m.right]), ...d3.extent(allX), s, "x");
  const y = ySc.range([H - m.bottom - pad * 0.3, m.top]);
  // axes
  const ax = layer(svg, "axis"); ax.lower();
  const xt = ticksOf(x, Math.max(2, Math.floor(W / 110))).filter((v, i, a) => !s.logX || a.length < 8 || /^[125]/.test(String(v)));
  const xf = ctx.fmt.axis(xt);
  ax.selectAll("line.gx").data(xt, v => v).join("line").attr("class", "gx").attr("stroke", theme.grid).attr("opacity", s.grid ? 1 : 0)
    .attr("y1", m.top).attr("y2", H - m.bottom).transition(t).attr("x1", v => x(v)).attr("x2", v => x(v));
  ax.selectAll("text.tx").data(xt, v => v).join("text").attr("class", "tx").attr("data-part", v => `tick|x|${v}`).attr("fill", theme.muted).attr("font-size", fs * 0.86).attr("text-anchor", "middle")
    .attr("opacity", s.axisLabels ? 1 : 0).attr("y", H - m.bottom + fs + 4).transition(t).attr("x", v => x(v)).text(xf);
  const yt = yTicks.filter(v => !s.logY || yTicks.length < 8 || /^[125]/.test(String(v)));
  ax.selectAll("line.gy").data(yt, v => v).join("line").attr("class", "gy").attr("stroke", theme.grid).attr("opacity", s.grid ? 1 : 0)
    .attr("x1", m.left).attr("x2", W - m.right).transition(t).attr("y1", v => y(v)).attr("y2", v => y(v));
  ax.selectAll("text.ty").data(yt, v => v).join("text").attr("class", "ty").attr("data-part", v => `tick|y|${v}`).attr("fill", theme.muted).attr("font-size", fs * 0.86).attr("text-anchor", "end")
    .attr("opacity", s.axisLabels ? 1 : 0).attr("x", m.left - 6).attr("dy", "0.32em").transition(t).attr("y", v => y(v)).text(yf);
  layer(svg, "xtitle", "text").attr("x", W - m.right).attr("y", H - 4).attr("text-anchor", "end").attr("fill", theme.ink2).attr("font-size", fs * 0.9).attr("font-weight", 600).text((s.xTitle || headers[b.x]) + " →");
  layer(svg, "ytitle", "text").attr("x", 0).attr("y", fs * 0.9).attr("fill", theme.ink2).attr("font-size", fs * 0.9).attr("font-weight", 600).text("↑ " + (s.yTitle || headers[b.y]));
  // big filter value watermark (the Gapminder look)
  layer(svg, "watermark", "text").lower().attr("x", W - m.right - 4).attr("y", H - m.bottom - 10).attr("text-anchor", "end").attr("fill", theme.grid)
    .attr("font-size", Math.min(W / 7, 120)).attr("font-weight", 800).text(b.filter != null && ctx.filterValue !== FILTER_ALL ? ctx.filterValue : "");
  // signature: quadrants at the medians, and a least-squares trend with its fit stated (under the points)
  const sg = sigLayer(svg, "scatsig"), tg = sigLayer(svg, "scattrend"); sg.lower(); ax.lower();
  const xN = s.xTitle || headers[b.x], yN = s.yTitle || headers[b.y], halo = s.transparent ? "none" : theme.bg;
  if (s.quadrants && pts.length > 3) {
    const mx = d3.median(pts, p => p.x), my = d3.median(pts, p => p.y), qx = x(mx), qy = y(my), x0 = m.left, x1 = W - m.right, y0 = m.top, y1 = H - m.bottom;
    sg.append("path").attr("d", `M${qx},${y0}V${y1}M${x0},${qy}H${x1}`).attr("stroke", theme.ink2).attr("stroke-opacity", 0.45).attr("stroke-dasharray", "5 4");
    // automatic words use the first part of each axis name ("GDP per capita", not its unit), and fit half the plot
    const short = n => str(n).split(/[,(:;]/)[0].trim(), xs = short(xN), ys = short(yN), half = (x1 - x0) / 2 - 12;
    const q = (txt, auto, xx, yy, anc, base) => sg.append("text").attr("x", xx).attr("y", yy).attr("text-anchor", anc).attr("dominant-baseline", base).attr("font-size", fs * 0.8).attr("font-style", "italic").attr("font-weight", 600)
      .attr("fill", theme.muted).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3).attr("paint-order", "stroke").text(fit(str(txt) || auto, half, fs * 0.8, 600, font));
    q(s.qTR, `↗ more ${xs}, more ${ys}`, x1 - 6, y0 + 4, "end", "hanging"); q(s.qTL, `↖ less ${xs}, more ${ys}`, x0 + 6, y0 + 4, "start", "hanging");
    q(s.qBR, `↘ more ${xs}, less ${ys}`, x1 - 6, y1 - 6, "end", "auto"); q(s.qBL, `↙ less ${xs}, less ${ys}`, x0 + 6, y1 - 6, "start", "auto");
    sg.append("text").attr("transform", `translate(${qx - 4},${(y0 + y1) / 2}) rotate(-90)`).attr("text-anchor", "middle").attr("font-size", fs * 0.72).attr("fill", theme.muted).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3).attr("paint-order", "stroke").text(`median ${xs}`);
    sg.append("text").attr("x", (x0 + x1) / 2).attr("y", qy - 4).attr("text-anchor", "middle").attr("font-size", fs * 0.72).attr("fill", theme.muted).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3).attr("paint-order", "stroke").text(`median ${ys}`);
  }
  if (s.trend === "line" && pts.length > 2) {
    const tx = v => s.logX ? Math.log10(v) : v, ty = v => s.logY ? Math.log10(v) : v, ix = v => s.logY ? Math.pow(10, v) : v;
    const X = pts.map(p => tx(p.x)), Y = pts.map(p => ty(p.y)), mxv = d3.mean(X), myv = d3.mean(Y);
    const sxy = d3.sum(X, (v, i) => (v - mxv) * (Y[i] - myv)), sxx = d3.sum(X, v => (v - mxv) ** 2), syy = d3.sum(Y, v => (v - myv) ** 2);
    if (sxx > 0 && syy > 0) {
      const slope = sxy / sxx, icpt = myv - slope * mxv, r2 = (sxy * sxy) / (sxx * syy);
      const [a0, a1] = d3.extent(pts, p => p.x), at = v => [x(v), y(ix(icpt + slope * tx(v)))];
      const n = 40, path = d3.range(n + 1).map(i => { const v = s.logX ? Math.pow(10, Math.log10(a0) + (Math.log10(a1) - Math.log10(a0)) * i / n) : a0 + (a1 - a0) * i / n; return at(v); });
      const col = theme.ink2;
      sg.append("path").attr("d", d3.line()(path)).attr("fill", "none").attr("stroke", col).attr("stroke-width", 2).attr("stroke-opacity", 0.8).attr("stroke-dasharray", "1 0").attr("stroke-linecap", "round");
      const words = `Trend: R² ${r2.toFixed(2)} (${r2 >= 0.6 ? "a close fit" : r2 >= 0.3 ? "a loose fit" : "a weak fit"})`;
      // put the words where the line runs through the fewest points, so they don't sit on top of bubbles
      const tw = words.length * fs * 0.8 * 0.55, th = fs * 0.8, sp = pts.map(p => [x(p.x), y(p.y), Number.isFinite(p.size) ? r(Math.max(0, p.size)) : s.minR || 4]);
      let best = null;
      for (let i = 8; i <= n; i += 4) for (const off of [-8, 8 + th, -36, 36 + th, -70, 70 + th, 110 + th]) {
        const [px, py] = path[i], bx1 = Math.min(px + (off > 0 ? tw * 0.5 : 0), W - m.right - 4), bx0 = bx1 - tw, by1 = py + off, by0 = by1 - th;
        if (bx0 < m.left || by0 < m.top + fs * 1.2 || by1 > H - m.bottom - fs * 1.2) continue;
        const hits = sp.filter(([cx, cy, rr]) => cx + rr + 4 > bx0 && cx - rr - 4 < bx1 && cy + rr + 4 > by0 && cy - rr - fs - 6 < by1).length; // a point's name sits above it
        const score = hits * 1000 + Math.abs(off) + (n - i);
        if (!best || score < best.score) best = { score, x: bx1, y: by1 - 2 };
      }
      const end = path[n]; if (!best) best = { x: Math.min(end[0], W - m.right), y: end[1] - 8 };
      tg.append("text").attr("x", best.x).attr("y", best.y).attr("text-anchor", "end").attr("font-size", fs * 0.8).attr("font-weight", 650).attr("fill", col)
        .attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3.5).attr("paint-order", "stroke").text(words);
    }
  }
  const muted = p => ctx.hl.size && !ctx.hl.has(p.name.toLowerCase()) && !(p.group && ctx.hl.has(p.group.toLowerCase()));
  const sorted = [...pts].sort((a, c) => (muted(c) - muted(a)) || ((Number.isFinite(c.size) ? c.size : 0) - (Number.isFinite(a.size) ? a.size : 0)));
  const clipBox = x._fixed || y._fixed ? [m.left - 4, m.top - 4, W - m.left - m.right + 8, H - m.top - m.bottom + 8] : null;
  ctx.clip(layer(svg, "marks"), clipBox);
  ctx.clip(layer(svg, "labels"), clipBox);
  const dots = layer(svg, "marks").selectAll("circle").data(sorted, p => p.key).join(
    e => e.append("circle").attr("r", 0).attr("cx", p => x(p.x)).attr("cy", p => y(p.y)),
    u => u, x_ => x_.transition(t).attr("r", 0).remove());
  dots.order().attr("data-part", p => `point|${p.key}`).attr("data-move", "none").attr("stroke", theme.surface).attr("stroke-width", 1.5)
    .transition(t).attr("cx", p => x(p.x)).attr("cy", p => y(p.y)).attr("r", p => Number.isFinite(p.size) ? r(Math.max(0, p.size)) : r(0) || s.minR)
    .attr("fill", p => muted(p) ? theme.other : ctx.override(p.name) || (p.group != null ? ctx.colorOf(p.group) : ctx.colorOf("__single")))
    .attr("fill-opacity", p => muted(p) ? 0.45 : s.opacity);
  // names, skipping any that would collide with an earlier one
  const placed = [];
  const labs = s.pointLabels === "none" || b.label == null ? [] : sorted.filter(p => !muted(p)).reverse().filter(p => {
    if (s.pointLabels === "highlight" && !ctx.hl.has(p.name.toLowerCase())) return false;
    const rr = Number.isFinite(p.size) ? r(p.size) : 5, w = measure(p.name, fs * 0.82, 500, font);
    const box = { x0: x(p.x) - w / 2, x1: x(p.x) + w / 2, y0: y(p.y) - rr - fs - 2, y1: y(p.y) - rr - 2 };
    if (box.x0 < 0 || box.x1 > W || box.y0 < 0) return false;
    if (placed.some(q => !(box.x1 < q.x0 || box.x0 > q.x1 || box.y1 < q.y0 || box.y0 > q.y1))) return false;
    placed.push(box); return true;
  });
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(labs, p => p.key).join(e => e.append("text").attr("opacity", 0).attr("x", p => x(p.x)).attr("y", p => y(p.y)), u => u, x_ => x_.remove())
    .attr("data-lk", p => `pt|${p.key}`).attr("text-anchor", "middle").attr("font-size", fs * 0.82).attr("font-weight", 500).attr("fill", theme.ink)
    .attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke")
    .transition(t).attr("opacity", 1).attr("x", p => x(p.x)).attr("y", p => y(p.y) - (Number.isFinite(p.size) ? r(p.size) : 5) - 4).text(p => p.name);
  // nearest-point hover so small dots are easy to hit
  const del = d3.Delaunay.from(pts, p => x(p.x), p => y(p.y));
  layer(svg, "overlay", "rect").attr("width", W).attr("height", H).attr("fill", "transparent")
    .on("pointermove", ev => {
      if (!s.tooltips) return;
      const [mx, my] = d3.pointer(ev, svg.node());
      const i = del.find(mx, my), p = pts[i];
      const rr = Number.isFinite(p.size) ? r(p.size) : 5;
      if (Math.hypot(x(p.x) - mx, y(p.y) - my) > Math.max(24, rr + 8)) { ctx.tip.hide(); dots.attr("stroke", theme.surface); return; }
      dots.attr("stroke", q => q === p ? theme.ink : theme.surface);
      const rows = [{ name: s.xTitle || headers[b.x], value: ctx.fmt(p.x) }, { name: s.yTitle || headers[b.y], value: ctx.fmt(p.y) }];
      if (b.size != null) rows.push({ name: headers[b.size], value: ctx.fmt(p.size) });
      ctx.tip.show(ev, { title: p.name || "Point", sub: p.group, rows, color: p.group != null ? ctx.colorOf(p.group) : null });
    }).on("pointerleave", () => { ctx.tip.hide(); dots.attr("stroke", theme.surface); })
    .on("click", ev => {
      if (!ctx.opts.editable) return;
      const [mx, my] = d3.pointer(ev, svg.node());
      const p = pts[del.find(mx, my)];
      if (!p || Math.hypot(x(p.x) - mx, y(p.y) - my) > Math.max(24, (Number.isFinite(p.size) ? r(p.size) : 5) + 8)) return;
      ctx.pickColor(p.group != null ? p.group : "__single", p.name || null, ev, ctx.override(p.name) || ctx.colorOf(p.group != null ? p.group : "__single"));
    });
  tg.raise();
  if (ctx.opts.editable) layer(svg, "labels").raise();
  ctx.axisHit("val", 0, m.top - 6, Math.max(m.left, 28), H - m.top - m.bottom + 12, "Y axis", y);
  ctx.axisHit("x", m.left - 10, H - m.bottom + 2, W - m.left - m.right + 20, fs + 12, "X axis", x);
}

// ---- pie & donut --------------------------------------------------------------------------------------
TEMPLATES.pie = {
  name: "Pie & donut",
  blurb: "Parts of a whole, up to eight slices",
  bindings: [
    { key: "label", label: "Labels", type: "column", prefer: "text" },
    { key: "value", label: "Value", type: "column", prefer: "number" },
    COLOR_BY,
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true },
  ],
  settings: [
    { section: "Slices", items: [
      { key: "hole", label: "Donut hole (%)", type: "range", min: 0, max: 85, step: 5, default: 55 },
      { key: "maxSlices", label: "Most slices before Other", type: "range", min: 2, max: 8, step: 1, default: 7 },
      { key: "sort", label: "Largest first", type: "toggle", default: true },
      { key: "sliceLabels", label: "Slice labels", type: "select", default: "percent", options: [["percent", "Percent"], ["value", "Value"], ["namepercent", "Name and percent"], ["namevalue", "Name and value"], ["name", "Name"], ["none", "None"]] },
      { key: "centerTotal", label: "Total in the middle", type: "toggle", default: true },
      { key: "centerLabel", label: "Caption under the total", type: "text", default: "Total", show: s => s.centerTotal },
      { key: "centerSize", label: "Centre number size (%)", type: "range", min: 50, max: 160, step: 5, default: 100, show: s => s.centerTotal },
      { key: "labelRadius", label: "Slice labels: inner edge to outer edge", type: "range", min: 0, max: 100, step: 5, default: 50,
        help: "Drag any label, or the centre total and caption, to move it; double-click it to put it back." },
    ] },
    { section: "Signature", items: [
      { key: "rose", label: "Nightingale rose", type: "toggle", default: false,
        help: "Florence Nightingale's rose (1858): every slice the same angle, its area growing with the value (so its length grows with the square root), with rings for the scale." },
    ] },
  ],
  render: renderPie,
  legend: ctx => { const items = pieItems(ctx); return ctx.b.color != null ? [...new Map(items.map(d => [d.group, d.color]))].map(([name, color]) => ({ name, color })) : items.map(d => ({ name: d.name, color: d.color })); },
};

function pieItems(ctx) {
  const { s, rows, b } = ctx;
  let items = rows.map(r => ({ name: str(r[b.label]), v: parseNum(r[b.value]) })).filter(d => d.name && d.v > 0);
  const merged = new Map();
  items.forEach(d => merged.set(d.name, (merged.get(d.name) || 0) + d.v));
  items = [...merged].map(([name, v]) => ({ name, v }));
  if (s.sort) items.sort((a, c) => c.v - a.v);
  const max = +s.maxSlices;
  if (items.length > max + 1) {
    const keep = s.sort ? items.slice(0, max) : [...items].sort((a, c) => c.v - a.v).slice(0, max);
    const keepSet = new Set(keep);
    const other = d3.sum(items.filter(d => !keepSet.has(d)), d => d.v);
    items = items.filter(d => keepSet.has(d)).concat([{ name: "Other", v: other, other: true }]);
  }
  // coloured by a column (regions, outcomes): a slice takes its group's colour, and slices of a group sit together
  if (b.color != null) {
    const groupOf = new Map(); rows.forEach(r => { const n = str(r[b.label]); if (n && !groupOf.has(n)) groupOf.set(n, str(r[b.color]) || "Other"); });
    const order = [...new Set(ctx.allRows.map(r => str(r[b.color]) || "Other"))];
    items.forEach(d => { d.group = d.other ? "Other" : groupOf.get(d.name) || "Other"; });
    items.sort((a, c) => (!!a.other - !!c.other) || order.indexOf(a.group) - order.indexOf(c.group));
    items.forEach(d => { d.color = d.other ? ctx.override("Other") || ctx.theme.other : ctx.override(d.name) || ctx.colorOf(d.group); });
    return items;
  }
  items.forEach(d => { d.color = d.other ? ctx.override("Other") || ctx.theme.other : ctx.colorOf(d.name); });
  return items;
}

function renderPie(ctx) {
  const { s, svg, W, t, theme, fs, font } = ctx;
  const items = pieItems(ctx);
  if (!items.length) return ctx.empty("Choose a label column and a column of positive numbers.");
  const H = ctx.fixedH || Math.min(Math.max(280, W * 0.62), 480);
  ctx.size(H);
  const total = d3.sum(items, d => d.v);
  const arcs = d3.pie().sort(null).value(d => d.v)(items);
  // a label is one or two lines: an optional name over the number
  const pctOf = d => d3.format(".0%")(d.data.v / total);
  const labLines = d => {
    const num = /percent/.test(s.sliceLabels) ? pctOf(d) : ctx.fmt(d.data.v);
    return s.sliceLabels === "name" ? [d.data.name] : /^name/.test(s.sliceLabels) ? [d.data.name, num] : [num];
  };
  const lab = d => labLines(d).join(" \u00b7 ");
  const lfs = fs * 0.9;
  const labWidth = d => d3.max(labLines(d), (l, i) => measure(l, lfs, i === labLines(d).length - 1 && s.sliceLabels !== "name" ? 700 : 600, font));
  // a label goes inside its slice when it fits; smaller slices get an outside label with a leader line
  let R = Math.min(W, H) / 2 - 6, r0, lr;
  const fitsInside = d => (d.endAngle - d.startAngle) * lr > labWidth(d) + 8 && (R - r0) > lfs * (1.5 + 1.15 * (labLines(d).length - 1));
  // labelRadius 0..100 runs from the inner edge of the ring to the outer edge (from near the centre on a pie)
  const lpos = (s.labelRadius == null ? 50 : +s.labelRadius) / 100;
  // the rose has (almost) no hole: its petals start near the centre, as Nightingale's did
  const sizeFor = rad => { R = rad; r0 = s.rose ? R * 0.06 : R * s.hole / 100; lr = r0 > 0 ? r0 + (R - r0) * (0.15 + 0.7 * lpos) : R * (0.28 + 0.72 * lpos); };
  sizeFor(R);
  let outside = s.sliceLabels === "none" || s.rose ? [] : arcs.filter(d => !fitsInside(d));
  // the rose leaves room round the outside for a name beyond each petal
  if (s.rose) { const lw = s.sliceLabels === "none" ? 0 : d3.max(arcs, d => measure(lab(d), lfs, 700, font)) || 0; sizeFor(Math.max(40, Math.min(W / 2 - Math.min(lw, W * 0.22) - 14, H / 2 - lfs * 1.8))); }
  if (outside.length) {
    const labW = d3.max(outside, d => measure(lab(d), lfs, 700, font));  // outside labels are one line
    sizeFor(Math.max(40, Math.min(W / 2 - labW - 26, H / 2 - lfs * 1.6)));
    outside = arcs.filter(d => !fitsInside(d));
  }
  const inside = s.sliceLabels === "none" || s.rose ? [] : arcs.filter(fitsInside);
  const pad = s.rose ? 0.012 : r0 > 0 ? 0.008 : 0;
  // the rose: equal angles, area by value (radius by its square root)
  const vMax = d3.max(items, d => d.v) || 1, roseR = v => r0 + (R - r0) * Math.sqrt(Math.max(0, v) / vMax);
  if (s.rose) arcs.forEach((d, i) => { d.startAngle = i * 2 * Math.PI / arcs.length; d.endAngle = (i + 1) * 2 * Math.PI / arcs.length; d.Rv = roseR(d.data.v); });
  arcs.forEach(d => { d.padAngle = pad; if (!s.rose) d.Rv = R; });
  const arc = d3.arc().innerRadius(r0).outerRadius(d => d.Rv != null ? d.Rv : R).cornerRadius(r0 > 0 || s.rose ? 3 : 0);
  const g = layer(svg, "marks").attr("transform", `translate(${W / 2},${H / 2})`);
  const muted = d => ctx.hl.size && !ctx.hl.has(d.data.name.toLowerCase());
  const paths = g.selectAll("path.sl").data(arcs, d => d.data.name).join(
    e => e.append("path").attr("class", "sl").each(function (d) { this._cur = { startAngle: d.startAngle, endAngle: d.startAngle, padAngle: 0 }; }),
    u => u, x_ => x_.transition(t).attrTween("d", function () { const i = d3.interpolate(this._cur, { ...this._cur, startAngle: this._cur.endAngle }); return k => arc(i(k)); }).remove());
  paths.attr("data-ck", d => d.data.name).attr("stroke", theme.surface).attr("stroke-width", r0 > 0 ? 0 : 1.5)
    .call(ctx.hover, d => ({ title: d.data.name, rows: [{ name: "Value", value: ctx.fmt(d.data.v) }, { name: "Share", value: d3.format(".1%")(d.data.v / total) }], color: d.data.color }))
    .transition(t).attr("fill", d => muted(d) ? theme.other : d.data.color).attr("opacity", d => muted(d) ? 0.5 : 1)
    .attrTween("d", function (d) { const i = d3.interpolate(this._cur, d); this._cur = i(1); return k => arc(i(k)); });
  // centred on the cap height, so digits sit in the visual middle rather than on the em box
  const capY = lfs * 0.36;
  const sl = g.selectAll("text.slice").data(inside, d => d.data.name).join(e => e.append("text").attr("class", "slice").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", d => `slice|${d.data.name}`)
    .attr("text-anchor", "middle").attr("font-size", lfs).attr("pointer-events", ctx.opts.editable ? null : "none")
    .attr("fill", d => contrastInk(muted(d) ? theme.other : d.data.color));
  // two-line labels are centred as a block on the same point a one-line label uses
  sl.each(function (d) {
    const lines = labLines(d), n = lines.length;
    d3.select(this).selectAll("tspan").data(lines).join("tspan").attr("x", 0)
      .attr("dy", (l, i) => i ? "1.15em" : `${-(n - 1) * 0.575}em`)
      .attr("font-weight", (l, i) => i === n - 1 && s.sliceLabels !== "name" ? 700 : 600)
      .attr("opacity", (l, i) => n > 1 && i === 0 ? 0.9 : 1).text(l => l);
  });
  sl.transition(t).attr("opacity", 1).attr("transform", d => { const [cx, cy] = d3.arc().innerRadius(lr).outerRadius(lr).centroid(d); return `translate(${cx},${cy + capY})`; });
  // outside labels: placed on each side, then pushed apart vertically so they never overlap
  const ol = outside.map(d => {
    const a = (d.startAngle + d.endAngle) / 2, sx = Math.sin(a), sy = -Math.cos(a);
    return { d, key: d.data.name, side: sx >= 0 ? 1 : -1, ax: sx * (R + 2), ay: sy * (R + 2), ex: sx * (R + 10), ey: sy * (R + 10), y: sy * (R + 14) };
  });
  for (const side of [1, -1]) {
    const grp = spread(ol.filter(o => o.side === side), () => lfs * 1.3, -H / 2 + lfs * 0.9, H / 2 - lfs * 0.4);
    grp.forEach(o => { o.x = side * (R + 18); });
  }
  const og = g.selectAll("g.out").data(ol, o => o.key).join(e => { const n = e.append("g").attr("class", "out").attr("opacity", 0); n.append("polyline"); n.append("text"); return n; }, u => u, x_ => x_.remove());
  og.attr("pointer-events", ctx.opts.editable ? null : "none").transition(t).attr("opacity", 1);
  const offs = s.labelOffsets || {};
  og.select("polyline").attr("fill", "none").attr("stroke", theme.muted).attr("stroke-width", 1)
    .attr("points", o => { const [dx, dy] = offs[`slice|${o.key}`] || [0, 0]; return `${o.ax},${o.ay} ${o.ex},${o.ey} ${o.x - o.side * 4 + dx},${o.y - capY + dy}`; });
  og.select("text").attr("data-lk", o => `slice|${o.key}`).attr("x", o => o.x).attr("y", o => o.y).attr("text-anchor", o => o.side > 0 ? "start" : "end")
    .attr("font-weight", 700).attr("font-size", lfs).attr("fill", o => muted(o.d) ? theme.muted : theme.ink2).text(o => lab(o.d));
  // the rose's rings (the scale) and a name beyond each petal
  const rg = sigLayer(g, "rose");
  orderKids(g.node(), ["sl", "slice", "out", "rose", "center"]);
  if (s.rose) {
    const halo = s.transparent ? "none" : theme.bg;
    for (const f of [0.25, 0.5, 1]) {
      const rr = roseR(vMax * f);
      rg.append("circle").attr("r", rr).attr("fill", "none").attr("stroke", theme.surface).attr("stroke-opacity", 0.7).attr("stroke-width", 1).attr("stroke-dasharray", "2 3");
      rg.append("text").attr("x", 3).attr("y", -rr - 3).attr("font-size", lfs * 0.8).attr("fill", theme.muted).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3).attr("paint-order", "stroke").text(ctx.fmt(vMax * f));
    }
    if (s.sliceLabels !== "none") for (const d of arcs) {
      const a = (d.startAngle + d.endAngle) / 2, rr = d.Rv + 7, sx = Math.sin(a), sy = -Math.cos(a);
      rg.append("text").attr("x", sx * rr).attr("y", sy * rr).attr("text-anchor", Math.abs(sx) < 0.15 ? "middle" : sx > 0 ? "start" : "end").attr("dominant-baseline", sy < -0.85 ? "auto" : sy > 0.85 ? "hanging" : "middle")
        .attr("font-size", lfs).attr("font-weight", 700).attr("fill", muted(d) ? theme.muted : theme.ink2).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3).attr("paint-order", "stroke").text(lab(d));
    }
    rg.attr("opacity", 0).transition(t).attr("opacity", 1);
  }
  // centre: the number and its caption are centred together as one block
  const center = s.centerTotal && r0 > fs * 2.5 ? [0] : [];
  // the number shrinks to fit the hole (a long total like "264.4 MMT/yr" would otherwise spill over the ring)
  let N = Math.min(r0 * 0.42, fs * 2.4) * (s.centerSize == null ? 1 : +s.centerSize / 100);
  const totalW = measure(ctx.fmt(total), N, 700, font);
  if (totalW > r0 * 1.6) N *= r0 * 1.6 / totalW;
  const L = fs * 0.86, gap = L * 0.55;
  const capTotal = s.centerLabel ? N * 0.72 + gap + L * 0.72 : N * 0.72;
  const cg = g.selectAll("g.center").data(center).join(e => { const n = e.append("g").attr("class", "center"); n.append("text").attr("class", "ct"); n.append("text").attr("class", "cl"); return n; });
  cg.select("text.ct").attr("data-lk", "center|total");
  cg.select("text.cl").attr("data-lk", "center|caption");
  cg.select("text.ct").attr("text-anchor", "middle").attr("x", 0).attr("y", -capTotal / 2 + N * 0.72).attr("font-size", N).attr("font-weight", 700).attr("fill", theme.ink)
    .transition(t).tween("text", function () { return ctx.numTween(this, total, ctx.fmt); });
  cg.select("text.cl").attr("text-anchor", "middle").attr("x", 0).attr("y", capTotal / 2).attr("font-size", L).attr("fill", theme.muted).text(s.centerLabel || "");
}

// ---- bar chart race -----------------------------------------------------------------------------------
TEMPLATES.race = {
  name: "Bar chart race",
  blurb: "Animated ranking over time; one column per period",
  bindings: [
    { key: "label", label: "Names", type: "column", prefer: "text" },
    { key: "values", label: "Periods (one column each)", type: "columns", prefer: "number", min: 2 },
    { key: "color", label: "Colour by", type: "column", prefer: "text", optional: true, help: "A category column; without it up to 8 names get their own colour" },
  ],
  settings: [
    { section: "Race", items: [
      { key: "topN", label: "Bars shown", type: "range", min: 3, max: 20, step: 1, default: 10 },
      { key: "stepMs", label: "Time per period (ms)", type: "range", min: 300, max: 5000, step: 100, default: 1500 },
      { key: "autoplay", label: "Play automatically", type: "toggle", default: true },
      { key: "loop", label: "Loop", type: "toggle", default: false },
      { key: "showPeriod", label: "Big period label", type: "toggle", default: true },
      { key: "corners", label: "Bar ends", type: "select", default: "rounded", options: [["square", "Square"], ["rounded", "Rounded"], ["pill", "Pill"]] },
    ] },
    { section: "Signature", items: [
      { key: "raceShadow", label: "Where each bar was a period earlier", type: "toggle", default: false, help: "A dashed outline behind each bar, so you can see who is speeding up." },
      { key: "raceLeader", label: "Name the leader, and for how long", type: "toggle", default: false },
    ] },
    AXES([{ key: "valMax", label: "Value axis: maximum", type: "text", default: "", placeholder: "Follows the leader", help: "A fixed end keeps the scale still, so bars grow instead of the axis shrinking." },
      { key: "valStep", label: "Value axis: step between ticks", type: "text", default: "", placeholder: "Auto" }]),
  ],
  render: renderRace,
  legend: ctx => ctx.b.color == null ? [] : [...new Set(ctx.rows.map(r => str(r[ctx.b.color])).filter(Boolean))].map(n => ({ name: n, color: ctx.colorOf(n) })),
  controls: true,
};

function raceFrames(ctx) {
  const { rows, b, headers } = ctx;
  const periods = b.values.map(i => headers[i]);
  const names = uniqueNames(rows.map(r => str(r[b.label])));
  const series = rows.map((r, k) => {
    const v = b.values.map(i => parseNum(r[i]));
    // blanks: carry the last known value forward, zero before the first
    let last = 0; for (let i = 0; i < v.length; i++) { if (Number.isFinite(v[i])) last = v[i]; else v[i] = last; }
    return { name: names[k], group: b.color != null ? str(r[b.color]) : null, v };
  }).filter(d => d.name);
  const K = 10, frames = [];
  for (let p = 0; p < periods.length; p++) {
    const steps = p === periods.length - 1 ? 1 : K;
    for (let k = 0; k < steps; k++) {
      const f = k / K;
      frames.push({ period: p, f, label: periods[p], values: series.map(d => ({ name: d.name, group: d.group, value: p === periods.length - 1 ? d.v[p] : d.v[p] * (1 - f) + d.v[p + 1] * f })) });
    }
  }
  for (const fr of frames) {
    fr.values.sort((a, c) => c.value - a.value);
    fr.values.forEach((d, i) => { d.rank = i; });
  }
  return { frames, periods, series, K };
}

function renderRace(ctx) {
  const { s, svg, W, theme, font, fs, inst } = ctx;
  const R = inst.race || (inst.race = { frame: 0, playing: false, timer: null });
  const { frames, periods, series, K } = raceFrames(ctx);
  if (!frames.length || series.length === 0) return ctx.empty("Choose a name column and two or more period columns.");
  R.frames = frames; R.periods = periods; R.K = K;
  R.frame = Math.min(R.frame, frames.length - 1);
  const n = Math.min(+s.topN, series.length);
  const nameW = Math.min(d3.max(series, d => measure(d.name, fs, 500, font)) + 10, W * 0.32);
  const maxVal = d3.max(frames, fr => fr.values[0].value) || 1;
  const valueW = measure(ctx.fmt(maxVal), fs, 600, font) + 10;
  const m = { top: s.axisLabels ? fs + 10 : 4, right: valueW, bottom: s.raceLeader ? fs * 1.9 : 6, left: nameW };
  const barH = fs * 2.2;
  const H = ctx.fixedH || n * barH + m.top + m.bottom;
  ctx.size(H);
  const y = d3.scaleBand(d3.range(n + 1), [m.top, m.top + (H - m.top - m.bottom) * (n + 1) / n]).padding(0.18);
  const colorKey = d => d.group != null ? d.group : series.length <= ctx.pal.length ? d.name : "__single";
  const colorBy = d => ctx.override(d.name) || ctx.colorOf(colorKey(d));
  const rr = s.corners === "square" ? 0 : s.corners === "pill" ? 999 : 4;
  const muted = d => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) && !(d.group && ctx.hl.has(d.group.toLowerCase()));

  function draw(fi, dur) {
    const fr = frames[fi];
    const t = svg.transition("race").duration(dur).ease(d3.easeLinear);
    const top = fr.values.slice(0, n);
    const fixMax = numOrNull(s.valMax), step = numOrNull(s.valStep);
    const x = d3.scaleLinear([0, fixMax > 0 ? fixMax : Math.max(top[0].value, 1e-9)], [m.left, W - m.right]).clamp(fixMax > 0);
    x._step = step > 0 ? step : null;
    // axis
    const ticks = ticksOf(x, Math.max(2, Math.floor(W / 120)));
    const af = ctx.fmt.axis(ticks);
    const ax = layer(svg, "axis"); ax.lower();
    const tk = ax.selectAll("g.tick").data(ticks, v => v).join(e => { const g = e.append("g").attr("class", "tick").attr("opacity", 0).attr("transform", v => `translate(${x(v)},0)`); g.append("line"); g.append("text"); return g; },
      u => u, x_ => x_.transition(t).attr("opacity", 0).attr("transform", v => `translate(${x(v)},0)`).remove());
    tk.transition(t).attr("opacity", 1).attr("transform", v => `translate(${x(v)},0)`);
    tk.select("line").attr("y1", m.top).attr("y2", H - m.bottom).attr("stroke", v => v === 0 ? theme.axis : theme.grid).attr("opacity", v => v === 0 || s.grid ? 1 : 0);
    tk.select("text").attr("y", m.top - 8).attr("text-anchor", "middle").attr("fill", theme.muted).attr("font-size", fs * 0.86).attr("opacity", s.axisLabels ? 1 : 0).text(af);
    const g = layer(svg, "marks");
    const bars = g.selectAll("g.bar").data(top, d => d.name).join(
      e => { const b = e.append("g").attr("class", "bar").attr("transform", `translate(0,${y(n)})`).attr("opacity", 0); b.append("path"); b.append("text").attr("class", "name"); b.append("text").attr("class", "val"); return b; },
      u => u,
      x_ => x_.transition(t).attr("transform", `translate(0,${y(n)})`).attr("opacity", 0).remove());
    bars.attr("data-ck", colorKey).attr("data-ck2", d => colorKey(d) === d.name ? null : d.name);
    bars.call(ctx.hover, d => ({ title: d.name, sub: fr.label, rows: [{ name: "Value", value: ctx.fmt(d.value) }, { name: "Rank", value: String(d.rank + 1) }], color: colorBy(d) }));
    bars.transition(t).attr("transform", d => `translate(0,${y(d.rank)})`).attr("opacity", 1);
    bars.select("path:not(.shadow)").attr("fill", d => muted(d) ? theme.other : colorBy(d)).transition(t).attr("d", d => rpath(x(0), 0, x(d.value) - x(0), y.bandwidth(), rr, "right"));
    // signature: a dashed outline where each bar stood one period earlier
    const prev = s.raceShadow && fi >= K ? new Map(frames[fi - K].values.map(v => [v.name, v.value])) : null;
    bars.selectAll("path.shadow").data(d => prev && prev.has(d.name) ? [d] : []).join(e => e.insert("path", "text.name").attr("class", "shadow"), u => u, x_ => x_.remove())
      .attr("fill", "none").attr("stroke", theme.surface).attr("stroke-opacity", 0.95).attr("stroke-width", 1.6).attr("stroke-dasharray", "4 3")
      .transition(t).attr("d", d => rpath(x(0), 0, Math.max(0, x(Math.min(prev.get(d.name), x.domain()[1])) - x(0)), y.bandwidth(), rr, "right"));
    bars.select("text.name").attr("x", m.left - 8).attr("y", y.bandwidth() / 2).attr("dy", "0.35em").attr("text-anchor", "end")
      .attr("fill", d => muted(d) ? theme.muted : theme.ink).attr("font-weight", 500).text(d => fit(d.name, m.left - 12, fs, 500, font));
    bars.select("text.val").attr("y", y.bandwidth() / 2).attr("dy", "0.35em").attr("fill", theme.ink2).attr("font-weight", 600)
      .transition(t).attr("x", d => x(d.value) + 6).tween("text", function (d) { return ctx.numTween(this, d.value, ctx.fmt); });
    layer(svg, "period", "text").lower().attr("text-anchor", "end").attr("x", W - m.right - 6).attr("y", H - m.bottom - fs)
      .attr("font-size", Math.min(W / 8, 110)).attr("font-weight", 800).attr("fill", theme.grid).attr("opacity", s.showPeriod ? 1 : 0)
      .text(fr.label);
    // signature: who leads, and for how many periods in a row (counted at each period's own value)
    let lead = "";
    if (s.raceLeader && top.length) {
      const who = top[0].name, at = p => frames[Math.min(frames.length - 1, p * K)].values[0].name;
      let run = 0; for (let p = fr.period; p >= 0 && at(p) === who; p--) run++;
      lead = `In the lead: ${who}` + (run > 1 ? `, for ${run} periods in a row` : at(fr.period) === who ? ", new this period" : "");
    }
    layer(svg, "racelead", "text").attr("text-anchor", "end").attr("x", W - 4).attr("y", H - 6)
      .attr("font-size", fs * 0.95).attr("font-weight", 700).attr("fill", theme.ink2).attr("stroke", s.transparent ? "none" : theme.bg).attr("stroke-width", 4).attr("paint-order", "stroke").text(lead);
    if (inst.onRaceFrame) inst.onRaceFrame(fi);
  }
  R.draw = draw;
  const later = (fn, ms) => { const id = setTimeout(fn, ms); return { stop: () => clearTimeout(id) }; };
  R.stop = () => { R.playing = false; if (R.timer) R.timer.stop(); R.timer = null; inst.onRacePlay && inst.onRacePlay(false); };
  R.play = () => {
    if (R.frame >= frames.length - 1) R.frame = 0;
    R.playing = true; inst.onRacePlay && inst.onRacePlay(true);
    const tick = () => {
      if (!R.playing) return;
      if (R.frame >= R.frames.length - 1) {
        if (s.loop) { R.timer = later(() => { R.frame = 0; draw(0, 0); tick(); }, 1500); return; }
        return R.stop();
      }
      R.frame++;
      const dur = s.stepMs / R.K;
      draw(R.frame, dur);
      R.timer = later(tick, dur);
    };
    if (R.timer) R.timer.stop();
    tick();
  };
  R.seek = fi => { R.stop(); R.frame = fi; draw(fi, 0); };
  draw(R.frame, ctx.first ? 0 : Math.min(ctx.dur, 300));
  if (ctx.first && s.autoplay && !R.playing && !ctx.opts.static) R.timer = later(() => R.play(), 600);
}

// ---- sankey -------------------------------------------------------------------------------------------
TEMPLATES.sankey = {
  name: "Sankey",
  blurb: "Flows between stages; one column per stage plus a value",
  bindings: [
    { key: "steps", label: "Stages (in order)", type: "columns", prefer: "text", min: 2, ordered: true, help: "In the order you tick them. To move one to the end, untick it and tick it again." },
    { key: "value", label: "Value", type: "column", prefer: "number" },
  ],
  settings: [
    { section: "Nodes & labels", items: [
      { key: "nodeWidth", label: "Node width", type: "range", min: 4, max: 30, step: 1, default: 12 },
      { key: "nodePadding", label: "Space between nodes", type: "range", min: 2, max: 40, step: 1, default: 10, help: "Nodes also move apart as far as their labels need." },
      { key: "nodeAlign", label: "Node alignment", type: "select", default: "justify", options: [["justify", "Ends in the last column"], ["left", "Left"], ["right", "Right"], ["center", "Centre"]] },
      { key: "nodeColors", label: "Node colours", type: "select", default: "ends", options: [["ends", "First and last columns; middle neutral"], ["all", "Every node"]] },
      { key: "nodeShape", label: "Node corners", type: "select", default: "rounded", options: [["rounded", "Slightly rounded"], ["square", "Square"], ["pill", "Round"]] },
      { key: "nodeValues", label: "Values under names", type: "toggle", default: true },
      { key: "nodeShare", label: "Share of column (%)", type: "toggle", default: true },
      { key: "headings", label: "Column and group headings with totals", type: "toggle", default: true },
      { key: "groupSep", label: "Sub-groups in cells", type: "select", default: ":", options: [[":", "Group: Name"], ["|", "Group | Name"], ["none", "Off"]],
        help: "Write “Exported: Diesel” in a cell to list Diesel under an EXPORTED heading. The same name can then sit in two groups of one column." },
      { key: "stageTitles", label: "Heading text", type: "text", default: "", placeholder: "Column names; separate with |", show: s => s.headings },
      { key: "hatch", label: "Hatched nodes", type: "textarea", default: "", placeholder: "One name per line\nLosses", help: "For losses and other balancing items. Commas also separate names, unless the whole line is a node name." },
    ] },
    { section: "Flows", items: [
      { key: "linkColor", label: "Flow colour", type: "select", default: "auto", options: [["auto", "From the outer node"], ["source", "From the source node"], ["target", "From the target node"], ["grey", "Grey"]] },
      { key: "linkOpacity", label: "Flow opacity", type: "range", min: 0.1, max: 0.9, step: 0.05, default: 0.5 },
      { key: "seams", label: "Thin seams between flows", type: "toggle", default: true },
      { key: "curviness", label: "Flow curve", type: "range", min: 0, max: 1, step: 0.1, default: 1 },
      { key: "taper", label: "Flow taper", type: "range", min: 0, max: 0.3, step: 0.02, default: 0 },
      { key: "particles", label: "Signature: flowing particles", type: "toggle", default: false,
        help: "Light travels along every flow, more and larger along the bigger ones; it keeps moving in HTML pages." },
      { key: "flowValues", label: "Values on flows", type: "select", default: "auto", options: [["auto", "Where the nodes don't already show them"], ["all", "Every flow"], ["none", "None (popups only)"]],
        help: "Automatic skips a label that would overlap other text; its value stays in the popup." },
    ] },
  ],
  render: renderSankey,
  legend: () => [],
};

function flowPoint(l, t, curv) {
  const x0 = l.source.x1, x1 = l.target.x0, e = t + curv * (t * t * (3 - 2 * t) - t);
  return { x: x0 + (x1 - x0) * t, y: l.y0 + (l.y1 - l.y0) * e };
}
// a filled band between two node edges; a fixed number of points keeps transitions smooth. Flows start and end
// 1px under the nodes so they join without a hairline, and the thinnest stay visible.
// the middle line of a flow, for particles to travel along
function flowCenter(l, curv) {
  const x0 = l.source.x1 - 1, x1 = l.target.x0 + 1, ys = l.y0, yt = l.y1, pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, e = t + curv * (t * t * (3 - 2 * t) - t); pts.push(`${(x0 + (x1 - x0) * t).toFixed(1)},${(ys + (yt - ys) * e).toFixed(1)}`); }
  return "M" + pts.join("L");
}
function flowPath(l, taper, curv) {
  const x0 = l.source.x1 - 1, x1 = l.target.x0 + 1, h = Math.max(0.9, l.width / 2), ys = l.y0, yt = l.y1, N = 32;
  const top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, e = t + curv * (t * t * (3 - 2 * t) - t);
    const x = x0 + (x1 - x0) * t, y = ys + (yt - ys) * e, w = h * (1 - taper * Math.sin(Math.PI * t));
    top.push(`${x.toFixed(2)},${(y - w).toFixed(2)}`); bot.push(`${x.toFixed(2)},${(y + w).toFixed(2)}`);
  }
  return `M${top.join("L")}L${bot.reverse().join("L")}Z`;
}
function wrapText(text, maxW, size, weight, family, maxLines) {
  const lines = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    const tryLine = cur ? cur + " " + w : w;
    if (!cur || measure(tryLine, size, weight, family) <= maxW) cur = tryLine; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const rest = lines.slice(maxLines - 1).join(" "); lines.length = maxLines - 1; lines.push(rest); }
  return lines.map(l => fit(l, maxW, size, weight, family));
}

function renderSankey(ctx) {
  const { s, svg, W, t, theme, fs, font, rows, b, headers } = ctx;
  if (!d3.sankey) return ctx.empty("The sankey layout (d3-sankey) did not load.");
  const linkMap = new Map(), nodeMap = new Map();
  const steps = b.steps;
  const sep = s.groupSep === "none" ? null : s.groupSep || ":";
  const splitCell = v => {
    const i = sep ? v.indexOf(sep) : -1;
    return i > 0 && i < v.length - 1 ? [v.slice(0, i).trim(), v.slice(i + 1).trim()] : ["", v];
  };
  const nodeFor = (k, cell) => {
    const [group, name] = splitCell(cell), id = `${k}\u0001${group}\u0001${name}`;
    if (!nodeMap.has(id)) nodeMap.set(id, { id, name, group, step: k, order: nodeMap.size });
    return id;
  };
  for (const r of rows) {
    const v = parseNum(r[b.value]);
    if (!(v > 0)) continue;
    // a blank middle stage lets a flow skip straight to the next named stage
    const named = steps.map((c, k) => [k, str(r[c])]).filter(([, n]) => n);
    for (let i = 0; i < named.length - 1; i++) {
      const ia = nodeFor(...named[i]), iz = nodeFor(...named[i + 1]);
      const key = ia + "\u0002" + iz;
      linkMap.set(key, (linkMap.get(key) || 0) + v);
    }
  }
  if (!linkMap.size) return ctx.empty("Choose two or more stage columns and a value column.");
  const groupRank = new Map();
  for (const d of nodeMap.values()) { const g = d.step + "\u0001" + d.group; if (!groupRank.has(g)) groupRank.set(g, groupRank.size); }
  const gkey = d => d.step + "\u0001" + d.group;
  const nodes = [...nodeMap.values()].map(d => ({ ...d })).sort((a, c) => groupRank.get(gkey(a)) - groupRank.get(gkey(c)) || a.order - c.order);
  const links = [...linkMap].map(([k, value]) => { const [source, target] = k.split("\u0002"); return { source, target, value, key: k }; });
  const firstStep = 0, lastStep = d3.max(nodes, d => d.step);

  // node totals before layout, so labels (and the margins they need) are known up front
  const inSum = new Map(), outSum = new Map();
  for (const l of links) { outSum.set(l.source, (outSum.get(l.source) || 0) + l.value); inSum.set(l.target, (inSum.get(l.target) || 0) + l.value); }
  nodes.forEach(d => { d.total = Math.max(inSum.get(d.id) || 0, outSum.get(d.id) || 0); });
  const colTotal = d3.rollup(nodes, v => d3.sum(v, d => d.total), d => d.step);
  const colCount = d3.rollup(nodes, v => v.length, d => d.step);
  const grpTotal = d3.rollup(nodes, v => d3.sum(v, d => d.total), gkey), grpCount = d3.rollup(nodes, v => v.length, gkey);
  const grouped = new Set(nodes.filter(d => d.group).map(d => d.step));
  const pct = x => d3.format(x < 0.1 ? ".1%" : ".0%")(x);
  // share of the node's group when it has company there, otherwise of its column
  const share = d => d.group && grpCount.get(gkey(d)) > 1 ? [d.total / grpTotal.get(gkey(d)), "Share of " + d.group]
    : colCount.get(d.step) > 1 && colTotal.get(d.step) > 0 ? [d.total / colTotal.get(d.step), "Share of column"] : null;
  const valueText = d => ctx.fmt(d.total) + (s.nodeShare && share(d) ? " · " + pct(share(d)[0]) : "");

  // labels: first column to the left of its nodes, last column to the right, middle columns to the left of
  // the node over the incoming flows. Outer labels get their own margins so they never sit on a flow.
  const nfs = fs * 0.92, vfs = fs * 0.84, lh = nfs * 1.22, vlh = vfs * 1.3;
  const sideMax = W * (W < 560 ? 0.3 : 0.26);
  const side = d => d.step === lastStep ? "right" : "left";
  const midMax = Math.max(80, (W - 2 * sideMax) / Math.max(1, lastStep) * 0.75);
  nodes.forEach(d => {
    const maxW = (d.step === firstStep || d.step === lastStep ? sideMax : midMax) - 10;
    d.lines = wrapText(d.name, maxW, nfs, 600, font, 3);
    d.vtext = s.nodeValues ? valueText(d) : "";
    // names wrap to the column width; the short value line is never cut, so it can be a little wider
    d.labW = Math.max(d3.max(d.lines, l => measure(l, nfs, 600, font)), d.vtext ? measure(d.vtext, vfs, 400, font) : 0);
    d.labH = d.lines.length * lh + (d.vtext ? vlh : 0);
  });
  const leftM = Math.min(sideMax + 20, d3.max(nodes.filter(d => d.step === firstStep), d => d.labW) + 10);
  const rightM = Math.min(sideMax + 20, d3.max(nodes.filter(d => d.step === lastStep), d => d.labW) + 10);
  const top = s.headings ? fs * 2.1 : 6;
  const pad = +s.nodePadding;
  const groupGap = s.headings ? fs * 2.4 : fs * 0.9;
  const needH = d3.max(d3.rollup(nodes, v => d3.sum(v, d => d.labH + 6) + (new Set(v.map(gkey)).size - 1) * groupGap, d => d.step).values());
  const Hguess = ctx.fixedH || Math.max(300, Math.min(1400, needH + top + 20));
  const align = { justify: d3.sankeyJustify, left: d3.sankeyLeft, right: d3.sankeyRight, center: d3.sankeyCenter }[s.nodeAlign] || d3.sankeyJustify;
  const sk = d3.sankey().nodeId(d => d.id).nodeWidth(+s.nodeWidth).nodePadding(pad).nodeAlign(align).nodeSort(null)
    .extent([[leftM, top], [W - rightM, Hguess - 6]]);
  let graph;
  try { graph = sk({ nodes, links }); }
  catch (e) { return ctx.empty("These flows loop back on themselves, which a sankey cannot draw."); }
  // move nodes apart where their labels need more room than the node padding gives, then re-route the flows
  for (const [, col] of d3.groups(graph.nodes, d => d.x0)) {
    const items = col.map(d => ({ d, y: (d.y0 + d.y1) / 2, h: d.y1 - d.y0, lab: d.labH }));
    spread(items, (a, c) => Math.max((a.h + c.h) / 2 + pad, (a.lab + c.lab) / 2 + 8) + (gkey(a.d) !== gkey(c.d) ? groupGap : 0), it => top + Math.max(it.h, it.lab) / 2, Infinity);
    items.forEach(it => { it.d.y0 = it.y - it.h / 2; it.d.y1 = it.y + it.h / 2; });
  }
  sk.update(graph);
  const bottom = d3.max(graph.nodes, d => Math.max(d.y1, (d.y0 + d.y1) / 2 + d.labH / 2));
  const H = ctx.fixedH || Math.max(Hguess, bottom + 8);
  ctx.size(H);

  // colours: middle columns are neutral hubs by default, so the palette goes to the categories at either end
  const ends = s.nodeColors !== "all";
  const isMid = d => d.step !== firstStep && d.step !== lastStep;
  [...graph.nodes].sort((a, c) => a.step - c.step || a.y0 - c.y0).forEach(d => { if (!(ends && isMid(d))) ctx.colorOf(d.name); });
  const nodeColor = d => ctx.override(d.name) || (ends && isMid(d) ? theme.ink : ctx.colorOf(d.name));
  // one name per line; a line that isn't itself a node name is also split on commas
  const allNames = new Set(graph.nodes.map(d => d.name.toLowerCase()));
  const hatchSet = new Set(String(s.hatch || "").split(/[\n;]/).map(x => x.trim().toLowerCase()).filter(Boolean)
    .flatMap(line => allNames.has(line) ? [line] : line.split(",").map(x => x.trim()).filter(Boolean)));
  const hatched = d => hatchSet.has(d.name.toLowerCase());
  const pid = "hatch-" + (ctx.inst.hid || (ctx.inst.hid = Math.random().toString(36).slice(2, 8)));
  if (hatchSet.size) {
    const defs = layer(svg, "fl-defs", "defs");
    const pat = defs.selectAll(`pattern#${pid}`).data([0]).join(e => { const p = e.append("pattern").attr("id", pid); p.append("rect"); p.append("line"); return p; })
      .attr("patternUnits", "userSpaceOnUse").attr("width", 7).attr("height", 7).attr("patternTransform", "rotate(45)");
    pat.select("rect").attr("width", 7).attr("height", 7).attr("fill", theme.grid);
    pat.select("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 7).attr("stroke", theme.muted).attr("stroke-width", 2.2);
  }
  const muted = d => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase());
  const linkMuted = l => ctx.hl.size && !ctx.hl.has(l.source.name.toLowerCase()) && !ctx.hl.has(l.target.name.toLowerCase());
  const colourNode = l => s.linkColor === "source" ? l.source : s.linkColor === "target" ? l.target
    : l.source.step === firstStep ? l.source : l.target.step === lastStep ? l.target : l.source;
  const taper = +s.taper || 0, curv = s.curviness == null ? 1 : +s.curviness;

  const lp = layer(svg, "links").selectAll("path").data(graph.links, l => l.key)
    .join(e => e.append("path").attr("fill-opacity", 0), u => u, x_ => x_.transition(t).attr("fill-opacity", 0).remove());
  // (flows and nodes kept in the sheet's order after an update too: marks that share a name are told apart by their place)
  lp.order();
  lp.attr("data-ck", l => colourNode(l).name).attr("stroke", s.seams ? theme.surface : "none").attr("stroke-width", 0.8).attr("stroke-linejoin", "round")
    .call(ctx.hover, l => ({ title: `${l.source.name} → ${l.target.name}`, rows: [{ name: "Value", value: ctx.fmt(l.value) }, { name: `Share of ${l.source.name}`, value: pct(l.value / l.source.value) }, { name: `Share of ${l.target.name}`, value: pct(l.value / l.target.value) }] }))
    .transition(t).attr("d", l => flowPath(l, taper, curv))
    .attr("fill", l => hatched(l.source) || hatched(l.target) ? `url(#${pid})` : linkMuted(l) ? theme.other : s.linkColor === "grey" ? theme.muted : nodeColor(colourNode(l)))
    .attr("fill-opacity", l => hatched(l.source) || hatched(l.target) ? 0.9 : linkMuted(l) ? s.linkOpacity * 0.4 : +s.linkOpacity);
  // signature: particles flowing along the links, more and larger on the bigger flows (they keep moving in HTML pages)
  const pg = sigLayer(svg, "particles");
  if (s.particles && graph.links.length <= 160) {
    const vMax = d3.max(graph.links, l => l.value) || 1, ink = s.theme === "light" || !s.theme ? "#ffffff" : "#ffffff";
    for (const l of graph.links) {
      if (linkMuted(l)) continue;
      const d = flowCenter(l, curv), len = Math.hypot(l.target.x0 - l.source.x1, l.y1 - l.y0) * 1.05, dur = clampV(len / 70, 2.2, 9);
      const n = Math.round(clampV(2 + 6 * l.value / vMax, 2, 8)), r = clampV(l.width * 0.16, 1.1, 3.6);
      for (let k = 0; k < n; k++) {
        const c = pg.append("circle").attr("r", r).attr("fill", ink).attr("fill-opacity", 0.85).attr("cx", 0).attr("cy", 0);
        c.append("animateMotion").attr("path", d).attr("dur", `${dur.toFixed(2)}s`).attr("begin", `${(-dur * k / n - (l.index || 0) * 0.37 % dur).toFixed(2)}s`).attr("repeatCount", "indefinite");
        c.attr("opacity", 0).append("set").attr("attributeName", "opacity").attr("to", 1).attr("begin", "0s");
      }
    }
    pg.attr("opacity", 0).transition(t).delay(ctx.first ? ctx.dur : 0).attr("opacity", 1);
  }
  const nr = d => s.nodeShape === "square" ? 0 : s.nodeShape === "pill" ? Math.min(+s.nodeWidth / 2, (d.y1 - d.y0) / 2) : Math.min(2, +s.nodeWidth / 4, (d.y1 - d.y0) / 2);
  layer(svg, "nodes").selectAll("rect.node").data(graph.nodes, d => d.id)
    .join(e => e.append("rect").attr("class", "node").attr("opacity", 0), u => u, x_ => x_.transition(t).attr("opacity", 0).remove()).order()
    .attr("data-ck", d => d.name)
    .call(ctx.hover, d => ({ title: d.name, sub: d.group || null, rows: [{ name: "Value", value: ctx.fmt(d.total) }, ...(share(d) ? [{ name: share(d)[1], value: pct(share(d)[0]) }] : [])], color: nodeColor(d) }))
    .transition(t).attr("opacity", 1).attr("x", d => d.x0).attr("y", d => d.y0).attr("width", d => d.x1 - d.x0).attr("height", d => Math.max(1.5, d.y1 - d.y0))
    .attr("rx", nr).attr("fill", d => hatched(d) ? `url(#${pid})` : muted(d) ? theme.other : nodeColor(d));

  // column headings with totals
  const plainFmt = makeFormat({ ...s, prefix: "", suffix: "" }, [...colTotal.values()]);
  const titles = String(s.stageTitles || "").split("|").map(x => x.trim());
  const headFor = (step, members, text, key) => {
    const x0 = d3.min(members, d => d.x0), x1 = d3.max(members, d => d.x1);
    const blockTop = d3.min(members, d => Math.min(d.y0, (d.y0 + d.y1) / 2 - d.labH / 2));
    return { key, text, x: step === firstStep ? x1 : step === lastStep ? x0 : (x0 + x1) / 2,
      anchor: step === firstStep ? "end" : step === lastStep ? "start" : "middle", y: blockTop - 9 };
  };
  const heads = !s.headings ? [] : d3.groups(graph.nodes, d => d.step).flatMap(([step, col]) => {
    if (!grouped.has(step)) return [headFor(step, col, `${(titles[step] || headers[steps[step]] || "").toUpperCase()} · ${plainFmt(colTotal.get(step))}`, `c${step}`)];
    return d3.groups(col, d => d.group).filter(([g]) => g).map(([g, members]) =>
      headFor(step, members, g.toUpperCase() + (members.length > 1 ? ` · ${plainFmt(d3.sum(members, d => d.total))}` : ""), `g${step}\u0001${g}`));
  });
  layer(svg, "heads").selectAll("text").data(heads, h => h.key).join("text")
    .attr("text-anchor", h => h.anchor).attr("font-size", fs * 0.76).attr("font-weight", 700).attr("letter-spacing", "0.07em").attr("fill", theme.muted)
    .attr("stroke", theme.surface).attr("stroke-width", 3).attr("stroke-linejoin", "round").attr("paint-order", "stroke")
    .text(h => h.text).transition(t).attr("x", h => h.x).attr("y", h => h.y);

  // node labels: a block of name lines and a value line, centred on the node
  const labs = graph.nodes.map(d => {
    const sd = side(d), cy = (d.y0 + d.y1) / 2;
    return { d, id: d.id, right: sd === "right", mid: isMid(d), x: sd === "right" ? d.x1 + 8 : d.x0 - 8, y: cy - d.labH / 2 };
  });
  const lb = layer(svg, "nodelabels").selectAll("g.lab").data(labs, l => l.id).join(
    e => e.append("g").attr("class", "lab").attr("opacity", 0).attr("transform", l => `translate(${l.x},${l.y})`).call(g => g.append("text")),
    u => u, x_ => x_.remove());
  lb.attr("data-lk", l => `node|${l.id}`).attr("pointer-events", ctx.opts.editable ? null : "none")
    .transition(t).attr("opacity", 1).attr("transform", l => `translate(${l.x},${l.y})`);
  lb.select("text").attr("text-anchor", l => l.right ? "start" : "end")
    .attr("stroke", l => l.mid ? theme.surface : "none").attr("stroke-width", 3).attr("stroke-opacity", 0.8).attr("stroke-linejoin", "round").attr("paint-order", "stroke")
    .each(function (l) {
      const parts = l.d.lines.map((text, i) => ({ text, cls: "n", y: i * lh + nfs * 0.86 }));
      if (l.d.vtext) parts.push({ text: l.d.vtext, cls: "v", y: l.d.lines.length * lh + vfs * 0.98 });
      d3.select(this).selectAll("tspan").data(parts).join("tspan").attr("x", 0).attr("y", p => p.y)
        .attr("font-size", p => p.cls === "n" ? nfs : vfs).attr("font-weight", p => p.cls === "n" ? 600 : 400)
        .attr("fill", p => p.cls === "n" ? (muted(l.d) ? theme.muted : theme.ink) : theme.ink2).text(p => p.text);
    });

  // values on flows where the nodes don't already say it (a flow that is its node's whole value is covered
  // by that node's label). Each label sits on its flow's centre line at the first clear spot along it.
  const ffs = fs * 0.76, capF = ffs * 0.36;
  const boxes = labs.map(l => ({ x0: l.right ? l.x : l.x - l.d.labW, x1: l.right ? l.x + l.d.labW : l.x, y0: l.y, y1: l.y + l.d.labH }))
    .concat(graph.nodes.map(d => ({ x0: d.x0 - 2, x1: d.x1 + 2, y0: d.y0, y1: d.y1 })), heads.map(h => ({ x0: h.x - 200, x1: h.x + 200, y0: h.y - fs, y1: h.y + 2 })));
  const overlap = bx => d3.sum(boxes, q => Math.max(0, Math.min(bx.x1, q.x1) - Math.max(bx.x0, q.x0)) * Math.max(0, Math.min(bx.y1, q.y1) - Math.max(bx.y0, q.y0)));
  const same = (a, c) => Math.abs(a - c) <= 1e-9 * Math.max(1, Math.abs(a));
  const wanted = s.flowValues === "none" ? [] : graph.links.filter(l => s.flowValues === "all" || (!same(l.value, l.source.total) && !same(l.value, l.target.total)));
  const flowLabs = [];
  for (const l of wanted.sort((a, c) => a.value - c.value)) {
    const text = ctx.fmt(l.value), w = measure(text, ffs, 600, font) + 10, h = ffs * 1.5;
    const k = Math.max(0, l.width / 2 - h / 2 - 1);
    const dys = k > 2 ? [0, k * 0.6, -k * 0.6, k, -k] : [0];
    let best = null;
    search: for (const tt of [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78, 0.15, 0.85]) for (const dy of dys) {
      const c = flowPoint(l, tt, curv), pt = { x: c.x, y: c.y + dy };
      const bx = { x0: pt.x - w / 2, x1: pt.x + w / 2, y0: pt.y - h / 2, y1: pt.y + h / 2 };
      const o = overlap(bx);
      if (!best || o < best.o) best = { pt, bx, o };
      if (o === 0) break search;
    }
    // automatic mode leaves a label that cannot find a clear spot to the popup (crowded or narrow charts)
    if (s.flowValues !== "all" && best.o > 0.3 * w * h) continue;
    boxes.push(best.bx);
    flowLabs.push({ key: l.key, l, text, x: best.pt.x, y: best.pt.y });
  }
  layer(svg, "flowlabels").raise().selectAll("text").data(flowLabs, f => f.key)
    .join(e => e.append("text").attr("opacity", 0).attr("x", f => f.x).attr("y", f => f.y + capF), u => u, x_ => x_.remove())
    .attr("data-lk", f => `flow|${f.key}`).attr("pointer-events", ctx.opts.editable ? null : "none")
    .attr("text-anchor", "middle").attr("font-size", ffs).attr("font-weight", 600)
    .attr("fill", f => linkMuted(f.l) ? theme.muted : theme.ink2)
    .attr("stroke", theme.surface).attr("stroke-width", 3).attr("stroke-linejoin", "round").attr("paint-order", "stroke")
    .text(f => f.text)
    .transition(t).attr("opacity", 1).attr("x", f => f.x).attr("y", f => f.y + capF);
  layer(svg, "heads").raise();
  layer(svg, "nodelabels").raise();
}

// ---- treemap ------------------------------------------------------------------------------------------
TEMPLATES.treemap = {
  name: "Treemap",
  blurb: "Nested rectangles sized by value, optionally grouped",
  bindings: [
    { key: "label", label: "Labels", type: "column", prefer: "text" },
    { key: "value", label: "Size", type: "column", prefer: "number" },
    { key: "group", label: "Group / colour", type: "column", prefer: "text", optional: true },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true },
  ],
  settings: [
    { section: "Boxes", items: [
      { key: "tile", label: "Tiling", type: "select", default: "squarify", options: [["squarify", "Squarified"], ["binary", "Binary"], ["slice", "Slices"], ["dice", "Dice"]] },
      { key: "groupLabels", label: "Group headings", type: "toggle", default: true },
      { key: "cellValues", label: "Values in boxes", type: "toggle", default: true },
      { key: "cushion", label: "Signature: cushion shading", type: "toggle", default: false, help: "Each box lit softly from the top left, the way early treemaps showed their nesting." },
    ] },
  ],
  render: renderTreemap,
  legend: ctx => ctx.b.group == null ? [] : [...new Set(ctx.allRows.map(r => str(r[ctx.b.group])).filter(Boolean))].map(n => ({ name: n, color: ctx.colorOf(n) })),
};

function renderTreemap(ctx) {
  const { s, svg, W, t, theme, fs, font, rows, b } = ctx;
  const names = uniqueNames(rows.map(r => str(r[b.label])));
  const leaves = rows.map((r, i) => ({ name: names[i], v: parseNum(r[b.value]), group: b.group != null ? str(r[b.group]) || "(blank)" : null })).filter(d => d.name && d.v > 0);
  if (!leaves.length) return ctx.empty("Choose a label column and a column of positive numbers.");
  const H = ctx.fixedH || Math.max(300, Math.min(560, W * 0.6));
  ctx.size(H);
  const grouped = b.group != null;
  const root = d3.hierarchy(grouped ? { children: d3.groups(leaves, d => d.group).map(([g, ch]) => ({ name: g, children: ch })) } : { children: leaves })
    .sum(d => d.v || 0).sort((a, c) => c.value - a.value);
  const tile = { squarify: d3.treemapSquarify, binary: d3.treemapBinary, slice: d3.treemapSlice, dice: d3.treemapDice }[s.tile];
  d3.treemap().tile(tile).size([W, H]).paddingInner(2).paddingOuter(grouped ? 2 : 0).paddingTop(grouped && s.groupLabels ? fs + 8 : grouped ? 2 : 0).round(true)(root);
  const single = !grouped && leaves.length > ctx.pal.length;
  const cellKey = d => grouped ? d.data.group : single ? "__single" : d.data.name;
  const colorOf = d => ctx.override(d.data.name) || ctx.colorOf(cellKey(d));
  const muted = d => ctx.hl.size && !ctx.hl.has(d.data.name.toLowerCase()) && !(d.data.group && ctx.hl.has(d.data.group.toLowerCase()));
  const heads = grouped && s.groupLabels ? root.children : [];
  layer(svg, "heads").selectAll("text").data(heads, d => d.data.name).join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("font-size", fs * 0.82).attr("font-weight", 700).attr("fill", theme.ink2)
    .transition(t).attr("opacity", 1).attr("x", d => d.x0 + 3).attr("y", d => d.y0 + fs * 0.95)
    .text(d => fit(d.data.name.toUpperCase(), d.x1 - d.x0 - 6, fs * 0.82, 700, font));
  const cells = layer(svg, "marks").selectAll("g.cell").data(root.leaves(), d => d.data.name).join(
    e => { const g = e.append("g").attr("class", "cell").attr("opacity", 0).attr("transform", d => `translate(${d.x0},${d.y0})`); g.append("rect"); g.append("text").attr("class", "nm"); g.append("text").attr("class", "nv"); return g; },
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  cells.call(ctx.hover, d => ({ title: d.data.name, sub: d.data.group, rows: [{ name: "Value", value: ctx.fmt(d.value) }, { name: "Share", value: d3.format(".1%")(d.value / root.value) }], color: colorOf(d) }));
  cells.transition(t).attr("opacity", 1).attr("transform", d => `translate(${d.x0},${d.y0})`);
  cells.select("rect").attr("data-ck", cellKey).attr("data-ck2", d => cellKey(d) === d.data.name ? null : d.data.name).attr("rx", 2).transition(t).attr("width", d => Math.max(0, d.x1 - d.x0)).attr("height", d => Math.max(0, d.y1 - d.y0))
    .attr("fill", d => muted(d) ? theme.other : colorOf(d)).attr("opacity", d => muted(d) ? 0.5 : 1);
  // signature: cushion shading, one soft light over every box
  const cushId = s.cushion ? sigId("cush") : null;
  if (cushId) { const gr = sigDefs(svg).append("radialGradient").attr("id", cushId).attr("cx", "32%").attr("cy", "28%").attr("r", "85%"); gr.append("stop").attr("offset", 0).attr("stop-color", "#fff").attr("stop-opacity", 0.38); gr.append("stop").attr("offset", 0.55).attr("stop-color", "#fff").attr("stop-opacity", 0); gr.append("stop").attr("offset", 1).attr("stop-color", "#000").attr("stop-opacity", 0.26); }
  cells.each(function (d) {
    d3.select(this).selectAll("rect.cush").data(cushId ? [d] : []).join(e => e.insert("rect", "text").attr("class", "cush").attr("pointer-events", "none"), u => u, x_ => x_.remove())
      .attr("rx", 2).attr("fill", `url(#${cushId})`).attr("width", Math.max(0, d.x1 - d.x0)).attr("height", Math.max(0, d.y1 - d.y0));
  });
  const ink = d => contrastInk(muted(d) ? theme.other : colorOf(d));
  const fits = d => d.x1 - d.x0 > 34 && d.y1 - d.y0 > fs * 1.5;
  cells.select("text.nm").attr("data-part", d => `tname|${d.data.name}`).attr("x", 6).attr("y", fs + 3).attr("font-size", fs * 0.9).attr("font-weight", 600).attr("fill", ink)
    .text(d => fits(d) ? fit(d.data.name, d.x1 - d.x0 - 10, fs * 0.9, 600, font) : "");
  cells.select("text.nv").attr("data-part", d => `tvalue|${d.data.name}`).attr("x", 6).attr("y", fs * 2.2 + 3).attr("font-size", fs * 0.82).attr("fill", ink).attr("opacity", 0.85)
    .text(d => s.cellValues && fits(d) && d.y1 - d.y0 > fs * 2.8 ? fit(ctx.fmt(d.value), d.x1 - d.x0 - 10, fs * 0.82, 400, font) : "");
}

// ---- dot plot & slope chart -------------------------------------------------------------------------
// One value per name and series (a year, a group), from a wide table (a column per series) or a long one (a row
// per name and series: pick the column naming the series, and one value column; repeated rows add up).
const SERIES_BINDING = (label, help) => ({ key: "series", label, type: "column", prefer: "any", optional: true,
  help: help || "For a long table (one row per name and year): the column naming each one. The first value column is used." });
function seriesTable(ctx, rows) {
  const { b, headers } = ctx;
  rows = rows || ctx.rows;
  if (b.series != null) {
    let series = [...new Set(ctx.allRows.map(r => str(r[b.series])).filter(Boolean))];
    // years and other numbers go in order whatever the order of the rows
    if (series.every(v => Number.isFinite(parseNum(v)))) series.sort((a, c) => parseNum(a) - parseNum(c));
    const m = new Map(), vc = b.values[0];
    for (const r of rows) {
      const n = str(r[b.label]), j = series.indexOf(str(r[b.series])), v = parseNum(r[vc]);
      if (!n || j < 0) continue;
      if (!m.has(n)) m.set(n, { name: n, vals: series.map(() => NaN) });
      const d = m.get(n);
      if (Number.isFinite(v)) d.vals[j] = (Number.isFinite(d.vals[j]) ? d.vals[j] : 0) + v;
    }
    return { series, items: [...m.values()] };
  }
  const names = uniqueNames(rows.map(r => str(r[b.label])));
  return { series: b.values.map(i => headers[i]), items: rows.map((r, k) => ({ name: names[k], vals: b.values.map(i => parseNum(r[i])) })).filter(d => d.name) };
}
const finiteVals = d => d.vals.filter(Number.isFinite);
const firstVal = d => finiteVals(d)[0], lastVal = d => { const f = finiteVals(d); return f[f.length - 1]; };
// keep the first n, plus anything highlighted
function topWithHighlights(ctx, items, n) {
  if (!(+n > 0) || items.length <= +n) return items;
  const keep = new Set(items.slice(0, +n));
  items.forEach(d => { if (ctx.hl.has(d.name.toLowerCase())) keep.add(d); });
  return items.filter(d => keep.has(d));
}
const signed = (f, v) => (v > 0 ? "+" : "") + f(v);

TEMPLATES.dot = {
  name: "Dot plot",
  blurb: "Two or more values per row as dots; joined, it shows the gap or the change",
  bindings: [
    { key: "label", label: "Labels", type: "column", prefer: "text" },
    { key: "values", label: "Values (a column per dot)", type: "columns", prefer: "number", min: 1 },
    SERIES_BINDING("Or: dots from this column"),
    { key: "filter", label: "Filter", type: "column", prefer: "text", optional: true, help: "Adds buttons that switch between groups of rows" },
  ],
  settings: [
    { section: "Dots", items: [
      { key: "sort", label: "Sort", type: "select", default: "last", options: [["none", "Data order"], ["last", "Largest last value first"], ["first", "Largest first value first"], ["rise", "Biggest rise first"], ["fall", "Biggest fall first"], ["alpha", "A to Z"]] },
      { key: "topN", label: "Show at most (0 = all)", type: "number", default: 0, min: 0 },
      { key: "connect", label: "Join the dots", type: "select", default: "line", options: [["line", "Line"], ["arrow", "Arrow from the first value to the last"], ["none", "No line"]] },
      { key: "dotSize", label: "Dot size", type: "range", min: 3, max: 12, step: 0.5, default: 6 },
      { key: "labels", label: "Value labels", type: "select", default: "ends", options: [["ends", "Beside the outer dots"], ["none", "None"]] },
      { key: "seriesNames", label: "Name the dots on the top row", type: "toggle", default: true, help: "Instead of a legend." },
      { key: "change", label: "Change column", type: "select", default: "none", options: [["none", "None"], ["diff", "Difference (last minus first)"], ["pct", "Percent change"]] },
    ] },
    { section: "Signature", items: [
      { key: "blend", label: "Blend the line from one dot's colour to the other's", type: "toggle", default: false, help: "The gap itself shows the change, fading from where it started to where it ended." },
      { key: "avgLines", label: "A line at each set of dots' average", type: "toggle", default: false },
    ] },
    AXES([{ key: "zero", label: "Value axis starts at zero", type: "toggle", default: false }, ...RANGE("val", "Value axis")]),
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderDot,
  legend: ctx => ctx.s.seriesNames ? [] : seriesTable(ctx).series.map(n => ({ name: n, color: ctx.colorOf(n), shape: "dot" })),
};

function renderDot(ctx) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  const { series } = seriesTable(ctx);
  series.forEach(n => ctx.colorOf(n));
  let items = seriesTable(ctx).items.filter(d => finiteVals(d).length);
  if (!items.length) return ctx.empty("Add a label column and at least one value column.");
  const rise = d => finiteVals(d).length > 1 ? lastVal(d) - firstVal(d) : NaN;
  const by = f => (a, c) => (Number.isFinite(f(c)) ? f(c) : -Infinity) - (Number.isFinite(f(a)) ? f(a) : -Infinity);
  if (s.sort === "last") items.sort(by(lastVal));
  else if (s.sort === "first") items.sort(by(firstVal));
  else if (s.sort === "rise") items.sort(by(rise));
  else if (s.sort === "fall") items.sort(by(d => -rise(d)));
  else if (s.sort === "alpha") items.sort((a, c) => a.name.localeCompare(c.name));
  items = topWithHighlights(ctx, items, s.topN);
  const muted = (d, ser) => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) && !(ser && ctx.hl.has(ser.toLowerCase()));
  const r = +s.dotSize || 6, lfs = fs * 0.82;
  const chg = d => { const a = firstVal(d), z = lastVal(d); return finiteVals(d).length < 2 ? NaN : s.change === "pct" ? (a ? (z - a) / Math.abs(a) * 100 : NaN) : z - a; };
  const pctF = makeFormat({ ...s, prefix: "", suffix: "%", decimals: "0", compact: false });
  const chgText = d => s.change === "none" || !Number.isFinite(chg(d)) ? "" : signed(s.change === "pct" ? pctF : ctx.fmt, chg(d));
  const chgHead = s.change === "pct" ? "% change" : "Change";
  const chgW = s.change === "none" ? 0 : Math.max(measure(chgHead, lfs, 700, font), d3.max(items, d => measure(chgText(d), fs * 0.86, 600, font)) || 0) + 14;
  const valW = s.labels === "ends" ? d3.max(items.flatMap(finiteVals), v => measure(ctx.fmt(v), lfs, 500, font)) + r + 8 : r + 4;
  const nameW = Math.min(d3.max(items, d => measure(d.name, fs, 400, font)) + 10, W * 0.34);
  const showAxis = !!s.axisLabels;
  const axisTop = showAxis ? fs + 10 : 4;
  const namesRow = s.seriesNames && series.length > 1 ? lfs * 1.3 + 4 : 0;
  const m = { top: axisTop + namesRow, right: valW + chgW, bottom: s.avgLines ? lfs * 1.9 : 6, left: nameW + valW };
  const rowH = Math.max(fs * 2.1, r * 2 + 8);
  const H = ctx.fixedH || items.length * rowH + m.top + m.bottom;
  ctx.size(H);
  const all = items.flatMap(finiteVals);
  let lo = d3.min(all), hi = d3.max(all);
  if (s.zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (lo === hi) { lo -= Math.abs(lo) * 0.1 || 1; hi += Math.abs(hi) * 0.1 || 1; }
  const x = axisScale(d3.scaleLinear().range([m.left, W - m.right]), lo, hi, s, "val");
  const y = d3.scaleBand(items.map(d => d.name), [m.top, H - m.bottom]);
  drawValueAxis(ctx, x, "x", axisTop, H - m.bottom, showAxis);
  ctx.axisHit("val", m.left - 6, 0, W - m.left - m.right + 12, axisTop + 2, "Value axis", x);
  ctx.clip(layer(svg, "marks"), x._fixed ? [m.left - r - 2, 0, W - m.left - m.right + 2 * r + 4, H] : null);
  const colOf = (d, ser) => muted(d, ser) ? theme.other : ctx.colorOf(ser);
  const rowsSel = layer(svg, "marks").selectAll("g.row").data(items, d => d.name).join(
    e => e.append("g").attr("class", "row").attr("opacity", 0).attr("transform", d => `translate(0,${y(d.name)})`),
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  rowsSel.transition(t).attr("opacity", 1).attr("transform", d => `translate(0,${y(d.name)})`);
  const cy = y.bandwidth() / 2;
  const tipOf = d => ({ title: d.name, rows: [...series.map((n, j) => ({ name: n, value: ctx.fmt(d.vals[j]), color: ctx.colorOf(n) })),
    ...(finiteVals(d).length > 1 ? [{ name: s.change === "pct" ? "Percent change" : "Change", value: s.change === "pct" ? signed(pctF, chg(d)) : signed(ctx.fmt, rise(d)), strong: true }] : [])] });
  rowsSel.each(function (d) {
    const row = d3.select(this);
    const pts = d.vals.map((v, j) => ({ key: series[j], v, row: d })).filter(p => Number.isFinite(p.v));
    const fin = finiteVals(d), mn = d3.min(fin), mx = d3.max(fin);
    // the whole row answers to hover, so small dots are easy to find
    row.selectAll("rect.hit").data([d]).join("rect").attr("class", "hit").attr("x", 0).attr("width", W).attr("height", y.bandwidth()).attr("fill", "transparent").call(ctx.hover, tipOf);
    row.selectAll("line.guide").data(s.connect === "none" ? [d] : []).join("line").attr("class", "guide")
      .attr("x1", m.left).attr("x2", W - m.right).attr("y1", cy).attr("y2", cy).attr("stroke", theme.grid).attr("stroke-dasharray", "2 3");
    // a line between the outer dots, or an arrow from the first value to the last (stopping short of its dot)
    const a0 = x(firstVal(d)), a1 = x(lastVal(d)), dir = Math.sign(a1 - a0), arrow = s.connect === "arrow" && Math.abs(a1 - a0) > r * 2 + 6;
    const joinD = s.connect === "line" && fin.length > 1 ? [`M${x(mn)},${cy}H${x(mx)}`] : arrow ? [`M${a0},${cy}H${a1 - dir * (r + 2)}`] : [];
    // signature: the line fades from the colour of the dot at one end to the colour at the other
    let stroke = muted(d) ? theme.grid : theme.axis;
    if (s.blend && joinD.length && !muted(d)) {
      const j0 = arrow ? d.vals.findIndex(Number.isFinite) : d.vals.indexOf(mn), j1 = arrow ? d.vals.length - 1 - [...d.vals].reverse().findIndex(Number.isFinite) : d.vals.indexOf(mx);
      const xa = arrow ? a0 : x(mn), xz = arrow ? a1 : x(mx), id = sigId("blend"), gr = sigDefs(svg).append("linearGradient").attr("id", id).attr("gradientUnits", "userSpaceOnUse").attr("x1", xa).attr("x2", xz).attr("y1", 0).attr("y2", 0);
      gr.append("stop").attr("offset", 0).attr("stop-color", colOf(d, series[j0])).attr("stop-opacity", 0.9);
      gr.append("stop").attr("offset", 1).attr("stop-color", colOf(d, series[j1])).attr("stop-opacity", 0.9);
      stroke = `url(#${id})`;
    }
    row.selectAll("path.join").data(joinD).join(e => e.append("path").attr("class", "join").attr("d", `M${x(mn)},${cy}H${x(mn)}`))
      .attr("data-part", `link|${d.name}`).attr("data-move", "none").attr("fill", "none").attr("stroke", stroke)
      .attr("stroke-width", s.blend ? Math.max(3, r * 1.2) : Math.max(2, r * 0.5)).attr("stroke-linecap", "round").transition(t).attr("d", p => p);
    const tip = arrow ? [[a1 - dir * (r + 1), cy]] : [];
    row.selectAll("path.ahead").data(tip).join("path").attr("class", "ahead").attr("fill", muted(d) ? theme.grid : theme.axis)
      .transition(t).attr("d", ([tx, ty]) => { const L = Math.max(7, r * 1.1), w = L * 0.6; return `M${tx},${ty}L${tx - dir * L},${ty - w}L${tx - dir * L},${ty + w}Z`; });
    row.selectAll("circle.dot").data(pts, p => p.key).join(
      e => e.append("circle").attr("class", "dot").attr("r", 0).attr("cx", p => x(p.v)).attr("cy", cy),
      u => u, x_ => x_.transition(t).attr("r", 0).remove())
      .attr("data-ck", p => p.key).attr("data-part", p => `dot|${d.name}|${p.key}`).attr("data-move", "none")
      .attr("stroke", theme.surface).attr("stroke-width", 1.5).call(ctx.hover, () => tipOf(d))
      .transition(t).attr("cx", p => x(p.v)).attr("cy", cy).attr("r", r).attr("fill", p => colOf(d, p.key));
    orderKids(row.node(), ["hit", "guide", "join", "ahead", "dot"]);
    row.selectAll("text.name").data([d]).join("text").attr("class", "name").attr("data-part", `cat|${d.name}`)
      .attr("x", nameW - 8).attr("y", cy).attr("dy", "0.35em").attr("text-anchor", "end")
      .attr("fill", ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) ? theme.muted : theme.ink).attr("font-weight", ctx.hl.has(d.name.toLowerCase()) ? 700 : 400)
      .text(fit(d.name, nameW - 9, fs, 400, font));
    // values beside the outermost dots: the smallest to the left, the largest to the right
    const labs = s.labels !== "ends" ? [] : fin.length > 1 && mn !== mx ? [{ k: "min", v: mn }, { k: "max", v: mx }] : [{ k: "max", v: mx }];
    row.selectAll("text.val").data(labs, l => l.k).join(e => e.append("text").attr("class", "val").attr("opacity", 0).attr("x", l => x(l.v)), u => u, x_ => x_.remove())
      .attr("data-lk", l => `dot|${d.name}|${l.k}`).attr("y", cy).attr("dy", "0.35em").attr("font-size", lfs).attr("font-weight", 500)
      .attr("text-anchor", l => l.k === "min" ? "end" : "start").attr("fill", muted(d) ? theme.muted : theme.ink2)
      .transition(t).attr("opacity", 1).attr("x", l => x(l.v) + (l.k === "min" ? -(r + 5) : r + 5))
      .tween("text", function (l) { return ctx.numTween(this, l.v, ctx.fmt); });
    row.selectAll("text.chg").data(s.change === "none" ? [] : [d]).join("text").attr("class", "chg").attr("data-lk", `chg|${d.name}`)
      .attr("x", W - 2).attr("y", cy).attr("dy", "0.35em").attr("text-anchor", "end").attr("font-size", fs * 0.86).attr("font-weight", 600)
      .attr("fill", muted(d) ? theme.muted : theme.ink).text(chgText);
  });
  // the series named once, over their dots on the top row, pushed apart sideways if they would touch
  const top = items[0];
  const heads = !namesRow ? [] : series.map((n, j) => ({ key: n, y: Number.isFinite(top.vals[j]) ? x(top.vals[j]) : null, w: measure(n, lfs, 700, font) }))
    .filter(h => h.y != null);
  spread(heads, (a, c) => (a.w + c.w) / 2 + 8, h => h.w / 2, h => W - m.right + valW - h.w / 2);
  layer(svg, "snames").selectAll("text").data(heads, h => h.key).join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", h => `sname|${h.key}`).attr("data-ck", h => h.key).attr("text-anchor", "middle").attr("font-size", lfs).attr("font-weight", 700)
    .attr("fill", h => ctx.colorOf(h.key)).attr("stroke", s.transparent ? "none" : theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke")
    .attr("y", m.top - 6).transition(t).attr("opacity", 1).attr("x", h => h.y).text(h => h.key);
  layer(svg, "chghead", "text").attr("x", W - 2).attr("y", m.top - 6).attr("text-anchor", "end").attr("font-size", lfs).attr("font-weight", 700)
    .attr("fill", theme.ink2).text(s.change === "none" ? "" : chgHead);
  // signature: each set of dots' average, a thin line down the chart, named at the foot
  const sg = sigLayer(svg, "dotsig"); sg.lower(); layer(svg, "axis").lower();
  if (s.avgLines) {
    const avgs = series.map((n, j) => ({ key: n, v: d3.mean(items, d => d.vals[j]) })).filter(a => Number.isFinite(a.v));
    const one = avgs.length === 1, foot = [];
    for (const a of avgs) {
      const ax = x(a.v), col = ctx.colorOf(a.key), words = (one ? "Average " : `${a.key} average `) + ctx.fmt(a.v), tw = measure(words, lfs * 0.9, 600, font);
      sg.append("line").attr("x1", ax).attr("x2", ax).attr("y1", m.top).attr("y2", H - m.bottom + 4).attr("stroke", col).attr("stroke-width", 1.4).attr("stroke-dasharray", "5 4").attr("opacity", 0.85);
      foot.push({ key: a.key, y: ax, w: tw, words, col });
    }
    spread(foot, (a, c) => (a.w + c.w) / 2 + 8, f => f.w / 2, f => W - f.w / 2);
    for (const f of foot) sg.append("text").attr("x", f.y).attr("y", H - m.bottom + lfs + 6).attr("text-anchor", "middle").attr("font-size", lfs * 0.9).attr("font-weight", 600).attr("fill", f.col).text(f.words);
  }
}

TEMPLATES.slope = {
  name: "Slope chart",
  blurb: "How each name changed between two (or a few) dates",
  bindings: [
    { key: "label", label: "Names", type: "column", prefer: "text" },
    { key: "values", label: "Values (a column per date)", type: "columns", prefer: "number", min: 1 },
    SERIES_BINDING("Or: dates from this column"),
    { key: "filter", label: "Filter", type: "column", prefer: "text", optional: true, help: "Adds buttons that switch between groups of rows" },
  ],
  settings: [
    { section: "Slopes", items: [
      { key: "colorBy", label: "Colour lines by", type: "select", default: "direction", options: [["direction", "Rising or falling"], ["item", "Each name its own colour"], ["one", "One colour (Highlight picks some out)"]] },
      { key: "endLabels", label: "Labels at the ends", type: "select", default: "both", options: [["both", "Names and values at both ends"], ["right", "Values on the left, names on the right"], ["values", "Values only"]] },
      { key: "spacing", label: "Space the dates", type: "select", default: "time", options: [["time", "By time (when they are years)"], ["even", "Evenly"]],
        help: "Evenly spaced years that are not evenly apart get a note under the chart." },
      { key: "lineWidth", label: "Line width", type: "range", min: 1, max: 6, step: 0.5, default: 2.5 },
      { key: "dots", label: "Dots", type: "select", default: "auto", options: [["auto", "At each date, when there are up to six"], ["all", "At each date"], ["ends", "At the ends only"], ["none", "None"]] },
      { key: "topN", label: "Show at most (0 = all)", type: "number", default: 0, min: 0, help: "Keeps the largest at the last date, and anything highlighted." },
    ] },
    { section: "Signature", items: [
      { key: "slopeStory", label: "Write on the lines", type: "select", default: "none", options: [["none", "Nothing"], ["biggest", "The biggest rise and the biggest fall"], ["every", "Each line's change"], ["everyPct", "Each line's change in %"]],
        help: "The change from the first date to the last, written along the line itself." },
    ] },
    { section: "Axes", items: [{ key: "zero", label: "Value axis starts at zero", type: "toggle", default: false },
      { key: "logY", label: "Log scale (spreads out small values when some are far bigger)", type: "toggle", default: false },
      FILTER_SCALE("axis", "fit"), ...RANGE("val", "Value axis")] },
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderSlope,
  legend: ctx => {
    if (ctx.s.colorBy === "item") return slopeItems(ctx, ctx.rows).map(d => ({ name: d.name, color: ctx.override(d.name) || ctx.colorOf(d.name), shape: "line" }));
    if (ctx.s.colorBy !== "direction") return [];
    const dirs = new Set(slopeItems(ctx, ctx.rows).map(slopeDir));
    return ["Rising", "Falling", "No change"].filter(k => dirs.has(k)).map(k => ({ name: k, color: slopeDirColor(ctx, k), shape: "line" }));
  },
};
function slopeItems(ctx, rows) {
  const items = seriesTable(ctx, rows).items.filter(d => finiteVals(d).length);
  items.sort((a, c) => lastVal(c) - lastVal(a));
  return topWithHighlights(ctx, items, ctx.s.topN);
}
const slopeDir = d => finiteVals(d).length < 2 || lastVal(d) === firstVal(d) ? "No change" : lastVal(d) > firstVal(d) ? "Rising" : "Falling";
const slopeDirColor = (ctx, k) => k === "No change" ? ctx.override(k) || ctx.theme.muted : ctx.colorOf(k);

function renderSlope(ctx) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  const { series } = seriesTable(ctx);
  if (series.length < 2) return ctx.empty("A slope chart needs two or more dates: pick two value columns, or a column of dates.");
  const items = slopeItems(ctx);
  if (!items.length) return ctx.empty("There are no numbers to draw for these names.");
  ["Rising", "Falling"].forEach(k => ctx.colorOf(k));
  const muted = d => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase());
  const colOf = d => muted(d) ? theme.other : ctx.override(d.name) || (s.colorBy === "item" ? ctx.colorOf(d.name) : s.colorBy === "one" ? ctx.colorOf("__single") : slopeDirColor(ctx, slopeDir(d)));
  const ckOf = d => s.colorBy === "item" ? d.name : s.colorBy === "one" ? "__single" : slopeDir(d);
  const lfs = fs * 0.86;
  // end labels: names (cut to fit) beside the values, the value nearest the line
  const nameMax = W * 0.2;
  const nm = d => fit(d.name, nameMax, lfs, 500, font);
  const leftText = d => Number.isFinite(d.vals[0]) ? (s.endLabels === "both" ? [nm(d), ctx.fmt(d.vals[0])] : [null, ctx.fmt(d.vals[0])]) : null;
  const rightText = d => { const v = d.vals[d.vals.length - 1]; return Number.isFinite(v) ? (s.endLabels === "values" ? [ctx.fmt(v), null] : [ctx.fmt(v), nm(d)]) : null; };
  const width = parts => parts ? d3.sum(parts.filter(Boolean), (p, i) => measure(p, lfs, 600, font)) + (parts.filter(Boolean).length - 1) * 5 : 0;
  const lw = d3.max(items, d => width(leftText(d))) + 10, rw = d3.max(items, d => width(rightText(d))) + 10;
  // a note when evenly spaced years hide uneven gaps; time is never stretched without saying so
  const years = series.every(v => /^\d{4}$/.test(v)) ? series.map(Number) : null;
  const gaps = years ? years.slice(1).map((v, i) => v - years[i]) : [];
  const uneven = gaps.some(g => g !== gaps[0]);
  const byTime = years && s.spacing === "time";
  const note = [years && uneven && !byTime ? "The dates are evenly spaced, though the years between them are not." : "",
    s.logY ? "Log scale: equal gaps are equal ratios, not equal amounts." : ""].filter(Boolean).join(" ");
  const m = { top: fs * 1.6, right: rw, bottom: note ? lfs * 2 : lfs * 0.8, left: lw };
  const H = ctx.fixedH || Math.max(300, Math.min(620, W * 0.62, items.length * lfs * 1.35 + m.top + m.bottom + 40));
  ctx.size(H);
  const x = byTime ? d3.scaleLinear(d3.extent(years), [m.left, W - m.right]) : d3.scalePoint(series, [m.left, W - m.right]);
  const xAt = j => byTime ? x(years[j]) : x(series[j]);
  // a log scale skips zero and negative values (they have no place on it)
  const ok = v => Number.isFinite(v) && (!s.logY || v > 0);
  const all = seriesTable(ctx, scaleRows(ctx)).items.flatMap(d => d.vals.filter(ok));
  if (!all.length) return ctx.empty("A log scale needs values above zero.");
  let lo = d3.min(all), hi = d3.max(all);
  if (s.zero && !s.logY) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (lo === hi) { if (s.logY) { lo /= 2; hi *= 2; } else { lo -= 1; hi += 1; } }
  const y = axisScale((s.logY ? d3.scaleLog() : d3.scaleLinear()).range([H - m.bottom - lfs * 0.6, m.top + lfs * 0.6]), lo, hi, s, "val", false);
  ctx.axisHit("val", m.left - 12, m.top, 24, H - m.top - m.bottom, "Value axis", y);
  ctx.clip(layer(svg, "marks"), y._fixed ? [0, m.top - 4, W, H - m.top - m.bottom + 8] : null);
  const dotsAt = s.dots === "auto" ? (series.length <= 6 ? "all" : "ends") : s.dots === true ? "all" : s.dots === false ? "none" : s.dots;
  // the dates: a thin rule for each, and a heading wherever it doesn't touch its neighbours (the first and last always)
  const hw = v => measure(v, fs * 0.95, 700, font) + 10;
  const named = new Set([0, series.length - 1]);
  let lastX = xAt(0) + hw(series[0]) / 2;
  for (let j = 1; j < series.length - 1; j++) if (xAt(j) - hw(series[j]) / 2 > lastX && xAt(j) + hw(series[j]) / 2 < xAt(series.length - 1) - hw(series[series.length - 1]) / 2) { named.add(j); lastX = xAt(j) + hw(series[j]) / 2; }
  const cols = layer(svg, "axis").lower().selectAll("g.col").data(series, v => v).join(e => { const g = e.append("g").attr("class", "col"); g.append("line"); g.append("text"); return g; }, u => u, x_ => x_.remove());
  cols.select("line").attr("stroke", theme.grid).attr("y1", m.top).attr("y2", H - m.bottom).transition(t).attr("x1", (v, j) => xAt(j)).attr("x2", (v, j) => xAt(j));
  cols.select("text").attr("data-part", v => `tick|x|${v}`).attr("text-anchor", (v, j) => j === 0 ? "end" : j === series.length - 1 ? "start" : "middle")
    .attr("y", fs).attr("font-size", fs * 0.95).attr("font-weight", 700).attr("fill", theme.ink2).transition(t)
    .attr("x", (v, j) => xAt(j) + (j === 0 ? 4 : j === series.length - 1 ? -4 : 0)).text((v, j) => named.has(j) ? v : "");
  layer(svg, "snote", "text").attr("x", 0).attr("y", H - 4).attr("font-size", lfs * 0.92).attr("fill", theme.muted).text(note);
  // muted lines first, so the highlighted ones sit on top
  const order = [...items].sort((a, c) => muted(c) - muted(a));
  const line = d3.line().defined(p => ok(p[1])).x(p => p[0]).y(p => y(p[1]));
  const ptsOf = d => d.vals.map((v, j) => [xAt(j), v]);
  const g = layer(svg, "marks").selectAll("g.sl").data(order, d => d.name).join(
    e => { const n = e.append("g").attr("class", "sl").attr("opacity", 0); n.append("path").attr("class", "hit"); n.append("path").attr("class", "ln"); return n; },
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  g.order().call(ctx.hover, d => ({ title: d.name, rows: [...series.map((n, j) => ({ name: n, value: ctx.fmt(d.vals[j]) })),
    ...(finiteVals(d).length > 1 ? [{ name: "Change", value: signed(ctx.fmt, lastVal(d) - firstVal(d)), strong: true }] : [])], color: colOf(d) }))
    .transition(t).attr("opacity", d => muted(d) ? 0.6 : 1);
  g.select("path.hit").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 14).attr("d", d => line(ptsOf(d)));
  g.select("path.ln").attr("data-ck", ckOf).attr("data-ck2", d => s.colorBy === "item" ? null : d.name).attr("data-part", d => `slope|${d.name}`).attr("data-move", "none")
    .attr("fill", "none").attr("stroke-linejoin", "round").attr("stroke-linecap", "round")
    .transition(t).attr("stroke", colOf).attr("stroke-width", d => muted(d) ? Math.max(1, s.lineWidth * 0.6) : +s.lineWidth).attr("d", d => line(ptsOf(d)));
  g.each(function (d) {
    const fin = ptsOf(d).filter(p => ok(p[1]));
    const dots = dotsAt === "all" ? fin : dotsAt === "ends" ? [fin[0], fin[fin.length - 1]].filter((p, i, a) => p && a.indexOf(p) === i) : [];
    d3.select(this).selectAll("circle").data(dots, p => p[0]).join(e => e.append("circle").attr("r", 0).attr("cx", p => p[0]).attr("cy", p => y(p[1])), u => u, x_ => x_.remove())
      .attr("data-ck", ckOf(d)).attr("data-ck2", s.colorBy === "item" ? null : d.name).attr("stroke", theme.surface).attr("stroke-width", 1)
      .transition(t).attr("cx", p => p[0]).attr("cy", p => y(p[1])).attr("r", (muted(d) ? 0.7 : 1) * (+s.lineWidth * 1.3 + 1.5)).attr("fill", colOf(d));
  });
  // end labels, spread apart; when there are too many to fit, the highlighted and the biggest movers win
  const placeSide = (side) => {
    const j = side === "l" ? 0 : series.length - 1;
    let labs = items.filter(d => ok(d.vals[j])).map(d => ({ d, key: d.name, y: y(d.vals[j]), y0: y(d.vals[j]) }));
    const gap = lfs * 1.2, lo_ = m.top + lfs * 0.3, hi_ = H - m.bottom - lfs * 0.3;
    if (labs.length * gap > hi_ - lo_) {
      const rank = l => (ctx.hl.has(l.d.name.toLowerCase()) ? 1e12 : 0) + Math.abs(lastVal(l.d) - firstVal(l.d));
      const kept = [];
      for (const l of [...labs].sort((a, c) => rank(c) - rank(a))) if (kept.every(k => Math.abs(k.y - l.y) >= gap)) kept.push(l);
      labs = kept;
    }
    return spread(labs, () => gap, lo_, hi_);
  };
  const lab = layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none");
  for (const side of ["l", "r"]) {
    const labs = placeSide(side), xj = side === "l" ? xAt(0) - 8 : xAt(series.length - 1) + 8;
    const sel = lab.selectAll(`text.${side}`).data(labs, l => l.key).join(e => e.append("text").attr("class", side).attr("opacity", 0).attr("y", l => l.y0), u => u, x_ => x_.remove());
    sel.attr("data-lk", l => `slope|${side}|${l.key}`).attr("x", xj).attr("text-anchor", side === "l" ? "end" : "start").attr("dy", "0.35em").attr("font-size", lfs)
      .each(function (l) {
        const parts = (side === "l" ? leftText(l.d) : rightText(l.d)) || [];
        d3.select(this).selectAll("tspan").data(parts.map((p, i) => [p, i]).filter(p => p[0])).join("tspan")
          .attr("font-weight", p => (side === "l" ? p[1] === 1 : p[1] === 0) ? 700 : 500)
          .attr("fill", p => (side === "l" ? p[1] === 1 : p[1] === 0) ? (muted(l.d) ? theme.muted : colOf(l.d)) : muted(l.d) ? theme.muted : theme.ink)
          .text((p, i) => (i ? " " : "") + p[0]);
      })
      .transition(t).attr("opacity", 1).attr("y", l => l.y);
  }
  // signature: the change written on the lines themselves
  const sg = sigLayer(svg, "slopesig"), halo = s.transparent ? "none" : theme.bg, story = s.slopeStory || "none";
  if (story === "none") return;
  const span = d => { const f = ptsOf(d).map((p, j) => [p[0], p[1], j]).filter(p => ok(p[1])); return f.length > 1 ? f : null; };
  // the spot halfway along a line, and the angle of the line there
  const midOf = f => { const xm = (f[0][0] + f[f.length - 1][0]) / 2; let k = 1; while (k < f.length - 1 && f[k][0] < xm) k++; const a = f[k - 1], b = f[k], u = b[0] === a[0] ? 0 : (xm - a[0]) / (b[0] - a[0]);
    const ya = y(a[1]), yb = y(b[1]); return { x: xm, y: ya + (yb - ya) * u, ang: Math.atan2(yb - ya, b[0] - a[0]) * 180 / Math.PI }; };
  const live_ = items.filter(d => !muted(d) && span(d));
  const change = d => lastVal(d) - firstVal(d), sfs = lfs * 0.92;
  if (story === "biggest") {
    const rise = d3.greatest(live_.filter(d => change(d) > 0), change), fall = d3.least(live_.filter(d => change(d) < 0), change);
    for (const [d, word] of [[rise, "Biggest rise"], [fall, "Biggest fall"]]) {
      if (!d) continue;
      const f = span(d), md = midOf(f), col = colOf(d);
      sg.append("path").attr("d", line(ptsOf(d))).attr("fill", "none").attr("stroke", col).attr("stroke-opacity", 0.22).attr("stroke-width", +s.lineWidth * 4).attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
      storyMark(sg, md.x, md.y, `${word}: ${d.name}, ${signed(ctx.fmt, change(d))}`, col, { up: change(d) > 0, len: 26, fs: sfs, font, ink: col, halo, x0: m.left, x1: W - m.right });
    }
    return;
  }
  const placed = [];
  for (const d of [...live_].sort((a, c) => Math.abs(change(c)) - Math.abs(change(a)))) {
    const f = span(d), md = midOf(f), a = firstVal(d), ch = change(d);
    const txt = story === "everyPct" ? (a ? (ch > 0 ? "+" : "") + d3.format(Math.abs(ch / a) < 0.1 ? ".1%" : ".0%")(ch / a) : "") : signed(ctx.fmt, ch);
    if (!txt) continue;
    const tw = measure(txt, sfs, 700, font) + 6, box = { x0: md.x - tw / 2, x1: md.x + tw / 2, y0: md.y - sfs, y1: md.y + sfs * 0.4 };
    if (placed.some(q => !(box.x1 < q.x0 || box.x0 > q.x1 || box.y1 < q.y0 || box.y0 > q.y1))) continue;
    placed.push(box);
    sg.append("text").attr("transform", `translate(${md.x},${md.y - 5}) rotate(${md.ang})`).attr("text-anchor", "middle").attr("font-size", sfs).attr("font-weight", 700)
      .attr("fill", colOf(d)).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3.5).attr("paint-order", "stroke").attr("stroke-linejoin", "round").text(txt);
  }
}

// ---- heatmap ------------------------------------------------------------------------------------------
TEMPLATES.heatmap = {
  name: "Heatmap",
  blurb: "A grid shaded by value: countries by year, months by hour",
  bindings: [
    { key: "label", label: "Rows", type: "column", prefer: "text" },
    { key: "values", label: "Columns (one per column of cells)", type: "columns", prefer: "number", min: 1 },
    SERIES_BINDING("Or: columns from this column", "For a long table (one row per name and year): the column whose values become the grid's columns. The first value column is used."),
    { key: "filter", label: "Filter", type: "column", prefer: "text", optional: true, help: "Adds buttons that switch between groups of rows" },
  ],
  settings: [
    { section: "Cells", items: [
      { key: "sort", label: "Sort rows", type: "select", default: "none", options: [["none", "Data order"], ["total", "Largest total first"], ["last", "Largest in the last column first"], ["alpha", "A to Z"]] },
      { key: "cellValues", label: "Numbers in the cells", type: "select", default: "auto", options: [["auto", "Where they fit"], ["off", "None"]] },
      { key: "rowHeight", label: "Row height", type: "range", min: 12, max: 60, step: 1, default: 26 },
      { key: "gap", label: "Space between cells", type: "range", min: 0, max: 6, step: 0.5, default: 1.5 },
      { key: "cellShape", label: "Signature: cells as", type: "select", default: "squares", options: [["squares", "Squares (colour only)"], ["dots", "Dots sized by the value, and coloured"]],
        help: "Dots say each value twice, by area and by colour, so the pattern reads without the colour key too." },
      { key: "colEvery", label: "Column names: every", type: "select", default: "0", options: [["0", "Automatic"], ["1", "Every column"], ["2", "Every 2nd"], ["5", "Every 5th"], ["10", "Every 10th"]],
        help: "Automatic names as many as fit without touching." },
      { key: "legendTitle", label: "Legend title", type: "text", default: "", placeholder: "Value column name" },
    ] },
    { section: "Colour scale", items: [...SCALE_ITEMS("cells", true), FILTER_SCALE("colour scale", "same")] },
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderHeatmap,
  legend: () => [],
};

function renderHeatmap(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers } = ctx;
  const { series } = seriesTable(ctx);
  let items = seriesTable(ctx).items.filter(d => finiteVals(d).length);
  if (!items.length) return ctx.empty("Add a column of row names and at least one column of numbers.");
  const total = d => d3.sum(finiteVals(d)), last = d => Number.isFinite(d.vals[d.vals.length - 1]) ? d.vals[d.vals.length - 1] : -Infinity;
  if (s.sort === "total") items.sort((a, c) => total(c) - total(a));
  else if (s.sort === "last") items.sort((a, c) => last(c) - last(a));
  else if (s.sort === "alpha") items.sort((a, c) => a.name.localeCompare(c.name));
  // by default the colour range covers every filter value, so switching never re-shades the grid
  const all = seriesTable(ctx, scaleRows(ctx)).items.flatMap(finiteVals);
  const mode = s.colorMode === "sequential" || s.colorMode === "diverging" ? s.colorMode : d3.min(all) < 0 && d3.max(all) > 0 ? "diverging" : "sequential";
  const noFill = s.theme !== "light" ? "#2c2c2a" : "#efeeea";
  const { color, legend } = valueScale(ctx, all, mode, noFill);
  const valueName = b.series != null ? headers[b.values[0]] : "Value";
  const nfs = fs * 0.9, hfs = fs * 0.78, gap = +s.gap || 0;
  const nameW = Math.min(d3.max(items, d => measure(d.name, nfs, 400, font)) + 10, W * 0.32);
  const cellW = (W - nameW) / series.length;
  const anyMissing = items.some(d => d.vals.some(v => !Number.isFinite(v)));
  const legendOn = legend && s.legend !== "hide";
  const legendH = legendOn ? scaleLegendH(legend, anyMissing, fs) : 0;
  const top = hfs + 10;
  const rowH = ctx.fixedH ? Math.max(8, (ctx.fixedH - top - (legendOn ? legendH + 14 : 0)) / items.length) : +s.rowHeight;
  const gridH = items.length * rowH;
  const H = ctx.fixedH || top + gridH + (legendOn ? legendH + 14 : 4);
  ctx.size(H);
  const muted = (d, j) => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) && !ctx.hl.has(series[j].toLowerCase());
  // column names: as many as fit side by side, or every Nth when asked
  const headW = d3.max(series, v => measure(v, hfs, 600, font)) + 8;
  const every = +s.colEvery > 0 ? +s.colEvery : Math.max(1, Math.ceil(headW / cellW));
  layer(svg, "axis").selectAll("text.colname").data(series.map((v, j) => ({ v, j })).filter(c => c.j % every === 0), c => c.v)
    .join(e => e.append("text").attr("class", "colname").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-part", c => `tick|x|${c.v}`).attr("text-anchor", "middle").attr("font-size", hfs).attr("font-weight", 600).attr("fill", theme.ink2)
    .attr("y", hfs).transition(t).attr("opacity", 1).attr("x", c => nameW + (c.j + 0.5) * cellW).text(c => fit(c.v, cellW * every - 2, hfs, 600, font));
  // one size for every number in the grid: shrunk until the widest fits its cell, or none at all below 8 px
  let tfs = Math.min(fs * 0.76, (rowH - gap) * 0.62);
  const widest = d3.max(items.flatMap(finiteVals), v => measure(ctx.fmt(v), tfs, 600, font)) || 0;
  if (widest > cellW - gap - 4) tfs *= (cellW - gap - 4) / widest;
  const cellText = v => s.cellValues !== "off" && Number.isFinite(v) && tfs >= 8 ? ctx.fmt(v) : "";
  const rowsSel = layer(svg, "marks").selectAll("g.row").data(items, d => d.name).join(
    e => e.append("g").attr("class", "row").attr("opacity", 0).attr("transform", (d, i) => `translate(0,${top + i * rowH})`),
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  rowsSel.transition(t).attr("opacity", 1).attr("transform", (d, i) => `translate(0,${top + i * rowH})`);
  rowsSel.each(function (d) {
    const row = d3.select(this);
    row.selectAll("text.name").data([d]).join("text").attr("class", "name").attr("data-part", `cat|${d.name}`)
      .attr("x", nameW - 8).attr("y", rowH / 2).attr("dy", "0.35em").attr("text-anchor", "end").attr("font-size", nfs)
      .attr("fill", ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) ? theme.muted : theme.ink).attr("font-weight", ctx.hl.has(d.name.toLowerCase()) ? 700 : 400)
      .text(fit(d.name, nameW - 9, nfs, 400, font));
    const cells = row.selectAll("g.cell").data(d.vals.map((v, j) => ({ v, j, row: d })), c => series[c.j]).join(e => { const g = e.append("g").attr("class", "cell"); g.append("rect"); g.append("text"); return g; }, u => u, x_ => x_.remove());
    cells.call(ctx.hover, c => ({ title: d.name, sub: series[c.j], rows: [{ name: s.legendTitle || valueName, value: Number.isFinite(c.v) ? ctx.fmt(c.v) : "No data" }], color: Number.isFinite(c.v) ? color(c.v) : null }));
    // dots: area by the value (the largest fills its cell), centred in the cell
    const dots = s.cellShape === "dots", aMax = d3.max(all, v => Math.abs(v)) || 1, dr = c => Number.isFinite(c.v) ? Math.max(0.8, Math.sqrt(Math.abs(c.v) / aMax) * (Math.min(cellW, rowH) - gap) / 2) : 1.2;
    cells.select("rect").attr("data-part", c => `cell|${d.name}|${series[c.j]}`).attr("data-move", "none").attr("rx", c => dots ? dr(c) : gap > 0 ? Math.min(3, gap * 1.5) : 0)
      .attr("x", c => dots ? nameW + (c.j + 0.5) * cellW - dr(c) : nameW + c.j * cellW + gap / 2).attr("y", c => dots ? rowH / 2 - dr(c) : gap / 2)
      .attr("width", c => dots ? dr(c) * 2 : Math.max(0.5, cellW - gap)).attr("height", c => dots ? dr(c) * 2 : Math.max(0.5, rowH - gap))
      .transition(t).attr("fill", c => Number.isFinite(c.v) ? color(c.v) : noFill).attr("opacity", c => muted(d, c.j) ? 0.3 : 1);
    cells.select("text").attr("pointer-events", "none").attr("text-anchor", "middle").attr("font-size", tfs).attr("font-weight", 600)
      .attr("x", c => nameW + (c.j + 0.5) * cellW).attr("y", rowH / 2).attr("dy", "0.35em")
      .attr("fill", c => contrastInk(Number.isFinite(c.v) ? color(c.v) : noFill)).attr("opacity", c => muted(d, c.j) ? 0.3 : 1).text(c => dots && dr(c) * 2 < measure(cellText(c.v), tfs, 600, font) + 4 ? "" : cellText(c.v));
  });
  const lgd = layer(svg, "maplegend").attr("data-lk", "heat|legend");
  lgd.selectAll("*").remove();
  if (legendOn) {
    lgd.attr("transform", `translate(${nameW},${top + gridH + 14})`);
    drawScaleLegend(ctx, lgd, legend, { width: Math.min(210, W - nameW - 4), title: s.legendTitle || valueName, missing: anyMissing, noFill, noDataText: "No data" });
  }
}

// ---- waterfall ----------------------------------------------------------------------------------------
TEMPLATES.waterfall = {
  name: "Waterfall",
  blurb: "How a starting amount becomes a final one, step by step",
  bindings: [
    { key: "label", label: "Steps", type: "column", prefer: "text" },
    { key: "value", label: "Change", type: "column", prefer: "number", help: "Rises and falls, in order. A blank cell draws a subtotal." },
    { key: "filter", label: "Filter", type: "column", prefer: "text", optional: true, help: "Adds buttons that switch between groups of rows" },
  ],
  settings: [
    { section: "Steps", items: [
      { key: "startTotal", label: "First row is the starting amount", type: "toggle", default: true },
      { key: "endTotal", label: "Add a total at the end", type: "toggle", default: true },
      { key: "totalLabel", label: "Name of the total", type: "text", default: "Total", show: s => s.endTotal },
      { key: "subtotals", label: "Rows that are subtotals", type: "text", default: "", placeholder: "Names, comma separated",
        help: "Drawn as a full bar of the running total. A row with a blank value is a subtotal too." },
      { key: "connectors", label: "Lines joining the steps", type: "toggle", default: true },
      { key: "labels", label: "Value labels", type: "toggle", default: true },
      { key: "barPadding", label: "Space between bars", type: "range", min: 0, max: 0.7, step: 0.05, default: 0.3 },
    ] },
    { section: "Signature", items: [
      { key: "wfNet", label: "The net change, start to end", type: "toggle", default: false, help: "A line at the starting level across the chart, and how far the end is from it." },
      { key: "wfBiggest", label: "Point out the biggest rise and drop", type: "toggle", default: false },
    ] },
    AXES(RANGE("val", "Value axis")),
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderWaterfall,
  legend: ctx => { ["Increase", "Decrease"].forEach(k => ctx.colorOf(k)); const kinds = new Set(waterfallSteps(ctx).map(d => d.kind)); return ["Increase", "Decrease", "Total"].filter(k => kinds.has(k)).map(k => ({ name: k, color: waterfallColor(ctx, k) })); },
};
const waterfallColor = (ctx, kind) => kind === "Total" ? ctx.override("Total") || ctx.theme.ink2 : ctx.colorOf(kind);
function waterfallSteps(ctx) {
  const { s, rows, b } = ctx;
  const subs = new Set(String(s.subtotals || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean));
  const names = uniqueNames(rows.map(r => str(r[b.label])));
  const out = [];
  let run = 0;
  rows.forEach((r, i) => {
    const name = names[i], raw = str(r[b.value]), v = parseNum(raw);
    if (!name) return;
    if (!out.length && s.startTotal && Number.isFinite(v)) { run = v; out.push({ name, kind: "Total", a: 0, z: v, v }); }
    else if (subs.has(name.toLowerCase()) || raw === "") out.push({ name, kind: "Total", a: 0, z: run, v: run, sub: true });
    else if (Number.isFinite(v)) { out.push({ name, kind: v < 0 ? "Decrease" : "Increase", a: run, z: run + v, v }); run += v; }
  });
  if (s.endTotal && out.length) out.push({ name: str(s.totalLabel) || "Total", kind: "Total", a: 0, z: run, v: run, end: true });
  return out;
}

function renderWaterfall(ctx) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  const steps = waterfallSteps(ctx);
  if (!steps.length) return ctx.empty("Add a column of step names and a column of numbers.");
  ["Increase", "Decrease"].forEach(k => ctx.colorOf(k));
  const colOf = d => ctx.override(d.name) || waterfallColor(ctx, d.kind);
  const muted = d => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase()) && !ctx.hl.has(d.kind.toLowerCase());
  const H = ctx.fixedH || Math.max(280, Math.min(520, W * 0.58));
  ctx.size(H);
  const lfs = fs * 0.86, nfs = fs * 0.84;
  const vals = steps.flatMap(d => [d.a, d.z]);
  const yTmp = axisScale(d3.scaleLinear(), Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals)), s, "val");
  const tmpTicks = ticksOf(yTmp, 5);
  const tickW = s.axisLabels ? (d3.max(tmpTicks, v => measure(ctx.fmt.axis(tmpTicks)(v), fs * 0.86, 400, font)) || 0) + 10 : 4;
  const step = (W - tickW) / steps.length;
  // step names wrap under their bars, up to three lines
  const lines = d => wrapText(d.name, step - 6, nfs, d.kind === "Total" ? 700 : 400, font, 3);
  const nLines = d3.max(steps, d => lines(d).length);
  const m = { top: s.labels ? lfs + 8 : 8, right: 4, bottom: nLines * nfs * 1.15 + 12, left: tickW };
  const x = d3.scaleBand(steps.map(d => d.name), [m.left, W - m.right]).paddingInner(+s.barPadding).paddingOuter(+s.barPadding / 2);
  const y = axisScale(d3.scaleLinear().range([H - m.bottom, m.top]), Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals)), s, "val").clamp(true);
  drawValueAxis(ctx, y, "y", m.left, W - m.right, !!s.axisLabels);
  ctx.axisHit("val", 0, m.top - 6, Math.max(m.left, 28), H - m.top - m.bottom + 12, "Value axis", y);
  const tip = d => ({ title: d.name, rows: [{ name: d.kind === "Total" ? (d.sub ? "Subtotal" : "Amount") : "Change", value: d.kind === "Total" ? ctx.fmt(d.v) : signed(ctx.fmt, d.v), color: colOf(d) },
    ...(d.kind === "Total" ? [] : [{ name: "Running total", value: ctx.fmt(d.z), strong: true }])] });
  const cols = layer(svg, "marks").selectAll("g.step").data(steps, d => d.name).join(
    e => { const g = e.append("g").attr("class", "step").attr("opacity", 0); g.append("rect"); return g; },
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  cols.call(ctx.hover, tip).transition(t).attr("opacity", 1);
  cols.select("rect").attr("data-ck", d => d.kind).attr("data-ck2", d => d.name).attr("data-part", d => `bar|${d.name}|${d.kind}`).attr("data-move", "x").attr("rx", 2)
    .attr("y", y(0)).attr("height", 0)
    .transition(t).attr("x", d => x(d.name)).attr("width", x.bandwidth())
    .attr("y", d => y(Math.max(d.a, d.z))).attr("height", d => Math.max(1, Math.abs(y(d.a) - y(d.z))))
    .attr("fill", d => muted(d) ? theme.other : colOf(d)).attr("opacity", d => muted(d) ? 0.55 : 1);
  // each step's end level carries on to the next bar
  const joins = s.connectors ? steps.slice(0, -1).map((d, i) => ({ key: d.name, x1: x(d.name) + x.bandwidth(), x2: x(steps[i + 1].name), y: y(d.z) })) : [];
  layer(svg, "joins").lower().selectAll("line").data(joins, j => j.key).join("line").attr("stroke", theme.axis).attr("stroke-dasharray", "3 2")
    .transition(t).attr("x1", j => j.x1).attr("x2", j => j.x2).attr("y1", j => j.y).attr("y2", j => j.y);
  layer(svg, "axis").lower();
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(s.labels ? steps : [], d => d.name)
    .join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", d => `wf|${d.name}`).attr("text-anchor", "middle").attr("font-size", lfs).attr("font-weight", d => d.kind === "Total" ? 700 : 600)
    .attr("fill", d => muted(d) ? theme.muted : theme.ink2)
    .transition(t).attr("opacity", 1).attr("x", d => x(d.name) + x.bandwidth() / 2)
    .attr("y", d => d.kind === "Decrease" ? y(d.z) + lfs + 3 : y(Math.max(d.a, d.z)) - 5)
    .text(d => d.kind === "Total" ? ctx.fmt(d.v) : signed(ctx.fmt, d.v));
  layer(svg, "names").selectAll("text").data(steps, d => d.name).join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-part", d => `cat|${d.name}`).attr("text-anchor", "middle").attr("font-size", nfs).attr("font-weight", d => d.kind === "Total" ? 700 : 400)
    .attr("fill", d => muted(d) ? theme.muted : theme.ink)
    .each(function (d) { d3.select(this).selectAll("tspan").data(lines(d)).join("tspan").attr("dy", (l, i) => i ? "1.15em" : 0).text(l => l); })
    .transition(t).attr("opacity", 1).attr("y", H - m.bottom + nfs + 4)
    .each(function (d) { d3.select(this).selectAll("tspan").attr("x", x(d.name) + x.bandwidth() / 2); });
  // signature: the net change against the starting level, and the biggest single steps
  const sg = sigLayer(svg, "wfsig"), halo = s.transparent ? "none" : theme.bg, ink = theme.ink2;
  const first = steps[0], last = steps[steps.length - 1];
  if (s.wfNet && steps.length > 2 && first.kind === "Total" && !first.sub && last.end) {
    const ys = y(first.z), xa = x(first.name), xz = x(last.name) + x.bandwidth(), net = last.z - first.z;
    sg.append("path").attr("d", `M${xa},${ys}H${xz}`).attr("stroke", ink).attr("stroke-width", 1.4).attr("stroke-dasharray", "6 4");
    const words = `Net change: ${signed(ctx.fmt, net)}${first.z ? ` (${net > 0 ? "+" : ""}${d3.format(".0%")(net / Math.abs(first.z))})` : ""}`;
    const above = net >= 0 ? ys - 6 : ys + lfs + 2, tx = x(last.name) - 6;
    sg.append("text").attr("x", tx).attr("y", above).attr("text-anchor", "end").attr("font-size", lfs).attr("font-weight", 700).attr("fill", theme.ink)
      .attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 4).attr("paint-order", "stroke").attr("stroke-linejoin", "round").text(words);
    sg.append("text").attr("x", xa + x.bandwidth() + 6).attr("y", net >= 0 ? ys + lfs + 2 : ys - 6).attr("font-size", lfs * 0.92).attr("fill", theme.muted)
      .attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 4).attr("paint-order", "stroke").text(`Start level ${ctx.fmt(first.z)}`);
  }
  if (s.wfBiggest) {
    const rise = d3.greatest(steps.filter(d => d.kind === "Increase"), d => d.v), drop = d3.least(steps.filter(d => d.kind === "Decrease"), d => d.v);
    for (const [d, word] of [[rise, "biggest rise"], [drop, "biggest drop"]]) {
      if (!d) continue;
      const bx = x(d.name), top = y(Math.max(d.a, d.z)), bot = y(Math.min(d.a, d.z));
      sg.append("rect").attr("x", bx - 4).attr("y", top - 4).attr("width", x.bandwidth() + 8).attr("height", bot - top + 8).attr("rx", 6)
        .attr("fill", "none").attr("stroke", colOf(d)).attr("stroke-width", 2);
      const ty = d.kind === "Decrease" ? bot + (s.labels ? lfs * 2.2 : lfs) + 4 : top - (s.labels ? lfs * 1.5 : 0) - 8;
      sg.append("text").attr("x", bx + x.bandwidth() / 2).attr("y", ty).attr("text-anchor", "middle").attr("font-size", lfs * 0.92).attr("font-weight", 700).attr("font-style", "italic")
        .attr("fill", colOf(d)).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 4).attr("paint-order", "stroke").text(word);
    }
  }
}

// ---- distributions: histogram, box plot, beeswarm ------------------------------------------------------
// One row per item (a country, a person, a day). A "Count" column says how many items a row stands for, so a table
// that was already counted works too.
const NAMES_BINDING = { key: "label", label: "Names (in popups)", type: "column", prefer: "text", optional: true };
function distItems(ctx, rows) {
  const { b } = ctx;
  return (rows || ctx.rows).map(r => ({ v: parseNum(r[b.value]), w: b.count != null ? parseNum(r[b.count]) : 1,
    name: b.label != null ? str(r[b.label]) : "", group: b.group != null ? str(r[b.group]) || "(blank)" : null, r }))
    .filter(d => Number.isFinite(d.v) && Number.isFinite(d.w) && d.w > 0);
}
// every group across all filter values, so colours never change when the filter does
const distGroups = ctx => ctx.b.group == null ? [] : [...new Set(distItems(ctx, ctx.allRows).map(d => d.group))];
// weighted quantile of sorted items
function wQuantile(sorted, p) {
  const tot = d3.sum(sorted, d => d.w);
  if (sorted.every(d => d.w === 1)) return d3.quantileSorted(sorted, p, d => d.v);
  let acc = 0;
  for (const d of sorted) { acc += d.w; if (acc >= p * tot) return d.v; }
  return sorted.length ? sorted[sorted.length - 1].v : NaN;
}
// dots along an axis, nudged off the middle line so none overlap, each as close to it as it can (oneSided: only downwards)
function dodge(points, r, gap, oneSided) {
  const placed = [], d2 = (2 * r + gap) ** 2;
  for (const p of [...points].sort((a, c) => a.px - c.px)) {
    const near = placed.filter(q => Math.abs(q.px - p.px) < 2 * r + gap);
    let best = 0;
    if (near.some(q => (q.px - p.px) ** 2 + q.dy ** 2 < d2)) {
      // the spots just touching each neighbour, nearest the middle first
      const cand = [];
      for (const q of near) { const h = Math.sqrt(Math.max(0, d2 - (q.px - p.px) ** 2)); cand.push(q.dy + h); if (!oneSided || q.dy - h >= 0) cand.push(q.dy - h); }
      if (oneSided) cand.push(0);
      cand.sort((a, c) => Math.abs(a) - Math.abs(c));
      best = cand.find(y => near.every(q => (q.px - p.px) ** 2 + (q.dy - y) ** 2 >= d2 - 1e-6));
      if (best == null) best = d3.max(near, q => Math.abs(q.dy)) + 2 * r + gap;
    }
    p.dy = best; placed.push(p);
  }
  return points;
}

TEMPLATES.histogram = {
  name: "Histogram",
  blurb: "How values spread out: how many items fall in each band",
  bindings: [
    { key: "value", label: "Values", type: "column", prefer: "number" },
    { key: "group", label: "Colour by", type: "column", prefer: "text", optional: true, help: "Stacks the groups in each bar" },
    NAMES_BINDING,
    { key: "count", label: "Count (if already counted)", type: "column", prefer: "number", optional: true, help: "How many items each row stands for. Leave empty when each row is one item." },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true },
  ],
  settings: [
    { section: "Bins", items: [
      { key: "bins", label: "Bins", type: "select", default: "auto", options: [["auto", "Automatic"], ["5", "About 5"], ["10", "About 10"], ["20", "About 20"], ["40", "About 40"], ["width", "A set width"]],
        help: "Or double-click the value axis to set where the bins start and end, and how wide each is." },
      { key: "binWidth", label: "Width of each bin", type: "text", default: "", placeholder: "e.g. 2", show: s => s.bins === "width" },
      { key: "binFrom", label: "First bin starts at", type: "text", default: "", placeholder: "Automatic" },
      { key: "binTo", label: "Last bin ends at", type: "text", default: "", placeholder: "Automatic" },
      { key: "measure", label: "Bar height", type: "select", default: "count", options: [["count", "Number of items"], ["share", "Share of all items (%)"]] },
      { key: "barLabels", label: "Numbers on the bars", type: "toggle", default: true },
      { key: "markers", label: "Mark the middle", type: "select", default: "median", options: [["none", "No"], ["median", "Median"], ["both", "Median and average"]] },
      { key: "bell", label: "Signature: the bell curve", type: "toggle", default: false,
        help: "The normal curve with this data's own average and spread, drawn over the bars: where the data follows it, and where it doesn't (a long tail, two humps)." },
    ] },
    AXES([{ key: "xTitle", label: "Value axis title", type: "text", default: "", placeholder: "Column name" }, { key: "yTitle", label: "Count axis title", type: "text", default: "", placeholder: "Automatic" }, ...RANGE("val", "Count axis")]),
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderHistogram,
  legend: ctx => distGroups(ctx).map(g => ({ name: g, color: ctx.colorOf(g) })),
};

function histBins(ctx, items) {
  const s = ctx.s, vals = items.map(d => d.v);
  let lo = numOrNull(s.binFrom) ?? d3.min(vals), hi = numOrNull(s.binTo) ?? d3.max(vals);
  if (lo === hi) { lo -= 0.5; hi += 0.5; }
  if (lo > hi) [lo, hi] = [hi, lo];
  let th;
  const w = numOrNull(s.binWidth);
  if (s.bins === "width" && w > 0) {
    if (numOrNull(s.binFrom) == null) lo = Math.floor(lo / w) * w;
    if (numOrNull(s.binTo) == null) hi = lo + Math.max(1, Math.ceil((hi - lo) / w - 1e-9)) * w;
    th = []; for (let v = lo; v <= hi + w * 1e-9 && th.length < 400; v += w) th.push(+v.toPrecision(12));
  } else {
    // about n round-number bins; automatic picks n from the spread (Freedman-Diaconis), between 5 and 40
    let n = +s.bins;
    if (!(n > 0)) {
      const sorted = [...vals].sort((a, c) => a - c), iqr = d3.quantileSorted(sorted, 0.75) - d3.quantileSorted(sorted, 0.25);
      const fdWidth = 2 * iqr / Math.cbrt(d3.sum(items, d => d.w));
      n = fdWidth > 0 ? Math.ceil((hi - lo) / fdWidth) : d3.thresholdSturges(vals);
      n = Math.max(5, Math.min(40, n || 10));
    }
    const sc = d3.scaleLinear([0, 1]).domain([lo, hi]);
    if (numOrNull(s.binFrom) == null && numOrNull(s.binTo) == null) sc.nice(n);
    [lo, hi] = sc.domain();
    th = sc.ticks(n).filter(v => v >= lo - 1e-9 && v <= hi + 1e-9);
    if (th[0] > lo) th.unshift(lo);
    if (th[th.length - 1] < hi) th.push(hi);
  }
  const bins = th.slice(0, -1).map((x0, i) => ({ i, x0, x1: th[i + 1], items: [], n: 0, by: new Map() }));
  let outside = 0;
  for (const d of items) {
    let i = d3.bisectRight(th, d.v) - 1;
    if (i === bins.length && d.v === th[th.length - 1]) i--;   // the last bin includes its top edge
    if (i < 0 || i >= bins.length) { outside += d.w; continue; }
    const bn = bins[i]; bn.items.push(d); bn.n += d.w;
    const g = d.group ?? "__single"; bn.by.set(g, (bn.by.get(g) || 0) + d.w);
  }
  return { bins, lo: th[0], hi: th[th.length - 1], outside, total: d3.sum(items, d => d.w) };
}

function renderHistogram(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers } = ctx;
  const items = distItems(ctx);
  if (!items.length) return ctx.empty("Choose a column of numbers under “Values”.");
  const { bins, lo, hi, outside, total } = histBins(ctx, items);
  const share = s.measure === "share";
  const hOf = n => share ? n / total * 100 : n;
  const groups = b.group != null ? distGroups(ctx) : ["__single"];
  groups.forEach(g => ctx.colorOf(g));
  const counts = bins.map(bn => hOf(bn.n));
  const cf = share ? makeFormat({ ...s, prefix: "", suffix: "%", decimals: "auto", compact: false }, counts) : makeFormat({ ...s, prefix: "", suffix: "", compact: false }, counts);
  const H = ctx.fixedH || Math.max(260, Math.min(480, W * 0.55));
  ctx.size(H);
  // the bell curve (same average and spread), as counts per bin; its peak sets the top of the scale too
  const bw0 = bins.length ? bins[0].x1 - bins[0].x0 : 0, wsum = d3.sum(items, d => d.w), mean0 = wsum ? d3.sum(items, d => d.v * d.w) / wsum : 0;
  const sd0 = wsum > 1 ? Math.sqrt(d3.sum(items, d => d.w * (d.v - mean0) ** 2) / (wsum - 1)) : 0;
  const bellOf = v => hOf(wsum * bw0 * Math.exp(-0.5 * ((v - mean0) / sd0) ** 2) / (sd0 * Math.sqrt(2 * Math.PI)));
  const bellOn = s.bell && sd0 > 0 && bw0 > 0, bellTop = bellOn ? bellOf(mean0) : 0;
  const yTmp = axisScale(d3.scaleLinear(), 0, Math.max(d3.max(counts) || 1, bellTop), s, "val");
  const yt = ticksOf(yTmp, 5), yf = share ? v => cf.axis(yt)(v) : cf.axis(yt);
  const tickW = s.axisLabels ? (d3.max(yt, v => measure(yf(v), fs * 0.86, 400, font)) || 0) + 10 : 6;
  const lfs = fs * 0.8;
  const markRow = s.markers !== "none" ? fs * 1.3 : 0;
  const m = { top: (s.barLabels ? lfs + 8 : 8) + fs * 1.3 + markRow, right: 8, bottom: fs * 3 + 10, left: tickW };
  const x = d3.scaleLinear([lo, hi], [m.left, W - m.right]);
  const y = axisScale(d3.scaleLinear().range([H - m.bottom, m.top]), 0, Math.max(d3.max(counts) || 1, bellTop), s, "val").clamp(true);
  drawValueAxis(ctx, y, "y", m.left, W - m.right, !!s.axisLabels, yf);
  // value axis: the bin edges when there are few bins, round ticks otherwise
  const edges = bins.length <= 14 ? [lo, ...bins.map(bn => bn.x1)] : null;
  const xf = ctx.fmt.axis(edges || x.ticks(8));
  const ax = layer(svg, "xaxis");
  const xt = edges || x.ticks(Math.max(2, Math.floor(W / 90)));
  ax.selectAll("text").data(xt, v => v).join("text").attr("data-part", v => `tick|x|${v}`).attr("fill", theme.muted).attr("font-size", fs * 0.86).attr("text-anchor", "middle")
    .attr("opacity", s.axisLabels ? 1 : 0).attr("y", H - m.bottom + fs + 4).transition(t).attr("x", v => x(v)).text(xf);
  layer(svg, "xtitle", "text").attr("x", W - m.right).attr("y", H - 6).attr("text-anchor", "end").attr("fill", theme.ink2).attr("font-size", fs * 0.9).attr("font-weight", 600)
    .text((s.xTitle || headers[b.value]) + " →");
  layer(svg, "ytitle", "text").attr("x", 0).attr("y", fs * 0.9).attr("fill", theme.ink2).attr("font-size", fs * 0.86).attr("font-weight", 600)
    .text("↑ " + (s.yTitle || (share ? "Share of all items" : "Number of items")));
  ctx.axisHit("bin", m.left - 6, H - m.bottom + 2, W - m.left - m.right + 12, fs + 12, "Bins", x,
    { Min: "binFrom", Max: "binTo", Step: "binWidth", set: {}, unset: { bins: "auto", binWidth: "" }, stepSet: { bins: "width" } });
  ctx.axisHit("val", 0, m.top - 6, Math.max(m.left, 28), H - m.top - m.bottom + 12, "Count axis", y);
  // the bars, stacked by group
  const muted = g => ctx.hl.size && !ctx.hl.has(String(g).toLowerCase());
  const segs = bins.flatMap(bn => { let acc = 0; return groups.filter(g => bn.by.get(g)).map(g => { const v = hOf(bn.by.get(g)); const sg = { key: `${bn.i}|${g}`, bn, g, a: acc, z: acc += v }; return sg; }); });
  const gap = Math.min(1.5, (x(bins[0].x1) - x(bins[0].x0)) * 0.08);
  const label = bn => `${ctx.fmt(bn.x0)} to ${ctx.fmt(bn.x1)}`;
  const tip = sg => {
    const bn = sg.bn, names = bn.items.filter(d => d.name).sort((a, c) => c.v - a.v).map(d => d.name);
    const rows = [{ name: share ? "Share of all" : "Items", value: cf(hOf(bn.n)), strong: true }];
    if (share) rows.push({ name: "Items", value: makeFormat({ ...s, prefix: "", suffix: "" }, [bn.n])(bn.n) });
    if (groups.length > 1) for (const g of groups) if (bn.by.get(g)) rows.push({ name: g, value: cf(hOf(bn.by.get(g))), color: ctx.colorOf(g), active: g === sg.g });
    if (names.length) rows.push({ name: names.slice(0, 6).join(", ") + (names.length > 6 ? ` and ${names.length - 6} more` : ""), value: "" });
    return { title: label(bn), rows };
  };
  layer(svg, "marks").selectAll("rect.bin").data(segs, sg => sg.key).join(
    e => e.append("rect").attr("class", "bin").attr("y", y(0)).attr("height", 0).attr("x", sg => x(sg.bn.x0) + gap / 2).attr("width", sg => Math.max(0.5, x(sg.bn.x1) - x(sg.bn.x0) - gap)),
    u => u, x_ => x_.transition(t).attr("y", y(0)).attr("height", 0).remove())
    .attr("data-ck", sg => sg.g).attr("data-part", sg => `bar|${sg.key}`).attr("data-move", "none")
    .call(ctx.hover, tip)
    .transition(t).attr("x", sg => x(sg.bn.x0) + gap / 2).attr("width", sg => Math.max(0.5, x(sg.bn.x1) - x(sg.bn.x0) - gap))
    .attr("y", sg => y(sg.z)).attr("height", sg => Math.max(0, y(sg.a) - y(sg.z)))
    .attr("fill", sg => muted(sg.g) && groups.length > 1 ? theme.other : ctx.colorOf(sg.g)).attr("opacity", sg => muted(sg.g) && groups.length > 1 ? 0.5 : 1);
  const bw = x(bins[0].x1) - x(bins[0].x0);
  const labs = s.barLabels ? bins.filter(bn => bn.n > 0 && measure(cf(hOf(bn.n)), lfs, 600, font) < bw + 2) : [];
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(labs, bn => bn.i)
    .join(e => e.append("text").attr("opacity", 0).attr("y", y(0)), u => u, x_ => x_.remove())
    .attr("data-lk", bn => `hist|${bn.i}`).attr("text-anchor", "middle").attr("font-size", lfs).attr("font-weight", 600).attr("fill", theme.ink2)
    .transition(t).attr("opacity", 1).attr("x", bn => (x(bn.x0) + x(bn.x1)) / 2).attr("y", bn => y(hOf(bn.n)) - 4).text(bn => cf(hOf(bn.n)));
  // the median (and average) as thin lines with their values on top
  const sorted = [...items].sort((a, c) => a.v - c.v);
  const marks = s.markers === "none" ? [] : [{ k: "Median", v: wQuantile(sorted, 0.5) }, ...(s.markers === "both" ? [{ k: "Average", v: d3.sum(items, d => d.v * d.w) / total }] : [])]
    .filter(mk => mk.v >= lo && mk.v <= hi);
  const mg = layer(svg, "markers").selectAll("g.mk").data(marks, mk => mk.k).join(e => { const g = e.append("g").attr("class", "mk"); g.append("line"); g.append("text"); return g; }, u => u, x_ => x_.remove());
  mg.select("line").attr("stroke", theme.ink).attr("stroke-width", 1.2).attr("stroke-dasharray", mk => mk.k === "Average" ? "2 3" : "5 3")
    .attr("y1", fs * 1.3 + markRow).attr("y2", H - m.bottom).transition(t).attr("x1", mk => x(mk.v)).attr("x2", mk => x(mk.v));
  // two markers close together put their words on either side
  const right = mk => marks.length < 2 || mk.v >= d3.max(marks, q => q.v);
  mg.select("text").attr("data-lk", mk => `hist|${mk.k}`).attr("y", fs * 1.3 + markRow * 0.75).attr("font-size", fs * 0.82).attr("font-weight", 600).attr("fill", theme.ink)
    .attr("text-anchor", mk => right(mk) ? "start" : "end").transition(t).attr("x", mk => x(mk.v) + (right(mk) ? 4 : -4)).text(mk => `${mk.k} ${ctx.fmt(mk.v)}`);
  // signature: the bell curve over the bars, named at its peak
  const bg = sigLayer(svg, "bell");
  if (bellOn) {
    const pts = d3.range(0, 121).map(i => { const v = lo + (hi - lo) * i / 120; return [x(v), y(bellOf(v))]; });
    bg.append("path").attr("d", d3.line().curve(d3.curveBasis)(pts)).attr("fill", "none").attr("stroke", theme.ink).attr("stroke-width", 2.2).attr("stroke-opacity", 0.75).attr("stroke-linecap", "round");
    const lv = Math.min(hi, mean0 + sd0 * 1.3), px = x(lv), py = y(bellOf(lv)), halo = s.transparent ? "none" : theme.bg;
    bg.append("text").attr("x", px + 8).attr("y", py - 8).attr("font-size", fs * 0.8).attr("font-weight", 650).attr("fill", theme.ink).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 3.5).attr("paint-order", "stroke")
      .text(`Bell curve: average ${ctx.fmt(mean0)}, spread ±${ctx.fmt(sd0)}`);
    const pth = bg.select("path"), L = pth.node().getTotalLength ? pth.node().getTotalLength() : 0;
    if (ctx.first && ctx.dur && L) pth.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L).transition(t).duration(ctx.dur * 1.4).attr("stroke-dashoffset", 0);
  }
  layer(svg, "outside", "text").attr("x", m.left).attr("y", H - 6).attr("font-size", fs * 0.8).attr("fill", theme.muted)
    .text(outside ? `${makeFormat({ ...s, prefix: "", suffix: "" }, [outside])(outside)} outside the bins, not shown` : "");
}

TEMPLATES.box = {
  name: "Box plot",
  blurb: "The middle half, the median and the outliers of each group",
  bindings: [
    { key: "value", label: "Values", type: "column", prefer: "number" },
    { key: "group", label: "Groups (a box each)", type: "column", prefer: "text", optional: true },
    NAMES_BINDING,
    { key: "count", label: "Count (if already counted)", type: "column", prefer: "number", optional: true, help: "How many items each row stands for. Leave empty when each row is one item." },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true },
  ],
  settings: [
    { section: "Boxes", items: [
      { key: "whiskers", label: "Whiskers reach", type: "select", default: "iqr", options: [["iqr", "1.5 boxes beyond the box (the usual)"], ["minmax", "The lowest and highest value"]],
        help: "Beyond the usual whiskers, items are drawn as dots: the outliers." },
      { key: "points", label: "Dots", type: "select", default: "outliers", options: [["outliers", "Outliers only"], ["all", "Every item, beside the box"], ["none", "None"]] },
      { key: "sort", label: "Order of the groups", type: "select", default: "desc", options: [["none", "Data order"], ["desc", "Highest median first"], ["asc", "Lowest median first"], ["alpha", "A to Z"]] },
      { key: "boxLabels", label: "Median written on the box", type: "toggle", default: true },
      { key: "showMean", label: "Mark the average", type: "toggle", default: false },
      { key: "rain", label: "Signature: raincloud", type: "toggle", default: false,
        help: "The shape of the data as a cloud (a smoothed density) above a slim box, with every value falling as rain below." },
      { key: "logX", label: "Log scale", type: "toggle", default: false, help: "For values that range from tiny to huge. Zero and below are left out." },
    ] },
    AXES([{ key: "xTitle", label: "Value axis title", type: "text", default: "", placeholder: "Column name" }, ...RANGE("val", "Value axis")]),
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderBox,
  legend: () => [],
};
function boxStats(list, whiskers) {
  const sorted = [...list].sort((a, c) => a.v - c.v);
  const q1 = wQuantile(sorted, 0.25), med = wQuantile(sorted, 0.5), q3 = wQuantile(sorted, 0.75), iqr = q3 - q1;
  const inside = whiskers === "minmax" ? sorted : sorted.filter(d => d.v >= q1 - 1.5 * iqr && d.v <= q3 + 1.5 * iqr);
  const n = d3.sum(sorted, d => d.w);
  return { sorted, q1, med, q3, n, lo: inside.length ? inside[0].v : q1, hi: inside.length ? inside[inside.length - 1].v : q3,
    mean: d3.sum(sorted, d => d.v * d.w) / n, outliers: sorted.filter(d => !inside.includes(d)) };
}
function renderBox(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers } = ctx;
  const items = distItems(ctx).filter(d => !s.logX || d.v > 0);
  if (!items.length) return ctx.empty("Choose a column of numbers under “Values”.");
  let groups = (b.group != null ? [...new Set(items.map(d => d.group))] : [headers[b.value]]).map(g => {
    const list = b.group != null ? items.filter(d => d.group === g) : items;
    return { key: g, ...boxStats(list, s.whiskers) };
  });
  if (s.sort === "desc") groups.sort((a, c) => c.med - a.med); else if (s.sort === "asc") groups.sort((a, c) => a.med - c.med); else if (s.sort === "alpha") groups.sort((a, c) => a.key.localeCompare(c.key));
  const many = groups.length > ctx.pal.length;
  const colOf = g => ctx.override(g.key) || ctx.colorOf(b.group != null && !many ? g.key : "__single");
  const muted = g => ctx.hl.size && !ctx.hl.has(g.key.toLowerCase());
  const nfs = fs * 0.92, lfs = fs * 0.8;
  const nameW = b.group != null ? Math.min(d3.max(groups, g => measure(g.key, nfs, 600, font)) + 12, W * 0.32) : 0;
  const rain = !!s.rain, all = s.points === "all" || rain;
  const rowH = Math.max(rain ? fs * 6.6 : all ? fs * 4.6 : fs * 3.2, 40);
  const m = { top: s.axisLabels ? fs + 10 : 6, right: 12, bottom: fs * 2.4, left: nameW + 8 };
  const H = ctx.fixedH || groups.length * rowH + m.top + m.bottom;
  ctx.size(H);
  const ext = d3.extent(items, d => d.v);
  const x = axisScale((s.logX ? d3.scaleLog() : d3.scaleLinear()).range([m.left, W - m.right]), ...ext, s, "val");
  const yb = d3.scaleBand(groups.map(g => g.key), [m.top, H - m.bottom]).paddingInner(0.25).paddingOuter(0.15);
  drawValueAxis(ctx, x, "x", m.top, H - m.bottom, !!s.axisLabels);
  layer(svg, "xtitle", "text").attr("x", W - m.right).attr("y", H - 6).attr("text-anchor", "end").attr("fill", theme.ink2).attr("font-size", fs * 0.9).attr("font-weight", 600)
    .text((s.xTitle || headers[b.value]) + (s.logX ? " (log scale) →" : " →"));
  ctx.axisHit("val", m.left - 6, 0, W - m.left - m.right + 12, m.top + 2, "Value axis", x);
  ctx.clip(layer(svg, "marks"), x._fixed ? [m.left - 6, 0, W - m.left - m.right + 12, H] : null);
  const f = ctx.fmt;
  const tipOf = g => ({ title: g.key, rows: [{ name: "Items", value: makeFormat({ ...s, prefix: "", suffix: "" }, [g.n])(g.n) },
    { name: "Highest", value: f(g.sorted[g.sorted.length - 1].v) }, { name: "Upper quarter (75%)", value: f(g.q3) }, { name: "Median", value: f(g.med), strong: true },
    { name: "Lower quarter (25%)", value: f(g.q1) }, { name: "Lowest", value: f(g.sorted[0].v) }, { name: "Average", value: f(g.mean) }], color: colOf(g) });
  const rows = layer(svg, "marks").selectAll("g.box").data(groups, g => g.key).join(
    e => { const g = e.append("g").attr("class", "box").attr("opacity", 0); for (const c of ["wl", "wh", "cl", "ch"]) g.append("line").attr("class", c); g.append("rect").attr("class", "iqr"); g.append("line").attr("class", "med"); g.append("path").attr("class", "mean"); return g; },
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  rows.transition(t).attr("opacity", g => muted(g) ? 0.45 : 1).attr("transform", g => `translate(0,${yb(g.key)})`);
  const bh = yb.bandwidth(), top0 = s.boxLabels && bh > (lfs + 3) * 1.6 ? lfs + 3 : 0;
  // a raincloud: the cloud takes the top of the row, a slim box below it, then the rain
  const cloudH = rain ? (bh - top0) * 0.42 : 0;
  const boxH = rain ? Math.max(4, (bh - top0) * 0.13) : Math.max(1, all ? (bh - top0) * 0.45 : (bh - top0) * 0.8), by = top0 + (rain ? cloudH + 2 : all ? 0 : (bh - top0 - boxH) / 2), cy = by + boxH / 2;
  rows.call(ctx.hover, tipOf);
  rows.select("rect.iqr").attr("data-ck", g => b.group != null && !many ? g.key : "__single").attr("data-ck2", g => b.group != null && many ? g.key : null)
    .attr("data-part", g => `box|${g.key}`).attr("data-move", "none").attr("rx", 3)
    .transition(t).attr("x", g => x(g.q1)).attr("width", g => Math.max(1, x(g.q3) - x(g.q1))).attr("y", by).attr("height", boxH).attr("fill", colOf).attr("fill-opacity", 0.75);
  rows.select("line.med").attr("stroke", theme.surface).attr("stroke-width", 2.5).transition(t).attr("x1", g => x(g.med)).attr("x2", g => x(g.med)).attr("y1", by).attr("y2", by + boxH);
  const wh = (sel, a, z) => sel.attr("stroke", theme.ink2).attr("stroke-width", 1.2).transition(t).attr("x1", a).attr("x2", z).attr("y1", cy).attr("y2", cy);
  wh(rows.select("line.wl"), g => x(g.lo), g => x(g.q1));
  wh(rows.select("line.wh"), g => x(g.q3), g => x(g.hi));
  for (const [c, k] of [["cl", "lo"], ["ch", "hi"]]) rows.select(`line.${c}`).attr("stroke", theme.ink2).attr("stroke-width", 1.2)
    .transition(t).attr("x1", g => x(g[k])).attr("x2", g => x(g[k])).attr("y1", cy - boxH * 0.25).attr("y2", cy + boxH * 0.25);
  rows.select("path.mean").attr("fill", theme.ink).attr("opacity", s.showMean ? 1 : 0)
    .transition(t).attr("d", g => { const mx = x(g.mean), r = Math.min(5, boxH * 0.22); return `M${mx},${cy - r}L${mx + r},${cy}L${mx},${cy + r}L${mx - r},${cy}Z`; });
  // the clouds: a smoothed density per group (on the log values for a log axis), one height scale for all
  const tv = v => s.logX ? Math.log10(v) : v, dom = x.domain().map(tv), grid = d3.range(0, 81).map(i => dom[0] + (dom[1] - dom[0]) * i / 80);
  const dens = rain ? groups.map(g => {
    const vs = g.sorted.map(d => tv(d.v)), n = vs.length, sd = d3.deviation(vs) || (dom[1] - dom[0]) / 20, h = 1.06 * sd * Math.pow(Math.max(n, 2), -0.2) || 1;
    // only over the group's own range (a little either side), each cloud scaled to its own peak: the shapes compare
    const lo = tv(g.sorted[0].v) - h, hi = tv(g.sorted[g.sorted.length - 1].v) + h;
    const ys = grid.map(u => u < lo || u > hi ? NaN : d3.sum(g.sorted, d => d.w * Math.exp(-0.5 * ((u - tv(d.v)) / h) ** 2)));
    const top = d3.max(ys) || 1; return ys.map(v => v / top);
  }) : [];
  const dMax = 1;
  rows.each(function (g, gi) {
    const k = groups.indexOf(g), ds = rain ? dens[k] : null;
    const area = ds ? d3.area().defined((u, i) => Number.isFinite(ds[i])).curve(d3.curveBasis).x((u, i) => x(s.logX ? Math.pow(10, grid[i]) : grid[i])).y0(by - 2).y1((u, i) => by - 2 - ds[i] / dMax * cloudH)(grid) : null;
    d3.select(this).selectAll("path.cloud").data(ds ? [g] : []).join(e => e.insert("path", ":first-child").attr("class", "cloud").attr("opacity", 0), u => u, x_ => x_.remove())
      .attr("fill", colOf(g)).attr("stroke", colOf(g)).attr("stroke-width", 1).attr("stroke-opacity", 0.9).attr("d", area)
      .transition(t).attr("opacity", 0.5);
  });
  // dots: the outliers on the whisker line, or every item packed in a swarm under the box
  const r = all ? Math.max(1.8, Math.min(4, bh * (rain ? 0.05 : 0.07))) : 3;
  rows.each(function (g) {
    const list = s.points === "none" ? [] : all ? g.sorted : g.outliers;
    const pts = list.map((d, i) => ({ d, key: d.name || `#${i}`, px: x(d.v), dy: 0 }));
    if (all) dodge(pts, r, 0.6, true);
    const top = by + boxH + 3 + r, bottom = bh + yb.step() * yb.paddingInner() - r;
    const dy = p => all ? Math.min(bottom, top + p.dy) : cy;
    d3.select(this).selectAll("circle").data(pts, p => p.key).join(e => e.append("circle").attr("r", 0).attr("cx", p => p.px).attr("cy", dy), u => u, x_ => x_.remove())
      .attr("data-ck", b.group != null && !many ? g.key : "__single").attr("stroke", theme.surface).attr("stroke-width", 0.6)
      .call(ctx.hover, p => ({ title: p.d.name || g.key, sub: p.d.name ? g.key : null, rows: [{ name: s.xTitle || headers[b.value], value: f(p.d.v) }], color: colOf(g) }))
      .transition(t).attr("cx", p => p.px).attr("cy", dy).attr("r", r)
      .attr("fill", all ? colOf(g) : theme.surface).attr("stroke", all ? theme.surface : colOf(g)).attr("stroke-width", all ? 0.6 : 1.4);
  });
  // group names on the left, the median written on the box
  layer(svg, "names").selectAll("text").data(b.group != null ? groups : [], g => g.key).join("text").attr("data-part", g => `cat|${g.key}`)
    .attr("text-anchor", "end").attr("font-size", nfs).attr("font-weight", 600).attr("fill", g => muted(g) ? theme.muted : theme.ink)
    .transition(t).attr("x", nameW).attr("y", g => yb(g.key) + cy).attr("dy", "0.35em").text(g => fit(g.key, nameW - 4, nfs, 600, font));
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(s.boxLabels ? groups : [], g => g.key)
    .join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", g => `box|${g.key}`).attr("font-size", lfs).attr("font-weight", 700).attr("fill", theme.ink).attr("text-anchor", "middle")
    .attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke")
    .transition(t).attr("opacity", 1).attr("x", g => Math.max(m.left + 30, Math.min(W - 30, x(g.med)))).attr("y", g => yb(g.key) + by - 3).text(g => `Median ${f(g.med)}`);
}

TEMPLATES.beeswarm = {
  name: "Beeswarm",
  blurb: "One dot per item along a value axis, packed so none overlap",
  bindings: [
    { key: "value", label: "Values", type: "column", prefer: "number" },
    { key: "group", label: "Rows (a swarm each)", type: "column", prefer: "text", optional: true },
    { key: "color", label: "Colour by", type: "column", prefer: "text", optional: true, help: "Leave empty to colour by the rows" },
    { key: "label", label: "Names", type: "column", prefer: "text", optional: true, help: "Shown in popups, and on the chart for highlighted items" },
    { key: "size", label: "Size", type: "column", prefer: "number", optional: true },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true },
  ],
  settings: [
    { section: "Dots", items: [
      { key: "dotSize", label: "Dot size", type: "range", min: 2, max: 12, step: 0.5, default: 5, help: "The largest dot, when dots are sized by a column." },
      { key: "sort", label: "Order of the rows", type: "select", default: "desc", options: [["none", "Data order"], ["desc", "Highest median first"], ["asc", "Lowest median first"], ["alpha", "A to Z"]] },
      { key: "names", label: "Names on the chart", type: "select", default: "highlight", options: [["highlight", "Highlighted items"], ["extremes", "Highest and lowest of each row"], ["none", "None"]] },
      { key: "rowMedian", label: "Mark each row's median", type: "toggle", default: true },
      { key: "logX", label: "Log scale", type: "toggle", default: false, help: "For values that range from tiny to huge. Zero and below are left out." },
    ] },
    { section: "Signature", items: [
      { key: "dotLook", label: "Dots look like", type: "select", default: "solid", options: [["solid", "Solid"], ["rings", "Rings (crowds show as tangles)"], ["glow", "Glowing (like fireflies)"]] },
      { key: "swarmShape", label: "The swarm's outline behind it", type: "toggle", default: false, help: "A soft shape round each swarm, so its outline reads at a glance: tall where items crowd, thin where they are rare." },
    ] },
    AXES([{ key: "xTitle", label: "Value axis title", type: "text", default: "", placeholder: "Column name" }, ...RANGE("val", "Value axis")]),
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderSwarm,
  legend: ctx => { const c = ctx.b.color ?? ctx.b.group; return c == null || (ctx.b.color == null && ctx.b.group != null) ? [] : [...new Set(ctx.allRows.map(r => str(r[c])).filter(Boolean))].map(n => ({ name: n, color: ctx.colorOf(n), shape: "dot" })); },
};
function renderSwarm(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers } = ctx;
  const names = b.label != null ? uniqueNames(ctx.rows.map(r => str(r[b.label]))) : null;
  const items = ctx.rows.map((r, i) => ({ v: parseNum(r[b.value]), name: names ? names[i] : "", key: names && names[i] ? names[i] : `#${i}`,
    group: b.group != null ? str(r[b.group]) || "(blank)" : "", color: b.color != null ? str(r[b.color]) : null, size: b.size != null ? parseNum(r[b.size]) : NaN }))
    .filter(d => Number.isFinite(d.v) && (!s.logX || d.v > 0));
  if (!items.length) return ctx.empty("Choose a column of numbers under “Values”.");
  let groups = [...new Set(items.map(d => d.group))].map(g => { const list = items.filter(d => d.group === g); return { key: g, list, med: d3.median(list, d => d.v) }; });
  if (s.sort === "desc") groups.sort((a, c) => c.med - a.med); else if (s.sort === "asc") groups.sort((a, c) => a.med - c.med); else if (s.sort === "alpha") groups.sort((a, c) => a.key.localeCompare(c.key));
  const ckOf = d => b.color != null ? d.color || "(blank)" : b.group != null ? d.group : "__single";
  const colOf = d => ctx.override(d.name) || ctx.colorOf(ckOf(d));
  const hit = d => ctx.hl.has(d.name.toLowerCase()) || ctx.hl.has(d.group.toLowerCase()) || (d.color && ctx.hl.has(d.color.toLowerCase()));
  const muted = d => ctx.hl.size && !hit(d);
  const nfs = fs * 0.92, lfs = fs * 0.78;
  const nameW = b.group != null ? Math.min(d3.max(groups, g => measure(g.key, nfs, 600, font)) + 12, W * 0.3) : 0;
  const m = { top: s.axisLabels ? fs + 10 : 6, right: 14, bottom: fs * 2.4, left: nameW + 10 };
  const ext = d3.extent(items, d => d.v);
  const x = axisScale((s.logX ? d3.scaleLog() : d3.scaleLinear()).range([m.left, W - m.right]), ...ext, s, "val");
  const sizes = items.map(d => d.size).filter(v => v > 0);
  // pack each row; if the rows would not fit a fixed height, the dots shrink until they do
  let R = +s.dotSize || 5, packed;
  for (let tries = 0; tries < 6; tries++) {
    const rOf = b.size != null && sizes.length ? d3.scaleSqrt([0, d3.max(sizes)], [Math.max(1.5, R * 0.3), R]) : () => R;
    packed = groups.map(g => {
      const pts = g.list.map(d => ({ d, px: x(d.v), r: rOf(Math.max(0, d.size || 0)) }));
      // sized dots pack with the largest radius; equal dots exactly
      dodge(pts, d3.max(pts, p => p.r), 0.8);
      return { g, pts, half: (d3.max(pts, p => Math.abs(p.dy)) || 0) + d3.max(pts, p => p.r) + 4 };
    });
    const need = d3.sum(packed, p => p.half * 2) + m.top + m.bottom + (names && s.names !== "none" ? groups.length * lfs * 0.4 : 0);
    if (!ctx.fixedH || need <= ctx.fixedH || R <= 1.6) break;
    R = Math.max(1.6, R * Math.sqrt(ctx.fixedH / need));
  }
  const H = ctx.fixedH || d3.sum(packed, p => p.half * 2) + m.top + m.bottom;
  ctx.size(H);
  // rows share the height in proportion to what their swarms need
  const k = (H - m.top - m.bottom) / (d3.sum(packed, p => p.half * 2) || 1);
  let y0 = m.top;
  for (const p of packed) { p.cy = y0 + p.half * k; y0 += p.half * 2 * k; }
  drawValueAxis(ctx, x, "x", m.top, H - m.bottom, !!s.axisLabels);
  layer(svg, "xtitle", "text").attr("x", W - m.right).attr("y", H - 6).attr("text-anchor", "end").attr("fill", theme.ink2).attr("font-size", fs * 0.9).attr("font-weight", 600)
    .text((s.xTitle || headers[b.value]) + (s.logX ? " (log scale) →" : " →"));
  ctx.axisHit("val", m.left - 6, 0, W - m.left - m.right + 12, m.top + 2, "Value axis", x);
  const pts = packed.flatMap(p => p.pts.map(q => ({ ...q, cy: p.cy + q.dy, row: p.g })));
  pts.sort((a, c) => muted(c.d) - muted(a.d));
  const dots = layer(svg, "marks").selectAll("circle").data(pts, p => p.d.key + "|" + p.row.key).join(
    e => e.append("circle").attr("r", 0).attr("cx", p => p.px).attr("cy", p => p.cy), u => u, x_ => x_.transition(t).attr("r", 0).remove());
  dots.order().attr("data-ck", p => ckOf(p.d)).attr("data-ck2", p => p.d.name || null).attr("data-part", p => `point|${p.d.key}`).attr("data-move", "none")
    .attr("stroke", theme.surface).attr("stroke-width", 0.7)
    .transition(t).attr("cx", p => p.px).attr("cy", p => p.cy).attr("r", p => p.r).attr("fill", p => muted(p.d) ? theme.other : colOf(p.d)).attr("opacity", p => muted(p.d) ? 0.5 : 0.92);
  // signature: rings or glowing dots (a style, so it wins over the fill the transition sets), and each swarm's outline
  const look = s.dotLook || "solid", glows = new Map();
  const glowOf = c => { if (!glows.has(c)) { const id = sigId("ff"), g = sigDefs(svg).append("radialGradient").attr("id", id);
    [[0, 1], [0.35, 0.9], [0.7, 0.35], [1, 0]].forEach(([o, a]) => g.append("stop").attr("offset", o).attr("stop-color", c).attr("stop-opacity", a)); glows.set(c, `url(#${id})`); } return glows.get(c); };
  dots.style("fill", p => look === "rings" ? "none" : look === "glow" ? glowOf(muted(p.d) ? theme.other : colOf(p.d)) : null)
    .style("stroke", p => look === "rings" ? (muted(p.d) ? theme.other : colOf(p.d)) : look === "glow" ? "none" : null).style("stroke-width", look === "rings" ? 1.3 : null);
  if (look === "glow") dots.attr("r", p => p.r * 1.7);
  const shp = sigLayer(svg, "swarmshape");
  if (s.swarmShape) for (const p of packed) {
    const P = p.pts.filter(q => Number.isFinite(q.px)); if (P.length < 3) continue;
    const xs = d3.range(d3.min(P, q => q.px - q.r) - 2, d3.max(P, q => q.px + q.r) + 2.1, 3);
    const env = xs.map(bx => { let up = 0, dn = 0; for (const q of P) { const dx = Math.abs(q.px - bx); if (dx < q.r + 2) { const h = Math.sqrt(Math.max(0, (q.r + 2) ** 2 - dx * dx)); up = Math.max(up, q.dy + h); dn = Math.min(dn, q.dy - h); } } return [bx, p.cy + dn - 1, p.cy + up + 1]; });
    const ck = b.group != null && b.color == null ? p.g.key : "__single", col = ctx.override(p.g.key) || (ck === "__single" ? theme.ink2 : ctx.colorOf(ck));
    shp.append("path").attr("d", d3.area().x(e => e[0]).y0(e => e[1]).y1(e => e[2]).curve(d3.curveBasis)(env)).attr("fill", col).attr("fill-opacity", s.theme === "light" || !s.theme ? 0.12 : 0.2)
      .attr("stroke", col).attr("stroke-opacity", 0.35).attr("stroke-width", 1);
  }
  shp.lower();
  // row names and medians
  layer(svg, "names").selectAll("text").data(b.group != null ? packed : [], p => p.g.key).join("text").attr("data-part", p => `cat|${p.g.key}`)
    .attr("text-anchor", "end").attr("font-size", nfs).attr("font-weight", 600).attr("fill", theme.ink)
    .transition(t).attr("x", nameW).attr("y", p => p.cy).attr("dy", "0.35em").text(p => fit(p.g.key, nameW - 4, nfs, 600, font));
  const meds = s.rowMedian ? packed : [];
  // the median line runs under the dots, its words over them
  layer(svg, "medians").selectAll("line").data(meds, p => p.g.key).join("line").attr("stroke", theme.ink).attr("stroke-width", 2)
    .transition(t).attr("x1", p => x(p.g.med)).attr("x2", p => x(p.g.med)).attr("y1", p => p.cy - p.half * k + 2).attr("y2", p => p.cy + p.half * k - 2);
  layer(svg, "medtext").raise().selectAll("text").data(meds, p => p.g.key).join("text").attr("data-lk", p => `swarm|med|${p.g.key}`).attr("font-size", lfs).attr("font-weight", 700).attr("fill", theme.ink).attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke")
    .transition(t).attr("x", p => x(p.g.med) + 4).attr("y", p => p.cy - p.half * k + lfs + 1).text(p => `Median ${ctx.fmt(p.g.med)}`);
  layer(svg, "medians").lower(); layer(svg, "axis").lower();
  // names: the highlighted items, or each row's highest and lowest
  const named = !names || s.names === "none" ? [] : s.names === "extremes" ? packed.flatMap(p => { const so = pts.filter(q => q.row === p.g).sort((a, c) => a.d.v - c.d.v); return [so[0], so[so.length - 1]].filter((q, i, a) => q && a.indexOf(q) === i); })
    : pts.filter(p => ctx.hl.has(p.d.name.toLowerCase()));
  const taken = meds.map(p => { const w = measure(`Median ${ctx.fmt(p.g.med)}`, lfs, 700, font); return { x0: x(p.g.med) + 2, x1: x(p.g.med) + 6 + w, y0: p.cy - p.half * k, y1: p.cy - p.half * k + lfs + 3 }; });
  const nl = [];
  for (const p of named) {
    // centred on its dot, but kept between the row names and the right edge
    const w = measure(p.d.name, lfs, 600, font), ax = Math.max(m.left, Math.min(W - w - 2, p.px - w / 2));
    // above the dot, else below it, else left out
    for (const yy of [p.cy - p.r - 3, p.cy + p.r + lfs + 1]) {
      const bx = { x0: ax - 2, x1: ax + w + 2, y0: yy - lfs, y1: yy + 2 };
      if (taken.some(q => !(bx.x1 < q.x0 || bx.x0 > q.x1 || bx.y1 < q.y0 || bx.y0 > q.y1))) continue;
      taken.push(bx); nl.push({ p, key: p.d.key + "|" + p.row.key, x: ax, y: yy, w }); break;
    }
  }
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(nl, l => l.key)
    .join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", l => `swarm|${l.key}`).attr("font-size", lfs).attr("font-weight", 600).attr("fill", theme.ink).attr("stroke", theme.surface).attr("stroke-width", 3).attr("paint-order", "stroke")
    .attr("text-anchor", "start").transition(t).attr("opacity", 1).attr("x", l => l.x).attr("y", l => l.y).text(l => l.p.d.name);
  layer(svg, "labels").raise();
  // nearest dot answers to hover, as on the scatter
  const del = d3.Delaunay.from(pts, p => p.px, p => p.cy);
  layer(svg, "overlay", "rect").lower().attr("width", W).attr("height", H).attr("fill", "transparent")
    .on("pointermove", ev => {
      if (!s.tooltips) return;
      const [mx, my] = d3.pointer(ev, svg.node()), p = pts[del.find(mx, my)];
      if (!p || Math.hypot(p.px - mx, p.cy - my) > Math.max(14, p.r + 6)) { ctx.tip.hide(); dots.attr("stroke", theme.surface); return; }
      dots.attr("stroke", q => q === p ? theme.ink : theme.surface);
      const rows = [{ name: s.xTitle || headers[b.value], value: ctx.fmt(p.d.v) }];
      if (b.size != null) rows.push({ name: headers[b.size], value: ctx.fmt(p.d.size) });
      ctx.tip.show(ev, { title: p.d.name || "Item", sub: [p.d.group, p.d.color].filter(Boolean).join(" · "), rows, color: colOf(p.d) });
    }).on("pointerleave", () => { ctx.tip.hide(); dots.attr("stroke", theme.surface); });
}

// ---- bump chart ---------------------------------------------------------------------------------------
TEMPLATES.bump = {
  name: "Bump chart",
  blurb: "How rankings change over time",
  bindings: [
    { key: "label", label: "Names", type: "column", prefer: "text" },
    { key: "values", label: "Values (a column per date)", type: "columns", prefer: "number", min: 1 },
    SERIES_BINDING("Or: dates from this column"),
    { key: "filter", label: "Filter", type: "column", prefer: "text", optional: true, help: "Adds buttons that switch between groups of rows" },
  ],
  settings: [
    { section: "Ranks", items: [
      { key: "rankBy", label: "Rank 1 is", type: "select", default: "desc", options: [["desc", "The largest value"], ["asc", "The smallest value"], ["given", "The values are ranks already"]] },
      { key: "topN", label: "Show the top", type: "number", default: 10, min: 0, help: "Names in the top at any date are drawn, sliding off the bottom when they drop out. 0 shows every name." },
      { key: "colorBy", label: "Colour lines by", type: "select", default: "item", options: [["item", "Each name its own colour"], ["one", "One colour (Highlight picks some out)"]] },
      { key: "marks", label: "At each date", type: "select", default: "auto", options: [["auto", "The rank in a circle, where it fits"], ["numbers", "The rank in a circle"], ["dots", "A dot"], ["none", "Nothing"]] },
      { key: "endLabels", label: "Names", type: "select", default: "both", options: [["both", "At both ends"], ["right", "At the right end"]] },
      { key: "spacing", label: "Space the dates", type: "select", default: "time", options: [["time", "By time (when they are years)"], ["even", "Evenly"]],
        help: "Evenly spaced years that are not evenly apart get a note under the chart." },
      { key: "curve", label: "Lines", type: "select", default: "smooth", options: [["smooth", "Smooth"], ["straight", "Straight"]] },
      { key: "lineWidth", label: "Line width", type: "range", min: 1, max: 8, step: 0.5, default: 3 },
    ] },
    { section: "Signature", items: [
      { key: "ribbons", label: "Woven ribbons", type: "toggle", default: false, help: "Wide bands with a gap where they cross, so you can see which passes over which." },
      { key: "bumpStory", label: "Point out", type: "select", default: "none", options: [["none", "Nothing"], ["climb", "The biggest climb"], ["both", "The biggest climb and the biggest drop"]] },
    ] },
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderBump,
  legend: () => [],
};
// each name's rank at each date (ties share a rank); dates where a name has no number leave a gap
function bumpRanks(ctx) {
  const { s } = ctx, { series, items } = seriesTable(ctx);
  for (const d of items) d.ranks = series.map(() => NaN);
  series.forEach((_, j) => {
    const have = items.filter(d => Number.isFinite(d.vals[j]));
    if (s.rankBy === "given") { have.forEach(d => { d.ranks[j] = Math.round(d.vals[j]); }); return; }
    have.sort((a, c) => s.rankBy === "asc" ? a.vals[j] - c.vals[j] : c.vals[j] - a.vals[j]);
    have.forEach((d, i) => { d.ranks[j] = i && have[i - 1].vals[j] === d.vals[j] ? have[i - 1].ranks[j] : i + 1; });
  });
  return { series, items: items.filter(d => d.ranks.some(Number.isFinite)) };
}
function renderBump(ctx) {
  const { s, svg, W, t, theme, font, fs } = ctx;
  const { series, items: all } = bumpRanks(ctx);
  if (series.length < 2) return ctx.empty("A bump chart needs two or more dates: pick two value columns, or a column of dates.");
  if (!all.length) return ctx.empty("There are no numbers to rank for these names.");
  const N = +s.topN > 0 ? +s.topN : d3.max(all, d => d3.max(d.ranks.filter(Number.isFinite)));
  const items = all.filter(d => d.ranks.some(r => r <= N) || ctx.hl.has(d.name.toLowerCase()));
  items.sort((a, c) => (lastVal({ vals: a.ranks }) ?? 1e9) - (lastVal({ vals: c.ranks }) ?? 1e9));
  if (s.colorBy === "item") items.forEach(d => ctx.colorOf(d.name));
  const muted = d => ctx.hl.size && !ctx.hl.has(d.name.toLowerCase());
  const colOf = d => muted(d) ? theme.other : ctx.override(d.name) || ctx.colorOf(s.colorBy === "item" ? d.name : "__single");
  const lfs = fs * 0.86, rowH = Math.max(fs * 2.1, 24);
  // names at the ends, the date headings on top
  const inView = (d, j) => Number.isFinite(d.ranks[j]) && d.ranks[j] <= N;
  const nm = d => fit(d.name, W * 0.22, lfs, 600, font);
  const lw = s.endLabels === "both" ? (d3.max(items.filter(d => inView(d, 0)), d => measure(nm(d), lfs, 600, font)) || 0) + 12 : 8;
  const rw = (d3.max(items.filter(d => inView(d, series.length - 1)), d => measure(nm(d), lfs, 600, font)) || 0) + 12;
  const years = series.every(v => /^\d{4}$/.test(v)) ? series.map(Number) : null;
  const gaps = years ? years.slice(1).map((v, i) => v - years[i]) : [];
  const byTime = years && s.spacing === "time";
  const note = years && gaps.some(g => g !== gaps[0]) && !byTime ? "The dates are evenly spaced, though the years between them are not." : "";
  const m = { top: fs * 1.8, right: rw, bottom: note ? lfs * 2.2 : 8, left: lw };
  const H = ctx.fixedH || N * rowH + m.top + m.bottom + rowH * 0.6;
  ctx.size(H);
  const x = byTime ? d3.scaleLinear(d3.extent(years), [m.left, W - m.right]) : d3.scalePoint(series, [m.left, W - m.right]);
  const xAt = j => byTime ? x(years[j]) : x(series[j]);
  const y = d3.scaleLinear([0.5, N + 0.5], [m.top, H - m.bottom - rowH * 0.6]);
  const step = series.length > 1 ? Math.abs(xAt(1) - xAt(0)) : W;
  const r = Math.max(3, Math.min((y(2) - y(1)) * 0.42, step * 0.32, fs * 0.95));
  const numbers = s.marks === "numbers" || (s.marks === "auto" && r >= fs * 0.55);
  // the dates: headings that never touch (the first and last always), and a faint rule under each
  const hw = v => measure(v, fs * 0.9, 700, font) + 10, named = new Set([0, series.length - 1]);
  let lastX = xAt(0) + hw(series[0]) / 2;
  for (let j = 1; j < series.length - 1; j++) if (xAt(j) - hw(series[j]) / 2 > lastX && xAt(j) + hw(series[j]) / 2 < xAt(series.length - 1) - hw(series[series.length - 1]) / 2) { named.add(j); lastX = xAt(j) + hw(series[j]) / 2; }
  const cols = layer(svg, "axis").lower().selectAll("g.col").data(series, v => v).join(e => { const g = e.append("g").attr("class", "col"); g.append("line"); g.append("text"); return g; }, u => u, x_ => x_.remove());
  cols.select("line").attr("stroke", theme.grid).attr("y1", m.top - 4).attr("y2", H - m.bottom).transition(t).attr("x1", (v, j) => xAt(j)).attr("x2", (v, j) => xAt(j));
  cols.select("text").attr("data-part", v => `tick|x|${v}`).attr("text-anchor", "middle").attr("y", fs).attr("font-size", fs * 0.9).attr("font-weight", 700).attr("fill", theme.ink2)
    .transition(t).attr("x", (v, j) => xAt(j)).text((v, j) => named.has(j) ? v : "");
  layer(svg, "snote", "text").attr("x", 0).attr("y", H - 4).attr("font-size", lfs * 0.92).attr("fill", theme.muted).text(note);
  // lines slide off the bottom when a name leaves the top: they are clipped just under the last rank
  ctx.clip(layer(svg, "marks"), [0, m.top - r - 4, W, y(N + 0.5) - m.top + r + 4]);
  const line = d3.line().defined(p => Number.isFinite(p[1])).x(p => p[0]).y(p => y(p[1])).curve(s.curve === "straight" ? d3.curveLinear : d3.curveBumpX);
  const ptsOf = d => d.ranks.map((rk, j) => [xAt(j), rk]);
  const order = [...items].sort((a, c) => muted(c) - muted(a));
  const g = layer(svg, "marks").selectAll("g.bl").data(order, d => d.name).join(
    e => { const n = e.append("g").attr("class", "bl").attr("opacity", 0); n.append("path").attr("class", "hit"); n.append("path").attr("class", "ln"); return n; },
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  g.order().call(ctx.hover, d => ({ title: d.name, rows: series.map((v, j) => ({ name: v, value: Number.isFinite(d.ranks[j]) ? `#${d.ranks[j]}` + (s.rankBy !== "given" ? `  (${ctx.fmt(d.vals[j])})` : "") : "–" })), color: colOf(d) }))
    .on("pointerenter.bump", function (ev, d) { g.attr("opacity", q => q === d ? 1 : 0.18); d3.select(this).raise(); })
    .on("pointerleave.bump", () => g.attr("opacity", d => muted(d) ? 0.55 : 1))
    .transition(t).attr("opacity", d => muted(d) ? 0.55 : 1);
  g.select("path.hit").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", Math.max(14, r * 2)).attr("d", d => line(ptsOf(d)));
  // woven ribbons: a band in the background colour under each line leaves a gap where a later line crosses over
  const rib = s.ribbons ? Math.max(+s.lineWidth, Math.min(r * 1.5, (y(2) - y(1)) * 0.55)) : 0;
  g.selectAll("path.casing").data(d => rib ? [d] : []).join(e => e.insert("path", "path.ln").attr("class", "casing"), u => u, x_ => x_.remove())
    .attr("fill", "none").attr("stroke", s.transparent ? theme.bg : theme.surface).attr("stroke-linecap", "round").attr("stroke-width", rib + 5).attr("d", d => line(ptsOf(d)));
  g.select("path.ln").attr("data-ck", d => s.colorBy === "item" ? d.name : "__single").attr("data-ck2", d => s.colorBy === "item" ? null : d.name)
    .attr("data-part", d => `bump|${d.name}`).attr("data-move", "none").attr("fill", "none").attr("stroke-linecap", "round")
    .transition(t).attr("stroke", colOf).attr("stroke-width", d => rib ? (muted(d) ? rib * 0.6 : rib) : muted(d) ? Math.max(1, s.lineWidth * 0.6) : +s.lineWidth).attr("d", d => line(ptsOf(d)));
  g.each(function (d) {
    const pts = s.marks === "none" ? [] : ptsOf(d).map((p, j) => ({ p, j })).filter(q => Number.isFinite(q.p[1]));
    const c = d3.select(this).selectAll("g.mk").data(pts, q => q.j).join(e => { const n = e.append("g").attr("class", "mk"); n.append("circle"); n.append("text"); return n; }, u => u, x_ => x_.remove());
    c.transition(t).attr("transform", q => `translate(${q.p[0]},${y(q.p[1])})`);
    c.select("circle").attr("data-ck", s.colorBy === "item" ? d.name : "__single").attr("r", numbers ? r : Math.max(2.5, s.lineWidth * 1.1))
      .attr("fill", colOf(d)).attr("stroke", theme.surface).attr("stroke-width", 1.2);
    c.select("text").attr("text-anchor", "middle").attr("dy", "0.35em").attr("font-size", Math.min(fs * 0.8, r * 1.05)).attr("font-weight", 700)
      .attr("fill", contrastInk(colOf(d))).attr("pointer-events", "none").text(q => numbers ? q.p[1] : "");
  });
  // names: beside the first and last dates (the rank is in the circle, or written when there are no circles)
  const ends = [];
  for (const d of items) {
    if (s.endLabels === "both" && inView(d, 0)) ends.push({ d, side: "l", y: y(d.ranks[0]) });
    if (inView(d, series.length - 1)) ends.push({ d, side: "r", y: y(d.ranks[series.length - 1]) });
  }
  const text = e => (numbers ? "" : `${e.d.ranks[e.side === "l" ? 0 : series.length - 1]}. `) + nm(e.d);
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(ends, e => e.side + "|" + e.d.name)
    .join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", e => `bump|${e.side}|${e.d.name}`).attr("text-anchor", e => e.side === "l" ? "end" : "start").attr("dy", "0.35em").attr("font-size", lfs).attr("font-weight", 600)
    .attr("fill", e => muted(e.d) ? theme.muted : theme.ink)
    .transition(t).attr("opacity", 1).attr("x", e => e.side === "l" ? xAt(0) - r - 6 : xAt(series.length - 1) + r + 6).attr("y", e => e.y).text(text);
  // signature: the biggest climb (and drop) from the first date a name is ranked to its last
  const sg = sigLayer(svg, "bumpsig"), glow = sigLayer(svg, "bumpglow"), halo = s.transparent ? "none" : theme.bg;
  glow.lower(); layer(svg, "axis").lower(); ctx.clip(glow, [0, m.top - r - 4, W, y(N + 0.5) - m.top + r + 4]);
  if (!s.bumpStory || s.bumpStory === "none") return;
  const firstJ = d => d.ranks.findIndex(Number.isFinite), lastJ = d => d.ranks.length - 1 - [...d.ranks].reverse().findIndex(Number.isFinite);
  const moved = d => d.ranks[firstJ(d)] - d.ranks[lastJ(d)];
  const cands = items.filter(d => !muted(d) && firstJ(d) !== lastJ(d) && inView(d, lastJ(d)));
  const picks = [[d3.greatest(cands.filter(d => moved(d) > 0), moved), "Biggest climb"]];
  if (s.bumpStory === "both") picks.push([d3.least(cands.filter(d => moved(d) < 0), moved), "Biggest drop"]);
  for (const [d, word] of picks) {
    if (!d) continue;
    const j0 = firstJ(d), j1 = lastJ(d), jm = Math.round((j0 + j1) / 2), px = (xAt(j0) + xAt(j1)) / 2;
    // the spot on the line halfway across: a date in the middle, or halfway between two
    const py = j1 - j0 > 1 && Number.isFinite(d.ranks[jm]) ? y(d.ranks[jm]) : y((d.ranks[j0] + d.ranks[j1]) / 2);
    const up = py > (m.top + y(N + 0.5)) / 2;
    glow.append("path").attr("d", line(ptsOf(d))).attr("fill", "none").attr("stroke", colOf(d)).attr("stroke-opacity", 0.25).attr("stroke-linecap", "round").attr("stroke-width", (rib || +s.lineWidth) + 10);
    storyMark(sg, j1 - j0 > 1 && Number.isFinite(d.ranks[jm]) ? xAt(jm) : px, py, `${word}: ${d.name}, #${d.ranks[j0]} to #${d.ranks[j1]}`, colOf(d), { up, len: 28, fs: lfs * 0.95, font, ink: colOf(d), halo, x0: m.left, x1: W - m.right });
  }
}

// ---- range chart --------------------------------------------------------------------------------------
TEMPLATES.range = {
  name: "Range chart",
  blurb: "A band from low to high over time, with a line through the middle",
  bindings: [
    { key: "x", label: "X axis (time)", type: "column", prefer: "date" },
    { key: "low", label: "Band: low", type: "column", prefer: "number" },
    { key: "high", label: "Band: high", type: "column", prefer: "number" },
    { key: "mid", label: "Line through the middle", type: "column", prefer: "number", optional: true },
    { key: "low2", label: "Outer band: low", type: "column", prefer: "number", optional: true, help: "A wider, paler band around the first: a full range, or a forecast's outer limits" },
    { key: "high2", label: "Outer band: high", type: "column", prefer: "number", optional: true },
  ],
  settings: [
    { section: "Bands", items: [
      { key: "bandOpacity", label: "Band strength", type: "range", min: 0.1, max: 0.8, step: 0.05, default: 0.32 },
      { key: "curve", label: "Edges", type: "select", default: "monotone", options: [["monotone", "Smooth"], ["linear", "Straight"], ["step", "Steps"]] },
      { key: "edgeLabels", label: "Name each edge at the end", type: "toggle", default: true },
      { key: "lineWidth", label: "Middle line width", type: "range", min: 1, max: 6, step: 0.5, default: 2.5 },
      { key: "yZero", label: "Value axis starts at zero", type: "toggle", default: true },
    ] },
    { section: "Signature", items: [
      { key: "bandLook", label: "The band", type: "select", default: "flat", options: [["flat", "One flat colour"], ["fade", "Strongest in the middle, fading to the edges"]],
        help: "Fading reads like a forecast: the middle is the likeliest, the edges less so." },
      { key: "widest", label: "Point out where the band is widest", type: "toggle", default: false },
    ] },
    AXES([{ key: "yTitle", label: "Value axis title", type: "text", default: "" }, ...RANGE("val", "Value axis")]),
    { section: "Free layout", items: FREE_ITEMS },
  ],
  render: renderRange,
  legend: () => [],
};
function renderRange(ctx) {
  const { s, svg, W, t, theme, font, fs, b, headers, rows } = ctx;
  const xt = columnType(rows.map(r => r[b.x]));
  const xOf = r => xt === "date" ? parseDate(r[b.x]) : xt === "year" || xt === "number" ? parseNum(r[b.x]) : str(r[b.x]);
  const keys = ["high2", "high", "mid", "low", "low2"].filter(k => b[k] != null);
  let pts = rows.map(r => ({ x: xOf(r), label: str(r[b.x]), v: Object.fromEntries(keys.map(k => [k, parseNum(r[b[k]])])) }))
    .filter(p => p.x != null && p.x !== "" && !(typeof p.x === "number" && isNaN(p.x)));
  if (xt !== "text") pts.sort((a, c) => a.x - c.x);
  if (pts.length < 2) return ctx.empty("A range chart needs an X column and at least two rows with a low and a high.");
  const col = ctx.override("__single") || ctx.colorOf("__single");
  const lfs = fs * 0.84;
  const lastP = pts[pts.length - 1];
  const edgeName = k => headers[b[k]];
  const edges = s.edgeLabels ? keys.filter(k => Number.isFinite(lastP.v[k])).map(k => ({ k, text: `${edgeName(k)} ${ctx.fmt(lastP.v[k])}`, v: lastP.v[k] })) : [];
  const rw = edges.length ? d3.max(edges, e => measure(e.text, lfs, 600, font)) + 12 : 10;
  const H = ctx.fixedH || Math.max(260, Math.min(520, W * 0.55));
  ctx.size(H);
  const vals = pts.flatMap(p => keys.map(k => p.v[k])).filter(Number.isFinite);
  let lo = d3.min(vals), hi = d3.max(vals);
  if (s.yZero) lo = Math.min(0, lo);
  const yTmp = axisScale(d3.scaleLinear(), lo, hi, s, "val"), ytk = ticksOf(yTmp, 5);
  const tickW = s.axisLabels ? (d3.max(ytk, v => measure(ctx.fmt.axis(ytk)(v), fs * 0.86, 400, font)) || 0) + 10 : 6;
  const m = { top: s.yTitle ? fs * 1.6 : 10, right: rw, bottom: fs * 2 + 6, left: tickW };
  const y = axisScale(d3.scaleLinear().range([H - m.bottom, m.top]), lo, hi, s, "val");
  const x = xt === "date" ? d3.scaleTime(d3.extent(pts, p => p.x), [m.left, W - m.right]) : xt === "text" ? d3.scalePoint(pts.map(p => p.x), [m.left, W - m.right]) : d3.scaleLinear(d3.extent(pts, p => p.x), [m.left, W - m.right]);
  drawValueAxis(ctx, y, "y", m.left, W - m.right, !!s.axisLabels);
  ctx.axisHit("val", 0, m.top - 6, Math.max(m.left, 28), H - m.top - m.bottom + 12, "Value axis", y);
  layer(svg, "ytitle", "text").attr("x", 0).attr("y", fs * 0.9).attr("fill", theme.ink2).attr("font-size", fs * 0.86).attr("font-weight", 600).text(s.yTitle ? "↑ " + s.yTitle : "");
  // the x axis: dates, years or names, as many as fit
  const xticks = xt === "text" ? pts.filter((p, i, a) => i % Math.max(1, Math.ceil(a.length / Math.max(2, Math.floor(W / 80)))) === 0).map(p => p.x) : x.ticks(Math.max(2, Math.floor(W / 90)));
  const xf = xt === "date" ? x.tickFormat() : xt === "year" ? d3.format("d") : xt === "text" ? v => v : ctx.fmt.axis(xticks);
  layer(svg, "xaxis").selectAll("text").data(xticks, v => +v || v).join("text").attr("data-part", v => `tick|x|${+v || v}`).attr("fill", theme.muted).attr("font-size", fs * 0.86)
    .attr("text-anchor", "middle").attr("opacity", s.axisLabels ? 1 : 0).attr("y", H - m.bottom + fs + 4).transition(t).attr("x", v => x(v)).text(xf);
  const cv = { monotone: d3.curveMonotoneX, linear: d3.curveLinear, step: d3.curveStepAfter }[s.curve] || d3.curveMonotoneX;
  const band = (a, z) => d3.area().defined(p => Number.isFinite(p.v[a]) && Number.isFinite(p.v[z])).x(p => x(p.x)).y0(p => y(p.v[a])).y1(p => y(p.v[z])).curve(cv)(pts);
  // bands need a little more strength to read on a dark background
  const op = +s.bandOpacity * (s.theme === "light" ? 1 : 1.5);
  const bands = [...(b.low2 != null && b.high2 != null ? [{ key: "outer", d: band("low2", "high2"), op: op * 0.45 }] : []), { key: "inner", d: band("low", "high"), op }];
  if (s.bandLook === "fade") {
    // nested bands from the middle out: where they pile up (the middle) the colour is strongest
    const n = 9, a = 1 - Math.pow(1 - Math.min(0.9, op * 2.2), 1 / n), ctr = p => b.mid != null && Number.isFinite(p.v.mid) ? p.v.mid : (p.v.low + p.v.high) / 2;
    const fz = f => d3.area().defined(p => Number.isFinite(p.v.low) && Number.isFinite(p.v.high)).x(p => x(p.x)).y0(p => y(ctr(p) - f * (ctr(p) - p.v.low))).y1(p => y(ctr(p) + f * (p.v.high - ctr(p)))).curve(cv)(pts);
    bands.splice(bands.length - 1, 1, ...d3.range(1, n + 1).map(i => ({ key: "f" + i, d: fz(i / n), op: a })));
  }
  const mk = layer(svg, "marks");
  mk.selectAll("path.band").data(bands, d => d.key).join(e => e.append("path").attr("class", "band"), u => u, x_ => x_.remove())
    .attr("data-ck", "__single").attr("data-part", d => `band|${d.key}`).attr("data-move", "none")
    .transition(t).attr("d", d => d.d).attr("fill", col).attr("fill-opacity", d => d.op);
  const midD = b.mid != null ? [d3.line().defined(p => Number.isFinite(p.v.mid)).x(p => x(p.x)).y(p => y(p.v.mid)).curve(cv)(pts)] : [];
  mk.selectAll("path.mid").data(midD).join("path").attr("class", "mid").attr("data-ck", "__single").attr("fill", "none").attr("stroke", col).attr("stroke-width", +s.lineWidth)
    .transition(t).attr("d", d => d);
  orderKids(mk.node(), ["band", "mid"]);
  // each edge named at the right end, pushed apart so they never overlap
  const el = spread(edges.map(e => ({ ...e, y: y(e.v), y0: y(e.v) })), () => lfs * 1.25, m.top, H - m.bottom);
  layer(svg, "labels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(el, e => e.k)
    .join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove())
    .attr("data-lk", e => `range|${e.k}`).attr("x", W - m.right + 6).attr("dy", "0.35em").attr("font-size", lfs)
    .attr("font-weight", e => e.k === "mid" ? 700 : 600).attr("fill", e => e.k === "mid" ? theme.ink : theme.ink2)
    .transition(t).attr("opacity", 1).attr("y", e => e.y).text(e => e.text);
  // signature: where the band is widest, with the gap written out
  const sg = sigLayer(svg, "rangesig");
  const wide = s.widest ? d3.greatest(pts.filter(p => Number.isFinite(p.v.low) && Number.isFinite(p.v.high)), p => p.v.high - p.v.low) : null;
  if (wide) {
    const wx = x(wide.x), y0 = y(wide.v.high), y1 = y(wide.v.low), ink = theme.ink2, halo = s.transparent ? "none" : theme.bg;
    sg.append("path").attr("d", `M${wx - 5},${y0}H${wx + 5}M${wx},${y0}V${y1}M${wx - 5},${y1}H${wx + 5}`).attr("stroke", ink).attr("stroke-width", 1.6).attr("fill", "none");
    const words = `Widest: ${ctx.fmt(wide.v.low)} to ${ctx.fmt(wide.v.high)} (${wide.label})`, tw = measure(words, lfs, 650, font);
    sg.append("text").attr("x", clampV(wx, m.left + tw / 2, W - m.right - tw / 2)).attr("y", Math.max(m.top + lfs, y0 - 8)).attr("text-anchor", "middle").attr("font-size", lfs).attr("font-weight", 650)
      .attr("fill", theme.ink).attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 4).attr("paint-order", "stroke").attr("stroke-linejoin", "round").text(words);
  }
  // hover anywhere: a rule at the nearest date and every value there
  const rule = layer(svg, "rule", "line").attr("stroke", theme.axis).attr("y1", m.top).attr("y2", H - m.bottom).attr("opacity", 0).attr("pointer-events", "none");
  layer(svg, "overlay", "rect").attr("x", m.left).attr("y", m.top).attr("width", Math.max(0, W - m.left - m.right)).attr("height", Math.max(0, H - m.top - m.bottom)).attr("fill", "transparent")
    .on("pointermove", ev => {
      if (!s.tooltips) return;
      const [mx] = d3.pointer(ev, svg.node());
      const p = d3.least(pts, q => Math.abs(x(q.x) - mx));
      rule.attr("x1", x(p.x)).attr("x2", x(p.x)).attr("opacity", 1);
      ctx.tip.show(ev, { title: p.label, rows: keys.map(k => ({ name: edgeName(k), value: ctx.fmt(p.v[k]), strong: k === "mid" })), color: col });
    }).on("pointerleave", () => { ctx.tip.hide(); rule.attr("opacity", 0); });
}

// ---- maps: India and the world ------------------------------------------------------------------------
// Shapes come from geo/india-states.js (window.FL_GEO.india) and geo/world-countries.js (window.FL_GEO.world), loaded
// only by pages that may draw a map. o: the place's words (one, noun), its column, and the map's own settings
function mapTemplate(o) {
  return {
    name: o.name, blurb: o.blurb, credit: o.credit,
    bindings: [
      { key: "label", label: o.column, type: "column", prefer: "text", help: o.columnHelp },
      { key: "value", label: "Value", type: "column", prefer: "number", allowText: true, help: `Numbers shade the ${o.noun}; text gives each category a colour` },
      { key: "filter", label: "Filter / time", type: "column", prefer: "any", optional: true, help: "Adds buttons to switch between years or groups" },
    ],
    settings: [
      { section: "Map", items: [
        ...SCALE_ITEMS(o.noun), ...o.items,
        { key: "legendTitle", label: "Legend title", type: "text", default: "", placeholder: "Column name" },
        { key: "noData", label: o.noData, type: "text", default: "No data" },
      ] },
      { section: "Signature", items: [
        { key: "spikes", label: "Spikes", type: "select", default: "none", options: [["none", "None"], ["over", "Spikes over the colours"], ["only", "Spikes on a plain map"]],
          help: `A peak rising from each ${o.one}, as tall as its value: heights compare amounts more exactly than shades. Numbers only.` },
      ] },
    ],
    render: o.render,
    // categories use the regular legend above the chart; number scales draw their own legend on the map
    legend: ctx => mapCategories(ctx).map(c => ({ name: c, color: ctx.colorOf(c) })),
  };
}
TEMPLATES.map = mapTemplate({ name: "India map", blurb: "Colour states by a number or a category", one: "state", noun: "states", render: renderMap,
  credit: "Map: © OpenStreetMap contributors (ODbL); boundaries simplified, not an official map of India.",
  column: "State or UT", columnHelp: "Names (Tamil Nadu, J&K, Orissa...) or codes (TN, IN-TN)", noData: "Label for missing states", items: [
    { key: "mapLabels", label: "Labels on states", type: "select", default: "values", options: [["values", "Values"], ["codes", "State codes"], ["both", "Codes and values"], ["none", "None"]], help: "Small states get no label; hover shows everything." },
    { key: "smallMarkers", label: "Dots for small territories", type: "toggle", default: true, help: "Delhi, Chandigarh, Goa, Puducherry, Lakshadweep, DNH & DD" }] });
TEMPLATES.world = mapTemplate({ name: "World map", blurb: "Colour countries by a number or a category", one: "country", noun: "countries", render: renderWorld,
  credit: "Map: Natural Earth (public domain), simplified; borders as they are on the ground.",
  column: "Country", columnHelp: "Names (Germany, Côte d'Ivoire, Korea, Rep.) or codes (DE, DEU)", noData: "Label for countries without data", items: [
    { key: "area", label: "Area shown", type: "select", default: "world", options: [["world", "The whole world"], ["data", "Zoom to the countries with data"]] },
    { key: "mapLabels", label: "Labels on countries", type: "select", default: "none", options: [["none", "None (hover shows them)"], ["values", "Values, where they fit"], ["codes", "Country codes, where they fit"], ["both", "Codes and values, where they fit"]],
      help: "Highlighted countries are always named, with a line when they are small." },
    { key: "smallMarkers", label: "Dots for small countries with data", type: "toggle", default: true, help: "Singapore, Bahrain, Malta and others too small to see at this scale" }] });

// colour-scale settings shared by the maps and the heatmap ("states", "countries", "cells" per step)
function SCALE_ITEMS(noun, numbersOnly) {
  return [
      { key: "colorMode", label: "Colours", type: "select", default: "auto", options: [["auto", "Automatic"], ["sequential", "Light to dark (one hue)"], ["diverging", "Two hues around a midpoint"], ...(numbersOnly ? [] : [["categories", "Categories"]])] },
      { key: "hue", label: "Colour scale", type: "select", default: "blue", show: s => s.colorMode !== "categories" && s.colorMode !== "diverging", options: [
        ["blue", "Blue"], ["navy", "Navy"], ["teal", "Teal"], ["green", "Green"], ["olive", "Olive"], ["orange", "Orange"], ["red", "Red"],
        ["pink", "Pink"], ["purple", "Purple"], ["brown", "Brown"], ["grey", "Grey"],
        ["ylorrd", "Yellow \u2192 orange \u2192 red"], ["ylgnbu", "Yellow \u2192 green \u2192 blue"], ["ylgn", "Yellow \u2192 green"], ["bupu", "Blue \u2192 purple"],
        ["orrd", "Orange \u2192 red"], ["purd", "Purple \u2192 red"], ["viridis", "Viridis (colour-blind safe)"], ["cividis", "Cividis (colour-blind safe)"],
        ["magma", "Magma"], ["plasma", "Plasma"], ["warm", "Warm"], ["cool", "Cool"], ["custom", "Custom colours"]] },
      { key: "divScheme", label: "Colour scale", type: "select", default: "redblue", show: s => s.colorMode === "diverging", options: [
        ["redblue", "Red \u2194 blue"], ["rdbu", "Red \u2194 blue (ColorBrewer)"], ["brbg", "Brown \u2194 teal"], ["prgn", "Purple \u2194 green"],
        ["piyg", "Pink \u2194 green"], ["puor", "Orange \u2194 purple"], ["rdylbu", "Red \u2194 yellow \u2194 blue"], ["custom", "Custom colours"]] },
      { key: "lowColor", label: "Low end", type: "color", default: "#d9e8fb", show: s => s.colorMode !== "categories" && (s.colorMode === "diverging" ? s.divScheme === "custom" : s.hue === "custom") },
      { key: "midColor", label: "Middle", type: "color", default: "#f0efec", show: s => s.colorMode === "diverging" && s.divScheme === "custom" },
      { key: "highColor", label: "High end", type: "color", default: "#0d366b", show: s => s.colorMode !== "categories" && (s.colorMode === "diverging" ? s.divScheme === "custom" : s.hue === "custom") },
      { key: "reverse", label: "Reverse the colours", type: "toggle", default: false, show: s => s.colorMode !== "categories" },
      { key: "steps", label: "Colour steps", type: "select", default: "5", show: s => s.colorMode !== "categories",
        options: [["0", "Smooth"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["7", "7"], ["8", "8"], ["9", "9"], ["10", "10"],
          ["interval", "From … to …, every … (set the resolution)"], ["custom", "My own boundaries"]],
        help: "Or double-click the legend on the map to set from, to and every." },
      { key: "scaleMin", label: "Steps start at (from)", type: "text", default: "", placeholder: "Automatic", show: s => s.colorMode !== "categories" && s.steps === "interval" },
      { key: "scaleMax", label: "Steps end at (to)", type: "text", default: "", placeholder: "Automatic", show: s => s.colorMode !== "categories" && s.steps === "interval" },
      { key: "stepMethod", label: "Step boundaries", type: "select", default: "nice", options: [["nice", "Round numbers"], ["equal", "Equal intervals"], ["quantile", `Same number of ${noun} per step`]], show: s => s.colorMode !== "categories" && /^\d+$/.test(String(s.steps)) && s.steps !== "0" },
      { key: "stepEvery", label: "Every (size of each step)", type: "text", default: "", placeholder: "e.g. 100", show: s => s.colorMode !== "categories" && s.steps === "interval",
        help: "From 0 to 1000 every 100 makes ten steps: 0\u2013100, 100\u2013200 \u2026 900\u20131000. Leave from or to empty to round out from the data." },
      { key: "breaks", label: "Boundaries between steps", type: "text", default: "", placeholder: "e.g. 1; 5; 10; 20", show: s => s.colorMode !== "categories" && s.steps === "custom",
        help: "Starts from the automatic boundaries. Separate numbers with semicolons, spaces or \u201c, \u201d (three boundaries make four steps), or write a run: \u201c0 to 1000 every 100\u201d. Mix both: \u201c10; 20; 50 to 500 every 50\u201d." },
      { key: "scaleMin", label: "Scale minimum", type: "text", default: "", placeholder: "Automatic", show: s => s.colorMode !== "categories" && s.steps !== "interval" },
      { key: "scaleMax", label: "Scale maximum", type: "text", default: "", placeholder: "Automatic",  show: s => s.colorMode !== "categories" && s.steps !== "interval",
        help: "Fix where the colours start and end (values beyond them take the end colours), so maps of different data or years compare." },
      { key: "zeroStart", label: "Scale starts at zero", type: "toggle", default: true, show: s => s.colorMode !== "categories" && s.colorMode !== "diverging" && !String(s.scaleMin || "").trim() },
      { key: "midpoint", label: "Midpoint", type: "text", default: "0", show: s => s.colorMode === "diverging" },
  ];
}

const MAP_SMALL = new Set(["IN-CH", "IN-DL", "IN-GA", "IN-PY", "IN-DH", "IN-LD"]);
const MAP_MARKER_ONLY = new Set(["IN-LD"]);   // its outline in the source is a sea area, so it is shown as a dot
const MAP_ALIAS = {
  orissa: "IN-OD", uttaranchal: "IN-UT", pondicherry: "IN-PY", nctofdelhi: "IN-DL", delhinct: "IN-DL",
  nationalcapitalterritoryofdelhi: "IN-DL", newdelhi: "IN-DL", jk: "IN-JK", jandk: "IN-JK", jammuandkashmirut: "IN-JK",
  andamanandnicobar: "IN-AN", andaman: "IN-AN", anislands: "IN-AN", dadraandnagarhaveli: "IN-DH", damananddiu: "IN-DH",
  dnhanddd: "IN-DH", dnhdd: "IN-DH", dadraandnagarhavelianddamananddiu: "IN-DH", telengana: "IN-TG", chattisgarh: "IN-CT",
  chhatisgarh: "IN-CT", tamilnadu: "IN-TN", westbengal: "IN-WB", pudducherry: "IN-PY", hp: "IN-HP", up: "IN-UP",
  mp: "IN-MP", ap: "IN-AP", ka: "IN-KA",
};
const NOT_A_STATE = /^(india|allindia|total|grandtotal|others?|unallocated)$/;
// a lookup from any reasonable spelling (name, ISO code, short code, common old names) to the ISO code
function stateIndex(geo) {
  if (geo._index) return geo._index;
  const norm = v => String(v).toLowerCase().replace(/&/g, " and ").replace(/[^a-z]/g, "");
  const m = new Map();
  for (const st of geo.states) {
    m.set(norm(st.name), st.code); m.set(norm(st.code), st.code); m.set(norm(st.code.slice(3)), st.code);
    m.set(norm(st.name.replace(/ Islands$/, "")), st.code);
  }
  for (const [k, v] of Object.entries(MAP_ALIAS)) if (!m.has(k)) m.set(k, v);
  const fn = name => { const k = norm(name); return k && !NOT_A_STATE.test(k) ? m.get(k) || null : null; };
  fn.skip = name => NOT_A_STATE.test(norm(name));
  geo._index = fn;
  return fn;
}
// "1; 5; 10", "1 5 10", "1, 5, 10" or "1,5,10" -> [1, 5, 10]; "1,000" (thousands) stays one number
function parseBreaks(text) {
  const out = [];
  text = String(text || "").replace(/(-?[\d.,]+)\s*(?:to|-|\u2013)\s*(-?[\d.,]+)\s*(?:every|by|step)\s*([\d.,]+)|(-?[\d.]+):(-?[\d.]+):([\d.]+)/gi, (m, a, b, st, a2, b2, st2) => {
    const lo = numOrNull(a ?? a2), hi = numOrNull(b ?? b2), step = numOrNull(st ?? st2);
    if (lo == null || hi == null || !(step > 0) || hi < lo) return " ";
    for (let v = lo, k = 0; v <= hi + step * 1e-9 && k < 200; v += step, k++) out.push(+v.toPrecision(12));
    return " ";
  });
  for (const tok of text.split(/[;\s]+|,\s+/)) {
    if (!tok) continue;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(tok)) out.push(parseNum(tok));
    else for (const part of tok.split(",")) { const v = numOrNull(part); if (v != null) out.push(v); }
  }
  return [...new Set(out)].sort((a, c) => a - c);
}
function mapIsNumeric(ctx) { return columnType(ctx.allRows.map(r => r[ctx.b.value])) === "number"; }
function mapMode(ctx) {
  const s = ctx.s;
  if (s.colorMode !== "auto") return s.colorMode;
  if (!mapIsNumeric(ctx)) return "categories";
  const vals = ctx.allRows.map(r => parseNum(r[ctx.b.value])).filter(Number.isFinite);
  return d3.min(vals) < 0 && d3.max(vals) > 0 ? "diverging" : "sequential";
}
function mapCategories(ctx) {
  if (ctx.b.value == null || mapMode(ctx) !== "categories") return [];
  return [...new Set(ctx.allRows.map(r => str(r[ctx.b.value])).filter(Boolean))];
}
// one-hue ramps, picked per theme so the lightest step stays visible on the surface
const MAP_HUES = { blue: "#2a78d6", navy: "#23395d", teal: "#0f8b8d", green: "#1baf7a", olive: "#7c8a1c", orange: "#eb6834", red: "#e34948",
  pink: "#d55181", purple: "#6a5ad0", brown: "#8d5b2c", grey: "#8a8984" };
// multi-hue scales from d3-scale-chromatic; the near-white start is trimmed so the lightest step stays visible
const MAP_SCHEMES = { ylorrd: ["interpolateYlOrRd", 0.1], ylgnbu: ["interpolateYlGnBu", 0.1], ylgn: ["interpolateYlGn", 0.1], bupu: ["interpolateBuPu", 0.12],
  orrd: ["interpolateOrRd", 0.12], purd: ["interpolatePuRd", 0.12], viridis: ["interpolateViridis", 0], cividis: ["interpolateCividis", 0],
  magma: ["interpolateMagma", 0.15], plasma: ["interpolatePlasma", 0], warm: ["interpolateWarm", 0], cool: ["interpolateCool", 0] };
const MAP_DIVERGING = { rdbu: "interpolateRdBu", brbg: "interpolateBrBG", prgn: "interpolatePRGn", piyg: "interpolatePiYG", puor: "interpolatePuOr", rdylbu: "interpolateRdYlBu" };
const hexOr = (v, d) => (d3.color(v || "") ? v : d);
// a function 0..1 -> colour for the map's settings (sequential or diverging), honouring "reverse"
function mapScale(s, dark, diverging) {
  let f;
  if (diverging) {
    const sch = s.divScheme || "redblue";
    if (sch === "custom") {
      const lo = hexOr(s.lowColor, "#c7382f"), mid = hexOr(s.midColor, dark ? "#383835" : "#f0efec"), hi = hexOr(s.highColor, "#2a78d6");
      f = x => x < 0.5 ? d3.interpolateLab(lo, mid)(x * 2) : d3.interpolateLab(mid, hi)((x - 0.5) * 2);
    } else if (MAP_DIVERGING[sch] && d3[MAP_DIVERGING[sch]]) f = d3[MAP_DIVERGING[sch]];
    else {
      const neg = mapRamp("red", dark), pos = mapRamp("blue", dark), centre = dark ? "#383835" : "#f0efec";
      f = x => x < 0.5 ? d3.interpolateLab(neg[1], centre)(x * 2) : d3.interpolateLab(centre, pos[1])((x - 0.5) * 2);
    }
  } else if (s.hue === "custom") f = d3.interpolateLab(hexOr(s.lowColor, "#d9e8fb"), hexOr(s.highColor, "#0d366b"));
  else if (MAP_SCHEMES[s.hue] && d3[MAP_SCHEMES[s.hue][0]]) { const [fn, t0] = MAP_SCHEMES[s.hue]; f = x => d3[fn](t0 + (1 - t0) * x); }
  else { const r = mapRamp(s.hue, dark); f = d3.interpolateLab(r[0], r[1]); }
  return s.reverse ? x => f(1 - x) : f;
}
function mapRamp(hue, dark) {
  const mid = MAP_HUES[hue] || MAP_HUES.blue;
  return dark ? [d3.interpolateLab("#1f1f1e", mid)(0.35), d3.interpolateLab(mid, "#ffffff")(0.55)]
    : [d3.interpolateLab("#ffffff", mid)(0.16), d3.interpolateLab(mid, "#000000")(0.5)];
}

// colours for numbers (sequential or diverging, smooth or in steps) or categories, and the legend that explains them.
// all: every number across all filter values, so switching the filter never re-scales the colours
function valueScale(ctx, all, mode, noFill) {
  const { s } = ctx, dark = s.theme !== "light";
  let color = () => noFill, legend = null;
  if (mode === "categories") {
    color = v => str(v) ? ctx.colorOf(str(v)) : noFill;
  } else {
    let lo = d3.min(all), hi = d3.max(all);
    if (mode === "sequential" && s.zeroStart && lo > 0) lo = 0;
    const fixLo = numOrNull(s.scaleMin), fixHi = numOrNull(s.scaleMax);
    const custom = s.steps === "custom" ? parseBreaks(s.breaks) : [];
    const interval = s.steps === "interval";
    const nSteps = s.steps === "custom" || interval ? 5 : +s.steps;
    let ramp, mid = 0;
    ramp = mapScale(s, dark, mode === "diverging");
    if (mode === "diverging") {
      mid = numOrNull(s.midpoint) ?? 0;
      const span = Math.max(Math.abs(hi - mid), Math.abs(mid - lo)) || 1;
      lo = mid - span; hi = mid + span;
    }
    if (fixLo != null) lo = fixLo;
    if (fixHi != null) hi = fixHi;
    if (lo >= hi) hi = lo + (Math.abs(lo) || 1);
    // a fixed interval rounds open ends out to whole intervals: every 100 over 37..912 -> 0..1000
    const every = interval ? numOrNull(s.stepEvery) : null;
    // (counted from the minimum, so every step is a whole interval: from 100 every 150 -> 100, 250, 400...)
    if (every > 0) { if (fixLo == null) lo = Math.floor(lo / every) * every; if (fixHi == null) hi = lo + Math.ceil((hi - lo) / every - 1e-9) * every; }
    ctx.inst.mapDomain = [lo, hi];
    let breaks = null;
    const auto = () => {
      let breaks;
      if (s.stepMethod === "quantile") breaks = d3.range(1, nSteps).map(i => d3.quantileSorted([...all].sort((a, c) => a - c), i / nSteps));
      else if (s.stepMethod === "equal") breaks = d3.range(1, nSteps).map(i => lo + (hi - lo) * i / nSteps);
      else {
        // round-number boundaries: at most nSteps - 1 of them inside the data range
        const inner = n => d3.ticks(lo, hi, n).filter(v => v > lo && v < hi);
        breaks = inner(nSteps);
        if (breaks.length > nSteps - 1) breaks = inner(nSteps - 1);
        if (breaks.length > nSteps - 1) breaks = breaks.filter((v, i) => i % 2 === 1);
      }
      return [...new Set(breaks.map(v => +v.toPrecision(12)))];
    };
    if (nSteps > 0) { breaks = auto(); ctx.inst.mapBreaks = breaks; }
    if (custom.length) breaks = custom;
    if (every > 0) {
      const b = [];
      for (let v = lo + every; v < hi - every * 1e-9 && b.length < 24; v += every) b.push(+v.toPrecision(12));
      if (b.length) breaks = b;
    }
    // the outer steps name the scale's ends when they are fixed (or set by an interval), otherwise "under / and over"
    const closedLo = fixLo != null || every > 0, closedHi = fixHi != null || every > 0;
    if (breaks) {
      const n = breaks.length + 1;
      const cols = d3.range(n).map(i => ramp(n === 1 ? 0.5 : (mode === "diverging" ? i / (n - 1) : 0.08 + 0.92 * i / (n - 1))));
      const q = d3.scaleThreshold(breaks, cols);
      color = v => Number.isFinite(parseNum(v)) ? q(parseNum(v)) : noFill;
      const bf = makeFormat({ ...s, prefix: "", suffix: "" }, breaks.concat([lo, hi]));
      legend = { kind: "steps", items: cols.map((c, i) => ({ color: c,
        text: n === 1 ? `${bf(lo)} to ${bf(hi)}`
          : i === 0 ? (closedLo ? `${bf(lo)} to ${bf(breaks[0])}` : `Under ${bf(breaks[0])}`)
          : i === n - 1 ? (closedHi ? `${bf(breaks[n - 2])} to ${bf(hi)}` : `${bf(breaks[n - 2])} and over`)
          : `${bf(breaks[i - 1])} to ${bf(breaks[i])}` })) };
    } else {
      // a diverging scale keeps its midpoint in the middle colour even when the ends are fixed unevenly
      const sc = mode === "diverging" && lo < mid && mid < hi ? d3.scaleLinear([lo, mid, hi], [0, 0.5, 1]).clamp(true) : d3.scaleLinear([lo, hi], [0, 1]).clamp(true);
      color = v => Number.isFinite(parseNum(v)) ? ramp(sc(parseNum(v))) : noFill;
      legend = { kind: "smooth", lo, hi, mid: mode === "diverging" ? mid : null, ramp };
    }
  }
  return { color, legend };
}

// the legend of a number scale (steps or a smooth bar), drawn into lgd at its origin; double-click sets the steps
function drawScaleLegend(ctx, lgd, legend, o) {
  const { s, theme, fs, font } = ctx, lfs = fs * 0.82, rowH = lfs * 1.55, lw = o.width, fmt = ctx.fmt;
  // double-click the legend: from, to and every for the colour steps
  if (legend.kind === "steps" || legend.kind === "ramp" || legend.ramp) {
    ctx.axisHit("map", null, null, null, null, "Colour steps", d3.scaleLinear(ctx.inst.mapDomain || [0, 1]),
      { Min: "scaleMin", Max: "scaleMax", Step: "stepEvery", set: { steps: "interval" }, unset: { steps: "5" } });
    lgd.style("cursor", "pointer").on("dblclick", ev => { ev.preventDefault(); ev.stopPropagation(); ctx.openRange("map", ev); });
    lgd.selectAll("title").data([0]).join("title").text("Double-click to set where the colour steps start, end, and how big each step is");
  }
  lgd.append("text").attr("y", lfs).attr("font-size", lfs).attr("font-weight", 700).attr("fill", theme.ink)
    .text(fit(o.title, lw, lfs, 700, font));
  let y = rowH + 2;
  if (legend.kind === "steps") {
    for (const it of [...legend.items].reverse()) {
      lgd.append("rect").attr("y", y).attr("width", 14).attr("height", 14).attr("rx", 3).attr("fill", it.color);
      lgd.append("text").attr("x", 22).attr("y", y + 11).attr("font-size", lfs).attr("fill", theme.ink2).text(it.text);
      y += rowH;
    }
  } else {
    const gid = `mapgrad-${ctx.inst.hid || (ctx.inst.hid = Math.random().toString(36).slice(2, 8))}`;
    const grad = lgd.append("defs").append("linearGradient").attr("id", gid);
    d3.range(0, 1.0001, 0.1).forEach(x => grad.append("stop").attr("offset", x).attr("stop-color", legend.ramp(x)));
    const bw = Math.min(lw, 180);
    lgd.append("rect").attr("y", y).attr("width", bw).attr("height", 10).attr("rx", 2).attr("fill", `url(#${gid})`);
    const ticks = legend.mid != null ? [legend.lo, legend.mid, legend.hi] : [legend.lo, legend.hi];
    ticks.forEach((v, i) => lgd.append("text").attr("x", (v - legend.lo) / (legend.hi - legend.lo) * bw).attr("y", y + 10 + lfs * 1.15)
      .attr("text-anchor", i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle").attr("font-size", lfs * 0.92).attr("fill", theme.ink2).text(fmt(v)));
    y += rowH * 2;
  }
  if (o.missing) {
    lgd.append("rect").attr("y", y).attr("width", 14).attr("height", 14).attr("rx", 3).attr("fill", o.noFill).attr("stroke", theme.grid);
    lgd.append("text").attr("x", 22).attr("y", y + 11).attr("font-size", lfs).attr("fill", theme.muted).text(o.noDataText || s.noData);
  }
}
// its height, to make room for it
const scaleLegendH = (legend, missing, fs) => !legend ? 0 : ((legend.kind === "steps" ? legend.items.length : 2) + (missing ? 1 : 0) + 1) * fs * 0.82 * 1.55 + 6;

// spikes on a map: a thin peak at each place, as tall as its value, drawn north to south so the nearer ones overlap
// the farther; a reference spike in the top-left corner gives the height a number
function drawSpikes(ctx, items, at, val, col, muted, maxH) {
  const g = sigLayer(ctx.svg, "spikes"), { theme, fs, font } = ctx;
  const list = items.filter(d => Number.isFinite(val(d)) && val(d) > 0), vmax = d3.max(list, val);
  if (!vmax) return g;
  const bw = clampV(maxH / 16, 4, 10), sp = (x, y, h) => `M${x - bw / 2},${y}L${x},${y - h}L${x + bw / 2},${y}`;
  for (const d of list.sort((a, c) => at(a)[1] - at(c)[1])) {
    const [x, y] = at(d), c = col(d), dim = muted(d);
    g.append("path").attr("d", sp(x, y, maxH * val(d) / vmax)).attr("fill", c).attr("fill-opacity", dim ? 0.15 : 0.45).attr("stroke", c).attr("stroke-opacity", dim ? 0.3 : 1).attr("stroke-width", 1.1).attr("stroke-linejoin", "round");
  }
  const kh = maxH / 2, kx = 14, ky = kh + fs * 0.6 + 6, kc = col(list[0]);
  g.append("path").attr("d", sp(kx, ky, kh)).attr("fill", kc).attr("fill-opacity", 0.45).attr("stroke", kc).attr("stroke-width", 1.1);
  g.append("text").attr("x", kx + bw).attr("y", ky - kh + fs * 0.35).attr("font-size", fs * 0.8).attr("font-family", font).attr("font-weight", 600).attr("fill", theme.ink2)
    .text(`This tall: ${ctx.fmt(vmax / 2)}`);
  return g;
}
// each place's value (the first row naming it) in the rows shown and across every filter value; the colours come from
// every value, so switching the filter never re-scales them; places shown ranked by value. { error } when it can't draw
function mapValues(ctx, index, keyOf, noMatch) {
  const { s, b } = ctx;
  const read = rr => { const m = new Map(); for (const r of rr) { const c = index(str(r[b.label])); if (c && !m.has(keyOf(c))) m.set(keyOf(c), r[b.value]); } return m; };
  const cur = read(ctx.rows), every = read(ctx.allRows);
  if (!every.size) return { error: noMatch };
  // each place's name as the sheet writes it ("U.S."), so a chart changing shape on the Canvas finds the same row
  const said = new Map(); for (const r of ctx.rows) { const c = index(str(r[b.label])); if (c && !said.has(keyOf(c))) said.set(keyOf(c), str(r[b.label])); }
  const mode = mapMode(ctx), numeric = mode !== "categories";
  if (numeric && !mapIsNumeric(ctx)) return { error: "This colour setting needs numbers in the value column. Choose Categories for text." };
  const noFill = s.theme !== "light" ? "#2c2c2a" : "#e9e8e4";
  // every row that names a place, across all filter values (years), so the automatic range covers them all
  const all = ctx.allRows.filter(r => index(str(r[b.label]))).map(r => parseNum(r[b.value])).filter(Number.isFinite);
  const { color, legend } = valueScale(ctx, all, mode, noFill);
  const rankOf = new Map();
  if (numeric) [...cur].map(([k, v]) => [k, parseNum(v)]).filter(([, v]) => Number.isFinite(v)).sort((a, c) => c[1] - a[1]).forEach(([k], i) => rankOf.set(k, i + 1));
  return { cur, every, mode, numeric, noFill, all, color, legend, rankOf, said };
}
// a place's value, colour, fading, popup and the name its colour is picked by; a place is found by its name or code (alt)
function mapPlaces(ctx, V, keyOf, altOf) {
  const { s, b, headers } = ctx, { mode, numeric, color, rankOf } = V;
  const valueOf = p => V.cur.get(keyOf(p)), has = p => { const v = valueOf(p); return v != null && str(v) !== ""; };
  const fillOf = p => ctx.override(p.name) || (altOf(p) && ctx.override(altOf(p))) || color(valueOf(p));
  const hlHit = p => ctx.hl.has(p.name.toLowerCase()) || (altOf(p) && ctx.hl.has(altOf(p).toLowerCase())) || (mode === "categories" && ctx.hl.has(str(valueOf(p)).toLowerCase()));
  const muted = p => ctx.hl.size && !hlHit(p);
  const tipFor = p => {
    const rows = [{ name: s.legendTitle || headers[b.value], value: has(p) ? (numeric ? ctx.fmt(parseNum(valueOf(p))) : str(valueOf(p))) : s.noData }];
    if (numeric && rankOf.has(keyOf(p))) rows.push({ name: "Rank", value: `${rankOf.get(keyOf(p))} of ${rankOf.size}` });
    return { title: p.name, sub: b.filter != null && ctx.filterValue !== FILTER_ALL ? ctx.filterValue : null, rows, color: has(p) ? fillOf(p) : null };
  };
  const ckOf = p => mode === "categories" && has(p) ? str(valueOf(p)) : p.name;
  const valText = p => !has(p) ? "" : numeric ? ctx.fmt(parseNum(valueOf(p))) : str(valueOf(p));
  return { valueOf, has, fillOf, hlHit, muted, tipFor, ckOf, valText, saidOf: p => V.said.get(keyOf(p)) || null };
}
// the places' shapes in g (already moved and scaled into place), an outline on the one pointed at, dots for places too
// small to see, and the spikes signature (the plain map keeps the shapes but drops the shading). Returns the dots
function drawMapShapes(ctx, g, V, M, o) {
  const { theme, t, s, svg } = ctx;
  g.selectAll("path." + o.cls).data(o.shapes, o.key).join(e => e.append("path").attr("class", o.cls).attr("d", p => p.d).attr("fill", V.noFill))
    .attr("fill-rule", o.evenodd ? "evenodd" : null).attr("stroke", theme.surface).attr("stroke-width", o.stroke).attr("vector-effect", "non-scaling-stroke").attr("stroke-linejoin", "round")
    .attr("data-ck", M.ckOf).attr("data-ck2", p => V.mode === "categories" && M.has(p) ? p.name : null).attr("data-said", M.saidOf)
    .call(ctx.hover, M.tipFor)
    .on("pointerenter.out", (ev, p) => hov.attr("d", p.d)).on("pointerleave.out", () => hov.attr("d", null))
    .transition(t).attr("fill", M.fillOf).attr("opacity", p => M.muted(p) ? 0.35 : 1);
  // hover outline on top of everything else on the map
  const hov = layer(g, "hovline", "path").raise().attr("fill", "none").attr("stroke", theme.ink).attr("stroke-width", o.hover)
    .attr("vector-effect", "non-scaling-stroke").attr("pointer-events", "none");
  const dg = layer(svg, o.dotLayer).selectAll("g.dot").data(o.dots, o.key).join(e => { const g2 = e.append("g").attr("class", "dot"); g2.append("circle").attr("class", "hit"); g2.append("circle").attr("class", "mk"); return g2; });
  dg.attr("data-ck", M.ckOf).attr("data-said", M.saidOf).call(ctx.hover, M.tipFor);
  dg.select("circle.hit").attr("cx", p => o.at(p)[0]).attr("cy", p => o.at(p)[1]).attr("r", o.hitR).attr("fill", "transparent");
  dg.select("circle.mk").attr("cx", p => o.at(p)[0]).attr("cy", p => o.at(p)[1]).attr("r", o.dotR)
    .attr("stroke", theme.ink2).attr("stroke-width", o.dotStroke)
    .transition(t).attr("fill", M.fillOf).attr("opacity", p => M.muted(p) ? 0.35 : 1);
  const spk = V.numeric ? s.spikes || "none" : "none", top = V.numeric && V.all.length ? d3.max(V.all) : 0;
  g.selectAll("path." + o.cls).style("fill", spk === "only" ? V.noFill : null); dg.select("circle.mk").style("fill", spk === "only" ? V.noFill : null);
  if (spk !== "none") drawSpikes(ctx, o.spikes, o.at, p => parseNum(M.valueOf(p)), p => spk === "only" ? d3.color(V.color(parseNum(M.valueOf(p)))).darker(0.9).formatHex() : d3.color(V.color(top)).darker(1).formatHex(), M.muted, o.spikeH);
  else sigLayer(svg, "spikes");
  return dg;
}
// the words on the map: inside their place ({ p, lines, x, y }) or beside it on a line ({ p, parts, ax, ay, box, right });
// then the legend of a number scale in its box (over a soft panel of panelH when it sits on the map), all on top
function drawMapLabels(ctx, V, M, inside, outs, o) {
  const { s, svg, W, t, theme, fs, font, b, headers } = ctx, tfs = o.tfs, at = q => `map|${o.id(q.p)}`;
  const lg = layer(svg, "maplabels").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("text").data(inside, l => o.id(l.p))
    .join(e => e.append("text").attr("opacity", 0), u => u, x_ => x_.remove());
  lg.attr("data-lk", at).attr("text-anchor", "middle").attr("font-size", tfs)
    .attr("x", l => l.x).attr("y", l => l.y + tfs * 0.36 - (l.lines.length - 1) * tfs * 0.56)
    .attr("fill", l => contrastInk(o.ink(l.p)))
    .each(function (l) {
      d3.select(this).selectAll("tspan").data(l.lines).join("tspan").attr("x", l.x).attr("dy", (x, i) => i ? "1.12em" : 0)
        .attr("font-weight", (x, i) => s.mapLabels === "both" && i === 0 ? 700 : 600).text(x => x);
    })
    .transition(t).attr("opacity", l => M.muted(l.p) ? 0.4 : 1);
  const offs = s.labelOffsets || {};
  const co = layer(svg, "mapcallouts").attr("pointer-events", ctx.opts.editable ? null : "none").selectAll("g.co").data(outs, q => o.id(q.p))
    .join(e => { const g = e.append("g").attr("class", "co"); g.append("line"); g.append("text"); return g; }, u => u, x_ => x_.remove());
  if (o.fade) co.attr("opacity", q => M.muted(q.p) ? 0.4 : 1);
  co.select("line").attr("stroke", o.line).attr("stroke-width", 0.9)
    .attr("x1", q => q.ax).attr("y1", q => q.ay)
    .attr("x2", q => (q.right ? q.box.x0 : q.box.x1) + (offs[at(q)] || [0, 0])[0])
    .attr("y2", q => (q.box.y0 + q.box.y1) / 2 + (offs[at(q)] || [0, 0])[1]);
  co.select("text").attr("data-lk", at).attr("font-size", tfs).attr("fill", o.text).attr("text-anchor", q => q.right ? "start" : "end")
    .attr("x", q => q.right ? q.box.x0 + 3 : q.box.x1 - 3).attr("y", q => (q.box.y0 + q.box.y1) / 2 + tfs * 0.36)
    .attr("stroke", theme.surface).attr("stroke-width", 3).attr("stroke-linejoin", "round").attr("paint-order", "stroke")
    .each(function (q) {
      d3.select(this).selectAll("tspan").data(q.parts.filter(Boolean)).join("tspan")
        .attr("font-weight", (x, i) => i === 0 ? 700 : 500).attr("fill", (x, i) => i === 0 ? theme.ink : theme.ink2).text((x, i) => (i ? " " : "") + x);
    });
  const lgd = layer(svg, "maplegend").attr("data-lk", "map|legend");
  lgd.selectAll("*").remove();
  if (o.legendBox) {
    const title = s.legendTitle || headers[b.value] || "", legend = V.legend;
    lgd.attr("transform", `translate(${o.legendBox.x0},${o.legendBox.y0})`);
    if (o.panelH) {
      const lfs = fs * 0.82;
      const panelW = legend.kind === "steps" ? d3.max([title, ...legend.items.map(i => i.text), o.missing ? s.noData : ""], (x, i) => measure(x, lfs, i ? 400 : 700, font) + (i ? 22 : 0)) : 180;
      lgd.append("rect").attr("x", -6).attr("y", -4).attr("width", panelW + 12).attr("height", o.panelH + 2).attr("rx", 4).attr("fill", theme.surface).attr("opacity", 0.85);
    }
    drawScaleLegend(ctx, lgd, legend, { width: Math.min(210, W - o.legendBox.x0 - 4), title, missing: o.missing, noFill: V.noFill });
  }
  layer(svg, "maplabels").raise();
  layer(svg, "mapcallouts").raise();
  layer(svg, "maplegend").raise();
}
function renderMap(ctx) {
  const geo = global.FL_GEO && global.FL_GEO.india;
  if (!geo) return ctx.empty("The India map shapes (geo/india-states.js) did not load.");
  const { s, svg, W, fs, font } = ctx;
  const V = mapValues(ctx, stateIndex(geo), c => c, "None of the names in the state column match an Indian state or UT.");
  if (V.error) return ctx.empty(V.error);
  const { cur, legend } = V, code = st => st.code.slice(3);
  const M = mapPlaces(ctx, V, st => st.code, code), { valText } = M;

  // ---- layout: the map keeps its proportions; the legend sits in the empty corner to the north-east,
  // or under the map when the chart is narrow
  const missing = geo.states.some(st => !cur.has(st.code));
  const legendRows = legend ? (legend.kind === "steps" ? legend.items.length : 2) + (missing ? 1 : 0) + 1 : 0;
  const lfs = fs * 0.82, rowH = lfs * 1.55;
  const legendH = legend ? legendRows * rowH + 6 : 0;
  const below = legend && W < 520;
  const mapH0 = ctx.fixedH ? ctx.fixedH - (below ? legendH + 10 : 0) : Math.min(W * geo.h / geo.w, 760);
  const k = Math.min(W / geo.w, mapH0 / geo.h);
  const mw = geo.w * k, mh = geo.h * k;
  const H = ctx.fixedH || mh + (below ? legendH + 14 : 0);
  ctx.size(H);
  const ox = (W - mw) / 2, oy = 0;
  const P = c => [ox + c[0] * k, oy + c[1] * k];

  // dots for the territories too small to see (and Lakshadweep, whose outline is sea)
  const dots = s.smallMarkers ? geo.states.filter(st => MAP_SMALL.has(st.code)) : geo.states.filter(st => MAP_MARKER_ONLY.has(st.code));
  drawMapShapes(ctx, layer(svg, "marks").attr("transform", `translate(${ox},${oy}) scale(${k})`), V, M, { cls: "st", key: st => st.code, shapes: geo.states.filter(st => !MAP_MARKER_ONLY.has(st.code)),
    stroke: 0.8, hover: 1.6, dots, dotLayer: "dots", at: st => P(st.c), hitR: 10, dotR: Math.max(3.5, 5 * Math.min(1.2, k)), dotStroke: 1, spikes: geo.states, spikeH: mh * 0.2 });
  // ---- labels. A value goes inside its state when the text fits within the outline (tested against the real
  // shape); otherwise it becomes a callout just outside, with the state code and a leader line. Callouts try
  // spots around the state, preferring sea or empty space and never covering another label or the legend.
  const legendOn = legend && s.legend !== "hide";
  const legendBox = !legendOn ? null : below ? { x0: 0, y0: mh + 14, x1: 220, y1: mh + 14 + legendH }
    : { x0: Math.max(ox + 375 * k, W - 230), y0: oy + 8 * k, x1: W, y1: oy + 8 * k + legendH };
  const tfs = Math.max(9.5, fs * 0.72 * Math.min(1.25, k / 0.9));
  const insideLines = st => s.mapLabels === "codes" ? [code(st)] : s.mapLabels === "both" ? [code(st), valText(st)].filter(Boolean) : valText(st) ? [valText(st)] : [];
  // shapes as canvas paths, so "is this point inside Kerala / inside India" is exact
  const cv = geo._canvas || (geo._canvas = document.createElement("canvas").getContext("2d"));
  if (!geo._paths) {
    geo._paths = new Map(geo.states.map(st => [st.code, new Path2D(st.d)]));
    geo._land = new Path2D();
    for (const st of geo.states) if (!MAP_MARKER_ONLY.has(st.code)) geo._land.addPath(geo._paths.get(st.code));
  }
  const inPath = (path, x, y) => cv.isPointInPath(path, (x - ox) / k, (y - oy) / k);
  const boxPts = b => [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [(b.x0 + b.x1) / 2, b.y0], [(b.x0 + b.x1) / 2, b.y1], [b.x0, (b.y0 + b.y1) / 2], [b.x1, (b.y0 + b.y1) / 2], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]];
  const hits = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
  const dotPts = (s.smallMarkers ? geo.states.filter(st => MAP_SMALL.has(st.code)) : geo.states.filter(st => MAP_MARKER_ONLY.has(st.code))).map(st => P(st.c));
  const placed = [...(legendBox ? [legendBox] : []), ...dotPts.map(([x, y]) => ({ x0: x - 7, y0: y - 7, x1: x + 7, y1: y + 7 }))];
  const inside = [], callouts = [];
  const withData = s.mapLabels === "none" ? [] : geo.states.filter(st => s.mapLabels === "codes" || valText(st));
  for (const st of withData) {
    const lines = insideLines(st);
    if (!lines.length) continue;
    const isDot = MAP_SMALL.has(st.code) && s.smallMarkers || MAP_MARKER_ONLY.has(st.code);
    const [cx0, cy0] = P(st.l || st.c);
    const w = d3.max(lines, l => measure(l, tfs, 700, font)) + 4, h = lines.length * tfs * 1.12 + 2;
    const path = geo._paths.get(st.code);
    const boxAt = (x, y) => ({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 });
    const fits = b => boxPts(b).every(([px, py]) => inPath(path, px, py)) && !placed.some(q => hits(q, b));
    // the centre point first; if the value pokes over a border there, the nearest spot where it fits
    let spot = null;
    if (!isDot) {
      if (fits(boxAt(cx0, cy0))) spot = [cx0, cy0];
      else {
        const R = Math.max(w, h) * 1.4, step = 3, cands = [];
        for (let dx = -R; dx <= R; dx += step) for (let dy = -R; dy <= R; dy += step) cands.push([dx, dy, dx * dx + dy * dy]);
        cands.sort((a, c) => a[2] - c[2]);
        for (const [dx, dy] of cands) if (fits(boxAt(cx0 + dx, cy0 + dy))) { spot = [cx0 + dx, cy0 + dy]; break; }
      }
    }
    if (spot) { inside.push({ p: st, lines, x: spot[0], y: spot[1] }); placed.push(boxAt(...spot)); }
    else callouts.push(st);
  }
  // callouts, smallest states first is not needed; go north to south so neighbours stack in reading order
  const outs = [];
  const mcx = ox + geo.w * k * 0.5, mcy = oy + geo.h * k * 0.45;
  for (const st of callouts.sort((a, c) => (a.l || a.c)[1] - (c.l || c.c)[1])) {
    const isDot = MAP_SMALL.has(st.code) && s.smallMarkers || MAP_MARKER_ONLY.has(st.code);
    const [ax, ay] = isDot ? P(st.c) : P(st.l || st.c);
    const vt = valText(st), parts = s.mapLabels === "codes" ? [code(st), ""] : [code(st), vt];
    const w = measure(parts[0], tfs, 700, font) + (parts[1] ? measure(" " + parts[1], tfs, 500, font) : 0) + 6, h = tfs * 1.3;
    const base = Math.atan2(ay - mcy, ax - mcx);
    let best = null;
    for (const dist of [20, 30, 42, 56, 72, 92]) {
      for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8, Math.PI]) {
        const a = base + da, ex = ax + Math.cos(a) * dist, ey = ay + Math.sin(a) * dist;
        const right = Math.cos(a) >= 0;
        const box = { x0: right ? ex : ex - w, x1: right ? ex + w : ex, y0: ey - h / 2, y1: ey + h / 2 };
        if (box.x0 < 0 || box.x1 > W || box.y0 < 0 || box.y1 > H) continue;
        const clash = placed.some(b => hits(b, box)) ? 1000 : 0;
        const land = boxPts(box).filter(([px, py]) => inPath(geo._land, px, py)).length;
        const score = clash + land * 4 + dist * 0.05;
        if (!best || score < best.score) best = { score, box, ex, ey, right };
      }
      if (best && best.score < 1000 && best.score - dist * 0.05 === 0) break;   // a clear spot over sea: take it
    }
    if (!best) continue;
    placed.push(best.box);
    outs.push({ p: st, parts, ax, ay, ...best, isDot });
  }
  drawMapLabels(ctx, V, M, inside, outs, { tfs, id: st => st.code, ink: M.fillOf, fade: true, line: ctx.theme.muted, text: ctx.theme.ink, legendBox, missing });
}

// world countries: Natural Earth, pre-projected (Equal Earth)
const NOT_A_COUNTRY = /^(world|total|grandtotal|others?|eu|eu27|europeanunion|europeanunion27|africa|asia|europe|oceania|northamerica|southamerica|latinamericaandcaribbean|highincome|lowincome|middleincome|uppermiddleincome|lowermiddleincome)$/;
const normCountry = v => String(v).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]/g, "");
// any reasonable spelling (name, alternative names, ISO codes) -> the country
function countryIndex(geo) {
  if (geo._index) return geo._index;
  const m = new Map();
  for (const c of geo.countries) for (const k of [c.name, c.a2, c.a3, c.n, ...(c.alt || [])]) { const n = k && normCountry(k); if (n && !m.has(n)) m.set(n, c); }
  const fn = name => { const k = normCountry(name); return k && !NOT_A_COUNTRY.test(k) ? m.get(k) || null : null; };
  fn.skip = name => NOT_A_COUNTRY.test(normCountry(name));
  geo._index = fn;
  return fn;
}

function renderWorld(ctx) {
  const geo = global.FL_GEO && global.FL_GEO.world;
  if (!geo) return ctx.empty("The world map shapes (geo/world-countries.js) did not load.");
  const { s, svg, W, fs, font } = ctx;
  const keyOf = c => c.a3 || c.name;
  const V = mapValues(ctx, countryIndex(geo), keyOf, "None of the names in the country column match a country.");
  if (V.error) return ctx.empty(V.error);
  const { every, legend, noFill } = V;
  const M = mapPlaces(ctx, V, keyOf, c => c.a3), { has, hlHit, valText } = M;

  // ---- frame: the whole world, or the box around the countries with data (any filter value), in map units
  let fx0 = 0, fy0 = 0, fx1 = geo.w, fy1 = geo.h;
  if (s.area === "data") {
    const boxes = geo.countries.filter(c => every.has(keyOf(c))).map(c => c.b || [c.c[0] - 4, c.c[1] - 4, c.c[0] + 4, c.c[1] + 4]);
    fx0 = d3.min(boxes, q => q[0]); fy0 = d3.min(boxes, q => q[1]); fx1 = d3.max(boxes, q => q[2]); fy1 = d3.max(boxes, q => q[3]);
    const pad = Math.max(fx1 - fx0, fy1 - fy0, geo.w * 0.06) * 0.06;
    fx0 = Math.max(0, fx0 - pad); fy0 = Math.max(0, fy0 - pad); fx1 = Math.min(geo.w, fx1 + pad); fy1 = Math.min(geo.h, fy1 + pad);
  }
  const fw = fx1 - fx0, fh = fy1 - fy0;
  const missing = geo.countries.some(c => !c.dot && !has(c));
  const legendOn = legend && s.legend !== "hide";
  const legendH = legendOn ? scaleLegendH(legend, missing, fs) : 0;
  // the legend sits over the south-east Pacific on a whole-world map that is wide enough, else under the map
  const below = legendOn && (s.area === "data" || W < 560);
  const mapH0 = ctx.fixedH ? ctx.fixedH - (below ? legendH + 12 : 0) : Math.min(W * fh / fw, 760);
  const k = Math.min(W / fw, mapH0 / fh);
  const mw = fw * k, mh = fh * k;
  const H = ctx.fixedH || mh + (below ? legendH + 12 : 0);
  ctx.size(H);
  const ox = (W - mw) / 2 - fx0 * k, oy = -fy0 * k;
  const P = p => [ox + p[0] * k, oy + p[1] * k];
  ctx.clip(layer(svg, "marks"), s.area === "data" ? [0, 0, W, mh] : null);

  const shapes = geo.countries.filter(c => !c.dot);
  // countries too small for this scale, as dots when they have data
  const dots = s.smallMarkers ? geo.countries.filter(c => c.dot && has(c)) : [];
  drawMapShapes(ctx, layer(svg, "marks").selectAll("g.world").data([0]).join("g").attr("class", "world").attr("transform", `translate(${ox},${oy}) scale(${k})`), V, M,
    { cls: "ct", key: c => c.name, shapes, evenodd: true, stroke: 0.6, hover: 1.4, dots, dotLayer: "marks", at: c => P(c.c), hitR: 8, dotR: Math.max(2.8, Math.min(6, 3.2 * k * 1000 / W)), dotStroke: 0.8,
      spikes: geo.countries.filter(has), spikeH: mh * 0.22 });
  // ---- labels inside the countries where they fit; highlighted countries are always named, with a line if needed
  const legendBox = !legendOn ? null : below ? { x0: 0, y0: mh + 12, x1: 230, y1: mh + 12 + legendH } : { x0: ox + 4 * k, y0: oy + geo.h * k - legendH - 4, x1: ox + 4 * k + 220, y1: oy + geo.h * k };
  const tfs = Math.max(9, fs * 0.72 * Math.min(1.3, Math.sqrt(k * 1000 / 620)));
  const linesOf = c => s.mapLabels === "codes" ? [c.a3 || c.name] : s.mapLabels === "both" ? [c.a3, valText(c)].filter(Boolean) : s.mapLabels === "values" && valText(c) ? [valText(c)] : [];
  const cv = geo._canvas || (geo._canvas = document.createElement("canvas").getContext("2d"));
  if (!geo._paths) {
    geo._paths = new Map(shapes.map(c => [c.name, new Path2D(c.d)]));
    geo._land = new Path2D();
    for (const c of shapes) geo._land.addPath(geo._paths.get(c.name));
  }
  const inPath = (path, x, y) => cv.isPointInPath(path, (x - ox) / k, (y - oy) / k, "evenodd");
  const boxPts = q => [[q.x0, q.y0], [q.x1, q.y0], [q.x0, q.y1], [q.x1, q.y1], [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2]];
  const hits = (a, c) => !(a.x1 < c.x0 || a.x0 > c.x1 || a.y1 < c.y0 || a.y0 > c.y1);
  const placed = legendBox ? [legendBox] : [], inside = [], callouts = [];
  // bigger countries first, so they get their labels before small neighbours crowd them
  const order = [...shapes].sort((a, c) => (hlHit(c) - hlHit(a)) || c.a - a.a);
  for (const c of order) {
    const lines = hlHit(c) && !linesOf(c).length ? [c.name] : linesOf(c);
    if (!lines.length) continue;
    const w = d3.max(lines, l => measure(l, tfs, 700, font)) + 4, h = lines.length * tfs * 1.12 + 2;
    const path = geo._paths.get(c.name);
    const fits = (x, y) => { const q = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }; return x > 0 && x < W && boxPts(q).every(([px, py]) => inPath(path, px, py)) && !placed.some(p => hits(p, q)) ? q : null; };
    let spot = null, q = null;
    for (const p of [c.l, c.c]) { const [x, y] = P(p); if ((q = fits(x, y))) { spot = [x, y]; break; } }
    if (spot) { inside.push({ p: c, lines, x: spot[0], y: spot[1] }); placed.push(q); }
    else if (hlHit(c)) callouts.push(c);
  }
  for (const c of geo.countries.filter(c => c.dot && hlHit(c) && dots.includes(c))) callouts.push(c);
  const outs = [];
  for (const c of callouts) {
    const [ax, ay] = P(c.dot ? c.c : c.l), parts = [c.name, valText(c)];
    const w = measure(parts[0], tfs, 700, font) + (parts[1] ? measure(" " + parts[1], tfs, 500, font) : 0) + 6, h = tfs * 1.3;
    let best = null;
    for (const dist of [18, 28, 40, 56, 76]) for (const a of d3.range(0, Math.PI * 2, Math.PI / 6)) {
      const ex = ax + Math.cos(a) * dist, ey = ay + Math.sin(a) * dist, right = Math.cos(a) >= 0;
      const box = { x0: right ? ex : ex - w, x1: right ? ex + w : ex, y0: ey - h / 2, y1: ey + h / 2 };
      if (box.x0 < 0 || box.x1 > W || box.y0 < 0 || box.y1 > mh) continue;
      const score = (placed.some(p => hits(p, box)) ? 1000 : 0) + boxPts(box).filter(([px, py]) => inPath(geo._land, px, py)).length * 4 + dist * 0.05;
      if (!best || score < best.score) best = { score, box, right };
    }
    if (!best) continue;
    placed.push(best.box);
    outs.push({ p: c, parts, ax, ay, ...best });
  }
  // a soft panel behind the legend, so it reads cleanly over the island dots of the Pacific
  drawMapLabels(ctx, V, M, inside, outs, { tfs, id: c => c.name, ink: c => has(c) ? M.fillOf(c) : noFill, line: ctx.theme.ink2, legendBox, missing, panelH: !below && !s.transparent ? legendH : 0 });
}

// ------------------------------------------------------------------ small multiples
// The groups to draw one small chart each for: the values of the "Small charts, one per" column, or each value
// column. Null when the chart isn't split.
function splitGroups(ctx) {
  const { s, b, headers } = ctx;
  let groups = null;
  if (b.split != null) {
    const keys = [...new Set(ctx.allRows.map(r => str(r[b.split])).filter(Boolean))];
    groups = keys.map(k => ({ key: k, rows: ctx.rows.filter(r => str(r[b.split]) === k), allRows: ctx.allRows.filter(r => str(r[b.split]) === k), b }));
  } else if (s.splitSeries && b.values && b.values.length > 1) {
    groups = b.values.map(i => ({ key: headers[i], rows: ctx.rows, allRows: ctx.allRows, b: { ...b, values: [i] } }));
  }
  if (!groups || !groups.length) return null;
  const total = g => d3.sum(g.rows, r => d3.sum(g.b.values, i => { const v = parseNum(r[i]); return Number.isFinite(v) ? v : 0; }));
  if (s.splitOrder === "desc") groups.sort((a, c) => total(c) - total(a));
  else if (s.splitOrder === "alpha") groups.sort((a, c) => a.key.localeCompare(c.key));
  return groups;
}
// the value range (and, for lines over years or numbers, the X range) one panel would draw
function splitExtent(tplKey, pctx) {
  const s = pctx.s;
  if (tplKey === "line") {
    const { pts, xt } = lineData(pctx);
    const stacked = s.kind === "stacked";
    const vals = pts.flatMap(p => stacked ? [d3.sum(p.vals, v => Number.isFinite(v) ? Math.max(0, v) : 0)] : p.vals.filter(Number.isFinite));
    if (s.yZero || stacked || s.kind === "area") vals.push(0);
    return { v: d3.extent(vals), x: xt === "year" || xt === "number" ? d3.extent(pts, p => p.x) : null };
  }
  const { data, mode } = barData(pctx);
  if (mode === "stacked100") return { v: [0, 100] };
  return { v: d3.extent(data.flatMap(d => d.segs.flatMap(g => [g.a, g.z])).concat([0])) };
}
function renderSplit(ctx, tplKey, groups) {
  const { s, svg, W, t, theme, fs, font } = ctx;
  const tpl = TEMPLATES[tplKey];
  const n = groups.length, gapX = 22, gapY = 16, pfs = Math.max(10, fs * 0.88), titleH = pfs * 1.7;
  const cols = s.splitCols === "auto" ? Math.max(1, Math.min(n, 6, Math.floor((W + gapX) / (250 + gapX)))) : Math.max(1, Math.min(n, +s.splitCols));
  const rowsN = Math.ceil(n / cols), pw = (W - gapX * (cols - 1)) / cols;
  const own = s.splitScale === "own";
  const note = own ? "Each small chart has its own scale: compare shapes, not sizes." : "";
  const noteH = note ? fs * 1.8 : 0;
  // horizontal bars size themselves by their number of rows; the rest get a box in proportion to their width
  const ph = ctx.fixedH ? Math.max(80, (ctx.fixedH - noteH) / rowsN - titleH - gapY)
    : tplKey === "bar" ? null : Math.max(130, Math.min(320, pw * 0.66));
  const subS = { ...s };
  if (groups.some(g => g.b.values.length === 1)) subS.endLabels = "off";
  const base = g => ({ ...ctx, s: subS, rows: g.rows, allRows: g.allRows, b: g.b, W: pw, fixedH: ph, fs: pfs });
  // one scale for every panel, unless asked otherwise (the author's own minimum and maximum always win)
  if (!own) {
    const ex = groups.map(g => splitExtent(tplKey, base(g))).filter(e => e.v[0] != null);
    if (ex.length) {
      const [lo, hi] = d3.scaleLinear().domain([d3.min(ex, e => e.v[0]), d3.max(ex, e => e.v[1])]).nice().domain();
      if (numOrNull(s.valMin) == null) subS.valMin = String(lo);
      if (numOrNull(s.valMax) == null) subS.valMax = String(hi);
      const xs = ex.filter(e => e.x && e.x[0] != null);
      if (xs.length && numOrNull(s.xMin) == null && numOrNull(s.xMax) == null) { subS.xMin = String(d3.min(xs, e => e.x[0])); subS.xMax = String(d3.max(xs, e => e.x[1])); }
    }
  }
  const panels = layer(svg, "multiples").selectAll("g.panel").data(groups, g => g.key).join(
    e => { const g = e.append("g").attr("class", "panel").attr("opacity", 0); g.append("text").attr("class", "ptitle"); g.append("svg").attr("class", "pbox").attr("overflow", "visible"); return g; },
    u => u, x_ => x_.transition(t).attr("opacity", 0).remove());
  panels.each(function (g) {
    const box = d3.select(this).select("svg.pbox").attr("y", titleH);
    const pctx = { ...base(g), svg: box, axisHit: () => {}, clip: () => {},
      size: h => { box.attr("width", pw).attr("height", h).attr("viewBox", `0 0 ${pw} ${h}`); g.h = h; },
      empty: msg => { box.selectAll("*").remove(); g.h = pfs * 2; box.attr("width", pw).attr("height", g.h).append("text").attr("y", pfs).attr("font-size", pfs * 0.9).attr("fill", theme.muted).text(msg); } };
    try { tpl.render(pctx); } catch (e) { console.error(e); pctx.empty("Can't draw this one: " + e.message); }
    // labels and parts are told apart per panel, so moving one doesn't move its twin in the next panel
    const pre = `sm:${g.key}|`;
    for (const a of ["data-lk", "data-part"]) box.selectAll(`[${a}]`).each(function () { const v = this.getAttribute(a); if (!v.startsWith(pre)) this.setAttribute(a, pre + v); });
    d3.select(this).select("text.ptitle").attr("y", pfs * 1.1).attr("font-size", pfs * 1.05).attr("font-weight", 700).attr("fill", theme.ink)
      .attr("data-part", `ptitle|${g.key}`).text(fit(g.key, pw, pfs * 1.05, 700, font));
  });
  // a grid: each row as tall as its tallest panel
  let y = 0;
  for (let r = 0; r < rowsN; r++) {
    const row = groups.slice(r * cols, r * cols + cols), rh = d3.max(row, g => g.h || 0);
    row.forEach((g, i) => { g.x = i * (pw + gapX); g.y = y; });
    y += titleH + rh + gapY;
  }
  panels.transition(t).attr("opacity", 1).attr("transform", g => `translate(${g.x},${g.y})`);
  layer(svg, "splitnote", "text").attr("x", 0).attr("y", y - gapY + noteH * 0.75).attr("font-size", fs * 0.85).attr("fill", theme.muted).text(note);
  ctx.size(Math.max(ctx.fixedH || 0, y - gapY + noteH));
}

// ------------------------------------------------------------------ defaults & bindings
// ------------------------------------------------------------------ pictures from the Canvas
// The Canvas's data pictures (pictogram, waffle, dial, data art, dot morph…) as Preview charts: the Canvas runtime
// (playground-render.js, window.PG, with pg-icons.js and pg-scenes.js for each picture's defaults) draws one picture
// filling the plot. Its settings are the Canvas's own (s.pic holds what was changed in that panel, the editor draws
// the same panel for it); words, colours and numbers otherwise follow the chart's theme, palette, colour overrides
// and number format, and a click on a part sets its colour as on any chart. HTML exports carry the runtime with them.
// the filter's "All" button: every row at once (a value no cell can hold)
const FILTER_ALL = "\u0001all";
const PIC_ROWS = [{ key: "label", label: "Names", type: "column", prefer: "text" }, { key: "value", label: "Numbers", type: "column", prefer: "number" },
  { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }];
// pictures with a colour per row can colour by a column of groups instead
const PIC_GROUPED = [...PIC_ROWS.slice(0, 2), COLOR_BY, PIC_ROWS[2]];
const PIC_PANEL = { section: "Picture", picture: true, items: [{ key: "pic", label: "The picture's settings", type: "picture", default: {} }] };
// one value (a big number, a fill-up, a dial): a row of the table, or its share of the column's total
const picSingle = maxLabel => ({ section: "Which number", items: [{ key: "row", label: "Which row (its name)", type: "text", default: "", placeholder: "the first row" },
  { key: "share", label: "As a share of the column's total (%)", type: "toggle", default: false },
  ...(maxLabel ? [{ key: "max", label: maxLabel, type: "number", default: 100, show: s => !s.share }] : [])] });
const singleSrc = s => ({ row: s.row || "", share: !!s.share });
const PICS = {};
function picTemplate(key, o) {
  PICS[key] = o;
  TEMPLATES[key] = { name: o.name, blurb: o.blurb, group: "Pictures", picture: o.type, bindings: o.bindings || PIC_ROWS, settings: [...(o.before || []), PIC_PANEL, ...(o.after || [])],
    // the picture keys its own names; groups from "Colour by" get the chart's legend
    legend: ctx => ctx.b.color != null ? picGroups(ctx).map(g => ({ name: g, color: ctx.override(g) || ctx.colorOf(g) })) : [], render: ctx => renderPicture(ctx, key) };
}
picTemplate("pictogram", { bindings: PIC_GROUPED, type: "pictogram", name: "Pictogram", blurb: "Rows of pictures, each worth a round number", fsK: 1.25, height: W => W * 0.5 });
picTemplate("fillup", { type: "fill", name: "Fill-up picture", blurb: "One number as a picture filling up like a liquid", fsK: 3, height: W => Math.min(W * 0.9, 460),
  before: [picSingle("Full means")], item: s => ({ max: s.share ? 100 : s.max }), src: singleSrc });
picTemplate("sizes", { bindings: PIC_GROUPED, type: "sized", name: "Size comparison", blurb: "Pictures whose areas compare the numbers", fsK: 1.25, height: W => W * 0.45 });
picTemplate("bubbles", { bindings: PIC_GROUPED, type: "bubbles", name: "Bubble cluster", blurb: "Packed circles sized by the numbers", fsK: 1.15, height: W => Math.min(W * 0.75, 640) });
picTemplate("waffle", { bindings: PIC_GROUPED, type: "waffle", name: "Waffle grid", blurb: "A grid of squares shared out by the numbers", fsK: 1.05, height: W => Math.min(W * 0.62, 600),
  item: s => (s.legend === "hide" ? { legend: "none" } : {}) });
picTemplate("radial", { bindings: PIC_GROUPED, type: "radial", name: "Radial bars", blurb: "Bars round a circle, or rings that fill", fsK: 1, height: W => Math.min(W * 0.8, 620) });
// data art: woven ranks (a thread per row through the ranks of each column), growth rings (a slice of tree per row,
// a ring per step of its number), ink in water (a watercolour pool per row, as big as its number)
picTemplate("weave", { type: "weave", name: "Woven ranks", blurb: "Each row a thread that rises and sinks through the ranks of each column, as cloth", fsK: 0.95,
  height: W => Math.min(Math.max(360, W * 0.72), 820),
  bindings: [{ key: "label", label: "Names (a thread each)", type: "column", prefer: "text" }, { key: "values", label: "Columns to rank (years)", type: "columns", prefer: "number", min: 2 },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }],
  src: (s, b, hd) => ({ values: (b.values || []).map(hd) }) });
picTemplate("rings", { bindings: PIC_GROUPED, type: "rings", name: "Growth rings", blurb: "Each row a slice of tree, one ring for every step of its number", fsK: 0.95, height: W => Math.min(Math.max(320, W * 0.62), 680) });
picTemplate("ink", { bindings: PIC_GROUPED, type: "ink", name: "Ink in water", blurb: "Each row a pool of watercolour ink, as big as its number", fsK: 1, height: W => Math.min(Math.max(320, W * 0.7), 680) });
// more data art: orbit trails (a small world per row, a hop or a loop per unit), strata (a table over time as veins in
// rock), contour landscape (rows by columns as a map of hills), the sieve (an amount falling through a sieve per step)
const WIDE = (rowsLabel, colsLabel) => [{ key: "label", label: rowsLabel, type: "column", prefer: "any" }, { key: "values", label: colsLabel, type: "columns", prefer: "number", min: 2 },
  { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }];
const wideSrc = (s, b, hd) => ({ values: (b.values || []).map(hd) });
picTemplate("orbit", { type: "orbit", name: "Orbit trails", blurb: "Each row a small world: a hop over the rim, or a loop round it for every so much", fsK: 0.8, height: W => Math.min(Math.max(360, W * 0.9), 900),
  bindings: [{ key: "label", label: "Names", type: "column", prefer: "text" }, { key: "value", label: "How long (or how much)", type: "column", prefer: "number" },
    { key: "height", label: "How high a hop goes (optional)", type: "column", prefer: "number", optional: true }, COLOR_BY, { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }],
  src: (s, b, hd) => ({ height: hd(b.height), group: hd(b.color) }) });
picTemplate("strata", { type: "strata", name: "Strata", blurb: "A table over time as a cut through rock: each part a vein as wide as its share", fsK: 0.8, height: W => Math.min(Math.max(380, W * 1.05), 920),
  bindings: WIDE("Times (a layer each)", "Parts (the veins)"), src: wideSrc });
picTemplate("land", { type: "land", name: "Contour landscape", blurb: "Rows by columns as a map of hills: the higher the ground, the bigger the number", fsK: 0.8, height: W => Math.min(Math.max(380, W * 1.1), 920),
  bindings: WIDE("Names (a row each)", "Columns (years)"), src: wideSrc });
picTemplate("sieve", { type: "sieve", name: "The sieve", blurb: "An amount falls as grains through a sieve per step; what spills out piles up beside it", fsK: 0.95, height: W => Math.min(Math.max(420, W * 1.15), 920) });
picTemplate("bignumber", { type: "counter", name: "Big number", blurb: "One number, large, counting up as it appears", fsK: 1.4, height: (W, s, fs) => fs * 7.5,
  before: [picSingle()], item: (s, c) => ({ labelSize: Math.round(c.fs * 1.4) }), src: singleSrc });
picTemplate("dial", { type: "gauge", name: "Dial", blurb: "One number on a dial, with a needle", fsK: 1.25, height: W => Math.min(W * 0.62, 440),
  before: [picSingle("End of the dial")], item: s => ({ max: s.share ? 100 : s.max }), src: singleSrc });
picTemplate("milestones", { type: "timeline", name: "Milestones", blurb: "Moments along a straight or wavy line, each with a note", fsK: 1.05, height: W => Math.max(260, W * 0.32),
  bindings: [{ key: "label", label: "When (or names)", type: "column", prefer: "text" }, { key: "value", label: "Notes or numbers", type: "column", prefer: "any" },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }] });
picTemplate("process", { type: "steps", name: "Process steps", blurb: "Steps as chevrons, circles or a cycle, each with a note", fsK: 1.2,
  height: (W, s, fs, it) => it.style === "cycle" ? Math.min(W * 0.8, 600) : it.style === "circles" ? Math.max(200, W * 0.26) : Math.max(110, W * 0.13),
  bindings: [{ key: "label", label: "Steps", type: "column", prefer: "text" }, { key: "value", label: "Notes or numbers", type: "column", prefer: "any", optional: true },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }] });
// data art picks its columns part by part in its own settings (where each mark sits, its stem, size and colour)
picTemplate("dataart", { type: "art", name: "Data art", blurb: "A mark per row (a flower, a seed, a lollipop), its parts tied to the numbers", fsK: 0.95,
  height: (W, s, fs, it) => ["circle", "burst", "spiral"].includes(it.layout) ? Math.min(W * 0.85, 720) : W * 0.55,
  bindings: [{ key: "label", label: "Names", type: "column", prefer: "text" }, { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }],
  // with no parts of its own yet: a lollipop as long as the first column of numbers
  item: (s, c) => {
    const pic = s.pic || {}; if (Array.isArray(pic.parts)) return {};
    const ni = c.headers.findIndex((_, i) => i !== c.b.label && columnType(c.rows.map(r => r[i])) === "number");
    const parts = [{ type: "stem", shape: "straight", taper: false, color: { mode: "mark" }, length: ni >= 0 ? { col: c.headers[ni], min: 0, max: 0.9, scale: "linear" } : { v: 0.6 } }, { type: "shape", size: { v: 8 } }];
    return { parts, enc: {}, layout: "grid" };
  } });
picTemplate("morph", { type: "morph", name: "Dot morph", blurb: "A dot per row; at each step the same dots move into a new arrangement", fsK: 1, height: W => Math.min(Math.max(320, W * 0.62), 720),
  bindings: [{ key: "label", label: "Names", type: "column", prefer: "text" },
    { key: "count", label: "How many dots (a table of counts)", type: "column", prefer: "number", optional: true, help: "Leave empty for a dot per row. A column of counts makes each row that many dots." },
    { key: "filter", label: "Filter", type: "column", prefer: "any", optional: true }],
  after: [{ section: "Counting", items: [{ key: "unit", label: "Each dot is worth (a table of counts)", type: "text", default: "", placeholder: "automatic: 1, or a round number" }] }],
  item: (s, c) => {
    const pic = s.pic || {}, stages = Array.isArray(pic.stages) && pic.stages.length ? pic.stages : picMorphGuess(c.headers, c.rows, c.b.label, c.b.count);
    return { stages: JSON.parse(JSON.stringify(stages)), each: c.b.count != null ? "count" : "row", unit: +s.unit > 0 ? +s.unit : "" };
  }, src: (s, b, hd) => ({ value: hd(b.count) }) });
// the picture item a chart draws: the Canvas's defaults for that kind of picture, the chart's own colours, text size
// and number format, then what was changed in the picture's settings (s.pic)
// a picture's signature touches and motion belong to the Canvas (which adds them back from the box); never drawn here
const PIC_CANVAS_KEYS = ["sticker", "fizz", "reflect", "glass", "float", "borders", "tips", "marker", "markerColor", "comet", "ripple", "travel", "shadow", "horizon", "sway"];
const PIC_STRIP = ["id", "src", "where", "w", "h", "x", "y", "value", "max", "label", "center", "stages", "parts", "enc", "colors", "fmt", "step", "at"];
function picItem(key, s, headers, b, rows, pal, fs, inst) {
  const o = PICS[key], hd = i => i == null ? "" : headers[i], pic = s.pic && typeof s.pic === "object" ? s.pic : {};
  // colour overrides ("India: #e8366d", "*: #2a78d6"), matched to the names as they are written in the table
  const cells = new Map(); rows.forEach(r => r.forEach(c => { const t = str(c); if (t) cells.set(t.toLowerCase(), t); }));
  const colors = {}; let one = null;
  for (const line of String(s.colorOverrides || "").split(/\n/)) {
    const m = line.match(/^\s*(.+?)\s*[:=]\s*(#?[0-9a-f]{3}(?:[0-9a-f]{3})?)\s*$/i); if (!m) continue;
    const c = m[2][0] === "#" ? m[2] : "#" + m[2];
    if (m[1] === "*") one = c; else colors[cells.get(m[1].toLowerCase()) || m[1]] = c;
  }
  const base = global.PG_DEFAULTS && global.PG_DEFAULTS[o.type] ? JSON.parse(JSON.stringify(global.PG_DEFAULTS[o.type])) : {};
  for (const k of PIC_STRIP) delete base[k];
  const item = { ...base, id: "pic", type: o.type, x: 0, y: 0, w: 600, h: 400, step: 1, anim: "auto", dur: Math.max(500, (+s.animDuration || 600) * 1.6),
    fontSize: Math.round(fs * (o.fsK || 1.2)), color: one || pal[0],
    fmt: { pre: s.prefix || "", suf: s.suffix || "", dec: s.decimals === "auto" ? "" : s.decimals, compact: s.compact ? "short" : "" },
    ...(o.item ? o.item(s, { b, headers, rows, fs }) : {}), ...JSON.parse(JSON.stringify(pic)) };
  item.colors = { ...(pic.colors || {}), ...colors };
  // key lines moved in Free layout keep the place they were moved from (saved with the move, in s.parts)
  const kh = { ...(pic.keyHome || {}) }, km = {};
  // (with every move, so a move saved before places were kept is still kept in view)
  for (const [id, o] of Object.entries(s.parts && typeof s.parts === "object" ? s.parts : {})) if (id.startsWith("pic|key|") && o) {
    if (Array.isArray(o.home)) kh[id.slice(8)] = o.home;
    if (+o.dx || +o.dy) km[id.slice(8)] = [+o.dx || 0, +o.dy || 0];
  }
  if (Object.keys(kh).length) item.keyHome = kh;
  if (Object.keys(km).length) item.keyMoved = km;
  item.src = { from: "sheet", table: "main", label: hd(b.label), value: hd(b.value), ...(o.src ? o.src(s, b, hd) : {}), ...(pic.where || {}) };
  delete item.at;
  for (const k of PIC_CANVAS_KEYS) delete item[k];
  if (o.type === "morph") item.at = clampV(Math.round(inst && inst.picStep != null ? +inst.picStep : 0), 0, item.stages.length - 1);
  // the first highlighted name gets the spotlight: every other part fades
  const hl = String(s.highlight || "").split(",")[0].trim().toLowerCase();
  if (hl && b.label != null) { const r = rows.find(x => str(x[b.label]).toLowerCase() === hl); if (r) item.focus = str(r[b.label]); }
  return item;
}
// the same item for a project (the editor draws the picture's settings panel for it)
function pictureItem(p, inst) {
  const s = { ...defaults(p.template), ...(p.settings || {}) }, data = p.data || [[]];
  const headers = (data[0] || []).map((h, i) => str(h) || `Column ${colName(i)}`), b = {};
  for (const bd of TEMPLATES[p.template].bindings) { const v = (p.bindings || {})[bd.key]; b[bd.key] = bd.type === "columns" ? (Array.isArray(v) ? v : []) : v != null && v >= 0 && v < headers.length ? v : null; }
  return picItem(p.template, s, headers, b, data.slice(1).filter(r => r && r.some(c => str(c) !== "")), paletteFor(s), +s.baseSize || 14, inst || {});
}
// a dot morph without steps of its own: all together, then by the first column of a few repeated words, then along
// the first column of numbers (a table of counts: all together, then in columns by name)
function picMorphGuess(headers, rows, li, ci) {
  if (ci != null && li != null) return [{ layout: "grid", color: headers[li] }, { layout: "columns", group: headers[li], color: headers[li] }];
  const types = headers.map((_, i) => columnType(rows.map(r => r[i]))), distinct = i => new Set(rows.map(r => str(r[i]))).size;
  const gi = headers.findIndex((_, i) => i !== li && types[i] === "text" && distinct(i) >= 2 && distinct(i) <= 14 && distinct(i) < rows.length * 0.7);
  const xi = headers.findIndex((_, i) => i !== li && (types[i] === "number" || types[i] === "date" || types[i] === "year"));
  const g = gi >= 0 ? headers[gi] : "", x = xi >= 0 ? headers[xi] : "", out = [{ layout: "grid", color: g }];
  if (g) out.push({ layout: "columns", group: g, color: g });
  if (x) out.push({ layout: "line", x, color: g });
  if (out.length < 2) out.push({ layout: "clusters" });
  return out;
}
const picGroups = ctx => [...new Set(ctx.allRows.map(r => str(r[ctx.b.color])).filter(Boolean))];
function renderPicture(ctx, key) {
  const P = global.PG, o = PICS[key], { s, W, b, headers, theme, fs, font, pal, inst } = ctx;
  if (!P) return ctx.empty("This picture is drawn by the Canvas runtime: the page needs pg-icons.js, playground-render.js and pg-scenes.js.");
  let rows = ctx.rows;
  const item = picItem(key, s, headers, b, rows, pal, fs, inst);
  // the chart's filter goes to the picture with the whole table, so each name and value keeps its colour whichever
  // filter value is picked (unless the picture has a filter of its own, "Only rows where")
  if (b.filter != null && !item.src.filterCol) {
    rows = ctx.allRows;
    if (ctx.filterValue !== FILTER_ALL) { item.src.filterCol = headers[b.filter]; item.src.filterVal = ctx.filterValue; }
  }
  // coloured by a column of groups: each row takes its group's colour (the same slot as in the legend); a name
  // given its own colour keeps it
  const groups = b.color != null && o.type !== "art" ? picGroups(ctx) : null;
  if (groups) for (const r of rows) { const l = str(r[b.label]), g = str(r[b.color]); if (l && g && !ctx.override(l)) item.colors[l] = ctx.override(g) || ctx.colorOf(g); }
  const H = Math.round(ctx.fixedH || clampV(o.height(W, s, fs, item), 120, 900));
  ctx.size(H);
  item.w = W; item.h = H;
  let pic = ctx.svg.select(":scope > svg.fl-pic");
  if (pic.empty()) pic = ctx.svg.append("svg").attr("class", "fl-pic");
  pic.attr("x", 0).attr("y", 0).attr("width", W).attr("height", H);
  // pictures uploaded on the Canvas can be the picture of a chart too
  const assets = (inst.project && inst.project.playground && inst.project.playground.assets) || {};
  const doc = { w: W, h: H, theme: s.theme === "light" ? "light" : "dark", palette: pal, family: font, bg: { c1: s.transparent || theme.bg2 ? "none" : theme.bg }, story: {}, assets, items: [item] };
  // in a chart, the chart's own legend and footer say what a picture's key would (so the picture leaves its key out)
  item.inChart = true;
  const node = pic.node(), pctx = { sheet: [headers, ...rows], prefix: "fp" + (inst.picId || (inst.picId = Math.random().toString(36).slice(2, 7))) };
  pic.selectAll("*").interrupt();
  P.render(node, doc, pctx);
  // the names the picture coloured, for the settings panel's list of colours: its groups, or what it drew each name in
  inst.picColors = groups ? groups.map(g => ({ key: g, name: g, color: ctx.override(g) || ctx.colorOf(g) }))
    : [...(item.__colors || new Map())].filter(([k]) => k !== "__single").map(([k, c]) => ({ key: k, name: k, color: c }));
  // data art's key lines, shown or not, for the panel's list of them
  inst.picKey = item.__key || null;
  // popups: the columns picked under "Popups show", found by the row's name
  const cols = s.tipCols;
  if (Array.isArray(cols) && !(cols.length === 1 && cols[0] === "__own") && b.label != null) {
    const own = cols.includes("__own"), picked = cols.filter(c => c !== "__own" && headers.includes(c));
    pic.selectAll("[data-row][data-tip]").each(function () {
      const name = this.getAttribute("data-row"), r = ctx.allRows.find(x => str(x[b.label]) === name); if (!r) return;
      const lines = picked.map(c => `${c}: ${str(r[headers.indexOf(c)]) || "–"}`);
      // atop it, the name as the picture writes it (data art can take its names from another column)
      const shown = item.labelCol && headers.includes(item.labelCol) ? str(r[headers.indexOf(item.labelCol)]) || name : name;
      this.setAttribute("data-tip", own ? [this.getAttribute("data-tip"), ...lines].join("\n") : [shown, ...lines].join("\n"));
    });
  }
  // a click on a part sets its colour, as on any chart
  pic.selectAll("[data-row]").attr("data-ck", function () { return this.getAttribute("data-row"); });
  // Free layout: a picture's words, key rows and data art's movable parts can be dragged, its marks recoloured or
  // hidden; the Canvas tags them the same way, so what is done here shows there too
  P.tagFreeParts(node);
  if (s.tooltips && !node.__tips) node.__tips = P.tooltips(node, document.body);
  // a double-click on a picture's axis (or its title) opens the axis's settings in the editor
  if (ctx.opts.onPictureAxis && !node.__axisDbl) {
    node.__axisDbl = true;
    node.addEventListener("dblclick", ev => {
      // a line of data art's key too: its own box (show, words, add a line), named "key|<id>"
      const a = ev.target.closest && ev.target.closest('[data-mv^="axis|"], [data-mv^="title|"], [data-mv^="key|"]'); if (!a || (inst.s && inst.s.freeLayout)) return;
      const mvk = a.getAttribute("data-mv");
      ev.preventDefault(); ev.stopPropagation(); ctx.opts.onPictureAxis(mvk.startsWith("key|") ? mvk : mvk.split("|")[1], ev);
    });
  }
  if (ctx.first && ctx.dur > 0) P.reveal(node, doc, item, P.makeX(node, doc, pctx));
  if (o.type === "morph") picSteps(ctx, node, item);
}
// a dot morph's steps as buttons above the picture (in the editor and in exports): a click moves the dots there, ▶ plays them in turn
function picSteps(ctx, node, item) {
  const P = global.PG, stages = P.morphStages(item), inst = ctx.inst, box = ctx.controls;
  clearTimeout(inst.picTimer); inst.picPlaying = false;
  if (!box || stages.length < 2) return;
  const wrap = document.createElement("div"); wrap.className = "fl-steps"; box.appendChild(wrap);
  const still = !!ctx.opts.still, play = document.createElement("button"); play.type = "button"; play.className = "fl-play"; if (!still) wrap.appendChild(play);
  const btns = stages.map((S, i) => {
    const bt = document.createElement("button"); bt.type = "button"; bt.className = "fl-btn"; bt.textContent = `${i + 1}. ${P.morphName(S)}`;
    if (S.caption) bt.title = S.caption;
    bt.onclick = () => { stop(); go(i); };
    wrap.appendChild(bt); return bt;
  });
  const mark = () => {
    btns.forEach((bt, i) => bt.setAttribute("aria-pressed", String(i === item.at)));
    play.innerHTML = inst.picPlaying ? '<svg viewBox="0 0 10 10"><rect x="1.5" y="1" width="2.6" height="8"/><rect x="5.9" y="1" width="2.6" height="8"/></svg>' : '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg>';
    play.setAttribute("aria-label", inst.picPlaying ? "Pause" : "Play the steps");
  };
  const go = i => { if (i === item.at) return 0; const from = item.at; item.at = inst.picStep = i; mark(); return P.morphTo(node, item, i, still ? { instant: true } : { from }); };
  const stop = () => { clearTimeout(inst.picTimer); inst.picPlaying = false; mark(); };
  const next = () => { if (!inst.picPlaying) return; if (item.at >= stages.length - 1) { stop(); return; } inst.picTimer = setTimeout(next, go(item.at + 1) + 900); };
  play.onclick = () => {
    if (inst.picPlaying) { stop(); return; }
    inst.picPlaying = true;
    if (item.at >= stages.length - 1) { P.morphTo(node, item, 0, { instant: true }); item.at = inst.picStep = 0; mark(); inst.picTimer = setTimeout(next, 500); }
    else next();
  };
  mark();
}

// a chart's decorative signature touches and the settings that make it move: set on the Canvas, left out of the
// Preview. Touches that tell the reader something (reference and target lines, trend lines, quadrants, call-outs,
// the bell curve, raincloud, rose, spikes) are part of the chart and stay in the Preview
const MOTION_KEYS = new Set(["animDuration", "filterPlay", "autoplay", "loop", "stepMs"]);
const ART_KEYS = new Set(["lineGlow", "fadeFill", "watercolor", "tlComet", "tlPulse", "particles", "cushion", "blend", "cellShape", "dotLook", "swarmShape", "ribbons", "bandLook"]);
function canvasItems(tplKey) {
  const tpl = TEMPLATES[tplKey]; if (!tpl) return [];
  return [...tpl.settings, ...SHARED].flatMap(sec => sec.items.filter(it => ART_KEYS.has(it.key) || MOTION_KEYS.has(it.key)));
}
const signatureItems = tplKey => canvasItems(tplKey).filter(it => !MOTION_KEYS.has(it.key));
// a chart that moves by nature: a bar chart race, or any chart stepping through a filter column (years)
const movesByNature = (tplKey, bindings) => tplKey === "race" || !!(TEMPLATES[tplKey] && TEMPLATES[tplKey].bindings.some(bd => bd.key === "filter") && bindings && bindings.filter != null);
// its motion settings, for the Canvas panel: the race's own, or the filter's (played when the chart comes in)
function motionItems(tplKey, bindings) {
  if (tplKey === "race") return TEMPLATES.race.settings.flatMap(sec => sec.items.filter(it => ["autoplay", "loop", "stepMs"].includes(it.key)))
    .map(it => it.key === "autoplay" ? { ...it, label: "Play when it comes in" } : it);
  if (!movesByNature(tplKey, bindings)) return [];
  return [{ key: "filterAuto", label: "Play through the filter's values when it comes in", type: "toggle", default: true },
    { key: "filterPlay", label: "A play button for readers", type: "toggle", default: true },
    { key: "animDuration", label: "Length of each change (ms)", type: "range", min: 0, max: 2000, step: 50, default: 600 }];
}
// values on a chart (labels, popups) in its value axis's units: "15 min 28 s" rather than 928
function unitsFormat(f, kind) {
  if (!kind || !UNITS()) return f;
  const g = v => isFinite(v) ? UNITS().format(v, kind, "value") : f(v);
  for (const k of Object.keys(f)) g[k] = f[k];
  g.axis = () => v => UNITS().format(v, kind, "tick");
  return g;
}
function schema(tplKey) {
  const tpl = TEMPLATES[tplKey];
  return [...(tpl ? tpl.settings : []), ...SHARED];
}
// the settings panel's groups: the schema regrouped by what each setting is about, for the Preview's and Canvas's
// panels. Axes split into X and Y, colour scales join Colours, header and footer share one group, and Free layout
// goes (its switch sits above the chart). The schema itself stays as it is, so saved projects and the Assistant are
// untouched. Each group: { name, subs: [{ name, items }] }, a sub with no name being the group's plain list
const VAL_ACROSS = new Set(["bar", "race", "dot", "box", "beeswarm"]);
const SCALE_KEYS = new Set(["colorMode", "hue", "divScheme", "lowColor", "midColor", "highColor", "reverse", "steps", "scaleMin", "scaleMax", "stepMethod", "stepEvery", "breaks", "zeroStart", "midpoint"]);
const PULLED_TO_AXES = new Set(["yZero", "logX", "logY"]);
const axisOf = (tplKey, key) => /^x[A-Z]/.test(key) || key === "logX" || key === "catEvery" ? "x" : /^y[A-Z]/.test(key) || key === "logY" ? "y"
  : /^val[A-Z]/.test(key) || key === "zero" ? (VAL_ACROSS.has(tplKey) ? "x" : "y") : "both";
// inside an axis group "X axis: minimum" reads as "Minimum"
const axisLabel = it => ({ ...it, fullLabel: it.label, label: it.label.replace(/^(X|Y|Value|Count|Category) axis:?\s*/i, "").replace(/^Log scale [XY]$/, "Log scale").replace(/^./, c => c.toUpperCase()) });
function panelGroups(tplKey) {
  const tpl = TEMPLATES[tplKey]; if (!tpl) return [];
  const shared = name => SHARED.find(x => x.section === name).items;
  const axes = { both: [], x: [], y: [] }, axisSubs = [], scale = [], legend = [], main = [];
  let signature = null, small = null, hand = null;
  for (const sec of tpl.settings) {
    if (sec.section === "Free layout") continue;
    if (sec.section === "Signature") { signature = sec.items; continue; }
    if (sec.section === "Small charts") { small = sec.items; continue; }
    if (sec.section === "Hand edits") { hand = sec.items.filter(it => it.key !== "freeLayout"); continue; }
    if (sec.section === "Colour scale") { scale.push(...sec.items); continue; }
    if (sec.section === "Time axis" || sec.section === "Height scale") { axisSubs.push({ name: sec.section, items: sec.items }); continue; }
    if (sec.section === "Axes") { for (const it of sec.items) axes[axisOf(tplKey, it.key)].push(it); continue; }
    const items = [];
    for (const it of sec.items) {
      if (PULLED_TO_AXES.has(it.key)) axes[axisOf(tplKey, it.key)].push(it);
      else if (SCALE_KEYS.has(it.key)) scale.push(it);
      else if (it.key === "legendTitle") legend.push(it);
      else items.push(it);
    }
    if (items.length) main.push({ ...sec, items });
  }
  const g = (name, subs) => subs.some(s => s.items.length) ? [{ name, subs: subs.filter(s => s.items.length) }] : [];
  const axis = list => [...list.filter(it => /Title$/.test(it.key)), ...list.filter(it => !/Title$/.test(it.key))].map(axisLabel);
  const [legendFirst, ...legendRest] = shared("Legend & popups");
  return [
    ...main.map(sec => ({ name: sec.section, picture: sec.picture, subs: [{ items: sec.items }] })),
    ...g("Title and footer", [{ name: "Above the chart", items: shared("Header") }, { name: "Below the chart", items: shared("Footer") }]),
    ...g("Fonts", [{ items: shared("Fonts") }]),
    ...g("Axes", [{ name: "Both axes", items: axes.both }, { name: "X axis (across)", items: axis(axes.x) }, { name: "Y axis (up the side)", items: axis(axes.y) }, ...axisSubs]),
    ...g("Colours", scale.length ? [{ name: "Colour scale", items: scale }, { name: "Palette and single colours", items: shared("Colours") }] : [{ items: shared("Colours") }]),
    ...g("Guides and call-outs", [{ items: signature || [] }]),
    ...g("Number format", [{ items: shared("Number format") }]),
    ...g("Legend and popups", [{ items: [legendFirst, ...legend, ...legendRest] }]),
    ...g("Small charts", [{ items: small || [] }]),
    ...g("Hand edits", [{ items: hand || [] }]),
    ...g("Look and size", [{ items: shared("Layout") }]),
  ];
}
function defaults(tplKey) {
  const out = {};
  // a default can depend on the template (a function of it)
  for (const sec of schema(tplKey)) for (const it of sec.items) out[it.key] = typeof it.default === "function" ? it.default(TEMPLATES[tplKey] || {}) : it.default;
  return out;
}

// guess sensible bindings for a template from the column types
// opts.values === false leaves the multi-column slots (Values) empty for the author to pick, as when a sheet is loaded;
// columns already picked there (previous) are kept whenever the sheet still has them
function autoBind(tplKey, data, previous, opts) {
  const tpl = TEMPLATES[tplKey];
  const pickValues = !(opts && opts.values === false);
  const headers = data[0] || [];
  const body = data.slice(1);
  const types = headers.map((_, i) => columnType(body.map(r => r[i])));
  const used = new Set();
  const out = {};
  const isNum = i => types[i] === "number";
  const isText = i => types[i] === "text";
  const isDate = i => types[i] === "date" || types[i] === "year";
  const firstFree = pred => headers.findIndex((_, i) => !used.has(i) && pred(i));
  for (const bd of tpl.bindings) {
    if (bd.optional) { out[bd.key] = bd.type === "columns" ? [] : null; continue; }
    if (bd.type === "columns") {
      const kept = previous && Array.isArray(previous[bd.key]) ? previous[bd.key].filter(i => i < headers.length) : [];
      if (kept.length || !pickValues) { kept.forEach(i => used.add(i)); out[bd.key] = kept; continue; }
      let cols;
      if (bd.prefer === "text") cols = headers.map((_, i) => i).filter(i => !used.has(i) && (isText(i) || isDate(i)));
      else cols = headers.map((_, i) => i).filter(i => !used.has(i) && isNum(i) && !/^(rank|total|#|no\.?)$/i.test(str(headers[i])));
      if (tplKey === "line" || tplKey === "column" || tplKey === "bar") cols = cols.slice(0, 8);
      // never fill a number slot with text columns; an empty slot gives a clearer message
      if (cols.length < (bd.min || 1) && bd.prefer !== "number") cols = headers.map((_, i) => i).filter(i => !used.has(i)).slice(0, Math.max(bd.min || 1, cols.length));
      cols.forEach(i => used.add(i));
      out[bd.key] = cols;
    } else {
      let i = -1;
      if (bd.prefer === "date") i = firstFree(isDate);
      if (i < 0 && (bd.prefer === "text" || bd.prefer === "date" || bd.prefer === "any")) i = firstFree(i2 => isText(i2) || isDate(i2));
      if (i < 0 && bd.prefer === "number") i = firstFree(isNum);
      if (i < 0 && bd.prefer !== "number") i = firstFree(() => true);
      if (i >= 0) used.add(i);
      out[bd.key] = i >= 0 ? i : null;
    }
  }
  if (tplKey === "stream" && pickValues && !(out.values || []).length) {
    const free = i => i !== out.x;
    out.values = headers.map((_, i) => i).filter(i => free(i) && isNum(i) && !/^(rank|total|#|no\.?)$/i.test(str(headers[i])));
    if (!out.values.length) {
      // the text column with a handful of distinct values (2 to 16), as many as possible
      const cand = headers.map((_, i) => i).filter(i => free(i) && isText(i)).map(i => [i, new Set(body.map(r => str(r[i])).filter(Boolean)).size]).filter(([, k]) => k >= 2 && k <= 16);
      const best = d3.greatest(cand, c => c[1]);
      if (best) out.group = best[0];
    }
    return out;
  }
  // keep optional bindings from before when the column still exists
  if (previous) for (const bd of tpl.bindings) if (bd.optional && previous[bd.key] != null && previous[bd.key] < headers.length && !used.has(previous[bd.key])) out[bd.key] = previous[bd.key];
  // a box plot or beeswarm groups by a text column that repeats a handful of values (regions, categories)
  if ((tplKey === "box" || tplKey === "beeswarm") && out.group == null) {
    const cand = headers.map((_, i) => i).filter(i => !used.has(i) && i !== out.label && isText(i))
      .map(i => [i, new Set(body.map(r => str(r[i])).filter(Boolean)).size]).filter(([, k]) => k >= 2 && k <= 12 && k < body.length / 2);
    if (cand.length) out.group = d3.least(cand, c => c[1])[0];
  }
  // a long table (name, year, value): one value column and a column that repeats a handful of years or groups
  if (tpl.bindings.some(bd => bd.key === "series") && out.series == null && (out.values || []).length === 1) {
    const cand = headers.map((_, i) => i).filter(i => !used.has(i) && types[i] !== "number")
      .map(i => [i, new Set(body.map(r => str(r[i])).filter(Boolean)).size]).filter(([, k]) => k >= 2 && k <= 40 && k < body.length);
    const pick = cand.find(([i]) => isDate(i)) || cand[0];
    if (pick) out.series = pick[0];
  }
  return out;
}

// ---- which rows a chart shows (the Rows picker under the columns): all, the largest N names, or names picked by hand.
// Settings: rowsMode ("all" | "top" | "pick"), rowsBy (the column of names, by header; empty = the chart's names),
// rowsTop (N), rowsPick (the names). Rows with the same name (a long table) are kept or left out together.
const ROW_KEYS = ["rowsMode", "rowsBy", "rowsTop", "rowsPick"];
function rowsNameCol(headers, b, s) {
  const i = s.rowsBy ? headers.indexOf(s.rowsBy) : -1;
  return i >= 0 ? i : [b.label, b.group, b.series, b.x, b.source].find(v => v != null) ?? 0;
}
// the column that ranks "the largest": the chart's (first) value
const rowsValueCol = b => [b.value, ...(b.values || []), b.y, b.high, b.size].find(v => v != null) ?? null;
function pickRows(rows, headers, b, s) {
  const mode = s.rowsMode || "all";
  if (mode === "all") return rows;
  const by = rowsNameCol(headers, b, s), name = r => str(r[by]);
  if (mode === "pick") {
    const keep = new Set(s.rowsPick || []);
    return keep.size ? rows.filter(r => keep.has(name(r))) : rows;
  }
  const vc = rowsValueCol(b), n = Math.floor(+s.rowsTop);
  if (vc == null || !(n > 0)) return rows;
  const tot = d3.rollup(rows, rr => d3.sum(rr, r => { const v = parseNum(r[vc]); return Number.isFinite(v) ? v : 0; }), name);
  const keep = new Set([...tot].filter(d => d[0] !== "").sort((a, c) => c[1] - a[1]).slice(0, n).map(d => d[0]));
  return rows.filter(r => keep.has(name(r)));
}

// problems worth telling the author about; the editor shows them under the bindings
function check(project) {
  const tpl = TEMPLATES[project.template];
  const msgs = [];
  if (!tpl) return ["Unknown template."];
  const headers = project.data[0] || [];
  const body = project.data.slice(1);
  for (const bd of tpl.bindings) {
    const v = project.bindings[bd.key];
    const cols = Array.isArray(v) ? v : v == null ? [] : [v];
    if (!bd.optional && !cols.length) msgs.push(`Choose a column for “${bd.label}”.`);
    if (bd.type === "columns" && bd.min && cols.length && cols.length < bd.min) msgs.push(`“${bd.label}” needs at least ${bd.min} columns.`);
    if (bd.prefer === "number" && !bd.allowText) for (const c of cols) {
      const bad = body.filter(r => str(r[c]) && isNaN(parseNum(r[c]))).length;
      if (bad) msgs.push(`Column ${colName(c)} (${str(headers[c]) || "untitled"}) has ${bad} cell${bad > 1 ? "s" : ""} that aren't numbers; they are skipped.`);
    }
  }
  // names a map can't place
  const [shapes, indexOf, place] = { map: ["india", stateIndex, "an Indian state or UT"], world: ["world", countryIndex, "a country"] }[project.template] || [];
  if (shapes && project.bindings.label != null && global.FL_GEO && global.FL_GEO[shapes]) {
    const index = indexOf(global.FL_GEO[shapes]), c = project.bindings.label;
    const unknown = [...new Set(body.map(r => str(r[c])).filter(n => n && !index(n) && !index.skip(n)))];
    if (unknown.length) msgs.push(`${unknown.length} name${unknown.length > 1 ? "s don't" : " doesn't"} match ${place} and ${unknown.length > 1 ? "are" : "is"} left off the map: ${unknown.slice(0, 6).join(", ")}${unknown.length > 6 ? "…" : ""}.`);
  }
  if (project.template === "stream" && project.bindings.group == null && !(project.bindings.values || []).length)
    msgs.push("Pick number columns under “Values” (a table already counted), or a column under “Or: streams from this column” to count rows per period.");
  // pie values that are already percentages make "Value" and "Percent" labels identical
  if (project.template === "pie" && project.bindings.value != null) {
    const s = { ...defaults("pie"), ...project.settings };
    const sum = d3.sum(body, r => Math.max(0, parseNum(r[project.bindings.value]) || 0));
    if (/value/.test(s.sliceLabels) && /%/.test(s.suffix || "") && Math.abs(sum - 100) < 0.6)
      msgs.push(`The values in column ${colName(project.bindings.value)} already add up to 100 and the number format adds “%”, so value labels look the same as percent labels. Put the original amounts in the sheet (and clear the % suffix under Number format) to show them.`);
  }
  return msgs;
}

// ------------------------------------------------------------------ the shell: header, controls, legend, plot, footer
const CSS = `
.fl-root{box-sizing:border-box;position:relative;display:flex;flex-direction:column;color:var(--fl-ink);background:var(--fl-bg);font-family:var(--fl-font);font-size:var(--fl-fs);line-height:1.35;-webkit-font-smoothing:antialiased}
.fl-root *{box-sizing:border-box}
.fl-header{margin-bottom:.9em}
.fl-header:empty{display:none}
.fl-kicker{font-size:.8em;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--fl-accent);margin-bottom:.35em}
.fl-title{font-size:1.6em;font-weight:750;line-height:1.18;margin:0;letter-spacing:-.01em;text-wrap:balance}
.fl-subtitle{font-size:1em;color:var(--fl-ink2);margin:.4em 0 0;white-space:pre-line;text-wrap:pretty}
.fl-controls{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:.8em}
.fl-controls:empty{display:none}
.fl-steps{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.fl-btn{font:inherit;font-size:.86em;border:1px solid var(--fl-grid);background:transparent;color:var(--fl-ink2);border-radius:999px;padding:.32em .9em;cursor:pointer;line-height:1.3}
.fl-btn:hover{background:var(--fl-btn)}
.fl-btn[aria-pressed=true]{background:var(--fl-ink);color:var(--fl-surface);border-color:var(--fl-ink)}
.fl-btn:focus-visible,.fl-select:focus-visible,.fl-range:focus-visible{outline:2px solid var(--fl-accent);outline-offset:2px}
.fl-select{font:inherit;font-size:.9em;padding:.3em .6em;border-radius:6px;border:1px solid var(--fl-grid);background:var(--fl-surface);color:var(--fl-ink)}
.fl-play{width:2.2em;height:2.2em;border-radius:50%;border:0;background:var(--fl-ink);color:var(--fl-surface);cursor:pointer;display:grid;place-items:center;flex:none}
.fl-play svg{width:.9em;height:.9em;fill:currentColor}
.fl-range{flex:1;min-width:120px;accent-color:var(--fl-ink)}
.fl-period{font-variant-numeric:tabular-nums;font-weight:700;min-width:4em;text-align:right;color:var(--fl-ink2)}
.fl-legend{display:flex;flex-wrap:wrap;gap:.3em 1.1em;margin-bottom:.8em;font-size:.88em;color:var(--fl-ink2)}
.fl-legend:empty{display:none}
.fl-legend.bottom{order:5;margin:.8em 0 0}
.fl-li{display:inline-flex;align-items:center;gap:.45em}
.fl-sw{width:.8em;height:.8em;border-radius:3px;flex:none}
.fl-sw.line{height:3px;width:1.1em;border-radius:2px}
.fl-sw.dot{border-radius:50%}
.fl-plot{position:relative;min-height:0}
.fl-grid{position:absolute;left:0;top:0;pointer-events:none;z-index:1;background-image:linear-gradient(to right,rgba(42,120,214,.22) 1px,transparent 1px),linear-gradient(to bottom,rgba(42,120,214,.22) 1px,transparent 1px)}
.fl-grid[hidden]{display:none}
.fl-plot.fill{flex:1}
.fl-plot svg{display:block;overflow:visible}
.fl-plot text{font-family:var(--fl-font)}
.fl-title{font-family:var(--fl-font-title,var(--fl-font))}
.fl-kicker,.fl-subtitle{font-family:var(--fl-font-sub,var(--fl-font))}
.fl-legend{font-family:var(--fl-font-legend,var(--fl-font))}
.fl-footer{font-family:var(--fl-font-foot,var(--fl-font))}
.fl-plot text[data-part^="vlabel|"],.fl-plot [data-part^="vlabel|"] text,.fl-plot text[data-lk],.fl-plot [data-lk] text,.fl-plot text[data-part^="tname|"],.fl-plot text[data-part^="tvalue|"],.fl-plot text[data-part^="slabel|"],.fl-plot text[data-part^="sname|"],.fl-plot text.lab,.fl-plot .lab text,.fl-plot text.val,.fl-plot text.name,.fl-plot .card text{font-family:var(--fl-font-labels,var(--fl-font))}
.fl-plot text[data-part^="tick|"],.fl-plot [data-part^="tick|"] text,.fl-plot .tick text,.fl-plot text[data-part^="cat|"],.fl-plot [data-part^="cat|"] text,.fl-plot text.vtitle,.fl-plot text.xtitle,.fl-plot text.ytitle,.fl-plot .vtitle text,.fl-plot .xtitle text,.fl-plot .ytitle text{font-family:var(--fl-font-axis,var(--fl-font))}
.fl-root[data-fnotes] .fl-note-box,.fl-root[data-fnotes] .fl-notes-layer text{font-family:var(--fl-font-notes)}
.fl-msg{display:grid;place-items:center;min-height:200px;color:var(--fl-muted);font-size:.95em;text-align:center;padding:1em;border:1px dashed var(--fl-grid);border-radius:8px}
.fl-footer{order:6;margin-top:.9em;font-size:.78em;color:var(--fl-muted);display:flex;flex-wrap:wrap;gap:.2em .9em}
.fl-footer:empty{display:none}
.fl-footer a{color:inherit}
.fl-note{flex-basis:100%;white-space:pre-line}
.fl-tip{position:absolute;z-index:10;pointer-events:none;min-width:140px;max-width:260px;background:var(--fl-tipbg);color:var(--fl-tipink);border:1px solid var(--fl-tipline);border-radius:8px;padding:.55em .7em;font-size:.82em;box-shadow:0 6px 22px rgba(0,0,0,.18);opacity:0;transition:opacity .12s}
.fl-tip.on{opacity:1}
.fl-plot g.card.has-story,.fl-plot g.dot.has-story{cursor:pointer}
.fl-plot g.card.has-story:focus{outline:none}
.fl-plot g.card.has-story:focus-visible rect.cbox,.fl-plot g.card.story-on rect.cbox{stroke:var(--fl-ink2);stroke-width:2}
.fl-story-wrap{position:fixed;inset:0;z-index:1000;font-family:var(--fl-font);-webkit-text-size-adjust:100%}
.fl-story-back{position:absolute;inset:0;background:rgba(0,0,0,.35)}
.fl-story{position:absolute;top:0;right:0;bottom:0;width:min(440px,100%);display:flex;flex-direction:column;background:var(--fl-surface);color:var(--fl-ink);box-shadow:-8px 0 30px rgba(0,0,0,.2);animation:fl-story-in .2s ease-out}
.fl-story-body{flex:1;overflow:auto;overscroll-behavior:contain;padding:20px 22px 14px}
.fl-story-photo{display:block;width:calc(100% + 44px);max-height:240px;object-fit:cover;margin:-20px -22px 14px}
.fl-story-meta{display:flex;flex-wrap:wrap;align-items:center;gap:.4em .8em;font-size:13px;color:var(--fl-muted);margin-bottom:8px}
.fl-story-badge{color:#fff;font-weight:700;font-size:12px;border-radius:999px;padding:2px 9px}
.fl-story h2{margin:0 0 3px;font-size:21px;line-height:1.25}
.fl-story-sub{color:var(--fl-ink2);font-weight:500;margin-bottom:12px}
.fl-story-text p{margin:0 0 12px;font-size:16px;line-height:1.55}
.fl-story-facts{font-size:13px;line-height:1.55;color:var(--fl-muted);border-top:1px solid var(--fl-grid);padding-top:10px;margin-top:4px}
.fl-story-facts b{color:var(--fl-ink2);font-weight:600}
.fl-story-src{font-size:12px;color:var(--fl-muted);margin-top:10px}
.fl-story-nav{display:flex;align-items:center;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--fl-grid)}
.fl-story-nav button{font:inherit;font-size:14px;font-weight:600;padding:9px 14px;border-radius:9px;border:1px solid var(--fl-grid);background:var(--fl-surface);color:var(--fl-ink);cursor:pointer}
.fl-story-nav button:disabled{opacity:.35;cursor:default}
.fl-story-pos{flex:1;text-align:center;font-size:13px;color:var(--fl-muted)}
.fl-story-x{position:absolute;top:10px;right:10px;z-index:1;width:36px;height:36px;border:0;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:22px;line-height:1;cursor:pointer}
@keyframes fl-story-in{from{transform:translateX(30px);opacity:0}}
@keyframes fl-story-up{from{transform:translateY(40px);opacity:0}}
@media (max-width:640px){.fl-story{top:auto;left:0;width:auto;max-height:88vh;border-radius:16px 16px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.2);animation-name:fl-story-up}.fl-story-photo{border-radius:16px 16px 0 0}}
@media (prefers-reduced-motion:reduce){.fl-story{animation:none}}
.fl-tip-h{font-weight:700;margin-bottom:.15em;display:flex;align-items:center;gap:.4em}
.fl-tip-s{color:var(--fl-tipmuted);margin-bottom:.35em;font-size:.95em}
.fl-tip-r{display:grid;grid-template-columns:auto 1fr auto;gap:.15em .5em;align-items:center}
.fl-tip-k{width:12px;height:3px;border-radius:2px}
.fl-tip-k.box{height:10px;width:10px;border-radius:2px}
.fl-tip-n{color:var(--fl-tipmuted)}
.fl-tip-v{font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
.fl-tip-r .on{font-weight:800;color:var(--fl-tipink)}
.fl-plot path.seg,.fl-plot .cell rect,.fl-plot .node rect,.fl-plot g.bar path{transition:filter .12s}
.fl-plot .hov{filter:brightness(1.12) saturate(1.05)}
.fl-edit [data-lk]{cursor:move}
.fl-edit [data-lk]:hover{filter:drop-shadow(0 0 1.5px var(--fl-accent))}
.fl-dragging,.fl-dragging *{cursor:grabbing!important;user-select:none}
.fl-axhit{cursor:pointer}
.fl-edit [data-ck],.fl-edit .fl-li{cursor:pointer}
.fl-edit .overlay{cursor:crosshair}
.fl-colpop{width:248px}
.fl-colpop label.scope{display:flex;grid-template-columns:none;gap:7px;margin:3px 0;color:var(--fl-tipink);cursor:pointer}
.fl-colpop label.scope input{width:auto;margin:0}
.fl-colpop-for{color:var(--fl-tipmuted);margin:-4px 0 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fl-sws{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;margin:8px 0}
.fl-sws button{aspect-ratio:1;border-radius:5px;border:1px solid rgba(127,127,127,.35);cursor:pointer;padding:0}
.fl-sws button:hover{transform:scale(1.12)}
.fl-sws button.on{outline:2px solid var(--fl-tipink);outline-offset:1px}
.fl-colrow{display:flex;gap:6px;align-items:center}
.fl-colrow input[type=color]{width:34px;height:28px;padding:0 2px;border:1px solid var(--fl-tipline);border-radius:6px;background:transparent;cursor:pointer}
.fl-colrow input[type=text]{flex:1;font:inherit;font-family:Consolas,monospace;padding:4px 7px;border-radius:6px;border:1px solid var(--fl-tipline);background:transparent;color:var(--fl-tipink)}
.fl-colrow input.bad{border-color:#e34948}
.fl-axhit:hover{fill:var(--fl-grid);fill-opacity:.45}
.fl-axpop{position:absolute;z-index:20;width:232px;background:var(--fl-tipbg);color:var(--fl-tipink);border:1px solid var(--fl-tipline);border-radius:10px;padding:10px 12px 12px;box-shadow:0 8px 28px rgba(0,0,0,.22);font-size:13px;text-align:left}
.fl-axpop[hidden]{display:none}
.fl-axpop-h{font-weight:700;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center}
.fl-axpop-h button{border:0;background:none;color:var(--fl-tipmuted);cursor:pointer;font-size:15px;padding:0 2px}
.fl-axpop label{display:grid;grid-template-columns:52px 1fr;align-items:center;gap:8px;margin:5px 0;color:var(--fl-tipmuted)}
.fl-axpop input{font:inherit;width:100%;padding:4px 7px;border-radius:6px;border:1px solid var(--fl-tipline);background:transparent;color:var(--fl-tipink)}
.fl-axpop input:focus{outline:2px solid var(--fl-accent);outline-offset:0}
.fl-axpop input.bad{border-color:#e34948;outline-color:#e34948}
.fl-axpop-b{display:flex;gap:6px;justify-content:flex-end;margin-top:10px}
.fl-axpop-b button{font:inherit;font-size:12.5px;border-radius:6px;padding:4px 10px;cursor:pointer;border:1px solid var(--fl-tipline);background:transparent;color:var(--fl-tipink)}
.fl-axpop-b button.go{background:var(--fl-accent);border-color:var(--fl-accent);color:#fff;font-weight:600}
.fl-axpop small{display:block;color:var(--fl-tipmuted);font-size:11.5px;margin-top:6px}
.fl-axpop-c{display:flex;gap:4px;margin-top:6px}
.fl-axpop-c button{flex:1;font:inherit;font-size:12px;border-radius:6px;padding:4px 6px;cursor:pointer;border:1px solid var(--fl-tipline);background:transparent;color:var(--fl-tipink)}
.fl-axpop-c button.on{border-color:var(--fl-accent);color:var(--fl-accent);font-weight:600}
.tl-tools{position:absolute;z-index:15;display:flex;gap:4px;align-items:center;background:var(--fl-tipbg);color:var(--fl-tipink);border:1px solid var(--fl-tipline);border-radius:9px;padding:4px 5px 4px 9px;box-shadow:0 6px 20px rgba(0,0,0,.18);font-size:12px;white-space:nowrap}
.tl-tools[hidden]{display:none}
.tl-tools b{max-width:170px;overflow:hidden;text-overflow:ellipsis;margin-right:4px}
.tl-tools button{font:inherit;border:1px solid var(--fl-tipline);background:transparent;color:inherit;border-radius:6px;padding:3px 8px;cursor:pointer}
.tl-tools button:hover{background:var(--fl-btn)}
.tl-tools button.x{border:0;color:var(--fl-tipmuted)}
.tl-tools small{color:var(--fl-tipmuted);margin:0 4px 0 6px;font-size:11px}
.fl-plot .tl-lsel{filter:drop-shadow(0 0 1.5px var(--fl-accent)) drop-shadow(0 0 1.5px var(--fl-accent))}
.fl-plot text.tl-lsel{fill:var(--fl-accent)}
.fl-plot .tl-csel .cbox{stroke:var(--fl-accent);stroke-width:2.5px}
.fl-plot .dot.tl-csel circle{stroke:var(--fl-accent)}
.fl-free [data-part]{cursor:move}
.fl-plot .fl-psel{filter:drop-shadow(0 0 1.5px var(--fl-accent)) drop-shadow(0 0 1.5px var(--fl-accent))}
.fl-free .fl-axhit{pointer-events:none}
.fl-pmenu{flex-direction:column;align-items:stretch;padding:4px}
.fl-pmenu button{text-align:left}
.fl-pbox input[type=color]{width:30px;height:24px;padding:0 2px;border:1px solid var(--fl-tipline);border-radius:6px;background:transparent;cursor:pointer}
.fl-pbox-sw{display:inline-flex;gap:3px;align-items:center}
.fl-pbox .fl-pbox-font{font:inherit;font-size:12.5px;max-width:170px;padding:3px 4px;border:1px solid var(--fl-tipline);border-radius:6px;background:var(--fl-surface);color:inherit}
.fl-pbox .fl-pbox-all{font-size:12px;white-space:nowrap;display:inline-flex;align-items:center;gap:3px}
.fl-pbox .fl-pbox-sw button{width:18px;height:18px;padding:0;border-radius:5px;border:1px solid rgba(128,128,128,.45);cursor:pointer}
.fl-pbox .fl-pbox-sw button[aria-pressed="true"]{outline:2px solid currentColor;outline-offset:1px}
.tl-tools input{font:inherit;padding:3px 6px;border:1px solid var(--fl-tipline);border-radius:6px;background:transparent;color:inherit;min-width:0}
.tl-edit{position:absolute;z-index:16;font-family:var(--fl-font);color:var(--fl-ink);background:var(--fl-surface);border:2px solid var(--fl-accent);border-radius:6px;padding:2px 5px;box-shadow:0 4px 14px rgba(0,0,0,.18);outline:none;resize:vertical;line-height:1.3}
.fl-notes-layer{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.fl-edit .fl-notes-layer .fl-note-g{pointer-events:auto}
.fl-noting,.fl-noting .fl-plot svg{cursor:crosshair}
.fl-note-edit{position:absolute;z-index:20;margin:0;padding:4px 6px;border:0;border-radius:5px;outline:2px solid var(--fl-accent);background:var(--fl-surface,#fff);color:var(--fl-ink);line-height:1.25;resize:none;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,.15)}
.fl-edit .fl-note-g:hover .fl-note-box{filter:drop-shadow(0 0 1.5px var(--fl-accent))}
.fl-edit .fl-note-g .fl-note-bend,.fl-edit .fl-note-g .fl-band-edge{opacity:0;transition:opacity .15s}
.fl-edit .fl-note-g:hover .fl-note-bend{opacity:1}
.fl-edit .fl-note-g:hover .fl-band-edge{opacity:.5}
.fl-edit [contenteditable]{outline:none;border-radius:4px;cursor:text}
.fl-edit [contenteditable]:hover{box-shadow:0 0 0 1px var(--fl-grid)}
.fl-edit [contenteditable]:focus{box-shadow:0 0 0 2px var(--fl-accent)}
`;
function injectCSS() {
  if (document.getElementById("fl-style")) return;
  const st = document.createElement("style"); st.id = "fl-style"; st.textContent = CSS; document.head.appendChild(st);
}

function el(tag, cls, parent) { const n = document.createElement(tag); if (cls) n.className = cls; if (parent) parent.appendChild(n); return n; }

// what Ctrl+C took in a chart's editor, for Ctrl+V (in this chart or another): a note, or a part's colour
let CLIP = null;
function mount(host, project, opts) {
  injectCSS();
  // (settings saved before the two kinds of notes had names of their own read as they were meant)
  if (project && project.settings) project = { ...project, settings: migrateNotes(project.settings) };
  opts = opts || {};
  const root = el("div", "fl-root", host);
  const header = el("header", "fl-header", root);
  const controls = el("div", "fl-controls", root);
  const legend = el("div", "fl-legend", root);
  const plot = el("div", "fl-plot", root);
  const footer = el("footer", "fl-footer", root);
  const svgEl = d3.select(plot).append("svg").attr("xmlns", "http://www.w3.org/2000/svg");
  const tipEl = el("div", "fl-tip", plot);
  tipEl.setAttribute("role", "status");
  const inst = { root, project: null, first: true, filterValue: null, tpl: null, race: null, opts, axes: {} };
  // a picture's moved parts and notes are placed in its own pixels: where it sat on the card and how big it was go
  // with each save of them (settings.picRef), so the Canvas, which draws it at another size, puts them in the same places
  function picRef() {
    const t = TEMPLATES[inst.tpl], pic = svgEl.select(":scope > svg.fl-pic").node(); if (!t || !t.picture || !pic) return null;
    const C = cardBox(), P = plotBox(), w = +pic.getAttribute("width"), h = +pic.getAttribute("height");
    if (!C.r.width || !P.r.width || !(w > 0) || !(h > 0)) return null;
    const rd = v => Math.round(v * 100) / 100;
    return { w: rd(w), h: rd(h), x: rd((P.r.left - C.r.left) * C.k), y: rd((P.r.top - C.r.top) * C.k), u: rd(C.k / P.k), cw: rd(C.W), ch: rd(C.H) };
  }
  if (opts.onSettings) { const onS = opts.onSettings; opts.onSettings = patch => { const r = patch && (patch.parts || patch.notes) && picRef(); onS(r ? { ...patch, picRef: r } : patch); }; }
  const uid = "fl" + Math.random().toString(36).slice(2, 8);
  const axPop = el("div", "fl-axpop", plot);
  axPop.hidden = true;

  // ---- editor-only interactions: double-click an axis to set its range, drag a label to move it.
  // Both report back through opts.onSettings(patch); embeds have neither.
  function axisHit(key, x, y, w, h, label, scale, keys) {
    // dir: which way the axis runs (its hit area is long that way), for setting it from a box drawn on the chart
    inst.axes[key] = { label, scale, keys, dir: w == null ? null : w >= h ? "x" : "y" };
    if (!opts.editable || w == null) return;
    const r = layer(svgEl, "axhit-" + key, "rect").classed("fl-axhit", true)
      .attr("x", x).attr("y", y).attr("width", Math.max(0, w)).attr("height", Math.max(0, h)).attr("fill", "transparent").raise()
      .on("click", ev => { ev.stopPropagation(); clearTimeout(inst.axisClickT); inst.axisClickT = setTimeout(() => { if (opts.onPart) opts.onPart("axis", ev, key); }, 260); })
      .on("dblclick", ev => { ev.preventDefault(); ev.stopPropagation(); clearTimeout(inst.axisClickT); openAxisPop(key, ev); });
    r.selectAll("title").data([0]).join("title").text(`${label}: click for its options, double-click for the range`);
  }
  function closeAxisPop() { axPop.hidden = true; global.removeEventListener("pointerdown", outside, true); }
  function outside(ev) { if (!axPop.contains(ev.target)) closeAxisPop(); }
  function openAxisPop(key, ev) {
    inst.popAt = Date.now();
    const ax = inst.axes[key], s = inst.s;
    tip.hide();
    axPop.textContent = "";
    const head = el("div", "fl-axpop-h", axPop);
    head.appendChild(document.createTextNode(ax.label + " range"));
    const x = el("button", "", head); x.type = "button"; x.textContent = "\u2715"; x.setAttribute("aria-label", "Close"); x.onclick = closeAxisPop;
    const [d0, d1] = ax.scale.domain();
    const tk = ticksOf(ax.scale, 5);
    const plain = v => String(+(+v).toPrecision(6));
    const isLog = typeof ax.scale.base === "function";
    const K = k => ax.keys ? ax.keys[k] : key + k;
    const fields = [["Min", "From", plain(d0)], ["Max", "To", plain(d1)], ["Step", ax.keys ? "Every" : "Step", isLog ? "log scale" : tk.length > 1 ? plain(tk[1] - tk[0]) : ""]].map(([k, name, ph]) => {
      const lab = el("label", "", axPop);
      lab.appendChild(document.createTextNode(name));
      const inp = el("input", "", lab); inp.type = "text"; inp.inputMode = "decimal"; inp.value = s[K(k)] ?? ""; inp.placeholder = ph; inp.spellcheck = false;
      return [k, inp];
    });
    el("small", "", axPop).textContent = "Leave a box empty for automatic.";
    // the scale choices beside the range, applied at once: log scale, and what a filter button does to the axis
    const has = k => (TEMPLATES[inst.tpl]?.settings || []).some(sec => sec.items.some(it => it.key === k));
    const choice = (k, opts_) => {
      const row = el("div", "fl-axpop-c", axPop);
      for (const [v, text] of opts_) {
        const bt = el("button", s[k] === v ? "on" : "", row); bt.type = "button"; bt.textContent = text;
        bt.onclick = () => { closeAxisPop(); if (opts.onSettings) opts.onSettings({ [k]: v }); };
      }
    };
    const logKey = key === "val" ? "logY" : key === "x" ? "logX" : null;
    if (logKey && has(logKey)) choice(logKey, [[false, "Even steps"], [true, "Log scale"]]);
    if (inst.hasFilter && has("filterScale")) {
      el("small", "", axPop).textContent = "When a filter button is picked:";
      choice("filterScale", [["fit", "Fit what is shown"], ["same", "Same for every button"]]);
    }
    const btns = el("div", "fl-axpop-b", axPop);
    const auto = el("button", "", btns); auto.type = "button"; auto.textContent = "Automatic";
    const go = el("button", "go", btns); go.type = "button"; go.textContent = "Apply";
    const apply = clear => {
      const patch = {};
      let ok = true;
      for (const [k, inp] of fields) {
        const v = clear ? "" : inp.value.trim();
        const bad = v !== "" && (numOrNull(v) == null || (k === "Step" && numOrNull(v) <= 0));
        inp.classList.toggle("bad", bad);
        if (bad) ok = false;
        patch[K(k)] = v;
      }
      if (ax.keys) Object.assign(patch, clear ? ax.keys.unset : ax.keys.set);
      // a step typed in the box can switch the chart to that step (the timeline's Marks → Custom)
      if (ax.keys && ax.keys.stepSet && !clear && patch[K("Step")] !== "") Object.assign(patch, ax.keys.stepSet);
      const mn = numOrNull(patch[K("Min")]), mx = numOrNull(patch[K("Max")]);
      if (!clear && mn != null && mx != null && mn >= mx) { fields[1][1].classList.add("bad"); ok = false; }
      if (!ok) return;
      closeAxisPop();
      if (opts.onSettings) opts.onSettings(patch);
    };
    auto.onclick = () => apply(true);
    go.onclick = () => apply(false);
    fields.forEach(([, inp]) => inp.addEventListener("keydown", e => { if (e.key === "Enter") apply(false); else if (e.key === "Escape") closeAxisPop(); }));
    axPop.hidden = false;
    const pr = plot.getBoundingClientRect(), k = pr.width / plot.offsetWidth || 1;
    const px = (ev.clientX - pr.left) / k, py = (ev.clientY - pr.top) / k;
    axPop.style.left = Math.max(0, Math.min(plot.offsetWidth - axPop.offsetWidth, px + 8)) + "px";
    axPop.style.top = Math.max(-40, Math.min(plot.offsetHeight - axPop.offsetHeight, py + 8)) + "px";
    fields[0][1].focus();
    setTimeout(() => global.addEventListener("pointerdown", outside, true), 0);
  }
  const colPop = el("div", "fl-axpop fl-colpop", plot);
  colPop.hidden = true;
  function closeColPop() { colPop.hidden = true; global.removeEventListener("pointerdown", outsideCol, true); }
  function outsideCol(ev) { if (!colPop.contains(ev.target)) closeColPop(); }
  // ck: the colour group the mark belongs to (a series, a category, or "__single" = every mark);
  // ck2: the single item, when colouring just that one makes sense
  function openColorPop(ck, ck2, ev, current) {
    if (!opts.editable || ck == null) return;
    inst.popAt = Date.now();
    closeAxisPop(); tip.hide();
    const s = inst.s, theme = THEMES[s.theme] || THEMES.light;
    colPop.textContent = "";
    const head = el("div", "fl-axpop-h", colPop);
    head.appendChild(document.createTextNode("Colour"));
    const x = el("button", "", head); x.type = "button"; x.textContent = "\u2715"; x.setAttribute("aria-label", "Close"); x.onclick = closeColPop;
    let scope = ck;
    const nameOf = k => k === "__single" ? "every mark" : `\u201c${k}\u201d`;
    if (ck2 && ck2 !== ck) {
      for (const [k, text] of [[ck, ck === "__single" ? "Every mark" : `All of ${nameOf(ck)}`], [ck2, `Only ${nameOf(ck2)}`]]) {
        const lab = el("label", "scope", colPop);
        const r = el("input", "", lab); r.type = "radio"; r.name = "flscope"; r.checked = k === scope; r.onchange = () => { scope = k; };
        lab.appendChild(document.createTextNode(text));
      }
    } else el("div", "fl-colpop-for", colPop).textContent = ck === "__single" ? "Every mark" : String(ck);
    const cur = (d3.color(current || "") || d3.color(inst.pal[0])).formatHex();
    const sw = el("div", "fl-sws", colPop);
    const choices = [...new Set([...inst.pal, ...theme.pal, ...theme.ext, theme.ink, theme.ink2, theme.muted, theme.other].map(c => d3.color(c).formatHex()))];
    for (const c of choices) {
      const bt = el("button", c === cur ? "on" : "", sw); bt.type = "button"; bt.style.background = c; bt.title = c; bt.setAttribute("aria-label", c);
      bt.onclick = () => apply(c);
    }
    const row = el("div", "fl-colrow", colPop);
    const picker = el("input", "", row); picker.type = "color"; picker.value = cur; picker.setAttribute("aria-label", "Pick any colour");
    const hex = el("input", "", row); hex.type = "text"; hex.value = cur; hex.spellcheck = false; hex.setAttribute("aria-label", "Hex colour");
    picker.oninput = () => { hex.value = picker.value; };
    const btns = el("div", "fl-axpop-b", colPop);
    const auto = el("button", "", btns); auto.type = "button"; auto.textContent = "Automatic";
    const go = el("button", "go", btns); go.type = "button"; go.textContent = "Apply";
    function apply(c) {
      if (c !== null) {
        const m = String(c).trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (!m) { hex.classList.add("bad"); return; }
        c = "#" + m[1].toLowerCase();
      }
      closeColPop();
      const disp = scope === "__single" ? "*" : String(scope), k = disp.toLowerCase();
      const lines = String(s.colorOverrides || "").split("\n").filter(l => l.trim());
      const keep = lines.filter(l => { const mm = l.match(/^\s*(.+?)\s*[:=]\s*#?[0-9a-f]{3}(?:[0-9a-f]{3})?\s*$/i); return !mm || mm[1].toLowerCase() !== k; });
      if (c) keep.push(`${disp}: ${c}`);
      if (opts.onSettings) opts.onSettings({ colorOverrides: keep.join("\n") });
    }
    auto.onclick = () => apply(null);
    go.onclick = () => apply(hex.value);
    hex.addEventListener("keydown", e => { if (e.key === "Enter") apply(hex.value); else if (e.key === "Escape") closeColPop(); });
    colPop.hidden = false;
    const pr = plot.getBoundingClientRect(), k = pr.width / plot.offsetWidth || 1;
    const px = (ev.clientX - pr.left) / k, py = (ev.clientY - pr.top) / k;
    colPop.style.left = Math.max(0, Math.min(plot.offsetWidth - colPop.offsetWidth, px + 10)) + "px";
    colPop.style.top = Math.max(0, Math.min(Math.max(0, plot.offsetHeight - colPop.offsetHeight), py + 10)) + "px";
    setTimeout(() => global.addEventListener("pointerdown", outsideCol, true), 0);
  }
  svgEl.on("click.color", ev => {
    if (!opts.editable || (inst.s && inst.s.freeLayout)) return;
    const target = ev.target.closest && ev.target.closest("[data-ck]");
    if (!target || target.closest("[data-lk]")) return;
    const filled = target.getAttribute("fill") ? target : target.querySelector("[fill]");
    openColorPop(target.getAttribute("data-ck"), target.getAttribute("data-ck2"), ev, filled && filled.getAttribute("fill"));
  });
  const sameKey = key => [...svgEl.node().querySelectorAll("[data-lk]")].filter(n => n.getAttribute("data-lk") === key);
  function applyOffsets() {
    const offs = (inst.s && inst.s.labelOffsets) || {};
    svgEl.selectAll("[data-lk]").each(function () { const o = offs[this.getAttribute("data-lk")]; this.style.translate = o ? `${o[0]}px ${o[1]}px` : ""; });
  }
  // ---- free layout: any part a template tags (data-part="kind|id", data-move="x|y|xy|none") can be moved, recoloured,
  // renamed or hidden. Overrides live in settings.parts and are applied after every draw, in guided mode too, so
  // guided keeps what was done. Editing them needs Free layout on (settings.freeLayout) in the editor.
  inst.selParts = inst.selParts || new Set();
  const partNodes = () => [...svgEl.node().querySelectorAll("[data-part]")];
  const partsOf = () => (inst.s && inst.s.parts && typeof inst.s.parts === "object") ? inst.s.parts : {};
  const freeOn = () => !!(opts.editable && opts.onSettings && inst.s && inst.s.freeLayout);
  // the grid's spacing while Free layout is on (0: none); set by the editor, kept off the chart's settings
  const gridOf = () => freeOn() ? Math.max(0, +inst.freeGrid || 0) : 0;
  inst.setFreeGrid = n => { if ((+inst.freeGrid || 0) === (+n || 0)) return; inst.freeGrid = +n || 0; applyParts(); };
  // parts the template didn't tag itself: any label that can be dragged (moves freely) and any coloured mark (a line,
  // point, slice, cell, node, flow, state, stream: recolour, hide, select all like it; it stays where the data put it)
  function autoTagParts() {
    const node = svgEl.node();
    // (names given here before are taken off first: an update can change what a mark is called, when the colours go
    // by another column or a label belongs to another row, and a name left from before would point at the wrong part)
    for (const n of node.querySelectorAll("[data-part]")) if (n.__autoPart) { n.removeAttribute("data-part"); n.__autoPart = false; }
    for (const n of node.querySelectorAll("[data-lk]:not([data-part])")) { n.setAttribute("data-part", "label|" + n.getAttribute("data-lk")); n.setAttribute("data-move", "xy"); n.__autoPart = true; }
    const seen = new Map();
    for (const n of node.querySelectorAll("[data-ck]:not([data-part])")) {
      if (n.closest("[data-part]") && n.closest("[data-part]") !== n) continue;
      const base = `mark|${n.getAttribute("data-ck")}|${n.getAttribute("data-ck2") || ""}`, k = seen.get(base) || 0;
      seen.set(base, k + 1);
      n.setAttribute("data-part", k ? `${base}|${k}` : base); n.setAttribute("data-move", "none"); n.__autoPart = true;
    }
  }
  // a colour for a part: shapes take it as fill, lines (no fill) as stroke, a group passes it to its shapes
  function paintPart(n, c) {
    const shapes = n.tagName === "g" ? [...n.querySelectorAll("path,rect,circle,ellipse,polygon,line,text")] : [n];
    for (const m of shapes) {
      const noFill = (m.getAttribute("fill") || "") === "none" || m.tagName === "line";
      if (noFill) m.style.stroke = c; else m.style.fill = c;
      m.classList.add("fl-painted");
    }
  }
  function applyParts() {
    if (inst.tpl !== "race" && inst.tpl !== "timeline") autoTagParts();  // the timeline edits its own parts
    const P = partsOf(), offs = (inst.s && inst.s.labelOffsets) || {}, free = freeOn();
    for (const m of svgEl.node().querySelectorAll(".fl-painted")) { m.style.fill = ""; m.style.stroke = ""; m.classList.remove("fl-painted"); }
    for (const n of partNodes()) {
      const id = n.getAttribute("data-part"), o = P[id] || {}, lk = n.getAttribute("data-lk"), lo = lk && offs[lk] || [0, 0];
      const dx = (+o.dx || 0) + lo[0], dy = (+o.dy || 0) + lo[1];
      n.style.translate = dx || dy ? `${dx}px ${dy}px` : "";
      if (o.fill) paintPart(n, o.fill);
      // a removed part is gone, in Free layout too (the editor's "Bring back removed" returns them)
      n.style.display = o.hide ? "none" : "";
      const tx = textOfPart(n);
      if (tx && o.text != null && o.text !== "") tx.textContent = o.text;
      for (const t of n.tagName === "text" ? [n] : n.querySelectorAll("text")) t.style.fontFamily = o.font && FONTS[o.font] ? FONTS[o.font] : "";
      n.classList.toggle("fl-psel", free && inst.selParts.has(id));
    }
    root.classList.toggle("fl-free", free);
    // the grid to line parts up on (the editor's Grid menu), over the whole chart, never in an export
    const g = gridOf();
    let gridEl = plot.querySelector(":scope > .fl-grid");
    if (g && !gridEl) gridEl = el("div", "fl-grid", plot);
    if (gridEl) {
      gridEl.hidden = !g;
      if (g) { const sn = svgEl.node(); gridEl.style.backgroundSize = `${g}px ${g}px`; gridEl.style.width = sn.clientWidth + "px"; gridEl.style.height = sn.clientHeight + "px"; }
    }
    if (!free) { inst.selParts.clear(); if (partBox) partBox.hidden = true; }
    else if (inst.selParts.size && inst.partBoxOn) openPartBox();
  }
  // the words of a part that can be renamed: a text, or a group holding one (an axis title, a picture's name)
  function textOfPart(n) { if (n.tagName === "text") return n; if (n.tagName !== "g") return null; const t = n.querySelectorAll("text"); return t.length === 1 ? t[0] : null; }
  const partMove = n => n.getAttribute("data-move") || "xy";
  // a part's kind: the first word of its id, or the first two in a picture ("pic|name", "pic|key", "pic|axis")
  const kindOf = id => { const b = id.split("|"); return b[0] === "pic" ? b[0] + "|" + b[1] : b[0]; };
  const sameKind = id => { const k = kindOf(id); return partNodes().filter(n => kindOf(n.getAttribute("data-part")) === k); };
  // "like this": the same kind and the same last part of the id (a series), else every part of the kind
  const likeThis = id => {
    const bits = id.split("|"), nodes = sameKind(id);
    if (bits.length < 3) return nodes;
    const tail = bits[bits.length - 1], same = nodes.filter(n => n.getAttribute("data-part").split("|").slice(-1)[0] === tail);
    return same.length > 1 ? same : nodes;
  };
  const savePartsPatch = fn => {
    const next = { ...partsOf() };
    fn(next);
    for (const k of Object.keys(next)) {
      const o = { ...next[k] };
      for (const f of Object.keys(o)) if (o[f] == null || o[f] === "" || o[f] === 0 || o[f] === false) delete o[f];
      if (Object.keys(o).length) next[k] = o; else delete next[k];
    }
    opts.onSettings({ parts: next });
  };
  const nudgeSel = (dx, dy) => savePartsPatch(next => {
    for (const id of inst.selParts) {
      const n = partNodes().find(m => m.getAttribute("data-part") === id); if (!n) continue;
      const mv = partMove(n), o = { ...(next[id] || {}) };
      // a part that would otherwise shift when others hide (a line of data art's key) keeps the place it is moved from
      if (!o.home && n.hasAttribute("data-home")) o.home = n.getAttribute("data-home").split(",").map(Number);
      if (mv === "x" || mv === "xy") o.dx = Math.round((+o.dx || 0) + dx);
      if (mv === "y" || mv === "xy") o.dy = Math.round((+o.dy || 0) + dy);
      next[id] = o;
    }
  });
  // the small box for the selection: colour, rename (text), hide / show, reset
  let partBox = plot.querySelector(":scope > .fl-pbox");
  if (!partBox) { partBox = el("div", "tl-tools fl-pbox", plot); partBox.hidden = true; }
  const partName = id => {
    const b = id.split("|");
    // a line of data art's key, in words: "Key: Failure", "Key: stem length", "Key: your line"
    if (b[0] === "pic" && b[1] === "key" && b[2]) { const [kind, i, prop] = b[2].split(":"); return "Key: " + (kind === "cat" ? b[2].slice(4) : kind === "own" ? "your line" : kind === "pos" ? "where the marks sit" : kind === "colour" ? "colour" : kind === "alpha" ? "strength" : `${kind} ${prop || ""}`.trim()); }
    return b.slice(1).filter(x => x && x !== "__single").join(" · ") || b[0];
  };
  function openPartBox() {
    const ids = [...inst.selParts];
    if (!ids.length || !freeOn() || !inst.partBoxOn) { partBox.hidden = true; return; }
    const P = partsOf(), first = partNodes().find(m => m.getAttribute("data-part") === ids[0]);
    if (!first) { partBox.hidden = true; return; }
    partBox.textContent = "";
    el("b", "", partBox).textContent = ids.length > 1 ? `${ids.length} parts` : partName(ids[0]);
    const words = ids.length === 1 && textOfPart(first);
    if (words) {
      const inp = el("input", "", partBox); inp.type = "text"; inp.value = (P[ids[0]] || {}).text || ""; inp.placeholder = words.textContent; inp.size = Math.max(5, Math.min(24, words.textContent.length + 2));
      inp.title = "Rename (empty = automatic)";
      inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); inp.blur(); } else if (e.key === "Escape") { e.preventDefault(); inp.value = (P[ids[0]] || {}).text || ""; inp.blur(); } });
      inp.addEventListener("change", () => savePartsPatch(next => { next[ids[0]] = { ...(next[ids[0]] || {}), text: inp.value.trim() || null }; }));
    }
    // colour: a click on one of the chart's own colours or a plain grey (so parts stay alike), or any other colour
    const now = partColour(first) || "#888888", paint = c => savePartsPatch(next => { for (const id of ids) next[id] = { ...(next[id] || {}), fill: c }; });
    const own = [...String((inst.s && inst.s.colorOverrides) || "").matchAll(/[:=]\s*(#?[0-9a-f]{6})\s*$/gim)].map(m => m[1][0] === "#" ? m[1] : "#" + m[1]);
    const th = THEMES[inst.s && inst.s.theme] || THEMES.light, dk = d3.hsl(th.bg).l < 0.5;
    const sws = [...new Set([...own, ...(inst.pal || []).slice(0, 6), ...(dk ? ["#ffffff", "#9a988f"] : ["#1d1d1b", "#8a8984"])].map(c => { const d = d3.color(c); return d ? d.formatHex() : null; }).filter(Boolean))];
    const swRow = el("span", "fl-pbox-sw", partBox);
    for (const c of sws) { const b = el("button", "", swRow); b.type = "button"; b.title = c; b.style.background = c; if (c === now) b.setAttribute("aria-pressed", "true"); b.onclick = e => { e.stopPropagation(); paint(c); }; }
    const col = el("input", "", partBox); col.type = "color"; col.title = "Any other colour";
    col.value = now;
    col.addEventListener("change", () => paint(col.value));
    // its font: for these words, or for every word like them
    if (ids.some(id => { const n = partNodes().find(m => m.getAttribute("data-part") === id); return n && (n.tagName === "text" || n.querySelector("text")); })) {
      const fs = el("select", "fl-pbox-font", partBox); fs.title = "Font";
      el("option", "", fs).textContent = "Font: the chart's"; fs.firstChild.value = "";
      for (const [g, list] of FONT_GROUPS) { const og = el("optgroup", "", fs); og.label = g; for (const [k, l, stack] of list) { const o = el("option", "", og); o.value = k; o.textContent = l; o.style.fontFamily = stack; } }
      fs.value = (P[ids[0]] || {}).font || ""; fs.style.fontFamily = FONTS[fs.value] || "";
      const allL = el("label", "fl-pbox-all", partBox), all = el("input", "", allL); all.type = "checkbox"; allL.append(" and every word like it");
      fs.addEventListener("pointerdown", e => e.stopPropagation()); allL.addEventListener("pointerdown", e => e.stopPropagation());
      fs.addEventListener("change", () => {
        const targets = all.checked ? [...new Set(ids.flatMap(id => sameKind(id).map(m => m.getAttribute("data-part"))))] : ids;
        savePartsPatch(next => { for (const id of targets) { next[id] = { ...(next[id] || {}), font: fs.value || null }; if (!next[id].font) delete next[id].font; if (!Object.keys(next[id]).length) delete next[id]; } });
      });
    }
    const hb = el("button", "", partBox); hb.type = "button"; hb.textContent = "Remove";
    hb.onclick = e => { e.stopPropagation(); removeSel(); };
    if (ids.some(id => P[id])) {
      const rb = el("button", "", partBox); rb.type = "button"; rb.textContent = "Reset";
      rb.onclick = e => { e.stopPropagation(); savePartsPatch(next => { for (const id of ids) delete next[id]; }); };
    }
    partBox.hidden = false;
    const pr = plot.getBoundingClientRect(), k = pr.width / plot.offsetWidth || 1, r = first.getBoundingClientRect();
    partBox.style.left = Math.max(plot.scrollLeft + 4, Math.min(plot.scrollLeft + plot.clientWidth - partBox.offsetWidth - 4, (r.left + r.width / 2 - pr.left) / k + plot.scrollLeft - partBox.offsetWidth / 2)) + "px";
    partBox.style.top = Math.max(0, (r.bottom - pr.top) / k + 8) + "px";
  }
  // a part's colour as drawn (its shapes' fill, else their line), as #rrggbb
  function partColour(n) {
    const shape = n.tagName === "g" ? (n.querySelector("path,rect,circle,polygon,text") || n) : n, cs = getComputedStyle(shape);
    const cur = cs.fill && cs.fill !== "none" ? cs.fill : cs.stroke;
    try { return d3.color(cur) ? d3.color(cur).formatHex() : null; } catch (e) { return null; }
  }
  // a click selects (to drag or nudge); the box with colour, words and Remove opens on a double-click (open)
  function selectParts(ids, add, open) {
    if (!add) inst.selParts.clear();
    for (const id of ids) { if (add && inst.selParts.has(id) && ids.length === 1) inst.selParts.delete(id); else inst.selParts.add(id); }
    for (const n of partNodes()) n.classList.toggle("fl-psel", inst.selParts.has(n.getAttribute("data-part")));
    inst.partBoxOn = !!open;
    openPartBox();
  }
  // removed parts are gone from the chart (not hidden behind a ghost); the editor can bring them back
  const removeSel = () => { const ids = [...inst.selParts]; deselectParts(); savePartsPatch(next => { for (const id of ids) next[id] = { ...(next[id] || {}), hide: true }; }); };
  inst.removedParts = () => Object.values(partsOf()).filter(o => o && o.hide).length;
  inst.bringBackParts = () => savePartsPatch(next => { for (const k of Object.keys(next)) if (next[k].hide) next[k] = { ...next[k], hide: null }; });
  function deselectParts() { inst.partBoxOn = false; inst.selParts.clear(); for (const n of partNodes()) n.classList.remove("fl-psel"); partBox.hidden = true; ctxMenu.hidden = true; }
  // a tiny right-click menu
  let ctxMenu = plot.querySelector(":scope > .fl-pmenu");
  if (!ctxMenu) { ctxMenu = el("div", "tl-tools fl-pmenu", plot); ctxMenu.hidden = true; }
  // press on a part: select it (Ctrl/Shift adds) and drag the selection, within each part's allowed direction
  svgEl.on("pointerdown.parts", ev => {
    if (!freeOn() || ev.button !== 0) return;
    const n = ev.target.closest && ev.target.closest("[data-part]");
    if (!n) return;
    ev.preventDefault(); ev.stopPropagation(); tip.hide(); ctxMenu.hidden = true;
    const id = n.getAttribute("data-part"), add = ev.ctrlKey || ev.shiftKey || ev.metaKey;
    if (!inst.selParts.has(id) || add) selectParts([id], add);
    const k = plot.getBoundingClientRect().width / plot.offsetWidth || 1, sx = ev.clientX, sy = ev.clientY;
    const moving = partNodes().filter(m => inst.selParts.has(m.getAttribute("data-part")));
    const base = moving.map(m => (m.style.translate || "0px 0px").split(/\s+/).map(parseFloat));
    // with a grid, the pressed part's top-left corner lands on a grid line (Alt: anywhere); the rest move with it
    const g = gridOf(), pr0 = plot.getBoundingClientRect(), nb = n.getBoundingClientRect(), bi = Math.max(0, moving.indexOf(n));
    const ax = (nb.left - pr0.left) / k + plot.scrollLeft - (base[bi] ? base[bi][0] || 0 : 0), ay = (nb.top - pr0.top) / k - (base[bi] ? base[bi][1] || 0 : 0);
    const snap = (d, a, b0) => Math.round((a + b0 + d) / g) * g - a - b0;
    let moved = false, ddx = 0, ddy = 0;
    const move = e => {
      ddx = (e.clientX - sx) / k; ddy = (e.clientY - sy) / k;
      if (Math.abs(ddx) + Math.abs(ddy) > 2) moved = true;
      if (!moved) return;
      if (g && !e.altKey) { ddx = snap(ddx, ax, base[bi] ? base[bi][0] || 0 : 0); ddy = snap(ddy, ay, base[bi] ? base[bi][1] || 0 : 0); }
      moving.forEach((m, i) => {
        const mv = partMove(m), bx = base[i][0] || 0, by = base[i][1] || 0;
        m.style.translate = `${bx + (mv === "x" || mv === "xy" ? ddx : 0)}px ${by + (mv === "y" || mv === "xy" ? ddy : 0)}px`;
      });
      partBox.hidden = true;
    };
    const up = () => {
      global.removeEventListener("pointermove", move); global.removeEventListener("pointerup", up);
      root.classList.remove("fl-dragging");
      if (moved) nudgeSel(ddx, ddy);
    };
    global.addEventListener("pointermove", move); global.addEventListener("pointerup", up);
    root.classList.add("fl-dragging");
  });
  // double-click a part for its box (colour, Remove; words to rename right there)
  svgEl.on("dblclick.parts", ev => {
    if (!freeOn()) return;
    const n = ev.target.closest && ev.target.closest("[data-part]");
    if (!n) return;
    ev.preventDefault(); ev.stopPropagation();
    selectParts([n.getAttribute("data-part")], false, true);
    const inp = partBox.querySelector("input[type=text]"); if (inp) { inp.focus(); inp.select(); }
  });
  svgEl.on("contextmenu.parts", ev => {
    if (!freeOn()) return;
    const n = ev.target.closest && ev.target.closest("[data-part]");
    if (!n) return;
    ev.preventDefault();
    const id = n.getAttribute("data-part");
    if (!inst.selParts.has(id)) selectParts([id]);
    ctxMenu.textContent = "";
    const item = (text, fn) => { const b = el("button", "", ctxMenu); b.type = "button"; b.textContent = text; b.onclick = e => { e.stopPropagation(); ctxMenu.hidden = true; fn(); }; };
    item("Select all like this", () => selectParts(likeThis(id).map(m => m.getAttribute("data-part")), false, true));
    item("Select all of this kind", () => selectParts(sameKind(id).map(m => m.getAttribute("data-part")), false, true));
    ctxMenu.hidden = false;
    const pr = plot.getBoundingClientRect(), k = pr.width / plot.offsetWidth || 1;
    ctxMenu.style.left = ((ev.clientX - pr.left) / k + plot.scrollLeft + 4) + "px";
    ctxMenu.style.top = ((ev.clientY - pr.top) / k + 4) + "px";
  });
  // keys for the selection: arrows move (Shift: further), Tab / Shift+Tab next part of the same kind, Delete
  // removes, Enter / F2 or just typing renames a text part, Esc lets go; Ctrl+A selects every part of the same kind,
  // Ctrl+C takes the colour of the part and Ctrl+V gives it to the selected parts. Ignored while typing in a field.
  if (inst.partKeys) global.removeEventListener("keydown", inst.partKeys);
  inst.partKeys = e => {
    if (!root.isConnected) { global.removeEventListener("keydown", inst.partKeys); return; }
    if (!freeOn() || !inst.selParts.size || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.ctrlKey || e.metaKey) {
      const kl = e.key.toLowerCase(), last = [...inst.selParts].pop();
      if (kl === "a") { e.preventDefault(); selectParts(sameKind(last).filter(m => m.style.display !== "none").map(m => m.getAttribute("data-part")), false, inst.partBoxOn); }
      else if (kl === "c") { const n = partNodes().find(m => m.getAttribute("data-part") === last), c = n && ((partsOf()[last] || {}).fill || partColour(n)); if (c) { e.preventDefault(); CLIP = { fill: c }; } }
      else if (kl === "v" && CLIP && CLIP.fill) { e.preventDefault(); savePartsPatch(next => { for (const id of inst.selParts) next[id] = { ...(next[id] || {}), fill: CLIP.fill }; }); }
      return;
    }
    // with a grid on, an arrow moves one square
    const step = gridOf() || (e.shiftKey ? 10 : 2), mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); nudgeSel(mv[0], mv[1]); }
    else if (e.key === "Tab") {
      e.preventDefault();
      const id = [...inst.selParts].pop(), list = sameKind(id).filter(m => m.style.display !== "none"), i = list.findIndex(m => m.getAttribute("data-part") === id);
      const next = list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length];
      if (next) selectParts([next.getAttribute("data-part")]);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault(); removeSel();
    } else if (e.key === "Escape") { e.preventDefault(); deselectParts(); }
    else if (e.key === "Enter" || e.key === "F2" || (e.key.length === 1 && e.key !== " ")) {
      if (!inst.partBoxOn) { inst.partBoxOn = true; openPartBox(); }
      const inp = partBox.querySelector("input[type=text]");
      if (!inp) return;
      e.preventDefault(); inp.focus();
      if (e.key.length === 1) inp.value = e.key; else inp.select();
    }
  };
  global.addEventListener("keydown", inst.partKeys);
  // a press anywhere outside the selection, its box and its menu lets go
  if (inst.partOut) global.removeEventListener("pointerdown", inst.partOut, true);
  inst.partOut = e => {
    if (!root.isConnected) { global.removeEventListener("pointerdown", inst.partOut, true); return; }
    if (!inst.selParts.size) return;
    if (partBox.contains(e.target) || ctxMenu.contains(e.target) || (e.target.closest && e.target.closest("[data-part]"))) return;
    deselectParts();
  };
  global.addEventListener("pointerdown", inst.partOut, true);
  svgEl.on("pointerdown.drag", ev => {
    if (!opts.editable || ev.button !== 0) return;
    if (inst.s && inst.s.freeLayout && ev.target.closest && ev.target.closest("[data-part]")) return;
    const target = ev.target.closest && ev.target.closest("[data-lk]");
    if (!target) return;
    ev.preventDefault(); ev.stopPropagation();
    tip.hide();
    const key = target.getAttribute("data-lk"), els = sameKey(key);
    const k = plot.getBoundingClientRect().width / plot.offsetWidth || 1;
    const o0 = (inst.s.labelOffsets || {})[key] || [0, 0];
    const sx = ev.clientX, sy = ev.clientY;
    let moved = false, cur = o0;
    const move = e => {
      const dx = (e.clientX - sx) / k, dy = (e.clientY - sy) / k;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      cur = [Math.round(o0[0] + dx), Math.round(o0[1] + dy)];
      els.forEach(n => { n.style.translate = `${cur[0]}px ${cur[1]}px`; });
    };
    const up = () => {
      global.removeEventListener("pointermove", move); global.removeEventListener("pointerup", up);
      root.classList.remove("fl-dragging");
      if (moved && opts.onSettings) opts.onSettings({ labelOffsets: { ...(inst.s.labelOffsets || {}), [key]: cur } });
    };
    global.addEventListener("pointermove", move); global.addEventListener("pointerup", up);
    root.classList.add("fl-dragging");
  });
  // double-click a moved label to put it back
  svgEl.on("dblclick.drag", ev => {
    if (!opts.editable || (inst.s && inst.s.freeLayout)) return;
    const target = ev.target.closest && ev.target.closest("[data-lk]");
    if (!target) return;
    const key = target.getAttribute("data-lk"), offs = { ...(inst.s.labelOffsets || {}) };
    if (!(key in offs)) return;
    delete offs[key];
    if (opts.onSettings) opts.onSettings({ labelOffsets: offs });
  });
  function clip(sel, box) {
    if (!box) { sel.attr("clip-path", null); return; }
    const defs = layer(svgEl, "fl-defs", "defs");
    let cp = defs.select("clipPath");
    if (cp.empty()) { cp = defs.append("clipPath").attr("id", uid + "-clip"); cp.append("rect"); }
    cp.select("rect").attr("x", box[0]).attr("y", box[1]).attr("width", Math.max(0, box[2])).attr("height", Math.max(0, box[3]));
    sel.attr("clip-path", `url(#${uid}-clip)`);
  }

  // a popup with the columns picked under "Popups show": the table row is found by the mark's name (its title)
  const tipColumns = info => {
    const cols = inst.s.tipCols, T = inst.tipData;
    if (!Array.isArray(cols) || !T || (cols.length === 1 && cols[0] === "__own")) return info;
    const own = cols.includes("__own"), picked = cols.filter(c => c !== "__own" && T.headers.includes(c));
    const keys = ["label", "x", "date"].map(k => T.b[k]).filter(i => i != null), name = String(info.title == null ? "" : info.title).trim();
    const find = list => list.find(r => keys.some(i => str(r[i]) === name));
    const r = name && (find(T.rows) || find(T.allRows));
    if (!r) return own ? info : { ...info, rows: info.rows || [] };
    const extra = picked.map(c => ({ name: c, value: str(r[T.headers.indexOf(c)]) || "–" })).filter(x => !own || !(info.rows || []).some(y => y.name === x.name));
    return { ...info, sub: own ? info.sub : null, rows: [...(own ? info.rows || [] : []), ...extra] };
  };
  const tip = {
    show(ev, info) {
      if (!inst.s.tooltips) return;
      info = tipColumns(info);
      tipEl.textContent = "";
      const h = el("div", "fl-tip-h", tipEl);
      if (info.color) { const k = el("span", "fl-tip-k box", h); k.style.background = info.color; }
      h.appendChild(document.createTextNode(info.title || ""));
      if (info.sub) el("div", "fl-tip-s", tipEl).textContent = info.sub;
      const grid = el("div", "fl-tip-r", tipEl);
      for (const r of info.rows || []) {
        const k = el("span", "fl-tip-k" + (r.shape === "line" ? "" : " box"), grid);
        if (r.color) k.style.background = r.color; else k.style.visibility = "hidden";
        const n = el("span", "fl-tip-n" + (r.active || r.strong ? " on" : ""), grid); n.textContent = r.name;
        const v = el("span", "fl-tip-v", grid); v.textContent = r.value;
      }
      tipEl.classList.add("on");
      const pr = plot.getBoundingClientRect(), scale = pr.width / plot.offsetWidth || 1;
      const px = (ev.clientX - pr.left) / scale, py = (ev.clientY - pr.top) / scale;
      const tw = tipEl.offsetWidth, th = tipEl.offsetHeight, W = plot.offsetWidth;
      let left = px + 14, top = py - th - 12;
      if (left + tw > W) left = px - tw - 14;
      if (left < 0) left = Math.max(0, Math.min(W - tw, px - tw / 2));
      if (top < -40) top = py + 18;
      tipEl.style.left = left + "px"; tipEl.style.top = top + "px";
    },
    hide() { tipEl.classList.remove("on"); },
  };
  // hover behaviour for any mark: tooltip + lift; content comes from a function of the datum
  const hover = (sel, content) => {
    sel.on("pointerenter.fl pointermove.fl", function (ev, d) { d3.select(this).classed("hov", true); tip.show(ev, content(d)); })
      .on("pointerleave.fl", function () { d3.select(this).classed("hov", false); tip.hide(); });
  };

  function numTween(node, target, f) {
    const from = Number.isFinite(node.__v) ? node.__v : 0;
    const to = Number.isFinite(target) ? target : 0;
    node.__v = to;
    if (!Number.isFinite(target)) return () => { node.textContent = f(target); };
    const i = d3.interpolateNumber(from, to);
    return k => { node.textContent = f(k === 1 ? to : i(k)); };
  }

  function render() {
    const p = inst.project;
    const tpl = TEMPLATES[p.template];
    const s = { ...defaults(p.template), ...(p.settings || {}) };
    // still (the Preview and its exports): the chart itself, without its signature touches or anything that moves;
    // those belong to the Canvas
    if (opts.still) { for (const it of canvasItems(p.template)) s[it.key] = it.default; s.autoplay = false; s.filterPlay = false; }
    inst.s = s;
    const theme = THEMES[s.theme] || THEMES.light;
    const font = FONTS[s.font] || FONTS.system;
    const fs = +s.baseSize || 14;
    const pal = paletteFor(s);
    if (inst.tpl !== p.template) { svgEl.selectAll("*").remove(); inst.first = true; if (inst.race) { inst.race.stop && inst.race.stop(); inst.race = null; } inst.filterValue = null; }
    inst.tpl = p.template;

    // theme variables
    const rs = root.style;
    const bg = s.transparent ? "transparent" : theme.bg2 ? `linear-gradient(180deg, ${theme.bg}, ${theme.bg2})` : theme.bg;
    const vars = { bg, surface: theme.surface, ink: theme.ink, ink2: theme.ink2, muted: theme.muted, grid: theme.grid, btn: theme.btn, accent: pal[0], font, fs: fs + "px",
      tipbg: s.theme === "light" ? "#ffffff" : "#232322", tipink: s.theme === "light" ? "#0b0b0b" : "#ffffff", tipmuted: s.theme === "light" ? "#52514e" : "#c3c2b7", tipline: s.theme === "light" ? "#e6e5e1" : "#3a3a37" };
    for (const k in vars) rs.setProperty("--fl-" + k, vars[k]);
    // each kind of words in a font of its own, where one is picked
    for (const [key, css] of FONT_PARTS) { if (s[key] && FONTS[s[key]]) rs.setProperty("--fl-font-" + css, FONTS[s[key]]); else rs.removeProperty("--fl-font-" + css); }
    root.toggleAttribute("data-fnotes", !!(s.fontNotes && FONTS[s.fontNotes]));
    rs.padding = (+s.padding) + "px";
    rs.textAlign = "";

    // header
    header.textContent = "";
    header.style.textAlign = s.align === "center" ? "center" : "left";
    const heads = [];
    if (s.kicker) heads.push(["kicker", el("div", "fl-kicker", header)]);
    if (s.title) heads.push(["title", el("h2", "fl-title", header)]);
    if (s.subtitle) heads.push(["subtitle", el("p", "fl-subtitle", header)]);
    for (const [k, node] of heads) {
      node.textContent = s[k];
      // in the editor, click the title, subtitle or kicker to edit it right there
      if (!opts.editable || !opts.onSettings) continue;
      node.contentEditable = "true"; node.spellcheck = true; node.title = "Click to edit";
      node.addEventListener("keydown", ev => { if (ev.key === "Escape") { node.textContent = s[k]; node.blur(); } else if (ev.key === "Enter" && !(k === "subtitle" && ev.shiftKey)) { ev.preventDefault(); node.blur(); } });
      node.addEventListener("blur", () => { const v = node.innerText.replace(/ /g, " ").trim(); if (v !== s[k]) opts.onSettings({ [k]: v }); });
    }

    // data & bindings
    const data = p.data || [[]];
    const headers = (data[0] || []).map((h, i) => str(h) || `Column ${colName(i)}`);
    const b = {};
    for (const bd of tpl.bindings) {
      const v = (p.bindings || {})[bd.key];
      if (bd.type === "columns") b[bd.key] = (Array.isArray(v) ? v : []).filter(i => i != null && i < headers.length);
      else b[bd.key] = v != null && v >= 0 && v < headers.length ? v : null;
    }
    const allRows = pickRows(data.slice(1).filter(r => r && r.some(c => str(c) !== "")), headers, b, s);
    // what each axis's numbers are, when left automatic: guessed from the name of the column it shows
    if (UNITS()) {
      const nb = tpl.bindings.find(bd => bd.prefer === "number" && (bd.type === "columns" ? (b[bd.key] || []).length : b[bd.key] != null)), nc = nb ? (bd => bd.type === "columns" ? b[bd.key][0] : b[bd.key])(nb) : null;
      s.__guess = { val: nc != null ? headers[nc] : "", x: b.x != null ? headers[b.x] : "", h: b.height != null ? headers[b.height] : "" };
    }
    const missing = tpl.bindings.some(bd => !bd.optional && (bd.type === "columns" ? b[bd.key].length < (bd.min || 1) : b[bd.key] == null));

    // filter
    let rows = allRows;
    controls.textContent = "";
    inst.hasFilter = b.filter != null && !missing;
    if (!inst.hasFilter) inst.startFilter = inst.resetFilter = null;
    if (inst.hasFilter) {
      const vals = [...new Set(allRows.map(r => str(r[b.filter])).filter(Boolean))];
      const withAll = !!s.filterAll && vals.length > 1;
      // "Filter starts on" changed: the chart goes to the new start at once, rather than only the next time it opens
      if (inst.startWas != null && inst.startWas !== s.filterStart) inst.filterValue = null;
      inst.startWas = s.filterStart;
      if (!vals.includes(inst.filterValue) && !(withAll && inst.filterValue === FILTER_ALL))
        inst.filterValue = withAll && s.filterStart === "all" ? FILTER_ALL : s.filterStart === "last" ? vals[vals.length - 1] : vals[0];
      rows = inst.filterValue === FILTER_ALL ? allRows : allRows.filter(r => str(r[b.filter]) === inst.filterValue);
      const stopPlay = () => { inst.filterPlaying = false; clearTimeout(inst.filterTimer); };
      const setF = v => { inst.filterValue = v; render(); };
      // play steps through the values in order (years), one per beat, and stops on the last
      const beat = Math.max(900, +s.animDuration + 700);
      const step = () => {
        const i = vals.indexOf(inst.filterValue);
        if (!inst.filterPlaying || i >= vals.length - 1) { inst.filterPlaying = false; render(); return; }
        setF(vals[i + 1]);
        inst.filterTimer = setTimeout(step, beat);
      };
      // the Canvas starts it when the chart comes in, and puts it back at the first value before
      inst.startFilter = vals.length > 1 ? () => { stopPlay(); inst.filterPlaying = true; setF(vals[0]); inst.filterTimer = setTimeout(step, beat); } : null;
      inst.resetFilter = () => { stopPlay(); if (inst.filterValue !== vals[0]) setF(vals[0]); };
      if (s.filterPlay && vals.length > 2) {
        const play = el("button", "fl-play", controls); play.type = "button";
        play.innerHTML = inst.filterPlaying ? '<svg viewBox="0 0 10 10"><rect x="1.5" y="1" width="2.6" height="8"/><rect x="5.9" y="1" width="2.6" height="8"/></svg>' : '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg>';
        play.setAttribute("aria-label", inst.filterPlaying ? "Pause" : "Play through " + headers[b.filter]);
        play.onclick = () => {
          if (inst.filterPlaying) { stopPlay(); render(); return; }
          inst.filterPlaying = true;
          if (vals.indexOf(inst.filterValue) >= vals.length - 1) setF(vals[0]); else render();
          inst.filterTimer = setTimeout(step, beat);
        };
      }
      // the choices: "All" first when it is on, then each value
      const picks = withAll ? [FILTER_ALL, ...vals] : vals, word = v => v === FILTER_ALL ? "All" : v;
      if (picks.length <= 9) for (const v of picks) {
        const btn = el("button", "fl-btn", controls); btn.type = "button"; btn.textContent = word(v);
        btn.setAttribute("aria-pressed", String(v === inst.filterValue));
        btn.onclick = () => { stopPlay(); setF(v); };
      } else {
        const sel = el("select", "fl-select", controls);
        sel.setAttribute("aria-label", headers[b.filter]);
        for (const v of picks) { const o = el("option", "", sel); o.value = v; o.textContent = word(v); }
        sel.value = inst.filterValue; sel.onchange = () => setF(sel.value);
        // step buttons let a time filter be played through
        const prev = el("button", "fl-btn", controls); prev.textContent = "‹"; prev.setAttribute("aria-label", "Previous");
        const next = el("button", "fl-btn", controls); next.textContent = "›"; next.setAttribute("aria-label", "Next");
        prev.onclick = () => { stopPlay(); setF(picks[(picks.indexOf(inst.filterValue) - 1 + picks.length) % picks.length]); };
        next.onclick = () => { stopPlay(); setF(picks[(picks.indexOf(inst.filterValue) + 1) % picks.length]); };
        sel.onchange = () => { stopPlay(); setF(sel.value); };
      }
    }

    // colours: fixed order of first appearance, overrides win, nothing is ever cycled
    const overrides = new Map();
    for (const line of String(s.colorOverrides || "").split(/\n/)) {
      const m = line.match(/^\s*(.+?)\s*[:=]\s*(#?[0-9a-f]{3}(?:[0-9a-f]{3})?)\s*$/i);
      if (m) overrides.set(m[1] === "*" ? "__single" : m[1].toLowerCase(), m[2][0] === "#" ? m[2] : "#" + m[2]);
    }
    const assigned = new Map();
    let usedSingle = false;
    inst.overflow = 0;
    const colorOf = name => {
      const key = String(name);
      const o = overrides.get(key.toLowerCase());
      if (key === "__single") { usedSingle = true; return o || pal[0]; }
      // an overridden name still takes its palette slot, so overriding one group never repaints the others
      if (!assigned.has(key)) {
        if (assigned.size < pal.length) assigned.set(key, pal[assigned.size]);
        else { assigned.set(key, theme.other); if (!o && key.toLowerCase() !== "other") inst.overflow++; }
      }
      return o || assigned.get(key);
    };
    const hl = new Set(String(s.highlight || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean));

    // pre-assign colours in a stable order (all rows, not just the filtered ones) so filtering never repaints
    const override = name => name == null ? null : overrides.get(String(name).toLowerCase()) || null;
    const ctxBase = { s, theme, font, fs, pal, colorOf, override, hl, headers, b, allRows, rows };
    if (!missing && tpl.legend) {
      tpl.legend({ ...ctxBase, rows: allRows, fmt: makeFormat(s, []) });
    }

    // legend
    legend.textContent = "";
    legend.className = "fl-legend";
    let items = [];
    if (!missing && tpl.legend) items = tpl.legend({ ...ctxBase, fmt: makeFormat(s, []) });
    if (s.legend === "hide" || (s.legend === "auto" && items.length < 2)) items = [];
    // one small chart per value column: each is named over its panel, so a legend would only repeat them
    if (tpl.split && s.splitSeries && b.split == null && (b.values || []).length > 1) items = [];
    for (const it of items) {
      const li = el("span", "fl-li", legend);
      if (opts.editable) li.onclick = ev => openColorPop(it.key || it.name, null, ev, it.color);
      const sw = el("span", "fl-sw" + (it.shape === "line" ? " line" : it.shape === "dot" ? " dot" : ""), li);
      sw.style.background = it.color;
      li.appendChild(document.createTextNode(it.name));
      if (hl.size && !hl.has(it.name.toLowerCase())) li.style.opacity = 0.55;
    }

    // footer
    footer.textContent = "";
    if (s.source) {
      const sp = el("span", "", footer);
      sp.appendChild(document.createTextNode("Source: "));
      if (s.sourceUrl && /^https?:\/\//i.test(s.sourceUrl)) { const a = el("a", "", sp); a.href = s.sourceUrl; a.target = "_blank"; a.rel = "noopener"; a.textContent = s.source; }
      else sp.appendChild(document.createTextNode(s.source));
    }
    if (s.note) el("span", "fl-note", footer).textContent = s.note;
    if (tpl.credit) el("span", "fl-note", footer).textContent = tpl.credit;

    // sizing: a fixed frame (export sizes) lets the plot fill what the header and legend leave
    // a frame is [width] (device preview) or [width, height] (export size); fixed-height frames fill unless the
    // author picked a pixel height
    const frame = opts.frame;
    // on the Canvas the box you drew decides, even over a pixel height picked for the Preview
    const fill = frame && frame[1] && (opts.onCanvas || !/^\d+$/.test(String(s.height)));
    root.style.width = frame ? frame[0] + "px" : "";
    root.style.height = frame && frame[1] ? frame[1] + "px" : "";
    root.style.overflow = frame && frame[1] ? "hidden" : "";
    plot.classList.toggle("fill", !!fill);
    const W = Math.max(120, plot.clientWidth || root.clientWidth - 2 * (+s.padding));
    let fixedH = null;
    if (fill) fixedH = Math.max(160, plot.clientHeight);
    else if (/^\d+$/.test(String(s.height))) fixedH = +s.height;

    const svg = svgEl;
    svg.select(".fl-empty").remove();
    plot.querySelectorAll(".fl-msg").forEach(n => n.remove());
    svg.style("display", null);
    const dur = opts.still || (inst.first && opts.static) ? 0 : (inst.resizing ? 0 : +s.animDuration);
    const t = svg.transition("main").duration(dur).ease(d3.easeCubicInOut);
    const vals = [];
    for (const r of rows) for (const bd of tpl.bindings) if (bd.prefer === "number") {
      const cols = bd.type === "columns" ? b[bd.key] : b[bd.key] != null ? [b[bd.key]] : [];
      for (const c of cols) vals.push(parseNum(r[c]));
    }
    root.classList.toggle("fl-edit", !!opts.editable);
    svg.selectAll(".fl-axhit").remove();
    inst.axes = {};
    if (!axPop.hidden) closeAxisPop();
    if (!colPop.hidden) closeColPop();
    inst.pal = pal;
    const ctx = {
      ...ctxBase, inst, opts, svg, W, t, dur, first: inst.first, controls, tip, hover, numTween, fixedH, axisHit, openRange: (k, ev) => { if (opts.editable && inst.axes[k]) openAxisPop(k, ev); }, clip, pickColor: openColorPop,
      fmt: unitsFormat(makeFormat(s, vals), axisKind(s, "val")), filterValue: inst.filterValue,
      size: h => { svg.attr("width", W).attr("height", h).attr("viewBox", `0 0 ${W} ${h}`); },
      empty: msg => { svg.selectAll("*").remove(); svg.style("display", "none"); const m = el("div", "fl-msg", plot); m.textContent = msg; inst.first = true; },
    };
    plot.style.overflowX = ""; plot.style.overflowY = "";
    if (missing) ctx.empty("Choose the columns to show in the Data tab.");
    else {
      const groups = tpl.split ? splitGroups(ctx) : null;
      // switching small charts on or off starts the drawing afresh
      if (!!groups !== !!inst.split) { svg.selectAll(":scope > :not(defs)").remove(); inst.split = !!groups; }
      // signature touches make their gradients and filters afresh each time
      svgEl.selectAll("defs.sigdefs").selectAll("*").remove();
      try { if (groups) renderSplit(ctx, p.template, groups); else tpl.render(ctx); }
      catch (e) { console.error(e); ctx.empty("This data could not be drawn: " + e.message); }
    }
    applyOffsets();
    applyParts();
    clearTimeout(inst.partsT);
    // (again once the marks that are leaving have gone, also on a still chart: until then they are counted among the
    // marks of the same name, and the names given by place would be one out)
    inst.partsT = setTimeout(applyParts, dur + 60);
    clearTimeout(inst.notesT);
    if (!missing) {
      drawNotes(dur > 0);
      if (dur > 0) inst.notesT = setTimeout(() => drawNotes(false), dur + 40);
    } else noteLayer.selectAll("*").remove();
    if (tpl.controls && inst.race && inst.race.frames && !missing && !plot.querySelector(".fl-msg")) raceControls(inst, controls, opts.still);
    if (!missing) inst.first = false;
    legend.classList.toggle("bottom", false);
    inst.tipData = missing ? null : { headers, rows, allRows, b };
    if (tpl.picture && !missing) { const r = picRef(); if (r) inst.lastPicRef = r; }
    // the names the chart coloured, for the settings panel's list of colours (a picture reports its own)
    inst.colorList = missing ? [] : tpl.picture ? inst.picColors || []
      : [...(usedSingle && !assigned.size ? [["__single", "Every mark"]] : []), ...[...assigned.keys()].map(k => [k, k])].map(([key, name]) => ({ key, name, color: colorOf(key) }));
    if (opts.onRender) opts.onRender(inst);
  }

  // ---------------------------------------------------------------- notes on the chart
  // s.notes: [{ id, type: callout | arrow | label | band, text, color, w, at, dx, dy, bend, band }]
  //  at: where the note points: a mark ({ ck, ck2, nth, rx, ry }, found again by its colour keys, so the note follows it
  //      when the chart resizes or the data change) or a spot on the chart card ({ space: "card", fx, fy }); notes made
  //      before the card layer had fx/fy as a spot in the plot. dx, dy: the words' offset from that point (px).
  //  bend: how far the line curves (0 straight; arrows default 0.25). band: { axis: x | y, f0, f1 } across the plot.
  // Point notes sit on a layer over the whole card (header, legend and margins too); bands stay in the plot.
  const noteLayer = d3.select(root).append("svg").attr("class", "fl-notes-layer").attr("aria-hidden", "true");
  function cardBox() {
    const r = root.getBoundingClientRect();
    const W = root.offsetWidth || r.width || 1, H = root.offsetHeight || r.height || 1;
    return { r, W, H, k: r.width ? W / r.width : 1 };
  }
  const toCard = (C, x, y) => [(x - C.r.left) * C.k, (y - C.r.top) * C.k];
  function plotBox() {
    const node = svgEl.node(), r = node.getBoundingClientRect();
    const vb = (svgEl.attr("viewBox") || "").split(/[\s,]+/).map(Number);
    const W = vb[2] || r.width || 1, H = vb[3] || r.height || 1;
    return { node, r, W, H, k: r.width ? W / r.width : 1, kh: r.height ? H / r.height : 1 };
  }
  function markFor(a, node) {
    if (!a || a.ck == null) return null;
    const all = [...node.querySelectorAll("[data-ck]")].filter(e => e.getAttribute("data-ck") === a.ck && (a.ck2 == null || e.getAttribute("data-ck2") === a.ck2) && !e.closest(".fl-notes"));
    return all[Math.min(all.length - 1, a.nth || 0)] || null;
  }
  function noteTarget(n, C) {
    const a = n.at || {}, m = markFor(a, svgEl.node());
    if (m) { const b = m.getBoundingClientRect(); if (b.width || b.height) return toCard(C, b.left + b.width * (a.rx ?? 0.5), b.top + b.height * (a.ry ?? 0.5)); }
    if (a.space === "card") return [(a.fx ?? 0.5) * C.W, (a.fy ?? 0.5) * C.H];
    const p = svgEl.node().getBoundingClientRect();
    return toCard(C, p.left + (a.fx ?? 0.5) * p.width, p.top + (a.fy ?? 0.5) * p.height);
  }
  // where a pointer is, as a place to point at: the mark under it (and the spot inside the mark), or a spot on the card
  function anchorAt(ev, free) {
    const C = cardBox(), [x, y] = toCard(C, ev.clientX, ev.clientY);
    const at = { space: "card", fx: +(x / C.W).toFixed(4), fy: +(y / C.H).toFixed(4) };
    if (free) return at;
    const node = svgEl.node();
    const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find(e => e.closest && e.closest("[data-ck]") && node.contains(e) && !e.closest(".fl-notes"));
    const m = hit && hit.closest("[data-ck]");
    if (m) {
      const ck = m.getAttribute("data-ck"), ck2 = m.getAttribute("data-ck2");
      const same = [...node.querySelectorAll("[data-ck]")].filter(e => e.getAttribute("data-ck") === ck && (ck2 == null || e.getAttribute("data-ck2") === ck2) && !e.closest(".fl-notes"));
      const r = m.getBoundingClientRect();
      Object.assign(at, { ck, nth: Math.max(0, same.indexOf(m)), rx: r.width ? +((ev.clientX - r.left) / r.width).toFixed(3) : 0.5, ry: r.height ? +((ev.clientY - r.top) / r.height).toFixed(3) : 0.5 });
      if (ck2 != null) at.ck2 = ck2;
    }
    return at;
  }
  function wrapText(text, w, size, weight, font) {
    const out = [];
    for (const para of String(text || "").split("\n")) {
      const words = para.split(/\s+/).filter(Boolean); let line = "";
      for (const wd of words) { const t = line ? line + " " + wd : wd; if (line && measure(t, size, weight, font) > w) { out.push(line); line = wd; } else line = t; }
      if (line) out.push(line);
    }
    return out;
  }
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  // live: notes being dragged (drawn without saving)
  // handwritten notes: a pen's wobble (steady for each note), an open arrowhead, a ring drawn round once and a bit
  const HAND = "'Segoe Print', 'Bradley Hand', 'Chalkboard SE', 'Comic Sans MS', cursive";
  const wob = (seed, i) => Math.sin(seed * 12.9898 + i * 1.71) * 0.6 + Math.sin(seed * 4.1 + i * 0.83) * 0.4;
  const seedOf = id => [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % 97 + 1;
  function sketchQ(sx, sy, cx, cy, tx, ty, seed) {
    const pts = [], len = Math.hypot(tx - sx, ty - sy) || 1, nx = -(ty - sy) / len, ny = (tx - sx) / len;
    for (let i = 0; i <= 16; i++) { const t = i / 16, u = 1 - t, x = u * u * sx + 2 * u * t * cx + t * t * tx, y = u * u * sy + 2 * u * t * cy + t * t * ty, j = (i === 0 || i === 16) ? 0 : wob(seed, i) * Math.min(1.6, len / 60); pts.push([x + nx * j, y + ny * j]); }
    return d3.line().curve(d3.curveBasis)(pts);
  }
  function sketchRing(cx, cy, rx, ry, seed) {
    const pts = [];
    for (let i = 0; i <= 44; i++) { const a = -2.2 + i / 44 * (Math.PI * 2 + 0.55), k = 1 + wob(seed, i) * 0.05 + (i / 44) * 0.06; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return d3.line().curve(d3.curveBasis)(pts);
  }
  function drawNotes(fade, live) {
    const s = inst.s, notes = live || cardNotes(s);
    const C = cardBox();
    noteLayer.attr("width", C.W).attr("height", C.H).attr("viewBox", `0 0 ${C.W} ${C.H}`);
    const g = noteLayer.selectAll("g.fl-notes").data([0]).join("g").attr("class", "fl-notes"); g.selectAll("*").remove();
    const bg = layer(svgEl, "fl-notes"); bg.raise(); bg.selectAll("*").remove();
    if (!notes.length || svgEl.style("display") === "none") return;
    const theme = THEMES[s.theme] || THEMES.light, font = FONTS[s.font] || FONTS.system, fs = (+s.baseSize || 14) * 0.9;
    const halo = s.transparent ? "none" : theme.bg, ed = !!opts.editable;
    const P = plotBox();
    for (const n of notes) {
      const col = n.color || (n.type === "band" ? inst.pal[0] : theme.ink2);
      if (n.type === "band") {
        const ng = bg.append("g").attr("class", "fl-note-g").attr("data-note", n.id);
        const bd = n.band || {}, f0 = Math.min(bd.f0 ?? 0.4, bd.f1 ?? 0.6), f1 = Math.max(bd.f0 ?? 0.4, bd.f1 ?? 0.6), ys = bd.axis === "y";
        const x = ys ? 0 : f0 * P.W, y = ys ? f0 * P.H : 0, w = ys ? P.W : (f1 - f0) * P.W, h = ys ? (f1 - f0) * P.H : P.H;
        ng.append("rect").attr("class", "fl-note-band").attr("x", x).attr("y", y).attr("width", Math.max(2, w)).attr("height", Math.max(2, h)).attr("fill", col).attr("opacity", 0.12);
        if (n.text) ng.append("text").attr("class", "fl-note-box").attr("x", x + 6).attr("y", y + fs + 2).attr("font-size", fs * 0.95).attr("font-weight", 650).attr("font-family", font).attr("fill", n.color || theme.ink2).text(n.text);
        if (ed) for (const e of [0, 1]) {
          const at = e ? f1 : f0;
          ng.append("rect").attr("class", "fl-band-edge fl-ed").attr("data-edge", e).attr("fill", col).attr("opacity", 0.5)
            .attr("x", ys ? 0 : at * P.W - 3).attr("y", ys ? at * P.H - 3 : 0).attr("width", ys ? P.W : 6).attr("height", ys ? 6 : P.H)
            .style("cursor", ys ? "ns-resize" : "ew-resize");
        }
        continue;
      }
      const ng = g.append("g").attr("class", "fl-note-g").attr("data-note", n.id);
      const [tx, ty] = noteTarget(n, C);
      const hand = !!n.hand, nfont = hand ? HAND : font, seed = seedOf(n.id), weight = n.type === "label" ? 650 : hand ? 600 : 500, w = +n.w || 170;
      const lines = wrapText(n.text || "", w, fs, weight, nfont), lh = fs * 1.25;
      const has = lines.length > 0;
      const tw = has ? Math.max(...lines.map(l => measure(l, fs, weight, nfont))) : 0, th = lines.length * lh;
      const dx = n.dx ?? 40, dy = n.dy ?? -44, right = dx >= 0, below = dy >= 0;
      // the words go where they were put; only kept on the card, so nothing is lost off its edge
      const lx = right ? clampN(tx + dx, 2, Math.max(2, C.W - tw - 2)) : clampN(tx + dx, tw + 2, C.W - 2);
      const ly = below ? clampN(ty + dy, 2, Math.max(2, C.H - th - 2)) : clampN(ty + dy, th + 2, C.H - 2);
      const bx0 = right ? lx : lx - tw, bx1 = bx0 + tw, by0 = below ? ly : ly - th, by1 = by0 + th;
      // the line leaves the words from the side nearest the point (from the point itself when there are no words)
      let sx = lx, sy = ly;
      if (has) {
        sx = clampN(tx, bx0 - 4, bx1 + 4); sy = clampN(ty, by0 - 3, by1 + 3);
        if (tx > bx0 && tx < bx1 && ty > by0 && ty < by1) { sx = tx; sy = ty; }
      }
      const geom = { tx, ty, sx, sy, lx, ly };
      // a circle round the spot: the line stops at its edge
      const ring = n.type === "circle" ? Math.max(8, +n.r || 22) : 0;
      if (ring) ng.append("path").attr("class", "fl-note-ring").attr("d", hand ? sketchRing(tx, ty, ring * 1.25, ring, seed) : `M${tx - ring * 1.25},${ty}a${ring * 1.25},${ring} 0 1 0 ${ring * 2.5},0a${ring * 1.25},${ring} 0 1 0 ${-ring * 2.5},0`)
        .attr("fill", "none").attr("stroke", col).attr("stroke-width", hand ? 1.8 : 1.6).attr("stroke-linecap", "round");
      let ex = tx, ey = ty;
      if (ring) { const a = Math.atan2(sy - ty, sx - tx); ex = tx + Math.cos(a) * ring * 1.25; ey = ty + Math.sin(a) * ring; }
      if (n.type !== "label" && Math.hypot(ex - sx, ey - sy) > 3) {
        const bend = n.bend ?? (n.type === "arrow" ? 0.25 : 0);
        const cx = (sx + ex) / 2 + (ey - sy) * bend, cy = (sy + ey) / 2 - (ex - sx) * bend;
        geom.cx = cx; geom.cy = cy;
        const dLine = hand ? sketchQ(sx, sy, cx, cy, ex, ey, seed) : `M${sx},${sy}Q${cx},${cy} ${ex},${ey}`;
        ng.append("path").attr("class", "fl-note-hit fl-ed").attr("d", `M${sx},${sy}Q${cx},${cy} ${ex},${ey}`).attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 12).style("cursor", "move");
        ng.append("path").attr("class", "fl-note-line").attr("d", dLine).attr("fill", "none").attr("stroke", col).attr("stroke-width", hand ? 1.7 : 1.4).attr("stroke-linecap", "round");
        if (n.type === "arrow") {
          const a = Math.atan2(ty - cy, tx - cx), L = hand ? 11 : 9;
          if (hand) ng.append("path").attr("class", "fl-note-tip").attr("d", `M${tx - L * Math.cos(a - 0.5)},${ty - L * Math.sin(a - 0.5)}L${tx},${ty}L${tx - L * Math.cos(a + 0.45) * 0.9},${ty - L * Math.sin(a + 0.45) * 0.9}`).attr("fill", "none").attr("stroke", col).attr("stroke-width", 1.8).attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
          else ng.append("path").attr("class", "fl-note-tip").attr("d", `M${tx},${ty}L${tx - L * Math.cos(a - 0.42)},${ty - L * Math.sin(a - 0.42)}L${tx - L * Math.cos(a + 0.42)},${ty - L * Math.sin(a + 0.42)}Z`).attr("fill", col);
        }
        if (ed) {
          // the bend handle sits on the middle of the curve
          const mx = 0.25 * sx + 0.5 * cx + 0.25 * tx, my = 0.25 * sy + 0.5 * cy + 0.25 * ty;
          ng.append("rect").attr("class", "fl-note-bend fl-ed").attr("x", mx - 4).attr("y", my - 4).attr("width", 8).attr("height", 8).attr("rx", 2)
            .attr("fill", theme.surface || "#fff").attr("stroke", col).attr("stroke-width", 1.4).style("cursor", "grab").append("title").text("Drag to bend the line");
          ng.append("circle").attr("class", "fl-note-tip-hit fl-ed").attr("cx", tx).attr("cy", ty).attr("r", 9).attr("fill", "transparent").style("cursor", "crosshair").append("title").text("Drag to point at something else");
        }
      } else if (ed && n.type !== "label") ng.append("circle").attr("class", "fl-note-tip-hit fl-ed").attr("cx", tx).attr("cy", ty).attr("r", 8).attr("fill", "transparent").style("cursor", "crosshair");
      if (has) {
        const t = ng.append("text").attr("class", "fl-note-box").attr("font-size", hand ? fs * 1.05 : fs).attr("font-weight", weight).attr("font-family", nfont)
          .attr("fill", n.type === "label" ? (n.color || theme.ink) : theme.ink).attr("text-anchor", right ? "start" : "end")
          .attr("paint-order", "stroke").attr("stroke", halo).attr("stroke-width", halo === "none" ? 0 : 4).attr("stroke-linejoin", "round").style("cursor", ed ? "move" : null);
        lines.forEach((l, i) => t.append("tspan").attr("x", lx).attr("y", by0 + fs * 0.95 + i * lh).text(l));
        if (ed) ng.insert("rect", ":first-child").attr("class", "fl-note-words-hit fl-ed").attr("x", bx0 - 3).attr("y", by0 - 2).attr("width", tw + 6).attr("height", th + 4).attr("fill", "transparent").style("cursor", "move");
      } else if (ed) {
        // a line or arrow without words: an unseen handle where it starts (drag it to move the start)
        ng.append("circle").attr("class", "fl-note-start fl-ed").attr("cx", sx).attr("cy", sy).attr("r", 8).attr("fill", "transparent").style("cursor", "move").append("title").text("Drag to move where it starts");
      }
      ng.node().__geom = geom;
    }
    if (fade) { g.attr("opacity", 0).transition().duration(300).attr("opacity", 1); bg.attr("opacity", 0).transition().duration(300).attr("opacity", 1); }
    // the selected note gets a dashed outline (editor only)
    if (ed && inst.selNote) {
      const sg = root.querySelector(`.fl-note-g[data-note="${inst.selNote}"]`);
      if (sg) { try { const b = sg.getBBox(); d3.select(sg).insert("rect", ":first-child").attr("class", "fl-note-sel fl-ed").attr("x", b.x - 5).attr("y", b.y - 4).attr("width", b.width + 10).attr("height", b.height + 8).attr("rx", 5).attr("fill", "none").attr("stroke", inst.pal[0]).attr("stroke-width", 1.2).attr("stroke-dasharray", "4 3"); } catch (e) { /* not laid out */ } }
      else inst.selNote = null;
    }
  }
  function saveNotes(notes) { opts.onSettings({ notes }); }
  // a callout or an arrow is a line pointing at something: its words, if wanted, are a label
  const lineNote = n => !n.type || n.type === "callout" || n.type === "arrow";
  // a click selects a note (to drag or nudge); its options open on a double-click (open)
  function selectNote(id, ev, open) {
    inst.selNote = id;
    drawNotes(false);
    if (opts.onPart) opts.onPart(id && open ? "note" : "note-off", ev, id);
  }
  // double-click a note's words: type right there (Enter keeps it, Shift+Enter starts a new line, Esc cancels)
  function editNoteText(id) {
    const n = cardNotes(inst.s).find(x => x.id === id); if (!n) return;
    if (lineNote(n) && !n.text) return;
    const g = root.querySelector(`.fl-note-g[data-note="${id}"]`); if (!g) return;
    const C = cardBox(), t = g.querySelector(".fl-note-box");
    const ref = t || g.querySelector(".fl-note-start") || g;
    const b = ref.getBoundingClientRect();
    const s = inst.s, fs = (+s.baseSize || 14) * 0.9;
    const ta = document.createElement("textarea");
    ta.className = "fl-note-edit"; ta.value = n.text || ""; ta.spellcheck = true;
    const w = Math.max(n.type === "band" ? 140 : +n.w || 170, b.width * C.k) + 14;
    const rightAligned = n.type !== "band" && (n.dx ?? 40) < 0 && t;
    const left = rightAligned ? (b.right - C.r.left) * C.k - w + 7 : (b.left - C.r.left) * C.k - 7;
    Object.assign(ta.style, { left: Math.max(0, left) + "px", top: Math.max(0, (b.top - C.r.top) * C.k - 5) + "px", width: w + "px", minHeight: Math.max(fs * 1.6, b.height * C.k + 10) + "px",
      fontSize: fs + "px", fontFamily: FONTS[s.fontNotes] || FONTS[s.font] || FONTS.system, fontWeight: n.type === "label" ? 650 : 500, textAlign: rightAligned ? "right" : "left" });
    root.appendChild(ta);
    g.style.opacity = 0.2;
    ta.focus(); ta.select();
    let done = false;
    const finish = keep => {
      if (done) return; done = true;
      const v = ta.value.trim();
      ta.remove(); g.style.opacity = "";
      if (keep && v !== (n.text || "")) saveNotes(cardNotes(inst.s).map(x => x.id === id ? { ...x, text: v } : x));
    };
    ta.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") finish(false);
      else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finish(true); }
    });
    ta.addEventListener("blur", () => finish(true));
    ta.addEventListener("pointerdown", e => e.stopPropagation());
  }
  // editing: drag the words, the point (re-aimed at whatever is under it), the line (moves the whole note), the bend
  // handle, a band or its edges; a click without a drag selects it
  function noteDrag(ev) {
    const g = ev.target.closest && ev.target.closest(".fl-note-g");
    if (!g || !opts.editable || !opts.onSettings) return false;
    ev.stopPropagation(); ev.preventDefault();
    const id = g.getAttribute("data-note"), notes = cardNotes(inst.s).map(x => ({ ...x, at: x.at ? { ...x.at } : x.at, band: x.band ? { ...x.band } : x.band })), n = notes.find(x => x.id === id);
    if (!n) return true;
    const cl = ev.target.classList;
    const part = n.type === "band" ? (cl.contains("fl-band-edge") ? "edge" : "band")
      : cl.contains("fl-note-tip") || cl.contains("fl-note-tip-hit") ? "tip"
      : cl.contains("fl-note-bend") ? "bend"
      : cl.contains("fl-note-line") || cl.contains("fl-note-hit") ? "whole" : "words";
    const edge = part === "edge" ? +ev.target.getAttribute("data-edge") : null;
    const C = cardBox(), P = plotBox(), geo = g.__geom || {};
    const x0 = ev.clientX, y0 = ev.clientY, dx0 = n.dx ?? 40, dy0 = n.dy ?? -44, band0 = n.band ? { ...n.band } : null;
    const label0 = geo.tx != null ? [geo.tx + dx0, geo.ty + dy0] : null;
    let moved = false;
    const mv = e => {
      const ddx = (e.clientX - x0) * C.k, ddy = (e.clientY - y0) * C.k;
      if (!moved && Math.hypot(ddx, ddy) < 3) return;
      moved = true;
      if (part === "words") { n.dx = Math.round(dx0 + ddx); n.dy = Math.round(dy0 + ddy); }
      else if (part === "whole") { n.at = { space: "card", fx: +((geo.tx + ddx) / C.W).toFixed(4), fy: +((geo.ty + ddy) / C.H).toFixed(4) }; }
      else if (part === "tip") {
        // the point follows the pointer; the words stay where they are
        const [px, py] = toCard(C, e.clientX, e.clientY);
        n.at = { space: "card", fx: +(px / C.W).toFixed(4), fy: +(py / C.H).toFixed(4) };
        if (label0) { n.dx = Math.round(label0[0] - px); n.dy = Math.round(label0[1] - py); }
      } else if (part === "bend") {
        const [px, py] = toCard(C, e.clientX, e.clientY);
        const vx = geo.ty - geo.sy, vy = -(geo.tx - geo.sx), len2 = vx * vx + vy * vy || 1;
        const mx = (geo.sx + geo.tx) / 2, my = (geo.sy + geo.ty) / 2;
        let b = 2 * ((px - mx) * vx + (py - my) * vy) / len2;
        if (Math.abs(b) < 0.03) b = 0;
        n.bend = +clampN(b, -1.5, 1.5).toFixed(3);
      } else if (n.type === "band") {
        const ys = band0.axis === "y", d = ys ? (e.clientY - y0) / (P.r.height || 1) : (e.clientX - x0) / (P.r.width || 1);
        if (part === "band") { n.band.f0 = +clampN(band0.f0 + d, -0.2, 1.2).toFixed(4); n.band.f1 = +clampN(band0.f1 + d, -0.2, 1.2).toFixed(4); }
        else { const f = ys ? (e.clientY - P.r.top) / P.r.height : (e.clientX - P.r.left) / P.r.width; n.band[edge ? "f1" : "f0"] = +clampN(f, 0, 1).toFixed(4); }
      }
      drawNotes(false, notes);
    };
    const up = e => {
      global.removeEventListener("pointermove", mv); global.removeEventListener("pointerup", up);
      // a click selects; a second click on the same note soon after opens its options (the first click draws the
      // notes afresh, so the browser's own double-click would land on a note no longer on the page)
      if (!moved) { const now = Date.now(), two = inst.noteClick && inst.noteClick.id === id && now - inst.noteClick.t < 500; inst.noteClick = two ? null : { id, t: now }; selectNote(id, e, two); return; }
      inst.selNote = id;
      if (part === "tip") { n.at = anchorAt(e); if (label0) { const [nx, ny] = noteTarget(n, cardBox()); n.dx = Math.round(label0[0] - nx); n.dy = Math.round(label0[1] - ny); } }
      if (n.band) { const a = Math.min(n.band.f0, n.band.f1), b = Math.max(n.band.f0, n.band.f1); n.band.f0 = a; n.band.f1 = b; }
      opts.onSettings({ notes });
    };
    global.addEventListener("pointermove", mv); global.addEventListener("pointerup", up);
    return true;
  }
  // adding a note: the next click on the chart card places it (a drag across the plot, for a band)
  inst.startNote = type => { inst.noteMode = type; root.classList.add("fl-noting"); };
  inst.cancelNote = () => { inst.noteMode = null; root.classList.remove("fl-noting"); svgEl.select(".fl-note-temp").remove(); };
  inst.editNote = id => editNoteText(id);
  function noteCreate(ev) {
    if (!inst.noteMode || !opts.onSettings || ev.target.closest(".fl-controls,button,input,a")) return false;
    const type = inst.noteMode, id = "n" + Math.random().toString(36).slice(2, 8);
    const P = plotBox();
    const inPlot = ev.clientX >= P.r.left && ev.clientX <= P.r.right && ev.clientY >= P.r.top && ev.clientY <= P.r.bottom;
    if (type === "band" && !inPlot) return false;
    ev.stopPropagation(); ev.preventDefault();
    const finish = note => {
      // a new note takes the look every note was given ("Make every note look like this": settings.noteLook)
      const look = inst.s.noteLook; if (look && note.type !== "band") { if (look.color) note.color = look.color; if (look.hand) note.hand = true; }
      inst.cancelNote(); inst.selNote = id;
      opts.onSettings({ notes: [...cardNotes(inst.s), note] });
      setTimeout(() => { if (note.text) editNoteText(id); else if (opts.onPart) opts.onPart("note", ev, id); }, 30);
    };
    if (type !== "band") {
      const at = anchorAt(ev), C = cardBox(), [x, y] = toCard(C, ev.clientX, ev.clientY);
      finish({ id, type, text: type === "arrow" || type === "callout" ? "" : "Write the note", at, dx: x > C.W * 0.65 ? -60 : 60, dy: y < C.H * 0.3 ? 50 : -50, w: 170, ...(type === "circle" ? { r: 22, dx: x > C.W * 0.65 ? -80 : 80, dy: y < C.H * 0.3 ? 70 : -70 } : {}) });
      return true;
    }
    const fx0 = (ev.clientX - P.r.left) / P.r.width, fy0 = (ev.clientY - P.r.top) / P.r.height;
    const temp = svgEl.append("rect").attr("class", "fl-note-temp").attr("fill", inst.pal[0]).attr("opacity", 0.15);
    let band = null;
    const mv = e => {
      const fx = clampN((e.clientX - P.r.left) / P.r.width, 0, 1), fy = clampN((e.clientY - P.r.top) / P.r.height, 0, 1);
      const axis = Math.abs(fx - fx0) * P.W >= Math.abs(fy - fy0) * P.H ? "x" : "y";
      band = axis === "x" ? { axis, f0: Math.min(fx0, fx), f1: Math.max(fx0, fx) } : { axis, f0: Math.min(fy0, fy), f1: Math.max(fy0, fy) };
      if (axis === "x") temp.attr("x", band.f0 * P.W).attr("y", 0).attr("width", (band.f1 - band.f0) * P.W).attr("height", P.H);
      else temp.attr("x", 0).attr("y", band.f0 * P.H).attr("width", P.W).attr("height", (band.f1 - band.f0) * P.H);
    };
    const up = () => {
      global.removeEventListener("pointermove", mv); global.removeEventListener("pointerup", up);
      temp.remove();
      if (!band || band.f1 - band.f0 < 0.01) band = { axis: "x", f0: Math.max(0, fx0 - 0.05), f1: Math.min(1, fx0 + 0.05) };
      band.f0 = +band.f0.toFixed(4); band.f1 = +band.f1.toFixed(4);
      finish({ id, type: "band", text: "Highlight", band });
    };
    global.addEventListener("pointermove", mv); global.addEventListener("pointerup", up);
    return true;
  }
  if (opts.editable) {
    root.addEventListener("pointerdown", ev => {
      if (ev.button || ev.target.closest(".fl-note-edit")) return;
      if (inst.noteMode) { noteCreate(ev); return; }
      if (noteDrag(ev)) return;
      // a click anywhere else lets go of the selected note
      if (inst.selNote) selectNote(null, ev);
    }, true);
    // a double-click on a note opens its options (its words are edited from there, or with Enter / F2)
    root.addEventListener("dblclick", ev => {
      const g = ev.target.closest && ev.target.closest(".fl-note-g"); if (!g) return;
      ev.preventDefault(); ev.stopPropagation();
      selectNote(g.getAttribute("data-note"), ev, true);
    });
    // where the pointer is over the chart (a pasted note goes there)
    root.addEventListener("pointermove", ev => { inst.ptr = { clientX: ev.clientX, clientY: ev.clientY }; });
    root.addEventListener("pointerleave", () => { inst.ptr = null; });
    // a copy of a note: a new id, a step down and right of the one copied (k steps for the k-th copy), or, when the
    // pointer has moved over the chart since it was copied, pointing at what is under the pointer (a band: centred there)
    function noteCopy(n, k) {
      const c = { ...JSON.parse(JSON.stringify(n)), id: "n" + Math.random().toString(36).slice(2, 8) };
      const p = inst.ptr, P = plotBox(), moved = p && (!CLIP || !CLIP.ptr || Math.hypot(p.clientX - CLIP.ptr.clientX, p.clientY - CLIP.ptr.clientY) > 8);
      if (c.type === "band") {
        const ys = c.band.axis === "y", w = c.band.f1 - c.band.f0;
        const mid = moved ? (ys ? (p.clientY - P.r.top) / (P.r.height || 1) : (p.clientX - P.r.left) / (P.r.width || 1)) : (c.band.f0 + c.band.f1) / 2 + 0.03 * k;
        c.band.f0 = +(mid - w / 2).toFixed(4); c.band.f1 = +(mid + w / 2).toFixed(4);
      } else if (moved) c.at = anchorAt(p);
      else { c.dx = (c.dx ?? 40) + 16 * k; c.dy = (c.dy ?? -44) + 16 * k; }
      return c;
    }
    // keys for notes: Delete removes the selected one, arrows nudge its words (Shift: 10 px), Tab / Shift+Tab go to the
    // next or previous note, Ctrl+C / Ctrl+X copy or cut it, Ctrl+V pastes (in this chart or another), Ctrl+D makes a
    // copy beside it, Enter / F2 edit its words, Esc lets go
    global.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && inst.noteMode) { inst.cancelNote(); return; }
      if (!root.isConnected || !root.offsetParent) return;
      const tg = ev.target;
      if (tg && tg.closest && tg.closest("input, textarea, select, [contenteditable='true']")) return;
      const k = ev.key, mod = ev.ctrlKey || ev.metaKey, kl = k.toLowerCase(), notes = cardNotes(inst.s);
      // pasting needs no note selected (a copied colour is pasted onto selected parts, by Free layout's keys)
      if (mod && kl === "v" && CLIP && CLIP.note) {
        ev.preventDefault();
        const c = noteCopy(CLIP.note, ++CLIP.n);
        inst.selNote = c.id; saveNotes([...notes, c]);
        return;
      }
      const id = inst.selNote; if (!id) return;
      const n = notes.find(x => x.id === id); if (!n) { inst.selNote = null; return; }
      if (k === "Delete" || k === "Backspace" || (mod && kl === "x")) {
        ev.preventDefault();
        if (mod) CLIP = { note: JSON.parse(JSON.stringify(n)), n: 0, ptr: inst.ptr };
        inst.selNote = null; if (opts.onPart) opts.onPart("note-off", ev, id); saveNotes(notes.filter(x => x.id !== id));
      }
      else if (mod && kl === "c") { ev.preventDefault(); CLIP = { note: JSON.parse(JSON.stringify(n)), n: 0, ptr: inst.ptr }; }
      else if (k === "Escape") selectNote(null, ev);
      else if (k === "Tab" && !mod && notes.length > 1) {
        ev.preventDefault();
        const i = notes.findIndex(x => x.id === id);
        selectNote(notes[(i + (ev.shiftKey ? -1 : 1) + notes.length) % notes.length].id, ev);
      }
      else if (k.startsWith("Arrow") && !mod) {
        ev.preventDefault();
        const st = ev.shiftKey ? 10 : 1, ddx = k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, ddy = k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0;
        if (n.type === "band") {
          const P = plotBox(), d = n.band.axis === "y" ? ddy / P.H : ddx / P.W;
          saveNotes(notes.map(x => x.id === id ? { ...x, band: { ...x.band, f0: +(x.band.f0 + d).toFixed(4), f1: +(x.band.f1 + d).toFixed(4) } } : x));
        } else saveNotes(notes.map(x => x.id === id ? { ...x, dx: (x.dx ?? 40) + ddx, dy: (x.dy ?? -44) + ddy } : x));
      } else if (mod && kl === "d") {
        ev.preventDefault();
        const copy = { ...JSON.parse(JSON.stringify(n)), id: "n" + Math.random().toString(36).slice(2, 8) };
        if (copy.type === "band") { copy.band.f0 += 0.03; copy.band.f1 += 0.03; } else { copy.dx = (copy.dx ?? 40) + 16; copy.dy = (copy.dy ?? -44) + 16; }
        inst.selNote = copy.id;
        saveNotes([...notes, copy]);
      } else if (k === "Enter" || k === "F2") { ev.preventDefault(); editNoteText(id); }
    });
    // one click on a part of the chart asks the editor for that part's options
    root.addEventListener("click", ev => {
      if (!opts.onPart || inst.noteMode) return;
      if (Date.now() - (inst.popAt || 0) < 120) return;
      const t = ev.target;
      if (!t.closest || t.closest(".fl-axpop,.fl-colpop,.fl-controls,[contenteditable],a,input,button,select,[data-lk],.fl-note-g,.fl-axhit")) return;
      if (t.closest(".fl-legend")) { if (!t.closest(".fl-li")) opts.onPart("legend", ev); return; }
      if (t.closest(".fl-footer")) { opts.onPart("footer", ev); return; }
      if (t.closest(".fl-header")) { opts.onPart("header", ev); return; }
    });
  }

  function raceControls(inst, box, still) {
    const R = inst.race;
    // still: a slider to pick the period shown, no playing
    const play = still ? document.createElement("button") : el("button", "fl-play", box); play.type = "button";
    const icon = on => on ? '<svg viewBox="0 0 10 10"><rect x="1.5" y="1" width="2.6" height="8"/><rect x="5.9" y="1" width="2.6" height="8"/></svg>' : '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg>';
    play.innerHTML = icon(R.playing); play.setAttribute("aria-label", R.playing ? "Pause" : "Play");
    play.onclick = () => (R.playing ? R.stop() : R.play());
    const range = el("input", "fl-range", box); range.type = "range"; range.min = 0; range.max = R.frames.length - 1; range.value = R.frame;
    range.setAttribute("aria-label", "Time");
    range.oninput = () => R.seek(+range.value);
    const lab = el("span", "fl-period", box); lab.textContent = R.frames[R.frame].label;
    inst.onRaceFrame = fi => { range.value = fi; lab.textContent = R.frames[fi].label; };
    inst.onRacePlay = on => { play.innerHTML = icon(on); play.setAttribute("aria-label", on ? "Pause" : "Play"); };
  }

  let rt;
  const ro = new ResizeObserver(() => {
    if (!inst.project) return;
    clearTimeout(rt);
    rt = setTimeout(() => { inst.resizing = true; render(); inst.resizing = false; postHeight(); }, 120);
  });
  ro.observe(host);
  function postHeight() { if (opts.embed && global.parent !== global) global.parent.postMessage({ chartStudioHeight: Math.ceil(root.getBoundingClientRect().height) }, "*"); }

  inst.update = (proj, newOpts) => { inst.project = proj && proj.settings ? { ...proj, settings: migrateNotes(proj.settings) } : proj; if (newOpts) Object.assign(opts, newOpts); render(); postHeight(); };
  inst.replay = () => { inst.first = true; svgEl.selectAll("*").remove(); if (inst.race) { inst.race.stop(); inst.race.frame = 0; } render(); };
  inst.destroy = () => { closeAxisPop(); closeColPop(); clearTimeout(inst.filterTimer); inst.filterPlaying = false; ro.disconnect(); if (inst.race && inst.race.stop) inst.race.stop(); root.remove(); };
  inst.toSVG = o => toSVG(inst, o);
  // for the Canvas: a chart that moves by nature starts when it comes in (a race from its first period, a filter from
  // its first value), and goes back to the start before
  inst.play = () => { if (inst.race && inst.race.play) { inst.race.seek(0); inst.race.play(); } else if (inst.startFilter) inst.startFilter(); };
  inst.rewind = () => { if (inst.race && inst.race.seek) inst.race.seek(0); else if (inst.resetFilter) inst.resetFilter(); };
  inst.update(project);
  return inst;
}

// ------------------------------------------------------------------ export: one flat SVG built from the live layout
// Header, legend and footer are HTML; their text is re-created as SVG <text> at the exact positions the browser
// laid them out (one element per line), so wrapping and fonts match the preview without a second layout engine.
// (o.keepMarks: each mark keeps its name, for a chart told mark by mark on the Canvas)
function toSVG(inst, o) {
  const root = inst.root, s = inst.s, theme = THEMES[s.theme] || THEMES.light;
  const rr = root.getBoundingClientRect();
  const scale = rr.width / root.offsetWidth || 1;
  const plotEl = root.querySelector(".fl-plot"), svgEl0 = root.querySelector(".fl-plot svg");
  const extra = svgEl0 && plotEl ? Math.max(0, (+svgEl0.getAttribute("width") || 0) - plotEl.clientWidth) : 0;
  // a drawing scaled into its box by viewBox (the timeline in a fixed frame): the same scale goes on the copy
  let fitT = "";
  if (svgEl0 && svgEl0.getAttribute("preserveAspectRatio")) {
    const vb = (svgEl0.getAttribute("viewBox") || "").split(/\s+/).map(Number), sw = +svgEl0.getAttribute("width"), sh = +svgEl0.getAttribute("height");
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0 && sw > 0 && sh > 0) { const k = Math.min(sw / vb[2], sh / vb[3]); fitT = ` translate(${((sw - vb[2] * k) / 2).toFixed(1)},0) scale(${k.toFixed(4)})`; }
  }
  const W = Math.round(root.offsetWidth + extra), H = Math.round(root.offsetHeight);
  const esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rel = r => ({ x: (r.left - rr.left) / scale, y: (r.top - rr.top) / scale, w: r.width / scale, h: r.height / scale });
  const font = FONTS[s.font] || FONTS.system, rootFont = getComputedStyle(root).fontFamily;
  // a word whose font is not the chart's (a title, the axes…) carries its own into the copy
  const keepFonts = (live, copy) => { const a = live.querySelectorAll("text"), b = copy.querySelectorAll("text"); if (a.length !== b.length) return; b.forEach((t, i) => { const f = getComputedStyle(a[i]).fontFamily; if (f && f !== rootFont) t.setAttribute("font-family", f); }); };
  // (words in the plot with no size of their own take the chart's: written down, so a page with larger text cannot widen them)
  const rootSize = parseFloat(getComputedStyle(svgEl0 || root).fontSize) || 14;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(font)}" font-size="${rootSize}">`];
  if (!s.transparent) {
    if (theme.bg2) out.push(`<defs><linearGradient id="flbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${theme.bg}"/><stop offset="1" stop-color="${theme.bg2}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#flbg)"/>`);
    else out.push(`<rect width="${W}" height="${H}" fill="${theme.bg}"/>`);
  }
  const textLines = node => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const lines = [];
    let tn;
    while ((tn = walker.nextNode())) {
      const par = tn.parentElement;
      if (!par || par.closest(".fl-controls") || par.closest(".fl-plot")) continue;
      const cs = getComputedStyle(par);
      const upper = cs.textTransform === "uppercase";
      const re = /\S+/g; let mt;
      while ((mt = re.exec(tn.data))) {
        const rg = document.createRange(); rg.setStart(tn, mt.index); rg.setEnd(tn, mt.index + mt[0].length);
        const rects = rg.getClientRects(); if (!rects.length) continue;
        const r = rel(rects[0]);
        const last = lines[lines.length - 1];
        const word = upper ? mt[0].toUpperCase() : mt[0];
        if (last && last.par === par && Math.abs(last.y - r.y) < 2) { last.text += " " + word; }
        else lines.push({ par, cs, x: r.x, y: r.y, h: r.h, text: word });
      }
    }
    return lines;
  };
  for (const part of [root.querySelector(".fl-header"), root.querySelector(".fl-legend"), root.querySelector(".fl-footer")]) {
    if (!part || !part.textContent) continue;
    for (const sw of part.querySelectorAll(".fl-sw")) {
      const r = rel(sw.getBoundingClientRect());
      out.push(`<rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" rx="${sw.classList.contains("dot") ? r.w / 2 : 2}" fill="${getComputedStyle(sw).backgroundColor}"/>`);
    }
    for (const ln of textLines(part)) {
      const fsz = parseFloat(ln.cs.fontSize);
      const ls = parseFloat(ln.cs.letterSpacing) || 0;
      const ff = ln.cs.fontFamily && ln.cs.fontFamily !== rootFont ? ` font-family="${esc(ln.cs.fontFamily)}"` : "";
      out.push(`<text x="${ln.x.toFixed(1)}" y="${(ln.y + ln.h * 0.5 + fsz * 0.35).toFixed(1)}" font-size="${fsz.toFixed(1)}" font-weight="${ln.cs.fontWeight}" fill="${ln.cs.color}"${ls ? ` letter-spacing="${ls}"` : ""}${ff}>${esc(ln.text)}</text>`);
    }
  }
  const svg = root.querySelector(".fl-plot svg");
  if (svg && svg.style.display !== "none") {
    const r = rel(svg.parentNode.getBoundingClientRect());
    const clone = svg.cloneNode(true);
    keepFonts(svg, clone);
    clone.querySelectorAll(".overlay,.crosshair,.fl-axhit").forEach(n => n.remove());
    if (!(o && o.keepMarks)) clone.querySelectorAll("[data-ck],[data-row]").forEach(n => { n.removeAttribute("data-ck"); n.removeAttribute("data-ck2"); n.removeAttribute("data-row"); n.removeAttribute("data-said"); });
    // hand-moved labels: turn the CSS offset into a plain transform so other editors see it
    const Pz = (s.parts && typeof s.parts === "object") ? s.parts : {};
    clone.querySelectorAll("[data-part]").forEach(n => { const o = Pz[n.getAttribute("data-part")]; if (o && o.hide) n.remove(); else n.style.opacity = ""; });
    clone.querySelectorAll(".fl-psel").forEach(n => n.classList.remove("fl-psel"));
    clone.querySelectorAll(".fl-painted").forEach(n => n.classList.remove("fl-painted"));
    clone.querySelectorAll("[data-lk],[data-part]").forEach(n => {
      const tr = n.style.translate;
      n.style.translate = "";
      if (!n.getAttribute("style")) n.removeAttribute("style");
      if (!(o && o.keepMarks)) { n.removeAttribute("data-lk"); n.removeAttribute("data-part"); n.removeAttribute("data-move"); }
      if (!tr) return;
      const [dx, dy] = tr.split(/\s+/).map(parseFloat);
      const ex = n.getAttribute("transform");
      n.setAttribute("transform", `translate(${dx || 0},${dy || 0})${ex ? " " + ex : ""}`);
    });
    clone.querySelectorAll(".hov").forEach(n => n.classList.remove("hov"));
    clone.querySelectorAll(".fl-ed,.fl-note-temp").forEach(n => n.remove());
    out.push(`<g class="fl-plot-g" transform="translate(${r.x.toFixed(1)},${r.y.toFixed(1)})${fitT}">${o && o.keepMarks ? clone.innerHTML.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, " ") : clone.innerHTML}</g>`);
  }
  const notesLayer = root.querySelector(".fl-notes-layer");
  if (notesLayer && notesLayer.querySelector(".fl-note-g")) {
    const nc = notesLayer.cloneNode(true);
    keepFonts(notesLayer, nc);
    nc.querySelectorAll(".fl-ed").forEach(n => n.remove());
    out.push(`<g class="notes">${nc.innerHTML}</g>`);
  }
  out.push("</svg>");
  return out.join("\n");
}

// Free layout everywhere: templates that don't list it yet get the section (the timeline has it under Hand edits;
// the bar race redraws itself every frame, so it has none)
for (const [k, tpl] of Object.entries(TEMPLATES)) {
  if (k === "race" || tpl.settings.some(sec => sec.items.some(it => it.key === "freeLayout"))) continue;
  tpl.settings.push({ section: "Free layout", items: FREE_ITEMS });
}

// a template setting must never reuse a shared setting's key: the shared default would silently override it
const sharedKeys = new Set(SHARED.flatMap(sec => sec.items.map(it => it.key)));
for (const [k, tpl] of Object.entries(TEMPLATES)) for (const sec of tpl.settings) for (const it of sec.items)
  if (sharedKeys.has(it.key)) console.error(`Chart Studio: the ${k} setting "${it.key}" clashes with a shared setting`);

// standard name of an Indian state or UT for any common spelling ("Orissa", "J & K", "TN"), or null
function matchState(name) {
  const g = global.FL_GEO && global.FL_GEO.india;
  if (!g) return null;
  const code = stateIndex(g)(name);
  return code ? g.states.find(st => st.code === code).name : null;
}

global.FL = { fontGroups: FONT_GROUPS, fontParts: FONT_PARTS, mount, migrateNotes, cardNotes, rowsNameCol, rowsValueCol, ROW_KEYS, templates: TEMPLATES, themes: THEMES, palettes: PALETTES, paletteFor, matchState, fonts: FONTS, morphGuess: picMorphGuess, pictureItem, canvasItems, signatureItems, movesByNature, motionItems, schema, panelGroups, defaults, autoBind, check, columnType, parseNum, colName, version: 1 };
})(typeof window !== "undefined" ? window : this);
