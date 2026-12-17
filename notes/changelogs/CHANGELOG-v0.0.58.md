# admindash4 v0.0.58 — 60-minute autologout, the second Reset Cancel fixed for every double confirm, a red flash when a tree is deleted, Add / Clone / Delete on every ButtonBoard tree, and a chevron-free collapsed rail that opens on click and hover

Schema **v32 stays v32** — no migration, no new stored field.
Nothing in this round needed to persist anything new: the
autologout is a session lifetime plus a browser timestamp,
the confirm fix is a counter, the delete flash is a CSS
class, the ButtonBoard buttons reuse existing modals, and
the rail flyout moves a list that already exists.
Cargo: **324 passed, zero warnings** (62 lib + 248 bin + 7
migrator bin + 7 migrator-compat — the +1 in bin is the
new test pinning the 60-minute session TTL). Frontend:
build + `tsc --noEmit` clean; node harnesses 198 files,
**186 passed / 12 failed** (see "Verification").
Playwright: **59 passed, 23 failed, 5 did not run** — the
same 59/23/5 as v0.0.57, the same 23 failures by category
(see "Verification"). New harness
`frontend/tests/v058-items.test.mjs`: **82 checks, all pass**.

## Reading order — smallest change first

1. **§3, the delete-tree flash** (`backend/src/admin.rs`,
   one new helper; `frontend/src/app.ts`, one new function)
   — the smallest fix, and the clearest mechanism (the
   flash only ever ran for node deletes, never for whole
   trees).
2. **§4, the ButtonBoard buttons** (`backend/src/apps/buttonboard/mod.rs`,
   one closure) — three buttons per section, reusing the
   modals that already exist.
3. **§2, the second-confirm Cancel** (`frontend/src/app.ts`,
   one function rewritten) — the shared confirm stops
   comparing two clocks and counts its own closes instead.
4. **§5, the collapsed rail** (`frontend/src/app.ts`,
   the flyout machinery; `frontend/src/styles/app.css`,
   two hide rules) — the chevron was a specificity loss,
   the dead click was a list that was never a flyout.
5. **§1, the autologout** (`backend/src/auth.rs`, two
   constants; `frontend/src/app.ts`, one new block) — the
   longest section, because the choice of what "60 minutes"
   means had to be stated and the cross-tab design
   explained.

## 1. Autologout after 60 minutes, on all tabs

The choice, stated plainly: **60 minutes means 60 minutes
since you logged in, absolute — not since your last click,
and activity does NOT reset the timer.** That is the safer
reading (an unattended logged-in tab is the risk, however
busy it was), and it is also the only reading the server
can enforce: a session that never extends itself has one
deadline, and the browser and the server agree on it.

Two halves, same hour:

- **Server.** Password sessions already existed
  (`backend/src/auth.rs`, the in-memory `Sessions` map),
  with a 12-hour absolute lifetime — `get()` never
  extended a session, so the TTL was already absolute.
  `SESSION_TTL` is now **12h → 60 minutes**, and the
  login cookie's `Max-Age` is **43200 → 3600**. A new
  cargo test pins the value (`auth::tests::session_ttl_is_sixty_minutes`),
  so a future "restore 12h" edit has to say why. No
  schema change: a session is not stored data, it is a
  map in memory.
- **Browser.** A new block at the end of
  `frontend/src/app.ts` keeps one shared timestamp in
  localStorage, `eu_session_started_at`, written on the
  first logged-in page load after login (a login POST
  lands straight on a logged-in page, so first-seen-
  logged-in is the login, to the second). Every open tab
  reads the SAME timestamp and checks every 15 seconds,
  so every tab reaches the deadline together. At 55
  minutes a toast warns: "You will be logged out in 5
  minutes — save your work now." At 60 minutes the tab
  POSTs `/logout`, writes `eu_autologout_at` (the other
  tabs hear it through the `storage` event and log out
  at once, instead of waiting for their own next tick),
  and redirects to `/`, where the next load toasts "You
  were logged out after 60 minutes."

Unsaved work is not silently lost. If a dirty Manage form
(`.manage-form-dirty`) or a dirty open dialog exists at
expiry, the shared confirm modal asks first — "Your
session has expired", "Log out now" / "Stay on this page".
Stay snoozes 10 minutes (`eu_autologout_snooze_until`)
and asks again; the server session is already over by
then, so a save after staying will ask you to log in
again — the message says so, rather than letting the
save fail silently. RemoteShell needs no special case:
its own beforeunload guard saves the draft and prompts
on the way out, as before.

One honest limit: **domain/SSO auto-login has no server
session at all** — the trusted header re-authenticates
every request — so the server TTL cannot log it out. The
browser timer still fires and logs the tab out, but the
next request re-authenticates. Password sessions log out
completely. That is a property of SSO, not a gap in the
timer, and it is stated here so it is not discovered by
surprise.

The harness shortens the timer through a test seam
(`window.__AD4_AUTOLOGOUT = { totalMs, warnMs, checkMs }`
set before app.js loads) — it is never set by the app,
and the shipped values are the real 60/55 minutes and
the 15-second check. Six new i18n keys
(`ui.autologout_warn/done/title/dirty_msg/now/stay`,
English + Japanese); the catalog is now 2,531 keys.

Verified in the sandbox browser
(`frontend/tests/v058-items.test.mjs`, 12 checks): login
writes the shared timestamp; a second tab reads the same
value; the warning toast appears; both tabs log out at
the deadline (the second tab's own timer was set to 60
seconds, so its logout proves the storage signal, not
its own clock); the logged-out page says why; a fresh
login works and writes a new timestamp; dirty Manage
work gets the prompt, Stay snoozes 10 minutes, the
prompt returns, and Log out now logs out.

## 2. Cancel in the second Reset confirmation modal — and every double confirm

Lock's repro: Manage > Reset > "Reset to empty trees" >
Confirm on the FIRST popup > the "Are you absolutely
sure" modal appears > click Cancel there — it does NOT
close (clicking outside or the ✕ does). Reproduced in the
sandbox browser first — and here the honest result: **it
could not be reproduced here.** Cancel closed the second
modal in 8 out of 8 cycles with real mouse clicks, on the
baseline and after the fix. The failure is real on
Lock's machine and the hazard is structural, so the fix
removes the hazard rather than trusting the 8/8.

The mechanism is in the shared promise confirm
`confirmDialog` (`frontend/src/app.ts`, the
`#confirm-modal` dialog). The dialog is reused for
sequential asks: the first confirm's OK closes it, the
second ask opens it again. A `close` event from the
first close is delivered **asynchronously** — measured
in this Chromium with a bare-dialog probe, the event
fires on a later task, but its `timeStamp` equals the
`close()` time. The v0.0.30 stale-close guard compared
`ev.timeStamp < openedAt` — a comparison that only works
if two clocks agree. When it misfires, the second
modal's Cancel resolves the promise… and the stale
close from the first modal is then mistaken for the
second modal's close, so the Cancel's own close is
swallowed and the modal stays open. ✕ and backdrop
still close it because they close natively, without the
promise listeners. That matches Lock's report exactly:
Cancel dead, ✕ and backdrop alive.

The fix deletes the clock comparison entirely. One
permanent drain listener owns a module-level counter,
`confirmClosesPending`: `issueConfirmClose` bumps the
counter and closes; the drain swallows exactly as many
`close` events as the code issued itself, and any other
close — Esc, backdrop, ✕, `closeOtherDialogs`,
`requestClose` — resolves the active promise `false`.
OK and Cancel resolve directly and then close through
the counter; a second call while the first is open
settles the first `false` explicitly before pre-closing.
There is no timestamp left to disagree.

The audit — every double-confirmation flow in the app.
There are only two sequential-confirm flows, and both go
through the same fixed `confirmDialog`:

- **Reset forms** (`form[data-ask-reset-seed/erase/empty]`,
  app.ts): first ask, then the second ask with
  `ui.absolutely_sure` / `ui.second_confirmation`. All
  three reset buttons (reseed, erase examples, empty
  trees) share this path.
- **Protected delete** (`confirmDeleteWithProtection`,
  `window.Ad4ConfirmDelete`): first ask, then — only for
  a protected item — "Delete protected {kind}?".

Everything else that calls `EUConfirm` is a single
confirm (RemoteShell run/delete/move, Manage revert,
board post clone/delete, tag review, move item, and the
rest) — one ask, one close, and the same fix covers
them too, since they all share the dialog.

Verified in the sandbox browser: reset Cancel-on-2nd
closes the modal with the trees unchanged, three cycles
in a row; Confirm-on-2nd performs the reset; the
protected-delete two-step returns false on Cancel and
true on OK + OK; single confirms return false on Cancel
and on Esc and true on OK.

## 3. Delete tree has no red delete animation

In Manage > Trees, deleting the cloned "Bookmarks2"
showed no red highlight, while clone and delete
everywhere else flash red. The mechanism is in
`frontend/src/app.ts`: the node-delete flash lives only
in the `data-action="delete-item"` handler, and it only
matches NODE urls (`/admin/nodes/{id}/delete`,
`DELETE /bookmarks/{id}`), looking up
`li.tree-node[data-id]`. A whole-tree delete posts to
`/admin/trees/{id}/delete` via htmx (`ask_then_issue`,
admin.rs), so it never passed through that handler at
all — there was simply no code on the tree path that
knew how to flash.

The fix adds the missing path, mirroring the node one:

- `window.EUFlashTreeDelete(id)` in app.ts: adds
  `.nav-deleting` to every `[data-tree-flash="<id>"]`,
  waits 600 ms, then clears the class 1.5 s later if the
  element is still connected — so a refused delete never
  leaves a section stuck red. No targets, no delay.
- `ask_then_issue_flash(title, message, flash_tree)` in
  `backend/src/admin.rs` (the old `ask_then_issue` now
  delegates with `None`): after the shared confirm
  resolves true it awaits the flash, closes `#modal` if
  open (the rename-modal path, so the wash is visible),
  then issues the request.
- Both tree-delete buttons use it: the Manage
  tree-switch button and the rename-modal delete button.
- `data-tree-flash` targets: the left-nav
  `details.side-bookmarks`, the top-nav `.topnav-root`,
  the Manage `section#manage-tree`, and the ButtonBoard
  sections (§4).

The other delete-tree paths were checked too: the
navbar rename-modal delete is the second button above
(it had the same missing flash, now fixed); there is no
separate board delete-tree path (the board has no tree
delete); node clone/delete flash is unchanged, and the
tree clone animation is unchanged.

Verified in the sandbox browser: Manage Delete tree
flashes the section red (the `.nav-deleting` class is
observed on the section before it disappears) and the
Undo toast follows; the rename-modal delete flashes red
too; the clone animation path is intact.

## 4. ButtonBoard page: Add / Clone / Delete per tree

On /buttonboard each tree section showed only a "Tags in
Bookmarks" button. Each section now has, in its `h2`
before the Tags button:

- **Add** (editors and up): the same add-item modal the
  nav menu opens (`hx-get="/admin/nodes/new[?tree=...]"`,
  label `admin.new_top_level_item`) — for THAT tree, so
  the new item lands in it.
- **Clone tree** (admin-only): the same clone-tree modal
  (`hx-get="/admin/trees/{reg}/clone?from=nav"`, label
  `admin.clone_tree`), with the v0.0.57 duplicate-name
  check inside it.
- **Delete tree** (admin-only, clones only — built-ins
  have no Delete button, as in Manage): the same delete
  flow (`hx-post="/admin/trees/{reg}/delete?from=nav"`,
  label `admin.delete_tree`), with the §3 red flash and
  the Undo toast. `?from=nav` makes clone and delete
  return to /buttonboard (the `from=nav` → `back_to`
  referer rule in `tree_clone` / `tree_delete`).

One rendering change, in `backend/src/apps/buttonboard/mod.rs`:
`bb_sections` gained `is_admin` and `crud` parameters and
a `crud_btns` closure per section. The call sites are
the point: `buttonboard_page` passes `crud: true`, and
`home_buttonboard_panel` passes `crud: false` — the home
page panel is unchanged, the buttons live on /buttonboard
only. No new i18n keys were needed (all three labels
already existed). `.bb-section h2` gained
`flex-wrap: wrap` in app.css so the extra buttons wrap
instead of overflowing at narrow widths.

Verified in the sandbox browser: Bookmarks and
Administrative sections have Add + Clone and no Delete;
a clone from its section button creates Bookmarks2 with
its own section carrying all three; Add opens the
add-item modal for that tree (the form carries the
clone's id); cloning to an existing name goes red and
the submit is blocked; Delete asks first, flashes red,
shows the Undo toast and removes the section; the home
board panel has none of the new buttons.

## 5. Collapsed left navbar: no chevron, click and hover open the submenu — at every width

Lock's photo, two screenshots side by side, both
Button Board with the left navbar collapsed: on the
left, a clean straight vertical icon strip, but clicking
an icon does NOT open its tree; on the right, a ">"
chevron next to the icons, and clicking or mouseover
DOES open the submenus. He wants the left look with the
right behaviour, at both widths.

Reproduced in the sandbox browser first (baseline
v0.0.57, admin logged in, /buttonboard,
`eu_sidebar_collapsed=1`). The widths in the photo are
the breakpoint: at **700 and 860** the tree-header
`.tree-toggle` is VISIBLE (20×20 at x=40 — the ">"
chevron, a chevron-down rotated -90° when the details
is closed) and clicking the header toggles the
`<details>` open with the list visible, so clicking
"opens the trees"; hover opens nothing. At **861, 1000,
1200, 1440, 1920** the toggle is `display:none` (a clean
rail), the lists are `display:none`, and clicking the
header toggles the `<details>` invisibly — nothing
visible opens; hover opens nothing. (The left photo is
the wider, clean, no-open case; the right photo is the
narrower, chevron, opens case.)

Two different mechanisms, one per symptom:

- **The chevron at ≤860 is a specificity loss.**
  app.css line 847,
  `.side-bookmarks summary.side-bookmarks-head.tree-toggle
  { margin-left: auto; display: flex; }`, has specificity
  (0,3,1), which beats the mobile hide rule
  `.sidebar.tree-toggle` (0,2,0). The desktop collapsed
  hide rule (0,4,1) already wins at ≥861, which is why
  the chevron only shows at the narrow widths.
- **The dead click at ≥861 is a list that was never a
  flyout.** The header is a `<summary>` toggling a native
  `<details>` whose list is `display:none` in the rail,
  and tree headers have no flyout — flyouts exist only
  for `.tree-node` rows inside lists. Toggling an
  invisible list opens nothing visible.

The fix, in `frontend/src/app.ts` and
`frontend/src/styles/app.css`:

- **CSS:** the hide lists gain
  `body.nav-left.sidebar-collapsed.sidebar.side-bookmarks
  summary.side-bookmarks-head.tree-toggle` (desktop) and
  `.sidebar.side-bookmarks
  summary.side-bookmarks-head.tree-toggle` (the mobile
  query) — both beat line 847, so the chevron is gone at
  every width. A flyout list gets
  `.tree-flyout > ul.side-bookmarks-list` padding and a
  column layout, so the moved list looks like a flyout
  list.
- **JS:** the rail is `railActive()` — left mode AND
  (`sidebar-collapsed` OR width ≤ 860). Each tree's
  `<details>` gets a flyout panel on demand
  (`railFlyoutFor`, registered in `flyoutHomes` /
  `flyoutByHome` like every other flyout). `openFlyout`
  moves the tree's list INTO the panel before measuring
  and positioning it; `closeFlyout` — the single funnel —
  moves it back into the `<details>` ahead of the hidden
  panel, so un-collapsing never shows an empty tree.
  The header is a flyout row in the rail only
  (`menuRowOf`, `unitFlyouts`, `ensureUnitOpens` all
  accept it when `railActive()`), so hover opens it
  after the standard 150 ms + rest check, exactly like a
  parent row. The document click handler has a
  rail-header branch, before the `.tree-row` block, that
  `preventDefault()`s the native `<details>` toggle and
  calls `toggleFlyout` with pin semantics (the pencil /
  clone / + buttons return earlier, untouched).
  `clusterRow` / `clusterReserveFor` return null / 0 for
  rail headers, so no action cluster opens beside the
  submenu and the panel sits directly right of the row.
  Esc, click-elsewhere, scroll and resize close through
  the existing flyout paths — the rail panel is an
  ordinary `.tree-flyout.open`.

The app-wide flyout contract is unchanged and the
harness asserts it as it is, not as a simpler story:
a click-PINNED flyout survives a hover-open (v3.7 §4 —
hovering Administrative opens its submenu while the
pinned Bookmarks one stays), and Esc closes the TOPMOST
flyout first (v3.3 §1 — one press folds the hovered
one, the second folds the pinned one).

Verified in the sandbox browser at **700, 860, 861,
1000, 1440 and 1920**: no chevron visible anywhere;
the rail icons sit on one centre line (within 3px of
the Home icon); click opens the tree's submenu as a
flyout to the right of the rail (Bookmarks shows
Virtualization / Docs); hover opens the other tree's
submenu; two Esc presses close both; clicking the page
title closes the open submenu; un-collapse restores
the in-flow list under its header and a header click
toggles the details natively with no flyout; an
expanded parent row still opens its flyout on hover.

## Schema v32 → v32 (no change)

No new stored field was needed anywhere: the autologout
is a session TTL plus a browser timestamp, the confirm
fix is a counter, the flash is a class, the ButtonBoard
buttons reuse existing modals and labels, and the rail
flyout moves a list that already exists. Schema stays
v32, the migrator is untouched, and backups restore
exactly as before.

## Verification

- Cargo: 324 passed (62 lib + 248 bin + 7 migrator bin + 7
  migrator-compat), 0 failed, zero warnings. The one new
  test is `auth::tests::session_ttl_is_sixty_minutes`,
  pinning the 60-minute session TTL — the +1 in bin.
- Frontend: `npm run build` clean, `tsc --noEmit` clean.
- Node harnesses: 198 files, **186 passed, 12 failed**.
  The first full run was 168 / 30: the 30 failures were
  mostly parallel-run flakes (fixed-port collisions,
  Chrome pages killed under memory pressure — the VM had
  309 MB free when the v058 run died mid-login) and three
  real regressions from this round's own changes, fixed
  as part of it (the product behaviour is intended; the
  fixtures were written against the old behaviour) —
  flyout-pin / flyout-unpinned (the new `node.matches`
  call in `openFlyout` / `closeFlyout` assumed a real
  DOM Element; the tests run those functions against a
  fake DOM with no `matches` — guarded with a typeof
  check), leftnav-persist (the rail click used to
  preventDefault the native `<details>` toggle, so a
  tree collapsed in the rail never persisted its closed
  state — the click now still flips the stored open
  state, with the `toggle` event dispatched, exactly as
  the native click did), v018-features (its source
  regex for the sidebar markup did not allow the new
  `data-tree-flash` attribute), and
  cleaner-recursive-fetch (its Excel check pins the app
  version "0.0.57" — now "0.0.58", same as v0.0.57 did
  for "0.0.56"). After the serial re-run of all 30, the
  12 residual failures are all in the v0.0.57 baseline's
  failure set, minus buttonboard-stale, which passes now:
  favicon 404, the bike asset (download-assets),
  cleaner-login-redirect, history-live-browser,
  kanban-undo-browser, nav-reveal-browser,
  restore-browser, search-pill-browser,
  us-spelling-guard (old CHANGELOG-v0.0.54.md's UK
  spellings — this changelog is clean), v052-iframe-open,
  v053-tag-review-confirm, and v049-restore-video-browser.
  Two more notes on the count: v015-editor and
  v015-search fail only when run from the repo root
  (they read `dist/editor.js` / `dist/search.js` relative
  to the working directory) and pass from `frontend/`,
  as on v0.0.57; and the new v058 harness passed 82/82
  standalone three times — its two failures in the
  parallel and serial runs were both the same
  memory-pressure page kill, not a product failure.
- Playwright: **59 passed, 23 failed, 5 did not run** —
  the same 59/23/5 as v0.0.57, the same 23 failures by
  category (5 ButtonBoard folder-seeding, 11 cleaner
  fixture-restore, 3 hidden-app, 1 Manage "saved" toast,
  1 search scope, 2 login-modal/¥).
- New harness `frontend/tests/v058-items.test.mjs`: 82
  checks, all pass — the per-item cycles in §1–§5 above,
  each reproduced on the baseline first (item 5's two
  widths measured, item 2's Cancel measured 8/8 working
  before the fix) and re-verified after the fix.
- Smoke (from the extracted zip, built from scratch):
  `/` 200, `/board` 200, `/widgets` 200, `/kanban` 200,
  `/help` 200, `/copypasta` 200, `/buttonboard` 200,
  `/api/search-index` 200 — all anonymous. `/links` and
  `/admin/tree` are 303 anonymous (login required, as
  designed) and 200 logged in as admin. The from-scratch
  build was `npm ci` + `npm run build` + `cargo build`,
  clean, zero warnings; the home page carries "0.0.58".
- Home size (fresh seed, from the extracted zip):
  **816,441 bytes logged in / 638,386 anonymous** (v0.0.57:
  814,264 / 636,309 — the +2,177 / +2,077 is the bigger
  inline i18n catalog, 2,531 keys vs 2,525, plus the
  autologout block and the rail-flyout code in app.js).

Not verified in a real browser — still only you can check:

- The 60-minute logout felt by hand in your own Brave:
  the warning toast at 55 minutes, the logout at 60, all
  your tabs going together, and a fresh login after.
  The harness proved it with a shortened timer, never
  with a real hour.
- The second Reset Cancel clicked by hand on your
  machine — the sandbox could not reproduce your failure
  (8/8 worked before the fix), so your click is the
  verdict on whether the clock comparison was really the
  cause.
- The red delete flash seen by eye on the cloned
  Bookmarks2, and the chevron-free rail at your sidebar
  width and zoom, clicked and hovered by hand.
- The standing unverified list from v0.0.57 carries over
  unchanged (live-AD cleaner steps incl. the 400-record
  ping, Excel in real Excel/LibreOffice, favicon in your
  real Brave profile, Firefox, JP Mac ¥ keyboard, the
  master-off POST /admin/ad save path, physical kanban
  drags, popup-blocker behaviour, physical `c`, editor at
  narrow widths, users-table staleness after
  delete-from-edit-modal — known, left alone).
