// Reads a page the way a browser does: which scripts run, in which order, as ONE program.
// Used by check-code.js (does it work?) and check-needs.js (what does it touch?).
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const { ROOT, read, exists } = require("./lib");

// ESLint + its parser, installed once to the temp dir (same way the browser checks get Leaflet)
function toolDir() {
  const dir = path.join(os.tmpdir(), "mtd-eslint");
  if (!fs.existsSync(path.join(dir, "node_modules/eslint/package.json"))) {
    fs.mkdirSync(dir, { recursive: true }); console.log("installing eslint for the code checks…");
    cp.execSync("npm i --silent --no-audit --no-fund eslint@9.39.1", { cwd: dir, stdio: "inherit" });
  }
  return path.join(dir, "node_modules");
}
const tool = (name) => require(path.join(toolDir(), name));

const htmlPages = () => fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")).sort();
const localScripts = () => fs.readdirSync(ROOT).filter((f) => f.endsWith(".js") && f !== "_worker.js").sort();
const lineAt = (s, i) => s.slice(0, i).split("\n").length;

// The scripts of a page in the order they run (plain scripts first, then `defer` ones)
function scriptsOf(page) {
  const h = read(page), now = [], later = [], remote = [];
  for (const m of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1], src = (attrs.match(/\bsrc=["']([^"']+)["']/) || [])[1], type = (attrs.match(/\btype=["']([^"']+)["']/) || [])[1];
    if (src && /^https?:/.test(src)) { remote.push(src); continue; }
    if (type && type !== "text/javascript") continue; // JSON-LD, modules
    const line = lineAt(h, m.index + m[0].indexOf(">") + 1);
    if (src) { const f = src.replace(/^\//, "").split("?")[0]; (/\bdefer\b/.test(attrs) ? later : now).push({ file: f, line: 1, code: exists(f) ? read(f) : "" }); }
    else now.push({ file: page, line, code: m[2] });
  }
  return { parts: [...now, ...later], remote, html: h };
}
// One program per page, with a map from program line back to file:line
function programOf(page) {
  const { parts, remote, html } = scriptsOf(page); let code = ""; const map = [];
  for (const p of parts) { const n = p.code.split("\n").length; for (let i = 0; i < n; i++) map.push([p.file, p.line + i]); code += p.code + "\n"; }
  return { code, remote, html, parts, where: (line) => { const x = map[line - 1] || [page, 0]; return `${x[0]}:${x[1]}`; }, fileAt: (line) => (map[line - 1] || [page])[0] };
}
const parse = (code, type = "script") => tool("espree").parse(code, { ecmaVersion: 2024, sourceType: type, loc: true, range: true });
// Visit every node with its parents
function walk(node, fn, parents = []) {
  if (!node || typeof node.type !== "string") return;
  fn(node, parents); const next = [...parents, node];
  for (const k of Object.keys(node)) { if (k === "loc" || k === "range") continue; const v = node[k]; if (Array.isArray(v)) v.forEach((x) => x && walk(x, fn, next)); else if (v && typeof v.type === "string") walk(v, fn, next); }
}
module.exports = { ROOT, read, exists, tool, htmlPages, localScripts, scriptsOf, programOf, parse, walk, lineAt };
