// Writes a fingerprint of the server code into _worker.js (const VERSION), so checks/check-live.js can tell whether the new code is live.
// Run by ship.sh before committing.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const FILE = path.join(__dirname, "..", "_worker.js"), LINE = /^const VERSION = "[^"]*";$/m, src = fs.readFileSync(FILE, "utf8");
if (!LINE.test(src)) { console.error("_worker.js has no `const VERSION = \"…\";` line"); process.exit(1); }
const v = crypto.createHash("sha256").update(src.replace(LINE, "") + fs.readFileSync(path.join(__dirname, "..", "wrangler.jsonc"))).digest("hex").slice(0, 12);
fs.writeFileSync(FILE, src.replace(LINE, `const VERSION = "${v}";`)); console.log("server version:", v);
