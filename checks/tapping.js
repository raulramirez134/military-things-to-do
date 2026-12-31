// Bug hunt in a real browser: taps around like a visitor (tabs, search, sort, stars, map, forms, window sizes) in random order and,
// after EVERY tap, compares the screen with what the data says should be there. A failure is shrunk to the fewest taps that show it.
// Run: node checks/tapping.js [part ...]    parts: every base, plus listing, search, suggest, bad-day, sizes, readable (default: all of them)
// RUNS=20 for a longer hunt, ONLY="words in a rule's name" and SEED=123 to narrow, PAGES="/yokota" to limit sizes and readable.
const vm = require("vm"), path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
const { read, loadData, loadBase, hav, Report } = require("./lib"); const cfg = require("./config"); const { hunt, must } = require("./prop"); const { serveSite } = require("./site-server");
const R = new Report("tapping" + (process.argv[2] ? " / " + process.argv.slice(2).join(" ") : "")), only = process.argv.slice(2), part = (x) => !only.length || only.includes(x), RUNS = +(process.env.RUNS || 4);
const S = (() => { const c = { localStorage: { getItem: () => null, setItem() {} } }; vm.createContext(c); vm.runInContext(read("shared.js") + "\n;this.x={computeMatches,SEARCH_SYNONYMS,plain,wordsOf,esc}", c); return c.x; })();
const H = require("./hours-tests").loadHours(path.resolve(__dirname, ".."));
const LF = path.join(os.tmpdir(), "mtd-leaflet"); if (!fs.existsSync(LF + "/node_modules/leaflet/dist/leaflet.js")) { fs.mkdirSync(LF, { recursive: true }); cp.execSync("npm i --silent --no-audit --no-fund leaflet@1.9.4", { cwd: LF, stdio: "inherit" }); }
const AXE = path.join(os.tmpdir(), "mtd-axe"); if (part("readable") && !fs.existsSync(AXE + "/node_modules/axe-core/axe.min.js")) { fs.mkdirSync(AXE, { recursive: true }); cp.execSync("npm i --silent --no-audit --no-fund axe-core@4.10.3", { cwd: AXE, stdio: "inherit" }); }
const NASTY = ["<img src=x onerror=\"window.hacked=1\">", "</div></div>", "\"quoted\"", "it's", "a & b", "<script>window.hacked=1</script>", "🍕", "Käse"];

(async () => {
  const browser = await require("playwright").chromium.launch();
  async function open(site, url, { width = 1280, height = 900, now, seen = true } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", geolocation: { latitude: 49.44, longitude: 7.6 }, permissions: ["geolocation"] }), p = await ctx.newPage(); p.errs = [];
    p.on("pageerror", (e) => p.errs.push(e.message)); p.on("dialog", (d) => { p.errs.push("pop-up message: " + d.message()); d.dismiss(); });
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { const u = r.request().url(); if (/leaflet\.js/.test(u)) return r.fulfill({ path: LF + "/node_modules/leaflet/dist/leaflet.js", contentType: "text/javascript" }); if (/leaflet\.css/.test(u)) return r.fulfill({ path: LF + "/node_modules/leaflet/dist/leaflet.css", contentType: "text/css" });
      if (/turnstile/.test(u)) return r.fulfill({ contentType: "text/javascript", body: "window.turnstile={o:[],run(i){setTimeout(()=>this.o[i]&&this.o[i].callback&&this.o[i].callback('ok'),20)},render(el,o){const i=this.o.push(o)-1;this.run(i);return i},getResponse(){return 'ok'},reset(i){this.run(i||0)}};" }); return r.abort(); });
    if (now) await p.clock.setFixedTime(now); if (seen) await p.addInitScript(() => { try { localStorage.setItem("military_onboarding_seen", "1"); } catch { /* no storage */ } });
    await p.goto(site.url + url); await p.waitForTimeout(150); return p;
  }
  const tap = async (p, sel, what) => { try { await p.locator(sel).first().click({ timeout: 2500 }); } catch (e) { must(false, `${what} can't be tapped: ${(e.message.match(/<[^>]+>[^\n]*intercepts pointer events/) || e.message.split("\n").filter((l) => /visible|stable|enabled|outside|waiting/.test(l)).slice(-1) || [e.message.split("\n")[0]])[0]}`); } };
  // nothing squeezed, cut off or sticking out, at any window size
  const layout = (p) => p.evaluate(() => {
    const seen = (e) => e.offsetParent !== null, out = [], w = document.documentElement; if (w.scrollWidth > innerWidth + 1) { const wide = [...document.querySelectorAll("body *")].filter((e) => seen(e) && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".leaflet-container")).pop(); out.push(`the page scrolls sideways (${w.scrollWidth - innerWidth}px too wide${wide ? `, because of <${wide.tagName.toLowerCase()} class="${wide.className}">` : ""})`); }
    for (const e of document.querySelectorAll(".card-name, .si-name, h1, .section-label, .help-card .h-name, .cat-tab")) { if (!seen(e) || !e.textContent.trim()) continue; const cs = getComputedStyle(e), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, r = e.getBoundingClientRect(), lines = Math.round((r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh), chars = e.textContent.trim().length; if (lines > 3 && chars / lines < 6) { out.push(`"${e.textContent.trim().slice(0, 40)}" is squeezed into ${lines} lines (${Math.round(r.width)}px wide)`); break; } }
    for (const c of document.querySelectorAll(".card, .help-card, .sidebar-item")) { if (!seen(c)) continue; const r = c.getBoundingClientRect(); const bad = [...c.querySelectorAll("*")].find((e) => seen(e) && !e.closest("svg") && e.getBoundingClientRect().right > r.right + 1.5 && getComputedStyle(e.parentElement).overflow !== "hidden"); if (bad) { out.push(`"${bad.textContent.trim().slice(0, 40)}" sticks out of its card`); break; } }
    // nothing lies on top of a text: what is at the middle of a heading, name, button or label must be that text itself (menus and windows that are open don't count)
    const OPEN = ".base-dropdown, .base-suggest-dropdown, .suggest-dropdown, .ad-overlay, #sharePopover, #reportPopover, .lightbox, .leaflet-container";
    for (const e of document.querySelectorAll("h1, h2, h3, .card-name, .si-name, .h-name, .cat-tab, .action-btn, .f-submit, .tag, .section-label, .card-blurb, .brief-sub, .eyebrow, .base-name, label, .stats b")) {
      if (!seen(e) || !e.textContent.trim() || e.closest(OPEN)) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width < 2 || x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) continue;
      let cut = false; for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflow !== "visible") { const q = a.getBoundingClientRect(); if (x < q.left || x > q.right || y < q.top || y > q.bottom) cut = true; } if (cut) continue; // scrolled out of its own row
      const top = document.elementFromPoint(x, y); if (top && top !== e && !e.contains(top) && !top.contains(e) && !top.closest(OPEN)) { out.push(`"${e.textContent.trim().slice(0, 40)}" is covered by <${top.tagName.toLowerCase()} class="${top.getAttribute("class") || ""}">`); break; }
    }
    const text = document.body.innerText; const odd = text.match(/\bundefined\b|\bNaN\b|\[object Object\]|\$\{/); if (odd) out.push(`the page shows "${odd[0]}" to visitors`); if (window.hacked) out.push("typed text ran as code"); return out;
  });
  const healthy = async (site, p) => { must(!p.errs.length, () => `page error: ${p.errs[0]}`); must(!site.state.crashes.length, () => `the server crashed: ${site.state.crashes[0]}`); const l = await layout(p); must(!l.length, l[0]); };

  // Several hunts run side by side, each with its own copy of the site
  const jobs = [], T0 = Date.now(), job = (name, fn) => jobs.push(async () => { const site = await serveSite(), n = R.fails.length, t = Date.now(); try { await fn(site); } finally { site.close(); } if (process.env.VERBOSE) console.log(`  ${((Date.now() - T0) / 1000).toFixed(0)}s  ${name}: ${R.fails.length > n ? "found something" : "ok"} (${((Date.now() - t) / 1000).toFixed(0)}s)${R.fails.length > n ? "\n" + R.fails.slice(n).map((x) => x[1]).join("\n") : ""}`); });

  // ================= base pages =================
  for (const k of Object.keys(cfg.bases).filter(part)) job(k, async (site) => {
    const b = cfg.bases[k], D = loadData(b.data), B = loadBase(read(b.page)), places = D.places, pool = places.map((p) => ({ ...p, catLabel: D.catLabels[p.cat] })), cats = [...new Set(places.map((p) => p.cat))], areaOf = (p) => (p.area === "south" ? "south" : "north");
    const eventTexts = read(b.page).split('id="eventsGrid"')[1].split('id="eventsNote"')[0].split('<div class="help-card">').slice(1).map((c) => S.wordsOf(S.plain(c.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&"))));
    const typed = [...new Set([...Object.keys(S.SEARCH_SYNONYMS), "pizza", "coffee", "golf", "zzzz", "on base", "free", "the", ...places.filter((_, i) => i % 9 === 0).map((p) => p.name)])];
    await hunt(R, `${k}: whatever a visitor taps, the page shows the right places`, { runs: RUNS, budget: 70, scope: k }, async (t) => {
      const m = { tab: "all", q: "", open: false, area: "all", sort: "distance", more: new Set(), favs: [], off: new Set(), w: t.of([1280, 390, 768, 320, 1024, 360]) };
      const now = new Date(Date.UTC(2026, 11, 28 + t.pick(7), t.pick(24), 10 * t.pick(6))), steps = [`open /${k} on a ${m.w}px wide screen`]; t.note("steps", steps); site.reset();
      const clock = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: b.tz, hourCycle: "h23", weekday: "short", hour: "numeric", minute: "numeric", month: "numeric" }).formatToParts(now).map((x) => [x.type, x.value])), at = { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(clock.weekday), minutes: +clock.hour * 60 + +clock.minute, month: clock.month - 1 };
      const isOpen = new Map(places.map((p) => [p.id, H.getOpenStatus(p.hours, b.tz, at)])), p = await open(site, "/" + k, { width: m.w, now });
      const sorted = () => { const l = places.slice(), d = (x) => hav(49.44, 7.6, x.lat, x.lng); return m.sort === "name" ? l.sort((a, c) => a.name.localeCompare(c.name)) : m.sort === "rating" ? l.sort((a, c) => (c.rating ?? -1) - (a.rating ?? -1)) : m.sort === "nearme" ? l.sort((a, c) => d(a) - d(c)) : l.sort((a, c) => a.dist - c.dist); };
      const inTab = (c) => m.tab === "all" || m.tab === "favorites" || m.tab === c || (m.tab.startsWith("group:") && B.groups[m.tab.slice(6)].includes(c));
      const expect = () => { const hits = m.q ? new Set(S.computeMatches(m.q, pool).map((x) => x.id)) : null, per = {}; for (const x of sorted()) if (inTab(x.cat) && (!hits || hits.has(x.id)) && (m.tab !== "favorites" || m.favs.includes(x.id)) && (!m.open || isOpen.get(x.id) === true) && (m.area === "all" || areaOf(x) === m.area)) (per[x.cat] = per[x.cat] || []).push(x.id);
        const all = Object.fromEntries(Object.entries(per).map(([c, l]) => [c, l.length])); if (m.tab === "all" && !m.q && !m.open) for (const c of Object.keys(per)) if (!m.more.has(c)) per[c] = per[c].slice(0, 6); return { per, all }; };
      const verify = async () => {
        await healthy(site, p); const s = await p.evaluate(() => { const seen = (e) => !!e && e.offsetParent !== null, per = {}; document.querySelectorAll(".grid .card").forEach((c) => { if (seen(c)) (per[c.dataset.cat] = per[c.dataset.cat] || []).push(c.dataset.placeid); });
          return { per, active: [...document.querySelectorAll(".cat-tab.active")].map((x) => x.dataset.cat), empty: seen(document.getElementById("emptyState")), events: [...document.querySelectorAll("#eventsGrid .help-card")].filter(seen).length, map: seen(document.getElementById("map-section")), err: seen(document.getElementById("dataLoadError")),
            bare: [...document.querySelectorAll("#listView .section-label")].filter((l) => seen(l) && l.id !== "eventsLabel" && ![...(l.nextElementSibling?.querySelectorAll(".card") || [])].some(seen)).map((l) => l.textContent.trim()), more: Object.fromEntries([...document.querySelectorAll(".show-all-btn")].filter(seen).map((x) => [x.dataset.for.slice(5), +x.querySelector("b").textContent])),
            legend: document.querySelectorAll("#legendItems input").length, pins: (() => { let n = 0; map.eachLayer((l) => { if (l instanceof L.CircleMarker) n++; }); return n; })(), marks: (() => { let n = 0; map.eachLayer((l) => { if (l instanceof L.Marker) n++; }); return n; })(), favs: JSON.parse(localStorage.getItem("military_favorites") || "[]").map((f) => f.id), stars: [...document.querySelectorAll(".fav-btn.active")].map((x) => x.closest(".card").dataset.placeid) }; });
        must(!s.err, "the \"something went wrong loading the listings\" box is showing"); must(s.active.join() === m.tab, `the selected tab is "${s.active}", should be "${m.tab}"`);
        must(s.legend === cats.length, `the map legend has ${s.legend} switches, there are ${cats.length} categories with places`); const pins = places.filter((x) => !m.off.has(x.cat)).length; must(s.pins === pins, `the map shows ${s.pins} pins, should show ${pins}`); must(s.marks === b.refs.length, `the map marks ${s.marks} base location(s), should mark ${b.refs.length}`);
        must([...s.favs].sort().join() === [...m.favs].sort().join() && [...s.stars].sort().join() === [...m.favs].sort().join(), "the saved favorites and the lit stars don't match what was tapped");
        if (m.tab === "map") return must(s.map && !Object.keys(s.per).length, "the map tab should show the map and no cards"); must(!s.map, "the map is still showing on another tab");
        const { per, all } = expect(); for (const c of new Set([...Object.keys(per), ...Object.keys(s.per)])) { const want = per[c] || [], got = s.per[c] || []; if (want.join() === got.join()) continue; const miss = want.filter((x) => !got.includes(x)), extra = got.filter((x) => !want.includes(x)); must(false, `${D.catLabels[c]}: ${miss.length ? `missing ${miss.slice(0, 3)}` : extra.length ? `should not show ${extra.slice(0, 3)}` : "in the wrong order"} (${got.length} shown, ${want.length} expected)`); }
        const words = S.wordsOf(S.plain(m.q)), ev = ((!m.open || m.tab === "events") && (m.tab === "all" || m.tab === "events" || (m.tab.startsWith("group:") && B.groups[m.tab.slice(6)].includes("events")))) ? eventTexts.filter((e) => words.every((w) => e.some((x) => x.startsWith(w)))).length : 0; must(s.events === ev, `${s.events} events shown, expected ${ev}`);
        must(!s.bare.length, `heading "${s.bare[0]}" stands above nothing`); must(s.empty === (!Object.keys(per).length && !ev), s.empty ? "says there are no matches although places are showing" : "shows an empty page without a message");
        for (const c of Object.keys(all)) { const hid = all[c] > (per[c] || []).length; must(hid ? s.more[c] === all[c] : !(c in s.more), `${D.catLabels[c]}: the "Show all" button ${hid ? `says ${s.more[c]}, there are ${all[c]}` : "is there although everything is showing"}`); }
      };
      try {
        await verify();
        for (let i = 0, n = 3 + t.pick(14); i < n; i++) {
          const a = t.pick(12);
          if (a === 0) { const g = t.of(Object.keys(B.groups)); steps.push(`tap the group "${g}"`); await tap(p, `.group-tab[data-group="${g}"]`, `the group tab "${g}"`); m.tab = "group:" + g; }
          else if (a === 1) { const g = t.of(Object.keys(B.groups)), c = t.of(B.groups[g]); steps.push(`tap "${g}", then "${c}"`); await tap(p, `.group-tab[data-group="${g}"]`, `the group tab "${g}"`); await tap(p, `.sub-tab[data-cat="${c}"]`, `the tab "${c}"`); m.tab = c; }
          else if (a === 2) { const c = t.of(["all", "favorites", "map"]); steps.push(`tap "${c}"`); await tap(p, `.cat-tab[data-cat="${c}"]`, `the tab "${c}"`); m.tab = c; }
          else if (a === 3 || a === 4) { const q = t.pick(4) === 3 ? "" : t.of(typed); steps.push(q ? `type "${q}" in the search box` : "clear the search box"); await p.fill("#searchBox", q); await p.keyboard.press("Escape"); m.q = q; }
          else if (a === 5) { const s = t.of(["distance", "rating", "name", "nearme"]); steps.push(`sort by ${s}`); await p.selectOption("#sortSelect", s); await p.waitForTimeout(120); m.sort = s; }
          else if (a === 6) { steps.push(`${m.open ? "untick" : "tick"} "Open now only"`); await p.locator("#openNowOnly").setChecked(!m.open, { timeout: 2500 }); m.open = !m.open; }
          else if (a === 7) { const vis = await p.evaluate(() => [...document.querySelectorAll(".card")].filter((c) => c.offsetParent !== null).map((c) => c.dataset.placeid)); if (!vis.length) continue; const id = t.of(vis); steps.push(`tap the star on "${id}"`); await tap(p, `.card[data-placeid="${id}"] .fav-btn`, `the star on ${id}`); m.favs = m.favs.includes(id) ? m.favs.filter((x) => x !== id) : [...m.favs, id]; }
          else if (a === 8) { const l = await p.evaluate(() => [...document.querySelectorAll(".show-all-btn")].filter((c) => c.offsetParent !== null).map((c) => c.dataset.for.slice(5))); if (!l.length) continue; const c = t.of(l); steps.push(`tap "Show all" under ${c}`); await tap(p, `.show-all-btn[data-for="grid-${c}"]`, "Show all"); m.more.add(c); }
          else if (a === 9) { if (m.tab !== "map") { await tap(p, '.cat-tab[data-cat="map"]', "the map tab"); m.tab = "map"; } if (t.pick(4) === 3) { steps.push("open the map, tap the show/hide-all button"); await tap(p, "#legendAllBtn", "the show/hide-all button"); m.off = m.off.size < cats.length ? new Set(cats) : new Set(); } else { const c = t.of(cats); steps.push(`open the map, flip the "${c}" switch`); await tap(p, `#legendItems input[data-cat="${c}"]`, `the "${c}" switch`); m.off.has(c) ? m.off.delete(c) : m.off.add(c); } }
          else if (a === 10) { m.w = t.of([1280, 390, 768, 320, 1024, 600]); steps.push(`resize the window to ${m.w}px`); await p.setViewportSize({ width: m.w, height: 900 }); }
          else if (B.areas) { m.area = t.of(["all", "north", "south"]); steps.push(`tap the area "${m.area}"`); if (m.tab === "map") { await tap(p, '.cat-tab[data-cat="all"]', "All"); m.tab = "all"; } await tap(p, `.area-tab[data-area="${m.area}"]`, `the area "${m.area}"`); }
          else { steps.push("open and close the base switcher"); await tap(p, "#basePicker", "the base switcher"); must(await p.locator("#baseDropdown .opt").first().isVisible(), "the base list does not open"); await p.keyboard.press("Tab"); await p.evaluate(() => document.querySelector("h1").click()); must(!(await p.locator("#baseDropdown .opt").first().isVisible()), "the base list does not close"); }
          await p.waitForTimeout(40); await verify();
        }
      } finally { await p.context().close(); }
    });
    // the forms and the "map/ads/other servers are down" day
    await hunt(R, `${k}: a feedback message is sent from the page itself and arrives`, { runs: 1, budget: 20, scope: k }, async (t) => {
      site.reset(); const p = await open(site, `/${k}${t.pick(2) ? "?claim=" + t.of(places).id : ""}`, { width: t.of([1280, 390]) }); try { const msg = t.note("message", ["Hello from a visitor", ...Array.from({ length: t.pick(4) }, () => t.of(NASTY))].join(" ")); await p.fill("#fMessage", msg); await tap(p, "#fSubmit", "the Send button"); await p.waitForFunction(() => /thanks/i.test(document.getElementById("fMsg").textContent), null, { timeout: 3000 }).catch(() => must(false, "no \"Thanks\" message after sending")); const got = JSON.parse(site.state.env.kv.get("feedback") || "[]")[0]; must(got && got.message === msg && got.base === k, `arrived as ${JSON.stringify(got)}`); await healthy(site, p); } finally { await p.context().close(); }
    });
    { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message)); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); await p.goto(site.url + "/" + k); await p.waitForTimeout(250);
      const s = await p.evaluate(() => ({ cards: document.querySelectorAll(".grid .card").length, legend: document.querySelectorAll("#legendItems input").length, map: document.getElementById("leafletMap").textContent })); R.check(!errs.length && s.cards === places.length && s.legend === cats.length && /couldn't load/.test(s.map), k, `with every other company's server blocked the page should still list all places and say the map couldn't load (errors: ${errs[0] || "none"}, ${s.cards} cards)`); await ctx.close(); }
  });
  if (part("listing") || part("search") || part("suggest")) {
    const all = Object.keys(cfg.bases).flatMap((k) => { const D = loadData(cfg.bases[k].data); return D.places.map((p) => ({ ...p, baseKey: k, catLabel: D.catLabels[p.cat] })); });
    // ================= listing pages =================
    if (part("listing")) job("listing pages", (site) => hunt(R, "listing page: share, QR code, report and reviews all work, on any listing", { runs: 14 * RUNS, budget: 60 }, async (t) => {
      site.reset(); const x = t.of(all), w = t.of([1280, 390, 320, 768]), steps = [`open the listing "${x.name}" (${x.baseKey}) on a ${w}px wide screen`]; t.note("steps", steps); const p = await open(site, `/listing?base=${x.baseKey}&id=${x.id}`, { width: w });
      try {
        await healthy(site, p); must((await p.locator("h1").textContent()).trim() === x.name, "the heading is not the place's name"); must(await p.locator(".hero-icon svg").first().evaluate((e) => e.innerHTML.length > 20), "the category icon is missing");
        for (let i = 0, n = 1 + t.pick(5); i < n; i++) {
          const a = t.pick(3);
          if (a === 0) { steps.push("tap Share"); await tap(p, "#shareBtn", "the Share button"); await p.waitForTimeout(150); const q = await p.evaluate(() => { const c = document.getElementById("qrCanvas"); if (!c || !c.getContext) return "replaced"; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let j = 0; j < d.length; j += 4) if (d[j + 3] > 0 && d[j] < 80) dark++; return dark / (d.length / 4); }); must(q !== "replaced" && q > 0.15 && q < 0.8, `the QR code is blank (${q})`); const how = t.of(["#shareCloseBtn", "Escape"]); if (how === "Escape") await p.keyboard.press("Escape"); else await tap(p, how, "the share close button"); must(!(await p.locator("#sharePopover").isVisible()), "the share window does not close"); }
          else if (a === 1) { steps.push("report outdated info"); await tap(p, "#reportOutdatedBtn", "the report button"); await p.waitForTimeout(80); await p.fill("#reportDetails", "Closed on Mondays " + t.of(NASTY)); const before = (JSON.parse(site.state.env.kv.get("feedback") || "[]")).length; await tap(p, "#reportSubmit", "the report's Send button"); await p.waitForTimeout(250); must(JSON.parse(site.state.env.kv.get("feedback") || "[]").length === before + 1, "the report did not arrive"); await p.keyboard.press("Escape"); must(!(await p.locator("#reportPopover").isVisible()), "the report window does not close"); }
          else { const text = ["Good food", ...t.some(NASTY, 3)].join(" "), stars = t.int(1, 5); steps.push(`write a ${stars}-star review: ${text}`); await p.fill("#rName", t.of(["Ana", "O'Brien", "<b>Bo</b>"])); await p.selectOption("#rRating", String(stars)); await p.fill("#rText", text); await tap(p, "#rSubmit", "the Post Review button"); await p.waitForTimeout(250); must((await p.locator(".review-text").first().textContent().catch(() => "")) === text, `the review is not shown as typed (${await p.locator("#rMsg").textContent()})`); }
          await healthy(site, p);
        }
      } finally { await p.context().close(); }
    }));
    // ================= search all bases =================
    if (part("search")) job("search page", (site) => hunt(R, "search page: every match can be reached and the count is true", { runs: 6 * RUNS, budget: 40 }, async (t) => {
      site.reset(); const steps = ["open /search"]; t.note("steps", steps); const p = await open(site, "/search", { width: t.of([1280, 390, 320]) }), words = [...Object.keys(S.SEARCH_SYNONYMS), "pizza", "ramstein", "zzzz", "commissary"], m = { q: "", base: "all", shown: 60 };
      try {
        await p.waitForTimeout(200);
        for (let i = 0, n = 1 + t.pick(6); i < n; i++) {
          const a = t.pick(3); if (a === 0 || !m.q) { m.q = t.of(words); m.shown = 60; steps.push(`type "${m.q}"`); await p.fill("#searchInput", m.q); await p.keyboard.press("Escape"); } else if (a === 1) { m.base = t.of(["all", ...Object.keys(cfg.bases)]); m.shown = 60; steps.push(`choose ${m.base}`); await tap(p, `.base-chip[data-base="${m.base}"]`, `the ${m.base} button`); } else { const b = p.locator(".show-more"); if (await b.count()) { steps.push("tap Show more"); await tap(p, ".show-more", "Show more"); m.shown += 60; } }
          const want = S.computeMatches(m.q, m.base === "all" ? all : all.filter((x) => x.baseKey === m.base)), got = await p.evaluate(() => ({ n: document.querySelectorAll("#resultsGrid .card").length, c: document.getElementById("resultCount").textContent, more: !!document.querySelector(".show-more"), empty: document.getElementById("emptyState").offsetParent !== null }));
          must(got.n === Math.min(m.shown, want.length), `${got.n} places shown, expected ${Math.min(m.shown, want.length)} of ${want.length}`); must(want.length ? got.c.startsWith(want.length + " result") : got.empty, `says "${got.c}" but there are ${want.length}`); must(got.more === want.length > m.shown, "the Show more button is wrong"); await healthy(site, p);
        }
      } finally { await p.context().close(); }
    }));
    if (part("suggest")) job("suggest page", (site) => hunt(R, "suggest page: a suggestion arrives", { runs: 2, budget: 10 }, async (t) => { site.reset(); const p = await open(site, "/suggest", { width: t.of([1280, 390]) }); try { const f = await p.evaluate(() => [...document.querySelectorAll("form input, form select, form textarea")].map((e) => [e.id, e.tagName, e.type, e.required])); for (const [id, tag] of f) if (id) { if (tag === "SELECT") await p.locator("#" + id).selectOption({ index: 1 }); else await p.fill("#" + id, "Test place " + t.of(NASTY)).catch(() => {}); } await p.locator('form button[type="submit"], form .submit-btn').first().click({ timeout: 2500 }); await p.waitForTimeout(300); must(JSON.parse(site.state.env.kv.get("suggestions") || "[]").length === 1, "the suggestion did not arrive"); await healthy(site, p); } finally { await p.context().close(); } }));
  }
  // ================= the bad days: connection lost while sending, or the "are you human" check blocked =================
  if (part("bad-day")) for (const [name, url, fill, send, msg, store] of [
    ["feedback form", "/ramstein", async (p) => p.fill("#fMessage", "Hello"), "#fSubmit", "#fMsg", "feedback"],
    ["review form", "/listing?base=ramstein&id=macaroni-grill", async (p) => { await p.selectOption("#rRating", "4"); await p.fill("#rText", "Nice"); }, "#rSubmit", "#rMsg", "reviews:macaroni-grill"],
    ["report window", "/listing?base=yokota&id=" + loadData(cfg.bases.yokota.data).places[0].id, async (p) => { if (!(await p.locator("#reportPopover").isVisible())) await tap(p, "#reportOutdatedBtn", "the report button"); }, "#reportSubmit", "#reportMsg", "feedback"],
    ["suggestion form", "/suggest", async (p) => { await p.selectOption("#sBase", "norfolk"); await p.fill("#sName", "Good Place"); }, "#sSubmit", "#sMsg", "suggestions"],
  ]) job(name + " on a bad day", async (site) => {
    const p = await open(site, url), say = () => p.locator(msg).textContent(), n = () => JSON.parse(site.state.env.kv.get(store) || "[]").length;
    try {
      let down = true; await p.route(/\/api\/(feedback|reviews|suggestions)/, (r) => (down && r.request().method() === "POST" ? r.abort() : r.continue()));
      await fill(p); await tap(p, send, "Send"); await p.waitForTimeout(200); R.check(/connection/i.test(await say()) && n() === 0, name, `connection lost while sending: the page says "${await say()}"`);
      down = false; await fill(p); try { await tap(p, send, "Send"); } catch (e) { R.fail(name, "after a lost connection the Send button stays dead, so nobody can try again"); return; } await p.waitForTimeout(250); R.check(n() === 1, name, `the second try did not arrive ("${await say()}")`);
      await p.waitForTimeout(1900); await fill(p); try { await tap(p, send, "Send"); await p.waitForTimeout(250); } catch (e) { /* counted below */ } R.check(n() === 2, name, "a second message right after the first can't be sent"); R.check(!p.errs.length, name, `page error ${p.errs[0]}`);
    } finally { await p.context().close(); }
    const ctx = await browser.newContext(), q = await ctx.newPage(); try { await q.clock.install(); await q.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); await q.goto(site.url + url); await q.clock.runFor(500); await q.evaluate(() => { const b = document.getElementById("reportOutdatedBtn"); if (b) b.click(); }); await q.clock.runFor(10000); R.check(/couldn't load/.test(await q.locator(msg).textContent()), name, "when the \"are you human\" check is blocked, the visitor sees a dead button and no explanation"); } finally { await ctx.close(); }
  });
  // ================= a browser that blocks storage (private windows, "block all cookies"): every page must still work =================
  if (part("bad-day")) job("storage blocked", async (site) => {
    for (const [u, sel, min] of [["/yokota", "#legendItems input", 20], ["/yokota", ".grid .card", 50], ["/listing?base=ramstein&id=macaroni-grill", "#reviewForm", 1], ["/search", ".base-chip", 9], ["/guide-humphreys", ".check-input", 6], ["/", ".base-row", 9], ["/suggest", "#suggestForm", 1]]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message)); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/leaflet\.js/.test(r.request().url()) ? r.fulfill({ path: LF + "/node_modules/leaflet/dist/leaflet.js", contentType: "text/javascript" }) : r.abort()));
      await p.addInitScript(() => { for (const n of ["localStorage", "sessionStorage"]) Object.defineProperty(window, n, { get() { throw new DOMException("The operation is insecure.", "SecurityError"); } }); });
      await p.goto(site.url + u); await p.waitForTimeout(250); const n = await p.locator(sel).count(); R.check(!errs.length && n >= min, "storage blocked", `${u}: ${errs[0] ? `the page stops with "${errs[0]}"` : `only ${n} of ${sel}`}`);
      if (u === "/guide-humphreys") { await p.locator(".check-input").first().check(); R.check(/^1 of /.test(await p.locator("#progressLabel").textContent()), "storage blocked", "ticking an item in the guide doesn't count"); }
      if (u === "/yokota") { await p.evaluate(() => { const o = document.getElementById("welcomeOverlay"); if (!o.classList.contains("hidden")) document.getElementById("welcomeDismissBtn").click(); }); await p.locator(".fav-btn").first().click(); R.check(await p.locator(".fav-btn").first().evaluate((b) => b.classList.contains("active")) && !errs.length, "storage blocked", `the star does nothing (${errs[0] || "no error"})`); }
      await ctx.close();
    }
  });
  // ================= every page at every common screen width: nothing cut off, squeezed or sliding sideways =================
  if (part("sizes")) job("all pages, 7 screen widths", async (site) => {
    const pages = process.env.PAGES ? process.env.PAGES.split(",") : ["/", "/search", "/suggest", "/about", "/privacy", "/terms", "/admin", "/no-such-page", ...Object.values(cfg.bases).flatMap((b) => ["/" + b.guide.replace(".html", ""), "/" + b.page.replace(".html", "")])];
    for (const u of pages) { const p = await open(site, u); try { for (const w of [320, 360, 390, 600, 768, 1024, 1440]) { await p.setViewportSize({ width: w, height: 2600 }); await p.waitForTimeout(30); const l = await layout(p); R.check(!l.length, "screen sizes", `${u} at ${w}px: ${l[0]}`); } R.check(!p.errs.length, "screen sizes", `${u}: page error ${p.errs[0]}`); } finally { await p.context().close(); } }
  });
  // ================= can everybody read and use it: contrast, labels, button names (the axe rules that matter to visitors) =================
  if (part("readable")) job("readable", async (site) => {
    const base = Object.values(cfg.bases).map((b) => "/" + b.page.replace(".html", "")), guides = Object.values(cfg.bases).map((b) => "/" + b.guide.replace(".html", ""));
    const views = [["/"], ["/search", async (p) => { await p.fill("#searchInput", "food"); await p.keyboard.press("Escape"); }], ["/suggest"], ["/about"], ["/privacy"], ["/terms"], ["/admin", async (p) => p.evaluate(() => { document.getElementById("suggestionsList").style.display = "block"; })], ["/no-such-page"], ["/listing?base=ramstein&id=macaroni-grill"], ["/listing?base=ramstein&id=macaroni-grill", async (p) => { await p.click("#reportOutdatedBtn"); }],
      ...base.map((u) => [u]), ["/yokota", async (p) => { await p.click('.cat-tab[data-cat="map"]'); }], ["/norfolk", async (p) => { await p.click('.cat-tab[data-cat="favorites"]'); }], ...guides.map((u) => [u])].filter(([u]) => !process.env.PAGES || process.env.PAGES.split(",").includes(u));
    for (const [u, act] of views) for (const width of [1280, 390]) { const p = await open(site, u, { width }); try { if (act) await act(p); await p.waitForTimeout(150); await p.addScriptTag({ path: AXE + "/node_modules/axe-core/axe.min.js" });
      const bad = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"], runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] } })).violations.filter((v) => ["serious", "critical"].includes(v.impact) || v.id === "landmark-one-main").map((v) => `${v.help} (${v.nodes.length}×, e.g. ${v.nodes[0].target.join(" ")}${v.id === "color-contrast" ? `: ${(v.nodes[0].any[0] || {}).message || ""}` : ""})`.slice(0, 330)));
      R.check(!bad.length, "readable", `${u}${act ? " (opened)" : ""} at ${width}px: ${bad[0]}`); } finally { await p.context().close(); } }
  });
  const next = async () => { for (let j; (j = jobs.shift()); ) await j(); };
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, os.cpus().length)) }, next));
  await browser.close(); process.exit(R.print() ? 0 : 1);
})().catch((e) => { console.error("tapping crashed:", e); process.exit(2); });
