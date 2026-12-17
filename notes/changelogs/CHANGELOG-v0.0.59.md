# admindash4 v0.0.59 — how the v0.0.58 autologout works, the ButtonBoard "+ +" button fixed, wider gaps between board sections, and a + New Tree button on the ButtonBoard page

Schema **v32 stays v32** — no migration, no new stored field.
Nothing in this round needed to persist anything new: the
autologout section is words only, the double-plus fix is an
i18n label plus an icon, the section gap is one CSS rule, and
the + New Tree button reuses the existing modal, route and
duplicate check.
Cargo: **324 passed, zero warnings** (62 lib + 248 bin + 7
migrator bin + 7 migrator-compat — the same 324 as v0.0.58).
Frontend: build + `tsc --noEmit` clean; node harnesses 199 files,
**182 passed / 17 failed** (see "Verification").
Playwright: **59 passed, 23 failed, 5 did not run**.
New harness `frontend/tests/v059-items.test.mjs`: **27 checks,
all pass**.

## Reading order — smallest change first

1. **§1, how the autologout works** (`CHANGELOG-v0.0.59.md`
   only) — no code at all, just the explanation Lock asked
   for, with the exact places to read.
2. **§2, the double plus** (`i18n/frag-admin.json`, one label;
   `backend/src/admin.rs`, one icon; `backend/src/apps/
   buttonboard/mod.rs`, nothing — the button already had the
   icon) — the smallest code change, and the clearest
   mechanism (the label carried its own ＋).
3. **§3, the section gap** (`frontend/src/styles/app.css`,
   one rule) — the sections touched because nothing put
   space between them.
4. **§4, the + New Tree button** (`backend/src/apps/
   buttonboard/mod.rs`, one button in the page head) — it
   opens the modal that already exists, so the change is
   the button and its place in the header.

## 1. How the v0.0.58 autologout works — the explanation

Lock asked for this in words, so here it is, briefly, with
the exact files to study. Nothing in the code changed for
this item: the explanation was checked against the code and
it holds (see the check at the end of this section).

**The rule, in one sentence: 60 minutes means 60 minutes
since you logged in, absolute — not since your last click,
and activity does NOT reset the timer.** An unattended
logged-in tab stops being logged in within the hour,
however busy it was. That is the safer reading for a
shared homelab homepage, and it is also the only reading
the server can enforce: a session that never extends
itself has one deadline, and the browser and the server
agree on it.

**Two halves, same hour:**

- **Server** (`backend/src/auth.rs`). Password sessions
  live in an in-memory map, `Sessions` (line 183), not in
  the database — that is why no schema change was needed.
  `SESSION_TTL` (line 52) is `60 * 60` seconds. At login,
  `Sessions::create` (lines 189–194) stores the expiry as
  `now + SESSION_TTL`. `Sessions::get` (lines 196–198)
  only checks whether that expiry has passed — it never
  writes a new one, so nothing extends a session, ever.
  The login cookie carries the same hour:
  `Max-Age=3600` (line 422). A test pins the value
  (`auth::tests::session_ttl_is_sixty_minutes`, lines
  567–569), so a future "restore 12h" edit has to say
  why. The logout itself is `logout` (lines 433–448):
  it removes the token from the map and clears the
  cookie (`Max-Age=0`).
- **Browser** (`frontend/src/app.ts`, the block at lines
  10327–10516, with a long comment at the top explaining
  the same choices). One shared timestamp in
  localStorage, `eu_session_started_at` (key at line
  10376), is written on the first logged-in page load
  after a login — a login POST lands straight on a
  logged-in page, so first-seen-logged-in is the login,
  to within a page load. Every open tab reads the SAME
  timestamp and checks every 15 seconds (`CHECK_MS`,
  line 10385; the check is `tick`, line 10475, run by
  `setInterval` at line 10515), so every tab reaches
  the deadline together. The tab that gets there first
  also writes `eu_autologout_at` (line 10377), and the
  other tabs hear it through the `storage` event
  (lines 10499–10501) and log out at once instead of
  waiting for their own next tick. At 55 minutes
  (`WARN_MS`, line 10384) a toast warns: "You will be
  logged out in 5 minutes — save your work now."
  (`toast(t("ui.autologout_warn", …))`, line 10495).
  At 60 minutes the tab POSTs `/logout` and returns to
  `/` (`doLogout`, lines 10425–10439); the next load
  toasts "You were logged out after 60 minutes."
  (`ui.autologout_done`, line 10507, from a
  sessionStorage flag). A fresh login writes a fresh
  timestamp, so logging back in starts a new 60 minutes.
  The six texts live in `i18n/catalog.json`
  (`ui.autologout_warn/done/title/dirty_msg/now/stay`,
  lines 9070–9094).

**Unsaved work is not silently lost.** At expiry,
`expire` (lines 10441–10473) checks `hasUnsavedWork`
(lines 10417–10424): a dirty Manage form (the floating
Save bar's marker) or a dirty open dialog. If there is
any, the shared confirm modal asks first — "Your
session has expired", "Log out now" / "Stay on this
page" (`EUConfirm` with `ui.autologout_title` /
`ui.autologout_dirty_msg` / `ui.autologout_now` /
`ui.autologout_stay`, lines 10454–10457). Stay snoozes
10 minutes (`SNOOZE_MS`, line 10381, stored as
`eu_autologout_snooze_until`, line 10378) and asks
again; the server session is already over by then, so
a save after staying will ask you to log in again —
the message says so, rather than letting the save fail
silently. RemoteShell needs no special case: its own
beforeunload guard saves the draft and prompts on the
way out, as before.

**One honest limit: domain/SSO auto-login has no server
session at all** — the trusted header re-authenticates
every request — so the server TTL cannot log it out.
The browser timer still fires and logs the tab out, but
the next request re-authenticates. Password sessions log
out completely. That is a property of SSO, not a gap in
the timer.

**How it was verified without waiting an hour:** the
block has a test seam, `window.__AD4_AUTOLOGOUT =
{ totalMs, warnMs, checkMs }` (comment at lines
10370–10373, read at line 10382), set before app.js
loads — it is never set by the app itself. The v0.0.58
harness (`frontend/tests/v058-items.test.mjs`, 12
checks) shortens the hour to seconds and proves the
warning toast, both tabs logging out together through
the storage signal, the logged-out notice, a fresh
login starting a new hour, and the dirty-work prompt
with its 10-minute snooze.

**Check done for this item:** every file and line above
was opened and confirmed while writing this section —
the constants, the `get` that never extends, the
cookie, the test, the timer block, the toast lines and
the i18n strings. No bug turned up, so no code changed.

## 2. ButtonBoard "+ + New top-level item" is one + now

Lock's photo: the Add button in each tree section reads
"+ + New top-level item" — two plus signs. The Clone
tree button beside it reads right: one icon + clean
text.

The mechanism is a label that carried its own plus.
`admin.new_top_level_item` is "＋ New top-level item"
(fullwidth ＋, `i18n/frag-admin.json`), and the
ButtonBoard button (`backend/src/apps/buttonboard/
mod.rs`, line 223) renders it next to
`layout::icon("plus")` — icon plus plus-text. The same
label is also the Manage nav button (`backend/src/
admin.rs`, line 175), but that button renders the text
alone, with no icon — there the ＋ was the only plus,
and it looked right.

The fix follows the pattern the codebase already uses
for icon+text buttons (`board.new_post` is " New post",
`kanban.add_card` is " Add card" — the icon supplies
the plus, the text starts with a space): the label
loses its ＋ (" New top-level item", Japanese " 新しい
最上位アイテム") and the Manage button gains the
`icon("plus")` the ButtonBoard button already had, so
both buttons now render icon + clean text, exactly
like Clone tree. The ButtonBoard line itself is
unchanged — it already had the icon; only the label
it prints changed.

The audit — every other button whose label starts with
+/＋, checked in the browser and in the code:

- `admin.new_tree_button` ("+ New Tree", Manage tree
  switch and now §4) — text only, no icon: one +.
- `admin.add_user` ("＋ Add user"), `cleaner.add_server`
  / `cleaner.add_site` ("＋ Add server/site"),
  `remoteshell.add_group` / `remoteshell.add_host` /
  `remoteshell.save_command_btn`, `widgets.add_command`,
  `widgets.new_short` ("＋ New") /
  `widgets.new_from_template_short` ("＋ From template")
  — all text only, no icon: one ＋ each, unchanged.
- `board.new_post`, `kanban.add_card` / `add_column` /
  `new_board`, `bookmarks.add_item` — icon + a label
  that starts with a space, never a plus: one + each,
  unchanged.

The ButtonBoard Add button was the only double-plus in
the app. `admin.new_tree_top_level` ("+ New Top Level")
has no render site at all (a leftover key) and was left
alone.

Verified in the sandbox browser
(`frontend/tests/v059-items.test.mjs`): the Add button
on both sections reads "New top-level item" with a
plus icon and zero + characters in its text; Clone
tree is byte-for-byte the same text as before; the
Manage add button is icon + "New top-level item"; the
Widgets "＋ New" button is untouched (text ＋, no
icon); and the sweep finds no button on /buttonboard,
Manage or /widgets that renders both a plus icon and
a label starting with +/＋.

## 3. The gap between ButtonBoard sections was 0px — now 28px

Lock's photo: the Bookmarks section and the
Administrative section sit almost touching. Measured
in the browser on the baseline: the gap between the
bottom of one `.bb-section` and the top of the next
was **0px** at both 1440px and 360px.

The mechanism is absence, not a wrong value: a
`.bb-section` had no margin at all. Its `h2` has
`margin: 0 0 .55rem` (no top margin) and the grid has
no bottom margin, so one section ended and the next
began on the next pixel. The intro paragraph above
the first section has its own `margin-bottom: 1rem`,
which is why the first section never looked cramped —
only the gaps between sections were missing.

The fix is one CSS rule (`frontend/src/styles/app.css`):
`.bb-page .bb-section:not(:last-child) { margin-bottom:
1.75rem; }` — 28px between sections. Scoped to
`.bb-page` (the /buttonboard wrapper) on purpose: the
home-page panel renders the same sections through the
same `bb_sections` but outside `.bb-page`, so the home
panel is pixel-for-pixel unchanged. The tile grid
itself (`.bb-grid`: columns, gap, tile size) is
untouched.

Verified in the sandbox browser: the gap is **28px**
at 1440px and **28px** at 360px (was 0px at both);
the tile count is identical at both widths; no
horizontal overflow at either width.

## 4. + New Tree on the ButtonBoard page, after Autosort ON

Lock's photo: "Need to add a + Tree button here",
pointing at the top-right of the ButtonBoard page,
next to "Autosort ON" / "Tags in all trees". There is
now a **+ New Tree** button in the page head
(`div.bb-head span.actions`), after the Autosort
control and before "Tags in all trees".

It is the existing +New Tree flow, not a new one:
the button (`backend/src/apps/buttonboard/mod.rs`,
`buttonboard_page`) is admin-only — creating a tree
needs admin, and the route refuses non-admins anyway
(`need_admin` on both the GET and the POST,
`backend/src/admin.rs`) — and it opens the same modal
Manage uses (`hx-get="/admin/trees/new?from=nav"`,
`hx-target="#modal-body"`), so everything v0.0.56/57
built into that modal comes along free: the icon is
required (the client blocks the save and the server
refuses it as the backstop), the name is checked live
against every existing tree (`data-dup-titles`) and
refused server-side too, and an outside-click with
typed text asks "Close without saving?" like every
modal. The label is the existing `admin.new_tree_button`
("+ New Tree", text only — one +, see §2). `?from=nav`
means the create returns to the page the user was on:
after saving, the browser lands back on /buttonboard
with the Undo toast (the new tree is stashed as
`tree-added`, so Undo removes it again) and the new
tree's section revealed in the sidebar
(`hl=section:<id>`).

After creating, the new tree is a normal tree: it gets
its own section on /buttonboard (the page renders
every registry entry as a section, with the same Add /
Clone / Delete buttons as the others), and it shows in
the navbar and in Manage > Trees like any tree.

Verified in the sandbox browser: the button is in the
head after Autosort ON and before "Tags in all trees";
anonymous visitors do not see it; click opens the
+New Tree modal; saving with no icon is refused (the
error line shows, the modal stays open); typing the
existing name "Bookmarks" goes red; outside-click
with typed text asks "Close without saving?" and
"Keep editing" keeps the typed name; picking an icon
and saving "V059 Harness Tree" lands back on
/buttonboard with the new section on the page and the
Undo toast, and the tree is in Manage too. The
spacing from §3 holds with the third section in place.

## Schema v32 → v32 (no change)

No new stored field was needed anywhere: §1 is words
only, §2 is an i18n label plus an icon, §3 is CSS, and
§4 reuses the existing tree-create route, modal and
duplicate check. Schema stays v32, the migrator is
untouched, and backups restore exactly as before.

## Verification

- Cargo: 324 passed (62 lib + 248 bin + 7 migrator bin + 7
  migrator-compat), 0 failed, zero warnings — the same 324
  as the v0.0.58 baseline.
- Frontend: `npm run build` clean, `tsc --noEmit` clean.
- Node harnesses: 199 files, **182 passed, 17 failed**.
  The same 182/17 totals as the v0.0.58 baseline run of this
  tree (baseline: 182 passed / 17 failed over the same 199
  files, the new v059 harness failing on the baseline by
  design). The failure SET moved by two in each direction,
  both explained: v059-items now passes (27/27 — it failed
  on the baseline because the three issues were still there)
  and cleaner-spinners passes this run (it failed on the
  baseline and passes standalone — a timing flake under
  suite load); navbar-refresh-align and v052-visibility-
  banner failed in the suite run but pass standalone
  (navbar-refresh-align "all passed"; v052-visibility-banner
  50/50 on the retry, after one standalone crash with the
  same navigation-abort — both hover/navigation timing
  flakes under load, not product failures). The other 15
  failures are the same in both runs: the 12 in the v0.0.58
  failure set (favicon 404, the bike asset, cleaner-login-
  redirect, history-live-browser, kanban-undo-browser,
  nav-reveal-browser, restore-browser, search-pill-browser,
  us-spelling-guard on the old CHANGELOG-v0.0.54.md, v052-
  iframe-open, v053-tag-review-confirm, v049-restore-video-
  browser) plus buttonboard-stale, which crashes at the same
  line in both runs (see below) — and v015-editor /
  v015-search, which fail only when run from the repo root
  and pass from `frontend/`, as on v0.0.57/v0.0.58. One
  baseline-only note: buttonboard-stale fails 3/3 here
  (suite, standalone, and again post-change, all at line
  251 — the sidebar pencil click in scenario C: the
  hover-flyout machinery moves the row between the sidebar
  list and the flyout panel while the harness waits on a
  computed display that reads "flex" even inside a
  display:none ancestor, so the click races the move). It
  is pre-existing, unrelated to this round (nothing here
  touches the sidebar, the flyouts or the pencil), and left
  alone — but it is a real race worth a look on its own.
- Playwright: **59 passed, 23 failed, 5 did not run** —
  the same 59/23/5 as the v0.0.58 baseline run of this
  tree, the same 23 failures by test (5 ButtonBoard
  folder-seeding, 11 cleaner fixture-restore, 3 hidden-app,
  1 Manage "saved" toast, 1 search scope, 2 login-modal/¥).
- New harness `frontend/tests/v059-items.test.mjs`: 27
  checks, all pass — the per-item cycles in §2–§4 above,
  each reproduced on the baseline first (the double-plus
  text, the 0px gap, the missing button) and re-verified
  after the fix.
- Smoke (from the extracted zip, built from scratch):
  `/` 200, `/board` 200, `/widgets` 200, `/kanban` 200,
  `/help` 200, `/copypasta` 200, `/buttonboard` 200,
  `/api/search-index` 200 — all anonymous. `/links` and
  `/admin/tree` are 303 anonymous (login required, as
  designed) and 200 logged in as admin. The from-scratch
  build was `npm ci` + `npm run build` + `cargo build`,
  clean, zero warnings; the home page carries "0.0.59".
- Home size (fresh seed, from the extracted zip):
  **816,489 bytes logged in / 638,434 anonymous** (v0.0.58:
  816,441 / 638,386 — the +48 / +48 is the new head button
  and the one CSS rule, no regression).

Not verified in a real browser — still only you can check:

- The ButtonBoard head at your sidebar width and zoom:
  the + New Tree button sitting after Autosort ON, and
  the 28px section gaps by eye in both themes.
- The standing unverified list from v0.0.58 carries over
  unchanged (the 60-minute logout felt by hand in your
  own Brave — the warning toast at 55 minutes, the
  logout at 60, all your tabs going together, and a
  fresh login after; the second Reset Cancel clicked by
  hand on your machine; the red delete flash seen by
  eye; the chevron-free rail at your sidebar width and
  zoom; live-AD cleaner steps incl. the 400-record
  ping, Excel in real Excel/LibreOffice, favicon in
  your real Brave profile, Firefox, JP Mac ¥ keyboard,
  the master-off POST /admin/ad save path, physical
  kanban drags, popup-blocker behavior, physical `c`,
  editor at narrow widths, users-table staleness after
  delete-from-edit-modal — known, left alone).
