// Loaded in front of every check by suite.js (and of every program that check starts): writes down which files of this repository it looked at.
// suite.js uses that list to decide what a later change can break (only those checks run again).
const fs = require("fs"), path = require("path"), ROOT = path.resolve(__dirname, "..");
const seen = new Set(), note = (p) => { if (typeof p !== "string" && !(p instanceof URL)) return; const f = path.resolve(p instanceof URL ? p.pathname : p); if (f === ROOT || f.startsWith(ROOT + path.sep)) seen.add(path.relative(ROOT, f) || "."); };
for (const name of ["readFileSync", "readFile", "existsSync", "readdirSync", "statSync", "createReadStream"]) { const real = fs[name]; fs[name] = function (p, ...rest) { note(p); return real.call(this, p, ...rest); }; }
process.on("exit", () => { Object.keys(require.cache).forEach(note); if (process.env.TRACE_FILE) fs.writeFileSync(`${process.env.TRACE_FILE}.${process.pid}`, JSON.stringify([...seen].sort())); });
