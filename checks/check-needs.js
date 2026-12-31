// "Say what you touch": every shipped file may only contact servers, call our own addresses, keep things in the visitor's browser,
// ask for permissions or use server settings that checks/needs.js writes down for it. Anything else is refused, with the line to add.
// Run: node checks/check-needs.js        --list prints what every file touches right now
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { ROOT, read, exists, htmlPages, localScripts, parse, walk } = require("./code"); const { Report } = require("./lib"); const needs = require("./needs"); const cfg = require("./config");
const R = new Report("needs"), KINDS = ["servers", "calls", "keeps", "asks", "env", "stores"], own = new URL(cfg.siteUrl).host;
const VERB = { servers: "contacts", calls: "calls", keeps: "keeps in the visitor's browser", asks: "asks the visitor's device for", env: "uses the server setting", stores: "stores on the server" };
const none = () => Object.fromEntries(KINDS.map((k) => [k, new Set()]));
const DEVICE = { geolocation: "location", share: "share sheet", clipboard: "clipboard", mediaDevices: "camera", serviceWorker: "service worker", sendBeacon: "beacon", contacts: "contacts", bluetooth: "bluetooth", usb: "usb" };

function usesOfScript(code, type) {
  const u = none(), ast = parse(code, type), decl = [], calls = [];
  walk(ast, (n, up) => { const fn = [...up].reverse().find((x) => /Function/.test(x.type)) || ast; if (n.type === "VariableDeclarator" && n.id.name && n.init) decl.push([n.id.name, fn, n.init, up]); if (n.type === "AssignmentExpression" && n.left.name) decl.push([n.left.name, fn, n.right, up]); if (n.type === "CallExpression" && n.callee.name) calls.push([n, up]); });
  // every text a value can be, with * for the parts that vary: `reviews:${id}` -> reviews:*
  const texts = (n, up, deep = 0) => {
    if (!n || deep > 6) return ["*"];
    if (n.type === "Literal") return n.value === null ? [] : [typeof n.value === "string" ? n.value : "*"]; if (n.type === "TemplateLiteral") return [n.quasis.map((q) => q.value.cooked).join("*")];
    if (n.type === "ConditionalExpression") return [...texts(n.consequent, up, deep + 1), ...texts(n.alternate, up, deep + 1)];
    if (n.type === "LogicalExpression") return [...texts(n.left, up, deep + 1), ...texts(n.right, up, deep + 1)];
    if (n.type === "BinaryExpression" && n.operator === "+") return texts(n.left, up, deep + 1).flatMap((l) => texts(n.right, up, deep + 1).map((r) => l + r));
    if (n.type === "MemberExpression" && !n.computed && n.object.name === "BASE" && n.property.name === "key") return ["*"];
    if (n.type === "Identifier") {
      for (const fn of [...up.filter((x) => /Function/.test(x.type)).reverse(), ast]) {
        const here = decl.filter((d) => d[0] === n.name && d[1] === fn); if (here.length) return here.flatMap((d) => texts(d[2], d[3], deep + 1));
        const i = (fn.params || []).findIndex((p) => p.name === n.name || (p.left && p.left.name === n.name)); if (i >= 0) { const name = fn.id && fn.id.name, from = calls.filter(([c]) => c.callee.name === name && c.arguments[i]); return name && from.length ? from.flatMap(([c, cu]) => texts(c.arguments[i], cu, deep + 1)) : ["*"]; }
      }
    }
    return ["*"];
  };
  const clean = (s) => s.replace(/\*+/g, "*");
  walk(ast, (n, up) => {
    const par = up[up.length - 1] || {};
    const text = n.type === "Literal" && typeof n.value === "string" ? n.value : n.type === "TemplateElement" ? n.value.cooked : null;
    if (text) {
      // An address in the code counts as contact, unless it is a link a visitor may click or a label (schema.org, our own address, who we say we are)
      const holder = up.find((x) => x.type === "VariableDeclarator"), label = up.some((x) => x.type === "Property" && /^(@?context|sameAs|User-Agent)$/.test(x.key.name || x.key.value || "")) || (holder && /^(SITE|ALLOWED_ORIGIN|dirUrl|RATES_UA)$/.test(holder.id.name || ""));
      for (const m of text.matchAll(/https?:\/\/([a-z0-9{}.*-]+\.[a-z]{2,})/gi)) if (!label && m[1] !== own && !/^(www\.w3\.org|schema\.org)$/.test(m[1]) && !/href=\\?["']?$/.test(text.slice(Math.max(0, m.index - 12), m.index))) u.servers.add(m[1].replace(/^\{s\}\./, ""));
      if (/^mailto:|action=["']mailto:/i.test(text)) u.asks.add("mail app");
    }
    if (n.type === "CallExpression") {
      const c = n.callee, name = c.type === "MemberExpression" ? c.property.name : c.name, obj = c.type === "MemberExpression" ? c.object.name || (c.object.property || {}).name : null;
      if (name === "fetch" || name === "sendForm") {
        const o = name === "sendForm" ? n.arguments[0] : n.arguments[1], prop = (k) => ((o && o.type === "ObjectExpression" && o.properties.find((p) => p.key && p.key.name === k)) || {}).value;
        const verb = name === "sendForm" ? ["POST"] : prop("method") ? texts(prop("method"), [...up, n]) : ["GET"];
        for (const url of texts(name === "sendForm" ? prop("url") : n.arguments[0], [...up, n])) if (url.startsWith("/api/")) for (const v of verb) u.calls.add(`${v} ${clean(url.split("?")[0])}`);
      }
      if (/^(read|write)Store$/.test(name || "") && !obj) texts(n.arguments[0], [...up, n]).forEach((k) => u.keeps.add(clean(k)));
      if (["alert", "confirm", "prompt"].includes(name) && (!obj || obj === "window")) u.asks.add("pop-up " + name);
      if (obj === "localStorage" || obj === "sessionStorage") if (n.arguments[0]) texts(n.arguments[0], [...up, n]).forEach((k) => u.keeps.add(clean(k)));
      if (type === "module" && name === "put" && /REVIEWS_KV|PHOTOS_BUCKET|^kv$/.test(obj || "")) texts(n.arguments[0], [...up, n]).forEach((k) => u.stores.add(clean(k).replace(/^photos\/.*/, "photos/*")));
    }
    if (n.type === "MemberExpression" && !n.computed) { if (n.object.name === "navigator" && DEVICE[n.property.name]) u.asks.add(DEVICE[n.property.name]); if (n.object.name === "env" && type === "module") u.env.add(n.property.name); if (n.object.name === "document" && n.property.name === "cookie") u.keeps.add("cookie"); }
    // going to an address: location.href = …, link.href = …, window.open(…)
    const goes = n.type === "AssignmentExpression" && /^(location|href)$/.test((n.left.property || n.left).name || "") ? n.right : n.type === "CallExpression" && /^(open|assign|replace)$/.test((n.callee.property || n.callee).name || "") && /^(window|location)$/.test((n.callee.object || {}).name || ((n.callee.object || {}).property || {}).name || "") ? n.arguments[0] : null;
    if (goes) for (const x of texts(goes, [...up, n])) { if (/^mailto:/i.test(x)) u.asks.add("mail app"); if (x.startsWith("/api/")) u.calls.add(`GET ${clean(x.split("?")[0])}`); }
    if (n.type === "Identifier" && n.name === "Notification") u.asks.add("notifications");
  });
  return u;
}
function usesOf(f) {
  const u = none(), add = (s) => KINDS.forEach((k) => s[k].forEach((x) => u[k].add(x)));
  if (f.endsWith(".css")) { for (const m of read(f).matchAll(/(?:url\(|@import\s+)["']?https?:\/\/([^/"')]+)/g)) u.servers.add(m[1]); return u; }
  if (f.endsWith(".js")) return usesOfScript(read(f), f === "_worker.js" ? "module" : "script");
  const h = read(f);
  for (const m of h.matchAll(/<(script|link|img|iframe|source|video|audio|form|object|embed)\b[^>]*>/g)) { if (m[1] === "link" && /rel=["'](canonical|alternate)/.test(m[0])) continue; const a = m[0].match(/\b(?:src|href|action|data)=["']https?:\/\/([^"'/]+)/); if (a && a[1] !== own) u.servers.add(a[1]); if (/action=["']mailto:/.test(m[0])) u.asks.add("mail app"); }
  for (const m of h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) for (const x of m[1].matchAll(/(?:url\(|@import\s+)["']?https?:\/\/([^/"')]+)/g)) u.servers.add(x[1]);
  for (const m of h.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*json)[^>]*>([\s\S]*?)<\/script>/g)) add(usesOfScript(m[1], "script"));
  for (const m of h.replace(/<script\b[\s\S]*?<\/script>/g, "").matchAll(/\son[a-z]+="([^"]*)"/g)) { try { add(usesOfScript(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'"), "script")); } catch { /* broken on-click code is reported by check-code */ } }
  return u;
}

const files = [...htmlPages(), ...localScripts().filter((f) => !/\.min\.js$|^data/.test(f)), ...fs.readdirSync(ROOT).filter((f) => f.endsWith(".css")), "_worker.js"], uses = Object.fromEntries(files.map((f) => [f, usesOf(f)]));
if (process.argv.includes("--list")) { for (const f of files) console.log(f, JSON.stringify(Object.fromEntries(KINDS.filter((k) => uses[f][k].size).map((k) => [k, [...uses[f][k]].sort()])))); process.exit(0); }

const basePages = new Set(Object.values(cfg.bases).map((b) => b.page)), guides = new Set(Object.values(cfg.bases).map((b) => b.guide));
const entryOf = (f) => (f in needs.files ? f : basePages.has(f) ? "every base page" : guides.has(f) ? "every guide" : null);
const covers = (list, x) => list.includes(x) || list.some((p) => p.endsWith("*") && x.startsWith(p.slice(0, -1)));
const used = {}; // entry -> kind -> what its files really touch
for (const f of files) {
  const e = entryOf(f); if (!R.check(e, f, `this file is not in checks/needs.js. Add it under "files" with what it touches: ${JSON.stringify(Object.fromEntries(KINDS.filter((k) => uses[f][k].size).map((k) => [k, [...uses[f][k]]])))}`)) continue;
  for (const k of KINDS) for (const x of uses[f][k]) {
    ((used[e] = used[e] || {})[k] = used[e][k] || new Set()).add(x);
    R.check(covers(needs.files[e][k] || [], x), f, `${VERB[k]} "${x}", which checks/needs.js does not allow for ${e}. If that is really wanted, add "${x}" to ${k} of "${e}"; otherwise take it out of ${f}`);
    if (k !== "calls") R.check(covers(Object.keys(needs[k] || {}), x), f, `${VERB[k]} "${x}", but the list "${k}" at the top of checks/needs.js doesn't say what for`);
  }
}
for (const [e, d] of Object.entries(needs.files)) { // nothing listed that is no longer true
  if (!/^every /.test(e)) R.check(files.includes(e), "needs.js", `lists ${e}, which doesn't exist any more`);
  for (const k of Object.keys(d)) if (R.check(KINDS.includes(k), "needs.js", `"${k}" of ${e} is not a known list (${KINDS.join(", ")})`)) for (const x of d[k]) R.check([...((used[e] || {})[k] || [])].some((y) => covers([x], y)), "needs.js", `${e} no longer touches "${x}" (${k}): remove it from the list`);
}
for (const k of ["servers", "keeps", "asks", "env", "stores"]) for (const x of Object.keys(needs[k])) R.check(Object.values(used).some((u) => [...(u[k] || [])].some((y) => covers([x], y))), "needs.js", `nothing touches "${x}" (${k}) any more: remove it from the list`);

// Settings the code relies on must exist: a binding that isn't in wrangler.jsonc is wiped by the next deploy ("REVIEWS_KV binding missing", August)
{ const w = JSON.parse(read("wrangler.jsonc").replace(/^\s*\/\/.*$/gm, "")), have = new Set([w.assets && w.assets.binding, ...(w.kv_namespaces || []).map((x) => x.binding), ...(w.r2_buckets || []).map((x) => x.binding), ...(w.d1_databases || []).map((x) => x.binding)]);
  for (const [n, how] of Object.entries(needs.env)) if (how === "binding") R.check(have.has(n), "wrangler.jsonc", `the server needs ${n}, but wrangler.jsonc doesn't set it up, so the next deploy would remove it and the site would say "${n} binding missing"`); else R.check(how === "secret" && !have.has(n), "needs.js", `${n} must be marked "binding" or "secret"`); }

// Other companies' scripts: a fixed version, or a service known not to have one. Copies in this repository: exactly the version we checked.
for (const f of htmlPages()) for (const m of read(f).matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["'](https:\/\/[^"']+\.(?:js|css)[^"']*|https:\/\/[^"']*\/(?:npm|ajax)\/[^"']*)["']/g)) { const h = new URL(m[1]).host; if (h === own) continue; R.check((needs.servers[h] || {}).script || /[/@]\d+\.\d+\.\d+\//.test(m[1]), f, `loads ${m[1]} without a fixed version: it can change under us from one day to the next`); }
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, f))).digest("hex");
for (const f of fs.readdirSync(ROOT).filter((x) => /\.min\.(js|css)$/.test(x))) { const l = needs.libraries[f]; if (R.check(l, f, `a copy of someone else's code that checks/needs.js doesn't know. Add it to "libraries" with version and sha256 "${sha(f)}"`)) R.check(l.version && l.sha256 === sha(f), f, `is not the ${l.version || "(no version written down)"} we checked (sha256 is ${sha(f)}). Don't edit other people's code; if it was updated on purpose, write down the new version and sha256`); }
for (const f of Object.keys(needs.libraries)) R.check(exists(f), "needs.js", `lists the library ${f}, which is gone`);

// The privacy page tells visitors the same thing this list tells us
{ const t = read("privacy.html").replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").toLowerCase(); for (const k of ["servers", "keeps", "asks", "stores"]) for (const [x, d] of Object.entries(needs[k])) { R.check(d.why, "needs.js", `say why the site needs "${x}"`); if (d.privacy) R.check(t.includes(d.privacy.toLowerCase()), "privacy.html", `the site ${VERB[k].replace(/^(\w+?)s\b/, "$1s")} "${x}" (${d.why}), but the privacy page never says "${d.privacy}"`); } }

// Every address a page calls must be answered by our server (asked for real, with empty storage)
(async () => {
  const { loadWorker, makeEnv } = require("./site-server"), W = await loadWorker(), realFetch = globalThis.fetch; globalThis.fetch = async () => new Response("", { status: 500 });
  for (const f of files) for (const c of uses[f].calls) { const [method, p] = c.split(" "); const r = await W.fetch(new Request(cfg.siteUrl + p.replace("*", "x"), { method, body: method === "GET" ? undefined : "{}" }), makeEnv(), { waitUntil() {} }); R.check(![404, 405].includes(r.status), f, `calls "${c}", but the server has nothing there (${r.status})`); }
  globalThis.fetch = realFetch; process.exit(R.print() ? 0 : 1);
})();
