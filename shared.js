// The ONLY copy of everything the base pages, listing pages and "Search all bases" have in common.
// Change it here and it changes on every page. Never paste any of this into a page (checks/check-static.js refuses it).

// ---- Categories: icon drawing, icon ink colour, map-pin colour ----
const CATEGORIES = {
  restaurant: { ink: "#8a3a20", pin: "#c85a32", art: `<path d="M7 2v8a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M17 2c-1.5 0-3 1.5-3 4v4c0 1.5.8 2.3 2 2.6V22"/>` },
  grocery: { ink: "#41502f", pin: "#5b6b4f", art: `<circle cx="9" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.5 3h2l2.6 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6"/>` },
  language: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M4 19.5V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v14H6.5a2.5 2.5 0 0 0 0 5H20"/><path d="M8 7h7M8 11h5"/>` },
  attraction: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M12 2v4"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/><circle cx="12" cy="11" r="5"/>` },
  auto: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M5 17h14M5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm14 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM3 17V11l2-5h10l3 5h3v6"/><path d="M5 11h14"/>` },
  health: { ink: "#8a3a20", pin: "#a8482c", art: `<path d="M19 14c1.5-1.5 3-3.5 3-6a4 4 0 0 0-7-2.5A4 4 0 0 0 8 8c0 2.5 1.5 4.5 3 6l1 1 1-1"/><path d="M4 20c1-4 4-6 4-6M4 20c-.5-3 1-6 1-6M4 20h5"/>` },
  banking: { ink: "#41502f", pin: "#5b6b4f", art: `<path d="M3 10l9-6 9 6"/><path d="M4 10v9M9 10v9M15 10v9M20 10v9"/><path d="M3 21h18"/>` },
  housing: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/>` },
  schools: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M2 9l10-5 10 5-10 5-10-5Z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>` },
  pets: { ink: "#8a3a20", pin: "#a8482c", art: `<circle cx="5" cy="9" r="1.6"/><circle cx="10" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="19" cy="9" r="1.6"/><path d="M8 16c0-2.5 2-4 4-4s4 1.5 4 4c0 2-2 3-4 3s-4-1-4-3Z"/>` },
  fitness: { ink: "#41502f", pin: "#5b6b4f", art: `<path d="M6 7v10M18 7v10"/><path d="M2 10v4M22 10v4"/><path d="M6 12h12"/>` },
  community: { ink: "#8c621f", pin: "#c08a34", art: `<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M14.5 14.5c2.5.3 4.5 2.3 4.5 5.5"/>` },
  religious: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M12 2v20M6 8h12"/><path d="M9 22l3-6 3 6"/>` },
  rec: { ink: "#8c621f", pin: "#c08a34", art: `<circle cx="12" cy="12" r="9"/><path d="M12 3a9 15 0 0 1 0 18M12 3a9 15 0 0 0 0 18M3 12h18"/>` },
  services: { ink: "#2b4652", pin: "#3f5c6b", art: `<rect x="3" y="7" width="18" height="13" rx="1"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>` },
  pcs: { ink: "#8a3a20", pin: "#a8482c", art: `<rect x="1" y="7" width="15" height="10" rx="1"/><path d="M16 10h4l3 3v4h-7z"/><circle cx="6" cy="19" r="1.6"/><circle cx="17.5" cy="19" r="1.6"/>` },
  legal: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M12 3v18M5 7l-3 6a3 3 0 0 0 6 0Zm14 0l-3 6a3 3 0 0 0 6 0ZM3 7h18M8 3h8"/>` },
  education: { ink: "#41502f", pin: "#5b6b4f", art: `<path d="M2 9l10-5 10 5-10 5-10-5Z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>` },
  shopping: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4"/><path d="M3 6h18M9 10a3 3 0 0 0 6 0"/>` },
  kids: { ink: "#8c621f", pin: "#c08a34", art: `<circle cx="12" cy="5" r="2"/><path d="M12 7v6M6 22l6-9 6 9M6 13h12"/>` },
  outdoors: { ink: "#41502f", pin: "#5b6b4f", art: `<path d="M2 17c1.5-3 4-3 5.5 0M9 17c1.5-3 4-3 5.5 0M16 17c1.5-3 4-3 5.5 0"/><path d="M4 12a2 2 0 1 1 0-4M9 10a1.6 1.6 0 1 1 0-3.2M14 10a1.6 1.6 0 1 1 0-3.2M19 12a2 2 0 1 0 0-4"/>` },
  tailor: { ink: "#2b4652", pin: "#3f5c6b", art: `<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>` },
  museum: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M3 21h18M4 21V10M20 21V10M2 10l10-6 10 6"/><path d="M8 21v-7M12 21v-7M16 21v-7"/>` },
  storage: { ink: "#8a3a20", pin: "#a8482c", art: `<rect x="3" y="7" width="18" height="14" rx="1"/><path d="M3 7l2-4h14l2 4M9 11v4M15 11v4"/>` },
  farmers: { ink: "#41502f", pin: "#5b6b4f", art: `<path d="M12 2c-3 3-3 6 0 8 3-2 3-5 0-8Z"/><path d="M12 10v12M7 22c0-3 2-5 5-5s5 2 5 5"/>` },
  bars: { ink: "#8a3a20", pin: "#a8482c", art: `<path d="M5 3h14l-6 9v6h3v3H8v-3h3v-6Z"/>` },
  phone: { ink: "#2b4652", pin: "#3f5c6b", art: `<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/><path d="M9 6l2 3 4-5"/>` },
  cars: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M5 17h14M5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm14 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM3 17V11l2-5h10l3 5h3v6"/><path d="M5 11h14"/>` },
  furniture: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M4 11V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M2 11h20v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z"/><path d="M4 17v3M20 17v3"/>` },
  wine: { ink: "#8a3a20", pin: "#a8482c", art: `<path d="M8 2h8l-1 8a3 3 0 0 1-6 0Z"/><path d="M12 13v7M8 22h8"/>` },
  tattoo: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M4 20 15 9a3 3 0 0 0-4-4L2 16z"/><path d="M13.5 6.5 17.5 10.5"/><path d="M17 3c1 1 1 3 3 3"/>` },
  notary: { ink: "#41502f", pin: "#5b6b4f", art: `<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/><circle cx="12" cy="14.5" r="2.5"/><path d="M10 20l1-2.5h2l1 2.5"/>` },
  ski: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M3 20l7-16 4 8-3 8"/><path d="M12 12l6-8 3 16"/><circle cx="15" cy="3" r="1.5"/>` },
  castles: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M3 21V10l3-2v-3h3v2l3-2 3 2v-2h3v3l3 2v11Z"/><path d="M3 10h18M9 21v-6h6v6"/>` },
  beaches: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M2 20c1.5-2 3.5-2 5 0s3.5 2 5 0 3.5-2 5 0 3.5 2 5 0"/><path d="M12 2v10M8 6l4-4 4 4"/>` },
  sandiego: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M12 2v4"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/><circle cx="12" cy="11" r="5"/><path d="M4 21h16"/>` },
  mountains: { ink: "#41502f", pin: "#5b6b4f", art: `<path d="M3 20 9 8l4 6 2-3 6 9Z"/>` },
  coast: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M2 20c1.5-2 3.5-2 5 0s3.5 2 5 0 3.5-2 5 0 3.5 2 5 0"/><path d="M12 2v10M8 6l4-4 4 4"/>` },
  onsen: { ink: "#8a3a20", pin: "#a8482c", art: `<path d="M4 16c1.5-2 3.5-2 5 0s3.5 2 5 0 3.5-2 5 0"/><path d="M8 10c-1-2 0-4 1-5-1 3 1 4 2 3-1 3 1 4 2 2 0 2-1 3-2 3-2 0-3-1-3-3Z"/>` },
  tokyo: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M4 21V9l4-4h8l4 4v12"/><path d="M9 21v-6h6v6M4 9h16"/>` },
  historic: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M3 21h18M4 21V10l8-6 8 6v11M8 21v-7M12 21v-7M16 21v-7"/>` },
  seoul: { ink: "#8a3a20", pin: "#a8482c", art: `<path d="M3 21V9l4-3v15"/><path d="M11 21V5l4-2v18"/><path d="M19 21v-9l2 1v8"/>` },
  dmz: { ink: "#2b4652", pin: "#3f5c6b", art: `<circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M9 8h6l2 4M9 8L7 12M15 8l2 4"/>` },
  culture: { ink: "#8c621f", pin: "#c08a34", art: `<path d="M4 10 Q12 6 20 10"/><path d="M6 10v3M18 10v3M4 13h16"/><path d="M8 13v8M16 13v8M8 21h8"/>` },
  nashville: { ink: "#8a3a20", pin: "#a8482c", art: `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>` },
  lakes: { ink: "#2b4652", pin: "#3f5c6b", art: `<path d="M2 20c1.5-2 3.5-2 5 0s3.5 2 5 0 3.5-2 5 0 3.5 2 5 0"/><path d="M4 15h16l-2.5 3"/><path d="M12 15V4l6 9h-6"/>` },
};
function catIcon(cat, ink, width) {
  const c = CATEGORIES[cat] || CATEGORIES.attraction;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${ink || c.ink}" stroke-width="${width || 1.8}" stroke-linecap="round" stroke-linejoin="round">${c.art}</svg>`;
}
function catPin(cat) { return (CATEGORIES[cat] || {}).pin || "#182420"; }

function milesFrom(km){ return (km * 0.621371).toFixed(1); }

// Listing text goes into the page through this, so a quote or < in a name can never break a card or a button
function esc(text){
  return String(text == null ? "" : text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
// "+1 760-744-1150 ext. 7818" -> "tel:+17607441150,7818"; notes like "(DSN 315-225-8069)" are shown but never dialled
function telHref(phone){
  if(!phone) return null;
  const ext = (phone.match(/\bext\.?\s*(\d+)/i) || [])[1];
  const main = phone.replace(/\([^)]*[a-z][^)]*\)/gi, "").split(/[;\/]|\bext\b/i)[0].replace(/[^\d+]/g, ""); // "(910)" is an area code, "(DSN …)" is a note
  return main ? `tel:${main}${ext ? "," + ext : ""}` : null;
}

// ---- Search matching (typo-tolerant, understands words like "food" or "kids") ----
// Everyday words -> the categories they should bring up, so "food" finds every restaurant and not only places
// with "food" in the name. Every category must be reachable from here (checks/fuzz.js refuses one that isn't).
const SEARCH_SYNONYMS = {
  food: ["restaurant", "grocery", "farmers", "bars"], eat: ["restaurant", "farmers", "bars"], eating: ["restaurant", "farmers", "bars"],
  dining: ["restaurant", "bars"], dinner: ["restaurant"], lunch: ["restaurant"], breakfast: ["restaurant"], brunch: ["restaurant"],
  hungry: ["restaurant", "farmers"], snack: ["grocery", "restaurant", "farmers"], snacks: ["grocery", "restaurant", "farmers"],
  dessert: ["restaurant", "grocery"], desserts: ["restaurant", "grocery"], sweet: ["restaurant", "grocery"], sweets: ["restaurant", "grocery"],
  groceries: ["grocery", "farmers"], supermarket: ["grocery"], produce: ["grocery", "farmers"], market: ["farmers", "grocery"],
  drink: ["bars", "restaurant", "wine"], drinks: ["bars", "restaurant", "wine"], beer: ["bars"], pub: ["bars"], nightlife: ["bars"], vineyard: ["wine"], winery: ["wine"],
  shopping: ["shopping", "farmers", "furniture", "tailor", "cars"], shop: ["shopping", "farmers", "furniture", "tailor"], store: ["shopping", "grocery"], clothes: ["shopping", "tailor"], mall: ["shopping"],
  furniture: ["furniture"], couch: ["furniture"], alterations: ["tailor"], sewing: ["tailor"], uniform: ["tailor", "shopping"],
  kids: ["kids", "attraction", "rec"], children: ["kids", "attraction", "rec", "schools"], family: ["kids", "attraction", "rec"], playground: ["kids", "outdoors"],
  school: ["schools"], childcare: ["schools", "kids"], daycare: ["schools", "kids"], college: ["education"], university: ["education"], classes: ["education", "language"], language: ["language"], translator: ["language"],
  hike: ["outdoors", "mountains"], hiking: ["outdoors", "mountains"], nature: ["outdoors", "beaches", "lakes", "mountains"], park: ["outdoors", "kids"], trail: ["outdoors", "mountains"],
  beach: ["beaches", "coast"], beaches: ["beaches", "coast"], swim: ["beaches", "lakes", "rec", "coast"], lake: ["lakes"], fishing: ["lakes", "outdoors"], mountain: ["mountains", "ski"], coast: ["coast", "beaches"],
  ski: ["ski"], snow: ["ski"], snowboard: ["ski"], spa: ["onsen"], onsen: ["onsen"], bath: ["onsen"],
  doctor: ["health"], medical: ["health"], sick: ["health"], dentist: ["health"], hospital: ["health"], pharmacy: ["health"], clinic: ["health"],
  pet: ["pets"], pets: ["pets"], dog: ["pets"], cat: ["pets"], vet: ["pets"], groomer: ["pets"],
  car: ["auto", "cars"], vehicle: ["auto", "cars"], mechanic: ["auto"], tires: ["auto"], dealer: ["cars"],
  gym: ["fitness"], workout: ["fitness"], exercise: ["fitness"],
  bank: ["banking"], money: ["banking"], atm: ["banking"], house: ["housing"], apartment: ["housing"], rent: ["housing"], hotel: ["housing"], lodging: ["housing"], storage: ["storage"], moving: ["housing", "storage", "pcs"], pcs: ["pcs", "housing", "services"],
  phone: ["phone"], internet: ["phone"], sim: ["phone"], mail: ["services", "notary"], post: ["services"], passport: ["services"], notary: ["notary", "legal"], shipping: ["notary"],
  lawyer: ["legal"], attorney: ["legal"], legal: ["legal"], tattoo: ["tattoo"], piercing: ["tattoo"],
  church: ["religious"], chapel: ["religious"], worship: ["religious"], community: ["community"], volunteer: ["community"], support: ["community", "services"],
  fun: ["rec", "attraction", "kids"], bowling: ["rec"], movies: ["rec"], entertainment: ["rec", "attraction"],
  history: ["museum", "castles", "historic", "culture", "dmz"], historic: ["museum", "castles", "historic", "culture"], museum: ["museum", "historic"], castle: ["castles"], art: ["museum", "culture"],
  sightseeing: ["attraction", "castles", "tokyo", "sandiego", "seoul", "nashville", "historic", "culture", "dmz"], tourist: ["attraction", "castles", "tokyo", "sandiego", "seoul", "nashville", "culture", "dmz"], music: ["nashville", "bars"],
};
const SYNONYM_KEYS = Object.keys(SEARCH_SYNONYMS);

// Small edit-distance helper for typo tolerance
function levenshtein(a, b){
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// A word matches while it's still being typed ("foo" -> "food"), as a plural, or with a small typo ("restaraunt").
function fuzzyWordMatch(word, query){
  if (!query || !word) return false;
  if (word.startsWith(query) || query === word + "s") return true;
  if (query.length < 4) return false; // too short to tell a typo from a different word
  if (word[0] !== query[0]) return false; // "bike" is not a misspelled "hike"
  return levenshtein(word.slice(0, query.length + 1), query) <= (query.length <= 5 ? 1 : 2);
}
// Which categories a typed word should bring up
function synonymCategoriesFor(word){
  const cats = new Set();
  if (word.length < 3) return cats;
  const exact = SYNONYM_KEYS.filter(k => k === word || k + "s" === word);
  (exact.length ? exact : SYNONYM_KEYS.filter(k => fuzzyWordMatch(k, word))).forEach(k => SEARCH_SYNONYMS[k].forEach(c => cats.add(c)));
  return cats;
}

const plain = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss"); // "Bäckerei" is found by "backerei"
const wordsOf = (t) => t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// The one matcher behind every search box: base pages, "Search all bases" and both suggestion lists.
// Returns places whose own text matches first, then places in a category the words stand for.
function computeMatches(rawQuery, pool){
  const query = plain(rawQuery).trim().replace(/\s+/g, " ");
  if(!query) return [];
  const queryWords = wordsOf(query);
  if(!queryWords.length) return [];
  const perWord = queryWords.map(synonymCategoriesFor);
  const own = [], related = [];
  for(const p of pool){
    const name = plain(p.name), label = plain(p.catLabel || p.cat), text = plain((p.blurb || "") + " " + (p.addr || ""));
    const nameWords = wordsOf(name + " " + label), allWords = nameWords.concat(wordsOf(text));
    // each typed word must fit: inside the name, at the start of a word elsewhere, or as a typo of a name/category word
    const fits = w => name.includes(w) || (w.length >= 2 && allWords.some(x => x.startsWith(w))) || (w.length >= 4 && nameWords.some(x => fuzzyWordMatch(x, w)));
    if(name.includes(query) || queryWords.every(fits)) own.push(p);
    else if(queryWords.every((w, i) => perWord[i].has(p.cat) || fits(w))) related.push(p);
  }
  return own.concat(related);
}

// ---- The visitor's own browser storage. Some browsers block it: reading then gives the fallback, writing does nothing ----
function readStore(key, fallback){
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch { return fallback; }
}
function writeStore(key, value){
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* blocked or full */ }
}

// ---- Favorites: one list for all bases, keyed by {base, id} so equal names on two bases never mix ----
function getAllFavorites(){ const list = readStore("military_favorites", []); return Array.isArray(list) ? list : []; }
function setAllFavorites(list){ writeStore("military_favorites", list); }
function isFavorited(base, id){ return getAllFavorites().some(f => f.base === base && f.id === id); }
// The star on a card: <button data-name="…" onclick="toggleFavorite('ramstein', 'some-id', this)">
let onFavoritesChange = () => {}; // a page sets this to redraw itself
function toggleFavorite(base, id, btn){
  const favs = getAllFavorites(), i = favs.findIndex(f => f.base === base && f.id === id), on = i === -1;
  if(on) favs.push({ base, id, name: btn.dataset.name || id });
  else favs.splice(i, 1);
  btn.classList.toggle("active", on);
  setAllFavorites(favs);
  onFavoritesChange();
}

// ---- Forms: one "are you human" check and one way of sending, used by every form on the site ----
const HUMAN_CHECK_KEY = "0x4AAAAAAES5Rg7OaO37hy9p"; // Cloudflare Turnstile site key (public; its secret half is a Cloudflare setting)
function formMessage(el, text, kind){
  el.textContent = text;
  el.className = "form-msg" + (kind ? " " + kind : "");
}
// Puts the check into #boxId and switches the button on once it passes. If it can't load or fails, the visitor is told why.
function humanCheck(boxId, button, msg){
  const box = document.getElementById(boxId);
  let id = null, waited = 0;
  // (never in place of "sent": the next check starts right after a message went out, and its trouble is not the visitor's)
  const trouble = (why) => msg.classList.contains("ok") || formMessage(msg, `The "are you human" check ${why}. An ad blocker or a strict network usually causes this: try turning it off for this page, then reload.`, "error");
  (function show(){
    if(!box || id !== null) return;
    if(window.turnstile && window.turnstile.render){
      id = window.turnstile.render(box, {
        sitekey: HUMAN_CHECK_KEY,
        callback: () => { button.disabled = false; },
        "error-callback": (code) => { trouble(`didn't work (code ${code})`); return true; },
      });
      return;
    }
    waited += 150;
    if(waited === 9000) trouble("couldn't load");
    setTimeout(show, waited < 9000 ? 150 : 2000); // keep trying quietly
  })();
  const ready = () => !!window.turnstile && id !== null;
  return {
    token: () => (ready() ? window.turnstile.getResponse(id) : ""),
    again(){ button.disabled = true; if(ready()) window.turnstile.reset(id); }, // a check is good for one message; the button comes back when the next one passes
  };
}
// Sends a form. Whatever happens (sent, refused, connection lost), it ends with a clear message and a button that works again.
async function sendForm({ human, button, msg, url, body, busy, done, onSent }){
  const turnstileToken = human.token();
  if(!turnstileToken){ formMessage(msg, "Please complete the verification challenge above.", "error"); return; }
  button.disabled = true;
  formMessage(msg, busy);
  try {
    const withPhoto = body instanceof FormData;
    if(withPhoto) body.append("turnstileToken", turnstileToken);
    const res = await fetch(url, withPhoto
      ? { method: "POST", body }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, turnstileToken }) });
    const data = await res.json();
    if(!res.ok) formMessage(msg, data.error || "Something went wrong — try again.", "error");
    else { formMessage(msg, done, "ok"); if(onSent) onSent(data); }
  } catch {
    formMessage(msg, "Couldn't reach the server — check your connection and try again.", "error");
  } finally {
    human.again();
  }
}
