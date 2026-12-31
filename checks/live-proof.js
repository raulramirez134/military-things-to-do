// Used by selftest.js only: serves a copy of the site (with a mistake in it) on this machine and lets check-live.js look at it as if it
// were the live site. The check runs from the real repository, so "what is live" and "what should be live" differ like after a failed deploy.
const cp = require("child_process"), path = require("path"), dir = process.argv[2];
(async () => {
  const site = await require(path.join(dir, "checks/site-server.js")).serveSite();
  const c = cp.spawn(process.execPath, [path.join(__dirname, "check-live.js"), "--quick"], { env: { ...process.env, SITE_URL: site.url }, stdio: "inherit" });
  c.on("close", (code) => { site.close(); process.exit(code); });
})();
