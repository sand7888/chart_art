/* Chart Studio: numbers with units, for every axis, key and popup. A column of seconds can read 10 s, 1 min, 1 h,
   1 day on its axis (each tick in the unit that reads best) and "34 h 19 min" in a popup; ticks can fall on round
   units (1 min, 10 min, 1 h), every so many ("1 h"), or exactly where asked ("1 min, 1 h, 1 day"), with own words.
   Used by charts.js and playground-render.js, and copied into their HTML exports; it needs nothing else.

   A kind names what the data's numbers are: "s", "min", "h", "d" (time), "mm", "cm", "m", "km" (distance),
   "g", "kg", "t" (weight), "B", "KB", "MB", "GB" (file size), "plain", or "auto" (guessed from the column's name). */
(function (global) {
"use strict";
const DAY = 86400, YEAR = 365.25 * DAY;
// each family: its units from the largest down, and their size in the family's base (seconds, metres, grams, bytes)
const FAMILIES = {
  time: { base: "s", units: [["year", YEAR, "years"], ["day", DAY, "days"], ["h", 3600], ["min", 60], ["s", 1], ["ms", 0.001]] },
  dist: { base: "m", units: [["km", 1000], ["m", 1], ["cm", 0.01], ["mm", 0.001]] },
  mass: { base: "g", units: [["t", 1e6], ["kg", 1000], ["g", 1], ["mg", 0.001]] },
  size: { base: "B", units: [["TB", 1e12], ["GB", 1e9], ["MB", 1e6], ["KB", 1000], ["B", 1]] },
};
// what the data's numbers are: a family and how big one of them is in its base
const KINDS = {
  s: ["time", 1], min: ["time", 60], h: ["time", 3600], d: ["time", DAY],
  mm: ["dist", 0.001], cm: ["dist", 0.01], m: ["dist", 1], km: ["dist", 1000],
  g: ["mass", 1], kg: ["mass", 1000], t: ["mass", 1e6],
  B: ["size", 1], KB: ["size", 1000], MB: ["size", 1e6], GB: ["size", 1e9],
};
const OPTIONS = [["auto", "Automatic (from the column's name)"], ["plain", "Plain numbers"],
  ["s", "Time: the numbers are seconds"], ["min", "Time: the numbers are minutes"], ["h", "Time: the numbers are hours"], ["d", "Time: the numbers are days"],
  ["m", "Distance: the numbers are metres"], ["km", "Distance: the numbers are kilometres"],
  ["g", "Weight: the numbers are grams"], ["kg", "Weight: the numbers are kilograms"], ["t", "Weight: the numbers are tonnes"],
  ["B", "File size: the numbers are bytes"], ["MB", "File size: the numbers are megabytes"]];
// words a typed value may use for each unit, in each family ("m" is minutes in time, metres in distance)
const WORDS = {
  time: { ms: 0.001, s: 1, sec: 1, secs: 1, second: 1, seconds: 1, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600,
    d: DAY, day: DAY, days: DAY, w: 7 * DAY, wk: 7 * DAY, week: 7 * DAY, weeks: 7 * DAY, y: YEAR, yr: YEAR, yrs: YEAR, year: YEAR, years: YEAR },
  dist: { mm: 0.001, cm: 0.01, m: 1, metre: 1, metres: 1, meter: 1, meters: 1, km: 1000, kilometre: 1000, kilometres: 1000, kilometer: 1000, kilometers: 1000 },
  mass: { mg: 0.001, g: 1, gram: 1, grams: 1, kg: 1000, kilogram: 1000, kilograms: 1000, t: 1e6, tonne: 1e6, tonnes: 1e6, ton: 1e6, tons: 1e6 },
  size: { b: 1, byte: 1, bytes: 1, kb: 1000, mb: 1e6, gb: 1e9, tb: 1e12 },
};

// the kind for an axis: what was picked, or (automatic) a guess from the column's name. Only durations are guessed
// (a column of "seconds", "minutes" or "hours"); a rate ("per") or a count of days is left as plain numbers
function guess(name) {
  const n = String(name || "").toLowerCase();
  if (!n || /\bper\b|\/|rate|share|%/.test(n)) return "plain";
  if (/\bseconds?\b|\bsecs?\b|\(s\)/.test(n)) return "s";
  if (/\bminutes?\b|\bmins?\b/.test(n)) return "min";
  if (/\bhours?\b|\bhrs?\b/.test(n)) return "h";
  return "plain";
}
function resolve(kind, column) {
  const k = kind == null || kind === "" || kind === "auto" ? guess(column) : kind;
  return KINDS[k] ? k : null;
}
const famOf = kind => KINDS[kind] ? FAMILIES[KINDS[kind][0]] : null;
const trim = x => { const a = Math.abs(x); return (a >= 100 ? Math.round(x) : a >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100).toLocaleString("en-US"); };
const label = (u, x) => u[2] && Math.abs(x) !== 1 ? u[2] : u[0];
const spaced = u => !/^(KB|MB|GB|TB)$/.test(u[0]);

// a number of the data (in its kind) written in units. "tick": the one unit that reads best (1.5 h, 10 min, 2 days);
// "value": two units for durations (34 h 19 min, 15 min 28 s), one for the rest (2.4 km)
function format(v, kind, mode) {
  const K = KINDS[kind], F = famOf(kind);
  if (!K || !isFinite(v)) return isFinite(v) ? String(v) : "–";
  const base = v * K[1], a = Math.abs(base), sign = base < 0 ? "−" : "";
  if (a === 0) return "0";
  const us = F.units, i = Math.max(0, us.findIndex(u => a >= u[1] * 0.9995));
  const u = us[i === -1 ? us.length - 1 : i], x = a / u[1];
  if (mode === "value" && K[0] === "time" && i < us.length - 2) {
    const whole = Math.floor(x + 1e-9), next = us[i + 1], rest = Math.round((a - whole * u[1]) / next[1]);
    const r = rest * next[1] >= u[1] ? [whole + 1, 0] : [whole, rest];
    return sign + `${r[0].toLocaleString("en-US")} ${label(u, r[0])}` + (r[1] ? ` ${r[1]} ${label(next, r[1])}` : "");
  }
  const t = trim(x);
  return sign + t + (spaced(u) ? " " : "") + label(u, +t);
}

// round places for ticks, in the family's base: the steps people know (1, 2, 5, 10, 15, 30 s; 1, 2, 5… min; 1, 2,
// 3, 6, 12 h; 1, 2 days, a week, a month, a year…), and on a log scale the landmarks first (1 s, 10 s, 1 min, 10 min,
// 1 h, 10 h, 1 day, 10 days, a month, a year)
const TIME_STEPS = [0.001, 0.01, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 91 * DAY, 182 * DAY, YEAR, 2 * YEAR, 5 * YEAR, 10 * YEAR, 25 * YEAR, 50 * YEAR, 100 * YEAR];
const TIME_MARKS = [0.001, 0.01, 0.1, 1, 10, 60, 600, 3600, DAY, 10 * DAY, 30 * DAY, YEAR, 10 * YEAR, 100 * YEAR];
function ticks(lo, hi, kind, o) {
  o = o || {};
  const K = KINDS[kind]; if (!K || !(hi > lo)) return [];
  const k = K[1], a = lo * k, b = hi * k, max = Math.max(2, o.max || 6), inR = v => v >= a * 0.9999 && v <= b * 1.0001;
  let out;
  if (K[0] === "time") {
    if (o.log) {
      out = TIME_STEPS.filter(inR);
      if (out.length > max) out = TIME_MARKS.filter(inR);
      while (out.length > max) out = out.filter((_, i) => i % 2 === 0);
    } else {
      const st = TIME_STEPS.find(s => (b - a) / s <= max) || TIME_STEPS[TIME_STEPS.length - 1];
      out = []; for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9 && out.length < 200; v += st) out.push(+v.toPrecision(12));
    }
  } else {
    // other families: round numbers of the unit that suits the larger end (1, 2, 5 × powers of ten on a log scale)
    const us = famOf(kind).units, u = us.find(x => Math.max(Math.abs(a), Math.abs(b)) >= x[1] * 0.9995) || us[us.length - 1];
    if (o.log) {
      out = []; for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (inR(v)) out.push(v); }
      if (out.length > max) out = out.filter(v => /^1/.test(v.toExponential()));
    } else {
      const sp = (b - a) / u[1], raw = sp / max, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, st = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p * u[1];
      out = []; for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9 && out.length < 200; v += st) out.push(+v.toPrecision(12));
    }
  }
  return out.map(v => v / k);
}

// a typed value in the data's kind: "90", "1 h 30 min", "2 days", "1,5 h", "10 km" (plain numbers are the data's own)
function parse(text, kind) {
  if (typeof text === "number") return text;
  const s = String(text == null ? "" : text).trim().toLowerCase(); if (!s) return NaN;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) || /^-?\d*\.?\d+(e-?\d+)?$/.test(s)) return +s.replace(/,/g, "");
  const K = KINDS[kind], fam = K ? K[0] : null;
  let total = 0, any = false; const re = /(-?\d+(?:[.,]\d+)?)\s*([a-zµ]+)?/g; let m;
  while ((m = re.exec(s))) {
    const n = +m[1].replace(",", "."), w = m[2];
    if (!w) { total += K ? n * K[1] : n; any = true; continue; }
    const fams = fam ? [fam] : Object.keys(WORDS), f = fams.find(x => WORDS[x][w] != null);
    if (!f) continue;
    total += n * WORDS[f][w]; any = true;
  }
  if (!any) return NaN;
  return K ? total / K[1] : total;
}
// a list of ticks ("1 min, 1 h, 10 h; 1 day"): commas followed by a space, semicolons or new lines between them
const parseList = (text, kind) => String(text || "").split(/\s*[;\n]\s*|,\s+/).map(t => parse(t, kind)).filter(isFinite);
// own words for ticks, one per line: "1 day = a full day in orbit" (or "1 day: …")
function parseLabels(text, kind) {
  const out = [];
  for (const line of String(text || "").split(/\n/)) { const m = /^(.+?)\s*[=:]\s*(.+)$/.exec(line.trim()); if (!m) continue; const v = parse(m[1], kind); if (isFinite(v)) out.push([v, m[2]]); }
  return out;
}
// the words for a tick: own words when one is given for that value, else the value in units (or plainly)
function tickLabel(v, kind, labels, plain) {
  if (labels && labels.length) { const tol = Math.abs(v) * 1e-6 + 1e-9, hit = labels.find(l => Math.abs(l[0] - v) <= tol); if (hit) return hit[1]; }
  return kind ? format(v, kind, "tick") : plain ? plain(v) : String(v);
}
// the ticks of an axis from its settings: exactly these, every so many, round places in units, or none (the caller's)
function axisTicks(lo, hi, kind, o) {
  o = o || {};
  if (o.mode === "list" || (!o.mode && o.at)) { const at = parseList(o.at, kind).filter(v => v >= lo - Math.abs(lo) * 1e-9 && v <= hi + Math.abs(hi) * 1e-9); if (at.length) return at.sort((a, b) => a - b); }
  if (o.mode === "every" || (!o.mode && o.every)) {
    const e = parse(o.every, kind);
    if (e > 0 && !o.log && (hi - lo) / e <= 200) { const out = []; for (let v = Math.ceil(lo / e - 1e-9) * e; v <= hi + e * 1e-9; v += e) out.push(+v.toPrecision(12)); return out; }
  }
  return kind ? ticks(lo, hi, kind, o) : null;
}

global.FL_UNITS = { OPTIONS, KINDS, guess, resolve, format, ticks, parse, parseList, parseLabels, tickLabel, axisTicks };
})(typeof window !== "undefined" ? window : globalThis);
