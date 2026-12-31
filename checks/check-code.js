// "The compiler": refuses site code that cannot work, before any browser runs it. Run: node checks/check-code.js
// Each page's scripts are read in load order as ONE program, so a name one file uses must exist in that page's files.
const { ROOT, read, exists, tool, htmlPages, localScripts, programOf, scriptsOf, parse, walk, lineAt } = require("./code");
const { Report } = require("./lib");
const R = new Report("code");
const { Linter } = tool("eslint"); const globals = tool("globals"); const linter = new Linter();

// Names that arrive from another company's script, and the script that brings them
const LIBS = { L: /leaflet/, turnstile: /challenges\.cloudflare\.com\/turnstile/, QRCode: /qrcode/i, adsbygoogle: /googlesyndication/ };
const RULES = {
  "no-undef": 2, "no-redeclare": [2, { builtinGlobals: false }], "no-dupe-keys": 2, "no-dupe-args": 2, "no-dupe-else-if": 2, "no-duplicate-case": 2,
  "no-const-assign": 2, "no-func-assign": 2, "no-import-assign": 2, "no-self-assign": 2, "no-self-compare": 2, "no-unreachable": 2, "no-unsafe-finally": 2,
  "no-unsafe-negation": 2, "no-sparse-arrays": 2, "no-obj-calls": 2, "no-cond-assign": [2, "except-parens"], "no-constant-condition": [2, { checkLoops: false }],
  "use-isnan": 2, "valid-typeof": 2, "getter-return": 2, "no-eval": 2, "no-implied-eval": 2, "no-new-func": 2, "no-loss-of-precision": 2, "no-async-promise-executor": 2,
  // a let/const used above the line that creates it throws — this is what blanked the Ramstein page in August
  "no-use-before-define": [2, { functions: false, classes: true, variables: true }],
  "no-unused-vars": [2, { vars: "local", args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
};
const lint = (code, sourceType, g) => linter.verify(code, [{ languageOptions: { ecmaVersion: 2024, sourceType, globals: g }, rules: RULES, linterOptions: { reportUnusedDisableDirectives: false } }]);

const seen = new Set();
const say = (where, msg) => { const k = where + msg; if (!seen.has(k)) { seen.add(k); R.fail(where.split(":")[0], `line ${where.split(":")[1]}: ${msg}`); } };

const topNames = (ast) => { // names every other script and every onclick="" can see
  const out = new Set();
  for (const n of ast.body) { if (/Function|Class/.test(n.type) && n.id) out.add(n.id.name); if (n.type === "VariableDeclaration") n.declarations.forEach((d) => d.id.name && out.add(d.id.name)); }
  walk(ast, (n) => { if (n.type === "AssignmentExpression" && n.left.type === "MemberExpression" && n.left.object.name === "window" && n.left.property.name) out.add(n.left.property.name); });
  return out;
};

const usedIn = new Map(); // shared file -> pages using it
for (const page of htmlPages()) {
  const P = programOf(page);
  for (const p of P.parts) if (p.file !== page) (usedIn.get(p.file) || usedIn.set(p.file, new Set()).get(p.file)).add(page);
  if (!P.code.trim()) { R.ok(); continue; }
  let ast; try { ast = parse(P.code); R.ok(); } catch (e) { say(P.where(e.lineNumber || 1), `syntax error: ${e.message}`); continue; }
  const g = { ...globals.browser }; for (const [n, re] of Object.entries(LIBS)) if (P.remote.some((s) => re.test(s))) g[n] = "readonly"; else delete g[n];
  g.name = "off"; g.event = "off"; g.status = "off"; g.length = "off"; g.top = "off"; // browser globals that only ever hide typos
  for (const m of lint(P.code, "script", g)) { if (/\.min\.js$/.test(P.fileAt(m.line))) continue; say(P.where(m.line), `${m.message} (${m.ruleId || "syntax"}) — on ${page}`); }
  R.ok(Object.keys(RULES).length);

  // onclick="…" and friends can only reach top-level names: exactly the `removeReview is not defined` mistake
  const names = topNames(ast), text = P.html.replace(/<script\b[\s\S]*?<\/script>/g, "") + "\n" + P.parts.filter((p) => !/\.min\.js$/.test(p.file)).map((p) => p.code).join("\n");
  for (const m of text.matchAll(/\son[a-z]+=(["'])([\s\S]*?)\1/g)) {
    const js = m[2].replace(/\$\{[^}]*\}/g, "x");
    for (const c of js.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (["if", "for", "while", "return", "function", "typeof"].includes(c[1])) continue;
      R.check(names.has(c[1]) || c[1] in globals.browser, page, `on-click code calls ${c[1]}(), but no script on this page defines it at the top level (visitors would get "${c[1]} is not defined")`);
    }
  }

  // every element a script asks for by id must exist on the page (or be created by a script on it)
  const made = new Set([...text.matchAll(/\bid=(?:"|')([^"'$]+)(?:"|')/g)].map((x) => x[1])); [...text.matchAll(/\.id\s*=\s*["']([^"']+)["']/g)].forEach((x) => made.add(x[1]));
  walk(ast, (n, up) => {
    if (n.type !== "CallExpression" || n.callee.type !== "MemberExpression") return;
    const fn = n.callee.property.name, a = n.arguments[0]; if (!a || a.type !== "Literal" || typeof a.value !== "string") return;
    const id = fn === "getElementById" ? a.value : /^querySelector(All)?$/.test(fn) && /^#[\w-]+$/.test(a.value) ? a.value.slice(1) : null;
    if (!id || made.has(id)) { if (id) R.ok(); return; }
    // fine when the code itself copes with a missing element: `if(el)`, `el &&`, `el ?`, `el?.`
    const par = up[up.length - 1], stmt = par.type === "VariableDeclarator" ? par.id.name : null;
    const guarded = stmt ? new RegExp(`(if\\s*\\(\\s*!?\\s*${stmt}\\b|\\b${stmt}\\s*(\\?|&&|\\|\\|)|!${stmt}\\b)`).test(P.code) : /ConditionalExpression|LogicalExpression|ChainExpression|IfStatement/.test(par.type) || (par.type === "MemberExpression" && par.optional);
    if (guarded) R.ok(); else say(P.where(n.loc.start.line), `uses the element #${id}, which does not exist on ${page} (the script would stop there)`);
  });
}
// the worker is one module
{
  const code = read("_worker.js"); const g = { ...globals.worker, ...globals.serviceworker };
  for (const m of lint(code, "module", g)) say(`_worker.js:${m.line}`, `${m.message} (${m.ruleId || "syntax"})`);
  R.ok(Object.keys(RULES).length);
}
// nothing shipped that no page loads
for (const f of localScripts()) R.check(usedIn.has(f), f, "no page loads this script — delete it or load it");
process.exit(R.print() ? 0 : 1);
