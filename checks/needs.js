// What the site is allowed to touch. A file may only contact, store or ask for what is written down here for it;
// checks/check-needs.js refuses anything else and prints the line to add. Adding a line here is a decision: it changes what
// visitors' browsers do, so say who and why, and mention it on the privacy page (the check looks for the words in `privacy`).
const EVERY_PAGE = ["fonts.googleapis.com", "fonts.gstatic.com", "static.cloudflareinsights.com"];
const ADS = "pagead2.googlesyndication.com";

module.exports = {
  // ---- other companies' servers ----
  servers: {
    "fonts.googleapis.com": { why: "letter shapes", privacy: "Google Fonts" },
    "fonts.gstatic.com": { why: "letter shapes", privacy: "Google Fonts" },
    "static.cloudflareinsights.com": { why: "visitor counts", privacy: "Cloudflare Web Analytics", script: "a service that can't be pinned" },
    "challenges.cloudflare.com": { why: "the \"are you human\" check on forms", privacy: "Cloudflare Turnstile", script: "a service that can't be pinned" },
    "pagead2.googlesyndication.com": { why: "ads", privacy: "Google AdSense", script: "a service that can't be pinned" },
    "cdnjs.cloudflare.com": { why: "the map library (Leaflet)", privacy: "cdnjs" },
    "tile.openstreetmap.org": { why: "map pictures", privacy: "OpenStreetMap" },
    // contacted by our server, never by the visitor's browser
    "servicecu.org": { why: "official exchange rates" },
    "www.dodcommunitybank.com": { why: "yen and won rates" },
  },
  // ---- kept in the visitor's own browser ----
  keeps: {
    military_favorites: { why: "saved places", privacy: "saved favorites" },
    military_recently_viewed: { why: "the recently viewed row", privacy: "recently viewed" },
    military_onboarding_seen: { why: "show the welcome window once", privacy: "welcome message" },
    "arrival_checklist_*": { why: "ticked items in the arrival guide", privacy: "arrival checklist" },
  },
  // ---- asked of the visitor's device ----
  asks: {
    location: { why: "sort by closest to me", privacy: "your location" },
    clipboard: { why: "copy link" },
    "share sheet": { why: "share button on phones" },
    "pop-up alert": { why: "says why sorting by location isn't possible" },
  },
  // ---- settings of the server: "binding" must be in wrangler.jsonc, "secret" is typed into the Cloudflare dashboard ----
  env: { ASSETS: "binding", REVIEWS_KV: "binding", PHOTOS_BUCKET: "binding", ADMIN_KEY: "secret", TURNSTILE_SECRET_KEY: "secret", DISCORD_WEBHOOK_URL: "secret" },
  // ---- stored on the server ----
  stores: {
    "reviews:*": { why: "reviews of one listing", privacy: "written review" },
    "photos/*": { why: "photos added to reviews", privacy: "photo" },
    feedback: { why: "feedback and correction messages", privacy: "feedback form" },
    suggestions: { why: "suggested places", privacy: "suggestion form" },
    "ratelimit:*": { why: "at most 5 reviews an hour (deleted after an hour)", privacy: "IP address" },
    "ratelimit-suggest:*": { why: "at most 5 suggestions an hour (deleted after an hour)", privacy: "IP address" },
    "ratelimit-feedback:*": { why: "at most 5 messages an hour (deleted after an hour)", privacy: "IP address" },
    "gas:*": { why: "gas prices typed in on the admin page" },
    "fx:scu:v3": { why: "last good Service Credit Union rates" },
    "fx:cb2:*": { why: "last good Community Bank rates" },
  },
  // ---- copies of other people's code in this repository: exact version, exact contents ----
  libraries: {
    "lenis.min.js": { what: "smooth scrolling", version: "1.3.17", sha256: "ec50729f24330e551be025def3e7bd2932305fe3fa4cbba067b2a38c73882fa9" },
    "qrcode.min.js": { what: "QR codes", version: "1.5.1", sha256: "300b302349d92d4e642ae11504bc3d3e0f126e5acd22e18b912ce4a70db945e1" },
  },

  // ---- what each file touches. "every base page" and "every guide" stand for all nine of them ----
  files: {
    "every base page": { servers: [...EVERY_PAGE, ADS, "cdnjs.cloudflare.com", "challenges.cloudflare.com"] },
    "every guide": { servers: [...EVERY_PAGE, ADS] },
    "guide.js": { keeps: ["arrival_checklist_*"] },
    "index.html": { servers: [...EVERY_PAGE, ADS] },
    "about.html": { servers: [...EVERY_PAGE, ADS] },
    "privacy.html": { servers: [...EVERY_PAGE, ADS] },
    "terms.html": { servers: [...EVERY_PAGE, ADS] },
    "404.html": { servers: EVERY_PAGE },
    "search.html": { servers: EVERY_PAGE },
    "suggest.html": { servers: [...EVERY_PAGE, "challenges.cloudflare.com"], calls: ["POST /api/suggestions"] },
    "listing.html": { servers: [...EVERY_PAGE, ADS, "challenges.cloudflare.com"], calls: ["GET /api/reviews", "POST /api/reviews", "DELETE /api/reviews", "POST /api/feedback"], keeps: ["military_recently_viewed"], asks: ["clipboard", "share sheet"] },
    "admin.html": { servers: EVERY_PAGE, calls: ["GET /api/export", "GET /api/feedback", "PATCH /api/feedback", "GET /api/suggestions", "PATCH /api/suggestions", "GET /api/gas", "POST /api/gas"] },
    "base.js": { servers: ["tile.openstreetmap.org"], calls: ["POST /api/feedback"], keeps: ["military_onboarding_seen", "military_recently_viewed"], asks: ["location", "pop-up alert"] },
    "money.js": { calls: ["GET /api/gas", "GET /api/rates"] },
    "shared.js": { keeps: ["military_favorites"] },
    "hours.js": {},
    "motion.js": {},
    "base.css": {},
    "guide.css": {},
    "page.css": {},
    "_worker.js": {
      servers: ["challenges.cloudflare.com", "servicecu.org", "www.dodcommunitybank.com"],
      env: ["ASSETS", "REVIEWS_KV", "PHOTOS_BUCKET", "ADMIN_KEY", "TURNSTILE_SECRET_KEY", "DISCORD_WEBHOOK_URL"],
      stores: ["reviews:*", "photos/*", "feedback", "suggestions", "ratelimit:*", "ratelimit-suggest:*", "ratelimit-feedback:*", "gas:*", "fx:scu:v3", "fx:cb2:*"],
    },
  },
};
