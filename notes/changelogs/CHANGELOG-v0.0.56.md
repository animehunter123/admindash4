# admindash4 v0.0.56 — Duplication checks, new trees from the board, RemoteShell save without running, and the floating Save bar that finally appears

Schema **v31 → v32** — one migration, for the per-tree icon
(items 2 and 5). Your existing data file (and every old
backup) migrates on open: the new field is optional with a
safe default, so an old file loads exactly as before.
Cargo: **323 passed, zero warnings** (62 lib + 247 bin + 7
migrator bin + 7 migrator-compat). Frontend: build +
`tsc --noEmit` clean; node harnesses 196 files, **183
passed / 13 failed** after sequential re-runs (see
"Verification"). Playwright: **59 passed, 23 failed, 5 did
not run** — the same 59/23/5 as v0.0.55, the same 23
failures by category (see "Verification"; none of them is
in the eleven items here).

## Reading order — smallest change first

1. **§8, the "Mark as new!" row** (`frontend/src/styles/panels.css`,
   one rule + one media query) — the smallest fix, and the
   clearest mechanism (a global `select { width: 100% }`
   rule, measured at 1440px and 360px).
2. **§9, the missing widget badge** (`frontend/src/app.ts`,
   one guard condition) — the root cause was not the badge
   at all; the widget was never saved.
3. **§6, Filter items as you type** (`frontend/src/pages/manage.ts`,
   one debounced listener) — the existing search pattern,
   applied to one more input.
4. **§7, Backup moves + renames** (`backend/src/admin.rs`,
   one section moved) — a move, not a rewrite; the anchor
   stays the same id.
5. **§1, duplication checks** (`backend/src/model.rs`,
   `backend/src/admin.rs`, `backend/src/apps/*/mod.rs`,
   `frontend/src/app.ts`) — one rule, one helper, applied
   in six places; read the rule first, the places second.
6. **§3–4, RemoteShell save + navigate guard**
   (`frontend/src/apps/remoteshell.ts`) — the gate that
   was wrong, and the guard that was missing.
7. **§2 + §5, new trees and the delete flyout**
   (`backend/src/admin.rs`, `backend/src/apps/board/mod.rs`,
   `backend/src/layout.rs`, `backend/src/model.rs`,
   `backend/src/schema.rs`) — the only schema change;
   read it last, after the pieces it connects make sense.
8. **§10–11, the floating bar and the clone**
   (`backend/src/admin.rs`, `frontend/src/pages/manage.ts`,
   `backend/src/describe.rs`) — two forms that were never
   wired into the dirty tracker, and the history sentences
   that finally name what changed.

## 1. Duplication checks — unique titles, red highlight, blocked creation

The rule is the same everywhere, and it is stated once in
`backend/src/model.rs` (`dup_norm`): **trim surrounding
whitespace, then compare case-insensitively**. "Server
time", " server time " and "SERVER TIME" are the same
title. Every area gets the same two layers: a client-side
live check as you type (the input goes red with
`.field-error` and a red message, and the submit is
stopped in a capture-phase listener before htmx ever sees
it, so it works for htmx forms, fetch forms and plain
posts alike) and a server-side rejection as the backstop
(a 400 with the duplicate named), so a duplicate can never
be persisted even via a direct API POST.

Scopes, per area — because "unique" means something
different in each place:

- **Widgets page:** card titles are unique across all
  widgets. "New from template" shows the template title
  red immediately when it already exists (the templates
  ARE the shipped seed widgets, so on a fresh seed the
  prefilled name is red by design — and the title field
  selects its whole value on focus, so one keystroke
  replaces it). The title field always selects all on
  focus/open.
- **Message Board:** post titles are unique across all
  posts. Cloning a post appends " (copy)", so a clone can
  never create a duplicate.
- **Trees:** tree names are unique across the whole
  registry (rename and clone are refused server-side too).
  Folder names and URL names are unique **among siblings
  only** — two folders with the same name under different
  parents are fine. URL values are unique among siblings
  too, **not tree-wide**: the seed itself has `http://url01`
  twice and `http://url02` twice in different folders, so
  a tree-wide rule would make the seed data illegal.
- **RemoteShell:** saved-command labels are unique across
  all saved commands. Note: the seed ships four saved
  commands all labelled "hostname", so editing one of
  those will ask you to rename it first — that is the
  strict rule doing its job, not a bug.
- **Kanban:** board names are unique. Duplicate CARD names
  are fine and are never blocked.
- **CopyPasta:** no action — duplicates stay allowed
  there, as asked.

Measured in the new harness
`frontend/tests/v056-dup-checks.test.mjs` (13 checks, all
passing): widget duplicate red + blocked + 400 backstop,
unique title saves, template prefilled red + select-all,
board duplicate red, kanban duplicate red + 400 backstop,
tree rename red, sibling node title red, RemoteShell
label red.

Two things the browser pass caught that the code review
did not. First, the tree rename form's red border was
wiped the moment it appeared: the Manage dirty tracker
(`frontend/src/pages/manage.ts`, §4 refresh) clears
`.field-error` on every keystroke in a fetch form, and it
runs after app.ts's live check — the red message survived,
the border did not. `clearFormError` now leaves
`.field-error` alone on inputs carrying
`data-dup-titles`/`data-dup-urls` (those marks belong to
app.ts). Second, the board Trees row rendered the literal
text "admin.trees:" — the label key was missing from the
catalog. It is added now (`admin.trees`: "Trees" /
"ツリー"); the catalog is 2519 keys.

## 2. Message Board page: +New Tree and +New Top Level Button

The board panel (`render_panel`, shared by `/board` and
the home page — your photo is the home page) has a Trees
row now: "Trees: + New Tree + New Top Level Bookmarks +
New Top Level Administrative" (one top-level button per
registry tree, admin-only, like the rest of the panel).

- **+New Tree** opens a modal with a name field and an
  icon picker. The icon is **required** — unlike the URL
  or Folder options, which do not need one. Saving with
  no icon picked is blocked in the browser ("Pick an icon
  above before saving — a tree needs one.") and refused
  again by the server as the backstop. Picking an icon
  saves the tree and it appears in the sidebar with that
  icon.
- **+New Top Level `<name>`** opens the "Add a new item at
  the top level of the `<name>` tree…" modal for that tree
  (the same node form the Manage page uses).
- Both new modals warn on outside-click with unsaved
  input, through the app's standard discard guard ("Close
  without saving? / Are you sure you want to close without
  saving? Your changes will be lost." — Discard / Keep
  editing). A fresh modal with nothing typed closes
  silently; typing then clicking outside asks; Keep
  editing keeps the modal and the typed text; Discard
  closes it.

The icon lives on the tree itself: `TreeEntry` gains an
optional `icon` field (schema v32, see below). The
sidebar and topnav render `e.icon_name()` instead of the
old hardcoded bookmark/shield mapping, and a clone keeps
its source tree's icon. The rename form gets an optional
prefilled icon picker too.

Measured in `frontend/tests/v056-trees-manage.test.mjs`
(21 checks, all passing — items 2, 5, 6 and 7 share one
harness): row renders, modal opens, no-icon blocked,
with-icon saves, top-level modal names the right tree,
silent close on a fresh modal, discard prompt + Keep
editing + Discard.

## 3. RemoteShell save without running first

The "Nothing to save yet — run something first, then save
it." gate is gone — it was the wrong requirement. The
minimum is now **a label (autogenerated from the text) +
the command/script text itself**. Target/host are
**optional**: a command may run on whatever host the run
form picks later, and the server's
`check_saved_command_form` agrees. The dialog is
prefilled from the run form **as it stands** (method,
script toggle, command/script text, target, credentials,
host/group pickers) — not from the last run. An empty
command/script box still blocks, with a message naming
what's missing ("Type a command or script first, then
save it.").

One trap the browser pass caught, worth knowing if you
test this yourself: the page loads in **script mode** by
default, so the visible box is the script textarea and
the command input is hidden and empty. Typing into the
hidden command box and hitting Save correctly reports
that nothing is there — switch to Command mode first, or
type in the script box. Both modes are verified below.

Measured in `frontend/tests/v056-remoteshell.test.mjs`
(11 checks, all passing — items 3, 4 and 1-RS share one
harness): empty command blocks, command mode saves
without running, script mode saves without running.

## 4. RemoteShell steps page: navigate-away discard guard

Typing in the steps page now guards navigation. The
dirty test compares the run-form fields against a
baseline captured at boot (after any snapshot restore, so
a restored draft counts as clean until you change it).
When dirty:

- **In-app navigation** (any same-origin nav link —
  another webapp page like CopyPasta or Manage, another
  iframe, any nav item) is intercepted and asks "Leave
  without saving? / Are you sure you want to discard
  what you typed here? Your command or script will be
  lost." Cancel stays on the page; confirm discards and
  navigates.
- **beforeunload** covers refresh, tab close and browser
  back/forward with the browser's own native prompt. A
  refresh restores the typed draft from the snapshot (that
  is the desirable part — the snapshot is saved on
  beforeunload unless the navigation was a confirmed
  discard or an intentional save/delete reload).

Not covered: the guard only fires when the run form is
actually dirty — scrolling, opening a collapsed detail,
or changing only the run timeout does not count as dirty
(the timeout save updates just its own baseline entry).
Intentional CRUD reloads (save/delete/reorder) bypass
the guard by design, so they never ask.

Measured in `frontend/tests/v056-remoteshell.test.mjs`:
prompt on nav after typing, cancel stays, confirm
navigates to CopyPasta, no-changes navigation is
prompt-free.

## 5. Manage > Trees > "tree-switch": +New Tree and Delete Tree

The tree-switch section has the same **+New Tree** button
as item 2 — same modal, same icon requirement, same
discard warning. And the old delete button is now a
**Delete Tree mouseover flyout**: hovering (or focusing)
the "Delete tree" button reveals a menu with "Delete
tree `<name>`…", which opens the standard confirm modal
("Delete tree? / Delete the “`<name>`” tree and all of
its items? The Undo toast afterwards can bring it back,
and the whole-file history on /admin/history keeps the
data too."). Cancel keeps the tree; confirm deletes it
and the **Undo toast is offered** (the delete stashes the
tree and redirects with the undo token, like the app's
other deletes).

Measured in `frontend/tests/v056-trees-manage.test.mjs`:
flyout present with +New Tree, menu appears on hover,
confirm modal, cancel keeps, confirm deletes (tab gone),
Undo toast offered.

## 6. Manage > Trees > "Filter items" as-you-type

The filter no longer waits for Enter. Typing filters the
list below after the same **250 ms debounce** the board
search uses, by fetching the same GET URL and swapping
only the `#manage-tree-list` region (focus stays in the
input, the URL updates with `replaceState`, the Clear
link appears when filtering). A stale response can never
overwrite a newer one (sequence guard); a failed fetch
leaves the list alone. Enter still does the full GET, as
before. Clearing the input restores the full list.

Measured in `frontend/tests/v056-trees-manage.test.mjs`:
"Virtualization" narrows 23 rows to 1 without Enter;
clearing restores all 23.

## 7. Manage page > "Backup" section move + rename

The Backup section moved to the bottom, directly above
Reset. The section order is now: site, pages, tree, tags,
users, disk, help, **backup**, reset. It is renamed
**"History & Backups"** (heading + "On this page" nav
label, key `admin.nav_history_backups`). The section id
stays `manage-backup`, so every anchor still lands on it
— no link or reference needed changing, and the nav order
follows the new section order.

Measured in `frontend/tests/v056-trees-manage.test.mjs`:
backup directly above reset, titled "History & Backups",
nav anchor exists and lands on the section.

## 8. Message Board > New Post: "Mark as new!" row on one line

Your photo showed the checkbox + "Mark as new!" + "for"
on line one and the duration dropdown on line two. The
mechanism was the global form rule in
`frontend/src/styles/panels.css` — `input:not([type=
checkbox]), select, textarea { width: 100% }` — which
made the duration select full-width inside the "for"
label. The select is `width: auto` now, the two labels
are nowrap inline-flex rows that can never split
internally, and the "New until …" span (edit forms only)
is the one child allowed to wrap.

Measured in the browser at both widths, before and
after: at 1440px the row was 52.5px tall over two lines
(labels top 287, select top 306); now it is one line,
32.9px tall. At 360px it was three lines in v0.0.55 and
two lines after the first fix — the board panel is only
~200px wide there (58px icon rail + shell/main padding +
the composer's own padding) while the row needs ~230px
at full size. A media query under 480px tightens the
gaps, the select padding and the font just enough (the
modal forms are wider and never reach it): the row is
one line at 360px too, 25.6px tall. The navbar's own
"Mark as new!" row (the node modal) was already one line
at both widths — it rides in the wider modal dialog —
so there was nothing to mirror; the board composer was
the narrow case.

Measured in `frontend/tests/v056-new-badge-manage.test.mjs`
(16 checks, all passing — items 8, 9, 10 and 11 share
one harness): one line at 1440px and at 360px.

## 9. New badge NOT showing on /widgets (and /board)

Reproduced first, in the real browser, on the pristine
v0.0.55 tree: a JavaScript-only widget marked new was
**never created at all**, so there was no badge to show.
The mechanism was not the badge, the flag, or the
timestamp — it was app.ts's `htmx:configRequest` guard
(v3.11 §4), which matches ANY `form.composer`. The
widget form is `form.stack.composer`, and a JS-only
widget has an EMPTY `html` field — so the guard read it
as an empty post body, cancelled the request and toasted
"Write something in the post first — the body cannot be
empty." The server log showed no `POST /panels/widgets`
at all. v0.0.55's own harness passed because it used
fetch POSTs, bypassing the guard — which is why this
only showed up in real use.

The fix is one condition in `frontend/src/app.ts`: the
guard now only applies when the form carries the Tiptap
editor (`.editor[data-editor]`), which only the board
composer has. The widget form has no editor, so it is
never mistaken for an empty post again; the board
composer's empty-body block is unchanged.

Verified in the real browser: the JS widget saves via
the real UI, the badge shows immediately, still shows
after a reload, and shows on the home-page widget tile.
A board post marked new shows its badge too (created by
typing into the Tiptap editor — the guard still blocks
an empty body, as it should). Expiry reuses the v0.0.55
behaviour (stored timestamp + duration, computed from
the stored timestamp so a restore two weeks later shows
no badge); the v0.0.55 expiry harness still passes
unchanged.

Measured in `frontend/tests/v056-new-badge-manage.test.mjs`:
JS widget saves, badge immediate / after reload / on the
home tile, board post badge shows.

## 10. Manage floating save bar must appear on ANY change ANYWHERE

Reproduced on the pristine v0.0.55 tree: ticking an
expand-by-default checkbox left `#manage-floating-bar`
hidden, with no dirty forms at all. The mechanism: the
dirty tracker only covers `form[data-manage-dirty]`, and
the expand-defaults form — added in v0.0.55 — never got
the attribute. The rename and clone forms in the same
section were missing it too.

Fixed: the expand form and the rename form now carry
`data-manage-fetch` + `data-manage-dirty` +
`data-manage-label`; the clone form carries
`data-manage-dirty` only. The distinction matters: the
rename form's own button behaves exactly as before (its
303 is now followed for the Undo toast — see below),
while the clone form does NOT fetch-submit, so its own
Clone button keeps its plain POST and lands on the new
tree's tab. The floating Save can still submit the clone
by fetch — the clone is created, the page reloads on the
current tab instead.

The Undo toast had a second trap: a fetch with
`redirect: "manual"` cannot read the 303's Location
header, so the undo token would be swallowed and only a
plain "saved" toast would show. The expand-defaults and
tree rename/clone action patterns join
`followsUndoRedirect` in `frontend/src/pages/manage.ts`,
so the fetch follows the redirect and the Undo toast
survives a floating-bar or per-form save; "rename" maps
to the "Renamed" verb instead of falling through to
"Edited".

The audit of the rest of the page: users are modals (no
page forms); tags are modal buttons; the theme picker and
nav radios are intentionally live-saved and stay that
way; backup-now/restore are actions, not settings; the
cleanup filter is a filter. Everything that is a setting
on the page is now tracked.

History minidiff — your belief was wrong, and it is
worth saying plainly: the expand-defaults save used to
read "Changed the data (see the diff below for details.)"
with a minidiff of just `admindash4.json: changed`.
`describe_trees` in `backend/src/describe.rs` covered
registry add/delete/rename and the `admin_only` flag,
but not `expand_by_default`. It does now, for registry
trees and for the My Bookmarks default list: "Set the
tree “Bookmarks” to expand by default." / "Stopped
expanding the tree “Bookmarks2” by default." /
"Set your My Bookmarks list to expand by default."
(and the matching "off" sentences).

Measured in `frontend/tests/v056-new-badge-manage.test.mjs`:
rename raises the bar, expand ticks raise the bar,
floating Save clears the bar, history names both the
off and the on change.

## 11. Expand-by-default not applying after cloning

The root cause was item 10 — nothing else. Proved by
elimination, in the real browser, on the pristine
v0.0.55 tree: cloning Bookmarks → Bookmarks2, ticking
expand on the clone, and clicking the expand form's OWN
Save button worked end to end (a fresh browser context
showed Bookmarks2 open in the sidebar). The save path
and the load path were both fine; the only broken link
was the floating bar never appearing, so the tick was
never submitted when you used the floating Save.

With the item 10 fix, the same flow through the floating
bar works end to end: clone → tick expand on the clone →
floating Save → fresh browser context shows the clone
expanded in the sidebar. No migration, no load-path
change, no clone change was needed — the v0.0.55
migration only writes the default onto Bookmarks when
the key is absent, and the clone copies the key, both as
designed.

Measured in `frontend/tests/v056-new-badge-manage.test.mjs`:
clone lands on the new tab, ticking expand on the clone
raises the bar, floating Save clears it, fresh context
shows the clone expanded.

## Schema v31 → v32

One migration, `ad4_v31_to_v32` in `backend/src/schema.rs`
(32 steps now, current version 32):

- Registry trees gain an optional `icon` string (§2, §5):
  Bookmarks and clones get "bookmark", Administrative gets
  "shield" when the key is absent or holds a non-string
  value; an existing string icon is never rewritten.
- Unknown fields survive; the step is idempotent; the v11
  seed migrates to v32.
- Backup/restore round-trips the new field; the migrator
  binary and migrator-compat tests are updated (the
  hardcoded version assertions moved to 32, the store
  fixture to 32, and the four version pins in the node
  harnesses — cleaner-recursive-fetch, favicon,
  kanban-multiboard, single-json — moved to 0.0.56 / v32,
  as their own comments say the pins move with the
  version).

## Verification

Everything was verified in headless Chromium driving the
real UI (real form submits, real mouse paths), per the
project's testing skill. New harnesses, all green (61
checks total):

- **Duplication checks (item 1):**
  `v056-dup-checks.test.mjs`, 13 passed — widget red +
  blocked + 400, unique saves, template red + select-all,
  board red, kanban red + 400, tree rename red, sibling
  node red, RemoteShell label red.
- **Trees + Manage (items 2, 5, 6, 7):**
  `v056-trees-manage.test.mjs`, 21 passed — Trees row,
  icon required/saves, top-level modal, discard guard
  (silent / prompt / Keep editing / Discard), delete
  flyout + Undo, filter as-you-type + clear, backup
  moved + renamed + anchor.
- **RemoteShell (items 3, 4, 1-RS):**
  `v056-remoteshell.test.mjs`, 11 passed — empty blocks,
  command/script save without running, duplicate label,
  backdrop discard, nav guard (prompt / cancel / confirm
  / prompt-free).
- **Badge + Manage bar + clone (items 8, 9, 10, 11):**
  `v056-new-badge-manage.test.mjs`, 16 passed — JS widget
  badge immediate / reload / home tile, board post badge,
  one-line row at 1440px and 360px, floating bar on
  rename + ticks, history sentences, clone expand in a
  fresh context.

Cargo: **323 passed, zero warnings** (62 lib + 247 bin +
7 migrator bin + 7 migrator-compat) — up from 316 at the
v0.0.55 baseline; the new tests are the duplicate helpers,
the tree-icon migration, the expand-by-default
descriptions, and the new-tree creation path.
Frontend: build + `tsc --noEmit` clean. i18n catalog
2519 keys (was 2495); `merge-i18n.py` reports the same 39
pre-existing gaps as the baseline.

Node harnesses, 196 files: **183 passed, 13 failed**
after sequential re-runs (parallel run: 148 passed / 35
failed / 13 timed out; sequential re-run of the 48:
30 passed / 18 failed; targeted re-runs of the 6
fixable ones: all 6 pass). The v0.0.55 baseline
(pristine tree, same parallel runner, 120s timeout):
157 passed / 28 failed / 7 timed out of 192 files —
mostly parallel-load flakes plus the known
pre-existing failures (favicon 404, the bike asset,
us-spelling-guard on the old CHANGELOG-v0.0.54.md's UK
spellings, cleaner-login-redirect, six harness launch
crashes with no pipe:true). The four new v056
harnesses all pass. The 13 residual failures are all
in the baseline's failure set: favicon 404, the bike
asset (download-assets), cleaner-login-redirect,
history-live-browser, kanban-undo-browser,
nav-reveal-browser, restore-browser,
search-pill-browser, us-spelling-guard (old
CHANGELOG-v0.0.54.md's UK spellings — this changelog
is clean), buttonboard-stale, v052-iframe-open,
v053-tag-review-confirm, and v049-restore-video-browser
(one of the six no-pipe launch crashes).

Five old harnesses were failing for the first time
because of this round's own changes, and were fixed
as part of it (the product behaviour is intended; the
fixtures were written against the old behaviour):
the Playwright search spec re-seeded the same node
URLs ("/board", "/kanban") in every test — node URLs
are now unique by value among siblings, so the seeds
carry a per-test `?seed=` query string and the three
`/kanban$/` URL assertions allow the query; the
collapsed-sidebar harness seeded twenty "/board"
links — now `/board?probe=N`; tree-rename-clone
clicked "Delete tree" and waited for the confirm
modal — the button is now a hover flyout, so the test
hovers first; tag-autocomplete closed a dirty
RemoteShell dialog expecting silence — it now
answers the discard prompt; remoteshell-run-confirm,
v047-remoteshell-timeout, v049-remoteshell-saved-library
and v050-remoteshell-saved-list reloaded the page
after typing — the new beforeunload guard blocks the
goto, so they accept the native prompt. Two real
product bugs were found the same way: the My
Bookmarks node create/update 404'd for a fresh user
(the duplicate check looked the default list up
before it existed — fixed in `backend/src/bookmarks.rs`,
the check is skipped when the list does not exist
yet); and the Manage dirty tracker wiped the
duplicate red border on every keystroke (fixed in
`frontend/src/pages/manage.ts`, `clearFormError`
leaves `data-dup-*` inputs alone).

Playwright: **59 passed, 23 failed, 5 did not run** —
the same 59/23/5 as v0.0.55, and the same 23 failures
by category (5 ButtonBoard folder-seeding, 11 cleaner
fixture-restore, 3 hidden-app, 1 Manage "saved" toast,
1 search scope, 2 login-modal/¥); none of them is in
the eleven items here.

Smoke test (temp data dir, fresh seed, from the extracted
zip): anonymous `/` 200, `/board` 200, `/widgets` 200,
`/kanban` 200, `/help` 200, `/copypasta` 200,
`/buttonboard` 200, `/api/search-index` 200; `/links`
and `/admin/tree` 303 anonymous (login redirect, as
designed) and 200 logged in as admin. Home sizes on a
fresh seed with assets served: **634,914 bytes
anonymous / 813,555 logged in as admin** — note: the
v0.0.55 figures (42,133 / 220,088) were measured with
a server whose static dir was missing, so the 528 KB
inline search bundle was empty; measured the same way
(with assets served), v0.0.55 is 629,217 anonymous and
v0.0.56 is 634,914 (the +5,697 is the new Trees row,
the new-tree routes, and the catalog growth from 2495
to 2519 keys). Live schema after boot: **32** (seed
v11 migrated on boot); trees 23/23 nodes; Bookmarks
registry entry carries `icon: "bookmark"` and
`expand_by_default: true`, Administrative `icon:
"shield"`.

As always: this is headless-Chromium verification. The
things only you can check, in your real browser: the
"Mark as new!" row at your sidebar width and zoom; the
new badge by eye in both themes; the delete flyout felt
with a real mouse at your sidebar width; the RemoteShell
nav guard felt by hand (including the native
beforeunload prompt on refresh/tab-close, which
headless Chrome auto-dismisses); the floating bar felt
by hand across the whole Manage page; the duplicate red
in your real Brave at your font settings; plus the
standing list — the CopyPasta subnav at ~360px (the two
button groups still wrap there), the cleaner live-AD
steps (needs your Windows box and a snapshot before
step 3), Excel in real Excel/LibreOffice, the favicon
in your real Brave profile, Firefox, the JP Mac ¥
keyboard, the master-off POST /admin/ad save path, the
editor same-context re-login quirk, physical
mouse/keyboard Kanban drags, popup-blocker behavior,
physical `c`, the editor at narrow widths, and the
users-table staleness after delete-from-edit-modal
(known, left alone).
