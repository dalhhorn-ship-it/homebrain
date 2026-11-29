// Calendar-choice demo: shows or hides events by data-kind. Nothing is stored or sent.
(function () {
  var EN = document.documentElement.lang === "en";
  var T = EN
    ? { one: " event", many: " events", tail: " in your calendar", err: "That did not work. Try again in a minute.", invalid: "Enter an email address, like name@example.com." }
    : { one: " afspraak", many: " afspraken", tail: " in je agenda", err: "Dat is niet gelukt. Probeer het over een minuut opnieuw.", invalid: "Vul een e-mailadres in, zoals naam@voorbeeld.nl." };
  var switches = document.querySelectorAll('input[data-kind-toggle]');
  var live = document.getElementById("demo-count");
  function update() {
    var on = {};
    switches.forEach(function (s) { on[s.getAttribute("data-kind-toggle")] = s.checked; });
    var shown = 0;
    document.querySelectorAll(".week [data-kind]").forEach(function (el) {
      var visible = !!on[el.getAttribute("data-kind")];
      el.hidden = !visible;
      if (visible) shown++;
    });
    document.querySelectorAll(".day").forEach(function (d) {
      var n = d.querySelectorAll("[data-kind]:not([hidden])").length;
      var e = d.querySelector(".empty");
      if (e) e.hidden = n > 0;
    });
    if (live) live.textContent = shown + (shown === 1 ? T.one : T.many) + T.tail;
  }
  switches.forEach(function (s) { s.addEventListener("change", update); });
  update();

  // Waitlist forms: send with fetch when possible, otherwise the plain form post still works.
  var ERR = T.err;
  document.querySelectorAll("form.signup").forEach(function (form) {
    form.addEventListener("submit", function (ev) {
      if (!window.fetch) return;
      ev.preventDefault();
      var msg = form.querySelector(".msg");
      var email = form.elements.email.value;
      msg.className = "msg"; msg.textContent = "";
      fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email, website: form.elements.website.value, lang: EN ? "en" : "nl" })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          msg.textContent = x.j.message;
          if (x.ok) { form.reset(); } else { msg.className = "msg err"; }
        })
        .catch(function () { msg.className = "msg err"; msg.textContent = ERR; });
    });
  });
  if (/[?&](fout|error)=email/.test(location.search)) {
    document.querySelectorAll(".msg").forEach(function (m) {
      m.className = "msg err"; m.textContent = T.invalid;
    });
  }
  if (/[?&](fout|error)=network/.test(location.search)) {
    document.querySelectorAll(".msg").forEach(function (m) { m.className = "msg err"; m.textContent = T.err; });
  }
})();
