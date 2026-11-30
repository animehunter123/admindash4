# webapp-as-a-page template

A minimal working example page for admindash4: **DNS/DHCP Cleaner** — a
form + a table + one API endpoint, built the admindash4 way (Axum handler
+ Maud template reusing the shell, htmx for the refresh, no TypeScript).

## Files

- `hello-webapp.rs` — the minimal starting point for a new page: one
  handler + one API fragment, with the five registration spots marked.
  Copy it to `backend/src/apps/<your-app>/mod.rs` and follow the
  checklist in `../WEBAPP-AS-A-PAGE.md`.
- `dns-dhcp-cleaner.rs` — now a pointer, not a copy: the shipped
  example lives in `backend/src/apps/dnsdhcp/mod.rs` (v0.0.27 §3,
  promoted there in the v0.0.28 refactor). Do not copy it — start
  from `hello-webapp.rs`.
- `../WEBAPP-AS-A-PAGE.md` (in `notes/`) — the guide: the exact steps to
  add a page, where the route/nav/visibility/search pieces live, how to
  store its data, how to test it, and what NOT to touch.

## What the example does

The page lists three stale DHCP leases (seeded example data) and lets a
logged-in user check one hostname against DNS. A hostname that still
resolves is live ("do not remove it from DHCP"); one with no DNS record
is stale ("safe to remove"). The check is read-only — nothing here
changes the network, on purpose.

## Try it (once wired)

1. Wire it in — it is already wired: the route is in
   `backend/src/main.rs`, the handlers in
   `backend/src/apps/dnsdhcp/mod.rs` (see `notes/CHANGELOG.md` §3 for
   the original patch).
2. `cargo build` in `backend/`, `npm run build` in `frontend/`.
3. Boot the server and open `/dns-dhcp-cleaner` logged in as `admin`.
   You should see the form, the three seeded leases, and a "Check DNS"
   button per row. Type `localhost` and check: it resolves. Type
   `old-printer.lan` and check: no DNS record, stale.
4. Log out and open the same URL: 404 ("not available to you right
   now") — the page is logged-in only.

## Copy it for your own page

1. Copy `hello-webapp.rs` to `backend/src/apps/<your-app>/mod.rs`,
   rename the structs / handlers / routes, and replace the content
   with your page.
2. Follow the guide's checklist — route, handler, nav row, icon,
   frontend entry (only if the page ships its own TypeScript), then
   the tests.
3. Keep it small: one page handler + one API endpoint is enough to
   learn the shape. Add a second endpoint only when the first one
   works in the browser.
