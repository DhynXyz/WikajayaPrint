// Wikajaya Scanner — proxy mode Server (Free.ai Real-ESRGAN).
// API key hanya dibaca dari environment variable FREE_AI_API_KEY di Vercel,
// tidak pernah dikirim ke browser.
//
// Kontrak:
//   GET  /api/upscale            -> { ok: true, configured: boolean }
//   POST /api/upscale?scale=2|4  body blob gambar (jpeg/png/webp, maks 4 MB)
//        -> JSON { imageUrl } | biner gambar | JSON { error } + status HTTP

const FREE_AI_ENDPOINT = "https://api.free.ai/v1/image/enhance/";
const FREE_AI_QUOTE = "https://api.free.ai/v1/image/upscale-quote/?width=800&height=1000&scale=2";
const UPSTREAM_TIMEOUT_MS = 240_000;

// Beri fungsi Vercel waktu cukup untuk antrean GPU Free.ai.
export const maxDuration = 300;
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const RATE_LIMIT_PER_HOUR = 60;

// Rate limit best-effort per IP (memori instance serverless, reset saat cold start).
const hits = new Map();

function jsonError(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function findImageUrl(value, depth = 0) {
  if (!value || depth > 4) return null;
  if (typeof value === "string") {
    return /^https?:\/\/\S+\.(png|jpe?g|webp)(\?\S*)?$/i.test(value) ? value : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findImageUrl(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === "object") {
    const preferred = ["imageUrl", "image_url", "output_url", "outputUrl", "url", "image", "result", "data", "output"];
    for (const key of preferred) {
      if (key in value) {
        const found = findImageUrl(value[key], depth + 1);
        if (found) return found;
      }
    }
    for (const item of Object.values(value)) {
      const found = findImageUrl(item, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function upstreamMessage(data, fallback) {
  if (data && typeof data === "object") {
    const msg =
      data.error?.message || data.error?.error || data.error || data.message || data.detail;
    if (typeof msg === "string" && msg.trim()) return msg.trim().slice(0, 300);
  }
  return fallback;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.searchParams.get("selftest") === "1") {
      // Uji ujung-ke-ujung dengan gambar sintetis 64x64 memakai key pemilik.
      // Memakai kuota Free.ai sekitar 1.000 token. Hanya jalan bila dibuka
      // eksplisit dengan ?selftest=1.
      const key = (process.env.FREE_AI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
      if (!key) return jsonError(401, "FREE_AI_API_KEY belum diatur di environment variable Vercel.");
      const pngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAXklEQVR4nO3PMQ0AMAzAsPInvYLYYVWKESTzjhsd8KsBrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BbQHKU9LC7/CP1AAAAABJRU5ErkJggg==";
      const endpointName = "enhance";
      const endpoint = FREE_AI_ENDPOINT;
      const modelName = "realesrgan";
      const started = Date.now();
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: modelName,
            image_url: `data:image/png;base64,${pngBase64}`,
            scale: 2,
          }),
          signal: AbortSignal.timeout(90_000),
        });
        const text = (await res.text()).slice(0, 500);
        return new Response(
          JSON.stringify({
            selftest: true,
            endpoint: endpointName,
            model: modelName,
            upstreamStatus: res.status,
            ms: Date.now() - started,
            contentType: res.headers.get("content-type"),
            bodyPreview: text,
          }),
          { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } },
        );
      } catch (err) {
        return new Response(
          JSON.stringify({
            selftest: true,
            endpoint: endpointName,
            model: modelName,
            upstreamStatus: null,
            ms: Date.now() - started,
            error: err?.name || "unknown",
          }),
          { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } },
        );
      }
    }

    if (request.method === "GET") {
      const key = (process.env.FREE_AI_API_KEY || "").trim();
      const started = Date.now();
      let upstream = { reachable: false, status: null, ms: null, quote: null };
      try {
        const res = await fetch(FREE_AI_QUOTE, { signal: AbortSignal.timeout(15_000) });
        upstream = {
          reachable: true,
          status: res.status,
          ms: Date.now() - started,
          quote: res.ok ? await res.json().catch(() => null) : null,
        };
      } catch {
        upstream.ms = Date.now() - started;
      }
      return new Response(
        JSON.stringify({
          ok: true,
          configured: Boolean(key),
          keyFormatOk: key.startsWith("sk-free-"),
          endpoint: FREE_AI_ENDPOINT,
          model: "realesrgan",
          upstream,
        }),
        { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } },
      );
    }
    if (request.method !== "POST") return jsonError(405, "Metode tidak didukung.");

    const origin = request.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).host !== url.host) return jsonError(403, "Origin tidak diizinkan.");
      } catch {
        return jsonError(403, "Origin tidak valid.");
      }
    }

    const apiKey = (process.env.FREE_AI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    if (!apiKey) {
      return jsonError(401, "FREE_AI_API_KEY belum diatur di environment variable Vercel.");
    }

    const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
    if (recent.length >= RATE_LIMIT_PER_HOUR) {
      return jsonError(429, "Terlalu banyak permintaan dari alamat ini. Coba lagi nanti.");
    }
    recent.push(now);
    hits.set(ip, recent);

    const scale = url.searchParams.get("scale") === "4" ? "4" : "2";
    const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(contentType)) {
      return jsonError(415, "Format gambar harus JPEG, PNG, atau WebP.");
    }

    const body = await request.arrayBuffer();
    if (!body.byteLength) return jsonError(400, "Gambar kosong.");
    if (body.byteLength > MAX_BYTES) {
      return jsonError(413, "Gambar terlalu besar untuk mode Server (maks 4 MB).");
    }

    // Format yang diterima Free.ai (terverifikasi dari respons validasinya):
    // POST JSON /v1/image/enhance/ { model, image_url (data URI), scale }.
    // Contoh curl di halaman model mereka memakai "prompt" dan ditolak
    // "No image provided"; multipart /v1/image/upscale/ menggantung.
    const payload = JSON.stringify({
      model: "realesrgan",
      image_url: `data:${contentType};base64,${Buffer.from(body).toString("base64")}`,
      scale: Number(scale),
    });

    const started = Date.now();
    console.log(
      `[upscale] start scale=${scale} bytes=${body.byteLength} type=${contentType} keyFormatOk=${apiKey.startsWith("sk-free-")}`,
    );
    let upstream;
    try {
      upstream = await fetch(FREE_AI_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: payload,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch (err) {
      const timedOut = err && (err.name === "TimeoutError" || err.name === "AbortError");
      console.log(
        `[upscale] upstream error after ${Date.now() - started}ms name=${err?.name || "unknown"}`,
      );
      return jsonError(
        timedOut ? 504 : 502,
        timedOut
          ? `Free.ai tidak merespons dalam ${UPSTREAM_TIMEOUT_MS / 1000} detik (gambar ${(body.byteLength / 1024).toFixed(0)} KB, skala ${scale}x). Antrean GPU gratisnya mungkin penuh; coba lagi atau pakai mode Lokal.`
          : "Gagal menghubungi Free.ai. Coba lagi.",
      );
    }
    console.log(
      `[upscale] upstream status=${upstream.status} after ${Date.now() - started}ms type=${upstream.headers.get("content-type") || "-"}`,
    );

    const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();

    if (upstream.ok && upstreamType.startsWith("image/")) {
      const bytes = await upstream.arrayBuffer();
      return new Response(bytes, {
        headers: { "Content-Type": upstreamType.split(";")[0], "Cache-Control": "no-store" },
      });
    }

    let data = null;
    try {
      data = await upstream.json();
    } catch {
      data = null;
    }

    if (!upstream.ok) {
      const status = [401, 403, 413, 429].includes(upstream.status) ? upstream.status : 502;
      const fallback =
        upstream.status === 401 || upstream.status === 403
          ? "API key Free.ai ditolak. Periksa FREE_AI_API_KEY di Vercel."
          : upstream.status === 429
            ? "Kuota gratis Free.ai hari ini habis. Coba lagi besok atau pakai mode Lokal."
            : "Free.ai gagal memproses gambar.";
      return jsonError(status, upstreamMessage(data, fallback));
    }

    const imageUrl = findImageUrl(data);
    if (imageUrl) {
      return new Response(JSON.stringify({ imageUrl, scale: Number(scale) }), {
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    return jsonError(502, upstreamMessage(data, "Free.ai tidak mengembalikan gambar hasil."));
  },
};
