# militarythingstodo.com

Free directory of places near US military bases: static pages plus one Cloudflare Worker (`_worker.js`). Whatever reaches `main` is live within minutes.

The owner can't code. He describes what he sees on the live site, often with a screenshot. Answer him in plain words: what was wrong, what a visitor sees now, what stops it from coming back.

## When he corrects something

The **ledger**, `checks/mistakes.js`, holds every mistake that ever reached him or a visitor. He asked for one thing above all: never having to give the same correction twice. So every correction goes red before it gets fixed:

1. Search the ledger. If the mistake is on it, its rule has a hole, and that hole is the real bug.
2. Add or widen the entry, in his exact words, with a `putBack` that recreates what he saw.
3. Run `ONLY="<id>" node checks/selftest.js` and see `MISSED`. That is the gap that let it through.
4. Write the rule until it says `caught`.
5. Fix the site, then look at the same spot on all bases.

Done means: caught, right on every base, live. If the cause is on Cloudflare's or Google's side, the entry is still added, with a rule in `checks/check-live.js`.

## One copy

Every repeated mistake on this site came from copies that drifted apart. Each thing lives in one place, so a fix reaches every base:

- `base.js`, `base.css`: all base pages. The page itself holds only the facts of its base: `const BASE = {...}`, tabs, events, help cards, its drawing.
- `shared.js`: search, icons and colours, favorites, forms, browser storage, for every kind of page.
- `hours.js` opening hours and holidays (`openState()` is the only way to say open or closed), `money.js` rates and gas, `guide.js` + `guide.css` arrival guides, `page.css` text pages.
- `checks/needs.js`: every server, storage key and permission the site may use. A new one is a decision: write down why, and name it on the privacy page.

## Working here

- After each edit: `checks/run.sh fast` (seconds). It reads the pages the way a browser would and names the line.
- To production: `checks/ship.sh <message-file>`, the only way to `main`. It checks, commits, merges, waits for the deploy, checks the live site and rolls back by itself. He wants finished work shipped without being asked. Leave the files alone while it runs: the checks read them as they go.
- `checks/suite.js` skips whatever a change can't affect. `--fresh` runs everything.
- A bug hunt that fails saves its case in `checks/found-bugs.json`. Commit it: it is replayed on every later run.
- New base: `checks/NEW_BASE_CHECKLIST.md`. Each rule's meaning is in the message it prints.

## What the code can't tell you

- Reviews, feedback and suggestions are shared by staging and production. Try forms on `checks/site-server.js`, never on a deployed address: a test review there is public.
- `dist` is in kilometres on every base, also where the page shows miles. Hours are 24-hour times.
- Places come from sources you opened: address, hours, phone and pin each looked up. "Check current hours" is honest, a guess is not. Every lookup of hours is written down, also when nothing changed: `node checks/looked-up.js <id> <id>`. `--oldest 100` says which places are due next. "Get directions" goes to the pin, so compare the pin with the place's own map entry too and write that down with `--pin`.
- `onBase:true` in the data file marks a place on an installation: US holidays count there, off base those of the country. Seasons are written with months: `Apr–Oct: Daily 9:00–18:00 · Closed Nov–Mar`. A zoo, garden or castle looked up in summer closes earlier in winter, so look for both. Hours that end on a date (a closing week, this year's season) get that day in `lookAgain` in `checks/lists.js`. Directory sites are often wrong about hours: the place's own website decides, then its map entry.
- Drawings are flat with round line ends, in the site's colours, without letters, shadow or shine. He rejected everything that looked 3D or cut off.
- `ADMIN_KEY`, `TURNSTILE_SECRET_KEY` and `DISCORD_WEBHOOK_URL` exist only in the Cloudflare dashboard. The repository is checked for secrets.
