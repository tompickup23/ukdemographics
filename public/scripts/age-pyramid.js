/*
 * Age pyramid controls (src/components/AgePyramid.astro, src/lib/age-pyramid.ts).
 *
 * The page already holds the latest year's picture, figures and table. This script
 * shows the controls and redraws the same marks for another year, as people or as a
 * share of the population, with another year or another area as an outline, and can
 * mark one birth cohort as it ages. Every value comes from the JSON block in the page,
 * or from the other area's file under /data/pyramids/, which are ONS tables MYEB1 and
 * MYEB4 as published: nothing is interpolated between years.
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var fmt = function (n) { return Math.round(n).toLocaleString("en-GB"); };
  var sum = function (row) { var t = 0; for (var i = 0; i < row.length; i++) t += row[i]; return t; };

  /* Kept in step with medianAge in src/lib/age-pyramid.ts. */
  function medianOf(persons) {
    var half = sum(persons) / 2, run = 0;
    for (var age = 0; age < persons.length; age++) {
      if (persons[age] > 0 && run + persons[age] >= half) return age + (half - run) / persons[age];
      run += persons[age];
    }
    return NaN;
  }

  /* Kept in step with niceStep and axisFor in src/lib/age-pyramid.ts. */
  function niceStep(v) {
    var pow = Math.pow(10, Math.floor(Math.log10(v))), ms = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < ms.length; i++) if (ms[i] * pow >= v) return ms[i] * pow;
    return 10 * pow;
  }
  function axisFor(largest) {
    var step = niceStep(largest / 4);
    return { max: step * Math.ceil(largest / step), step: step };
  }
  /* Kept in step with largestShare in src/lib/age-pyramid.ts. */
  function largestShare(src) {
    var best = 0;
    for (var yi = 0; yi < src.M.length; yi++) {
      var t = sum(src.M[yi]) + sum(src.F[yi]);
      for (var a = 0; a < src.M[yi].length; a++) best = Math.max(best, (src.M[yi][a] / t) * 100, (src.F[yi][a] / t) * 100);
    }
    return best;
  }
  var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  function init(root) {
    var holder = root.querySelector('[data-ap="data"]');
    var svg = root.querySelector("svg.ap-svg");
    if (!holder || !svg) return;
    var d;
    try { d = JSON.parse(holder.textContent); } catch (e) { return; }
    var G = d.geometry, OPEN = d.openAge, AGES = OPEN + 1;
    var years = d.years, base = years[0], last = years.length - 1;
    var q = function (name) { return root.querySelector('[data-ap="' + name + '"]'); };
    var leftEdge = G.centre - G.gutter / 2, rightEdge = G.centre + G.gutter / 2;
    var r1 = function (v) { return Math.round(v * 10) / 10; };
    var rowY = function (age) { return age === OPEN ? G.top : G.top + G.rowHeight + G.openGap + (OPEN - 1 - age) * G.rowHeight; };

    var bars = { M: [], F: [] };
    svg.querySelectorAll("[data-ap-bar]").forEach(function (el) {
      bars[el.getAttribute("data-ap-bar")][Number(el.getAttribute("data-age"))] = el;
    });

    var cohortTo = q("cohort-to"), cohortWidth = q("cohort-width");
    var state = {
      yi: last, measure: "people", ci: 0, age: 30, reading: false,
      area: null,
      cohort: { on: false, to: Number(cohortTo.value), width: Number(cohortWidth.value) }
    };
    var areaData = {}, areaList = null, timer = null;
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function persons(src, yi) { return src.M[yi].map(function (v, a) { return v + src.F[yi][a]; }); }
    function total(src, yi) { return sum(src.M[yi]) + sum(src.F[yi]); }
    /* The values one side draws: people, or each cell as a percentage of all residents that year. */
    function side(src, sex, yi) {
      if (state.measure === "people") return src[sex][yi];
      var t = total(src, yi);
      return src[sex][yi].map(function (v) { return (v / t) * 100; });
    }
    function tick(v) { return state.measure === "share" ? Number(v.toFixed(2)) + "%" : fmt(v); }

    function outline(values, max, dir) {
      var edge = dir < 0 ? leftEdge : rightEdge, path = "";
      for (var age = 0; age < OPEN; age++) {
        var x = r1(edge + dir * (values[age] / max) * G.side);
        path += (age === 0 ? "M" : "L") + x + " " + r1(rowY(age) + G.rowHeight) + "L" + x + " " + r1(rowY(age));
      }
      var xo = r1(edge + dir * (values[OPEN] / max) * G.side);
      return path + "M" + xo + " " + r1(rowY(OPEN) + G.rowHeight) + "L" + xo + " " + r1(rowY(OPEN));
    }

    function el(name, attrs, text) {
      var node = document.createElementNS(NS, name);
      for (var k in attrs) node.setAttribute(k, attrs[k]);
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function drawGrid(scale) {
      var g = q("grid");
      while (g.firstChild) g.removeChild(g.firstChild);
      for (var t = 0; t <= scale.max + 1e-9; t += scale.step) {
        [-1, 1].forEach(function (dir) {
          var x = r1((dir < 0 ? leftEdge : rightEdge) + dir * (t / scale.max) * G.side);
          g.appendChild(el("line", { "class": "ap-grid", x1: x, x2: x, y1: G.top, y2: d.plotBottom, stroke: "#dbdfe3", "stroke-width": 0.6 }));
          g.appendChild(el("text", { "class": "ap-t ap-tick", x: x, y: d.plotBottom + 12, "font-size": 10.5, "text-anchor": "middle", fill: "#545c63" }, tick(t)));
        });
      }
    }

    function words(now, then, more, fewer) {
      var diff = now - then;
      if (diff === 0) return "no change";
      return fmt(Math.abs(diff)) + " " + (diff > 0 ? more : fewer);
    }

    function setText(name, text) { var node = q(name); if (node) node.textContent = text; }

    function readAge() {
      var y = years[state.yi], a = state.age;
      var label = a === OPEN ? "Aged 90 and over" : "Age " + a;
      var m = d.M[state.yi][a], f = d.F[state.yi][a];
      var text = label + " at mid-" + y + ": " + fmt(m) + " males, " + fmt(f) + " females";
      if (state.measure === "share") {
        var t = total(d, state.yi);
        text += " (" + ((m / t) * 100).toFixed(2) + "% and " + ((f / t) * 100).toFixed(2) + "% of residents)";
      }
      setText("age-out", text);
      var input = q("age");
      if (input) input.setAttribute("aria-valuetext", text);
      var cursor = q("cursor");
      /* The marker shows only once the reader has chosen an age. */
      if (cursor && state.reading) { cursor.setAttribute("y", r1(rowY(a))); cursor.removeAttribute("display"); }
    }

    /* ---- Compare with another area ---- */
    function infoFor(slug) {
      if (!slug || slug === d.slug || !SLUG.test(slug)) return null;
      var lists = [d.suggestions, areaList || []];
      for (var l = 0; l < lists.length; l++) for (var i = 0; i < lists[l].length; i++) if (lists[l][i].slug === slug) return lists[l][i];
      return null;
    }
    function proseOf(info) { return info.prose || info.name; }
    function loadedArea() { return state.area && areaData[state.area] ? areaData[state.area] : null; }
    /* The share scale grows only if the other area has a larger cell; it stays fixed across years. */
    function shareScale() {
      var other = loadedArea();
      return other ? axisFor(Math.max(d.shareLargest, other.largest)) : d.scales.share;
    }

    function setMeasure(value) {
      state.measure = value;
      root.querySelectorAll('[data-ap="measure"]').forEach(function (input) { input.checked = input.value === value; });
    }

    function syncAreaControls() {
      var info = infoFor(state.area);
      var select = q("area");
      if (info && !Array.prototype.some.call(select.options, function (o) { return o.value === info.slug; })) {
        select.appendChild(new Option(info.name, info.slug));
      }
      select.value = info ? info.slug : "";
      root.querySelectorAll('[data-ap="area-suggest"]').forEach(function (b) {
        b.setAttribute("aria-pressed", info && b.getAttribute("data-slug") === info.slug ? "true" : "false");
      });
      var link = q("area-link");
      if (info) {
        link.href = info.path;
        link.textContent = "Open the pyramid for " + proseOf(info);
        link.hidden = false;
      } else link.hidden = true;
    }

    function syncAddress() {
      if (!window.history || !window.history.replaceState) return;
      var url = new URL(window.location.href);
      if (state.area) url.searchParams.set("compare", state.area); else url.searchParams.delete("compare");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }

    function chooseArea(slug) {
      var info = infoFor(slug);
      state.area = info ? info.slug : null;
      if (info && state.measure !== "share") setMeasure("share");
      syncAreaControls();
      syncAddress();
      if (!info || areaData[info.slug]) { draw(); return; }
      draw();
      setText("area-out", "Loading the figures for " + proseOf(info) + ".");
      fetch(d.jsonBase + info.slug + ".json")
        .then(function (res) { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
        .then(function (json) {
          if (JSON.stringify(json.years) !== JSON.stringify(years)) throw new Error("years differ");
          json.largest = largestShare(json);
          areaData[info.slug] = json;
          if (state.area === info.slug) draw();
        })
        .catch(function () {
          if (state.area === info.slug) setText("area-out", "The figures for " + proseOf(info) + " could not be loaded. Its own pyramid is linked above.");
        });
    }

    function drawAreaTable(other, yi) {
      var details = q("area-details");
      if (!other) { details.hidden = true; return; }
      details.hidden = false;
      var y = years[yi], mine = { M: d.M[yi], F: d.F[yi] }, theirs = { M: other.M[yi], F: other.F[yi] };
      var tm = sum(mine.M) + sum(mine.F), tt = sum(theirs.M) + sum(theirs.F);
      var pct = function (v, t) { return ((v / t) * 100).toFixed(2) + "%"; };
      setText("at-summary", d.name + " and " + other.name + ", mid-" + y + ", share of residents at each age");
      setText("at-caption", "Each figure is the share of that area's residents at mid-" + y + ". Sources: " + d.sourceLine + "; " + other.source + ".");
      var head = q("at-head");
      while (head.firstChild) head.removeChild(head.firstChild);
      ["Age", d.name + " males", d.name + " females", other.name + " males", other.name + " females"].forEach(function (label) {
        var th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        head.appendChild(th);
      });
      var rows = "";
      for (var a = 0; a < AGES; a++) {
        rows += '<tr><th scope="row">' + (a === OPEN ? "90 and over" : a) + "</th><td>" + pct(mine.M[a], tm) + "</td><td>" + pct(mine.F[a], tm) + "</td><td>" + pct(theirs.M[a], tt) + "</td><td>" + pct(theirs.F[a], tt) + "</td></tr>";
      }
      q("at-body").innerHTML = rows;
    }

    function areaWords(other, yi) {
      var info = infoFor(state.area);
      if (!info) return "";
      if (!other) return null; /* loading or failed: leave the message in place */
      if (state.measure !== "share") {
        return "The outline for " + proseOf(info) + " is drawn only as a share of population, because the two areas are different sizes. Choose Share of population to see it.";
      }
      var y = years[yi];
      var mineP = persons(d, yi), theirsP = persons(other, yi);
      return "Bars: " + d.prose + " at mid-" + y + ", each age as a share of its " + fmt(sum(mineP)) + " residents, median age " + medianOf(mineP).toFixed(1) +
        ". Dashed outline: " + proseOf(other) + " at mid-" + y + ", each age as a share of its " + fmt(sum(theirsP)) + " residents, median age " + medianOf(theirsP).toFixed(1) + ".";
    }

    /* ---- Follow a cohort. Kept in step with cohortInYear in src/lib/age-pyramid.ts. ---- */
    function cohortIn(yi) {
      var Y = years[yi], to = state.cohort.to, width = state.cohort.width, from = to - width;
      var youngest = Y - to, oldest = Y - from - 1;
      var lo = Math.max(0, youngest), hi = Math.min(OPEN - 1, oldest), size = 0;
      for (var a = lo; a <= hi; a++) size += d.M[yi][a] + d.F[yi][a];
      return {
        ages: lo <= hi ? [lo, hi] : null,
        size: lo <= hi ? size : 0,
        unbornYears: Math.max(0, Math.min(width, -youngest)),
        openYears: Math.max(0, Math.min(width, oldest - (OPEN - 1)))
      };
    }
    function agesWords(ages) { return ages[0] === ages[1] ? "aged " + ages[0] : "aged " + ages[0] + " to " + ages[1]; }
    function bornWords() { return "born between mid-" + (state.cohort.to - state.cohort.width) + " and mid-" + state.cohort.to; }

    var mark = null;
    function drawCohort(yi) {
      var on = state.cohort.on, Y = years[yi];
      var to = state.cohort.to, from = to - state.cohort.width;
      for (var age = 0; age < AGES; age++) {
        var b = Y - age, marked = age < OPEN && b > from && b <= to;
        ["M", "F"].forEach(function (sex) { bars[sex][age].classList.toggle("ap-dim", on && !marked); });
      }
      if (!mark) {
        mark = el("path", { "class": "ap-cohort-mark", "data-ap": "cohort-mark", fill: "none", stroke: "#171b1f", "stroke-width": 1.4, d: "" });
        svg.appendChild(mark);
      }
      var now = cohortIn(yi);
      if (on && now.ages) {
        var top = r1(rowY(now.ages[1])), bottom = r1(rowY(now.ages[0]) + G.rowHeight);
        var l = 12, r = G.width - 12;
        mark.setAttribute("d", "M" + (l + 6) + " " + top + "L" + l + " " + top + "L" + l + " " + bottom + "L" + (l + 6) + " " + bottom +
          "M" + (r - 6) + " " + top + "L" + r + " " + top + "L" + r + " " + bottom + "L" + (r - 6) + " " + bottom);
      } else mark.setAttribute("d", "");
      q("cohort-text").hidden = !on;
      if (!on) return;

      var parts = [], pop = total(d, yi);
      var people = "People " + bornWords();
      if (now.ages) {
        parts.push(people + " were " + agesWords(now.ages) + " at mid-" + Y + ": " + fmt(now.size) + " residents" +
          (state.measure === "share" ? ", " + ((now.size / pop) * 100).toFixed(1) + "% of all residents" : "") + ".");
        if (now.openYears) parts.push("Those born by mid-" + (Y - OPEN) + " were 90 or over and are not counted.");
        if (now.unbornYears) parts.push("Those born after mid-" + Y + " had not yet been born.");
      } else if (now.unbornYears === state.cohort.width) {
        parts.push(people + " had not been born by mid-" + Y + ".");
      } else {
        parts.push(people + " were all 90 or over at mid-" + Y + ", so they cannot be followed.");
      }
      var first = -1;
      for (var fi = 0; fi < years.length; fi++) if (cohortIn(fi).ages) { first = fi; break; }
      if (first >= 0 && first !== yi) {
        var f = cohortIn(first);
        parts.push("At mid-" + years[first] + (first === 0 ? ", the first year shown," : ", the first year any of them can be counted,") +
          " they were " + agesWords(f.ages) + ": " + fmt(f.size) + " residents" +
          (f.openYears ? ", leaving out those 90 or over" : "") + (f.unbornYears ? ", as the rest had not yet been born" : "") + ".");
      }
      setText("cohort-out", parts.join(" "));
    }

    function syncCohortControls() {
      q("cohort").checked = state.cohort.on;
      q("cohort-pick").hidden = !state.cohort.on;
      cohortTo.value = state.cohort.to;
      cohortWidth.value = String(state.cohort.width);
      var span = "mid-" + (state.cohort.to - state.cohort.width) + " to mid-" + state.cohort.to;
      setText("cohort-to-out", span);
      cohortTo.setAttribute("aria-valuetext", "Born between mid-" + (state.cohort.to - state.cohort.width) + " and mid-" + state.cohort.to);
    }

    /* The chart's two source lines, and the line under the chart. With another area from a
       different table (MYEB1 beside MYEB4, or the England and Wales edition beside the UK
       one), each names its own table and publication date; otherwise they stay as shipped. */
    var source1 = q("source-1"), source2 = q("source-2");
    var shipped = [source1 ? source1.textContent : "", source2 ? source2.textContent : ""];
    function fitLine(node, text) {
      node.textContent = text;
      /* Kept in step with textWidth in src/lib/age-pyramid.ts: shrink only if the line would not fit. */
      var size = Math.min(d.sourceFont, Math.floor((d.sourceRoom / (text.length * 0.56)) * 10) / 10);
      node.setAttribute("font-size", size);
    }
    function drawSources(other) {
      var below = q("source-other");
      if (!source1 || !source2) return;
      if (other) {
        fitLine(source1, "Bars: ONS, " + d.sourceShort + ".");
        fitLine(source2, "Dashed: ONS, " + other.sourceShort + ".");
        if (below) { below.textContent = "Source of the dashed outline for " + proseOf(other) + ": " + other.source + "."; below.hidden = false; }
      } else {
        fitLine(source1, shipped[0]);
        fitLine(source2, shipped[1]);
        if (below) { below.textContent = ""; below.hidden = true; }
      }
    }

    /* The sentences above the chart that say what is drawn. Kept in step with
       pyramidHowSentences in src/lib/age-pyramid.ts. Only on a page with one pyramid. */
    var howBox = document.querySelectorAll("[data-age-pyramid]").length === 1 ? document.querySelector("[data-pyramid-how]") : null;
    function drawHow(outlineYear, other) {
      if (!howBox) return;
      var y = years[state.yi];
      var bars = state.measure === "share"
        ? "Each bar shows the residents of one sex at one year of age as a share of all residents, males on the left and females on the right."
        : "Each bar is the number of residents at one year of age, males on the left and females on the right.";
      var dashed = other ? proseOf(other) + " at mid-" + y + ", each age as a share of its own residents" : null;
      var second;
      if (outlineYear !== null && dashed) second = "The bars show mid-" + y + ", the solid outline shows mid-" + outlineYear + " and the dashed outline shows " + dashed + ".";
      else if (dashed) second = "The bars show mid-" + y + " and the dashed outline shows " + dashed + ".";
      else if (outlineYear !== null) second = "The bars show mid-" + y + " and the outline shows mid-" + outlineYear + ", so the gap between them is the change.";
      else second = "The bars show mid-" + y + ", with no outline.";
      var b = howBox.querySelector('[data-how="bars"]'), o = howBox.querySelector('[data-how="outline"]');
      if (b) b.textContent = bars;
      if (o) o.textContent = second;
    }

    var drawnScale = null;
    function draw() {
      var yi = state.yi, y = years[yi];
      var scale = state.measure === "share" ? shareScale() : d.scales.people;
      var hasCompare = state.ci >= 0 && state.ci !== yi;
      var w = function (v) { return r1((v / scale.max) * G.side); };
      var m = side(d, "M", yi), f = side(d, "F", yi);
      for (var age = 0; age < AGES; age++) {
        bars.M[age].setAttribute("x", r1(leftEdge - w(m[age])));
        bars.M[age].setAttribute("width", w(m[age]));
        bars.F[age].setAttribute("width", w(f[age]));
      }
      var scaleKey = state.measure + " " + scale.max + " " + scale.step;
      if (drawnScale !== scaleKey) { drawGrid(scale); drawnScale = scaleKey; }

      q("outline-M").setAttribute("d", hasCompare ? outline(side(d, "M", state.ci), scale.max, -1) : "");
      q("outline-F").setAttribute("d", hasCompare ? outline(side(d, "F", state.ci), scale.max, 1) : "");
      var other = loadedArea();
      var showArea = !!other && state.measure === "share";
      q("ew-M").setAttribute("d", showArea ? outline(side(other, "M", yi), scale.max, -1) : "");
      q("ew-F").setAttribute("d", showArea ? outline(side(other, "F", yi), scale.max, 1) : "");

      var pop = total(d, yi), people = persons(d, yi), med = medianOf(people);
      var shareWord = state.measure === "share" ? "share of " : "";
      setText("head", d.name + ", mid-" + y);
      setText("sub-now", "Bars: mid-" + y + ", " + shareWord + fmt(pop) + " residents");
      var thenGroup = q("sub-then-group");
      if (hasCompare) {
        thenGroup.removeAttribute("display");
        setText("sub-then", "Outline: mid-" + years[state.ci] + ", " + shareWord + fmt(total(d, state.ci)) + " residents");
      } else thenGroup.setAttribute("display", "none");
      var ewGroup = q("sub-ew-group");
      if (showArea) {
        ewGroup.removeAttribute("display");
        setText("sub-ew", "Dashed: " + other.name + ", mid-" + y);
      } else ewGroup.setAttribute("display", "none");
      setText("axis-label", state.measure === "share"
        ? "Share of all residents at each single year of age (90+ is 90 and over)"
        : "People at each single year of age (90+ is 90 and over)");
      setText("svg-title", d.name + ": population by single year of age and sex, mid-" + y + (hasCompare ? " against mid-" + years[state.ci] : "") + (showArea ? ", with " + other.name + " as a dashed outline" : ""));
      var twoSources = showArea && other.source !== d.sourceLine;
      setText("svg-desc", "Back-to-back bars, males on the left and females on the right, with age rising upwards from 0. Mid-" + y + ": " + fmt(pop) + " residents, median age " + med.toFixed(1) + "." +
        (showArea ? " Dashed outline: " + proseOf(other) + " at mid-" + y + ", each age as a share of its own residents." : "") +
        (twoSources ? " Sources: bars, " + d.sourceLine + "; dashed outline, " + other.source + "." : " Source: " + d.sourceLine + "."));
      drawSources(twoSources ? other : null);
      drawHow(hasCompare ? years[state.ci] : null, showArea ? other : null);
      var words2 = areaWords(other, yi);
      if (words2 !== null) setText("area-out", words2);
      drawAreaTable(other, yi);
      drawCohort(yi);

      /* Figures panel. The comparison follows the outline; with none chosen it is the first year. */
      var ri = hasCompare ? state.ci : (yi === 0 ? -1 : 0);
      var than = ri >= 0 ? " than mid-" + years[ri] : "";
      setText("r-heading", "Mid-" + y + " in figures");
      setText("r-pop", fmt(pop));
      setText("r-median", med.toFixed(1));
      var bands = { "0-17": [0, 17], "18-64": [18, 64], "65+": [65, OPEN] };
      var range = function (list, from, to) { var t = 0; for (var a = from; a <= to; a++) t += list[a]; return t; };
      var thenPeople = ri >= 0 ? persons(d, ri) : null;
      setText("r-pop-d", ri >= 0 ? words(pop, total(d, ri), "more", "fewer") + than : "the first year in the series");
      if (ri >= 0) {
        var md = Number(med.toFixed(1)) - Number(medianOf(thenPeople).toFixed(1));
        setText("r-median-d", md === 0 ? "the same as mid-" + years[ri] : Math.abs(md).toFixed(1) + " years " + (md > 0 ? "higher" : "lower") + than);
      } else setText("r-median-d", "the first year in the series");
      Object.keys(bands).forEach(function (key) {
        var v = range(people, bands[key][0], bands[key][1]);
        setText("r-band-" + key, fmt(v));
        setText("r-share-" + key, ((v / pop) * 100).toFixed(1) + "% of residents");
        setText("r-band-d-" + key, ri >= 0 ? words(v, range(thenPeople, bands[key][0], bands[key][1]), "more", "fewer") + than : "the first year in the series");
      });

      /* Table. */
      var body = q("t-body");
      if (body) {
        var rows = "";
        for (var a2 = 0; a2 < AGES; a2++) {
          rows += '<tr><th scope="row">' + (a2 === OPEN ? "90 and over" : a2) + "</th><td>" + fmt(d.M[yi][a2]) + "</td><td>" + fmt(d.F[yi][a2]) + "</td><td>" + fmt(people[a2]) + "</td></tr>";
        }
        body.innerHTML = rows;
      }
      setText("t-year", "mid-" + y);
      setText("t-caption-year", "mid-" + y);

      var yearInput = q("year");
      yearInput.value = y;
      yearInput.setAttribute("aria-valuetext", "Mid-" + y + ", ONS estimate");
      setText("year-out", "Mid-" + y);
      readAge();
    }

    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
      var play = q("play");
      play.textContent = "Play";
      play.setAttribute("aria-pressed", "false");
    }

    q("year").addEventListener("input", function (e) {
      stop();
      state.yi = years.indexOf(Number(e.target.value));
      draw();
    });

    q("play").addEventListener("click", function () {
      if (timer) { stop(); return; }
      if (state.yi === last) state.yi = 0; else state.yi += 1;
      draw();
      var play = q("play");
      play.textContent = "Pause";
      play.setAttribute("aria-pressed", "true");
      timer = setInterval(function () {
        if (state.yi >= last) { stop(); return; }
        state.yi += 1;
        draw();
        if (state.yi >= last) stop();
      }, reduced ? 1400 : 900);
    });

    root.querySelectorAll('[data-ap="measure"]').forEach(function (input) {
      input.addEventListener("change", function () {
        if (!input.checked) return;
        state.measure = input.value;
        draw();
      });
    });

    q("compare").addEventListener("change", function (e) {
      state.ci = e.target.value === "" ? -1 : years.indexOf(Number(e.target.value));
      draw();
    });

    q("area").addEventListener("change", function (e) { chooseArea(e.target.value); });
    root.querySelectorAll('[data-ap="area-suggest"]').forEach(function (b) {
      b.addEventListener("click", function () {
        var slug = b.getAttribute("data-slug");
        chooseArea(state.area === slug ? "" : slug);
      });
    });

    q("cohort").addEventListener("change", function (e) { state.cohort.on = e.target.checked; syncCohortControls(); draw(); });
    cohortTo.addEventListener("input", function () { state.cohort.to = Number(cohortTo.value); syncCohortControls(); draw(); });
    cohortWidth.addEventListener("change", function () { state.cohort.width = Number(cohortWidth.value); syncCohortControls(); draw(); });
    q("follow-age").addEventListener("click", function () {
      if (state.age === OPEN) {
        setText("age-out", "The 90 and over bar counts every age from 90 up together, so it cannot be followed.");
        return;
      }
      state.cohort = { on: true, to: years[state.yi] - state.age, width: 1 };
      syncCohortControls();
      draw();
    });

    q("age").addEventListener("input", function (e) { state.age = Number(e.target.value); state.reading = true; readAge(); });

    /* Pointing at a row reads that age; the slider does the same from the keyboard. */
    function ageAt(clientY) {
      var box = svg.getBoundingClientRect();
      var y = ((clientY - box.top) / box.height) * G.height;
      if (y < G.top || y > d.plotBottom) return null;
      if (y < G.top + G.rowHeight + G.openGap / 2) return OPEN;
      var age = OPEN - 1 - Math.floor((y - (G.top + G.rowHeight + G.openGap)) / G.rowHeight);
      return Math.max(0, Math.min(OPEN - 1, age));
    }
    function point(e) {
      var age = ageAt(e.clientY);
      if (age === null) return;
      state.age = age;
      state.reading = true;
      q("age").value = age;
      readAge();
    }
    svg.addEventListener("pointermove", point);
    svg.addEventListener("pointerdown", point);

    root.classList.add("ap-js");
    syncCohortControls();
    draw();

    /* The picker lists every area A to Z, from one small file. An area named in the
       address (?compare=<slug>) is drawn once it is known to have a pyramid. */
    var asked = new URLSearchParams(window.location.search).get("compare");
    if (asked && infoFor(asked)) chooseArea(asked);
    fetch(d.areasUrl)
      .then(function (res) { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then(function (list) {
        areaList = list;
        var select = q("area");
        while (select.options.length > 1) select.remove(1);
        list.forEach(function (a) { if (a.slug !== d.slug) select.appendChild(new Option(a.name, a.slug)); });
        if (asked && !state.area && infoFor(asked)) chooseArea(asked);
        else syncAreaControls();
      })
      .catch(function () { /* the suggestions still work */ });
  }

  function start() { document.querySelectorAll("[data-age-pyramid]").forEach(init); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
