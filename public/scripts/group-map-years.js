/* The projected years on county and region maps (src/lib/map/group-projection.ts). The
   map holds each projected year as data- attributes; with no script it shows the first
   year and the table gives both. These buttons switch the map between the years. No library. */
(function () {
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function init(root) {
    var svg = root.querySelector(".gm-projected-map svg");
    var group = root.querySelector(".gm-years");
    if (!svg || !group) return;
    var m = root.getAttribute("data-key");
    function apply(y) {
      var f = "data-" + m + "-f-" + y, t = "data-" + m + "-t-" + y, a = "data-" + m + "-a-" + y;
      each(svg.querySelectorAll("[" + f + "]"), function (el) { el.setAttribute("fill", el.getAttribute(f)); });
      each(svg.querySelectorAll("[" + t + "]"), function (el) { el.textContent = el.getAttribute(t); });
      each(svg.querySelectorAll("[" + a + "]"), function (el) { el.textContent = el.getAttribute(a); });
      each(svg.querySelectorAll("g[data-years]"), function (g) {
        if ((" " + g.getAttribute("data-years") + " ").indexOf(" " + y + " ") >= 0) g.removeAttribute("display");
        else g.setAttribute("display", "none");
      });
      svg.setAttribute("data-" + m + "-year", y);
      each(group.querySelectorAll("button[data-year]"), function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-year") === String(y) ? "true" : "false");
      });
    }
    each(group.querySelectorAll("button[data-year]"), function (b) {
      b.addEventListener("click", function () { apply(b.getAttribute("data-year")); });
    });
    group.hidden = false;
  }
  each(document.querySelectorAll("[data-group-projection]"), init);
})();
