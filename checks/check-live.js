// After a deploy: is the new version really live, complete and working? Run: node checks/check-live.js [--wait] [--quick]
// --wait polls (up to ~6 min) until every live file is identical to the local one and the server runs the new code, i.e. the deploy finished.
// --quick leaves out the visit with a real browser. SITE_URL=… looks at another address.
const fs = require("fs"), crypto = require("crypto"), cp = require("child_process"), path = require("path");
const { ROOT, read, exists, loadData, Report } = require("./lib");
const cfg = require("./config");
const R = new Report("live");
const SITE = process.env.SITE_URL || cfg.siteUrl, QUICK = process.argv.includes("--quick");
const curl = (url, { follow = true } = {}) => new Promise((done) => {
  const out = path.join(require("os").tmpdir(), "mtd-live-" + crypto.randomBytes(4).toString("hex"));
  cp.execFile("curl", ["-s", ...(follow ? ["-L"] : []), "--max-time", "30", "-H", "Cache-Control: no-cache", "-o", out, "-w", "%{http_code}|%{content_type}|%{url_effective}|%{redirect_url}", url], { encoding: "utf8" }, (e, w = "") => {
    const x = w.split("|"); let body = Buffer.alloc(0); try { body = fs.readFileSync(out); fs.unlinkSync(out); } catch { /* nothing came */ }
    done({ s: +x[0] || 0, type: x[1] || "", url: x[2] || url, redirect: x[3] || "", body, err: e && e.message });
  });
});
const each = async (list, fn, at = 6) => { const q = list.slice(), out = []; await Promise.all(Array.from({ length: at }, async () => { for (let x; (x = q.shift()) !== undefined; ) out.push(await fn(x)); })); return out; };
// Cloudflare injects a bot-challenge <script> before </body> and prepends managed content to robots.txt; ignore both.
const norm = (b) => b.toString().replace(/<script>\(function\(\)\{function c\(\)\{var b=a\.contentDocument[\s\S]*?<\/script>/g, "")
  // the worker pre-fills each base page's empty category grids with plain cards for crawlers; compare the template
  .replace(/(<div class="grid" data-group="[a-z]+" id="grid-[a-z]+">)[^\n]*<\/div>\n/g, "$1</div>\n");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

// every file the site ships: everything in the repository that .assetsignore doesn't hold back
const hidden = read(".assetsignore").split("\n").map((l) => l.trim()).filter(Boolean);
const files = [...fs.readdirSync(ROOT).filter((f) => !hidden.includes(f) && !f.startsWith(".") && fs.statSync(path.join(ROOT, f)).isFile() && f !== "404.html"), ...fs.readdirSync(path.join(ROOT, "og")).map((f) => "og/" + f)];
const urlOf = (f) => (f === "index.html" ? "" : f.replace(/\.html$/, "")), binary = (f) => /\.(png|jpe?g|ico|webp)$/.test(f);
const VERSION = (read("_worker.js").match(/^const VERSION = "([^"]*)";$/m) || [])[1];
let status = {};
async function stale() {
  const out = (await each(files, async (f) => {
    const r = await curl(`${SITE}/${urlOf(f)}?cb=${Date.now()}`), local = fs.readFileSync(path.join(ROOT, f)); if (r.s !== 200) return `${f} (answers ${r.s || "nothing"})`;
    if (f === "robots.txt") return r.body.toString().includes(local.toString().trim()) ? null : f;
    return (binary(f) ? sha(r.body) === sha(local) : sha(norm(r.body)) === sha(norm(local))) ? null : f;
  })).filter(Boolean);
  const st = await curl(`${SITE}/api/status?cb=${Date.now()}`); try { status = JSON.parse(st.body.toString()); } catch { status = {}; }
  if (status.version !== VERSION) out.push(`the server code (live: ${status.version || "older, without a version"}, new: ${VERSION})`);
  return out;
}

(async () => {
  let s = await stale();
  if (process.argv.includes("--wait")) for (const t0 = Date.now(); s.length && Date.now() - t0 < 6 * 60e3; s = await stale()) { process.stdout.write(`waiting for deploy… ${s.length} file(s) differ (${s.slice(0, 3).join(", ")})\n`); await new Promise((r) => setTimeout(r, 15000)); }
  if (!s.length) R.ok(files.length + 1); else R.fail("deploy", `the live site still differs from the new version: ${s.slice(0, 12).join(", ")}${s.length > 12 ? ` and ${s.length - 12} more` : ""}`);
  // settings that live in the Cloudflare dashboard: gone means reviews, photos, the admin page or the spam protection are down
  for (const n of status.missing || []) (n === "DISCORD_WEBHOOK_URL" ? R.warn : R.fail).call(R, "settings", `the server is missing its setting ${n}${n === "DISCORD_WEBHOOK_URL" ? " (no Discord message when someone writes)" : ""}`);

  await each(Object.keys(cfg.bases), async (k) => {
    const b = cfg.bases[k], places = loadData(b.data).places, pg = await curl(`${SITE}/${b.page.replace(".html", "")}`);
    R.check(pg.s === 200 && pg.body.toString().includes(`key: "${k}"`), k, `the live address answers ${pg.s} or shows something else than the page of this base`);
    const links = new Set([...pg.body.toString().matchAll(new RegExp(`href="/listing\\?base=${k}&amp;id=([^"]+)"`, "g"))].map((m) => m[1])); R.check(links.size === places.length, k, `the page a search engine sees links to ${links.size} of ${places.length} places`);
    const old = await curl(`${SITE}/${b.page}`, { follow: false }); R.check(old.s === 200 || (old.s >= 300 && old.s < 400), k, `/${b.page} returned ${old.s}`);
    for (const pl of [places[0], places[places.length - 1]]) {
      const r = await curl(`${SITE}/listing?base=${k}&id=${encodeURIComponent(pl.id)}`), title = (r.body.toString().match(/<title>([^<]*)<\/title>/) || [])[1] || "", nm = pl.name.replace(/&/g, "&amp;");
      R.check(r.s === 200 && (title.includes(pl.name) || title.includes(nm)), k, `live listing ${pl.id}: status ${r.s}, <title> "${title}" (share preview not injected)`);
    }
  }, 3);
  const nf = await curl(`${SITE}/definitely-not-a-page-xyz`, { follow: false }); R.check(nf.s === 404, "404", `unknown path returned ${nf.s}`);
  const sm = await curl(`${SITE}/sitemap.xml`); R.check(/xml/.test(sm.type), "sitemap", `served as "${sm.type}", Google wants XML`);
  const ads = await curl(`${SITE}/ads.txt`); R.check(ads.s === 200 && /text\/plain/.test(ads.type), "ads.txt", `returned ${ads.s} ${ads.type}`);
  const api = await curl(`${SITE}/api/reviews?id=checks-probe`), aj = (() => { try { return JSON.parse(api.body.toString()); } catch { return null; } })(); R.check(aj && Array.isArray(aj.reviews) && !aj.warning, "reviews", `the reviews don't load: ${api.s} ${api.body.toString().slice(0, 100)}`);

  if (!QUICK) await visit();
  process.exit(R.print() ? 0 : 1);
})();

// Open the live pages in a real browser like a visitor: places, search, map legend, forms
async function visit() {
  let pw; try { pw = require("playwright"); } catch { return R.warn("visit", "no browser here, so nobody has looked at the live pages"); }
  const b = await pw.chromium.launch({ proxy: process.env.HTTPS_PROXY && SITE.startsWith("https") ? { server: process.env.HTTPS_PROXY } : undefined });
  try {
    await each(Object.keys(cfg.bases), async (k) => {
      const places = loadData(cfg.bases[k].data).places, p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = [], broken = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("response", (r) => { if (r.url().startsWith(SITE) && r.status() >= 400) broken.push(`${r.status()} ${r.url().slice(SITE.length)}`); });
      try {
        await p.goto(`${SITE}/${cfg.bases[k].page.replace(".html", "")}`, { waitUntil: "load", timeout: 45000 }); await p.waitForTimeout(1200);
        await p.fill("#searchBox", "food"); await p.waitForTimeout(300);
        const s = await p.evaluate(() => ({ cards: document.querySelectorAll(".grid .card").length, food: [...document.querySelectorAll(".grid .card")].filter((c) => c.offsetParent !== null).length, legend: document.querySelectorAll("#legendItems input").length, wide: document.documentElement.scrollWidth > innerWidth + 1, err: document.getElementById("dataLoadError").offsetParent !== null }));
        const food = places.filter((x) => ["restaurant", "grocery", "farmers", "bars"].includes(x.cat)).length, cats = new Set(places.map((x) => x.cat)).size;
        R.check(s.cards === places.length && !s.err, k, `the live page shows ${s.cards} of ${places.length} places`); R.check(s.food >= food, k, `on the live page "food" finds ${s.food}, there are ${food}`); R.check(s.legend === cats, k, `the live map legend has ${s.legend} switches, should have ${cats}`);
        R.check(!s.wide, k, "the live page slides sideways on a phone"); R.check(!errs.length && !broken.length, k, `errors on the live page: ${[...errs, ...broken].slice(0, 3).join(" | ")}`);
      } catch (e) { R.fail(k, `the live page could not be opened: ${e.message.split("\n")[0]}`); } finally { await p.close(); }
    }, 2);
    // the forms: an invalid or unauthorised key of the "are you human" check shows up as one of these codes
    const p = await b.newPage(); try { await p.goto(`${SITE}/suggest`, { waitUntil: "load", timeout: 45000 }); await p.waitForTimeout(5000); const t = await p.locator("#sMsg").textContent(); R.check(!/code (1101\d\d|1102\d\d|400020)/.test(t), "forms", `the "are you human" check refuses our key: ${t}`); } catch (e) { R.fail("forms", `/suggest could not be opened: ${e.message.split("\n")[0]}`); } finally { await p.close(); }
  } finally { await b.close(); }
}
