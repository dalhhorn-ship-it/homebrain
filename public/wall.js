// Wall "Mijn week" (HC-37, HC-40 "Allebei"). No app code. The token comes from the URL fragment (#t=...) and is sent as a header only.
// All text from the server is set with textContent, never as markup.
(function () {
  var REFRESH_MS = Math.max(30000, Number(new URLSearchParams(location.search).get("refresh")) || 5 * 60 * 1000);
  // After this long without a touch the wall goes back to the current week and the saved kid (?idle= overrides, for tests).
  var IDLE_MS = Math.max(1000, Number(new URLSearchParams(location.search).get("idle")) || 5 * 60 * 1000);
  var m = /(?:^#|&)t=([A-Za-z0-9_-]+)/.exec(location.hash);
  var token = m && m[1];
  var el = function (id) { return document.getElementById(id); };
  var hint = el("hint");
  var wake = null;

  // wall.kid is a kid id or "both" (Allebei, the default when nothing is saved on this device).
  var BOTH = "both";
  var state = { kid: null, week: null, data: null };
  try { state.kid = localStorage.getItem("wall.kid"); } catch (e) { /* storage blocked: no memory */ }
  if (!state.kid) state.kid = BOTH;
  function saveKid(id) { try { localStorage.setItem("wall.kid", id); } catch (e) { /* ignore */ } }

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

  function renderKids(first, both) {
    var box = el("kids");
    box.textContent = "";
    function add(label, pressed, id) {
      var b = node("button", "", label);
      b.type = "button";
      b.setAttribute("aria-pressed", pressed ? "true" : "false");
      b.addEventListener("click", function () { setKid(id); });
      box.appendChild(b);
    }
    first.kids.forEach(function (k) { add(k.name, !both && k.id === first.kid.id, k.id); });
    if (first.kids.length >= 2) add("Allebei", both, BOTH);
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
    data.tasks.forEach(function (t) { tiles.appendChild(taskTile(t, updateProgress)); });
    el("empty").hidden = data.tasks.length > 0;
    updateProgress();
    var more = el("more");
    more.hidden = !data.more;
    more.textContent = data.more ? "+" + data.more + " meer" : "";
  }

  function updateProgress() {
    var d = state.data;
    var done = d.tasks.filter(function (x) { return x.done; }).length;
    el("progress").textContent = d.tasks.length ? done + " / " + d.tasks.length + " klaar" : "";
  }

  function paint(btn, t) {
    btn.setAttribute("aria-checked", t.done ? "true" : "false");
    btn.firstChild.textContent = t.done ? "\u2713" : "";
  }

  // A tile is a checkbox button: tap = done at once, tap again = undo. The server decides; on any failure the tile goes back.
  function taskTile(t, changed) {
    var li = node("li");
    var btn = node("button", "tile");
    btn.type = "button";
    btn.setAttribute("role", "checkbox");
    btn.setAttribute("data-id", t.id);
    btn.appendChild(node("span", "box", ""));
    var label = node("span", "label");
    label.appendChild(node("span", "t", t.title));
    if (t.late && !t.done) label.appendChild(node("span", "late", "te laat"));
    btn.appendChild(label);
    paint(btn, t);
    btn.addEventListener("click", function () { tick(btn, t, changed); });
    li.appendChild(btn);
    return li;
  }

  function tick(btn, t, changed) {
    if (btn.disabled || !token) return;
    var before = t.done;
    var next = !before;
    btn.disabled = true;
    t.done = next;
    paint(btn, t);
    changed();
    fetch("/api/wall/cards/" + encodeURIComponent(t.id) + "/done", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ done: next }),
      cache: "no-store"
    })
      .then(function (r) {
        if (r.status === 401) { dead(); return; }
        if (!r.ok) throw new Error("status");
        hint.hidden = true;
        load();
      })
      .catch(function () {
        t.done = before;
        paint(btn, t);
        changed();
        btn.disabled = false;
        say("Opslaan lukte niet, probeer opnieuw");
      });
  }

  var KIDCLS = ["kid-a", "kid-b"];

  /** Allebei: a name column and seven day columns, one row per kid (compact one-line blocks), then one task panel per kid. */
  function renderBoth(weeks) {
    var box = el("both");
    box.textContent = "";
    var grid = node("div", "grid");
    var head = node("div", "row head-row");
    head.appendChild(node("span", "name", ""));
    weeks[0].days.forEach(function (d, i) {
      var h = node("h2", "dayhead" + (d.date === weeks[0].today ? " today" : ""), dayHead(d.date, i));
      if (d.date === weeks[0].today) h.appendChild(node("span", "tag-today", "Vandaag"));
      head.appendChild(h);
    });
    grid.appendChild(head);
    weeks.forEach(function (w, ki) {
      var row = node("div", "row " + KIDCLS[ki]);
      row.appendChild(node("h2", "name", w.kid.name));
      w.days.forEach(function (d) {
        var cell = node("div", "cell" + (d.date === w.today ? " today" : ""));
        if (d.note) cell.appendChild(node("p", "note", d.note));
        if (!d.blocks.length) cell.appendChild(node("p", "free", "Vrij"));
        d.blocks.forEach(function (b) {
          var blk = node("div", "block t-" + b.tag);
          if (b.start) blk.appendChild(node("span", "time", b.start));
          blk.appendChild(node("span", "title", b.title));
          blk.appendChild(node("span", "tag", b.tag));
          cell.appendChild(blk);
        });
        row.appendChild(cell);
      });
      grid.appendChild(row);
    });
    box.appendChild(grid);
    var panels = node("div", "panels");
    weeks.forEach(function (w, ki) {
      var panel = node("section", "panel " + KIDCLS[ki]);
      var ph = node("div", "panel-head");
      ph.appendChild(node("h2", "", w.kid.name));
      var prog = node("p", "progress muted", "");
      ph.appendChild(prog);
      if (w.more) ph.appendChild(node("p", "more muted", "+" + w.more + " meer"));
      panel.appendChild(ph);
      var changed = function () {
        var done = w.tasks.filter(function (x) { return x.done; }).length;
        prog.textContent = w.tasks.length ? done + " / " + w.tasks.length + " klaar" : "";
      };
      var tl = node("ul", "tiles");
      w.tasks.forEach(function (t) { tl.appendChild(taskTile(t, changed)); });
      if (!w.tasks.length) panel.appendChild(node("p", "muted", "Geen taken deze week"));
      panel.appendChild(tl);
      changed();
      panels.appendChild(panel);
    });
    box.appendChild(panels);
  }

  function render(data) {
    var both = !!data.weeks && data.weeks.length > 1;
    var weeks = data.weeks || [data];
    var first = weeks[0];
    if (!data.weeks && state.kid !== BOTH && data.kid.id !== state.kid) {
      // The saved kid is gone (the read fell back to the first kid): with two kids go to Allebei, else adopt the one kid.
      if (data.kids.length >= 2) { state.kid = BOTH; saveKid(BOTH); load(); return; }
      state.kid = data.kid.id; saveKid(state.kid);
    }
    state.data = first;
    hint.hidden = true;
    chrome(false);
    el("days").hidden = both; el("tasks").hidden = both; el("both").hidden = !both;
    el("weeklabel").textContent = "Week " + first.week.isoWeek + " \u00b7 " + first.week.label;
    el("prev").disabled = !first.prev;
    el("next").disabled = !first.next;
    renderKids(first, both);
    if (both) { renderBoth(weeks); return; }
    renderDays(first);
    renderTasks(first);
  }

  function say(text) { hint.hidden = false; hint.textContent = text; }

  /** Revoked or invalid link: no heading, kid switch or week controls, only the message. */
  function chrome(off) {
    ["kids", "tasks-h", "nav"].forEach(function (id) { el(id).hidden = off; });
    if (off) { el("both").hidden = true; el("tasks").hidden = false; el("days").hidden = false; }
  }

  function dead() {
    chrome(true);
    el("weeklabel").textContent = "";
    el("days").textContent = "";
    el("both").textContent = "";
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

  function setKid(id) { state.kid = id; saveKid(id); load(); }
  function go(week) { state.week = week; load(); }

  el("prev").addEventListener("click", function () { if (state.data && state.data.prev) go(state.data.prev); });
  el("next").addEventListener("click", function () { if (state.data && state.data.next) go(state.data.next); });
  el("today").addEventListener("click", function () { go(null); });

  var idleTimer = null;
  function savedKid() { try { return localStorage.getItem("wall.kid") || BOTH; } catch (e) { return BOTH; } }
  function backHome() {
    idleTimer = null;
    var kid = savedKid();
    if (state.week === null && kid === state.kid) return; // already home
    state.week = null;
    state.kid = kid;
    load();
  }
  function touched() { if (idleTimer) clearTimeout(idleTimer); idleTimer = setTimeout(backHome, IDLE_MS); }
  document.addEventListener("pointerdown", touched, true);

  requestWake();
  touched();
  load();
  setInterval(load, REFRESH_MS);
})();
