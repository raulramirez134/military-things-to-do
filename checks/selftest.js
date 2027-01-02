// Proves that the checks work: puts a known mistake into a copy of the site, and the named check must refuse it. Two lists:
//   M (below)            one mistake per rule of the check suite
//   checks/mistakes.js   every mistake that really happened, with the rule that now refuses it
// If one is NOT caught, that rule has silently stopped working. Run: node checks/selftest.js     ONLY="Q4|menu" runs some, DRY=1 only
// tries whether each mistake can still be put in (after moving code around).
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const ROOT = path.resolve(__dirname, ".."), MISTAKES = require("./mistakes");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mtd-selftest-")), before = new Map();
const copy = () => cp.execSync(`tar -C "${ROOT}" --exclude=.git --exclude=node_modules --exclude=.wrangler -cf - . | tar -C "${tmp}" -xf -`);
const at = (f) => path.join(tmp, f), keep = (f) => { if (!before.has(f)) before.set(f, fs.existsSync(at(f)) ? fs.readFileSync(at(f)) : null); };
const put = (f, content) => { keep(f); fs.writeFileSync(at(f), content); };
const drop = (f) => { keep(f); fs.unlinkSync(at(f)); };
const text = (f) => fs.readFileSync(at(f), "utf8");
const edit = (f, fn) => { const s = text(f), t = fn(s); if (t === s) throw new Error("this change did nothing to " + f); put(f, t); };
const undoAll = () => { for (const [f, c] of before) c === null ? fs.rmSync(at(f), { force: true }) : fs.writeFileSync(at(f), c); before.clear(); };
const M = [
  ["duplicate listing id", "static", () => edit("data-norfolk.js", (s) => { const ids = [...s.matchAll(/^  \{ id:"([^"]+)"/gm)]; return s.replace(`id:"${ids[5][1]}"`, `id:"${ids[1][1]}"`); }), /duplicate id/],
  ["dist stored in miles", "static", () => edit("data-fortbragg.js", (s) => s.replace(/dist:[0-9.]+/, "dist:0.01")), /dist .* but pin is/],
  ["wrong data script", "static", () => edit("humphreys.html", (s) => s.replace('src="data-humphreys.js"', 'src="data.js"')), /loads data scripts/],
  ["wrong timezone", "static", () => edit("humphreys.html", (s) => s.replace('"Asia/Seoul"', '"Europe/Berlin"')), /BASE\.tz is/],
  ["category without a place for its cards", "static", () => edit("yokota.html", (s) => s.replace('<div class="grid" data-group="legal" id="grid-legal"></div>', "")), /cards would never render/],
  ["category missing from groups", "static", () => edit("yokota.html", (s) => s.replace(', "legal"],', "],")), /BASE\.groups/],
  ["3 listings on one pin", "static", () => edit("data-yokota.js", (s) => { let n = 0; return s.replace(/lat:[\d.]+, lng:[\d.]+/g, (m) => (n++ < 3 ? "lat:35.74, lng:139.34" : m)); }), /share the exact pin/],
  ["base switcher entry removed", "static", () => edit("ramstein.html", (s) => s.replace(/<a class="opt" href="\/norfolk">[^\n]*\n/, "")), /base switcher links/],
  ["stats text stale", "static", () => edit("yokota.html", (s) => s.replace(/<b>\d+<\/b> locations/, "<b>81</b> locations")), /stats say 81/],
  ["closed business listed", "static", () => edit("data-fortbragg.js", (s) => s.replace(/name:"[^"]+"/, 'name:"Bahama Breeze"')), /must not be listed/],
  ["internal link uses .html", "static", () => edit("about.html", (s) => s.replace('href="/suggest"', 'href="suggest.html"')), /internal link/],
  ["breadcrumb data removed from a guide", "static", () => edit("guide-yokota.html", (s) => s.replace(/<script type="application\/ld\+json">[^\n]*BreadcrumbList[^\n]*<\/script>\n/, "")), /BreadcrumbList/],
  ["search page indexable again", "static", () => edit("search.html", (s) => s.replace('<meta name="robots" content="noindex, follow">', "")), /noindex/],
  ["base missing from worker", "static", () => edit("_worker.js", (s) => s.replace(/\n  campbell: \{[^\n]*/, "")), /LISTING_BASE_CONFIG\.campbell missing/],
  ["banned tattoo category (Humphreys)", "static", () => edit("data-humphreys.js", (s) => s.replace(/cat:"services"/, 'cat:"tattoo"')), /banned for humphreys/],
  ["canonical with .html", "static", () => edit("about.html", (s) => s.replace(/(rel="canonical" href="[^"]+?)"/, '$1.html"')), /clean URL/],
  ["JS runtime error on page", "browser:ramstein", () => edit("ramstein.html", (s) => s.replace("const BASE = {", "undefinedFunctionCall();\nconst BASE = {")), /page errors/],
  ["card links lose base=", "browser:fortbragg", () => edit("base.js", (s) => s.replace('class="card-name" href="/listing?base=${CURRENT_BASE_KEY}&id=', 'class="card-name" href="/listing?id=')), /lack base=/],
  ["secret committed (Discord webhook)", "static", () => edit("about.html", (s) => s.replace("</body>", "<!-- " + "https://discord.com/api/" + "webhooks/123456789012345678/" + "abcdefghijklmnopqrstuvwxyz0123456789 -->\n</body>")), /Discord webhook/],
  ["private key committed", "static", () => edit("privacy.html", (s) => s.replace("</body>", "<!-- -----BEGIN RSA PRIV" + "ATE KEY----- -->\n</body>")), /private key/],
  ["same blurb pasted on two listings", "static", () => edit("data-norfolk.js", (s) => { const bl = [...s.matchAll(/blurb:("(?:[^"\\]|\\.)*")/g)]; return s.replace(bl[4][0], "blurb:" + bl[3][1]); }), /identical blurb/],
  ["5 listings deleted by accident", "static", () => edit("data-yokota.js", (s) => { let n = 0; return s.split("\n").filter((l) => !(l.startsWith("  { id:") && n++ < 5)).join("\n"); }), /disappeared since the last ship/],
  ["ad put back into a pop-up", "static", () => edit("norfolk.html", (s) => s.replace('<div class="ad-overlay hidden" id="welcomeOverlay">', '<div class="ad-overlay hidden" id="welcomeOverlay"><ins class="adsbygoogle" data-ad-slot="1"></ins>')), /AdSense unit sits inside a pop-up/],
  ["All view no longer capped", "browser:humphreys", () => edit("base.js", (s) => s.replace("const CAP_PER_SECTION = 6;", "const CAP_PER_SECTION = 999;")), /sections over 6|Show-all/],
  ["worker stops pre-filling base pages", "worker", () => edit("_worker.js", (s) => s.replace("if (!places.length) return passthrough;", "return passthrough;")), /pre-fill every card/],
  ["Google ratings back in the markup", "worker", () => edit("_worker.js", (s) => s.replace("if (place.phone) ld.telephone = place.phone;", "if (place.phone) ld.telephone = place.phone; ld.aggregateRating = { ratingValue: 4 };")), /aggregateRating in the markup/],
  ["listing page loses its no-JS content", "worker", () => edit("_worker.js", (s) => s.replace("html = html.replace('<div class=\"main-col\" id=\"mainContent\"></div>', main);", "")), /description is not in the raw HTML/],
  ["timezone off by an hour", "browser:ramstein", () => edit("hours.js", (s) => s.replace("minutes: hour * 60 + minute, month", "minutes: hour * 60 + minute + 60, month")), /clock check|should be/],
  ["Open/Closed logic inverted", "browser:fortbragg", () => edit("hours.js", (s) => s.replace("if (t >= hs && t < he) return true;", "if (t >= hs && t < he) return false;")), /should be (Open|Closed)/],
  ["motion layer not loaded", "static", () => edit("norfolk.html", (s) => s.replace('<script src="/motion.js"></script>', "")), /lenis\.min\.js.*motion\.js/],
  ["cards never reveal", "browser:yokota", () => edit("motion.js", (s) => s.replace('el.classList.remove("mtd-pending");', "")), /stayed invisible/],
  ["hours parser unit regression", "static", () => edit("hours.js", (s) => s.replace('if (part === "weekends" || part === "weekend")', 'if (false)')), /unit tests fail/],
  ["hours parser drops a format for many listings", "static", () => edit("hours.js", (s) => s.replace("spec.split(/\\s*(?:,|&|\\band\\b)\\s*/)", "spec.split(/\\s*,\\s*/)")), /stopped being readable|unit tests fail/],
  ["old inline hours parser pasted back", "static", () => edit("norfolk.html", (s) => s.replace("</body>", "<script>\nfunction parseHoursString(x){ return null; }\n</script>\n</body>")), /defines its own parseHoursString/],
  ["place on base not marked", "static", () => edit("data-stuttgart.js", (s) => s.replace("dist:0.00, onBase:true,", "dist:0.00,")), /looks like it is on base/],
  ["base without holidays", "static", () => edit("hours.js", (s) => s.replace('yokota: "JP", ', "")), /no holidays are known for this base/],
  ["Epiphany forgotten in Stuttgart", "static", () => edit("hours.js", (s) => s.replace('if (state === "BW") on(1, 6, "Epiphany");', "")), /DE-BW 2027: missing 01-06/],
  ["page decides open or closed without the holidays", "static", () => edit("search.html", (s) => s.replace("openState(p, p.baseKey, BASE_TIME_ZONES[p.baseKey])", 'getOpenStatus(p.hours, BASE_TIME_ZONES[p.baseKey]) ? "open" : ""')), /doesn't know holidays/],
  ["holiday line missing on the page", "tapping:stuttgart", () => edit("base.js", (s) => s.replace("if(HOLIDAY_TEXT){", "if(false){")), /the line about holidays says/],
  ["holiday badge hard to read", "tapping:readable:/yokota", () => edit("base.css", (s) => s.replace("color:#6b4a10", "color:#c08a34")), /contrast/],
  ["listing page doesn't say why", "tapping:listing", () => edit("listing.html", (s) => s.replace('const holidayWhy = holidayReason(place, baseKey, cfg.timeZone);', 'const holidayWhy = "";')), /next to the hours it says/],
  ["open after closing time on a holiday", "fuzz:holiday", () => edit("hours.js", (s) => s.replace("return [...Object.values(schedule), []];", "return [usual];")), /is called open on/],
  ["page forgets to load hours.js", "static", () => edit("search.html", (s) => s.replace('<script src="/hours.js"></script>', "")), /must load/],
  // ---- base-quality checks (checks/check-quality.js) ----
  ["Q01 share image is not a 1200x630 JPEG", "quality", () => put("og/yokota.jpg", "not a jpeg"), /Q01/],
  ["Q02 page points at another base's share image", "quality", () => edit("humphreys.html", (s) => s.replace("og/humphreys.jpg", "og/yokota.jpg")), /Q02/],
  ["Q03 base missing from run_worker_first", "quality", () => edit("wrangler.jsonc", (s) => s.replace(', "/campbell"', "")), /Q03/],
  ["Q04 base missing from llms.txt", "quality", () => edit("llms.txt", (s) => s.replace("militarythingstodo.com/campbell)", "militarythingstodo.com/campbel)")), /Q04/],
  ["Q05 worker config has the wrong unit", "quality", () => edit("_worker.js", (s) => s.replace('unit: "mi", dataFile: "data-campbell.js"', 'unit: "km", dataFile: "data-campbell.js"')), /Q05/],
  ["Q06 robots.txt loses the sitemap line", "quality", () => edit("robots.txt", (s) => s.replace(/^Sitemap:.*$/im, "")), /Q06/],
  ["Q07 meta description far too short", "quality", () => edit("norfolk.html", (s) => s.replace(/(<meta name="description" content=")[^"]*"/, '$1Norfolk."')), /Q07/],
  ["Q08 second h1 on a guide", "quality", () => edit("guide-yokota.html", (s) => s.replace("</body>", "<h1>Another title</h1></body>")), /Q08/],
  ["Q09 guide loses lang attribute", "quality", () => edit("guide-norfolk.html", (s) => s.replace('<html lang="en">', "<html>")), /Q09/],
  ["Q10 http:// link on a page", "quality", () => edit("about.html", (s) => s.replace("</body>", '<a href="http://example.com/x">x</a></body>')), /Q10/],
  ["Q11 new-tab link without noopener", "quality", () => edit("privacy.html", (s) => s.replace("</body>", '<a href="https://example.com" target="_blank">x</a></body>')), /Q11/],
  ["Q12 image without alt", "quality", () => edit("about.html", (s) => s.replace("</body>", '<img src="/og/home.jpg"></body>')), /Q12/],
  ["Q13 guide mentions another base's hospital", "quality", () => edit("guide-yokota.html", (s) => s.replace("</body>", "<p>Go to Womack Army Medical Center.</p></body>")), /Q13/],
  ["Q14 base page far too heavy", "quality", () => edit("ramstein.html", (s) => s.replace("</body>", "<!-- " + "x".repeat(520 * 1024) + " --></body>")), /Q14/],
  ["Q16 money section has the wrong currency feed", "quality", () => edit("humphreys.html", (s) => s.replace('data-rates="won"', 'data-rates="yen"')), /Q16/],
  ["Q17 listing id with capitals", "quality", () => edit("data-norfolk.js", (s) => s.replace(/id:"([a-z])/, (m, c) => `id:"${c.toUpperCase()}`)), /Q17/],
  ["Q18 broken umlaut (mojibake) in a blurb", "quality", () => edit("data.js", (s) => s.replace(/blurb:"/, 'blurb:"KÃ¤se ')), /Q18/],
  ["Q20 ALL CAPS listing name", "quality", () => edit("data-norfolk.js", (s) => s.replace(/name:"[^"]+"/, 'name:"NORFOLK MARKET PLACE"')), /Q20/],
  ["Q22 phone made of words", "quality", () => edit("data-campbell.js", (s) => s.replace(/phone:"[^"]+"/, 'phone:"call us now"')), /Q22/],
  ["Q25 essential category (banking) missing", "quality", () => edit("data-campbell.js", (s) => s.replace(/cat:"banking"/g, 'cat:"services"')), /Q25/],
  ["Q30 category left with no listings (Stuttgart)", "quality", () => edit("data-stuttgart.js", (s) => s.replace(/cat:"tailor"/g, 'cat:"services"')), /Q30/],
  ["Q31 vague hours on a Stuttgart listing", "quality", () => edit("data-stuttgart.js", (s) => s.replace(/(id:"kelley-auto-skills"[^\n]*?hours:)"[^"]*"/, '$1"Hours posted at the shop"')), /Q31/],
  ["Q93 hours shown long after their last day", "quality", () => edit("checks/lists.js", (s) => s.replace('"parthenon-nashville": ["2027-03-12"', '"parthenon-nashville": ["2026-03-12"')), /Q93 look again[\s\S]*parthenon-nashville/],
  ["Q94 new hours that nobody looked up", "quality", () => edit("data.js", (s) => s.replace(/(id:"maxi-gastro",[^\n]*?hours:")[^"]*"/, '$1Daily 9:00–21:00"')), /Q94 hours without a lookup[\s\S]*maxi-gastro/],
  ["Q96 a pin moved without looking at the map", "quality", () => edit("data-campbell.js", (s) => s.replace(/lat:(\d+\.\d)\d/, "lat:$19")), /Q96 pin without a lookup[\s\S]*moved pin/],
  ["Q27 listing with no hours text", "quality", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:""')), /Q27/],
  ["Q28 events section loses its dates", "quality", () => edit("yokota.html", (s) => s.replace(/Typical dates/g, "Dates")), /Q28/],
  ["Q29 sitemap date in the future", "quality", () => edit("sitemap.xml", (s) => s.replace(/<lastmod>[^<]+/, "<lastmod>2099-01-01")), /Q29/],
  // ---- extended rules Q33–Q87 (kind "quality-warn" = a warning rule: the output must name it, the exit code may stay 0) ----
  ["Q33 TODO left in a blurb", "quality", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"TODO ')), /Q33/],
  ["Q34 web address in a blurb", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"See https://example.com ')), /Q34/],
  ["Q35 shouting blurb", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"AMAZINGLYGOOD ')), /Q35/],
  ["Q36 double exclamation", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"Wow!! ')), /Q36/],
  ["Q37 advertising superlative", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"A world-class spot. ')), /Q37/],
  ["Q38 time-sensitive wording", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"Grand opening this year. ')), /Q38/],
  ["Q39 blurb mentions a future year", "quality", () => edit("data-yokota.js", (s) => s.replace(/blurb:"/, 'blurb:"Opens in 2099. ')), /Q39/],
  ["Q40 hours say Closed forever", "quality", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:"Closed"')), /Q40/],
  ["Q41 hours end with a separator", "quality", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:"Daily 9:00–17:00 ·"')), /Q41/],
  ["Q42 impossible clock time", "quality", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:"Daily 9:00–25:00"')), /Q42/],
  ["Q43 zero-length hours", "quality", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:"Daily 9:00–9:00"')), /Q43/],
  ["Q44 non-standard day abbreviation", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:"Tues–Thurs 9:00–17:00"')), /Q44/],
  ["Q45 hyphen between times", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/hours:"[^"]+"/, 'hours:"Daily 9:00-17:00"')), /Q45/],
  ["Q46 address ends with a comma", "quality", () => edit("data-yokota.js", (s) => s.replace(/addr:"([^"]+)"/, 'addr:"$1,"')), /Q46/],
  ["Q47 address repeats the name", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/name:("[^"]+"), cat:("[^"]+"), dist:([\d.]+), lat:([\d.]+), lng:([\d.]+), addr:"[^"]+"/, 'name:$1, cat:$2, dist:$3, lat:$4, lng:$5, addr:$1')), /Q47/],
  ["Q48 name ends with a dash", "quality", () => edit("data-yokota.js", (s) => s.replace(/name:"([^"]+)"/, 'name:"$1 -"')), /Q48/],
  ["Q49 same name twice in a base", "quality-warn", () => edit("data-yokota.js", (s) => { const ns = [...s.matchAll(/name:("[^"]+")/g)]; return s.replace(ns[3][0], "name:" + ns[2][1]); }), /Q49/],
  ["Q50 rating of 7", "quality", () => edit("data-yokota.js", (s) => s.replace(/rating:null/, "rating:7")), /Q50/],
  ["Q51 rating with no reviews", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/rating:null, reviewCount:0/, "rating:4.5, reviewCount:0")), /Q51/],
  ["Q52 two categories share a label", "quality", () => edit("data-yokota.js", (s) => s.replace('fitness:"Fitness"', 'fitness:"Health"')), /Q52/],
  ["Q53 listing uses an undeclared category", "quality", () => edit("data-yokota.js", (s) => s.replace(/cat:"restaurant"/, 'cat:"zzz"')), /Q53/],
  ["Q54 on-base listing loses its pin note", "quality-warn", () => edit("data-wiesbaden.js", (s) => s.replace(/(id:"shawingz-hainerberg"[^\n]*?) \(Pin marks the installation area, not the exact building\.\)/, "$1")), /Q54/],
  ["Q55 listing id carries another base's key", "quality", () => edit("data-yokota.js", (s) => s.replace('id:"fussa-express"', 'id:"fussa-ramstein-express"')), /Q55/],
  ["Q60 latitude out of range", "quality", () => edit("data-yokota.js", (s) => s.replace(/lat:[\d.]+/, "lat:999")), /Q60/],
  ["Q61 negative distance", "quality", () => edit("data-yokota.js", (s) => s.replace(/dist:[\d.]+/, "dist:-1")), /Q61/],
  ["Q62 misspelled field (silently ignored)", "quality-warn", () => edit("data-yokota.js", (s) => s.replace(/, hours:/, ", hourz:")), /Q62/],
  ["Q63 Pendleton area typo", "quality", () => edit("data-camppendleton.js", (s) => s.replace(/area:"north"/, 'area:"nroth"')), /Q63/],
  ["Q64 data file with Windows line endings", "quality", () => edit("data-yokota.js", (s) => s.replace("\n", "\r\n")), /Q64/],
  ["Q65 page loses its canonical", "quality", () => edit("about.html", (s) => s.replace(/<link rel="canonical"[^>]*>\n/, "")), /Q65/],
  ["Q66 og:url differs from canonical", "quality", () => edit("about.html", (s) => s.replace('og:url" content="https://militarythingstodo.com/about"', 'og:url" content="https://militarythingstodo.com/abut"')), /Q66/],
  ["Q67 broken JSON-LD", "quality", () => edit("guide-yokota.html", (s) => s.replace(/(<script type="application\/ld\+json">)\s*\{/, "$1 {,")), /Q67/],
  ["Q68 duplicate element id", "quality", () => edit("privacy.html", (s) => s.replace("</body>", '<div id="dupx"></div><div id="dupx"></div></body>')), /Q68/],
  ["Q69 link to a missing section", "quality", () => edit("privacy.html", (s) => s.replace("</body>", '<a href="#nowhere">x</a></body>')), /Q69/],
  ["Q70 page loses its charset", "quality", () => edit("about.html", (s) => s.replace(/<meta charset="UTF-8" \/>\n/, "")), /Q70/],
  ["Q71 console.log left in a page", "quality", () => edit("about.html", (s) => s.replace("</body>", "<script>console.log(1)</script></body>")), /Q71/],
  ["Q72 TODO text on a page", "quality", () => edit("about.html", (s) => s.replace("</body>", "<p>TODO write this</p></body>")), /Q72/],
  ["Q73 link to localhost", "quality", () => edit("about.html", (s) => s.replace("</body>", '<a href="https://localhost:8787/x">x</a></body>')), /Q73/],
  ["Q74 page loses its favicon", "quality", () => edit("privacy.html", (s) => s.replace(/<link rel="icon"[^>]*>\n/g, "")), /Q74/],
  ["Q75 script that does not exist", "quality", () => edit("privacy.html", (s) => s.replace("</body>", '<script src="/nope.js"></script></body>')), /Q75/],
  ["Q76 link to a page that does not exist", "quality", () => edit("privacy.html", (s) => s.replace("</body>", '<a href="/nonexistent-page">x</a></body>')), /Q76/],
  ["Q77 h3 above the h1", "quality", () => edit("privacy.html", (s) => s.replace(/<body[^>]*>/, (m) => m + "<h3>x</h3>")), /Q77/],
  ["Q78 empty button", "quality", () => edit("privacy.html", (s) => s.replace("</body>", "<button></button></body>")), /Q78/],
  ["Q79 empty alt on a content image", "quality-warn", () => edit("privacy.html", (s) => s.replace("</body>", '<img src="/og/home.jpg" alt=""></body>')), /Q79/],
  ["Q80 admin page becomes indexable", "quality", () => edit("admin.html", (s) => s.replace('<meta name="robots" content="noindex, nofollow">', "")), /Q80/],
  ["Q81 two pages share a title", "quality", () => edit("terms.html", (s) => { const t = text("privacy.html").match(/<title>([^<]*)<\/title>/)[1]; return s.replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`); }), /Q81/],
  ["Q82 two pages share a description", "quality", () => edit("terms.html", (s) => { const d = text("privacy.html").match(/<meta name="description" content="([^"]*)"/)[1]; return s.replace(/(<meta name="description" content=")[^"]*"/, `$1${d}"`); }), /Q82/],
  ["Q83 duplicate sitemap URL", "quality", () => edit("sitemap.xml", (s) => s.replace(/(  <url><loc>https:\/\/militarythingstodo\.com\/about<\/loc>[^\n]*\n)/, "$1$1")), /Q83/],
  ["Q84 sitemap lists a listing that does not exist", "quality", () => edit("sitemap.xml", (s) => s.replace("</urlset>", "  <url><loc>https://militarythingstodo.com/listing?base=yokota&amp;id=ghost-place</loc></url>\n</urlset>")), /Q84/],
  ["Q85 wrangler.jsonc broken", "quality", () => edit("wrangler.jsonc", (s) => "{ not json " + s), /Q85/],
  ["Q86 manifest icon missing", "quality", () => edit("manifest.json", (s) => s.replace("/icon-192.png", "/icon-missing.png")), /Q86/],
  ["Q87 syntax error in a shipped script", "quality", () => edit("money.js", (s) => s + "\n}}}\n"), /Q87/],
  // ---- one shared copy, declarations, the code check, the list of mistakes, the memory of suite.js ----
  ["page loses its BASE block", "static", () => edit("yokota.html", (s) => s.replace("const BASE = {", "const BASIS = {")), /no readable `const BASE/],
  ["scripts in the wrong order", "static", () => edit("norfolk.html", (s) => s.replace('<script src="/shared.js"></script>\n', "").replace("</body>", '<script src="/shared.js"></script>\n</body>')), /in this order/],
  ["base page gets styles of its own", "static", () => edit("campbell.html", (s) => s.replace("</head>", "<style>.card{color:red}</style>\n</head>")), /own <style> block/],
  ["function copied out of shared.js", "static", () => edit("search.html", (s) => s.replace("const RESULTS_STEP = 60;", "function esc(t){ return t; }\nconst RESULTS_STEP = 60;")), /use the shared one/],
  ["page touches the browser storage directly", "static", () => edit("search.html", (s) => s.replace("const RESULTS_STEP = 60;", 'localStorage.setItem("x", "1");\nconst RESULTS_STEP = 60;')), /readStore/],
  ["guide keeps its ticks under another base's name", "static", () => edit("guide-norfolk.html", (s) => s.replace('data-base="norfolk"', 'data-base="yokota"')), /data-base="norfolk"/],
  ["typo in a name", "code", () => edit("base.js", (s) => s.replace("  renderCards();\n} catch", "  renderCard();\n} catch")), /'renderCard' is not defined/],
  ["script asks for an element that is gone", "code", () => edit("yokota.html", (s) => s.replace('id="legendAllBtn"', 'id="legendAll"')), /#legendAllBtn, which does not exist/],
  ["syntax error in the shared code", "code", () => edit("shared.js", (s) => s + "\nfunction (\n"), /syntax error/],
  ["server code uses an unknown name", "code", () => edit("_worker.js", (s) => s.replace("return jsonResponse({ feedback: items }, 200, request);", "return jsonRespons({ feedback: items }, 200, request);")), /jsonRespons/],
  ["page starts talking to a new server", "needs", () => edit("base.js", (s) => s.replace("function drawMap(){", 'function drawMap(){\n  fetch("https://api.example-weather.com/now");')), /api\.example-weather\.com/],
  ["page asks for notifications", "needs", () => edit("base.js", (s) => s + '\nif("Notification" in window) Notification.requestPermission();\n'), /notifications/],
  ["page calls an address the server doesn't have", "needs", () => edit("money.js", (s) => s.replace("/api/gas", "/api/petrol")), /server has nothing there/],
  ["server stores something nobody wrote down", "needs", () => edit("_worker.js", (s) => s.replace('  await env.REVIEWS_KV.put("feedback", JSON.stringify(items));', '  await env.REVIEWS_KV.put("feedback", JSON.stringify(items));\n  await env.REVIEWS_KV.put(`visitors:${id}`, "1");')), /visitors:\*/],
  ["server needs a setting nobody wrote down", "needs", () => edit("_worker.js", (s) => s.replace("if (!env.DISCORD_WEBHOOK_URL) return;", "if (!env.DISCORD_WEBHOOK_URL || !env.MAIL_KEY) return;")), /MAIL_KEY/],
  ["someone else's code edited by hand", "needs", () => edit("lenis.min.js", (s) => s + "\n;1\n"), /is not the 1\.3\.17 we checked/],
  ["permission on the list that nothing uses any more", "needs", () => edit("listing.html", (s) => s.replace(/navigator\.share/g, "navigator.shareless")), /no longer touches "share sheet"/],
  ["mistake written down without a proof", "mistakes", () => edit("checks/mistakes.js", (s) => s.replace('drop("ads.txt") },', 'drop("ads.txt") },\n  { id: "no-proof-here", date: "2026-12-31", found: "test entry", what: "Something.", why: "Something.", rule: "Something.", check: "static" },')), /has no proof/],
  ["a visitor can ping people through the feedback form", "fuzz:forms", () => edit("_worker.js", (s) => s.replace(", allowed_mentions: { parse: [] }", "")), /ping people/],
  ["a deploy wipes the admin password", "live", () => edit("checks/site-server.js", (s) => s.replace('["ADMIN" + "_KEY"]: "right-key-123",', "")), /missing its setting ADMIN_KEY/],
  // suite.js skips what a change can't affect; if it ever skipped too much, this broken page would count as "already checked"
  ["changed code is taken for already checked", "suite:chromium yokota", () => edit("base.js", (s) => s.replace("const CAP_PER_SECTION = 6;", "const CAP_PER_SECTION = 999;")), /sections over 6/],
  ["changed listing is taken for already checked", "suite:webkit yokota", () => edit("data-yokota.js", (s) => s.replace('cat:"restaurant"', 'cat:"zzz"')), /page broke|page errors|FAIL \[yokota\]/],
];
// How each kind of proof is run. "tapping:yokota:a feedback" = checks/tapping.js yokota, only the rules whose name contains "a feedback"
function command(kind) {
  const [what, part, only] = kind.split(":"), env = { NO_SAVE: "1", NO_SHRINK: "1", SEED: process.env.SEED || "7", ...(only ? { ONLY: only } : {}) };
  if (what === "quality-warn") return [["checks/check-quality.js"], {}];
  if (what === "fuzz") return [["checks/fuzz.js"], { ...env, ONLY: part }];
  if (what === "tapping") return [["checks/tapping.js", ...part.split("+")], { ...env, ...(/^(sizes|readable)$/.test(part) && only ? { PAGES: only, ONLY: "" } : {}) }];
  if (what === "browser") return [["checks/check-browser.js", part], {}];
  if (what === "suite") return [["checks/suite.js", part], {}];
  if (what === "live") return [["checks/live-proof.js", tmp], {}]; // serves the broken copy as if it were the live site
  return [[`checks/check-${what}.js`], {}];
}
const ALL = [...M, ...MISTAKES.map((x) => [`mistake "${x.id}"`, x.check, () => x.putBack({ edit, put, drop, text }), x.says])];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null, list = ALL.filter(([name]) => !only || only.test(name));

if (!process.env.SHARD && !process.env.DRY && list.length > 3) { // share the work between the processor cores
  const n = Math.max(2, os.cpus().length); let missed = 0, open = n;
  for (let i = 0; i < n; i++) { const c = cp.spawn(process.execPath, [__filename], { env: { ...process.env, SHARD: `${i}/${n}` }, stdio: ["ignore", "pipe", "inherit"] }); c.stdout.on("data", (d) => process.stdout.write(d)); c.on("close", (code) => { missed += code; if (!--open) { console.log(missed ? `\n${missed} mistake(s) NOT caught: fix the checks` : `\nall ${list.length} mistakes caught`); process.exit(missed ? 1 : 0); } }); }
  fs.rmSync(tmp, { recursive: true, force: true });
} else {
  const [i, n] = (process.env.SHARD || "0/1").split("/").map(Number), NODE_PATH = process.env.NODE_PATH || cp.execSync("npm root -g").toString().trim(); let missed = 0; copy();
  list.filter((_, j) => j % n === i).forEach(([name, kind, put, re]) => {
    try { put(); } catch (e) { console.log(`MISSED  ${name}: could not put the mistake in (${e.message})`); missed++; undoAll(); return; }
    if (process.env.DRY) { undoAll(); return; }
    const [args, env] = command(kind), t = Date.now(), r = cp.spawnSync(process.execPath, args, { cwd: kind.startsWith("live") ? ROOT : tmp, encoding: "utf8", env: { ...process.env, ONLY: "", NODE_PATH, ...env }, timeout: 400000, maxBuffer: 1e8 });
    const out = (r.stdout || "") + (r.stderr || ""), caught = (kind === "quality-warn" || r.status !== 0) && re.test(out); if (!caught) missed++;
    console.log(`${caught ? "caught " : "MISSED "} ${name} (${((Date.now() - t) / 1000).toFixed(0)}s)${caught ? "" : ` — expected ${re} from ${args.join(" ")}\n` + out.split("\n").filter((l) => l.trim()).slice(0, 8).join("\n").slice(0, 1500)}`); undoAll();
  });
  fs.rmSync(tmp, { recursive: true, force: true }); if (process.env.DRY) console.log(missed ? `${missed} could not be put in` : `all ${list.length} can be put in`);
  process.exit(Math.min(missed, 100));
}
