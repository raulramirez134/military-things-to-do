// How a base page works: cards, category tabs, search, favorites, map, feedback form. The ONLY copy, used by all bases.
// What differs between bases is declared in each page as `const BASE = {...}` (see checks/NEW_BASE_CHECKLIST.md).
// Load order in the page: data file, /hours.js, /shared.js, the BASE block, then this file.

const CURRENT_BASE_KEY = BASE.key;
// If the listings file didn't arrive, the page says so and everything else (base switcher, help cards, feedback) keeps working
const LISTINGS = typeof places === "undefined" ? [] : places;
const CAT_LABELS = typeof catLabels === "undefined" ? {} : catLabels;
if(!LISTINGS.length) document.getElementById("dataLoadError").style.display = "block";

// Reads the shared recently-viewed list (written by listing.html) and shows
// a small strip of whatever's relevant to THIS base — hidden entirely if
// there's nothing to show, rather than an empty placeholder section.
function initRecentlyViewedStrip(){
  const list = readStore("military_recently_viewed", []);
  const filtered = Array.isArray(list) ? list.filter(item => item && item.base === CURRENT_BASE_KEY) : [];
  if(filtered.length === 0) return;
  const strip = document.getElementById("recentlyViewedStrip");
  const cardsContainer = document.getElementById("recentlyViewedCards");
  if(!strip || !cardsContainer) return;
  cardsContainer.innerHTML = filtered.map(item => `
    <a href="/listing?base=${item.base}&id=${item.id}" class="recently-viewed-card">
      ${catIcon(item.cat)}
      <span>${esc(item.name)}</span>
    </a>
  `).join("");
  strip.style.display = "block";
}

const dirIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>`;
const callIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.4 2.1L8.1 9.7a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.9 2Z"/></svg>`;
const claimIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
const detailIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`;

// ---- Favorites (kept by shared.js) ----
onFavoritesChange = () => { if(document.querySelector('.cat-tab[data-cat="favorites"]').classList.contains("active")) applyFilter(); };

// ---- Claim / report a listing ----
function claimListing(name, id){
  const typeSelect = document.getElementById("fType");
  const messageBox = document.getElementById("fMessage");
  const listingBox = document.getElementById("fListing");
  const listingIdBox = document.getElementById("fListingId");
  typeSelect.value = "Claim this listing";
  messageBox.value = `I'd like to claim or update the listing for: ${name}\n\n`;
  if (listingBox) listingBox.value = name;
  if (listingIdBox) listingIdBox.value = id || "";
  messageBox.focus();
}

// places & catLabels come from this base's data file; BASE is declared in the page itself

function starsHTML(p){
  if(p.rating == null){
    return `<span class="stars-na">Not yet rated</span>`;
  }
  const full = Math.round(p.rating);
  let stars = "";
  for(let i=1;i<=5;i++){ stars += i <= full ? "★" : "☆"; }
  return `<span class="stars">${stars}</span> <span class="stars-num">${p.rating.toFixed(1)}</span> ${p.reviewCount ? `<span class="stars-count">(${p.reviewCount})</span>` : ""}`;
}

const HUB_TIME_ZONE = BASE.tz;

// Open, closed and holidays (openState, openBadge, holidayNotice) live in /hours.js — shared by all pages.
const HOLIDAY_TEXT = holidayNotice(CURRENT_BASE_KEY, HUB_TIME_ZONE); // "" on a normal day
if(HOLIDAY_TEXT){
  const note = document.createElement("p");
  note.className = "holiday-note";
  note.textContent = HOLIDAY_TEXT;
  document.getElementById("sortFilterRow").after(note);
}

// "Near me" — real distance from the visitor's actual location, not the
// fixed base reference point. Declared here (before cardHTML/render are ever
// called) rather than down near the sort dropdown listener, since cardHTML
// references these on every render — including the very first one at page
// load — and a `let` referenced before its own declaration line throws.
let userLocation = null;
let nearMeActive = false;

// "4.2 km / 2.6 mi" overseas, "2.6 mi / 4.2 km" in the States
function distPair(km){
  const metric = `${km.toFixed(1)} km`, miles = `${milesFrom(km)} mi`;
  return BASE.unit === "mi" ? `${miles} / ${metric}` : `${metric} / ${miles}`;
}
// What distances are measured from: "gate", "base", "post"… (Camp Pendleton has two areas; a listing without one is North)
function areaOf(p){ return p.area === "south" ? "south" : "north"; }
function refName(p){ return BASE.areas ? BASE.areas[areaOf(p)] : BASE.from; }

function cardHTML(p){
  let distText;
  if(nearMeActive && userLocation){
    const kmFromUser = haversineKm(userLocation.lat, userLocation.lng, p.lat, p.lng);
    distText = `${distPair(kmFromUser)} from you`;
  } else {
    distText = p.dist === 0 ? BASE.onBase : `${distPair(p.dist)} from ${refName(p)}`;
  }
  const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  const callHref = telHref(p.phone);
  const isFav = isFavorited(CURRENT_BASE_KEY, p.id);
  const openNow = openState(p, CURRENT_BASE_KEY, HUB_TIME_ZONE);
  return `
    <div class="card" data-cat="${p.cat}" data-placename="${esc(p.name)}" data-placeid="${p.id}"${BASE.areas ? ` data-area="${areaOf(p)}"` : ""} data-openstatus="${openNow}">
      <div class="card-top">
        <div class="name-row">
          <div class="emblem ${p.cat}">${catIcon(p.cat)}</div>
          <a class="card-name" href="/listing?base=${CURRENT_BASE_KEY}&id=${p.id}">${esc(p.name)}</a>
        </div>
        <button class="fav-btn ${isFav ? 'active' : ''}" data-name="${esc(p.name)}" onclick="toggleFavorite('${CURRENT_BASE_KEY}', '${p.id}', this)" aria-label="Save to favorites">★</button>
      </div>
      <div class="tag ${p.cat}">${CAT_LABELS[p.cat]}</div>
      <div class="card-rating">${starsHTML(p)} ${BASE.areas ? `<span class="area-badge ${areaOf(p)}">${refName(p)}</span> ` : ""}${openBadge(openNow)}</div>
      <div class="card-blurb">${esc(p.blurb)}</div>
      <div class="card-addr">${esc(p.addr)}</div>
      <div class="card-meta">
        <span class="dist">${distText}</span>
        <span>${hoursHTML(p.hours)}</span>
      </div>
      <div class="card-actions">
        <a class="action-btn" href="/listing?base=${CURRENT_BASE_KEY}&id=${p.id}">${detailIcon} Details &amp; reviews</a>
        <a class="action-btn" href="${dirUrl}" target="_blank" rel="noopener">${dirIcon} Directions</a>
        ${callHref
          ? `<a class="action-btn" href="${callHref}">${callIcon} ${esc(p.phone)}</a>`
          : `<span class="action-btn disabled">${callIcon} No phone listed</span>`}
      </div>
    </div>
  `;
}

function sortPlaces(items, sortBy){
  const sorted = items.slice();
  if(sortBy === "rating"){
    sorted.sort((a,b) => {
      const ar = a.rating != null ? a.rating : -1;
      const br = b.rating != null ? b.rating : -1;
      return br - ar;
    });
  } else if(sortBy === "name"){
    sorted.sort((a,b) => a.name.localeCompare(b.name));
  } else if(sortBy === "nearme" && userLocation){
    sorted.sort((a,b) =>
      haversineKm(userLocation.lat, userLocation.lng, a.lat, a.lng) -
      haversineKm(userLocation.lat, userLocation.lng, b.lat, b.lng)
    );
  } else {
    sorted.sort((a,b) => a.dist - b.dist);
  }
  return sorted;
}

function renderCards(){
  const sortBy = document.getElementById("sortSelect") ? document.getElementById("sortSelect").value : "distance";
  document.querySelectorAll('.grid[id^="grid-"]').forEach(el=>{
    const cat = el.dataset.group;
    const items = sortPlaces(LISTINGS.filter(p=>p.cat===cat), sortBy);
    el.innerHTML = items.map(cardHTML).join("");
  });
}
try {
  renderCards();
} catch (err) {
  document.getElementById("dataLoadError").style.display = "block";
}
initRecentlyViewedStrip();

// Category groups (progressive disclosure): top row = groups, second row = that group's categories
const CAT_GROUPS = BASE.groups;
function syncGroupRow(){
  const active = document.querySelector(".cat-tab.active").dataset.cat;
  const grp = active.startsWith("group:") ? active.slice(6)
    : Object.keys(CAT_GROUPS).find(g => CAT_GROUPS[g].includes(active)) || null;
  document.querySelectorAll(".sub-row").forEach(r => r.classList.toggle("open", r.dataset.group === grp));
  document.querySelectorAll(".group-tab").forEach(t => t.classList.toggle("parent-active", t.dataset.group === grp && t.dataset.cat !== active));
}
function initGroupCounts(){
  document.querySelectorAll(".group-tab").forEach(t=>{
    const cats = CAT_GROUPS[t.dataset.group];
    const n = LISTINGS.filter(p => cats.includes(p.cat)).length;
    const el = t.querySelector(".grp-count"); if(el) el.textContent = "(" + n + ")";
  });
}
initGroupCounts();

// Category filtering
const tabs = document.querySelectorAll(".cat-tab:not(.cat-tab-toggle)");
const listView = document.getElementById("listView");
const emptyState = document.getElementById("emptyState");

// "All" view: show the first few listings per section, with a "Show all" button under the rest
const CAP_PER_SECTION = 6;
const expandedGrids = new Set();
function showAllBtnFor(grid){
  let btn = grid.nextElementSibling;
  if(btn && btn.classList.contains("show-all-btn")) return btn;
  btn = document.createElement("button");
  btn.type = "button"; btn.className = "show-all-btn"; btn.dataset.for = grid.id;
  btn.addEventListener("click", ()=>{
    expandedGrids.add(grid.id);
    applyFilter();
    const next = grid.querySelectorAll(".card")[CAP_PER_SECTION];
    const link = next && next.querySelector(".card-name");
    if(link) link.focus({ preventScroll:true });
  });
  grid.after(btn);
  return btn;
}

// Same search as the "Search all bases" page: names, descriptions, addresses, categories, everyday words and typos
const SEARCHABLE = LISTINGS.map(p => ({ ...p, catLabel: CAT_LABELS[p.cat] }));
function findListings(query){ return computeMatches(query, SEARCHABLE); }

function applyFilter(){
  const active = document.querySelector(".cat-tab.active").dataset.cat;
  syncGroupRow();
  const activeGroupCats = active.startsWith("group:") ? (CAT_GROUPS[active.slice(6)] || []) : null;
  const query = document.getElementById("searchBox").value.trim();
  const found = query ? new Set(findListings(query).map(p => p.id)) : null;
  const openNowOnlyEl = document.getElementById("openNowOnly");
  const openNowOnly = openNowOnlyEl ? openNowOnlyEl.checked : false;
  const favs = getAllFavorites();
  const areaTab = document.querySelector(".area-tab.active"); // Camp Pendleton only
  const area = areaTab ? areaTab.dataset.area : "all";
  let anyVisible = false;
  let anyHiddenByOpenNowOnly = false;

  const mapSection = document.getElementById("map-section");
  if(active === "map"){
    mapSection.style.display = "";
    listView.style.display = "none";
    emptyState.style.display = "none";
    if(window.leafletMapInstance){
      setTimeout(()=> window.leafletMapInstance.invalidateSize(), 50);
    }
    return;
  } else {
    mapSection.style.display = "none";
  }

  document.querySelectorAll(".grid").forEach(grid=>{
    const cat = grid.dataset.group;
    const show = active === "all" || active === cat || active === "favorites" || (activeGroupCats && activeGroupCats.includes(cat));
    grid.previousElementSibling.style.display = show ? "" : "none";
    grid.style.display = show ? "" : "none";
    if(show){
      let visibleInGrid = 0;
      const capped = active === "all" && !query && !openNowOnly && !expandedGrids.has(grid.id);
      grid.querySelectorAll(".card").forEach(card=>{
        const matchesQuery = !found || found.has(card.dataset.placeid);
        const matchesFav = active !== "favorites" || favs.some(f => f.base === CURRENT_BASE_KEY && f.id === card.dataset.placeid);
        const matchesOpenNow = !openNowOnly || card.dataset.openstatus === "open";
        const matchesArea = area === "all" || card.dataset.area === area;
        const visible = matchesQuery && matchesFav && matchesArea && matchesOpenNow;
        if(visible) visibleInGrid++;
        else if(matchesQuery && matchesFav && matchesArea && openNowOnly && !matchesOpenNow) anyHiddenByOpenNowOnly = true;
        card.style.display = visible && !(capped && visibleInGrid > CAP_PER_SECTION) ? "" : "none";
      });
      const moreBtn = showAllBtnFor(grid);
      if(capped && visibleInGrid > CAP_PER_SECTION){
        const label = grid.previousElementSibling.textContent.trim();
        moreBtn.innerHTML = `Show all <b>${visibleInGrid}</b> — ${label} ↓`;
        moreBtn.style.display = "";
      } else moreBtn.style.display = "none";
      if(visibleInGrid > 0) anyVisible = true;
      else { grid.previousElementSibling.style.display = "none"; grid.style.display = "none"; }
    } else {
      const moreBtn = grid.nextElementSibling;
      if(moreBtn && moreBtn.classList.contains("show-all-btn")) moreBtn.style.display = "none";
    }
  });

  const eventsBlock = document.getElementById("eventsGrid");
  const eventsLabel = document.getElementById("eventsLabel");
  const eventsNote = document.getElementById("eventsNote");
  if(eventsBlock){
    // while searching, only events that mention the words stay (a search for "pizza" used to list every event)
    const words = wordsOf(plain(query));
    let eventsShown = 0;
    eventsBlock.querySelectorAll(".help-card").forEach(card=>{
      const text = wordsOf(plain(card.textContent));
      const match = words.every(w => text.some(t => t.startsWith(w)));
      card.style.display = match ? "" : "none";
      if(match) eventsShown++;
    });
    const showEvents = eventsShown > 0 && (!openNowOnly || active === "events") && (active === "all" || active === "events" || (activeGroupCats && activeGroupCats.includes("events")));
    [eventsBlock, eventsLabel, eventsNote].forEach(el => { if(el) el.style.display = showEvents ? "" : "none"; });
    if(showEvents) anyVisible = true;
  }

  emptyState.style.display = anyVisible ? "none" : "block";
  emptyState.textContent = active === "favorites" && !anyVisible
    ? "No favorites saved yet — tap the ★ on any listing to save it here."
    : (!anyVisible && anyHiddenByOpenNowOnly)
      ? (HOLIDAY_TEXT ? "It's a holiday, and nothing matching is sure to be open — try unchecking \"Open now only\" and call ahead." : "Nothing matching is open right now — try unchecking \"Open now only,\" or check back later.")
      : "No matches — try a different search or category.";
  listView.style.display = anyVisible ? "" : "none";
}

tabs.forEach(tab=>{
  tab.addEventListener("click", ()=>{
    tabs.forEach(t=>t.classList.remove("active"));
    tab.classList.add("active");
    applyFilter();
    document.querySelector("main").scrollIntoView({ behavior: "smooth", block: "start" });
  });
});
try { applyFilter(); } catch (err) {} // first load: apply the "All" view cap + Show-all buttons
// Suggestion list under a text box (the search box and "Which listing?" on the feedback form)
function showSuggestions(input, dropdown, onPick){
  const query = input.value.trim();
  const list = query.length < 2 ? [] : findListings(query).slice(0, 6);
  dropdown.innerHTML = list.map(p => `
    <div class="base-suggest-item" data-id="${p.id}">
      <span class="bsi-icon">${catIcon(p.cat)}</span>
      <span>${esc(p.name)}</span>
    </div>
  `).join("");
  dropdown.style.display = list.length ? "block" : "none";
  dropdown.querySelectorAll(".base-suggest-item").forEach((item, i) => {
    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      input.value = list[i].name;
      dropdown.style.display = "none";
      onPick(list[i]);
    });
  });
}
function updateBaseSuggestions(){
  showSuggestions(document.getElementById("searchBox"), document.getElementById("baseSuggestDropdown"), applyFilter);
}

const searchBoxEl = document.getElementById("searchBox");
searchBoxEl.addEventListener("input", () => { applyFilter(); updateBaseSuggestions(); });
searchBoxEl.addEventListener("focus", () => { if(searchBoxEl.value.trim().length >= 2) updateBaseSuggestions(); });
document.addEventListener("click", (e) => {
  if(!e.target.closest(".base-suggest-dropdown") && e.target !== searchBoxEl){
    document.getElementById("baseSuggestDropdown").style.display = "none";
  }
});
searchBoxEl.addEventListener("keydown", (e) => {
  if(e.key === "Escape") document.getElementById("baseSuggestDropdown").style.display = "none";
});

// "Near me" — real distance from the visitor's actual location, not the
// fixed base reference point. Opt-in only (requires a location permission
// prompt), and falls back gracefully to the normal sort if denied/unavailable.
function haversineKm(lat1, lng1, lat2, lng2){
  const R = 6371;
  const toRad = deg => deg * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

document.getElementById("sortSelect").addEventListener("change", (e) => {
  if(e.target.value === "nearme"){
    if(userLocation){
      nearMeActive = true;
      renderCards();
      applyFilter();
      return;
    }
    if(!navigator.geolocation){
      alert("Your browser doesn't support location access. Sorting by closest to " + BASE.near + " instead.");
      e.target.value = "distance";
      return;
    }
    e.target.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        nearMeActive = true;
        e.target.disabled = false;
        renderCards();
        applyFilter();
      },
      () => {
        alert("Couldn't get your location — check your browser's location permission. Sorting by closest to " + BASE.near + " instead.");
        e.target.value = "distance";
        e.target.disabled = false;
      },
      { timeout: 10000 }
    );
    return;
  }
  nearMeActive = false;
  renderCards();
  applyFilter();
});
document.getElementById("openNowOnly").addEventListener("change", applyFilter);

// North/South area filter (Camp Pendleton)
const areaTabs = document.querySelectorAll(".area-tab");
areaTabs.forEach(tab=>{
  tab.addEventListener("click", ()=>{
    areaTabs.forEach(t=>t.classList.remove("active"));
    tab.classList.add("active");
    applyFilter();
  });
});

// Base picker dropdown
const basePicker = document.getElementById("basePicker");
const baseDropdown = document.getElementById("baseDropdown");
basePicker.addEventListener("click", (e)=>{ baseDropdown.classList.toggle("open"); e.stopPropagation(); });
document.addEventListener("click", ()=> baseDropdown.classList.remove("open"));

// "Which listing?" autocomplete on the feedback form
function updateFeedbackListingSuggestions(){
  const idBox = document.getElementById("fListingId");
  idBox.value = ""; // typing without picking a suggestion clears the linked id
  showSuggestions(document.getElementById("fListing"), document.getElementById("feedbackListingDropdown"), (p) => { idBox.value = p.id; });
}
const fListingEl = document.getElementById("fListing");
if(fListingEl){
  fListingEl.addEventListener("input", updateFeedbackListingSuggestions);
  fListingEl.addEventListener("focus", () => { if(fListingEl.value.trim().length >= 2) updateFeedbackListingSuggestions(); });
  document.addEventListener("click", (e) => {
    if(!e.target.closest("#feedbackListingDropdown") && e.target !== fListingEl){
      document.getElementById("feedbackListingDropdown").style.display = "none";
    }
  });
}

// Feedback form — goes to the server, never to the visitor's mail app
const feedbackForm = document.getElementById("feedbackForm");
const feedbackButton = document.getElementById("fSubmit"), feedbackMsg = document.getElementById("fMsg");
const feedbackHuman = humanCheck("feedback-turnstile-widget", feedbackButton, feedbackMsg);
feedbackForm.addEventListener("submit", (e)=>{
  e.preventDefault();
  const field = (id) => document.getElementById(id).value.trim();
  if(!field("fMessage")){ formMessage(feedbackMsg, "Please enter a message.", "error"); return; }
  sendForm({
    human: feedbackHuman, button: feedbackButton, msg: feedbackMsg, url: "/api/feedback",
    body: { base: CURRENT_BASE_KEY, type: field("fType"), name: field("fName"), email: field("fEmail"), message: field("fMessage"), listingName: field("fListing"), listingId: field("fListingId") },
    busy: "Sending…", done: "Thanks — your message has been sent.",
    onSent: () => { feedbackForm.reset(); document.getElementById("fListingId").value = ""; },
  });
});

// "Claim / report" on a listing page links here with ?claim=<id> — prefill the feedback form
(function(){
  const cid = new URLSearchParams(location.search).get("claim");
  const pl = cid && LISTINGS.find(x => x.id === cid);
  if(!pl) return;
  claimListing(pl.name, pl.id);
  const fs = document.getElementById("feedback-section");
  if(fs) fs.scrollIntoView({ block:"start" });
})();

// First-visit welcome — shows once ever
const welcomeOverlay = document.getElementById("welcomeOverlay");
if(!readStore("military_onboarding_seen", false)){ welcomeOverlay.classList.remove("hidden"); }
function dismissWelcome(){
  welcomeOverlay.classList.add("hidden");
  writeStore("military_onboarding_seen", 1);
}
document.getElementById("welcomeDismissBtn").addEventListener("click", dismissWelcome);
welcomeOverlay.addEventListener("click", (e) => { if(e.target === welcomeOverlay) dismissWelcome(); });
document.addEventListener("keydown", (e) => {
  if(e.key === "Escape" && !welcomeOverlay.classList.contains("hidden")) dismissWelcome();
});

// ---- Map view (Leaflet + OpenStreetMap tiles) ----
// If the map library is blocked or down, only the map is missing: lists, legend and forms keep working.
const map = typeof L === "undefined" ? null : L.map('leafletMap').setView(BASE.map.center, BASE.map.zoom);
window.leafletMapInstance = map;

// Track markers individually per category so the legend can toggle them reliably
const markersByCat = {};
Object.keys(CAT_LABELS).forEach(cat=>{ markersByCat[cat] = []; });

function drawMap(){
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 18
  }).addTo(map);

  LISTINGS.forEach(p=>{
    const marker = L.circleMarker([p.lat, p.lng], { radius: 6, color: "#fff", weight: 1, fillColor: catPin(p.cat), fillOpacity: 0.9 });
    const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
    const far = p.dist === 0 ? BASE.onBase : `${BASE.unit === "mi" ? milesFrom(p.dist) + " mi" : p.dist.toFixed(1) + " km"} from ${refName(p)}`;
    marker.bindPopup(`<b>${esc(p.name)}</b><br>${esc(CAT_LABELS[p.cat])} · ${far}<br><a href="${dirUrl}" target="_blank" rel="noopener">Get directions →</a>`);
    marker.addTo(map);
    markersByCat[p.cat].push(marker);
  });

  // Reference point marker(s): always visible, not part of the legend toggles
  BASE.map.markers.forEach(m=>{
    L.marker(m.at, {
      title: m.title,
      icon: L.divIcon({ className: '', html: '<div style="background:#182420;width:14px;height:14px;border-radius:50%;border:2px solid #D9A24C;"></div>', iconSize:[14,14] })
    }).addTo(map).bindPopup(`<b>${m.title}</b><br>${m.note}`);
  });
}
if(map) drawMap();
else document.getElementById("leafletMap").innerHTML = '<p style="padding:18px;">The map couldn\'t load just now. Every listing still has a Directions button.</p>';

// ---- Legend ----
const legendItems = document.getElementById("legendItems");
Object.keys(CAT_LABELS).forEach(cat=>{
  const count = LISTINGS.filter(p=>p.cat===cat).length;
  if(count === 0) return;
  const color = catPin(cat);
  const label = document.createElement("label");
  label.className = "legend-item";
  label.innerHTML = `<input type="checkbox" checked data-cat="${cat}"><span class="legend-swatch" style="background:${color}"></span><span>${CAT_LABELS[cat]} (${count})</span>`;
  legendItems.appendChild(label);
});

function setCategoryVisible(cat, visible){
  markersByCat[cat].forEach(marker=>{
    if(visible){
      if(!map.hasLayer(marker)) marker.addTo(map);
    } else {
      if(map.hasLayer(marker)) map.removeLayer(marker);
    }
  });
}

legendItems.addEventListener("change", (e)=>{
  if(e.target.type !== "checkbox") return;
  const cat = e.target.dataset.cat;
  const item = e.target.closest(".legend-item");
  setCategoryVisible(cat, e.target.checked);
  item.classList.toggle("off", !e.target.checked);
});
document.getElementById("legendAllBtn").addEventListener("click", ()=>{
  const checkboxes = legendItems.querySelectorAll('input[type="checkbox"]');
  const anyChecked = Array.from(checkboxes).some(c => c.checked);
  const newState = !anyChecked;
  checkboxes.forEach(cb=>{
    cb.checked = newState;
    setCategoryVisible(cb.dataset.cat, newState);
    cb.closest(".legend-item").classList.toggle("off", !newState);
  });
});
