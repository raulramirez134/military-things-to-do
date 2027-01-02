# Adding a base, places or events

`checks/run.sh fast` after every edit (seconds). `checks/ship.sh <message-file>` runs everything and ships: checks → commit → staging → main → waits for the deploy → checks the live site → rolls back by itself if that fails twice (`checks/rollback.sh <merge-sha>` does it by hand; your work stays on staging).

| Command | What it does |
|---|---|
| `checks/run.sh fast` | static, quality, code, needs, mistakes: no browser, a few seconds |
| `checks/run.sh all` | the above + bug hunts + Chromium, WebKit (iPhone Safari) and Firefox + the real worker + the proofs. Skips what your change can't affect; `--fresh` runs all of it (about 17 min) |
| `checks/run.sh live` | waits for the deploy, compares every live file, then visits the live pages with a real browser |
| `node checks/suite.js yokota` | everything about one base (any word from a suite's name works) |
| `node checks/selftest.js` | puts every known mistake into a copy of the site and expects it to be refused. `ONLY="words"` runs some, `DRY=1` only checks that each can still be put in |
| `node checks/tapping.js yokota` | random visitor on one base. `RUNS=20` for longer, `SEED=…` to repeat a find |
| `node checks/check-needs.js --list` | what every file contacts, stores and asks for right now |

## When you add a base
1. **Settings**: add it to `checks/config.js` first (key, page, data file, guide, timezone, unit, reference point(s), region box, proper nouns that belong only to it, emergency number, money feed, `army: true` on Army posts) and to `strictBases` in `checks/lists.js`. Its public holidays: one word in `HOLIDAY_REGION` in `hours.js` (`US`, `JP`, `KR`, `DE-` + the state; a new country also needs its rules there and its official list in `checks/holidays-tests.js`).
2. **Data**: `data-<key>.js` with `places` and `catLabels`. Every place on the installation gets `onBase:true` after `dist` (US holidays count there, not the local ones). Seasons are written with months or dates, in front for several groups or in brackets behind one: `Apr–Oct: Mon–Sat 9:00–17:00 · Sun 10:00–17:00 · Closed Nov–Mar`, `Daily 9:00–18:00 (Mar–Oct) · 9:00–16:00 (Nov–Feb) · Closed Jan 1`. A new category also needs an entry in `CATEGORIES` and an everyday word in `SEARCH_SYNONYMS` (both in `shared.js`) and its `.tag`/`.emblem` colour in `base.css`.
3. **Page**: copy the page of the most similar base. It holds no code and no styles, only facts, so change all of them: the head (title, description, addresses, share image, breadcrumb), top bar, intro and drawing, tabs and grids, help cards, events, money box, and the `const BASE = {...}` block (key, timezone, unit, what distances are measured from, map centre and markers, groups).
4. **Guide**: copy a guide, write it for that base's service and country, set `data-base="<key>"` on `/guide.js`.
5. **Register** it: `LISTING_BASE_CONFIG` in `_worker.js`, `BASE_CONFIG` in `listing.html`, `BASES` in `search.html`, the dropdown in `suggest.html`, `BASE_LABELS` in `admin.html`, the card on `index.html`, the base switcher on every base page, `run_worker_first` in `wrangler.jsonc`, `sitemap.xml`, `llms.txt`, and a 1200×630 share image at `og/<key>.jpg`.
6. `checks/run.sh all`, and fix everything red. The checks know every one of these places and name the one you forgot.

## Base-quality checks (checks/check-quality.js) — run for every new or edited base
Each failure names its id, e.g. `FAIL [Q07 title length [yokota]]`. FAIL blocks a ship; *warn* is a to-do list.
| Id | Rule |
|---|---|
| Q01 | `og/<key>.jpg` exists, is a real 1200×630 JPEG, under 400 KB |
| Q02 | The base page **and** guide use that base's own `og:image` / `twitter:image` |
| Q03 | `"/<page>"` is in `run_worker_first` in `wrangler.jsonc` |
| Q04 | `llms.txt` links the base page and its guide |
| Q05 | `LISTING_BASE_CONFIG` in the worker has the right `dataFile` and `unit` |
| Q06 | `robots.txt` has the Sitemap line and doesn't block everything |
| Q07 | Title names the base (20–75 characters); meta description 80–175 characters (page and guide) |
| Q08 | Exactly one `<h1>` (page and guide) |
| Q09 | `<html lang="en">` and a viewport tag (page and guide) |
| Q10 | No `http://` links or resources on any page |
| Q11 | Every `target="_blank"` link has `rel="noopener"` |
| Q12 | Every `<img>` has an `alt` attribute |
| Q13 | Guide has 8+ checklist items and mentions no other base's place names |
| Q14 | Base page ≤ 500 KB, data file ≤ 800 KB (warning from 400 / 650 KB) |
| Q15 | The local emergency number (`emergency` in config: 112 / 911 / 119) is shown on the page |
| Q16 | `#moneySection` belongs to this base and carries the right currency feed (`money` in config) |
| Q17 | Listing ids are lowercase-kebab, URL-safe, ≤ 70 characters |
| Q18 | No broken encoding (mojibake like `Ã¤`, `â€™`), `&amp;`/HTML entities, double spaces or stray whitespace in name/blurb/address/hours/phone. **Write ä ö ü ß é as real letters.** |
| Q19 | Blurb 15–800 characters, starts with a capital and ends with punctuation (warnings: under 40 = thin, over 600 = long) |
| Q20 | Names ≤ 80 characters, not ALL CAPS, not flagged closed/TODO |
| Q21 | Address is not empty (warnings: place name only; and, when the base sets `addrRe`, no local postcode — **set `addrRe: /\b\d{5}\b/` on every new German base**) |
| Q22 | The main phone number has 7–15 digits and no words (notes like `(DSN …)` / `ext.` after it are fine) |
| Q23 | Warnings: a pin exactly on the base reference point; pins with under 4 decimals (a city-level guess) |
| Q24 | Warning: an everyday listing (not a day trip) more than 60 km / 40 mi from the base (`dayTripCats` in config) |
| Q25 | 60+ listings, 10+ categories, and the essentials (`essentialCats`: restaurant, grocery, health, banking, housing, schools, auto, attraction) all present |
| Q26 | Warning: one category is more than 40% of the base |
| Q27 | Every listing has hours text (warning if over 25% still say "check current hours") |
| Q28 | 5+ seasonal event cards ("Typical dates" / "Typical schedule") |
| Q29 | Every sitemap `lastmod` is a real date and not in the future |
Q30–Q31 (strict bases: Stuttgart and Wiesbaden fail; the older bases warn): every category has 2+ listings (Q30); hours carry a concrete time unless the id is in `vagueHoursOk` with a reason (Q31; also accepts "Mon–Fri 9–17", "dawn to dusk", "always open").

### Extended data rules (Q33–Q64) — applied to every listing of every base
| Id | Rule | Level |
|---|---|---|
| Q33 | No TODO / TBD / lorem / n/a / placeholder words in name, blurb, address or hours | FAIL |
| Q34 | No web addresses or e-mail in blurbs | warn |
| Q35 | No ALL-CAPS word of 8+ letters in a blurb | warn |
| Q36 | At most one `!`, never `!!` or `??` | warn |
| Q37 | No advertising superlatives ("world-class", "unbeatable", "#1", "best in the world"…) | warn |
| Q38 | No wording that goes stale ("grand opening", "brand-new", "this summer", "as of 2025"…) | warn |
| Q39 | No blurb mentions a year in the future | FAIL |
| Q40 | Hours are never just "Closed" (remove the listing instead) | FAIL |
| Q41 | No empty group, leading/trailing `·`, or trailing punctuation in hours | FAIL |
| Q42 | Clock times exist (hours 0–24, minutes 00–59) | FAIL |
| Q43 | A range never opens and closes at the same time | FAIL |
| Q44 | Day abbreviations are Mon Tue Wed Thu Fri Sat Sun (not Tues/Thurs/Weds) | warn |
| Q45 | Time ranges use an en dash `–`, not a hyphen | warn |
| Q46 | Addresses have no stray comma/period/semicolon at the ends | FAIL |
| Q47 | Address is not just a repeat of the name | warn |
| Q48 | Names have no stray punctuation, aren't tiny and don't repeat a lowercase word | FAIL |
| Q49 | The same business name does not appear twice in a base | warn |
| Q50 | `rating` is null or 1–5; `reviewCount` (when present) is a whole number | FAIL |
| Q51 | No rating shown with 0 reviews behind it | warn |
| Q52 | Category labels are unique, non-empty, ≤ 34 characters | FAIL |
| Q53 | Every listing's category is declared in `catLabels` | FAIL |
| Q54 | A `dist:0` ("On base") listing tells visitors the pin is approximate / on base | warn |
| Q55 | A listing id never contains another base's key | FAIL |
| Q56 | No more than 25% of blurbs under 80 characters | warn |
| Q57 | At least 60% of listings have a phone number | warn |
| Q58 | No more than 10% placeholder hours ("check current hours") | warn |
| Q59 | No category of 4+ listings sits entirely on one pin | warn |
| Q60 | Coordinates are real numbers in range | FAIL |
| Q61 | `dist` is a non-negative number with at most 2 decimals | FAIL |
| Q62 | No unknown fields on a listing (a typo like `hourz:` silently drops data) | warn |
| Q63 | Camp Pendleton `area` is only `north` or `south` (missing = north) | FAIL |
| Q64 | Data file has no BOM, no Windows line endings, ends with a newline | FAIL |

### Extended page & site rules (Q65–Q96)
| Id | Rule | Level |
|---|---|---|
| Q65 | Exactly one absolute https canonical per indexable page, no `.html`, no query | FAIL |
| Q66 | `og:url` equals the canonical; `og:title` and `og:description` exist (indexable pages) | FAIL |
| Q67 | Every JSON-LD block is valid JSON | FAIL |
| Q68 | No duplicate `id=` attributes in a page | FAIL |
| Q69 | Every `href="#section"` points at an element that exists | FAIL |
| Q70 | `<meta charset="utf-8">` on every page | FAIL |
| Q71 | No `console.log` / `debugger` in inline scripts | FAIL |
| Q72 | No TODO / FIXME / lorem text visible on a page | FAIL |
| Q73 | No localhost / 127.0.0.1 links | FAIL |
| Q74 | Every page declares a favicon | FAIL |
| Q75 | Every local script, stylesheet, image or JSON file a page references exists | FAIL |
| Q76 | Every internal link points at a real page or worker route | FAIL |
| Q77 | The first heading on a page is the h1 | FAIL |
| Q78 | No empty `<button>` without an `aria-label` | FAIL |
| Q79 | `alt=""` images are marked decorative (`role="presentation"` / `aria-hidden`) | warn |
| Q80 | `admin.html` and `404.html` are `noindex` | FAIL |
| Q81 | Page titles are unique across the site | FAIL |
| Q82 | Meta descriptions are unique across the site | FAIL |
| Q83 | Sitemap: no duplicate URLs, only our domain, no `.html`, no noindex pages, under 50,000 URLs / 50 MB | FAIL |
| Q84 | Every sitemap `/listing?base=…&id=…` URL names a real listing | FAIL |
| Q85 | `wrangler.jsonc` parses and has a `name` | FAIL |
| Q86 | `manifest.json` parses, has a name, and its icons exist | FAIL |
| Q87 | Shipped `.js` files parse; `hours.js`/`money.js`/`motion.js` have no debug leftovers | FAIL |
| Q88 | Each base has exactly one drawing: flat, inside the rounded frame, no letters, no shadow or shine, round line ends | FAIL |
| Q89 | No letters inside any drawing on any page | FAIL |
| Q90 | `ads.txt` names the same publisher as every page with ads | FAIL |
| Q91 | The sitemap has the header Google wants and only complete entries; `robots.txt` names its exact address | FAIL |
| Q92 | Outdoor places (zoo, garden, castle, park, beach, cable car, golf …) don't show one timetable for the whole year: write summer and winter hours ("Summer: … · Winter: …" if the page names no months), or put the id into `sameAllYear` in `checks/lists.js` with the page that says so | FAIL |
| Q93 | Hours that are right today but end on a date (a closing week, a special schedule, next year's season) have that date in `lookAgain` in `checks/lists.js`: a warning from that day on | FAIL after 30 days |
| Q94 | Every place has the month its hours were last looked up (`checks/looked-up.json`). After a lookup run `node checks/looked-up.js <id> <id> …`, also when the hours are still the same; `--oldest 100` says which ones to do next | FAIL for new hours without a lookup and after 12 months, warning after 6 |
| Q95 | A name that says what a place is (main exchange, commissary, post office, credit union, bowling, gym, tattoo …) stands in the category that fits | FAIL |
| Q96 | Every pin has the month it was compared with the place's own map entry (`checks/pins.json`), because "Get directions" goes to the pin. After a comparison run `node checks/looked-up.js --pin <id> <id> …`; `--pin --oldest 100` lists the ones nobody has compared yet | FAIL for a new or moved pin without a comparison, warn for the ones never compared |

**Honest limits of Q31/Q58:** a listing's hours can only be as good as its source. Entries with no published schedule (showtimes, tours, chapels, school bell times, open-air sites) are allow-listed in `vagueHoursOk` with a reason; real businesses whose hours simply haven't been looked up stay as warnings until researched.

Per-base facts these use (`emergency`, `money`, optional `addrRe`, shared `dayTripCats` / `essentialCats`) live in `checks/config.js` (per base) and `checks/lists.js` (shared lists) — fill them in when you add the base.

## What else is checked
**One copy** (`check-static.js`) — base pages and guides hold no code or styles; nothing from a shared file exists twice; two pages that share half their code are refused; scripts load in the right order.
**Leftovers from the page it was copied from** — other bases' names, cities, hospitals, coordinates and phone numbers; the wrong data file, timezone, map centre or guide; "post" on a base that isn't an Army post; "N locations / M categories" that don't match the data.
**Wiring** — the base is registered everywhere (step 5); switcher, homepage and sitemap match; clean addresses; unique titles; balanced tags. Every category with places has a tab, a grid, an icon, a colour, an everyday search word and exactly one group.
**Data** — valid fields, unique ids, `dist` equals the real distance in km, pins inside the region, no three places on one pin, phone numbers of the right country (warning), closed or off-limits businesses (`neverList` in `checks/lists.js`), identical texts, the same place twice, 12-hour times. Hours: 24-hour times, `·` between groups, e.g. `Mon–Fri 9:00–17:00 · Sat 10–14 · Closed Sun`; `&` for split shifts, `11–20/22` when closing varies, `(Apr–Oct)` for seasons.
**Opening hours and holidays** (`hours-tests.js`, `holidays-tests.js`) — how each way of writing hours is read; the public holidays of every base against the official lists for the coming years; on every holiday of the next twelve months no place is called open unless it is sure; no different hours or unreadable seasons hidden in brackets; every place that looks like it is on base says so.
**Events** — name, description, "Typical dates"; warnings list the ones whose dates are all in the past.
**Accidents** — `checks/baseline.json` remembers the places of the last ship: more than 3 gone, an emptied category, more than 5 unreadable hours at once or a place that lost its summer and winter hours are refused (`node checks/baseline.js --update` if it was on purpose). Secrets anywhere in the repository are refused.
**Code** (`check-code.js`) — every page's scripts are read in load order as one program: unknown names, values used before they exist, buttons calling missing functions, elements that aren't there.
**Touch** (`check-needs.js`) — servers, addresses, storage, permissions and settings that `checks/needs.js` doesn't list; libraries without a fixed version; a privacy page that doesn't say so.
**Bug hunts** (`fuzz.js`, `tapping.js`) — random opening hours, searches, phone numbers, reviews and broken requests; a random visitor who taps, types, sorts and resizes on every base while each screen is compared with the data; every page at seven widths; lost connection, blocked storage, blocked third parties. A find is shrunk to the shortest example and kept in `checks/found-bugs.json`.
**Browsers** (`check-browser.js`) — tabs, groups, search, areas, map, legend, clock and timezone, listing pages with QR code, guides, on Chromium, WebKit and Firefox.
**Worker** (`check-worker.js`) — the real worker: titles and previews per listing, pre-filled pages, `/api/*`, 404s.
**Mistakes** (`mistakes.js`) — everything that ever went wrong, each with its rule and a proof that the rule still works.

## Things only a human/research pass can check (do these by hand)
- Every new listing has a second source for hours/address/phone; pins are real (address geocoded, or flagged approximate in the blurb). Never invent hours, phone numbers or ratings (`rating:null, reviewCount:0` for new listings).
- Closed-business check (search local news) on any listing older than a year.
- Overseas bases: check the garrison's off-limits list before adding off-base businesses.
- Emergency/crisis cards: hospital, police, "what to dial" and host-nation numbers verified against an official page for THAT base.
- Events: only add an event with an official/organizer source; use evergreen "Typical dates" plus the dated year; refresh yearly.
- Arrival guide written for that base's service/country (not copied).
- Anything the warnings list (placeholder hours, no phone, stale events) is the to-do list for the next refresh.
