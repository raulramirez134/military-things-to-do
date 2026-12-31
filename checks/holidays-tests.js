// Holidays: the site's own calculation (/hours.js) against the official lists, and what it says about places on those days.
// Used by check-static.js. When a government publishes a new year's list, add it to OFFICIAL.
//   US     opm.gov, federal holidays (the day off, so Friday or Monday when the date is on a weekend)
//   DE-..  dgb.de, table of public holidays by state          JP  cao.go.jp, list of national holidays
//   KR     kasi.re.kr / kasa.go.kr, almanac with the substitute days
const OFFICIAL = {
  US: {
    2027: "01-01 01-18 02-15 05-31 06-18 07-05 09-06 10-11 11-11 11-25 12-24 12-31", 2028: "01-17 02-21 05-29 06-19 07-04 09-04 10-09 11-10 11-23 12-25",
    2029: "01-01 01-15 02-19 05-28 06-19 07-04 09-03 10-08 11-12 11-22 12-25", 2030: "01-01 01-21 02-18 05-27 06-19 07-04 09-02 10-14 11-11 11-28 12-25",
  },
  "DE-RP": { 2027: "01-01 03-26 03-29 05-01 05-06 05-17 05-27 10-03 11-01 12-25 12-26", 2028: "01-01 04-14 04-17 05-01 05-25 06-05 06-15 10-03 11-01 12-25 12-26", 2029: "01-01 03-30 04-02 05-01 05-10 05-21 05-31 10-03 11-01 12-25 12-26" },
  "DE-BW": { 2027: "01-01 01-06 03-26 03-29 05-01 05-06 05-17 05-27 10-03 11-01 12-25 12-26", 2028: "01-01 01-06 04-14 04-17 05-01 05-25 06-05 06-15 10-03 11-01 12-25 12-26", 2029: "01-01 01-06 03-30 04-02 05-01 05-10 05-21 05-31 10-03 11-01 12-25 12-26" },
  "DE-HE": { 2027: "01-01 03-26 03-29 05-01 05-06 05-17 05-27 10-03 12-25 12-26", 2028: "01-01 04-14 04-17 05-01 05-25 06-05 06-15 10-03 12-25 12-26", 2029: "01-01 03-30 04-02 05-01 05-10 05-21 05-31 10-03 12-25 12-26" },
  JP: { 2026: "01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23", 2027: "01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23" },
  KR: { 2027: "01-01 02-06 02-07 02-08 02-09 03-01 05-01 05-03 05-05 05-13 06-06 07-17 07-19 08-15 08-16 09-14 09-15 09-16 10-03 10-04 10-09 10-11 12-25 12-27" },
};
// [base, kind of place, hours, on base?, local date and time, what the site must say]
const SHOP = "Mon–Sat 7:00–22:00", BANK = "Mon–Fri 9:00–16:00 · Closed Sat–Sun", CAFE = "Daily 8:00–18:00", ZOO = "Tue–Sun 9:30–17:00 · Closed Mon";
const PLACES = [
  ["ramstein", "grocery", SHOP, false, "2027-01-01 11:00", "closed"], ["ramstein", "grocery", SHOP, false, "2027-01-02 11:00", "open"], // German shops: closed by law
  ["stuttgart", "grocery", SHOP, false, "2027-01-06 11:00", "closed"], ["ramstein", "grocery", SHOP, false, "2027-01-06 11:00", "open"], ["wiesbaden", "grocery", SHOP, false, "2027-01-06 11:00", "open"], // Epiphany: Stuttgart only
  ["ramstein", "grocery", SHOP, false, "2027-11-01 11:00", "closed"], ["wiesbaden", "grocery", SHOP, false, "2027-11-01 11:00", "open"], // All Saints' Day: not in Hessen
  ["ramstein", "restaurant", CAFE, false, "2027-03-26 11:00", "holiday"], ["ramstein", "restaurant", CAFE, false, "2027-03-26 23:00", "closed"], ["ramstein", "restaurant", CAFE, false, "2027-03-25 11:00", "open"],
  ["ramstein", "shopping", "Mon–Sat 10–19 · Sun 13–18", false, "2027-05-01 11:00", "closed"], ["ramstein", "shopping", "Mon–Sat 10–19 · Sun 13–18", false, "2027-05-01 14:00", "holiday"],
  ["ramstein", "farmers", "Tue & Sat 7:00–13:00", false, "2027-01-01 10:00", ""], // a market that isn't held on that weekday anyway
  ["ramstein", "grocery", "Daily 7:30–21:00", true, "2027-03-26 11:00", "open"], ["ramstein", "grocery", "Daily 7:30–21:00", true, "2027-01-18 11:00", "holiday"], ["ramstein", "grocery", SHOP, false, "2027-01-18 11:00", "open"], // on base the US days count
  ["ramstein", "legal", BANK, true, "2027-03-26 11:00", "holiday"], ["stuttgart", "schools", BANK, true, "2027-01-06 11:00", "open"], ["stuttgart", "schools", BANK, true, "2027-01-18 11:00", "holiday"],
  ["ramstein", "grocery", SHOP, false, "2026-12-24 11:00", "holiday"], ["ramstein", "grocery", SHOP, false, "2026-12-31 18:30", "holiday"], ["ramstein", "grocery", SHOP, false, "2026-12-31 23:00", "closed"],
  ["ramstein", "bars", "Daily 18:00–2:00", false, "2027-01-01 01:00", "holiday"], ["ramstein", "bars", "Daily 18:00–2:00", false, "2027-01-02 01:00", ""], ["ramstein", "bars", "Daily 18:00–2:00", false, "2027-01-02 19:00", "open"], // last night was a holiday
  ["campbell", "restaurant", CAFE, false, "2026-12-25 11:00", "holiday"], ["campbell", "restaurant", CAFE, false, "2027-07-04 11:00", "holiday"], ["campbell", "restaurant", CAFE, false, "2027-11-25 11:00", "holiday"], ["campbell", "restaurant", CAFE, false, "2027-11-26 11:00", "open"],
  ["campbell", "restaurant", CAFE, false, "2027-02-15 11:00", "open"], ["campbell", "banking", BANK, false, "2027-02-15 11:00", "holiday"], ["campbell", "restaurant", CAFE, true, "2027-02-15 11:00", "holiday"], ["norfolk", "banking", BANK, false, "2027-07-05 11:00", "holiday"],
  ["campbell", "museum", ZOO, false, "2027-05-31 11:00", "closed"], // Memorial Day is a Monday, its closing day
  ["norfolk", "grocery", "Open 24 hours", false, "2026-12-25 11:00", "holiday"], ["norfolk", "beaches", "Open 24 hours", false, "2026-12-25 11:00", "open"], ["norfolk", "health", "Emergency department: Daily 24hrs", false, "2026-12-25 11:00", "open"], ["norfolk", "grocery", "Open 24 hours", false, "2027-02-15 11:00", "open"],
  ["yokota", "restaurant", CAFE, false, "2027-01-11 11:00", "open"], ["yokota", "banking", BANK, false, "2027-01-11 11:00", "closed"], ["yokota", "health", "Mon–Sat 8:30–18:00 · Closed Sun", false, "2027-01-11 11:00", "closed"], ["yokota", "restaurant", CAFE, true, "2027-01-11 11:00", "open"],
  ["yokota", "restaurant", CAFE, false, "2026-12-30 11:00", "holiday"], ["yokota", "restaurant", CAFE, false, "2027-01-03 11:00", "holiday"], ["yokota", "restaurant", CAFE, false, "2027-01-04 11:00", "open"], ["yokota", "restaurant", CAFE, true, "2026-12-30 11:00", "open"],
  ["yokota", "tokyo", ZOO, false, "2027-01-11 11:00", "holiday"], ["yokota", "tokyo", ZOO, false, "2027-01-12 11:00", ""], ["yokota", "tokyo", ZOO, false, "2027-01-13 11:00", "open"], ["yokota", "tokyo", ZOO, false, "2027-05-06 11:00", ""], // closed on Mondays: the Tuesday after a holiday Monday instead
  ["yokota", "legal", "Mon–Fri 9:00–17:00 · Closed Sat–Sun & holidays", false, "2027-01-11 11:00", "closed"], ["humphreys", "fitness", "Mon–Fri 5:30–21:00 · Sat/Sun & holidays 8:00–15:30", true, "2027-01-18 17:00", "closed"], ["humphreys", "fitness", "Mon–Fri 5:30–21:00 · Sat/Sun & holidays 8:00–15:30", true, "2027-01-18 11:00", "open"],
  ["humphreys", "services", "Mon–Fri 8:00–16:30 · Closed weekends, US and Korean holidays", true, "2027-05-05 11:00", "closed"], ["humphreys", "restaurant", CAFE, false, "2027-05-05 11:00", "open"], ["humphreys", "restaurant", CAFE, false, "2027-02-08 11:00", "holiday"], ["humphreys", "restaurant", CAFE, false, "2027-02-09 11:00", "open"],
  ["humphreys", "restaurant", CAFE, false, "2026-12-31 11:00", "open"], ["humphreys", "restaurant", CAFE, false, "2027-01-01 11:00", "holiday"], ["humphreys", "restaurant", CAFE, true, "2026-12-24 11:00", "holiday"], ["humphreys", "restaurant", CAFE, false, "2027-12-25 11:00", "open"],
  ["ramstein", "outdoors", "May 15–Aug 30: Mon 12:00–20:00 · Tue–Sun 11:00–20:00 · Closed Sep–Apr", false, "2026-12-31 14:00", "closed"], ["ramstein", "outdoors", "May 15–Aug 30: Mon 12:00–20:00 · Tue–Sun 11:00–20:00 · Closed Sep–Apr", false, "2027-07-06 14:00", "open"],
  ["ramstein", "restaurant", "Check current hours — varies by day", false, "2027-01-01 11:00", ""], ["ramstein", "restaurant", "", false, "2027-01-01 11:00", ""],
];
// [base, local date, how the sentence above the list must begin ("" = no sentence)]
const NOTICES = [
  ["ramstein", "2027-01-05", ""], ["ramstein", "2027-01-01", "It's New Year's Day. Shops off base are closed"], ["ramstein", "2026-12-31", "It's New Year's Eve. Shops off base close early"], ["stuttgart", "2027-01-06", "It's Epiphany, a public holiday here. Shops off base are closed"], ["wiesbaden", "2027-01-06", ""],
  ["ramstein", "2027-01-18", "It's Martin Luther King Jr. Day. Places on base may be"], ["ramstein", "2027-03-26", "It's Good Friday, a public holiday here."], ["yokota", "2027-01-11", "It's Coming of Age Day, a public holiday here. Banks, offices and doctors off base are closed"], ["yokota", "2026-12-30", "It's the New Year break. Many places off base"],
  ["humphreys", "2027-02-07", "It's Seollal (Lunar New Year), a public holiday here. Many places off base"], ["humphreys", "2026-12-24", "It's Christmas Eve. Places on base may be"], ["campbell", "2027-11-25", "It's Thanksgiving. Many places"], ["campbell", "2027-02-15", "It's Presidents' Day. Banks, offices and places on base"], ["campbell", "2027-01-06", ""],
];
const moment = (H, text) => { const [y, m, d, hh, mm] = text.split(/[- :]/).map(Number), date = H.dayNumber(y, m, d); return { day: (date + 4) % 7, minutes: (hh || 0) * 60 + (mm || 0), month: m - 1, monthDay: d, date }; };
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const SURE = /^open 24 hours|24\/7|24 ?hrs|holiday/i; // may be called open on a holiday

function run(R, H, bases, now = new Date()) {
  const S = "holidays";
  for (const [region, years] of Object.entries(OFFICIAL)) for (const [y, list] of Object.entries(years)) {
    const mine = Object.entries(H.holidaysOf(region, +y)).map(([n, h]) => ({ day: iso(+n).slice(5), ...h, weekend: H.weekdayOf(+n) % 6 === 0 })), want = list.split(" ");
    const missing = want.filter((d) => !mine.some((h) => h.day === d)), extra = mine.filter((h) => h.kind !== "eve" && !want.includes(h.day) && !(region === "US" && h.weekend)); // the US list names the day off, not the weekend date
    R.check(!missing.length && !extra.length, S, `${region} ${y}: ${missing.length ? "missing " + missing.join(", ") : ""}${extra.length ? " not official: " + extra.map((h) => h.day + " " + h.name).join(", ") : ""}`);
  }
  for (const [base, cat, hours, onBase, when, want] of PLACES) { const got = H.openState({ cat, hours, onBase }, base, "UTC", moment(H, when)); R.check(got === want, S, `${base}, ${onBase ? "on" : "off"} base, ${cat} "${hours}" on ${when}: says "${got}", must be "${want}"`); }
  for (const [base, day, want] of NOTICES) { const got = H.holidayNotice(base, "UTC", moment(H, day)); R.check(want ? got.startsWith(want) : got === "", S, `${base} on ${day}: the page says "${got}", must ${want ? `begin with "${want}"` : "say nothing"}`); }
  // the real places on the real holidays of the next twelve months
  const today = Math.floor(now.getTime() / 864e5);
  for (const [k, b] of Object.entries(bases)) {
    const region = H.HOLIDAY_REGION[k]; if (!R.check(!!region && OFFICIAL[region] !== undefined, k, "no holidays are known for this base — add it to HOLIDAY_REGION in hours.js (and the country's official list to checks/holidays-tests.js)")) continue;
    R.check(region !== "KR" || H.KOREAN_MOON_DAYS[new Date((today + 400) * 864e5).getUTCFullYear()], k, "KOREAN_MOON_DAYS in hours.js runs out within a year — add the next years");
    let big = 0;
    for (let day = today; day < today + 366; day++) { const h = H.holidayOn(region, day); if (!h || !["", "eve"].includes(h.kind)) continue; big++;
      const wrong = b.places.filter((p) => !p.onBase && !SURE.test(p.hours) && [660, 900].some((minutes) => H.openState(p, k, "UTC", { ...moment(H, iso(day)), minutes }) === "open"));
      R.check(!wrong.length, k, `on ${h.name} (${iso(day)}) ${wrong.length} places would be called open although nobody knows that they are: ${wrong.slice(0, 3).map((p) => p.name).join("; ")}`);
      R.check(H.holidayNotice(k, "UTC", moment(H, iso(day))).includes(h.name), k, `on ${h.name} (${iso(day)}) the page doesn't tell visitors that it is a holiday`);
    }
    R.check(big >= 7, k, `only ${big} big holidays in the next twelve months — that can't be right`);
  }
}
module.exports = { OFFICIAL, PLACES, moment, SURE, run };
