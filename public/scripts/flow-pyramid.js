/*
 * Flow pyramid period control (src/pages/migration/arrivals-and-departures.astro,
 * src/lib/arrivals-departures.ts).
 *
 * The page already holds the latest period's charts and tables. This script shows the
 * period control and redraws the same bars and table cells for another period. Every
 * value comes from the JSON block in the page, which is ONS Tables 7a to 7d as held in
 * migration-flows.json: nothing is interpolated between periods.
 */
(function () {
  "use strict";
  var fmt = function (v) { return v === null || v === undefined ? "Not available" : Math.round(v).toLocaleString("en-GB"); };
  var r1 = function (v) { return Math.round(v * 10) / 10; };

  function init(root) {
    var holder = root.querySelector('[data-fp="data"]');
    var select = root.querySelector('[data-fp="period"]');
    if (!holder || !select) return;
    var d;
    try { d = JSON.parse(holder.textContent); } catch (e) { return; }
    var G = d.geometry, max = d.scale.max;
    var side = (G.width - G.gutter) / 2 - G.margin;
    var centre = G.width / 2;

    /* Kept in step with flowBar in src/lib/arrivals-departures.ts. */
    function bar(flow, value) {
      var w = value && value > 0 ? (value / max) * side : 0;
      return flow === "emigration" ? { x: r1(centre - G.gutter / 2 - w), width: r1(w) } : { x: r1(centre + G.gutter / 2), width: r1(w) };
    }

    function draw(code) {
      var period = null;
      for (var i = 0; i < d.periods.length; i++) if (d.periods[i].code === code) period = d.periods[i];
      if (!period) return;
      root.querySelectorAll("[data-fp-group]").forEach(function (panel) {
        var g = panel.getAttribute("data-fp-group");
        var cells = d.groups[g] && d.groups[g][code];
        if (!cells) return;
        var label = period.labels[g];
        panel.querySelectorAll("[data-fp-bar]").forEach(function (rect) {
          var key = rect.getAttribute("data-fp-bar");
          var b = bar(key.split("|")[0], cells[key]);
          rect.setAttribute("x", b.x);
          rect.setAttribute("width", b.width);
        });
        panel.querySelectorAll("[data-fp-cell]").forEach(function (td) {
          td.textContent = fmt(cells[td.getAttribute("data-fp-cell")]);
        });
        panel.querySelectorAll('[data-fp="period-label"], [data-fp="table-period"]').forEach(function (n) { n.textContent = label; });
        var arr = cells["immigration|all|all"], dep = cells["emigration|all|all"];
        var subA = panel.querySelector('[data-fp="sub-arr"]'), subD = panel.querySelector('[data-fp="sub-dep"]');
        if (subA) subA.textContent = fmt(arr) + " arrived";
        if (subD) subD.textContent = fmt(dep) + " left";
        var title = panel.querySelector('[data-fp="svg-title"]');
        if (title) title.textContent = d.groupLabels[g] + ", " + label + ": arrivals and departures by age and sex";
        var desc = panel.querySelector('[data-fp="svg-desc"]');
        if (desc) desc.textContent = "Departures to the left and arrivals to the right, males above females in each age band. " + fmt(arr) + " arrived and " + fmt(dep) + " left, all ages. Every value is in the table below the chart.";
      });
      var status = root.querySelector('[data-fp="status"]');
      if (status) status.textContent = "Charts and tables now show the " + period.long + ".";
    }

    select.addEventListener("change", function () { draw(select.value); });
    // A browser may restore an earlier choice; draw what the control shows.
    var built = Array.prototype.find.call(select.options, function (o) { return o.defaultSelected; });
    if (built && select.value !== built.value) draw(select.value);
    root.classList.add("fp-js");
  }

  function start() { document.querySelectorAll("[data-flow-pyramids]").forEach(init); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
