// Wall page (HC-15). No app code. Token comes from the URL fragment (#t=...) and is sent as a header only.
(function () {
  var REFRESH_MS = Math.max(30000, Number(new URLSearchParams(location.search).get("refresh")) || 5 * 60 * 1000);
  var m = /(?:^#|&)t=([A-Za-z0-9_-]+)/.exec(location.hash);
  var token = m && m[1];
  var list = document.getElementById("dates");
  var modeEl = document.getElementById("mode");
  var hint = document.getElementById("hint");
  var wake = null;

  function requestWake() {
    if (!("wakeLock" in navigator)) return;
    navigator.wakeLock.request("screen").then(function (s) { wake = s; s.addEventListener("release", function () { wake = null; }); }).catch(function () {});
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && !wake) requestWake(); });

  var DAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  var MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  function label(d) {
    var p = d.start.slice(0, 10).split("-");
    var day = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    var s = DAYS[day.getUTCDay()] + " " + +p[2] + " " + MONTHS[+p[1] - 1];
    if (!d.allDay && d.start.length > 10) s += ", " + new Date(d.start).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
    return s;
  }

  function render(data) {
    modeEl.textContent = data.mode === "loui" ? "Alleen Loui" : "Hele gezin";
    list.textContent = "";
    data.dates.forEach(function (d) {
      var li = document.createElement("li");
      var t = document.createElement("strong");
      t.textContent = d.title + (d.kid ? " (" + d.kid + ")" : "");
      var w = document.createElement("span");
      w.textContent = label(d);
      li.appendChild(t);
      li.appendChild(w);
      list.appendChild(li);
    });
    if (!data.dates.length) { var e = document.createElement("li"); e.textContent = "Geen aankomende data"; list.appendChild(e); }
  }

  function load() {
    if (!token) { hint.hidden = false; hint.textContent = "Geen geldige link"; return; }
    fetch("/api/wall/dates", { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
      .then(function (r) {
        if (r.status === 401 || r.status === 403) { list.textContent = ""; modeEl.textContent = ""; hint.hidden = false; hint.textContent = "Link is niet meer geldig"; return null; }
        if (!r.ok) throw new Error("status");
        return r.json();
      })
      .then(function (data) { if (data) { hint.hidden = true; render(data); } })
      .catch(function () { hint.hidden = false; hint.textContent = "Offline, laatste gegevens getoond"; });
  }

  requestWake();
  load();
  setInterval(load, REFRESH_MS);
})();
