// ===== Open Now / Closed Now — shared by every base page, listing.html and search.html.
// Parses the free-text `hours` field of a listing. Conservative by design: any
// format it can't confidently read (prose, "by appointment", "varies", ...) is
// skipped (no badge) rather than risk showing wrong info.
//
// Supported, e.g.:
//   "Mon-Fri 9:00-17:00 · Sat 10-14 · Closed Sun"
//   "Daily 11-21/22"                 (closes 21 or 22 → Open only when sure)
//   "Mon–Wed & Fri 8:00–12:30, 13:30–16:00 · Thu 9–16"
//   "Tue–Thu 11:00–14:00 & 17:00–21:00 · Closed Sun–Mon"
//   "Mon–Fri 9–17 · Closed weekends & US holidays"
//   "Closed Mon · 11:00–21:00 other days"
//   "Daily 9:00–18:00 (Apr–Oct) · 9:00–17:00 (Nov–Mar)"
//   "Daily 9:00–17:00 (Apr–Oct) · Closed Nov–Mar"          "Daily 9:00–17:00 · Closed Dec 30–Jan 3"
//   "Apr–Oct: Mon–Sat 9:00–17:00 · Sun 10:00–17:00 · Nov–Mar: Sat 10:00–14:00"
//   "Daily 10:00–23:00 · Closed 2nd & 4th Sun"             (big stores in Korea)
//   "1st Sun of the month 11:00–17:00"                     "Tue & Thu 10:00–17:00 · 2nd & 4th Sat 10:00–16:00"
//   "Mon 5-24 · Tue-Thu 24hrs · Sat open 24 hours"
//   "Office: Mon–Fri 9:30–18:00"      (a single leading label is dropped)
//
// A time range is stored as [start, end] in minutes from midnight (end may pass
// 24*60 for after-midnight closing). When a listing gives alternatives
// ("11-20/22", "10/12-2") the range is [hardStart, hardEnd, softStart, softEnd]:
// inside hard → Open; inside soft but not hard → no badge (unsure).
//
// Holidays: on public holidays regular hours don't hold. Pages ask openState(), never getOpenStatus()
// directly, so a closed supermarket is not called "Open now" on New Year's Day (second half of this file).
//
// Edit ONLY this file — the pages load it with <script src="/hours.js">.
// checks/check-static.js unit-tests it and runs it over every listing.
const DAY_ABBR_MAP = {
  sun:0, sunday:0, mon:1, monday:1, tue:2, tues:2, tuesday:2, wed:3, wednesday:3,
  thu:4, thur:4, thurs:4, thursday:4, fri:5, friday:5, sat:6, saturday:6
};
const MONTH_ABBR_MAP = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, sept:8, oct:9, nov:10, dec:11 };
const HOLIDAYS = 7; // the "weekday" that holds a place's own holiday hours, if it gives any
const HOURS_UNCERTAINTY_MARKERS = ["check ahead", "vary", "varies", "call ahead", "call for", "by booking", "by appointment", "by arrangement", "seasonal", "check ", "midday break", "morning", "afternoon", "evening", "eve hours", "eve.", "contact for hours", "sunset", "sunrise", "dawn", "dusk"];

function parseDayToken(token){
  token = token.trim().toLowerCase();
  return DAY_ABBR_MAP[token] !== undefined ? DAY_ABBR_MAP[token] : null;
}
function parseDaySpec(spec){
  spec = spec.trim().toLowerCase();
  if (spec === "daily" || spec === "every day" || spec === "open") return [0,1,2,3,4,5,6];
  // "Sat, Sun & holidays", "weekends, US and Korean holidays" → day 7 stands for holidays
  const holidays = /\bholidays?\b/.test(spec);
  spec = spec.replace(/(?:,|&|\band\b)?[a-z.\s]*\bholidays?\b/g, "");
  spec = spec.replace(/\s*(?:&|\band\b)\s*/g, ",");
  const days = new Set();
  for (let part of spec.split(",")) {
    part = part.trim();
    if (!part) continue;
    if (part === "weekends" || part === "weekend") { days.add(0); days.add(6); continue; }
    if (part === "weekdays") { [1,2,3,4,5].forEach(d => days.add(d)); continue; }
    if (part.includes("/")) {
      for (const sp of part.split("/")) {
        const d = parseDayToken(sp);
        if (d === null) return null;
        days.add(d);
      }
    } else if (/[–-]/.test(part)) {
      const rangeParts = part.split(/[–-]/).map(s=>s.trim()).filter(Boolean);
      if (rangeParts.length !== 2) return null;
      const start = parseDayToken(rangeParts[0]);
      const end = parseDayToken(rangeParts[1]);
      if (start === null || end === null) return null;
      let i = start;
      while (true) { days.add(i); if (i === end) break; i = (i + 1) % 7; }
    } else {
      const d = parseDayToken(part);
      if (d === null) return null;
      days.add(d);
    }
  }
  if (holidays) days.add(HOLIDAYS);
  return days.size ? Array.from(days) : null;
}
function parseTimeToken(token){
  const m = token.trim().match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  if (hour > 24 || minute > 59 || (hour === 24 && minute > 0)) return null;
  return hour * 60 + minute;
}
// "20/21" → [1200, 1260]
function parseTimeAlternatives(token){
  const out = [];
  for (const t of token.split("/")) {
    const v = parseTimeToken(t);
    if (v === null) return null;
    out.push(v);
  }
  return out.length ? out : null;
}
function parseTimeRanges(spec){
  const ranges = [];
  for (let group of spec.split(/\s*(?:,|&|\band\b)\s*/)) {
    group = group.trim();
    if (!group) continue;
    const parts = group.split(/[–-]/).map(s => s.trim()).filter(Boolean);
    if (parts.length !== 2) return null;
    const starts = parseTimeAlternatives(parts[0]);
    const ends = parseTimeAlternatives(parts[1]);
    if (!starts || !ends) return null;
    const hardStart = Math.max(...starts), softStart = Math.min(...starts);
    const endsAbs = ends.map(e => (e <= hardStart ? e + 24*60 : e));
    const hardEnd = Math.min(...endsAbs), softEnd = Math.max(...endsAbs);
    if (hardStart === softStart && hardEnd === softEnd) {
      if (hardStart === hardEnd) return null; // "24–0"
      ranges.push([hardStart, hardEnd]);
    }
    else ranges.push([hardStart, hardEnd, softStart, softEnd]);
  }
  return ranges.length ? ranges : null;
}
// "Mar–Oct", "Mar, Apr & Oct", "Dec 30–Jan 3", "Dec 24–25", "Summer" → is today inside it? null = not a period, "unknown" = today isn't given
function periodContains(text, month, monthDay){
  const parts = text.trim().split(/\s*(?:,|&|\band\b)\s*|\s{2,}/);
  if (parts.length > 1) {
    const inside = parts.map(p => periodContains(p, month, monthDay));
    return inside.includes(null) ? null : inside.includes("unknown") ? "unknown" : inside.includes(true);
  }
  const word = text.trim().toLowerCase();
  if (word === "summer" || word === "winter") { // no months given: sure in June–August and December–February, in between nobody knows
    const now = [5, 6, 7].includes(month) ? "summer" : [11, 0, 1].includes(month) ? "winter" : "";
    return now ? word === now : "unknown";
  }
  const m = word.match(/^([a-z]{3})[a-z]*\.?\s*(\d{1,2})?(?:\s*[–-]\s*(?:([a-z]{3})[a-z]*\.?)?\s*(\d{1,2})?)?$/);
  if (!m) return null;
  const a = MONTH_ABBR_MAP[m[1]], b = m[3] ? MONTH_ABBR_MAP[m[3]] : a;
  if (a === undefined || b === undefined) return null;
  if (month === undefined || ((m[2] || m[4]) && monthDay === undefined)) return "unknown";
  const start = a * 32 + (+m[2] || 1), end = b * 32 + (+m[4] || (m[3] || !m[2] ? 31 : +m[2])), now = month * 32 + (monthDay || 15);
  return start <= end ? now >= start && now <= end : now >= start || now <= end;
}
// "2nd & 4th Sun", "1st Sunday of the month": { day, today: is this week's the one (null = today isn't given), rest: what follows }, or null
function nthDay(text, monthDay){
  const m = text.trim().match(/^((?:\d(?:st|nd|rd|th)\s*(?:,|&|\band\b)?\s*)+)([a-z]+?)s?(?:\s+of\s+(?:the|each|every)\s+month)?(?:\s*(?:,|&|\band\b)\s*|\s+(?=\d)|$)(.*)$/i);
  const day = m && parseDayToken(m[2]);
  if (!m || day === null) return null;
  return { day, today: monthDay === undefined ? null : m[1].includes(String(Math.ceil(monthDay / 7))), rest: m[3].trim() };
}
const SEASON_WORDS = /\b(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec|January|February|March|April|August|September|October|November|December|[Ww]inter|[Ss]ummer|[Ss]pring|[Aa]utumn|[Ss]eason)\b/;
// month: 0–11 and monthDay: 1–31 are needed only for texts that name months or dates; without them those return null
function parseHoursString(hoursStr, month, monthDay){
  if (!hoursStr) return null;
  let str = String(hoursStr).trim();
  const lowerStr = str.toLowerCase();
  for (const marker of HOURS_UNCERTAINTY_MARKERS) {
    if (lowerStr.includes(marker)) return null;
  }
  if (/^open 24 hours/i.test(str) || /^(?:open\s+)?(?:24\/7|24\s*hrs?|24 hours)$/i.test(str)) return { type: "always_open" };
  // a single leading label: "Office: Mon–Fri ...", "Leasing office: ...", "Office Mon–Fri ..."
  str = str.replace(/^([a-z][a-z .\/-]{0,30}):\s*(?=(?:mon|tue|wed|thu|fri|sat|sun|daily)\b)/i, (all, text) => periodContains(text) === null ? "" : all) // not "Winter:" or "May:"
           .replace(/^office\s+(?=(?:mon|tue|wed|thu|fri|sat|sun|daily)\b)/i, "");
  // "Tue-Thu 24hrs", "Sat open 24 hours" → 0-24
  str = str.replace(/\b(?:open\s+)?24\s*(?:hours|hrs|h)\b|\b24\/7\b/gi, "0-24");
  // notes in parentheses must not be split apart below
  str = str.replace(/\([^)]*\)/g, m => m.replace(/[,·]/g, " "));
  // "Mon-Fri 7:00-21:00, Sat 10-16" → comma after a time and before a word starts a new group; "Closed Apr 12–16, Apr 19–23" stays together
  str = str.replace(/(\d)\s*,\s*(?=[a-z])(?!(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d)/gi, "$1 · ");
  const groups = str.split(/\s*·\s*|\s+\.\s+/).map(g=>g.trim()).filter(Boolean);
  if (!groups.length) return null;
  const schedule = {};
  const fromGeneric = {};
  const closedDays = new Set(), onSomeWeeks = new Set();
  let closedOther = false, otherRanges = null, prevDays = null, closedNow = false;
  let label = null, withSeason = 0, withoutSeason = 0;
  for (let group of groups) {
    // A season in front ("Apr–Oct: Mon–Fri 9–17 · Sat 10–14") holds until the next one, a season behind ("… (Apr–Oct)") for its group.
    // Other notes in parentheses are dropped, unless they speak of a season that can't be read ("to 16:00 in winter"): then nobody knows.
    group = group.replace(/^([^:]{3,20}?):\s*(?=[a-z]|\d(?:st|nd|rd|th)\b)/i, (all, text) => {
      const inside = periodContains(text, month, monthDay);
      if (inside === null) return all;
      label = inside; return "";
    });
    let skip = label === "unknown" ? "unknown" : label === false, seasonal = label !== null;
    group = group.replace(/\(([^)]*)\)/g, (_, inner) => {
      const inside = periodContains(inner, month, monthDay);
      if (inside !== null) seasonal = true;
      if (inside === "unknown" || (inside === null && SEASON_WORDS.test(inner))) skip = "unknown";
      else if (inside === false && !skip) skip = true;
      return "";
    }).trim();
    if (skip === "unknown") return null;
    const closedMatch = group.match(/^closed\s+(.+)$/i);
    if (closedMatch) {
      if (/^other days$/i.test(closedMatch[1].trim())) { closedOther = true; continue; }
      const inside = periodContains(closedMatch[1], month, monthDay); // "Closed Nov–Mar"
      if (inside === "unknown") return null;
      if (inside !== null) { closedNow = closedNow || inside; continue; }
      if (skip) continue;
      let days = closedMatch[1];
      const nth = nthDay(days, monthDay); // "Closed 2nd & 4th Sun", "Closed 3rd Wed, Sat–Sun & US holidays"
      if (nth) {
        if (nth.today === null) return null;
        if (nth.today) closedDays.add(nth.day);
        if (!nth.rest) continue;
        days = nth.rest;
      }
      const dayIndices = parseDaySpec(days);
      if (dayIndices === null) return null;
      for (const d of dayIndices) closedDays.add(d);
      continue;
    }
    const otherMatch = group.match(/^(.*\d.*?)\s+other days$/i);
    if (otherMatch) {
      const tr = parseTimeRanges(otherMatch[1]);
      if (tr === null) return null;
      otherRanges = tr;
      continue;
    }
    const some = nthDay(group, monthDay); // "1st Sun of the month 11:00–17:00", "2nd & 4th Sat 10:00–16:00": closed on the others
    if (some) {
      const timeRanges = parseTimeRanges(some.rest);
      if (some.today === null || timeRanges === null) return null;
      if (seasonal) withSeason++; else withoutSeason++;
      if (skip) continue;
      onSomeWeeks.add(some.day);
      if (!some.today) continue;
      if (fromGeneric[some.day]) { schedule[some.day] = []; delete fromGeneric[some.day]; }
      schedule[some.day] = (schedule[some.day] || []).concat(timeRanges);
      continue;
    }
    const digitMatch = group.match(/\d/);
    if (!digitMatch) return null;
    let daySpec = group.slice(0, digitMatch.index).trim();
    const timeSpec = group.slice(digitMatch.index).trim();
    let dayIndices;
    if (!daySpec) {
      // "· 10:00–17:00 (Nov–Feb)" continues the previous group's days
      if (!seasonal || !prevDays) return null;
      dayIndices = prevDays;
    } else {
      dayIndices = parseDaySpec(daySpec);
    }
    if (dayIndices === null) return null;
    prevDays = dayIndices;
    if (seasonal) withSeason++; else withoutSeason++;
    if (skip) continue;
    const timeRanges = parseTimeRanges(timeSpec);
    if (timeRanges === null) return null;
    const generic = dayIndices.length === 7 && /^(daily|every day|open)$/i.test(daySpec);
    for (const d of dayIndices) {
      // a specific day overrides an earlier "Daily": "Daily 8-24 · Sun 9-22"
      if (!generic && fromGeneric[d]) { schedule[d] = []; delete fromGeneric[d]; }
      if (generic && schedule[d] && !fromGeneric[d]) continue;
      schedule[d] = (schedule[d] || []).concat(timeRanges);
      if (generic) fromGeneric[d] = true;
    }
  }
  if (withSeason && withoutSeason) return null; // "Mon–Sat 9–17 · Sun 10–17 (Apr–Oct)": is that Mon–Sat all year?
  if (otherRanges) {
    for (let d = 0; d < 7; d++) if (!schedule[d] && !closedDays.has(d)) schedule[d] = otherRanges.slice();
  }
  for (const d of onSomeWeeks) if (!schedule[d]) schedule[d] = [];
  for (const d of closedDays) schedule[d] = [];
  if (closedOther) for (let d = 0; d < 7; d++) if (!schedule[d]) schedule[d] = [];
  if (closedNow) for (let d = 0; d < 7; d++) schedule[d] = [];
  if (!Object.keys(schedule).length) return null;
  return { type: "schedule", schedule, closedForSeason: closedNow };
}
// { day (0 = Sunday), minutes since midnight, month (0–11), monthDay, date (day number, see dayNumber) } at the base
function getNowInTimeZone(timeZone, when){
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit", year: "numeric", month: "numeric", day: "numeric"
  }).formatToParts(when || new Date());
  const dayMap = { sun:0, mon:1, tue:2, wed:3, thu:4, fri:5, sat:6 };
  const weekday = parts.find(p => p.type === "weekday").value.toLowerCase().slice(0,3);
  const hour = parseInt(parts.find(p => p.type === "hour").value, 10) % 24;
  const minute = parseInt(parts.find(p => p.type === "minute").value, 10);
  const month = parseInt(parts.find(p => p.type === "month").value, 10) - 1;
  const monthDay = parseInt(parts.find(p => p.type === "day").value, 10);
  const date = dayNumber(parseInt(parts.find(p => p.type === "year").value, 10), month + 1, monthDay);
  return { day: dayMap[weekday], minutes: hour * 60 + minute, month, monthDay, date };
}
// Is it open at `minutes`, by today's hours and last night's (which may run past midnight)? true, false, or null = can't tell
function statusAt(today, lastNight, minutes){
  let unsure = false;
  const test = (r, t) => {
    const hs = r[0], he = r[1], ss = r.length > 2 ? r[2] : hs, se = r.length > 2 ? r[3] : he;
    if (t >= hs && t < he) return true;
    if (t >= ss && t < se) unsure = true;
    return false;
  };
  for (const r of lastNight || []) if (test(r, minutes + 24*60)) return true;
  if (!today) return null; // today isn't listed → don't guess
  for (const r of today) if (test(r, minutes)) return true;
  return unsure ? null : false;
}
// Regular hours only, blind to holidays: true = open, false = closed, null = don't know.
// `now` is optional — tests pass a fixed one. Pages use openState() below.
function getOpenStatus(hoursStr, timeZone, now){
  now = now || getNowInTimeZone(timeZone);
  const parsed = parseHoursString(hoursStr, now.month, now.monthDay);
  if (!parsed) return null;
  if (parsed.type === "always_open") return true;
  return statusAt(parsed.schedule[now.day], parsed.schedule[(now.day + 6) % 7], now.minutes);
}

// ===== Holidays =====
// On a holiday the hours of the weekday don't hold. openState() goes through every timetable a place may have today: if they all
// agree, the page says "Open now" or "Closed now", if not, it says "Holiday hours" instead of guessing.
// Off base the public holidays of the country count (in Germany: of the state), on base (onBase:true in the data file) the US ones:
// a German holiday is a normal day at the commissary, and Presidents' Day is one at a German bakery.
// The days are worked out by rule, so nothing has to be updated every year. checks/holidays-tests.js holds the official lists.
const HOLIDAY_REGION = {
  ramstein: "DE-RP", stuttgart: "DE-BW", wiesbaden: "DE-HE", yokota: "JP", humphreys: "KR",
  fortbragg: "US", camppendleton: "US", norfolk: "US", campbell: "US",
};
const OFFICES = ["banking", "services", "legal", "schools", "education", "community"];
const DOCTORS_AND_OFFICES = [...OFFICES, "health"];
const LOCAL_STAFF = ["banking", "services", "legal", "education", "community", "housing", "auto"]; // offices on base with local employees
const STAFFED = ["grocery", "shopping", "restaurant", "fitness"]; // even those that never close may close on a big holiday
// By law German shops and workshops rest on public holidays as they do on Sundays
const GERMAN_REST_DAYS = [...DOCTORS_AND_OFFICES, "grocery", "shopping", "furniture", "phone", "cars", "auto", "tailor", "pets"];
// Seollal, Buddha's Birthday and Chuseok follow the moon
const KOREAN_MOON_DAYS = {
  2026: "2-17 5-24 9-25", 2027: "2-7 5-13 9-15", 2028: "1-27 5-2 10-3", 2029: "2-13 5-20 9-22", 2030: "2-3 5-9 9-12",
  2031: "1-23 5-28 10-1", 2032: "2-11 5-16 9-19", 2033: "1-31 5-6 9-8", 2034: "2-19 5-25 9-27", 2035: "2-8 5-15 9-16",
  2036: "1-28 5-3 10-4", 2037: "2-15 5-22 9-24", 2038: "2-4 5-11 9-13", 2039: "1-24 4-30 10-2", 2040: "2-12 5-18 9-21",
};

// Days are counted from 1 January 1970, a Thursday; months are 1–12 here
function dayNumber(year, month, day){ return Math.round(Date.UTC(year, month - 1, day) / 864e5); }
function weekdayOf(date){ return (date + 4) % 7; }
// The first, second … Monday (weekday 1) of a month; nth = 5 means the last one
function nthWeekday(year, month, weekday, nth){
  const first = dayNumber(year, month, 1), date = first + (weekday - weekdayOf(first) + 7) % 7 + 7 * (nth - 1);
  return date < dayNumber(year, month + 1, 1) ? date : date - 7;
}
function easterSunday(year){
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return dayNumber(year, Math.floor(n / 31), n % 31 + 1);
}

// All holidays of a year as { day number: { name, kind } }. kind:
//   ""        anything may be closed
//   "eve"     the same, and nobody says when it closes (a place's own "holidays" hours don't cover it)
//   "sunday"  Japan and Korea: offices and doctors close, shops, restaurants and sights are open, maybe with Sunday hours
//   "minor"   US: only offices and places on base close
const holidayYears = {};
function holidaysOf(region, year){
  if (!region) return {}; // a base nobody told us about: the checks refuse it, the page still works
  const key = region + " " + year;
  if (holidayYears[key]) return holidayYears[key];
  const days = {}, rank = { minor: 1, sunday: 1, eve: 2, "": 3 };
  const add = (date, name, kind = "") => { if (!days[date] || rank[kind] > rank[days[date].kind]) days[date] = { name, kind }; };
  const on = (month, day, name, kind) => add(dayNumber(year, month, day), name, kind);
  const nth = (n, month, weekday, name, kind) => add(nthWeekday(year, month, weekday, n), name, kind);
  const easter = easterSunday(year), state = region.slice(3);

  if (region === "US") {
    for (const [month, day, name, kind] of [[1, 1, "New Year's Day"], [6, 19, "Juneteenth", "minor"], [7, 4, "Independence Day"], [11, 11, "Veterans Day", "minor"], [12, 25, "Christmas Day"]]) {
      const date = dayNumber(year, month, day), weekday = weekdayOf(date);
      add(date, name, kind);
      if (weekday === 6 && date > dayNumber(year, 1, 1)) add(date - 1, name + " (observed)", "minor");
      if (weekday === 0) add(date + 1, name + " (observed)", "minor");
    }
    if (weekdayOf(dayNumber(year + 1, 1, 1)) === 6) on(12, 31, "New Year's Day (observed)", "minor");
    nth(3, 1, 1, "Martin Luther King Jr. Day", "minor"); nth(3, 2, 1, "Presidents' Day", "minor"); nth(5, 5, 1, "Memorial Day");
    nth(1, 9, 1, "Labor Day"); nth(2, 10, 1, "Columbus Day", "minor"); nth(4, 11, 4, "Thanksgiving");
    add(easter, "Easter Sunday"); // not a federal holiday, but many stores close
  }
  if (region.startsWith("DE")) {
    on(1, 1, "New Year's Day"); on(5, 1, "Labor Day (May 1)"); on(10, 3, "German Unity Day"); on(12, 25, "Christmas Day"); on(12, 26, "the Second Day of Christmas");
    add(easter - 2, "Good Friday"); add(easter + 1, "Easter Monday"); add(easter + 39, "Ascension Day"); add(easter + 50, "Whit Monday"); add(easter + 60, "Corpus Christi");
    if (state === "BW") on(1, 6, "Epiphany");
    if (state !== "HE") on(11, 1, "All Saints' Day");
  }
  if (region.startsWith("DE") || region === "US") { on(12, 24, "Christmas Eve", "eve"); on(12, 31, "New Year's Eve", "eve"); }
  if (region === "JP") {
    const equinox = (start) => Math.floor(start + 0.242194 * (year - 1980)) - Math.floor((year - 1980) / 4); // right until 2099
    on(2, 11, "National Foundation Day", "sunday"); on(2, 23, "the Emperor's Birthday", "sunday"); on(4, 29, "Showa Day", "sunday");
    on(5, 3, "Constitution Day", "sunday"); on(5, 4, "Greenery Day", "sunday"); on(5, 5, "Children's Day", "sunday"); on(8, 11, "Mountain Day", "sunday");
    on(11, 3, "Culture Day", "sunday"); on(11, 23, "Labor Thanksgiving Day", "sunday"); on(1, 1, "New Year's Day");
    on(3, equinox(20.8431), "Vernal Equinox Day", "sunday"); on(9, equinox(23.2488), "Autumnal Equinox Day", "sunday");
    nth(2, 1, 1, "Coming of Age Day", "sunday"); nth(3, 7, 1, "Marine Day", "sunday"); nth(3, 9, 1, "Respect for the Aged Day", "sunday"); nth(2, 10, 1, "Sports Day", "sunday");
    const own = Object.keys(days).map(Number);
    for (const date of own) if (weekdayOf(date) === 0) { let next = date + 1; while (own.includes(next)) next++; add(next, days[date].name + " (observed)", "sunday"); }
    for (const date of own) if (own.includes(date + 2)) add(date + 1, "Citizens' Holiday", "sunday"); // a day between two holidays is one too
    for (const [month, day] of [[1, 2], [1, 3], [12, 29], [12, 30], [12, 31]]) on(month, day, "the New Year break", "eve");
  }
  if (region === "KR") {
    const moon = (KOREAN_MOON_DAYS[year] || "").split(" ").filter(Boolean).map(x => dayNumber(year, ...x.split("-").map(Number)));
    const feasts = moon.length ? [[moon[0], "Seollal (Lunar New Year)"], [moon[2], "Chuseok"]] : [];
    const moving = [[3, 1, "Independence Movement Day"], [5, 1, "Labor Day (May 1)"], [5, 5, "Children's Day"], [7, 17, "Constitution Day"], [8, 15, "Liberation Day"], [10, 3, "National Foundation Day"], [10, 9, "Hangeul Day"], [12, 25, "Christmas Day"]]
      .map(([month, day, name]) => [dayNumber(year, month, day), name]).concat(moon.length ? [[moon[1], "Buddha's Birthday"]] : []);
    const instead = []; // holidays that fall on a weekend or on each other get another day off
    for (const [middle, name] of feasts) for (const date of [middle - 1, middle, middle + 1]) { if (weekdayOf(date) === 0 || moving.some(m => m[0] === date)) instead.push([date, name]); add(date, name); }
    for (const [date, name] of moving) { if (weekdayOf(date) % 6 === 0 && !days[date]) instead.push([date, name]); add(date, name, "sunday"); }
    on(1, 1, "New Year's Day"); on(6, 6, "Memorial Day", "sunday");
    for (const [date, name] of instead.sort((a, b) => a[0] - b[0])) { let next = date + 1; while (days[next] || weekdayOf(next) % 6 === 0) next++; add(next, name + " (observed)", "sunday"); }
  }
  return (holidayYears[key] = days);
}
function holidayOn(region, date){ return holidaysOf(region, new Date(date * 864e5).getUTCFullYear())[date] || null; }

// The holiday that upsets this place's hours on that day, or null
function holidayFor(place, baseKey, date){
  const own = holidayOn(HOLIDAY_REGION[baseKey], date);
  if (HOLIDAY_REGION[baseKey] === "US") return own && own.kind === "minor" && !place.onBase && !OFFICES.includes(place.cat) ? null : own;
  const us = holidayOn("US", date);
  if (/\b(?:korean|japanese|german)\b[^·]*\bholiday/i.test(place.hours || "")) return us || own; // "Closed weekends, US and Korean holidays"
  return place.onBase ? us || (LOCAL_STAFF.includes(place.cat) ? own : null) : own;
}

// Every timetable the place may have on that day; [] = closed all day
function possibleHours(place, baseKey, schedule, date){
  const region = HOLIDAY_REGION[baseKey], offBase = !place.onBase, holiday = holidayFor(place, baseKey, date), usual = schedule[weekdayOf(date)], sunday = schedule[0];
  if (!holiday) {
    // Japan and Korea: a place that is closed on Mondays opens on a holiday Monday and stays closed on the Tuesday instead
    if (offBase && (region === "JP" || region === "KR")) for (let day = date - 1; holidayOn(region, day) && holidayOn(region, day).kind !== "eve"; day--) {
      const closingDay = schedule[weekdayOf(day)];
      if (weekdayOf(day) % 6 && closingDay && !closingDay.length) return [usual, []];
    }
    return [usual];
  }
  if (holiday.kind !== "eve" && schedule[HOLIDAYS]) return [schedule[HOLIDAYS]]; // the place says it itself
  if (offBase && holiday.kind === "" && region.startsWith("DE") && GERMAN_REST_DAYS.includes(place.cat)) return [sunday || [], []];
  if (!usual) return [usual]; // not listed on normal days either
  if (offBase && holiday.kind === "sunday") return DOCTORS_AND_OFFICES.includes(place.cat) ? [sunday || [], []] : [usual, sunday];
  if (!usual.length && (region === "US" || place.onBase)) return [usual]; // its closing day anyway
  return [...Object.values(schedule), []];
}

// What a page says about a place right now: "open", "closed", "holiday" (its hours today aren't known) or "" (can't tell)
function openState(place, baseKey, timeZone, now){
  now = now || getNowInTimeZone(timeZone);
  const plan = parseHoursString(place.hours, now.month, now.monthDay);
  if (!plan) return "";
  if (plan.closedForSeason) return "closed";
  const holiday = holidayFor(place, baseKey, now.date), dayAndNight = (ranges) => (ranges || []).some(r => r[0] === 0 && r[1] >= 24*60);
  if (plan.type === "always_open" || [0,1,2,3,4,5,6].every(d => dayAndNight(plan.schedule[d])))
    return holiday && (holiday.kind === "" || holiday.kind === "eve") && STAFFED.includes(place.cat) ? "holiday" : "open";
  const answers = new Set();
  for (const today of possibleHours(place, baseKey, plan.schedule, now.date))
    for (const lastNight of possibleHours(place, baseKey, plan.schedule, now.date - 1)) answers.add(statusAt(today, lastNight, now.minutes));
  if (answers.size === 1) return answers.has(true) ? "open" : answers.has(false) ? "closed" : "";
  return holiday ? "holiday" : "";
}

// For printing: a text with seasons gets a line for each of them, "Apr–Oct: …", "Nov–Mar: …", "Closed Dec 24–26"
function hoursLines(hours){
  const isPeriod = (text) => text && periodContains(text, 0, 1) !== null, lines = [];
  for (const part of String(hours || "").split(/\s*·\s*/)) {
    const front = part.match(/^([^:]{3,20}?):\s*(?=[a-z]|\d(?:st|nd|rd|th)\b)/i), behind = part.match(/\(([^)]*)\)$/), closed = part.match(/^closed\s+(.+)$/i);
    if (!lines.length || [front, behind, closed].some(m => m && isPeriod(m[1]))) lines.push(part);
    else lines[lines.length - 1] += " · " + part;
  }
  return lines;
}
// The same as HTML. Each part is a block of its own, so "Sat–Sun" is never torn from its times at the end of a line
function hoursHTML(hours){
  const block = (text) => `<span style="display:inline-block">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`;
  return hoursLines(hours).map(line => line.split(" · ").map((text, i, all) => block(i < all.length - 1 ? text + " ·" : text)).join(" ")).join("<br>");
}

function openBadge(state){
  return state === "open" ? `<span class="open-badge open">● Open now</span>`
    : state === "closed" ? `<span class="open-badge closed">● Closed now</span>`
    : state === "holiday" ? `<span class="open-badge holiday" title="Regular hours may not apply today">● Holiday hours</span>` : "";
}
// For the listing page: why it doesn't go by the hours next to it. "" if it does
function holidayReason(place, baseKey, timeZone, now){
  now = now || getNowInTimeZone(timeZone);
  const holiday = holidayFor(place, baseKey, now.date), state = openState(place, baseKey, timeZone, now);
  if (!holiday) return "";
  if (state === "holiday") return `It's ${holiday.name}, so these hours may not apply today.`;
  return state === "closed" && getOpenStatus(place.hours, timeZone, now) ? `It's ${holiday.name}, a public holiday.` : "";
}
// One or two sentences for the top of a base page on holidays, "" on normal days
function holidayNotice(baseKey, timeZone, now){
  const region = HOLIDAY_REGION[baseKey], date = (now || getNowInTimeZone(timeZone)).date, own = holidayOn(region, date), us = holidayOn("US", date);
  const it = own ? `It's ${own.name}${region === "US" || us || own.kind === "eve" ? "" : ", a public holiday here"}.` : "";
  if (!own) return us ? `It's ${us.name}. Places on base may be closed or keep different hours.` : "";
  if (region === "US" && own.kind === "minor") return `${it} Banks, offices and places on base may be closed or keep different hours.`;
  if (own.kind === "sunday") return `${it} Banks, offices and doctors off base are closed, and other places may keep Sunday hours.${us ? " Places on base may be closed too." : ""}`;
  if (region.startsWith("DE")) return own.kind === "eve" ? `${it} Shops off base close early, and many other places stay closed, so check before you go.`
    : `${it} Shops off base are closed, and restaurants and sights may keep different hours. ${us ? "Places on base may be closed too." : "On base it's a normal day for most places."}`;
  return `${it} Many places ${region === "US" || us ? "" : "off base "}${own.kind === "eve" ? "close early or stay closed" : "are closed or keep different hours"}, so check before you go.`;
}
