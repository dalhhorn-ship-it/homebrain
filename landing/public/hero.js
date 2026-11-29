/* Hero visual "Noise in, calm out": six invented messages flow into the Parent OS core, four calm results come out.
   Plain JS, no libraries. render(t) is a pure function of time. Labels per page language (html lang). */
(() => {
  const stage = document.getElementById('hero-stage');
  if (!stage) return;
  const NS = 'http://www.w3.org/2000/svg';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const easeIO = p => -(Math.cos(Math.PI * p) - 1) / 2;
  const easeOut = p => 1 - Math.pow(1 - p, 3);
  const easeBack = p => { const c1 = 1.15, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const TXT = {
    en: {
      inbox: 'Inbox · this week', inboxN: 'Inbox', core: 'Parent OS', week: 'Your week',
      inputs: ['Group 5 newsletter.pdf', 'Re: Re: lice check', 'BSO winter menu', 'Fwd: Museum trip', 'Photo album link', 'School year .ics'],
      outs: [
        ['Calendar', 'In calendar', 'Fri 11 Dec · Study day'],
        ['Task · one owner', 'Parent 1', 'Museum trip form'],
        ['Test practice', ['Mo', 'Tu', 'We'], 'Spelling · Thu'],
        ['Sunday digest', 'Sun 18:00', '2 newsletters summarised'],
      ],
      waiting: '6 new · waiting', reading: n => `reading ${n} of 6`, done: '6 read · 4 kept', short: ['6 new', n => `${n}/6`, '4 of 6 kept'],
    },
    nl: {
      inbox: 'Inbox · deze week', inboxN: 'Inbox', core: 'Parent OS', week: 'Jouw week',
      inputs: ['Groep 5 nieuwsbrief.pdf', 'Re: Re: luizencontrole', 'BSO wintermenu', 'Fwd: Museumuitje', 'Link fotoalbum', 'Schooljaar .ics'],
      outs: [
        ['Agenda', 'In agenda', 'vr 11 dec · Studiedag'],
        ['Taak · één eigenaar', 'Ouder 1', 'Museumformulier'],
        ['Toets oefenen', ['ma', 'di', 'wo'], 'Spelling oefenen · do'],
        ['Zondagoverzicht', 'zo 18:00', '2 brieven samengevat'],
      ],
      waiting: '6 nieuw · wacht', reading: n => `lezen ${n} van 6`, done: '6 gelezen · 4 bewaard', short: ['6 nieuw', n => `${n}/6`, '4 van 6 bewaard'],
    },
  };
  const L = TXT[(document.documentElement.lang || 'en').slice(0, 2)] || TXT.en;

  // Timeline (seconds). One cycle = one morning.
  const T = 18, START = 2.0, GAP = 1.1, TRAVEL = 4.2, EMERGE = 1.3, RESET = 14.0, HOLD_END = 15.8, FADE = 1.4;
  const INPUTS = [
    { tag: 'PDF',  row: 0, k: 3, out: 2 },
    { tag: 'MAIL', row: 1, k: 1, out: -1 },
    { tag: 'MAIL', row: 2, k: 5, out: 3 },
    { tag: 'FWD',  row: 3, k: 2, out: 1 },
    { tag: 'LINK', row: 4, k: 4, out: -1 },
    { tag: 'ICS',  row: 5, k: 0, out: 0 },
  ];
  INPUTS.forEach((d, i) => { d.label = L.inputs[i]; d.s = START + d.k * GAP; d.a = d.s + TRAVEL; d.ghost = d.out < 0; d.ph = i * 1.7 + 0.4; d.rot0 = [-2.2, 1.6, -1.1, 2.4, -1.6, 1.2][i]; });
  const OUT_T = [0, 0, 0, 0];
  INPUTS.forEach(d => { if (d.out >= 0) OUT_T[d.out] = d.a + 0.25; });

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const OUT_HTML = [
    o => `<div class="o-top"><span class="o-kind">${esc(o[0])}</span><span class="pill clear">${esc(o[1])}</span></div><div class="o-title">${esc(o[2])}</div>`,
    o => `<div class="o-top"><span class="o-kind">${esc(o[0])}</span><span class="avatar" title="${esc(o[1])}">P1</span></div><div class="o-title"><span class="key">MILA-7</span> · ${esc(o[2])}</div>`,
    o => `<div class="o-top"><span class="o-kind">${esc(o[0])}</span><span class="chips">${o[1].map(c => `<span>${esc(c)}</span>`).join('')}</span></div><div class="o-title">${esc(o[2])}</div>`,
    o => `<div class="o-top"><span class="o-kind">${esc(o[0])}</span><span class="pill advisory">${esc(o[1])}</span></div><div class="o-title">${esc(o[2])}</div>`,
  ].map((f, i) => f(L.outs[i]));

  // ---------- Build the stage once (replaces the no-JS still list; role="img" and aria-label stay) ----------
  stage.textContent = '';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const mk = (tag, cls, parent) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); parent.appendChild(e); return e; };
  const gRings = mk('g', '', svg), gPaths = mk('g', '', svg), gComets = mk('g', '', svg), gRipples = mk('g', '', svg);
  const rings = [mk('circle', 'ring', gRings), mk('circle', 'ring', gRings), mk('circle', 'ring', gRings)];
  const dashRing = mk('circle', 'ring dash', gRings);
  stage.appendChild(svg);
  const halo = document.createElement('div'); halo.className = 'halo'; halo.setAttribute('aria-hidden', 'true'); stage.appendChild(halo);
  const labels = [0, 1, 2].map(() => { const e = document.createElement('div'); e.className = 'col-label'; e.setAttribute('aria-hidden', 'true'); stage.appendChild(e); return e; });
  labels[1].textContent = L.core; labels[2].textContent = L.week;

  INPUTS.forEach(d => {
    d.base = mk('path', 'p-base' + (d.ghost ? ' ghost' : ''), gPaths);
    d.comet = mk('path', 'p-comet', gComets);
    d.ripple = mk('circle', 'ripple', gRipples);
    const el = document.createElement('div');
    el.className = 'in' + (d.ghost ? ' ghost' : '');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<span class="tg">${d.tag}</span><span class="t">${esc(d.label)}</span>`;
    stage.appendChild(el); d.el = el;
  });
  const COLORS = ['var(--clear)', 'var(--kid-1)', 'var(--beacon)', 'var(--advisory)'];
  const OUTS = OUT_HTML.map((h, i) => {
    const o = { i, track: mk('path', 'p-base', gPaths), comet: mk('path', 'p-comet', gComets) };
    o.el = document.createElement('div'); o.el.className = 'out'; o.el.setAttribute('aria-hidden', 'true'); o.el.innerHTML = h;
    o.el.style.setProperty('--c', COLORS[i]);
    stage.appendChild(o.el); return o;
  });
  const orb = document.createElement('div'); orb.className = 'orb'; orb.setAttribute('aria-hidden', 'true');
  const clock = document.createElement('span'); clock.textContent = '07:00'; orb.appendChild(clock); stage.appendChild(orb);
  const status = document.createElement('div'); status.className = 'core-status'; status.setAttribute('aria-hidden', 'true'); stage.appendChild(status);

  // ---------- Geometry (height is owned by CSS, so nothing shifts when this runs) ----------
  let G = null;
  const setPath = (p, d) => { p.setAttribute('d', d); return p.getTotalLength(); };

  function layout() {
    const W = stage.clientWidth, H = stage.clientHeight;
    const n = W < 600;
    stage.classList.toggle('n', n);
    const g = { W, H, n };
    const pad = n ? 10 : 16;
    INPUTS.forEach(d => { d.el.style.maxWidth = (n ? Math.round(W * 0.25) : 200) + 'px'; });
    const outW = n ? Math.round(W * 0.42) : Math.round(clamp(W * 0.32, 196, 228));
    OUTS.forEach(o => { o.el.style.width = outW + 'px'; });
    INPUTS.forEach(d => { d.w = d.el.offsetWidth; d.h = d.el.offsetHeight; });
    g.outH = Math.max(...OUTS.map(o => o.el.offsetHeight));
    const top = n ? 30 : 42, bottom = n ? 10 : 16, avail = H - top - bottom;
    const inW = Math.max(...INPUTS.map(d => d.w));
    const mid = W - 2 * pad - inW - outW;
    g.cx = pad + inW + mid / 2; g.cy = top + avail / 2; g.R = n ? clamp(mid * 0.18, 13, 20) : clamp(mid * 0.15, 22, 40);
    INPUTS.forEach(d => {
      const sx = pad + d.w, sy = top + avail * (d.row + 0.5) / 6;
      d.L = setPath(d.base, `M${sx},${sy} C${sx + (g.cx - sx) * 0.5},${sy} ${g.cx - (g.cx - sx) * 0.38},${g.cy + (sy - g.cy) * 0.18} ${g.cx},${g.cy}`);
      d.comet.setAttribute('d', d.base.getAttribute('d'));
    });
    OUTS.forEach(o => {
      const ex = W - pad - outW, ey = top + avail * (o.i + 0.5) / 4;
      o.L = setPath(o.track, `M${g.cx},${g.cy} C${g.cx + (ex - g.cx) * 0.55},${g.cy} ${ex - (ex - g.cx) * 0.45},${ey} ${ex},${ey}`);
      o.comet.setAttribute('d', o.track.getAttribute('d'));
    });
    g.ringK = n ? [1.45, 1.95] : [1.42, 1.9, 2.4];
    const ly = n ? 10 : 14;
    labels[0].textContent = n ? L.inboxN : L.inbox;
    labels[0].style.cssText = `left:${pad}px;top:${ly}px;display:block`;
    labels[1].style.cssText = n ? 'display:none' : `left:${g.cx}px;top:${ly}px;transform:translateX(-50%);display:block`;
    labels[2].style.cssText = `right:${pad}px;top:${ly}px;display:block`;
    const k = g.ringK[g.ringK.length - 1];
    status.style.cssText = `left:${g.cx}px;top:${g.cy + g.R * k + (n ? 4 : 8)}px;transform:translateX(-50%);white-space:nowrap`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    rings.forEach((r, i) => {
      r.setAttribute('cx', g.cx); r.setAttribute('cy', g.cy);
      r.setAttribute('r', g.ringK[i] ? g.R * g.ringK[i] : 0);
      r.style.display = g.ringK[i] ? '' : 'none';
    });
    dashRing.setAttribute('cx', g.cx); dashRing.setAttribute('cy', g.cy); dashRing.setAttribute('r', g.R * 1.16);
    INPUTS.forEach(d => { d.ripple.setAttribute('cx', g.cx); d.ripple.setAttribute('cy', g.cy); });
    orb.style.cssText = `width:${g.R * 2}px;height:${g.R * 2}px;transform:translate(${g.cx - g.R}px,${g.cy - g.R}px)`;
    const hs = g.R * 7;
    halo.style.cssText = `width:${hs}px;height:${hs}px;transform:translate(${g.cx - hs / 2}px,${g.cy - hs / 2}px)`;
    G = g;
  }

  // ---------- Render one frame as a pure function of time (still = the static reduced-motion frame) ----------
  const SEG = 46;
  function comet(path, len, e, op) {
    if (op <= 0.001) { path.style.opacity = 0; return; }
    path.style.strokeDasharray = `${SEG} ${len + SEG}`;
    path.style.strokeDashoffset = SEG - e * len;
    path.style.opacity = op;
  }

  function render(t, tg, still) {
    if (!G) return;
    const g = G;
    stage.classList.toggle('static', !!still);
    let glow = 0.32, arrived = 0;

    INPUTS.forEach(d => {
      let p, e, appear = 1;
      if (still) { p = 0; e = 0.1; }
      else if (t >= RESET) { p = 0; e = 0; appear = easeIO(clamp((t - RESET) / (T - RESET))); }
      else { p = clamp((t - d.s) / TRAVEL); e = easeIO(p); }
      const pt = d.base.getPointAtLength(e * d.L);
      const calm = Math.pow(1 - e, 2);
      const amp = still ? 0 : 2.4 * calm;
      const jx = amp * Math.sin(tg * 1.7 + d.ph), jy = amp * 0.6 * Math.sin(tg * 2.3 + d.ph * 1.3);
      const rot = still ? 0 : d.rot0 * calm + 0.9 * calm * Math.sin(tg * 1.1 + d.ph);
      const x = pt.x - d.w + (d.w / 2) * e;
      const y = pt.y - d.h / 2;
      let sc = 1, op;
      const base = d.ghost ? 0.4 : 0.55;
      if (still) op = d.ghost ? 0.5 : 0.9;
      else {
        op = base + ((d.ghost ? 0.65 : 1) - base) * clamp(e * 1.5);
        if (p > 0.84) { const f = easeIO((p - 0.84) / 0.16); sc = 1 - 0.55 * f; op *= 1 - f; }
        if (p >= 1) op = 0;
        op *= appear;
      }
      d.el.style.transform = `translate(${x + jx}px,${y + jy}px) rotate(${rot}deg) scale(${sc})`;
      d.el.style.opacity = op.toFixed(3);
      comet(d.comet, d.L, e, still || p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p) * (d.ghost ? 0.35 : 0.95));

      if (still) {
        d.ripple.style.opacity = d.k === 0 ? 0.16 : 0;
        d.ripple.setAttribute('r', g.R * 1.7);
      } else {
        const rp = (t - d.a) / 1.9;
        if (rp >= 0 && rp < 1 && t < RESET) {
          d.ripple.setAttribute('r', g.R * (1 + 1.45 * easeOut(rp)));
          d.ripple.style.opacity = (Math.pow(1 - rp, 1.6) * (d.ghost ? 0.22 : 0.55)).toFixed(3);
        } else d.ripple.style.opacity = 0;
        if (t >= d.a && t < RESET) { arrived++; glow += Math.exp(-(t - d.a) * 1.5) * (d.ghost ? 0.22 : 0.6); }
      }
    });
    if (still) { glow = 0.6; arrived = 6; }

    OUTS.forEach(o => {
      let q, fade = 1, lit = 0;
      if (still) q = 1;
      else {
        q = clamp((t - OUT_T[o.i]) / EMERGE);
        if (t > HOLD_END) fade = 1 - easeIO(clamp((t - HOLD_END) / FADE));
        const lt = t - (OUT_T[o.i] + EMERGE * 0.72);
        if (q > 0 && lt > 0) lit = Math.exp(-lt * 1.3) * 0.55 * fade;
      }
      const eb = still ? 1 : easeBack(q);
      const pt = o.track.getPointAtLength(Math.min(eb, 1) * o.L);
      const x = pt.x + Math.max(0, eb - 1) * 36, y = pt.y - g.outH / 2;
      const sc = 0.88 + 0.12 * easeOut(q);
      o.el.style.transform = `translate(${x}px,${y}px) scale(${sc})`;
      o.el.style.opacity = (clamp(q * 2.2) * fade).toFixed(3);
      o.el.style.setProperty('--lit', lit.toFixed(3));
      comet(o.comet, o.L, easeOut(q), still || q <= 0 || q >= 1 ? 0 : Math.sin(Math.PI * q) * 0.9);
    });

    glow = clamp(glow);
    orb.style.setProperty('--glow', glow.toFixed(3));
    halo.style.opacity = (0.45 + glow * 0.55).toFixed(3);
    dashRing.setAttribute('transform', `rotate(${(tg * 5) % 360} ${g.cx} ${g.cy})`);
    clock.textContent = arrived > 0 ? '07:00' : '06:59';
    status.textContent = g.n
      ? (arrived === 0 ? L.short[0] : arrived < 6 ? L.short[1](arrived) : L.short[2])
      : (arrived === 0 ? L.waiting : arrived < 6 ? L.reading(arrived) : L.done);
  }

  // ---------- Driver: runs only while on screen, tab visible and motion allowed ----------
  let raf = 0, visible = true;
  const running = () => visible && !document.hidden && !reduce.matches;
  function frame(now) {
    raf = 0;
    if (!running()) return;
    const tg = now / 1000;
    render(tg % T, tg, false);
    raf = requestAnimationFrame(frame);
  }
  function draw() {
    if (reduce.matches) { render(0, 0, true); return; }
    if (!raf && running()) raf = requestAnimationFrame(frame);
  }
  reduce.addEventListener('change', () => { layout(); draw(); });
  document.addEventListener('visibilitychange', draw);
  new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; draw(); }).observe(stage);
  new ResizeObserver(() => { if (G && stage.clientWidth === G.W && stage.clientHeight === G.H) return; layout(); if (reduce.matches) draw(); }).observe(stage);
  layout(); draw();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); draw(); });
})();
