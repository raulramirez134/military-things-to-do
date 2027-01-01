// Bug hunt over the parts of the site that work without a browser. Run: node checks/fuzz.js   (ONLY="search" SEED=123 to narrow)
// The browser half (random tapping on real pages) is checks/tapping.js.
const vm = require("vm");
const { ROOT, read, loadData, Report } = require("./lib"); const cfg = require("./config"); const { hunt, must } = require("./prop");
const R = new Report("bug hunt");
const keys = Object.keys(cfg.bases), data = Object.fromEntries(keys.map((k) => [k, loadData(cfg.bases[k].data)]));
const pools = Object.fromEntries(keys.map((k) => [k, data[k].places.map((p) => ({ ...p, baseKey: k, catLabel: data[k].catLabels[p.cat] }))]));
const everything = keys.flatMap((k) => pools[k]);
const S = (() => { const c = { localStorage: { getItem: () => null, setItem() {} }, Intl }; vm.createContext(c); vm.runInContext(read("shared.js") + "\n;this.x={CATEGORIES,SEARCH_SYNONYMS,computeMatches,synonymCategoriesFor,telHref,esc,plain,wordsOf,catIcon}", c); return c.x; })();
const H = require("./hours-tests").loadHours(ROOT);

const part = (name) => !process.env.ONLY || new RegExp(process.env.ONLY, "i").test(name); // the fixed (not random) parts, for ONLY=
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], jsDay = (i) => (i + 1) % 7; // our index 0=Mon -> JS 1
const NASTY = ["<b>", "</div>", "\"", "'", "&", "<img src=x onerror=alert(1)>", "\\", "`", "${x}", "%", "\u0000", "🍕", "Käse", "한국", "   ", "\n", "null", "undefined", "{", "]"];
const WORDS = [...new Set(everything.flatMap((p) => S.wordsOf(p.blurb)))].filter((w) => w.length > 2);
const text = (t, max) => { let s = ""; for (let i = 0, n = t.pick(max + 1); i < n; i++) s += (i ? " " : "") + (t.chance(25) ? t.of(NASTY) : t.of(WORDS)); return s; };

(async () => {
  // ---------- opening hours: write down a random timetable, read it back, compare every answer ----------
  await hunt(R, "hours: a timetable is read back exactly as written", { runs: 4000 }, (t) => {
    const dash = t.of(["–", "-"]), clock = (m) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return mm || t.pick(2) === 0 ? `${h}:${String(mm).padStart(2, "0")}` : String(h); };
    const week = Array(7).fill(null), groups = []; let d = 0;
    while (d < 7) {
      const end = Math.min(6, d + t.pick(7 - d)), kind = t.pick(4), days = []; for (let i = d; i <= end; i++) days.push(i);
      if (kind === 3) { days.forEach((i) => (week[i] = "closed")); groups.push(["closed", days]); }
      else if (kind !== 2 || groups.length === 0) { // kind 2 = day not mentioned at all
        const a = 60 * t.int(5, 12) + 15 * t.pick(4), b = a + 60 * t.int(1, 4) + 15 * t.pick(4), split = t.pick(3) === 2, c = b + 60 + 15 * t.pick(4), z = split ? c + 60 * t.int(1, 9) : b + 60 * t.pick(10);
        const r = split ? [[a, b], [c, Math.min(z, 27 * 60)]] : [[a, Math.min(z, 27 * 60)]]; days.forEach((i) => (week[i] = r)); groups.push([r, days]);
      }
      d = end + 1;
    }
    const name = (ds) => (ds.length === 1 ? DAYS[ds[0]] : ds.length === 2 && t.pick(2) ? `${DAYS[ds[0]]} & ${DAYS[ds[1]]}` : ds.length === 7 ? "Daily" : `${DAYS[ds[0]]}${dash}${DAYS[ds[ds.length - 1]]}`);
    const open = groups.filter((g) => g[0] !== "closed"); if (!open.length) return;
    const s = [...open.map(([r, ds]) => `${name(ds)} ${r.map(([a, b]) => clock(a) + dash + clock(b)).join(t.of([" & ", ", "]))}`), ...groups.filter((g) => g[0] === "closed").map(([, ds]) => "Closed " + name(ds))].join(" · ");
    const day = t.pick(7), min = 5 * t.pick(288); t.note("hours", s); t.note("moment", `${DAYS[day]} ${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`);
    const today = week[day], last = week[(day + 6) % 7], late = Array.isArray(last) && last.some(([a, b]) => min + 1440 >= a && min + 1440 < b);
    const want = late ? true : today === null ? null : today === "closed" ? false : today.some(([a, b]) => min >= a && min < b);
    const got = H.getOpenStatus(s, "UTC", { day: jsDay(day), minutes: min, month: 6 });
    const say = (v) => (v === true ? "Open" : v === false ? "Closed" : "no badge"); must(got === want, `the badge says ${say(got)}, the timetable says ${say(want)}`);
  });
  await hunt(R, "hours: strange text never crashes the badge", { runs: 3000 }, (t) => {
    const bits = ["Mon", "–", "-", "Fri", "Daily", "9:00", "17", "24", "·", ",", "&", "Closed", "weekends", "(Apr–Oct)", "24 hours", "/", ":", " ", "holidays", "other days", "(", ")", "25:99", "and", "Office:", "–Sun", "0"];
    let s = ""; for (let i = 0, n = t.pick(14); i < n; i++) s += t.of(bits) + (t.pick(2) ? "" : " "); t.note("hours", s);
    const r = H.getOpenStatus(s, "UTC", { day: t.pick(7), minutes: t.pick(1440), month: t.pick(12) }); must(r === true || r === false || r === null, `answered ${r}`);
    const bad = require("./hours-tests").sanity(H.parseHoursString(s, 6)); must(!bad, `reads it as nonsense: ${bad}`);
  });

  const HD = require("./holidays-tests"), DAY1 = H.dayNumber(2027, 1, 1), SAY = { true: "open", false: "closed", null: "" };
  await hunt(R, "hours: on a holiday no place is called open or closed unless that is sure, on other days the timetable counts", { runs: 6000 }, (t) => {
    const [k, p] = (() => { const x = t.of(everything); return [x.baseKey, x]; })(), region = H.HOLIDAY_REGION[k], date = DAY1 + t.pick(1461), day = new Date(date * 864e5), minutes = 5 * t.pick(288);
    const at = { day: day.getUTCDay(), minutes, month: day.getUTCMonth(), monthDay: day.getUTCDate(), date }, says = H.openState(p, k, "UTC", at), usual = H.getOpenStatus(p.hours, "UTC", at);
    t.note("place", `${p.name} (${k}${p.onBase ? ", on base" : ""}): ${p.hours}`); t.note("moment", `${day.toISOString().slice(0, 10)} ${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`);
    const holidays = [0, 1, 2, 3, 4, 5, 6].flatMap((back) => [H.holidayOn(region, date - back), H.holidayOn("US", date - back)]).filter(Boolean);
    if (!holidays.length) return must(says === SAY[usual], `says "${says}", the timetable says "${SAY[usual]}"`);
    const onDay = (d) => H.getOpenStatus(p.hours, "UTC", { ...at, day: d }), week = [0, 1, 2, 3, 4, 5, 6].map(onDay), here = H.holidayOn(p.onBase ? "US" : region, date), named = /holiday/i.test(p.hours);
    // a bar that opened on an ordinary evening is still open at 1:00 in the morning of the holiday
    const plan = H.parseHoursString(p.hours, at.month, at.monthDay), before = H.holidayOn(p.onBase ? "US" : region, date - 1), stillOpen = !before && ((plan && plan.schedule && plan.schedule[(at.day + 6) % 7]) || []).some((r) => minutes + 1440 >= r[0] && minutes + 1440 < r[1]);
    if (says === "open") { must(named || week.includes(true), "is called open at an hour when it is never open"); must(!here || !["", "eve"].includes(here.kind) || HD.SURE.test(p.hours) || stillOpen, `is called open on ${here && here.name}`); }
    if (says === "closed") must(named || usual === false || !week.includes(true) || onDay(0) !== true, "is called closed although it may be open");
    if (says === "holiday") must(H.holidayOn(region, date) || H.holidayOn("US", date), "talks about a holiday on a normal day");
  });

  // ---------- search: what people type must find the place ----------
  const place = (t) => { const k = t.of(keys), p = t.of(pools[k]); t.note("place", `${p.name} (${k})`); return [k, p]; };
  const finds = (q, k, p) => must(S.computeMatches(q, pools[k]).some((x) => x.id === p.id), `typing "${q}" does not find it`);
  await hunt(R, "search: a place is found by its name, any part of it, in any order", { runs: 3000 }, (t) => {
    const [k, p] = place(t), ws = S.wordsOf(S.plain(p.name)); finds(p.name, k, p); finds(p.name.toUpperCase(), k, p);
    const w = t.of(ws); if (w.length >= 3) { finds(w, k, p); finds(w.slice(0, t.int(3, w.length)), k, p); }
    finds(ws.slice().reverse().join(" "), k, p);
  });
  await hunt(R, "search: one typo in a longer word still finds the place", { runs: 3000 }, (t) => {
    const [k, p] = place(t), ws = S.wordsOf(S.plain(p.name)).filter((w) => /^[a-z]{6,}$/.test(w)); if (!ws.length) return;
    const w = t.of(ws), i = t.int(1, w.length - 2), how = t.pick(3); finds(how === 0 ? w.slice(0, i) + w.slice(i + 1) : how === 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : w.slice(0, i) + "x" + w.slice(i + 1), k, p);
  });
  await hunt(R, "search: \"food\", \"kids\", \"doctor\"… bring up the whole category on every base", { runs: 1500 }, (t) => {
    const w = t.of(Object.keys(S.SEARCH_SYNONYMS)), k = t.of(keys); t.note("typed", w); t.note("base", k);
    const got = new Set(S.computeMatches(w, pools[k]).map((p) => p.id)), miss = pools[k].filter((p) => S.SEARCH_SYNONYMS[w].includes(p.cat) && !got.has(p.id));
    must(!miss.length, () => `${miss.length} places missing, e.g. ${miss[0].name} (${miss[0].cat})`);
  });
  await hunt(R, "search: any text is safe, and no place is listed twice", { runs: 1500 }, (t) => { const q = t.note("typed", text(t, 5)), r = S.computeMatches(q, pools[t.of(keys)]); must(new Set(r.map((p) => p.id)).size === r.length, "a place shows up twice"); });
  if (part("search")) for (const c of Object.keys(S.CATEGORIES)) R.check(Object.values(S.SEARCH_SYNONYMS).some((l) => l.includes(c)), "search", `no everyday word leads to the category "${c}" — add one to SEARCH_SYNONYMS in shared.js`);
  if (part("search")) for (const l of Object.values(S.SEARCH_SYNONYMS)) for (const c of l) R.check(c in S.CATEGORIES, "search", `SEARCH_SYNONYMS points at "${c}", which is not a category`);
  if (part("search")) for (const k of keys) for (const c of new Set(data[k].places.map((p) => p.cat))) R.check(c in S.CATEGORIES, k, `category "${c}" has no icon/colour in shared.js`);

  // ---------- phone links and text ----------
  if (part("phone")) for (const k of keys) for (const p of data[k].places) if (p.phone) { const h = S.telHref(p.phone); R.check(/^tel:\+?\d{3,15}(,\d{1,6})?$/.test(h || ""), k, `the call button of ${p.id} would dial "${h}" (from "${p.phone}")`); }
  await hunt(R, "phone: any way of writing a number gives a link a phone can dial", { runs: 1500 }, (t) => {
    const cc = t.of(["", "+1 ", "+49 ", "+81 "]), sep = t.of([" ", "-", ".", ""]), a = String(t.int(200, 999)), b = String(t.int(200, 999)), c = String(t.int(1000, 9999)), tail = t.of(["", " (DSN 480-1234)", " ext. 54363", " / " + b + "-1111", " (Japan; IP phones 050-3383-5327)"]);
    const s = t.note("phone", `${cc}${t.pick(2) && cc !== "" ? "(" + a + ")" : a}${sep}${b}${sep}${c}${tail}`), h = S.telHref(s); must(/^tel:\+?\d{3,15}(,\d{1,6})?$/.test(h || ""), `the link is "${h}"`);
    must(h.includes(cc.trim() + a + b + c), `the link "${h}" lost part of the number`);
  });
  await hunt(R, "text: whatever a listing says is shown as text, never run as code", { runs: 1500 }, (t) => { const s = t.note("text", text(t, 6)), h = S.esc(s); must(!/[<>"']/.test(h), `still contains a raw < > " or ' : ${h}`); must(h.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&") === s, "the text changed"); });

  // ---------- the worker (reviews, suggestions, feedback, admin, rates, pre-filled pages) ----------
  const { loadWorker, makeEnv } = require("./site-server"), W = await loadWorker();
  const SITE = cfg.siteUrl, realFetch = globalThis.fetch; let web = async () => new Response("", { status: 500 }); globalThis.fetch = (...a) => web(...a);
  const quiet = console.log; const call = async (env, p, init) => { console.log = () => {}; try { return await W.fetch(new Request(SITE + p, init), env, { waitUntil() {} }); } finally { console.log = quiet; } };
  const json = (o, extra = {}) => ({ method: "POST", headers: { "Content-Type": "application/json", ...extra }, body: JSON.stringify(o) });
  const workerSrc = read("_worker.js"), routes = [...new Set([...workerSrc.matchAll(/["'`](\/api\/[a-z/-]+)/g)].map((m) => m[1]))];

  await hunt(R, "worker: no request can crash it", { runs: 1500 }, async (t) => {
    const env = makeEnv(), p = t.of([...routes, "/listing", "/ramstein", "/api/", "/api/nope", "/api/photo/x", "/api/photo/%", "/api/photo/%E0%A4%A"]), method = t.of(["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"]);
    const q = t.some(["id", "base", "source", "key", "placeId"], 3).map((n) => `${n}=${encodeURIComponent(text(t, 2))}`).join("&"); const init = { method, headers: { "Content-Type": t.of(["application/json", "text/plain", "multipart/form-data"]) } };
    if (!["GET", "OPTIONS"].includes(method)) init.body = t.of(["", "{}", "[]", "null", "{", JSON.stringify({ base: text(t, 1), name: text(t, 2), message: text(t, 3), id: t.of([null, 5, {}, "x"]), adminKey: t.of([null, "", {}, "wrong"]) })]);
    t.note("request", `${method} ${p}?${q} ${init.body || ""}`); const r = await call(env, p + (q ? "?" + q : ""), init); must(r.status !== 500, `answered with a server error (${r.status})`);
    if (p.startsWith("/api/") && method !== "OPTIONS" && r.status !== 200 && !p.includes("photo")) { let j = null; try { j = await r.json(); } catch { /* checked below */ } must(j && typeof j.error === "string" && j.error, `error answer (${r.status}) without a readable message`); }
  });
  await hunt(R, "reviews: what someone writes is saved and shown exactly", { runs: 1500 }, async (t) => {
    const env = makeEnv(), body = t.note("review", text(t, 12)), name = text(t, 2), rating = t.int(1, 5), f = new FormData(); f.set("id", "macaroni-grill"); f.set("name", name); f.set("text", body); f.set("rating", String(rating));
    const r = await call(env, "/api/reviews", { method: "POST", body: f }), j = await r.json(); if (!body.trim()) return must(r.status === 400, "an empty review was accepted");
    must(r.status === 200, `an honest review was refused: ${j.error}`); const g = await (await call(env, "/api/reviews?id=macaroni-grill")).json(), first = (g.reviews || g)[0];
    must(first && first.text === body.replace(/\r?\n/g, "\r\n").slice(0, 1000) || first.text === body.slice(0, 1000), () => `saved as ${JSON.stringify(first && first.text)}`); must(first.rating === rating, "the star rating changed");
  });
  // every word this site itself uses must be allowed in a review ("spicy" and "grape" used to be refused)
  if (part("reviews")) { const src = workerSrc.slice(workerSrc.indexOf("const BLOCKED_WORDS"), workerSrc.indexOf("function corsHeaders")), blocked = new Function(src + ";return containsBlockedWords")(); // eslint-disable-line no-new-func
    for (const p of everything) for (const x of [p.name, p.blurb, p.addr]) if (blocked(x)) R.fail("reviews", `the language filter would refuse our own text: "${x.slice(0, 80)}"`); else R.ok();
    for (const w of ["spicy", "grape", "scraped", "suspicious", "therapeutic", "hospice", "skyscraper", "drapes", "retardant", "shiitake", "shitake", "Scunthorpe", "conspicuous", "bass", "assistant", "cocktail"]) R.check(!blocked(`The ${w} was great`), "reviews", `the ordinary word "${w}" is refused as offensive`);
    for (const w of ["shit", "shitty", "fucking", "bullshit", "asshole", "bitch"]) R.check(blocked(`what a ${w} place`), "reviews", `"${w}" gets past the language filter`); }
  await hunt(R, "forms: a suggestion or message reaches the admin page exactly as typed", { runs: 800 }, async (t) => {
    const env = makeEnv(); env["DISCORD" + "_WEBHOOK_URL"] = "https://hook.test/x"; let note = null; web = async (u, o) => { if (String(u).includes("hook.test")) note = JSON.parse(o.body); return new Response("{}"); };
    const isTip = t.pick(2) === 0, k = t.of(keys), main = text(t, 8), extra = text(t, 4); t.note(isTip ? "suggestion" : "message", main); if (!main.trim()) return;
    const r = await call(env, isTip ? "/api/suggestions" : "/api/feedback", json(isTip ? { base: k, name: main, details: extra } : { base: k, type: "General feedback", message: main, listingName: extra })), j = await r.json(); must(r.status === 200, `refused: ${j.error}`);
    const stored = JSON.parse(env.kv.get(isTip ? "suggestions" : "feedback"))[0]; must((isTip ? stored.name : stored.message) === main.slice(0, isTip ? 500 : 1000) && stored.base === k, () => `saved as ${JSON.stringify(stored).slice(0, 200)}`);
    must(note && note.content.length <= 2000 && note.allowed_mentions && note.allowed_mentions.parse.length === 0, "the notice to the owner is missing, too long, or lets a visitor ping people (@everyone)");
  });
  await hunt(R, "admin: only the right key opens or changes anything", { runs: 800 }, async (t) => {
    const env = makeEnv(); env.kv.set("feedback", JSON.stringify([{ id: "a", message: "private", handled: false }])); env.kv.set("suggestions", JSON.stringify([{ id: "a", name: "private", handled: false }])); env.kv.set("reviews:x", JSON.stringify([{ name: "n", text: "private-ok", rating: 5, date: "d", removed: false }]));
    const before = JSON.stringify([...env.kv]), key = t.of(["", "right-key-12", "right-key-1234", "RIGHT-KEY-123", " right-key-123", "null", "undefined", text(t, 2)]); if (key === env.ADMIN_KEY) return;
    const p = t.of(routes.filter((r) => /export|suggest|feedback|review/.test(r))), method = t.of(["GET", "DELETE", "PATCH", "PUT"]); t.note("try", `${method} ${p} with key ${JSON.stringify(key)}`);
    const init = { method, headers: { "Content-Type": "application/json", "X-Admin-Key": encodeURIComponent(key), Authorization: "Bearer " + encodeURIComponent(key) } }; if (method !== "GET") init.body = JSON.stringify({ adminKey: key, id: "x", index: 0, date: "d", key });
    const r = await call(env, `${p}?adminKey=${encodeURIComponent(key)}&key=${encodeURIComponent(key)}`, init), body = await r.text(); must(!body.includes("\"private\""), "private messages were shown"); must(JSON.stringify([...env.kv]) === before, "data was changed");
  });
  await hunt(R, "rates: the bank's yen/won rate is read correctly however the page writes it", { runs: 800 }, async (t) => {
    const won = t.pick(2) === 1, rate = won ? t.int(900, 1700) : t.int(90, 190), back = rate + t.int(1, 80), sym = t.of(won ? ["₩", "&#8361;", "&#x20A9;", "₩ "] : ["¥", "&yen;", "&#165;", "&#xA5; "]), fmt = (n) => (t.pick(2) ? n.toLocaleString("en-US") : String(n)), d = t.int(1, 28);
    const html = `<html><div id="dollar_buys"><p>$1 buys</p><span>${sym}${fmt(rate)}</span></div><div id="dollar_equivalent"><b>x</b><span> ${sym}${fmt(back)} </span></div><p><span id="date_effective">Effective:</span> 11/${d}/2026</p></html>`; t.note("page", html);
    web = async () => new Response(html); const r = await call(makeEnv(), "/api/rates?source=" + (won ? "won" : "yen")), j = await r.json(); must(r.status === 200, `no rate shown: ${j.error} ${j.reason || ""}`); must(j.rates[0].rate === rate && j.rates[0].reconversion === back, () => `shows ${j.rates[0].rate} / ${j.rates[0].reconversion}, the bank says ${rate} / ${back}`);
  });
  globalThis.fetch = realFetch;
  // every listing page and every pre-filled base page, all of them
  if (part("pages")) { const env = makeEnv(); const vis = (h) => h.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/g, "");
    for (const k of keys) {
      for (const p of data[k].places) { const r = await call(env, `/listing?base=${k}&id=${p.id}`), h = vis(await r.text()); R.check(r.status === 200 && h.includes(S.esc(p.name).replace(/&#39;/g, "'")) | h.includes(S.esc(p.name)), k, `the listing page of ${p.id} (${r.status}) does not show its name`); R.check(!/>\s*(undefined|null|NaN|\[object Object\])\s*</.test(h), k, `the listing page of ${p.id} shows "undefined"/"null" to visitors`); }
      const h = vis(await (await call(env, "/" + cfg.bases[k].page.replace(".html", ""))).text()); R.check(!/>\s*(undefined|null|NaN|\[object Object\])\s*</.test(h), k, "the pre-filled base page shows \"undefined\"/\"null\"");
    } }
  process.exit(R.print() ? 0 : 1);
})().catch((e) => { console.error("bug hunt crashed:", e); process.exit(2); });
