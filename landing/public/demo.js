// Calendar-choice demo: shows or hides events by data-kind. Nothing is stored or sent.
(function () {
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
    if (live) live.textContent = shown + (shown === 1 ? " afspraak" : " afspraken") + " in je agenda";
  }
  switches.forEach(function (s) { s.addEventListener("change", update); });
  update();

  // Waitlist forms: send with fetch when possible, otherwise the plain form post still works.
  var ERR = "Dat is niet gelukt. Probeer het over een minuut opnieuw.";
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
        body: JSON.stringify({ email: email, website: form.elements.website.value })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          msg.textContent = x.j.message;
          if (x.ok) { form.reset(); } else { msg.className = "msg err"; }
        })
        .catch(function () { msg.className = "msg err"; msg.textContent = ERR; });
    });
  });
  if (location.search.indexOf("fout=email") > -1) {
    document.querySelectorAll(".msg").forEach(function (m) {
      m.className = "msg err"; m.textContent = "Vul een e-mailadres in, zoals naam@voorbeeld.nl.";
    });
  }
})();
