// When did somebody last look up a place's opening hours at the source? looked-up.json keeps the month for every place, next to a fingerprint
// of the text. So new hours can't slip in without a lookup, and the oldest ones are found again (rule Q94 in check-quality.js).
//   node checks/looked-up.js big-emma-brauhaus neo-caf-deli     looked up just now, whether the text changed or not
//   node checks/looked-up.js --oldest 100                       which ones to look up next
const fs = require("fs"), path = require("path"), crypto = require("crypto"), cfg = require("./config"), { loadData } = require("./lib");
const FILE = path.join(__dirname, "looked-up.json"), thisMonth = () => new Date().toISOString().slice(0, 7);

// "9–17" and "09:00–17:00" are the same hours, so tidying up a text needs no new lookup
const fingerprint = (hours) => crypto.createHash("sha1").update(String(hours || "").toLowerCase().replace(/:00/g, "").replace(/\b0(\d)/g, "$1").replace(/[^a-z0-9:]/g, "")).digest("hex").slice(0, 6);
const read = () => { const all = {}; for (const [base, list] of Object.entries(JSON.parse(fs.readFileSync(FILE, "utf8")))) { all[base] = {}; for (const [id, text] of Object.entries(list)) { const [month, print] = text.split(" "); all[base][id] = { month, print }; } } return all; };
const age = (month) => { const [y, m] = month.split("-").map(Number), now = new Date(); return (now.getUTCFullYear() - y) * 12 + now.getUTCMonth() + 1 - m; };
// keeps the order of the data files and drops places that are gone
const write = (all) => fs.writeFileSync(FILE, "{\n" + Object.entries(cfg.bases).map(([base, b]) => ` "${base}": {\n` + loadData(b.data).places.filter((p) => (all[base] || {})[p.id]).map((p) => `  "${p.id}": "${all[base][p.id].month} ${all[base][p.id].print}"`).join(",\n") + "\n }").join(",\n") + "\n}\n");

module.exports = { fingerprint, read, age, write };
if (require.main === module) {
  const args = process.argv.slice(2), all = read(), places = Object.entries(cfg.bases).flatMap(([base, b]) => loadData(b.data).places.map((p) => ({ base, p })));
  if (args[0] === "--oldest") {
    const list = places.map(({ base, p }) => ({ base, p, e: (all[base] || {})[p.id] })).sort((a, b) => ((a.e || {}).month || "") < ((b.e || {}).month || "") ? -1 : 1).slice(0, +args[1] || 50);
    for (const { base, p, e } of list) console.log([e ? e.month : "never", base, p.id, p.name, p.hours].join(" | "));
  } else if (!args.length || args.some((a) => a.startsWith("-"))) { console.log("say which places: node checks/looked-up.js <id> <id> …   or   --oldest 100"); process.exit(2); }
  else {
    for (const id of args) { const hits = places.filter(({ p }) => p.id === id); if (!hits.length) { console.log(`no place is called "${id}"`); process.exit(1); } for (const { base, p } of hits) (all[base] = all[base] || {})[id] = { month: thisMonth(), print: fingerprint(p.hours) }; }
    write(all); console.log(`${args.length} place(s) looked up in ${thisMonth()}`);
  }
}
