// Runs the check suites and remembers what it already checked. While a suite runs, trace.js writes down every file it looked at;
// next time, a suite whose files are all unchanged is not run again. So a change re-checks exactly what it can break.
// Run: node checks/suite.js [all|fast|browser|hunt|proofs|<part of a suite's name> ...]    --fresh = run everything, --plan = only say what would run
// checks/passed.json holds what passed, when, and with which files. Only passes are remembered, and only for 30 days.
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process"), crypto = require("crypto");
const ROOT = path.resolve(__dirname, ".."), FILE = path.join(__dirname, "passed.json"), KEEP_DAYS = 30;
const cfg = require("./config"), args = process.argv.slice(2), fresh = args.includes("--fresh"), pick = args.filter((a) => !a.startsWith("--")), today = new Date().toISOString().slice(0, 10);
const NODE_PATH = process.env.NODE_PATH || cp.execSync("npm root -g").toString().trim(), bases = Object.keys(cfg.bases), engines = (process.env.BROWSERS || "chromium webkit firefox").split(" ").filter(Boolean);

const quick = (id) => ({ id, group: "fast", run: [`checks/check-${id}.js`], quick: true }); // a second or less, and some depend on today's date: always run
const SUITES = [
  quick("static"), quick("quality"), quick("code"), quick("needs"), quick("mistakes"),
  // `sees`: files the check certainly reads. If the list written by trace.js lacks one, that list can't be trusted and nothing is remembered.
  { id: "bug hunt", group: "hunt", run: ["checks/fuzz.js"], sees: ["shared.js", "hours.js", "_worker.js", "data.js"] },
  ...[...bases, "listing", "search", "suggest", "bad-day", "sizes", "readable"].map((k) => ({ id: `tapping ${k}`, group: "hunt", run: ["checks/tapping.js", k], weight: 2, sees: cfg.bases[k] ? [cfg.bases[k].page, cfg.bases[k].data, "base.js"] : ["shared.js", "_worker.js"] })),
  ...engines.flatMap((e) => [...bases, "other-pages"].map((k) => ({ id: `${e} ${k}`, group: "browser", run: ["checks/check-browser.js", k], env: { ENGINE: e }, sees: k === "other-pages" ? ["search.html", "data.js"] : [cfg.bases[k].page, cfg.bases[k].data, "base.js", "listing.html"] }))),
  // the real worker runs in a program of its own that we can't look into, so it depends on everything the site ships
  { id: "worker", group: "worker", run: ["checks/check-worker.js"], weight: 2, also: () => fs.readdirSync(ROOT).filter((f) => fs.statSync(path.join(ROOT, f)).isFile()) },
  // puts every known mistake back, one at a time. Listings don't matter to it; site code and checks do
  { id: "proofs", group: "proofs", run: ["checks/selftest.js"], weight: 2, only: () => [...fs.readdirSync(ROOT).filter((f) => /\.(html|js|css|jsonc|json|txt)$/.test(f) && !/^data|^sitemap/.test(f)), ...fs.readdirSync(__dirname).filter((f) => /\.(js|sh)$/.test(f) && f !== "trace.js").map((f) => "checks/" + f)].sort() },
];
const wanted = (s) => !pick.length || pick.includes("all") || pick.some((p) => s.group === p || s.id === p || (!["fast", "hunt", "browser", "worker", "proofs"].includes(p) && s.id.split(" ").includes(p)));

const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const finger = (f) => { const p = path.join(ROOT, f); if (!fs.existsSync(p)) return "missing"; if (fs.statSync(p).isDirectory()) return sha(fs.readdirSync(p).sort().join("\n")); let s = fs.readFileSync(p); if (f === "_worker.js") s = s.toString().replace(/^const VERSION = .*$/m, ""); return sha(s); };
const tools = (() => { let v = process.version; try { v += " playwright " + require(path.join(NODE_PATH, "playwright/package.json")).version; } catch { /* not installed */ } return v; })();
const keyOf = (files) => sha(tools + files.map((f) => `${f}:${finger(f)}`).join("\n"));
let passed = {}; try { passed = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { /* first run */ }
const save = () => fs.writeFileSync(FILE, "{\n" + Object.keys(passed).sort().filter((id) => SUITES.some((s) => s.id === id)).map((id) => ` ${JSON.stringify(id)}: ${JSON.stringify(passed[id])}`).join(",\n") + "\n}\n");
const remembered = (s) => { const p = passed[s.id]; if (!p || fresh || s.quick) return null; if ((Date.now() - new Date(p.on)) / 864e5 > KEEP_DAYS) return null; if (s.only && JSON.stringify(s.only()) !== JSON.stringify(p.files)) return null; if ((s.sees || []).some((f) => !p.files.includes(f))) return null; return keyOf(p.files) === p.key ? p : null; };

function runOne(s) {
  return new Promise((done) => {
    const trace = path.join(os.tmpdir(), `mtd-trace-${process.pid}-${crypto.randomBytes(4).toString("hex")}.json`), t = Date.now(); let out = "";
    const c = cp.spawn(process.execPath, s.run, { cwd: ROOT, env: { ...process.env, NODE_PATH, ...(s.env || {}), TRACE_FILE: trace, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} -r ${path.join(__dirname, "trace.js")}`.trim() } });
    c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d));
    const kill = setTimeout(() => { out += "\nstopped: took longer than 30 minutes"; c.kill("SIGKILL"); }, 30 * 60e3);
    c.on("close", (code) => { clearTimeout(kill); let files = []; for (const f of fs.readdirSync(os.tmpdir()).filter((x) => x.startsWith(path.basename(trace)))) { try { files.push(...JSON.parse(fs.readFileSync(path.join(os.tmpdir(), f), "utf8"))); fs.unlinkSync(path.join(os.tmpdir(), f)); } catch { /* half written: `sees` notices */ } } files = [...new Set(files)].sort();
      if (s.also) files = [...new Set([...files, ...s.also()])].sort(); if (s.only) files = s.only();
      done({ ok: code === 0, out, files: files.filter((f) => f !== "checks/trace.js" && f !== "checks/passed.json"), sec: Math.round((Date.now() - t) / 1000), skipped: /— skipped/.test(out) }); });
  });
}

(async () => {
  const todo = [], same = []; for (const s of SUITES.filter(wanted)) { const p = remembered(s); p ? same.push([s, p]) : todo.push(s); }
  if (!todo.length && !same.length) { console.log("no suite is called " + pick.join(" ")); process.exit(2); }
  if (same.length) console.log(`${same.length} suite(s) not run again, because nothing they look at has changed since they passed: ${same.map(([s]) => s.id).join(", ")}`);
  if (args.includes("--plan")) { console.log(`would run: ${todo.map((s) => s.id).join(", ")}`); return; }
  // download a missing browser once, before several suites ask for it at the same time
  for (const e of engines) if (todo.some((s) => (s.env || {}).ENGINE === e)) { const r = cp.spawnSync(process.execPath, ["checks/check-browser.js", "--install"], { cwd: ROOT, env: { ...process.env, NODE_PATH, ENGINE: e }, encoding: "utf8" }); if (r.status !== 0 || /skipped/.test(r.stdout)) console.log((r.stdout + r.stderr).trim()); }
  const cores = Math.max(2, os.cpus().length), failed = []; let busy = 0; const queue = todo.slice(), again = [], T0 = Date.now();
  const report = (s, r) => { const head = `### ${s.id} (${r.sec}s)`; console.log(`\n${head}\n${r.out.trim()}`); };
  const finish = (s, r) => { if (r.ok) { report(s, r); const blind = (s.sees || []).filter((f) => !r.files.includes(f)); if (blind.length) console.log(`(not remembered: the list of files ${s.id} looked at is incomplete, ${blind.join(", ")} missing)`); if (!r.skipped && !s.quick && !blind.length) { passed[s.id] = { on: today, sec: r.sec, key: keyOf(r.files), files: r.files }; save(); } } else { report(s, r); failed.push(s.id); delete passed[s.id]; save(); } };
  await new Promise((ready) => {
    const next = () => { while (queue.length && (busy === 0 || busy + (queue[0].weight || 1) <= cores)) { const s = queue.shift(), w = s.weight || 1; busy += w; runOne(s).then((r) => { busy -= w; if (!r.ok && s.group === "browser") again.push(s); else finish(s, r); next(); }); } if (!queue.length && !busy) ready(); };
    next();
  });
  // the browser checks wait fixed times for the page; one that failed while the machine was busy gets one quiet second try
  for (const s of again) { console.log(`\n(${s.id} failed while other checks were running; trying it once more on its own)`); finish(s, await runOne(s)); }
  save(); console.log(`\n${todo.length} suite(s) run in ${Math.round((Date.now() - T0) / 1000)}s, ${same.length} remembered${failed.length ? `. FAILED: ${failed.join(", ")}` : ", all passed"}`);
  process.exit(failed.length ? 1 : 0);
})();
