// Headless-browser checks against the local files. Run: node checks/check-browser.js [base ...] [other-pages]    (nothing = everything)
// "other-pages" = guides, home, search, about, privacy, terms, suggest, 404. ENGINE=webkit|firefox picks the browser, --install only downloads it.
// Needs `playwright` (global NODE_PATH ok) and Leaflet (auto-installed to a temp dir if not found).
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os"), cp = require("child_process");
const { ROOT, loadData, Report } = require("./lib");
const cfg = require("./config");
const ENGINE = process.env.ENGINE || "chromium";
const R = new Report("browser" + (ENGINE === "chromium" ? "" : " / " + ENGINE) + (process.argv[2] ? " / " + process.argv.slice(2).join(" ") : ""));
const install = process.argv.includes("--install"), only = process.argv.slice(2).filter((a) => a !== "--install");
const keys = Object.keys(cfg.bases).filter((k) => !only.length || only.includes(k));

function leafletDist() {
  const cands = [process.env.LEAFLET_DIST, path.join(os.tmpdir(), "mtd-leaflet/node_modules/leaflet/dist")];
  try { cands.push(path.dirname(require.resolve("leaflet/dist/leaflet.js"))); } catch (e) {}
  for (const c of cands) if (c && fs.existsSync(path.join(c, "leaflet.js"))) return c;
  const dir = path.join(os.tmpdir(), "mtd-leaflet"); fs.mkdirSync(dir, { recursive: true });
  console.log("installing leaflet for the map tests…");
  cp.execSync("npm i --silent --no-audit --no-fund leaflet@1.9.4", { cwd: dir, stdio: "inherit" });
  return path.join(dir, "node_modules/leaflet/dist");
}
const LF = leafletDist();
const pw = require("playwright");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".xml": "text/xml", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain" };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"); let p = decodeURIComponent(u.pathname);
  if (p === "/listing") p = "/listing.html"; else if (p === "/") p = "/index.html"; else if (!path.extname(p)) p += ".html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end("nf"); } r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); });
});
const BLOCK = /openstreetmap|cloudflareinsights|googleapis|gstatic|challenges\.cloudflare|googlesyndication|doubleclick|google-analytics|\/api\//;
async function newPage(b, vp, errs, bad) {
  const p = await b.newPage({ viewport: vp });
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("response", (r) => { const u = r.url(); if (u.startsWith("http://127.0.0.1") && r.status() >= 400) bad.push(`${r.status()} ${u.replace(/^http:\/\/127\.0\.0\.1:\d+/, "")}`); });
  await p.route(/leaflet\.js/, (r) => r.fulfill({ path: LF + "/leaflet.js", contentType: "text/javascript" }));
  await p.route(/leaflet\.css/, (r) => r.fulfill({ path: LF + "/leaflet.css", contentType: "text/css" }));
  await p.route(BLOCK, (r) => r.abort());
  return p;
}

(async () => {
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const URL0 = "http://127.0.0.1:" + srv.address().port;
  let b;
  try { b = await pw[ENGINE].launch(); } catch (e) {
    if (process.env.MTD_PW_RETRY) { console.log(`!! ${ENGINE} is unavailable here (${e.message.split("\n")[0]}) — skipped`); srv.close(); process.exit(ENGINE === "chromium" ? 1 : 0); }
    const dir = path.join(os.tmpdir(), "mtd-pw"); console.log(`installing ${ENGINE} for the cross-browser run…`);
    try { cp.execFileSync(process.execPath, [path.join(path.dirname(require.resolve("playwright/package.json")), "cli.js"), "install", ENGINE], { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: dir }, stdio: "inherit" }); } catch (e2) { console.log(`!! could not install ${ENGINE} (${String(e2.message).split("\n")[0]}) — skipped`); srv.close(); process.exit(ENGINE === "chromium" ? 1 : 0); }
    const r = cp.spawnSync(process.execPath, [__filename, ...process.argv.slice(2)], { stdio: "inherit", env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: dir, MTD_PW_RETRY: "1" } });
    srv.close(); process.exit(r.status === null ? 1 : r.status);
  }
  if (install) { await b.close(); srv.close(); process.exit(0); }
  for (const k of keys) {
    const base = cfg.bases[k], S = k, data = loadData(base.data), places = data.places;
    const used = [...new Set(places.map((p) => p.cat))];
    // ===== desktop =====
    const errs = [], bad = [];
    const p = await newPage(b, { width: 1280, height: 900 }, errs, bad);
    await p.goto(`${URL0}/${base.page}`); await p.waitForTimeout(900);
    let info = { groups: {} };
    try {
    await p.evaluate(() => document.querySelectorAll(".ad-overlay").forEach((e) => e.remove()));
    info = await p.evaluate(() => {
      const per = {}; document.querySelectorAll('.grid[id^="grid-"]').forEach((g) => (per[g.id] = g.children.length));
      const cards = [...document.querySelectorAll(".card")];
      const c = map.getCenter();
      return { legend: document.querySelectorAll("#legendItems input").length, center: [c.lat, c.lng], cards: Object.values(per).reduce((a, x) => a + x, 0),
        emptyTabs: [...document.querySelectorAll(".cat-tab[data-cat]")].map((t) => t.dataset.cat).filter((c) => !["all", "map", "favorites", "events"].includes(c) && !c.startsWith("group:") && !per["grid-" + c]),
        wrongLinks: [...document.querySelectorAll(".card a.card-name")].filter((a) => !a.href.includes("base=" + CURRENT_BASE_KEY)).length,
        withStatus: cards.filter((c) => c.dataset.openstatus).length, nCards: cards.length, groups: CAT_GROUPS, total: places.length };
    });
    R.check(info.legend === used.length, S, `map legend has ${info.legend} toggles, expected ${used.length} (categories with listings)`);
    R.check(base.refs.some((r) => Math.abs(r[0] - info.center[0]) < 0.3 && Math.abs(r[1] - info.center[1]) < 0.3), S, `map centred at ${info.center.map((x) => x.toFixed(2))}, not on this base`);
    R.check(info.cards === places.length, S, `${info.cards} cards rendered, data has ${places.length}`);
    R.check(!info.emptyTabs.length, S, `tabs with no cards: ${info.emptyTabs}`);
    R.check(info.wrongLinks === 0, S, `${info.wrongLinks} card links lack base=${k} (worker would default to ramstein)`);
    const cov = info.withStatus / Math.max(1, info.nCards);
    if (cov < 0.5 && ENGINE === "chromium") R.warn(S, `only ${(cov * 100).toFixed(0)}% of cards have a parseable Open/Closed status`);
    // groups
    const vis = () => p.evaluate(() => ({ cards: [...document.querySelectorAll(".card")].filter((c) => c.offsetParent !== null).length,
      cats: [...new Set([...document.querySelectorAll(".card")].filter((c) => c.offsetParent !== null).map((c) => c.dataset.cat))],
      ev: document.getElementById("eventsGrid") ? document.getElementById("eventsGrid").offsetParent !== null : false,
      openRows: [...document.querySelectorAll(".sub-row.open")].map((r) => r.dataset.group), active: document.querySelector(".cat-tab.active").dataset.cat,
      parent: [...document.querySelectorAll(".group-tab.parent-active")].map((t) => t.dataset.group) }));
    let sum = 0;
    for (const [g, cats] of Object.entries(info.groups)) {
      const want = places.filter((x) => cats.includes(x.cat)).length; sum += want;
      await p.click(`.group-tab[data-group="${g}"]`); await p.waitForTimeout(120);
      const v = await vis();
      R.check(v.cards === want && v.cats.every((c) => cats.includes(c)) && v.openRows.join() === g && v.active === "group:" + g, S, `group "${g}" shows ${v.cards} cards (want ${want}), rows [${v.openRows}]`);
      const first = cats.find((c) => c !== "events");
      await p.click(`.sub-tab[data-cat="${first}"]`); await p.waitForTimeout(120);
      const w = await vis(), wantF = places.filter((x) => x.cat === first).length;
      R.check(w.cards === wantF && w.cats.every((c) => c === first) && w.parent.join() === g, S, `sub-tab "${first}" shows ${w.cards} cards (want ${wantF})`);
      if (cats.includes("events")) { await p.click(`.sub-tab[data-cat="events"]`); await p.waitForTimeout(120); const e = await vis(); R.check(e.ev && e.cards === 0, S, "Seasonal Events tab should show the events grid and no listing cards"); }
    }
    R.check(sum === places.length, S, `groups cover ${sum} listings but data has ${places.length}`);
    await p.click('.cat-tab[data-cat="all"]'); await p.waitForTimeout(120);
    // "All" starts capped at 6 per section with a "Show all" button; expanding every section must reveal every listing
    const cap = await p.evaluate(() => ({ over: [...document.querySelectorAll('.grid[id^="grid-"]')].filter((g) => g.offsetParent !== null && [...g.querySelectorAll(".card")].filter((c) => c.offsetParent !== null).length > 6).map((g) => g.id),
      missingBtn: [...document.querySelectorAll('.grid[id^="grid-"]')].filter((g) => g.children.length > 6 && !(g.nextElementSibling && g.nextElementSibling.classList.contains("show-all-btn") && g.nextElementSibling.offsetParent !== null)).map((g) => g.id) }));
    R.check(!cap.over.length && !cap.missingBtn.length, S, `"All" view: sections over 6 cards [${cap.over}], long sections without a Show-all button [${cap.missingBtn}]`);
    await p.evaluate(() => document.querySelectorAll(".show-all-btn").forEach((x) => { if (x.offsetParent !== null) x.click(); })); await p.waitForTimeout(150);
    const all = await vis(); R.check(all.cards === places.length && all.openRows.length === 0, S, `"All" (after Show all) shows ${all.cards}/${places.length} cards`);
    const leftBtns = await p.evaluate(() => [...document.querySelectorAll(".show-all-btn")].filter((x) => x.offsetParent !== null).length);
    R.check(leftBtns === 0, S, `${leftBtns} Show-all buttons still visible after expanding`);
    // search finds a known listing
    const probe = places[Math.floor(places.length / 2)].name;
    await p.fill("#searchBox", probe); await p.waitForTimeout(300);
    const found = await p.evaluate((n) => [...document.querySelectorAll(".card")].filter((c) => c.offsetParent !== null && c.dataset.placename === n).length, probe);
    R.check(found >= 1, S, `searching "${probe}" didn't show that listing`); await p.fill("#searchBox", ""); await p.waitForTimeout(100);
    // everyday words bring up every place they stand for, and nonsense brings up nothing at all (not even events)
    const shown = () => p.evaluate(() => ({ ids: [...document.querySelectorAll(".grid .card")].filter((c) => c.offsetParent !== null).map((c) => c.dataset.placeid), events: [...document.querySelectorAll("#eventsGrid .help-card")].filter((c) => c.offsetParent !== null).length, empty: document.getElementById("emptyState").offsetParent !== null }));
    for (const [word, cats] of [["food", ["restaurant", "grocery", "farmers", "bars"]], ["kids", ["kids"]], ["doctor", ["health"]]]) {
      await p.fill("#searchBox", word); await p.waitForTimeout(150); const s = new Set((await shown()).ids), want = places.filter((x) => cats.includes(x.cat)), miss = want.filter((x) => !s.has(x.id));
      R.check(!miss.length, S, `typing "${word}" shows only ${want.length - miss.length} of ${want.length} places, missing e.g. ${miss.slice(0, 3).map((x) => x.name).join(", ")}`);
    }
    await p.fill("#searchBox", "zzqqxx"); await p.waitForTimeout(150); const none = await shown(); R.check(!none.ids.length && !none.events && none.empty, S, `a search for nonsense ("zzqqxx") shows ${none.ids.length} places and ${none.events} events instead of "No matches"`);
    await p.fill("#searchBox", ""); await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    // Camp Pendleton's area buttons: North + South together are everything, nothing falls through
    if (await p.locator(".area-tab").count()) { const got = {}; for (const a of ["north", "south", "all"]) { await p.click(`.area-tab[data-area="${a}"]`); await p.waitForTimeout(100); await p.evaluate(() => document.querySelectorAll(".show-all-btn").forEach((x) => { if (x.offsetParent !== null) x.click(); })); got[a] = (await shown()).ids.length; }
      const want = places.filter((x) => x.area === "south").length; R.check(got.south === want && got.north === places.length - want && got.all === places.length, S, `area buttons: North shows ${got.north}, South ${got.south}, All ${got.all}; the data has ${places.length - want}, ${want}, ${places.length}`); }
    // motion layer: smooth scrolling is on, and no card is left invisible (waiting to rise in) once it has scrolled into view
    const mo = await p.evaluate(() => ({ lenis: document.documentElement.classList.contains("lenis"), api: !!window.mtdMotion }));
    R.check(mo.lenis && mo.api, S, `motion layer not running (smooth scroll ${mo.lenis}, motion.js ${mo.api})`);
    let stuck = 0;
    for (let i = 1; i <= 8; i++) {
      await p.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), i / 8); await p.waitForTimeout(350);
      stuck += await p.evaluate(() => [...document.querySelectorAll(".mtd-pending")].filter((c) => { const r = c.getBoundingClientRect(); return c.offsetParent !== null && r.top < innerHeight - 80 && r.bottom > 80; }).length);
    }
    R.check(stuck === 0, S, `${stuck} cards/headings stayed invisible after scrolling into view (motion.js reveal)`);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
    // Open/Closed badge: which hours strings can't the page read? (report, not failure)
    const hrs = await p.evaluate(() => places.map((x) => ({ id: x.id, h: x.hours, ok: parseHoursString(x.hours, new Date().getMonth()) !== null })));
    const unread = hrs.filter((x) => !x.ok && !/check current hours/i.test(x.h));
    if (unread.length && ENGINE === "chromium") {
      const dir = path.join(os.tmpdir(), "mtd-reports"); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, `hours-unreadable-${k}.txt`); fs.writeFileSync(f, unread.map((x) => `${x.id}\t${x.h}`).join("\n"));
      R.warn(S + " hours", `${unread.length} listings have hours the Open/Closed badge can't read (e.g. "${unread[0].h.slice(0, 50)}") — full list: ${f}`);
    }
    // Deterministic Open/Closed + timezone tests (winter and summer, so daylight-saving is covered)
    {
      const wall = (tz, y, m, d, h, mi) => { let t = Date.UTC(y, m - 1, d, h, mi);
        for (let i = 0; i < 3; i++) { const g = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(t)).map((x) => [x.type, +x.value])); t += Date.UTC(y, m - 1, d, h, mi) - Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute); } return t; };
      const tp = await newPage(b, { width: 800, height: 600 }, [], []);
      await tp.goto(`${URL0}/${base.page}`); await tp.waitForTimeout(400);
      await tp.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
      // [y, m, d, hh, mm, weekday(0=Sun), hoursString, expected]
      const cases = [[2026, 7, 14, 12, 0, 2, "Mon-Fri 9:00-17:00", true], [2027, 1, 12, 12, 0, 2, "Mon-Fri 9:00-17:00", true], [2026, 7, 14, 20, 0, 2, "Mon-Fri 9:00-17:00", false], [2027, 1, 12, 8, 30, 2, "Mon-Fri 9:00-17:00", false],
        [2026, 7, 18, 19, 59, 6, "Daily 10:00-20:00", true], [2026, 7, 18, 20, 1, 6, "Daily 10:00-20:00", false], [2026, 10, 26, 12, 0, 1, "Mon-Fri 9:00-17:00", true], [2027, 3, 29, 12, 0, 1, "Mon-Fri 9:00-17:00", true], [2026, 7, 14, 3, 0, 2, "Open 24 hours", true],
        [2026, 7, 14, 0, 30, 2, "Daily 10:00-20:00", false], [2027, 1, 12, 0, 5, 2, "Mon-Fri 9:00-17:00", false], [2026, 7, 18, 0, 30, 6, "Daily 18:00-02:00", true]];
      for (const [y, m, d, hh, mm, wd, hs, want] of cases) {
        const ms = wall(base.tz, y, m, d, hh, mm); await tp.clock.setFixedTime(new Date(ms));
        const got = await tp.evaluate(([h]) => ({ st: getOpenStatus(h, HUB_TIME_ZONE), now: getNowInTimeZone(HUB_TIME_ZONE) }), [hs]);
        R.check(got.now.day === wd && got.now.minutes === hh * 60 + mm, S, `clock check: at ${y}-${m}-${d} ${hh}:${String(mm).padStart(2, "0")} ${base.tz} the page thinks it is day ${got.now.day}, minute ${got.now.minutes} (want day ${wd}, minute ${hh * 60 + mm}) — timezone/DST bug`);
        R.check(got.st === want, S, `"${hs}" at ${y}-${m}-${d} ${hh}:${String(mm).padStart(2, "0")} local should be ${want ? "Open" : "Closed"}, page says ${got.st}`);
      }
      // New Year's Day, 11 in the morning: the date is right, a closed supermarket is not called open, and the page says why
      await tp.clock.setFixedTime(new Date(wall(base.tz, 2027, 1, 1, 11, 0)));
      const ny = await tp.evaluate(() => ({ date: getNowInTimeZone(HUB_TIME_ZONE).date, shop: openState({ cat: "grocery", hours: "Mon–Sat 7:00–22:00 · Closed Sun" }, CURRENT_BASE_KEY, HUB_TIME_ZONE), text: holidayNotice(CURRENT_BASE_KEY, HUB_TIME_ZONE) }));
      R.check(ny.date === Date.UTC(2027, 0, 1) / 864e5 && ny.shop !== "open" && ny.text.includes("New Year's Day"), S, `on New Year's Day at 11:00 the page thinks it is day ${ny.date}, calls a supermarket "${ny.shop}" and says "${ny.text}"`);
      await tp.close();
    }
    // map tab + legend toggle hides pins
    await p.click('.cat-tab[data-cat="map"]'); await p.waitForTimeout(300);
    const mp = await p.evaluate(() => ({ shown: document.getElementById("map-section").offsetParent !== null, n: document.querySelectorAll("#legendItems input").length }));
    R.check(mp.shown && mp.n === used.length, S, `map view: visible=${mp.shown}, legend=${mp.n}`);
    R.check(errs.length === 0, S, `page errors: ${errs.slice(0, 3).join(" | ")}`);
    R.check(bad.length === 0, S, `local requests failed: ${[...new Set(bad)].slice(0, 5).join(", ")}`);
    } catch (e) { R.fail(S, `page broke while testing: ${e.message.split("\n")[0]} | page errors: ${errs.slice(0, 3).join(" | ")}`); }
    await p.close();
    // ===== mobile =====
    const e2 = [], b2 = [];
    const m = await newPage(b, { width: 390, height: 844 }, e2, b2);
    await m.goto(`${URL0}/${base.page}`); await m.waitForTimeout(700);
    await m.evaluate(() => document.querySelectorAll(".ad-overlay").forEach((e) => e.remove()));
    R.check(!(await m.evaluate(() => document.documentElement.scrollWidth > innerWidth)), S, "page scrolls sideways at 390px width");
    const g0 = Object.keys(info.groups)[0];
    if (g0) { await m.click('.group-tab[data-group="' + g0 + '"]'); await m.waitForTimeout(150);
      R.check(!(await m.evaluate(() => document.documentElement.scrollWidth > innerWidth)), S, "page scrolls sideways at 390px with a group open"); }
    R.check(e2.length === 0, S, `mobile page errors: ${e2.slice(0, 2)}`);
    await m.close();
    // ===== listing pages (first / middle / last) =====
    for (const pl of [places[0], places[Math.floor(places.length / 2)], places[places.length - 1]]) {
      const le = [], lb = [], lp = await newPage(b, { width: 1000, height: 800 }, le, lb); lp.setDefaultTimeout(5000);
      try {
      await lp.goto(`${URL0}/listing?base=${k}&id=${encodeURIComponent(pl.id)}`); await lp.waitForTimeout(500);
      const r = await lp.evaluate(() => ({ h1: (document.querySelector("h1") || {}).textContent || "", back: (document.querySelector(".back-link") || {}).getAttribute?.("href") || "", canon: (document.querySelector('link[rel="canonical"]') || {}).href || "" }));
      R.check(r.h1.trim() === pl.name, S, `listing ${pl.id}: heading is "${r.h1.trim().slice(0, 40)}", expected "${pl.name}"`);
      R.check(r.back === "/" + base.page.replace(/\.html$/, ""), S, `listing ${pl.id}: back link goes to "${r.back}", expected ${base.page}`);
      R.check(r.canon.includes(`base=${k}`) && r.canon.includes(pl.id) && !/\.html/.test(r.canon), S, `listing ${pl.id}: canonical is "${r.canon}"`);
      // Share: the QR code is really drawn (dark and light squares), on this device
      await lp.click("#shareBtn"); await lp.waitForTimeout(150);
      const qr = await lp.evaluate(() => { const c = document.getElementById("qrCanvas"); if (!c || !c.getContext) return -1; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] < 80) dark++; return dark / (d.length / 4); });
      R.check(qr > 0.15 && qr < 0.8, S, `listing ${pl.id}: the QR code doesn't show up (${qr < 0 ? "no drawing" : Math.round(qr * 100) + "% dark"})`);
      R.check(le.length === 0, S, `listing ${pl.id} page errors: ${le[0]}`);
      } catch (e) { R.fail(S, `listing ${pl.id}: page broke while testing: ${e.message.split("\n")[0]} | page errors: ${le.slice(0, 2).join(" | ")}`); }
      await lp.close();
    }
  }
  // ===== guides =====
  if (!only.length || only.includes("other-pages")) {
    const seenKeys = new Set();
    for (const k of Object.keys(cfg.bases)) {
      const g = cfg.bases[k].guide, errs = [], bad = [], p = await newPage(b, { width: 900, height: 900 }, errs, bad);
      await p.goto(`${URL0}/${g}`); await p.waitForTimeout(400);
      const info = await p.evaluate(() => ({ boxes: document.querySelectorAll(".check-input").length, ids: [...document.querySelectorAll("li[data-id]")].map((l) => l.dataset.id) }));
      R.check(info.boxes > 5 && info.boxes === info.ids.length && new Set(info.ids).size === info.ids.length, g, `checklist: ${info.boxes} boxes, ${info.ids.length} ids (${new Set(info.ids).size} unique)`);
      await p.locator(".check-input").nth(0).check(); await p.reload(); await p.waitForTimeout(300);
      const after = await p.evaluate(() => ({ lab: document.getElementById("progressLabel")?.textContent || "", keys: Object.keys(localStorage).filter((x) => /checklist/.test(x)) }));
      R.check(/^1 of /.test(after.lab.trim()), g, `progress after reload is "${after.lab}" (state not persisted)`);
      R.check(after.keys.length === 1 && !seenKeys.has(after.keys[0]), g, `localStorage key ${after.keys} must be unique per guide`); after.keys.forEach((x) => seenKeys.add(x));
      R.check(after.keys[0] === "arrival_checklist_" + k, g, `localStorage key is "${after.keys[0]}", expected arrival_checklist_${k}`);
      R.check(errs.length === 0 && bad.length === 0, g, `errors: ${[...errs, ...bad].slice(0, 2)}`);
      await p.close();
    }
    // ===== index + search + other pages =====
    for (const pg of ["index", "search", "about", "privacy", "terms", "suggest", "404"]) {
      const errs = [], bad = [], p = await newPage(b, { width: 390, height: 800 }, errs, bad);
      await p.goto(`${URL0}/${pg}.html`); await p.waitForTimeout(700);
      await p.evaluate(() => document.querySelectorAll(".ad-overlay").forEach((e) => e.remove()));
      R.check(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), pg, "scrolls sideways at 390px");
      R.check(errs.length === 0, pg, `page errors: ${errs.slice(0, 2)}`);
      R.check(bad.filter((x) => !/^404 \/404/.test(x)).length === 0, pg, `local requests failed: ${bad.slice(0, 3)}`);
      if (pg === "index") R.check((await p.locator(".base-row").count()) === Object.keys(cfg.bases).length, pg, "base cards count");
      if (pg === "search") {
        for (const k of Object.keys(cfg.bases)) {
          const nm = loadData(cfg.bases[k].data).places[3].name;
          await p.fill("#searchInput", nm); await p.waitForTimeout(500);
          const n = await p.evaluate(() => document.querySelectorAll("#resultsGrid > *").length);
          R.check(n >= 1, "search", `searching "${nm}" (${k}) returns nothing`);
        }
        // "food" over all bases: the number is true and every one of them can be reached
        const every = Object.keys(cfg.bases).flatMap((k) => loadData(cfg.bases[k].data).places.filter((x) => ["restaurant", "grocery", "farmers", "bars"].includes(x.cat)));
        await p.fill("#searchInput", "food"); await p.waitForTimeout(500); for (let i = 0; i < 40 && (await p.locator(".show-more").count()); i++) { await p.click(".show-more"); await p.waitForTimeout(60); }
        const f = await p.evaluate(() => ({ n: document.querySelectorAll("#resultsGrid .card").length, says: parseInt(document.getElementById("resultCount").textContent, 10) }));
        R.check(f.n >= every.length && f.n === f.says, "search", `"food" on all bases: ${f.n} places can be reached, the page says ${f.says}, the data has at least ${every.length}`);
      }
      await p.close();
    }
  }
  await b.close(); srv.close();
  process.exit(R.print() ? 0 : 1);
})().catch((e) => { console.error("browser check crashed:", e); srv.close(); process.exit(2); });
