// Jtech gateway: gives every database its own URL (https://gw.jtechcorp.workers.dev/<slug>)
// and forwards the request to the Supabase "db" function.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-jtech-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (obj, status) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    const url = new URL(req.url);
    let slug = "";

    // Optional: if you later add a custom domain, set BASE_DOMAIN and use <slug>.<BASE_DOMAIN>
    const base = env.BASE_DOMAIN || "";
    if (base && url.hostname.endsWith("." + base)) {
      slug = url.hostname.slice(0, -(base.length + 1));
    } else {
      const m = url.pathname.match(/^\/([a-z0-9]{6,12})\/?$/);
      if (m) slug = m[1];
    }

    if (!/^[a-z0-9]{6,12}$/.test(slug)) return json({ error: "unknown database url" }, 404);
    if (req.method !== "POST") return json({ error: "use POST" }, 405);

    const body = await req.text();
    if (body.length > 1048576) return json({ error: "request too big (max 1 MB)" }, 413);

    let upstream;
    try {
      upstream = await fetch(env.UPSTREAM, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-jtech-key": req.headers.get("x-jtech-key") || "",
          "x-jtech-slug": slug,
          "x-gateway-secret": env.GATEWAY_SECRET || "",
        },
        body,
      });
    } catch (e) {
      return json({ error: "gateway could not reach the database service" }, 502);
    }

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  },
};
