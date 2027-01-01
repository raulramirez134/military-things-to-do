// Static checks: no browser, no network. Run: node checks/check-static.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const { ROOT, read, exists, loadData, loadBase, loadShared, hav, stripDiv, Report } = require("./lib");
const cfg = { ...require("./config"), ...require("./lists") };
const R = new Report("static");
const keys = Object.keys(cfg.bases);
const clean = (f) => "/" + f.replace(/\.html$/, ""); // internal links use clean URLs (no .html hop through a 307)
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const now = new Date();
const CATS = loadShared().CATEGORIES, baseCss = read("base.css");

// ---------- 0. every data file on disk is configured ----------
const dataOnDisk = fs.readdirSync(ROOT).filter((f) => /^data(-[a-z]+)?\.js$/.test(f));
const configured = keys.map((k) => cfg.bases[k].data);
for (const f of dataOnDisk) R.check(configured.includes(f), "config", `${f} exists but is not in checks/config.js (add the base there)`);
for (const f of fs.readdirSync(ROOT).filter((f) => /^guide(-[a-z]+)?\.html$/.test(f))) R.check(keys.some((k) => cfg.bases[k].guide === f), "config", `${f} has no base in checks/config.js`);

const pages = {}, datas = {};
for (const k of keys) {
  const b = cfg.bases[k], S = k;
  for (const f of [b.page, b.data, b.guide]) R.check(exists(f), S, `missing file ${f}`);
  if (!exists(b.page) || !exists(b.data)) continue;
  const html = (pages[k] = read(b.page));
  let d;
  try { d = datas[k] = loadData(b.data); } catch (e) { R.fail(S, `${b.data} does not parse: ${e.message}`); continue; }
  const places = d.places, catLabels = d.catLabels;
  R.check(Array.isArray(places) && places.length > 0, S, "places array empty/missing");
  R.check(catLabels && typeof catLabels === "object", S, "catLabels missing");

  // ---------- 1. page wiring: data source, base key, timezone, map centre ----------
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => /^data(-[a-z]+)?\.js$/.test(s));
  R.check(srcs.length === 1 && srcs[0] === b.data, S, `page loads data scripts [${srcs}] but should load only ${b.data}`);
  // the page's own declaration: `const BASE = {...}`. Everything else comes from the shared files.
  const B = loadBase(html);
  if (!R.check(B, S, "has no readable `const BASE = {...}` block (the page's declaration of what is different about this base)")) continue;
  R.check(B.key === k, S, `BASE.key is "${B.key}", expected "${k}"`);
  R.check(B.tz === b.tz, S, `BASE.tz is "${B.tz}", expected "${b.tz}" (Open/Closed badges depend on it)`);
  R.check(B.unit === b.unit, S, `BASE.unit is "${B.unit}", expected "${b.unit}"`);
  R.check(["On base", "On post"].includes(B.onBase) && !!B.near && (!!B.from || (B.areas && B.areas.north && B.areas.south)), S, "BASE needs onBase, near, and from (or areas)");
  const near = (p, max) => Array.isArray(p) && b.refs.some((r) => Math.abs(r[0] - p[0]) < max && Math.abs(r[1] - p[1]) < max);
  R.check(B.areas || B.from.toLowerCase().includes(b.refWord), S, `cards say "from ${B.from}" but listing pages say "from ${b.refWord}" — use the same words`);
  R.check(B.map && near(B.map.center, 0.2), S, `BASE.map.center ${B.map && B.map.center} is not near this base's reference point`);
  R.check(B.map && B.map.markers && B.map.markers.length === b.refs.length && B.map.markers.every((m) => near(m.at, 0.2) && m.title && m.note), S, "BASE.map.markers must be this base's reference point(s), each with a title and note");
  // only the Army says "post": Navy, Air Force and Marine pages copied from an Army page kept saying it
  if (!b.army) for (const m of html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").matchAll(/\b(?:on|off|from|the)[ -]+post\b(?! office)/gi)) R.fail(S, `says "${m[0].replace(/\s+/g, " ")}" but this is not an Army post (say "base" or "gate")`);
  if (!b.army) R.check(!/post/i.test(B.onBase + B.from + B.near), S, `BASE says "post", but this is not an Army post`);
  // load order: data, hours, shared, BASE, base.js — each once, and no private copies
  const order = [`src="${b.data}"`, 'src="/hours.js"', 'src="/shared.js"', "const BASE = {", 'src="/base.js"', 'src="/lenis.min.js"', 'src="/motion.js"'].map((x) => [x, html.indexOf(x), html.split(x).length - 1]);
  R.check(order.every((o, i) => o[2] === 1 && (i === 0 || o[1] > order[i - 1][1])), S, `scripts must appear once each and in this order: data file, /hours.js, /shared.js, the BASE block, /base.js, lenis, motion (found ${order.map((o) => o[2]).join(",")})`);
  R.check(html.split('<link rel="stylesheet" href="/base.css" />').length === 2, S, "must load /base.css exactly once");
  R.check(!/<style\b/.test(html), S, "has its own <style> block — put styles in /base.css so every base gets them");
  R.check(!/\bfunction\s+\w+\s*\(/.test(html.replace(/<script\b[^>]*\bsrc=[^>]*>/g, "").replace(/window\.googlefc[\s\S]*?<\/script>/g, "")), S, "defines its own function — put it in /base.js so every base gets it");
  // Other bases' reference-coordinate literals must not appear.
  for (const o of keys.filter((x) => x !== k)) for (const r of cfg.bases[o].refs) {
    const lit = String(r[0]).slice(0, 7);
    R.check(!html.includes(lit), S, `contains ${o}'s reference coordinate ${lit}… (template leftover)`);
  }
  // refWord/unit as the page declares them, compared with config
  // ---------- 2. leftovers: other bases' proper nouns ----------
  const pageNoSwitch = stripDiv(html, '<div class="base-dropdown"').replace(/<!--[\s\S]*?-->/g, "");
  for (const o of keys.filter((x) => x !== k)) for (const t of cfg.bases[o].tokens) {
    const re = new RegExp("\\b" + esc(t) + "\\b", "i");
    const allow = (cfg.allowForeign || {})[k] || [];
    if (allow.includes(t)) continue;
    const m = pageNoSwitch.match(re);
    if (m) { const ix = pageNoSwitch.indexOf(m[0]); R.fail(S, `page mentions "${t}" (belongs to ${o}): …${pageNoSwitch.slice(Math.max(0, ix - 50), ix + 60).replace(/\s+/g, " ")}…`); } else R.ok();
    const dm = read(b.data).match(re);
    if (dm) { const s = read(b.data), ix = s.indexOf(dm[0]); R.warn(S, `data file mentions "${t}" (belongs to ${o}): …${s.slice(Math.max(0, ix - 40), ix + 50).replace(/\s+/g, " ")}…`); }
  }
  // ---------- 3. stats text ----------
  const nLoc = (html.match(/<b>(\d+)<\/b>\s*locations logged/) || [])[1];
  const nCat = (html.match(/<b>(\d+)<\/b>\s*categories mapped/) || [])[1];
  const nAll = (html.match(/All (\d+) logged locations/) || [])[1];
  const usedCats = new Set(places.map((p) => p.cat));
  R.check(+nLoc === places.length, S, `stats say ${nLoc} locations, data has ${places.length}`);
  R.check(+nCat === usedCats.size, S, `stats say ${nCat} categories, data has ${usedCats.size}`);
  if (nAll) R.check(+nAll === places.length, S, `map text says ${nAll} locations, data has ${places.length}`);

  // ---------- 4. data integrity ----------
  const ids = new Map(), coords = new Map();
  for (const p of places) {
    const w = `${p.id}`;
    ids.set(p.id, (ids.get(p.id) || 0) + 1);
    for (const f of ["id", "name", "cat", "addr", "blurb"]) if (typeof p[f] !== "string" || !p[f].trim()) R.fail(S, `${w}: ${f} missing/empty`);
    if (typeof p.hours !== "string" || !p.hours.trim()) R.fail(S, `${w}: hours missing`);
    if (!(p.phone === null || (typeof p.phone === "string" && p.phone.trim()))) R.fail(S, `${w}: phone must be null or a string`);
    if (!(p.rating == null || (p.rating >= 0 && p.rating <= 5))) R.fail(S, `${w}: rating ${p.rating} invalid`);
    if (p.rating == null && p.reviewCount) R.fail(S, `${w}: rating null but reviewCount ${p.reviewCount}`);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(p.id)) R.fail(S, `${w}: id should be lowercase-hyphen`);
    if (!catLabels[p.cat]) R.fail(S, `${w}: cat "${p.cat}" not in catLabels`);
    if (/undefined|null|TODO|lorem|\[object/i.test(p.name + p.blurb + p.addr + p.hours)) R.fail(S, `${w}: placeholder text in a field`);
    if (typeof p.lat !== "number" || typeof p.lng !== "number") { R.fail(S, `${w}: lat/lng not numbers`); continue; }
    const [la0, lo0, la1, lo1] = b.bbox;
    if (p.lat < la0 || p.lat > la1 || p.lng < lo0 || p.lng > lo1) R.fail(S, `${w}: pin ${p.lat},${p.lng} is outside the expected region for ${k}`);
    const calc = Math.min(...b.refs.map((r) => hav(r[0], r[1], p.lat, p.lng)));
    const diff = Math.abs(calc - p.dist);
    if (diff > 0.5 && diff / Math.max(calc, 0.1) > 0.12) R.fail(S, `${w}: dist ${p.dist} (km) but pin is ${calc.toFixed(2)} km from the reference point (dist is ALWAYS km)`);
    const ck = p.lat + "," + p.lng; (coords.get(ck) || coords.set(ck, []).get(ck)).push(p.id);
    if (p.phone && !b.phone.test(p.phone.replace(/\s/g, ""))) R.warn(S + " phone", `${w}: "${p.phone}" doesn't look like a ${k}-region number`);
    for (const nl of cfg.neverList) if (nl.re.test(p.name) && (!nl.base || nl.base === k) && (!nl.cat || nl.cat === p.cat)) R.fail(S, `${w}: "${p.name}" must not be listed (${nl.why})`);
  }
  for (const [id, n] of ids) if (n > 1) R.fail(S, `duplicate id ${id} ×${n}`);
  for (const [c, l] of coords) if (l.length >= 3) R.fail(S, `${l.length} listings share the exact pin ${c}: ${l.slice(0, 4).join(", ")}`);
  for (const c of cfg.bannedCats[k] || []) R.check(!usedCats.has(c), S, `category "${c}" is banned for ${k} (off-limits)`);
  const placeholder = places.filter((p) => /check current hours/i.test(p.hours)).length;
  if (placeholder) R.warn(S, `${placeholder}/${places.length} listings still have placeholder hours`);
  const noPhone = places.filter((p) => !p.phone).length;
  if (noPhone > places.length * 0.5) R.warn(S, `${noPhone}/${places.length} listings have no phone`);

  // ---------- 5. category wiring in the page ----------
  const groups = B.groups || {};
  R.check(Object.keys(groups).length > 0, S, "BASE.groups is missing");
  const tabCats = new Set([...html.matchAll(/class="cat-tab sub-tab" data-cat="([^"]+)"/g)].map((x) => x[1]));
  for (const c of usedCats) {
    R.check(tabCats.has(c), S, `category "${c}" has listings but no tab button`);
    R.check(html.includes(`<div class="grid" data-group="${c}" id="grid-${c}"></div>`), S, `category "${c}" has no <div class="grid" data-group="${c}" id="grid-${c}"></div> (its cards would never render)`);
    R.check(CATS[c] && CATS[c].art && /^#[0-9a-fA-F]{6}$/.test(CATS[c].pin), S, `category "${c}" has no icon and pin colour in CATEGORIES (shared.js)`);
    const inGroups = Object.entries(groups).filter(([, v]) => v.includes(c)).map(([g]) => g);
    R.check(inGroups.length === 1, S, `category "${c}" is in ${inGroups.length} BASE.groups (needs exactly 1)`);
    for (const kind of ["tag", "emblem"]) R.check(new RegExp(`\\.${kind}\\.${c}\\b`).test(baseCss), S, `no .${kind}.${c} colour in base.css`);
  }
  for (const [g, members] of Object.entries(groups)) {
    R.check(html.includes(`data-cat="group:${g}"`), S, `group "${g}" has no group tab`);
    R.check(html.includes(`class="sub-row`) && html.includes(`data-group="${g}"`), S, `group "${g}" has no sub-row`);
    for (const m of members) if (m !== "events") R.check(usedCats.has(m), S, `group "${g}" lists "${m}" which has no listings (empty tab)`);
  }
  for (const c of tabCats) if (c !== "events") R.check(usedCats.has(c), S, `tab "${c}" has no listings (empty tab)`);

  // ---------- 6. events section ----------
  const evStart = html.indexOf('id="eventsGrid"'), evEnd = html.indexOf('id="eventsNote"');
  if (evStart > 0 && evEnd > evStart) {
    const ev = html.slice(evStart, evEnd);
    const cards = ev.split('<div class="help-card">').slice(1);
    R.check(cards.length >= 3, S, `only ${cards.length} event cards`);
    const stale = [];
    for (const c of cards) {
      const name = ((c.match(/h-name">([\s\S]*?)<\/div>/) || [])[1] || "").replace(/\s+/g, " ").trim();
      R.check(name && /h-desc">/.test(c) && /Typical (dates|schedule)/.test(c), S, `event card "${name || "?"}" is missing name/desc/Typical dates`);
      const yrs = [...((c.match(/Typical (?:dates|schedule)<\/span>([\s\S]*?)<\/span>/) || [])[1] || "").matchAll(/\b(20\d\d)\b/g)].map((x) => +x[1]);
      if (yrs.length && Math.max(...yrs) < now.getFullYear()) stale.push(`${name} (latest year ${Math.max(...yrs)})`);
    }
    if (stale.length) R.warn(S + " events", `refresh needed — only past-year dates: ${stale.join("; ")}`);
    const note = html.slice(evEnd, evEnd + 700);
    const vm_ = note.match(/last verified in (\w+) (20\d\d)/);
    if (!vm_) R.fail(S, "events footnote has no 'last verified in <Month Year>'");
    else {
      const ver = new Date(`${vm_[1]} 1, ${vm_[2]}`), months = (now - ver) / (30.4 * 864e5);
      if (months > 12) R.warn(S + " events", `events last verified ${vm_[1]} ${vm_[2]} (${months.toFixed(0)} months ago)`);
      else R.ok();
    }
  } else R.warn(S, "no events section");

  // ---------- 7. HTML sanity: balanced tags, inline scripts compile ----------
  for (const t of ["div", "section", "nav", "ul", "ol", "table", "select"]) {
    const o = (html.match(new RegExp(`<${t}[\\s>]`, "g")) || []).length, c = (html.match(new RegExp(`</${t}>`, "g")) || []).length;
    R.check(o === c, S, `unbalanced <${t}>: ${o} open vs ${c} close`);
  }
  // ---------- 8. base switcher ----------
  const sw = html.slice(html.indexOf('<div class="base-dropdown"'));
  const swEnd = sw.indexOf("</div>\n      </div>"); const swHtml = swEnd > 0 ? sw.slice(0, swEnd + 6) : sw.slice(0, 1500);
  const hrefs = [...swHtml.matchAll(/<a class="opt" href="([^"]+)"/g)].map((m) => m[1]).sort();
  const want = keys.filter((x) => x !== k).map((x) => clean(cfg.bases[x].page)).sort();
  R.check(JSON.stringify(hrefs) === JSON.stringify(want), S, `base switcher links [${hrefs}] should be exactly the other bases [${want}]`);
  R.check((swHtml.match(/class="opt active"/g) || []).length === 1, S, "base switcher must have exactly one active entry");
  for (const x of keys.filter((y) => y !== k)) {
    const m = swHtml.match(new RegExp(`href="${esc(clean(cfg.bases[x].page))}"[^>]*>[\\s\\S]*?<span class="soon">([^<]*)</span>`));
    R.check(m && m[1].trim().toLowerCase() === cfg.bases[x].status, S, `switcher badge for ${x} is "${m && m[1]}", expected "${cfg.bases[x].status}"`);
  }
  R.check(html.toUpperCase().includes(`>${b.topbar}`) || new RegExp(`<b[^>]*>[^<]*${b.topbar}`, "i").test(html), S, `topbar label doesn't mention ${b.topbar}`);
  // ---------- 9. Start Guide link ----------
  const gl = (html.match(/href="(\/guide[^"]*)"/) || [])[1];
  R.check(gl === clean(b.guide), S, `"Start Guide" link points to ${gl}, expected ${clean(b.guide)}`);
}

// ---------- Open/Closed hours parser (/hours.js) ----------
{
  const S = "hours.js";
  const HT = require("./hours-tests");
  let H = null;
  if (!exists("hours.js")) R.fail(S, "hours.js is missing — every page's Open/Closed badge needs it");
  else { try { H = HT.loadHours(ROOT); R.ok(); } catch (e) { R.fail(S, `hours.js does not load: ${e.message}`); } }
  if (H) {
    const t = HT.runCases(H);
    R.check(!t.failures.length, S, `${t.failures.length}/${t.total} Open/Closed unit tests fail: ${t.failures.slice(0, 4).join(" | ")}`);
    require("./holidays-tests").run(R, H, Object.fromEntries(keys.filter((k) => datas[k]).map((k) => [k, datas[k]])));
    // the shared file is the ONLY copy, and every page that shows badges loads it before its own script
    for (const f of [...keys.map((k) => cfg.bases[k].page), "listing.html", "search.html"]) {
      if (!exists(f)) continue;
      const h = read(f), tag = h.indexOf('<script src="/hours.js"></script>'), use = h.indexOf("openState(");
      R.check(!/function parseHoursString\s*\(/.test(h), f, "defines its own parseHoursString — delete it, the shared /hours.js is the only copy");
      R.check(tag >= 0 && (use < 0 || tag < use), f, 'must load <script src="/hours.js"></script> before its inline script (Open/Closed badges)');
    }
    // on base the US holidays count, off base those of the country: every place that looks like it is on base must say so
    const ON_BASE = /\b(?:air base|flugplatz|on[- ]?(?:base|post)|usag|bldgs?\.?|building,? ?\d+|geb\.? ?\d+|barracks|kaserne|naval station norfolk|camp pendleton|kmcc|ramstein ab|fort (?:bragg|campbell)(?! (?:rd|blvd)))\b/i;
    for (const k of keys) for (const p of datas[k] ? datas[k].places : []) if (p.dist === 0 || ON_BASE.test(p.addr) || p.onBase !== undefined) R.check(typeof p.onBase === "boolean", k, `${p.id} looks like it is on base ("${p.addr}") — write onBase:true (or onBase:false if it isn't) after dist, it decides which holidays count`);
    // open or closed is decided in one place, which knows the holidays; the badge is drawn there too
    for (const f of fs.readdirSync(ROOT).filter((x) => /\.(html|js)$/.test(x) && x !== "hours.js")) {
      const h = read(f); R.check(!/\bgetOpenStatus\s*\(/.test(h), f, "calls getOpenStatus(), which doesn't know holidays — use openState()"); R.check(!/class="open-badge/.test(h), f, "draws its own Open/Closed badge — use openBadge() from /hours.js");
    }
    // motion layer: self-hosted Lenis then /motion.js on every base page, with the reduced-motion fallback in its CSS
    R.check(exists("lenis.min.js") && exists("motion.js"), S, "lenis.min.js or motion.js is missing");
    for (const f of keys.map((k) => cfg.bases[k].page)) {
      if (!exists(f)) continue;
      const h = read(f), a = h.indexOf('<script src="/lenis.min.js"></script>'), b = h.indexOf('<script src="/motion.js"></script>');
      R.check(a >= 0 && b > a, f, 'must load <script src="/lenis.min.js"></script> then <script src="/motion.js"></script> (intro, card reveal, smooth scroll)');
    }
    R.check(baseCss.includes(".mtd-pending { opacity:1; transform:none; }"), "base.css", "motion CSS lacks the reduced-motion fallback (cards must show without movement)");
    // every listing: parsed schedules are sane, and no 12-hour times hiding in a 24-hour field
    for (const k of keys) {
      if (!datas[k]) continue; let readable = 0, placeholder = 0;
      for (const p of datas[k].places) {
        if (/check current hours/i.test(p.hours || "")) { placeholder++; continue; } if (HT.readable(H, p.hours)) readable++;
        // a note in brackets is skipped by the badge, so it may not hold anything that changes the hours
        for (const [, note] of String(p.hours || "").matchAll(/\(([^)]*)\)/g)) {
          R.check(!/^(?:mon|tue|wed|thu|fri|sat|sun|weekend|weekday)[a-z]*\b.*\d/i.test(note), k, `hours of ${p.id} hide different hours in a note, "(${note})" — write every day out: "${p.hours}"`);
          R.check(!H.SEASON_WORDS.test(note) || H.HOURS_UNCERTAINTY_MARKERS.some((w) => p.hours.toLowerCase().includes(w)) || H.periodContains(note, 0, 1) !== null, k, `hours of ${p.id}: "(${note})" names a season the site can't read — write months, "(Apr–Oct)": "${p.hours}"`);
        }
        let parsed; try { parsed = H.parseHoursString(p.hours, 6, 15); } catch (e) { R.fail(k, `hours of ${p.id} crash the parser: ${e.message}`); continue; }
        if (!parsed) continue;
        // "… · Nov–Mar: Tue–Sun 10–16 · Closed Mon" closes on Mondays in winter only: what about the rest of the year?
        const year = [...Array(12).keys()].map((m) => H.parseHoursString(p.hours, m, 15)).filter((q) => q && q.schedule && !q.closedForSeason);
        const lost = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].filter((_, d) => year.some((q) => q.schedule[d] && !q.schedule[d].length) && year.some((q) => !q.schedule[d]));
        R.check(!lost.length, k, `hours of ${p.id}: the closing day ${lost.join(", ")} counts for one season only — write it in front of the seasons ("Closed Mon · Apr–Oct: …") or in each of them: "${p.hours}"`);
        const bad = HT.sanity(parsed); if (bad) R.fail(k, `hours of ${p.id} parse to nonsense (${bad}): "${p.hours}"`);
        // "8–12, 1–5": the afternoon starts before the morning is over
        const clock = (v) => Math.floor(v / 60) + (v % 60 ? ":" + String(v % 60).padStart(2, "0") : ""), turned = [parsed, ...year].flatMap((q) => Object.values(q.schedule || {})).map((rs) => rs.find((r, i) => i && r[0] < rs[i - 1][1])).find(Boolean);
        R.check(!turned, k, `hours of ${p.id} look like 12-hour time ("${turned ? turned.slice(0, 2).map(clock).join("–") : ""}" comes after a later time) — write 24-hour times: "${p.hours}"`);
        if (p.cat !== "bars") for (const m of String(p.hours).matchAll(/(?:^|[^\d:])(\d{1,2})\s*[–-]\s*(\d{1,2})(?![\d:])/g)) {
          const a = +m[1], z = +m[2];
          R.check(!(a >= 7 && a <= 14 && z >= 1 && z <= 7), k, `hours of ${p.id} look like 12-hour time ("${m[0].trim()}" would mean open past midnight) — write 24-hour times: "${p.hours}"`);
        }
      }
      R.info(k, `Open/Closed badge can read ${readable}/${datas[k].places.length} listings' hours (${placeholder} are "Check current hours" placeholders)`);
    }
  }
}

// ---------- inline scripts compile (all pages) ----------
const allPages = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));
const titles = new Map();
for (const f of allPages) {
  const h = read(f);
  [...h.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/(ld\+)?json")[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => {
    try { new vm.Script(m[2], { filename: f + "#script" + i }); R.ok(); } catch (e) { R.fail(f, `inline script #${i} has a syntax error: ${e.message}`); }
  });
  [...h.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].forEach((m) => { try { JSON.parse(m[1]); R.ok(); } catch (e) { R.fail(f, "invalid JSON-LD: " + e.message); } });
  if (f === "404.html") continue;
  const canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1], og = (h.match(/property="og:url" content="([^"]+)"/) || [])[1];
  for (const u of [canon, og]) if (u) R.check(!/\.html(\?|#|$)/.test(u), f, `canonical/og:url "${u}" should be the clean URL (no .html)`);
  const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
  R.check(!!t, f, "missing <title>");
  if (t && f !== "listing.html") { if (titles.has(t)) R.fail(f, `same <title> as ${titles.get(t)}: "${t}"`); else titles.set(t, f); }
}

// ---------- cross-file registration ----------
// internal links must be clean URLs: "x.html" costs every visitor and crawler a 307 hop
for (const f of fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"))) {
  const bad = [...read(f).matchAll(/href="(?!https?:)\/?[a-z-]+\.html[^"]*"/g)].map((m) => m[0]);
  R.check(!bad.length, f, `internal link uses .html (use the clean URL): ${bad.slice(0, 3).join(" ")}`);
}
// structured data blocks must be valid JSON, and every base page + guide carries a breadcrumb
for (const f of fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"))) {
  const h = read(f);
  for (const m of h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (e) { R.fail(f, `invalid JSON-LD block: ${e.message}`); }
  }
}
// every guide uses the shared look and the shared checklist code, and says which base it is (the ticks are stored under that name)
for (const k of keys) { const f = cfg.bases[k].guide; if (!exists(f)) continue; const h = read(f), tag = `<script src="/guide.js" data-base="${k}"></script>`; R.check(h.split("/guide.js").length === 2 && h.indexOf(tag) > h.lastIndexOf('class="checklist"'), f, `must load ${tag} once, after the checklist`); R.check(h.split('<link rel="stylesheet" href="/guide.css" />').length === 2 && !/<style\b/.test(h), f, "must use /guide.css and have no <style> of its own"); }
for (const k of keys) for (const f of [cfg.bases[k].page, cfg.bases[k].guide]) R.check(exists(f) && read(f).includes('"BreadcrumbList"'), f, "missing BreadcrumbList structured data");
for (const f of ["search.html", "suggest.html"]) R.check(/<meta name="robots" content="noindex/.test(read(f)) && !read("sitemap.xml").includes(`/${f.replace(".html", "")}</loc>`), f, "utility page must be noindex and out of the sitemap");
const worker = read("_worker.js"), listing = read("listing.html"), search = read("search.html"), suggest = read("suggest.html"), admin = read("admin.html"), index = read("index.html");
R.check(/const VALID_BASE_KEYS = Object\.keys\(LISTING_BASE_CONFIG\);/.test(worker), "registration", "_worker.js must build VALID_BASE_KEYS from LISTING_BASE_CONFIG (one list, not two)");
const lbc = (worker.match(/const LISTING_BASE_CONFIG\s*=\s*\{([\s\S]*?)\n\};/) || [])[1] || "";
const blc = (listing.match(/const BASE_CONFIG\s*=\s*\{([\s\S]*?)\n\};/) || [])[1] || "";
const bas = (search.match(/const BASES\s*=\s*\[([\s\S]*?)\n\];/) || [])[1] || "";
for (const k of keys) {
  const b = cfg.bases[k];
  const l1 = lbc.split("\n").find((l) => l.includes(`${k}:`)) || "";
  R.check(l1.includes(`dataFile: "${b.data}"`) && l1.includes(`refWord: "${b.refWord}"`), "registration", `_worker.js LISTING_BASE_CONFIG.${k} missing or wrong dataFile/refWord`);
  const l2 = blc.split("\n").find((l) => l.includes(`${k}:`)) || "";
  R.check(l2.includes(`hub: "${clean(b.page)}"`) && l2.includes(`dataFile: "${b.data}"`) && l2.includes(`timeZone: "${b.tz}"`) && l2.includes(`unit: "${b.unit}"`) && l2.includes(`refWord: "${b.refWord}"`), "registration", `listing.html BASE_CONFIG.${k} missing or wrong (hub/dataFile/timeZone/unit/refWord)`);
  const l3 = bas.split("\n").find((l) => l.includes(`key: "${k}"`)) || "";
  R.check(l3.includes(`hub: "${clean(b.page)}"`) && l3.includes(`dataFile: "${b.data}"`) && l3.includes(`timeZone: "${b.tz}"`), "registration", `search.html BASES entry for ${k} missing or wrong`);
  R.check(suggest.includes(`value="${k}"`), "registration", `suggest.html dropdown is missing ${k}`);
  R.check(new RegExp(`\\b${k}\\s*:\\s*"`).test((admin.match(/const BASE_LABELS\s*=\s*\{[^}]*\}/) || [""])[0]), "registration", `admin.html BASE_LABELS is missing ${k}`);
  const row = index.match(new RegExp(`<a class="base-row (\\w+)" href="${esc(clean(b.page))}"[\\s\\S]*?<span class="base-status (\\w+)">([^<]*)</span>`));
  R.check(row && row[1] === b.status && row[2] === b.status && row[3].toLowerCase() === b.status, "registration", `index.html base card for ${k} missing or wrong status (expected ${b.status})`);
}
R.check((index.match(/class="base-row/g) || []).length === keys.length, "registration", `index.html has ${(index.match(/class="base-row/g) || []).length} base cards, config has ${keys.length}`);
R.check((lbc.match(/dataFile:/g) || []).length === keys.length, "registration", "_worker.js LISTING_BASE_CONFIG has extra/unknown bases");

// ---------- one copy of everything: a function that exists in two files will be fixed in one and stay broken in the other ----------
{
  const owner = new Map(), pagesAndScripts = fs.readdirSync(ROOT).filter((f) => (/\.html$/.test(f) || (/\.js$/.test(f) && !/\.min\.js$/.test(f) && f !== "_worker.js" && !/^data/.test(f))));
  for (const f of pagesAndScripts) {
    const js = f.endsWith(".js") ? read(f) : [...read(f).matchAll(/<script(?![^>]*\bsrc=)(?![^>]*json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
    for (const m of js.matchAll(/^(?:async\s+)?function\s+(\w+)\s*\(/gm)) (owner.get(m[1]) || owner.set(m[1], new Set()).get(m[1])).add(f);
  }
  const shared = ["shared.js", "base.js", "hours.js", "guide.js"];
  for (const [fn, files] of owner) { const l = [...files], sh = l.find((f) => shared.includes(f)); if (sh && l.length > 1 && !(cfg.pageOwnFunctions || []).includes(fn)) R.fail("one copy", `${fn}() is in ${sh} and again in ${l.filter((f) => f !== sh).join(", ")} — use the shared one`); else R.ok(); }
  // the same script or stylesheet pasted into several pages, even when a name or a colour differs (the nine guides had drifted apart like that)
  const blocks = (f, tag) => [...read(f).matchAll(tag === "style" ? /<style[^>]*>([\s\S]*?)<\/style>/g : /<script(?![^>]*\bsrc=)(?![^>]*json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const linesOf = (code) => new Set(code.replace(/(["'`])(?:(?!\1)[^\\\n]|\\.)*\1/g, '""').split("\n").map((l) => l.replace(/\s+/g, "")).filter((l) => l.length > 24));
  for (const tag of ["script", "style"]) {
    const all = pagesAndScripts.filter((f) => f.endsWith(".html")).map((f) => [f, linesOf(blocks(f, tag))]).concat((tag === "style" ? ["base.css", "guide.css", "page.css"] : ["shared.js", "base.js", "guide.js", "hours.js", "money.js", "motion.js"]).filter(exists).map((f) => [f, linesOf(read(f))]));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const [a, A] = all[i], [b, B] = all[j], same = [...A].filter((l) => B.has(l)).length, small = Math.min(A.size, B.size); R.check(same < 8 || same < small * 0.5, "one copy", `${a} and ${b} carry the same ${tag === "style" ? "styles" : "code"} (${same} of ${small} lines) — keep it in one shared file, or a fix in one will miss the other`); }
  }
  // the public key of the "are you human" check: one place, so it can only be right or wrong everywhere
  const keyed = fs.readdirSync(ROOT).filter((f) => /\.(html|js)$/.test(f) && /0x4[A-Za-z0-9_-]{15,}/.test(read(f))); R.check(keyed.length === 1 && keyed[0] === "shared.js", "one copy", `the human check key must be in shared.js only, found in ${keyed.join(", ")}`);
  // "all 6 bases": a typed number of bases goes stale with the next base
  const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];
  for (const f of pagesAndScripts.filter((x) => x.endsWith(".html"))) for (const m of read(f).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").matchAll(/\b(\d{1,2}|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen))\s+(?:US |U\.S\. |live |military )*(?:bases|installations)\b/gi)) { const n = /^\d/.test(m[1]) ? +m[1] : NUM.indexOf(m[1].toLowerCase()); R.check(n === keys.length, f, `says "${m[0]}", but there are ${keys.length} bases`); }
  // the visitor's browser storage can be blocked, and then touching it stops the page: go through readStore/writeStore (shared.js)
  for (const f of pagesAndScripts) if (!["shared.js", "guide.js"].includes(f)) R.check(!/\b(?:local|session)Storage\b/.test(f.endsWith(".js") ? read(f) : blocks(f, "script")), "one copy", `${f} uses localStorage directly — use readStore()/writeStore() from /shared.js, they survive a browser that blocks storage`);
}

// ---------- sitemap + robots ----------
const sm = read("sitemap.xml");
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
R.check(new Set(locs).size === locs.length, "sitemap", `duplicate sitemap entries: ${locs.length - new Set(locs).size}`);
const listingLocs = new Map();
for (const l of locs) {
  R.check(!/\.html/.test(l), "sitemap", `${l} should be a clean URL`);
  const m = l.match(/\/listing\?base=([a-z]+)&amp;id=([^<]+)$/);
  if (m) (listingLocs.get(m[1]) || listingLocs.set(m[1], new Set()).get(m[1])).add(m[2]);
  else { const p = l.replace(cfg.siteUrl, "").replace(/^\//, "") || "index"; R.check(exists(p + ".html") || p === "", "sitemap", `${l} points to a page that doesn't exist`); }
}
for (const k of keys) {
  const have = listingLocs.get(k) || new Set(), want = new Set((datas[k]?.places || []).map((p) => p.id));
  const missing = [...want].filter((x) => !have.has(x)), extra = [...have].filter((x) => !want.has(x));
  R.check(!missing.length, k, `${missing.length} listing(s) missing from sitemap.xml: ${missing.slice(0, 4)}`);
  R.check(!extra.length, k, `${extra.length} stale sitemap entries (no such listing): ${extra.slice(0, 4)}`);
}
for (const k of keys) R.check(locs.includes(`${cfg.siteUrl}/${k}`) || locs.includes(`${cfg.siteUrl}/${cfg.bases[k].page.replace(".html", "")}`), "sitemap", `base page ${k} is not in the sitemap`);
R.check(/Disallow:\s*\/admin/.test(read("robots.txt")), "robots", "robots.txt must disallow /admin");
R.check(!locs.some((l) => /\/admin/.test(l)), "sitemap", "admin must not be in the sitemap");

// ---------- duplicates inside each base's data ----------
const norm = (t) => String(t).toLowerCase().replace(/&amp;/g, "&").replace(/[^a-z0-9　-鿿가-힯]+/g, " ").trim();
const phoneDigits = (t) => String(t || "").replace(/\(DSN[^)]*\)/gi, "").replace(/ext\.?\s*\d+/gi, "").replace(/\D/g, "");
const allPhones = new Map();
for (const k of keys) {
  if (!datas[k]) continue; const places = datas[k].places, S = k;
  const byBlurb = new Map(), byNameAddr = new Map(), byPhone = new Map();
  for (const p of places) {
    const bl = norm(p.blurb); (byBlurb.get(bl) || byBlurb.set(bl, []).get(bl)).push(p.id);
    const na = norm(p.name) + "|" + norm(p.addr); (byNameAddr.get(na) || byNameAddr.set(na, []).get(na)).push(p.id);
    const ph = phoneDigits(p.phone);
    if (ph.length >= 7 && !/^(1?(800|888|877|866|855|844|833)|0120|0800|00800)/.test(ph)) {
      (byPhone.get(ph) || byPhone.set(ph, []).get(ph)).push(p.id);
      (allPhones.get(ph) || allPhones.set(ph, []).get(ph)).push(k + ":" + p.id);
    }
  }
  for (const [, ids] of byBlurb) if (ids.length > 1) R.fail(S, `identical blurb on ${ids.join(", ")} (copy-paste?)`);
  for (const [, ids] of byNameAddr) if (ids.length > 1) R.fail(S, `same name + address: ${ids.join(", ")} (duplicate listing)`);
  for (const [ph, ids] of byPhone) {
    if (ids.length < 2 || (cfg.sharedListingPhones || []).includes(ph)) continue;
    const pts = ids.map((id) => places.find((p) => p.id === id)); let far = 0;
    for (const a of pts) for (const c of pts) far = Math.max(far, hav(a.lat, a.lng, c.lat, c.lng));
    if (far > 3) R.warn(S + " dup phone", `${ph} is on ${ids.join(", ")} (${far.toFixed(0)} km apart) — copy-paste error unless it's a shared tourism/switchboard line`);
  }
  // near-duplicates: same normalized name within 100 m
  for (let i = 0; i < places.length; i++) for (let j = i + 1; j < places.length; j++) {
    const a = places[i], c = places[j];
    if (norm(a.name) === norm(c.name) && hav(a.lat, a.lng, c.lat, c.lng) < 0.1) R.fail(S, `${a.id} and ${c.id} have the same name within 100 m (duplicate listing)`);
  }
}
for (const [ph, ids] of allPhones) { const bs = new Set(ids.map((x) => x.split(":")[0])); if (bs.size > 1 && !(cfg.sharedListingPhones || []).includes(ph)) R.warn("cross-base phone", `${ph} appears in ${[...bs].join(" & ")}: ${ids.slice(0, 4).join(", ")}`); }

// ---------- ads: never inside a pop-up/overlay (AdSense placement policy + Better Ads "pop-up ad") ----------
for (const f of fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"))) {
  const t = fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const m of t.matchAll(/<div[^>]*class="[^"]*\b(?:ad-overlay|modal|overlay)\b[^"]*"[^>]*>/g)) {
    const rest = t.slice(m.index, m.index + 4000), close = rest.search(/\n {2}<\/div>\n/);
    if (/class="adsbygoogle"/.test(close > 0 ? rest.slice(0, close) : rest)) R.fail("ads", `${f}: an AdSense unit sits inside a pop-up/overlay — Google doesn't allow ads in pop-ups; place it in the page flow`);
  }
}

// ---------- only website files are published: everything else in the main folder must be held back in .assetsignore ----------
{
  const held = read(".assetsignore").split("\n").map((l) => l.trim());
  for (const f of fs.readdirSync(ROOT)) if (!held.includes(f) && !(fs.statSync(path.join(ROOT, f)).isDirectory() ? f === "og" : /\.(html|css|js|json|txt|xml|svg|png|ico|jpg|webp)$/.test(f))) R.fail("published files", `${f} would be published on the website: add it to .assetsignore (or keep it out of the main folder)`); else R.ok();
}

// ---------- secrets anywhere in the repo ----------
{
  const bad = [
    ["Discord webhook URL", new RegExp("discord(?:app)?\\.com/api/web" + "hooks/\\d+/[\\w-]{20,}")],
    ["private key block", new RegExp("-----BEGIN [A-Z ]*PRIV" + "ATE KEY-----")],
    ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
    ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
    ["Slack token", /\bxox[abprs]-[\w-]{10,}/],
    ["API secret key (sk-…)", /\bsk-[A-Za-z0-9_-]{24,}\b/],
    ["Cloudflare API token", /\b(?:cf|cloudflare)[_-]?(?:api[_-]?)?token\s*[:=]\s*["'][A-Za-z0-9_-]{30,}["']/i],
    ["hard-coded secret/password/admin key", /\b(?:ADMIN_KEY|TURNSTILE_SECRET(?:_KEY)?|DISCORD_WEBHOOK_URL|api[_-]?secret|client[_-]?secret|password)\b\s*[:=]\s*["'][^"'\s]{8,}["']/i],
  ];
  const skipDir = new Set([".git", "node_modules", ".wrangler"]), binExt = /\.(png|jpe?g|gif|ico|webp|woff2?|ttf|pdf|zip)$/i;
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (skipDir.has(e.name) ? [] : walk(path.join(d, e.name))) : binExt.test(e.name) ? [] : [path.join(d, e.name)]);
  let scanned = 0;
  for (const f of walk("")) {
    if (f === path.join("checks", "check-static.js")) continue;
    let t; try { t = read(f); } catch (e) { continue; } scanned++;
    for (const [name, re] of bad) { const m = t.match(re); if (m) R.fail("secrets", `${f}: looks like a ${name} ("${m[0].slice(0, 12)}…") — remove it and rotate the secret`); }
  }
  R.ok(scanned);
}

// ---------- change summary vs the last shipped baseline ----------
{
  const bl = require("./baseline"); const old = bl.load(), cur = bl.snapshot();
  if (!old) R.warn("baseline", "no checks/baseline.json yet — run: node checks/baseline.js --update");
  else for (const d of bl.diff(cur, old)) {
    if (d.isNew) { R.info(d.base, `NEW base: ${d.added.length} listings`); continue; }
    if (d.added.length || d.removed.length) R.info(d.base, `${d.dTotal >= 0 ? "+" : ""}${d.dTotal} listings (${d.added.length} added${d.removed.length ? `, ${d.removed.length} removed: ${d.removed.slice(0, 6).join(", ")}` : ""}); by category ${Object.entries(d.catChanges).map(([c, n]) => `${c} ${n > 0 ? "+" : ""}${n}`).join(", ") || "—"}`);
    R.check(d.removed.length <= 3, d.base, `${d.removed.length} listings disappeared since the last ship (${d.removed.slice(0, 5).join(", ")}…) — if intentional, run: node checks/baseline.js --update`);
    R.check(!d.catsGone.length, d.base, `category fully emptied since the last ship: ${d.catsGone}`);
    R.check(!d.seasonLost.length, d.base, `${d.seasonLost.slice(0, 5).join(", ")} had summer and winter hours and now shows the same hours all year — in winter that says "Open now" at a closed gate; write the seasons: "Apr–Oct: Daily 9:00–18:00 · Closed Nov–Mar" (really the same all year now? node checks/baseline.js --update)`);
    if (d.hoursLost.length) R.check(d.hoursLost.length <= 5, d.base, `${d.hoursLost.length} listings' hours stopped being readable by the Open/Closed badge since the last ship (${d.hoursLost.slice(0, 5).join(", ")}) — a hours.js change probably broke a format`);
    if (d.hoursLost.length && d.hoursLost.length <= 5) R.warn(d.base, `hours no longer readable for: ${d.hoursLost.join(", ")}`);
  }
}

// ---------- shared phone numbers across base pages (emergency/help cards) ----------
const nums = {};
for (const k of keys) { if (!pages[k]) continue; for (const m of pages[k].matchAll(/href="tel:([^"]+)"/g)) { const d = m[1].replace(/\D/g, ""); (nums[d] = nums[d] || new Set()).add(k); } }
for (const [d, s] of Object.entries(nums)) if (s.size > 1 && !cfg.sharedNumbers.includes(d)) R.warn("shared phone", `${d} appears on ${[...s].join(", ")} — fine for national lines, a bug if it's a local number copied from another base`);

process.exit(R.print() ? 0 : 1);
