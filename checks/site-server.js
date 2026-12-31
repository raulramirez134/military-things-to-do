// The whole site running on this machine: the real worker (pre-filled pages, reviews, forms, rates) with in-memory storage.
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const { ROOT, read } = require("./lib");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".xml": "text/xml", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain", ".jpg": "image/jpeg", ".ico": "image/x-icon" };
const cache = new Map(); // files don't change during a run
const file = (f) => { if (!cache.has(f)) cache.set(f, fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null); return cache.get(f); };
async function loadWorker() { const tmp = path.join(os.tmpdir(), `mtd-worker-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`); fs.writeFileSync(tmp, read("_worker.js")); try { return (await import("file://" + tmp)).default; } finally { fs.unlinkSync(tmp); } }
function makeEnv() {
  const kv = new Map(), r2 = new Map();
  return { kv, ["ADMIN" + "_KEY"]: "right-key-123",
    REVIEWS_KV: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, String(v)), delete: async (k) => void kv.delete(k), list: async ({ prefix = "" } = {}) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) },
    PHOTOS_BUCKET: { get: async (k) => r2.get(k) ?? null, put: async (k, v) => void r2.set(k, { body: v, httpMetadata: {} }), delete: async (k) => void r2.delete(k) },
    ASSETS: { fetch: async (q) => { let p = decodeURIComponent(new URL(typeof q === "string" ? q : q.url).pathname); if (p === "/") p = "/index"; if (!path.extname(p)) p += ".html"; const f = path.join(ROOT, p), d = f.startsWith(ROOT) ? file(f) : null; return d ? new Response(d, { headers: { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" } }) : new Response(file(path.join(ROOT, "404.html")), { status: 404, headers: { "Content-Type": MIME[".html"] } }); } } };
}
async function serveSite() {
  const W = await loadWorker(), state = { env: makeEnv(), crashes: [] };
  const srv = http.createServer(async (q, r) => {
    const chunks = []; for await (const c of q) chunks.push(c); const body = Buffer.concat(chunks), headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (!["host", "connection", "content-length"].includes(k)) headers.set(k, String(v));
    try { const res = await W.fetch(new Request("http://127.0.0.1" + q.url, { method: q.method, headers, body: ["GET", "HEAD"].includes(q.method) ? undefined : body }), state.env, { waitUntil() {} }); r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer())); }
    catch (e) { state.crashes.push(`${q.method} ${q.url}: ${e.message}`); r.writeHead(500); r.end("crash"); }
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  return { url: "http://127.0.0.1:" + srv.address().port, state, reset() { state.env = makeEnv(); state.crashes.length = 0; }, close: () => srv.close() };
}
module.exports = { loadWorker, makeEnv, serveSite };
