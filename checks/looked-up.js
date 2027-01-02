// When did somebody last look a place up at the source? Two notebooks, each with the month and a fingerprint for every place, so that a change
// can't slip in without a lookup and the oldest ones are found again:
//   looked-up.json  the opening hours (rule Q94)       pins.json  the pin, compared with the place's map entry (rule Q96)
//   node checks/looked-up.js big-emma-brauhaus neo-caf-deli     hours looked up just now, whether the text changed or not
//   node checks/looked-up.js --pin big-emma-brauhaus            pin compared with the map entry just now (also after moving it)
//   node checks/looked-up.js --oldest 100     or   --pin --oldest 100       which ones to do next
const fs = require("fs"), path = require("path"), crypto = require("crypto"), cfg = require("./config"), { loadData } = require("./lib");
const thisMonth = () => new Date().toISOString().slice(0, 7);

// "9–17" and "09:00–17:00" are the same hours, so tidying up a text needs no new lookup
const fingerprint = (hours) => crypto.createHash("sha1").update(String(hours || "").toLowerCase().replace(/:00/g, "").replace(/\b0(\d)/g, "$1").replace(/[^a-z0-9:]/g, "")).digest("hex").slice(0, 6);
// a pin is the same as long as it moves less than about ten metres
const spot = (p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
const age = (month) => { const [y, m] = month.split("-").map(Number), now = new Date(); return (now.getUTCFullYear() - y) * 12 + now.getUTCMonth() + 1 - m; };

const notebook = (file, print) => { const FILE = path.join(__dirname, file); return { print,
  read: () => { const all = {}; for (const [base, list] of Object.entries(JSON.parse(fs.readFileSync(FILE, "utf8")))) { all[base] = {}; for (const [id, text] of Object.entries(list)) { const [month, print] = text.split(" "); all[base][id] = { month, print }; } } return all; },
  // keeps the order of the data files and drops places that are gone
  write: (all) => fs.writeFileSync(FILE, "{\n" + Object.entries(cfg.bases).map(([base, b]) => ` "${base}": {\n` + loadData(b.data).places.filter((p) => (all[base] || {})[p.id]).map((p) => `  "${p.id}": "${all[base][p.id].month} ${all[base][p.id].print}"`).join(",\n") + "\n }").join(",\n") + "\n}\n") }; };
const hours = notebook("looked-up.json", (p) => fingerprint(p.hours)), pins = notebook("pins.json", spot);

module.exports = { hours, pins, age };
if (require.main === module) {
  const all = process.argv.slice(2), pin = all.includes("--pin"), args = all.filter((a) => a !== "--pin"), book = pin ? pins : hours, known = book.read();
  const places = Object.entries(cfg.bases).flatMap(([base, b]) => loadData(b.data).places.map((p) => ({ base, p })));
  if (args[0] === "--oldest") {
    const month = (x) => { const m = ((known[x.base] || {})[x.p.id] || {}).month || "never"; return m === "never" ? "0" : m; };
    for (const x of places.sort((a, b) => (month(a) < month(b) ? -1 : month(a) > month(b) ? 1 : 0)).slice(0, +args[1] || 50)) console.log([month(x) === "0" ? "never" : month(x), x.base, x.p.id, x.p.name, pin ? x.p.addr : x.p.hours].join(" | "));
  } else if (!args.length || args.some((a) => a.startsWith("-"))) { console.log("say which places: node checks/looked-up.js [--pin] <id> <id> …   or   [--pin] --oldest 100"); process.exit(2); }
  else {
    for (const id of args) { const hits = places.filter(({ p }) => p.id === id); if (!hits.length) { console.log(`no place is called "${id}"`); process.exit(1); } for (const { base, p } of hits) (known[base] = known[base] || {})[id] = { month: thisMonth(), print: book.print(p) }; }
    book.write(known); console.log(`${args.length} ${pin ? "pin(s) compared with the map" : "place(s) looked up"} in ${thisMonth()}`);
  }
}
