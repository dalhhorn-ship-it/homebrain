// Highlights the tab of the section in view. Tabs are plain anchors and work without this script.
(function () {
  var links = document.querySelectorAll(".tabs a");
  if (!("IntersectionObserver" in window) || !links.length) return;
  var map = {}, seen = {}, byEl = [], i, id, el;
  for (i = 0; i < links.length; i++) {
    id = links[i].getAttribute("href").slice(1);
    el = document.getElementById(id);
    if (el) { map[id] = links[i]; seen[id] = false; byEl.push([el.closest("section") || el, id]); }
  }
  function mark() {
    var on = null, k;
    for (k in map) if (seen[k]) on = k; // last visible section in document order wins
    for (k in map) {
      if (k === on) { map[k].setAttribute("aria-current", "true"); var ul = map[k].closest("ul"), r = map[k].getBoundingClientRect(), u = ul.getBoundingClientRect(); if (r.left < u.left || r.right > u.right) ul.scrollLeft += r.left - u.left - 8; }
      else map[k].removeAttribute("aria-current");
    }
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { byEl.forEach(function (p) { if (p[0] === e.target) seen[p[1]] = e.isIntersecting; }); });
    mark();
  }, { rootMargin: "-30% 0px -60% 0px" });
  byEl.forEach(function (p) { io.observe(p[0]); });
})();
