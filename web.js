/* Chart Studio, web edition: loaded after charts.js and samples.js and before app.js, only in the copy that
   build.py makes for the web. It keeps the plain chart types (no maps, no pictures) and marks the page as the web
   edition. */
(function () {
"use strict";
const KEEP = ["bar", "column", "line", "stream", "timeline", "scatter", "pie", "race", "sankey", "treemap", "dot", "slope",
  "heatmap", "waterfall", "histogram", "box", "beeswarm", "bump", "range"];
for (const k of Object.keys(FL.templates)) if (!KEEP.includes(k)) delete FL.templates[k];
for (const k of Object.keys(window.SAMPLES)) if (!KEEP.includes(k)) delete window.SAMPLES[k];
window.STUDIO_WEB = true;
})();
