// Wall "Mijn week" (HC-37). No app code. The token comes from the URL fragment (#t=...) and is sent as a header only.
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
  function taskTile(t) {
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
    btn.addEventListener("click", function () { tick(btn, t); });
    li.appendChild(btn);
    return li;
  }

  function tick(btn, t) {
    if (btn.disabled || !token) return;
    var before = t.done;
    var next = !before;
    btn.disabled = true;
    t.done = next;
    paint(btn, t);
    updateProgress();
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
        updateProgress();
        btn.disabled = false;
        say("Opslaan lukte niet, probeer opnieuw");
      });
  }

  function render(data) {
    state.data = data;
    if (data.kid.id !== state.kid) { state.kid = data.kid.id; try { localStorage.setItem("wall.kid", state.kid); } catch (e) { /* ignore */ } }
    hint.hidden = true;
    chrome(false);
    el("weeklabel").textContent = "Week " + data.week.isoWeek + " · " + data.week.label;
    el("prev").disabled = !data.prev;
    el("next").disabled = !data.next;
    renderKids(data);
    renderDays(data);
    renderTasks(data);
  }

  function say(text) { hint.hidden = false; hint.textContent = text; }

  /** Revoked or invalid link: no heading, kid switch or week controls, only the message. */
  function chrome(off) {
    ["kids", "tasks-h", "nav"].forEach(function (id) { el(id).hidden = off; });
  }

  function dead() {
    chrome(true);
    el("weeklabel").textContent = "";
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

  var idleTimer = null;
  function savedKid() { try { return localStorage.getItem("wall.kid"); } catch (e) { return null; } }
  function backHome() {
    idleTimer = null;
    var kid = savedKid();
    if (state.week === null && (!kid || kid === state.kid)) return; // already home
    state.week = null;
    if (kid) state.kid = kid;
    load();
  }
  function touched() { if (idleTimer) clearTimeout(idleTimer); idleTimer = setTimeout(backHome, IDLE_MS); }
  document.addEventListener("pointerdown", touched, true);

  requestWake();
  touched();
  load();
  setInterval(load, REFRESH_MS);
})();
