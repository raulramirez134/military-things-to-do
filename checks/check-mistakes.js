// Checks the list of mistakes itself (checks/mistakes.js): every entry must say what happened, name its rule and carry a proof, and none
// may disappear. Whether each rule still catches its mistake is tried out by checks/selftest.js. Run: node checks/check-mistakes.js
const cp = require("child_process"), { ROOT, Report } = require("./lib"), list = require("./mistakes"), cfg = require("./config");
const R = new Report("mistakes"), seen = new Set(), today = new Date().toISOString().slice(0, 10);
const KIND = new RegExp(`^(static|quality|code|needs|worker|live|fuzz:[^:]+|browser:(${Object.keys(cfg.bases).join("|")}|other-pages)|tapping:[a-z-]+(:.+)?)$`);
for (const m of list) {
  const S = m.id || "(no id)";
  R.check(/^[a-z0-9]+(-[a-z0-9]+)+$/.test(m.id || "") && !seen.has(m.id), S, "needs an id of its own, like feedback-opens-mail-app"); seen.add(m.id);
  R.check(/^\d{4}-\d\d(-\d\d)?$/.test(m.date || "") && m.date <= today, S, "needs the date it was pointed out (or the month)");
  R.check((m.said || m.screen || m.found || "").length > 5, S, "needs `said` (his exact words), `screen` (the message he sent a picture of) or `found` (how else it came up)");
  for (const k of ["what", "why", "rule"]) R.check((m[k] || "").length > 5, S, `needs \`${k}\``);
  R.check(KIND.test(m.check || ""), S, `names the check "${m.check}", which doesn't exist`);
  R.check(typeof m.putBack === "function" && m.says instanceof RegExp, S, "has no proof: it needs putBack (recreates the mistake) and says (how the check complains)");
}
let old = ""; try { old = cp.execSync("git show HEAD:checks/mistakes.js", { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { /* not a git copy, or the first version */ }
for (const m of old.matchAll(/^ {2}\{ id: "([^"]+)"/gm)) R.check(seen.has(m[1]), m[1], "was removed from the list. Mistakes stay on it for good; if the rule changed, change the entry");
R.info("mistakes", `${list.length} on the list, ${list.filter((m) => m.said || m.screen || /^he /.test(m.found)).length} of them pointed out by the owner`);
process.exit(R.print() ? 0 : 1);
