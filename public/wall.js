// Wall "Mijn week" (HC-37). No app code. The token comes from the URL fragment (#t=...) and is sent as a header only.
// All text from the server is set with textContent, never as markup.
(function () {
  var REFRESH_MS = Math.max(30000, Number(new URLSearchParams(location.search).get("refresh")) || 5 * 60 * 1000);
  var m = /(?:^#|&)t=([A-Za-z0-9_-]+)/.exec(location.hash);
  var token = m && m[1];
  var el = function (id) { return document.getElementById(id); };
  var hint = el("hint");
  var wake = null;

  var state = { kid: null, week: null, data: null };
  try { state.kid = localStorage.getItem("wall.kid"); } catch (e) { /* storage blocked: no memory */ }

  function requestWake() {
    if (!("wakeLock" in navigator)) return;
    navigator.wakeLock.request("screen").then(function (s) { wake = s; s.addEventListener("release", function () { wake = null; }); }).catch(function () {});
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && !wake) requestWake(); });

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  var WD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
  function dayHead(date, i) { return WD[i] + " " + Number(date.slice(8)); }

  function renderKids(data) {
    var box = el("kids");
    box.textContent = "";
    data.kids.forEach(function (k) {
      var b = node("button", "", k.name);
      b.type = "button";
      b.setAttribute("aria-pressed", k.id === data.kid.id ? "true" : "false");
      b.addEventListener("click", function () { setKid(k.id); });
      box.appendChild(b);
    });
  }

  function renderDays(data) {
    var box = el("days");
    box.textContent = "";
    data.days.forEach(function (d, i) {
      var col = node("section", "day" + (d.date === data.today ? " today" : ""));
      var h = node("h2", "", dayHead(d.date, i));
      if (d.date === data.today) h.appendChild(node("span", "tag-today", "Vandaag"));
      col.appendChild(h);
      var list = node("div", "blocks");
      if (d.note) list.appendChild(node("p", "note", d.note));
      if (!d.blocks.length) list.appendChild(node("p", "free", "Vrije dag, geen vaste blokken"));
      d.blocks.forEach(function (b) {
        var blk = node("div", "block t-" + b.tag);
        if (b.start) blk.appendChild(node("span", "time", b.end ? b.start + "-" + b.end : b.start));
        blk.appendChild(node("span", "title", b.title));
        blk.appendChild(node("span", "tag", b.tag));
        list.appendChild(blk);
      });
      col.appendChild(list);
      box.appendChild(col);
    });
  }

  function renderTasks(data) {
    var tiles = el("tiles");
    tiles.textContent = "";
    data.tasks.forEach(function (t) { tiles.appendChild(taskTile(t)); });
    el("empty").hidden = data.tasks.length > 0;
    el("progress").textContent = data.tasks.length ? data.progress.done + " / " + data.progress.total + " klaar" : "";
    var more = el("more");
    more.hidden = !data.more;
    more.textContent = data.more ? "+" + data.more + " meer" : "";
  }

  // Read-only tile; slice 2 turns it into a tick button.
  function taskTile(t) {
    var li = node("li", "tile");
    li.setAttribute("data-id", t.id);
    li.appendChild(node("span", "box", t.done ? "✓" : ""));
    var label = node("span", "label");
    label.appendChild(node("span", "t", t.title));
    if (t.late && !t.done) label.appendChild(node("span", "late", "te laat"));
    li.appendChild(label);
    return li;
  }

  function render(data) {
    state.data = data;
    if (data.kid.id !== state.kid) { state.kid = data.kid.id; try { localStorage.setItem("wall.kid", state.kid); } catch (e) { /* ignore */ } }
    hint.hidden = true;
    el("weeklabel").textContent = "Week " + data.week.isoWeek + " · " + data.week.label;
    el("prev").disabled = !data.prev;
    el("next").disabled = !data.next;
    renderKids(data);
    renderDays(data);
    renderTasks(data);
  }

  function say(text) { hint.hidden = false; hint.textContent = text; }

  function dead() {
    el("days").textContent = "";
    el("tiles").textContent = "";
    el("kids").textContent = "";
    el("progress").textContent = "";
    el("more").hidden = true;
    el("empty").hidden = true;
    say("Deze link werkt niet meer. Vraag een nieuwe link in de app.");
  }

  function load() {
    if (!token) { dead(); return; }
    var q = [];
    if (state.kid) q.push("kid=" + encodeURIComponent(state.kid));
    if (state.week) q.push("week=" + encodeURIComponent(state.week));
    fetch("/api/wall/week" + (q.length ? "?" + q.join("&") : ""), { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
      .then(function (r) {
        if (r.status === 401 || r.status === 403) { dead(); return null; }
        if (r.status === 400 && state.week) { state.week = null; load(); return null; } // out of range: back to this week
        if (!r.ok) throw new Error("status");
        return r.json();
      })
      .then(function (data) { if (data) render(data); })
      .catch(function () { say("Offline, laatste gegevens getoond"); });
  }

  function setKid(id) { state.kid = id; try { localStorage.setItem("wall.kid", id); } catch (e) { /* ignore */ } load(); }
  function go(week) { state.week = week; load(); }

  el("prev").addEventListener("click", function () { if (state.data && state.data.prev) go(state.data.prev); });
  el("next").addEventListener("click", function () { if (state.data && state.data.next) go(state.data.next); });
  el("today").addEventListener("click", function () { go(null); });

  requestWake();
  load();
  setInterval(load, REFRESH_MS);
})();
