// Waitlist endpoint for the landing page. Only touches the WAITLIST KV namespace.
export const CONSENT =
  "Ik geef toestemming dat Parent OS mijn e-mailadres bewaart om me te laten weten of de lijst opent.";

// Copy in one place (Dutch at launch).
export const MSG = {
  ok: "Bedankt. Je staat op de lijst.",
  invalid: "Vul een e-mailadres in, zoals naam@voorbeeld.nl.",
  error: "Dat is niet gelukt. Probeer het over een minuut opnieuw.",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function reply(wantsJson, form, status, ok, message, redirect) {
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
  const okRes = () => reply(json, !json, 200, true, MSG.ok, "/bedankt.html");

  if (typeof data.website === "string" && data.website.trim() !== "") return okRes();

  const email = typeof data.email === "string" ? data.email.trim() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return reply(json, !json, 400, false, MSG.invalid, "/?fout=email");
  }
  const failRes = () => reply(json, !json, 503, false, MSG.error, "/?fout=netwerk");
  if (!env || !env.WAITLIST) return failRes();
  try {
    const key = email.toLowerCase();
    if ((await env.WAITLIST.get(key)) === null) {
      await env.WAITLIST.put(key, JSON.stringify({ email, ts: new Date().toISOString(), consent: CONSENT }));
    }
  } catch {
    return failRes();
  }
  return okRes();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/waitlist") return handleWaitlist(request, env);
    return env.ASSETS.fetch(request);
  },
};
