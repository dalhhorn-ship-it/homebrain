// Waitlist endpoint for the landing page. Only touches the WAITLIST KV namespace.
export const CONSENTS = {
  nl: "Ik geef toestemming dat Parent OS mijn e-mailadres bewaart om me te laten weten of de lijst opent.",
  en: "I agree that Parent OS stores my email address to let me know if the list opens.",
};
export const CONSENT = CONSENTS.nl;

// Copy in one place (Dutch at launch).
export const MSG = {
  nl: {
    ok: "Bedankt. Je staat op de lijst.",
    invalid: "Vul een e-mailadres in, zoals naam@voorbeeld.nl.",
    error: "Dat is niet gelukt. Probeer het over een minuut opnieuw.",
  },
  en: {
    ok: "Thanks. You are on the list.",
    invalid: "Enter an email address, like name@example.com.",
    error: "That did not work. Try again in a minute.",
  },
};
const PATHS = {
  nl: { thanks: "/bedankt.html", invalid: "/?fout=email", error: "/?fout=netwerk" },
  en: { thanks: "/en/thanks.html", invalid: "/en/?error=email", error: "/en/?error=network" },
};

// Dutch if it has the highest q among the listed languages; missing header means Dutch.
export function pickLang(header) {
  if (!header || !header.trim()) return "nl";
  let best = null;
  for (const part of header.split(",")) {
    const [tag, ...params] = part.trim().split(";");
    if (!tag) continue;
    let q = 1;
    for (const p of params) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(p);
      if (m) q = Number(m[1]);
    }
    if (Number.isNaN(q) || q <= 0) continue;
    const t = tag.trim().toLowerCase();
    const lang = t === "nl" || t.startsWith("nl-") ? "nl" : "other";
    if (!best || q > best.q) best = { q, lang };
  }
  return !best || best.lang === "nl" ? "nl" : "en";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function reply(wantsJson, status, ok, message, redirect) {
  if (wantsJson) {
    return new Response(JSON.stringify({ ok, message }), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return new Response(null, { status: 303, headers: { location: redirect, "cache-control": "no-store" } });
}

async function readBody(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const j = await request.json().catch(() => ({}));
    return { json: true, data: j && typeof j === "object" ? j : {} };
  }
  const f = await request.formData().catch(() => null);
  return { json: false, data: f ? Object.fromEntries(f.entries()) : {} };
}

async function handleWaitlist(request, env) {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
  }
  const { json, data } = await readBody(request);
  const lang = data.lang === "en" ? "en" : "nl";
  const M = MSG[lang];
  const P = PATHS[lang];
  const okRes = () => reply(json, 200, true, M.ok, P.thanks);

  if (typeof data.website === "string" && data.website.trim() !== "") return okRes();

  const email = typeof data.email === "string" ? data.email.trim() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return reply(json, 400, false, M.invalid, P.invalid);
  }
  const failRes = () => reply(json, 503, false, M.error, P.error);
  if (!env || !env.WAITLIST) return failRes();
  try {
    const key = email.toLowerCase();
    if ((await env.WAITLIST.get(key)) === null) {
      await env.WAITLIST.put(key, JSON.stringify({ email, ts: new Date().toISOString(), consent: CONSENTS[lang], lang }));
    }
  } catch {
    return failRes();
  }
  return okRes();
}

// Removal on request: anyone who knows the address can take it off the list (it only removes, never reveals).
async function handleRemove(request, env) {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
  }
  const { json, data } = await readBody(request);
  const lang = data.lang === "en" ? "en" : "nl";
  const done = lang === "en" ? "/en/privacy.html#removed" : "/privacy.html#verwijderd";
  const email = typeof data.email === "string" ? data.email.trim() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return reply(json, 400, false, MSG[lang].invalid, lang === "en" ? "/en/privacy.html#remove" : "/privacy.html#verwijderen");
  }
  if (!env || !env.WAITLIST) return reply(json, 503, false, MSG[lang].error, done);
  try {
    await env.WAITLIST.delete(email.toLowerCase());
  } catch {
    return reply(json, 503, false, MSG[lang].error, done);
  }
  return reply(json, 200, true, REMOVED[lang], done);
}

export const REMOVED = {
  nl: "Je adres staat niet (meer) op de lijst.",
  en: "Your address is not on the list (anymore).",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/waitlist") return handleWaitlist(request, env);
    if (url.pathname === "/api/remove") return handleRemove(request, env);
    if ((url.pathname === "/" || url.pathname === "/index.html") && (request.method === "GET" || request.method === "HEAD")) {
      const headers = { vary: "Accept-Language", "cache-control": "private, no-store" };
      // A Dutch form error (?fout=) stays on the Dutch page whatever the browser prefers.
      if (!url.searchParams.has("fout") && pickLang(request.headers.get("accept-language")) === "en") {
        return new Response(null, { status: 302, headers: { ...headers, location: "/en/" } });
      }
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
      return out;
    }
    return env.ASSETS.fetch(request);
  },
};
