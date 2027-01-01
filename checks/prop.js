// Bug hunter: throws random input at the code until something breaks, then shrinks it to the smallest example.
// A rule draws its random choices from a tape (t.pick, t.of, t.chance…). To shrink, the tape itself is made shorter
// and smaller while the rule keeps failing, so every rule shrinks without extra code.
// Every bug found is written to checks/found-bugs.json and replayed first on every later run, so it can't come back.
const fs = require("fs"), path = require("path");
const BUGS = path.join(__dirname, "found-bugs.json");
const loadBugs = () => (fs.existsSync(BUGS) ? JSON.parse(fs.readFileSync(BUGS, "utf8")) : []);

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
class Tape {
  constructor(source) { this.used = []; this.replay = Array.isArray(source) ? source : null; this.rand = this.replay ? null : source; this.i = 0; this.notes = []; }
  pick(n) { const v = this.replay ? (this.i < this.replay.length ? this.replay[this.i] % n : 0) : Math.floor(this.rand() * n); this.i++; this.used.push(v); return v; } // 0 … n-1; 0 is always the simplest choice
  int(lo, hi) { return lo + this.pick(hi - lo + 1); }
  chance(pct) { return this.pick(100) >= 100 - pct; }
  of(list) { return list[this.pick(list.length)]; }
  some(list, max) { const n = this.pick(Math.min(max, list.length) + 1), out = []; for (let i = 0; i < n; i++) out.push(this.of(list)); return out; }
  note(label, v) { this.notes.push([label, v]); return v; }
}
class Broken extends Error {}
const must = (cond, msg) => { if (!cond) throw new Broken(typeof msg === "function" ? msg() : msg); };

async function attempt(rule, source) { const t = new Tape(source); try { await rule(t); return null; } catch (e) { return { msg: e instanceof Broken ? e.message : `crashed: ${e && e.message}`, tape: t.used, notes: t.notes }; } }
async function shrink(rule, bad, budget, seconds = 30) {
  let best = bad, left = budget; const stop = Date.now() + seconds * 1000;
  const better = async (tape) => { if (left-- <= 0 || Date.now() > stop) { left = 0; return false; } const r = await attempt(rule, tape); if (r && (r.tape.length < best.tape.length || (r.tape.length === best.tape.length && r.tape.reduce((a, b) => a + b, 0) < best.tape.reduce((a, b) => a + b, 0)))) { best = r; return true; } return false; };
  for (let again = true; again && left > 0; ) {
    again = false;
    for (let size = Math.max(1, best.tape.length >> 1); size >= 1; size >>= 1) for (let i = best.tape.length - size; i >= 0 && left > 0; i--) if (await better([...best.tape.slice(0, i), ...best.tape.slice(i + size)])) again = true;
    for (let i = 0; i < best.tape.length && left > 0; i++) { let v = best.tape[i]; for (const w of [0, v >> 1, v - 1]) if (w >= 0 && w < best.tape[i] && (await better([...best.tape.slice(0, i), w, ...best.tape.slice(i + 1)]))) { again = true; break; } }
  }
  return best;
}
// hunt(report, "name", {runs, budget}, async (t) => {...}) — returns true when the rule held
async function hunt(R, name, opts, rule) {
  const { runs = 300, budget = 1500, scope = name.split(":")[0] } = opts, only = process.env.ONLY;
  if (only && !new RegExp(only, "i").test(name)) return true;
  const seed = process.env.SEED ? +process.env.SEED : Math.floor(Math.random() * 1e9), bugs = loadBugs().filter((b) => b.rule === name);
  for (const b of bugs) { const r = await attempt(rule, b.tape); if (r) { R.fail(scope, `${name}\n        an old bug is back (first found ${b.found}): ${r.msg}${show(r)}`); return false; } R.ok(); }
  const rand = rng(seed);
  for (let i = 0; i < runs; i++) {
    const bad = await attempt(rule, rand); if (!bad) { R.ok(); continue; }
    const min = process.env.NO_SHRINK ? bad : await shrink(rule, bad, budget, opts.seconds);
    if (!process.env.NO_SAVE && !/has been closed/.test(min.msg)) { // not a bug: somebody stopped the run and the browser with it
      const all = loadBugs(); all.push({ rule: name, found: new Date().toISOString().slice(0, 10), what: min.msg.slice(0, 300), tape: min.tape }); fs.writeFileSync(BUGS, JSON.stringify(all, null, 1) + "\n"); }
    R.fail(scope, `${name}\n        ${min.msg}${show(min)}\n        (found after ${i + 1} tries, seed ${seed}; saved to checks/found-bugs.json and replayed on every run from now on)`);
    return false;
  }
  return true;
}
const show = (r) => r.notes.map(([l, v]) => `\n        ${l}: ${typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v)}`.slice(0, 500)).join("");
module.exports = { hunt, must, Tape, attempt, shrink, rng };
