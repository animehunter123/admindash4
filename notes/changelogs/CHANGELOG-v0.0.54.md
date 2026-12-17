
# admindash4 v0.0.54 — one popup for submenus, the eye back in its row, a one-row Widgets header, secrets in red

Schema **v30** — unchanged. No data shape changed in this
release: the work is navbar menus, one page header, and one
input colour. Your existing data file (and every old backup)
loads exactly as before.
Cargo: **311 passed, zero warnings**. Frontend: build +
`tsc --noEmit` clean; node harnesses 184 files (see
"Verification"). Playwright: **59 passed, 23 failed, 5 did
not run** — every one of the 23 is pre-existing drift from
v0.0.37–v0.0.53, not this round (see "Verification" for the
per-failure cause; none of them is in the three items here).

## 1. Submenus are one popup now (the big one)

Your photo showed why this felt weird: hovering "Docs"
opened TWO popups — the pencil/+/clone icon cluster sat
fixed between the row and the flyout, and the flyout opened
to the right of the cluster. Three hover targets (row,
icons, flyout) with the icons floating in the path, and the
flyout's child rows pushed sideways by the cluster's width.

**Parent rows no longer render the icon cluster at all.**
The flyout itself opens with a grouped action row at its
top — Edit (pencil), Add inside (plus), Clone — then a
separator, then the child rows. Nested parents recurse the
same way: each level's flyout carries its own action row.
Leaf rows (no children, no flyout) keep their cluster —
there is no second popup there to merge. Tree headers keep
their clusters unchanged. Top mode is unchanged: its
dropdown rows keep the old cluster markup byte for byte.

The same `menu_item` renders rows for both navs, so the
change is gated on a new `in_topnav` parameter: sidebar
rows get the new design, topnav dropdown rows keep the old
one. The two navs are separate markup (the topnav rides in
a template in left mode and is restored on switch), so the
gate cannot leak across modes. My Bookmarks is the one
deliberate exception: its rows are re-rendered as fragments
after mutations with no nav-mode info, so it keeps the row
cluster AND adds the flyout action row, and the JavaScript
guard (left mode) or CSS (top mode) hides whichever piece
does not belong — the behaviour matches in both modes.

The hover unit from v0.0.53 stays, now with TWO pieces
(row + flyout) instead of three. Parent rows reserve no
cluster space (leaf rows keep theirs), and the flyout's
action-row buttons resolve to the flyout's home row, so
clicking one opens its modal or confirm without toggling
the row, pinning the flyout, or closing the unit. All the
hard-won behaviour is preserved: click-pinning (including
pinning the whole chain), modal-launch pins, the dialog
shield (a delete's red flash still plays inside the open
panel), link-click pinning, drag arming and the blue
landing line, keyboard focus holding the menu open, Esc
closing the deepest flyout first and returning focus to
its row, and the 150 ms flyout / 280 ms cluster show
delays for leaf rows.

Two real bugs were found and fixed while doing this.
First, the clone confirm: a flyout action-row clone
button lives in a flyout moved to `<body>`, so resolving
its row via `closest("li.tree-node")` returned nothing
and the confirm fell back to "this item" with no subtree
count — it now resolves through the containing flyout's
home node. Second, the v0.0.53 (c) nested-diagonal case
regressed: the action row pushes flyout child rows ~30px
down, so a slow diagonal from the Guides row to the Setup
row exits the Guides band and the menu re-anchored at
Docs mid-travel, killing the nested flyout. The reopen
timer now only fires when the pointer is resting on the
row's turf (≥100 ms since the last move); while the
pointer is still travelling it re-arms itself instead of
lapsing, so a slow diagonal still arrives.

Measured in the reproduction harness (kept in the tree as
`frontend/tests/v054-repro.test.mjs`): before the fix the
cluster sat at 189.59–220.31 with the flyout at 228.31 —
two popups; after, the flyout sits 8px right of the row
(185.59 → 193.59), no cluster element exists for parent
rows, the action row sits at the flyout's top (219.58–
249.30) above the child list, the pencil opens the Docs
editor, and the flyout is still open after the editor
closes (the launch pin).

## 2. The visibility eye is back in its navbar row

Since v0.0.52 the eye rode the portaled cluster, which
sits fixed at the sidebar's right edge — exactly where
the scrollbar lives — and, being `position: fixed`, it
did not scroll with its row. Your photo showed it sitting
on top of the scrollbar, jumping as you scrolled.

The eye is now rendered directly inside the app row
(`vis_eye` in `span.app-item`, no cluster wrapper), with
the v0.0.44 in-row overlay rules restored for left mode
(absolute, right 2px, vertically centred, surface
backing, revealed on hover / focus-within). Because it is
inside the row it scrolls WITH its row. Top mode keeps
its below-item strip unchanged, and the collapsed rail
still hides the eye.

Measured, not guessed: the eye's right edge sits
183.80 against the scrollbar gutter at 216.39 — 32.6px
clear. At a 500px viewport height (sidebar scrollable)
the row and the eye both move 108px when scrolled — the
eye tracks its row. And the eye never covers label text:
the label text-range right edges on the first five app
rows are 107–154, the eye's left edge is 162. (That last
check needs the real mouse — synthetic pointer events do
not trigger CSS `:hover`, so the eye never reveals for
them.)

## 3. Widgets page: the header is one row

The "＋ New widget from template" button used to sit on
its own line because its `<details>` picker is `display:
block` by default, forcing a second row. The buttons are
shorter now ("＋ New" / "＋ From template", new i18n keys
`widgets.new_short` / `widgets.new_from_template_short`;
the old keys stay in the catalog, unused) and the picker
is `display: inline-flex`, so it cannot force its own
line. The template picker opens as an absolutely
positioned popover under its button, never a row, and the
v0.0.53 filter-in-top-bar behaviour is unchanged.

Measured: at 1440px the head is 46px high — one row with
filter + count + both buttons; picking a template opens
the pre-filled form on the page; filter typing and
Esc-clear work; at 360px there is no horizontal overflow.

## 4. Secrets you type in the URL editor show in red

In the add/edit URL editor, the "Secret (only visible to
editors)" input now carries the class `secret-input` and
a CSS rule `color: var(--bad)` scoped to that class, so
no other input turns red. The My Bookmarks editor has no
secret field and is untouched. Verified by typing a
secret in the real editor and measuring the computed
colour in both themes (dark and light); the title input
next to it is not red in either theme.

## Verification

Everything was verified in headless Chromium driving the
real UI (real form submits, real mouse paths), per the
project's testing skill:

- **One popup + eye (items 2, the main item):** the
  reproduction harness above (18 checks, all passing)
  plus the v0.0.53-style slow stepped paths (12+ steps,
  ~90 ms pauses, state sampled mid-path): row → flyout
  action row → click pencil opens the editor; diagonal
  row→flyout crossing to click a child link; nested
  parent→child→grandchild chain; parking on the action
  row for 2 s with the flyout still open; leaving the
  unit (still open at ~200 ms, closed by ~1100 ms);
  keyboard Tab into the unit + Esc deepest-first with
  focus back on its row; drag still arms from a row body;
  pinning still works; top-mode strip/dropdown unchanged.
  Adapted suites, all green: v053-menu-ergonomics (50),
  v052-sidenav-actions (37), navbar-actions-matrix,
  nav-reveal-closed-flyout, nav-extras, i18n-browser,
  v044-fixes, v044-scale, v047-nav-folder-link-click,
  navbar-pencil-align (37), flyout-pencil (6),
  nav-hover-scrollbars, navbar-refresh-align,
  v052-iframe-open (57), v053-editor-field-order (9),
  flyout-pin (89), undo-sweep.
- **Widgets header (item 1):** new harness
  `v054-widgets-header.test.mjs`, 14 passed — the 1440px
  one-row band, the template popover, the pre-filled
  form, filter + Esc-clear, 360px no-overflow.
- **Secret in red (item 3):** new harness
  `v054-secret-red.test.mjs`, 8 passed — typed secret red
  in both themes, title not red, no secret field in My
  Bookmarks.

Full battery: cargo **311 passed** (57 lib + 240 bin + 7
migrator bin + 7 migrator-compat); frontend build +
typecheck clean; i18n catalog regenerated to **2490 keys**
and its test passes; **184 node harness files** — 163
passed in the parallel run and the 12 parallel-run
failures were all re-run sequentially and pass (parallel
load flakes: home-live-sweep, nav-reorder-browser,
navbar-actions-matrix, v044-fixes, v046-node-create-icon,
v046-top-mode, v047-nav-folder-link-click,
v050-remoteshell-saved-list, v052-iframe-open,
v052-visibility-banner, v053-menu-ergonomics,
buttonboard-stale). Three of the timing races those
re-runs exposed got test-side fixes (a fixed 1–2 s sleep
now waits for the DOM to actually update): the Links
panel refresh after a modal edit/clone lands 2–4 s after
the modal closes, and the nav re-render after a drag
reorder lands 1–3 s after the confirm. The v0.0.46
inside-folder create check now uses the flyout action
row, since the row no longer carries its own + button.

Three pre-existing baseline failures remain, all
unrelated to this round and all verified by hand:

- **Favicon 404:** `frontend/dist/` contains no
  `favicon.ico` or `favicon.png` at all in the delivered
  v0.0.53 tree (the generated asset — made by
  `scripts/download-assets.sh` — was never run into this
  tree), so `/favicon.ico` 404s. Fails `favicon.test.mjs`,
  `cleaner-login-redirect.test.mjs` (one check) and
  `download-assets-bike.test.mjs` (which copies the tree
  and expects the file to exist).
- **Six harness launch crashes:** `history-live-browser`,
  `kanban-undo-browser`, `nav-reveal-browser`,
  `restore-browser`, `search-pill-browser`,
  `v049-restore-video-browser` all launch puppeteer
  without `pipe: true`, and this sandbox's Chromium
  rejects `--remote-debugging-port`. They crash on
  launch, before any test code runs.
- **Playwright 59 passed / 23 failed / 5 did not run:**
  the 23 are drift between the suite and Lock's own
  v0.0.37–v0.0.53 changes, verified one by one. Five
  ButtonBoard tests fail seeding a folder: the fixture
  posts no `kind` with an empty URL, and the v0.0.50
  validation (kind now comes from the submitted Type —
  URL with no URL is a 400, never a folder) rejects it
  ("Enter a URL for a URL item"). Eleven cleaner tests
  fail in the fixture's own restore: the config API 404s
  while the master switch is off or the apps row is
  all-off, and the restore order the fixture relies on no
  longer holds. Three hidden-app tests get 200 where the
  visibility fixture expects a 303. One Manage test
  expects a "saved" toast; the toast now says "Edited
  …". One search test expects admin search to default to
  Bookmarks only; admin search now defaults to
  everything. Two login-modal / ¥ tests expect the
  caret-0 rule; the v0.0.52 search-box rule deliberately
  toggles `\` / ¥ at any point while typing. None of
  these touches the three items in this release, so they
  are reported, not silently fixed.

Smoke test (temp data dir, fresh seed): anonymous `/`
200, `/board` 200, `/widgets` 200, `/links` 303,
`/kanban` 200, `/help` 200, `/copypasta` 200,
`/buttonboard` 200, `/admin/tree` 303, `/api/search-index`
200 (the two 303s are the anonymous login redirects);
logged in, all nine routes 200. Home page sizes: 627,713
bytes anonymous / 805,622 logged in — much larger than
v0.0.36's 36,302 / 97,849, but that is pre-existing
v0.0.53 behaviour, not this round: the server-rendered
page puts most of its body markup on a single 451,850-byte
line, and it also inlines a 64,216-byte `<style>` block
plus the i18n catalog (an 88,643-byte line); this change
adds only a few KB of flyout action rows.

As always: this is headless-Chromium verification. The
menu *feel* — slow real-mouse paths in your browser, at
your sidebar width and zoom, and the eye position by eye
in your Brave — is the real test. The greyed-checkbox
toast, the bike glyph, the dev.sh repair path and the
cleaner login redirect are still on your list from
v0.0.36, plus: the CopyPasta subnav at ~360px (the two
button groups still wrap there), the cleaner live-AD
steps (needs your Windows box and a snapshot before
step 3), Excel in real Excel/LibreOffice, the favicon
in your real Brave profile, Firefox, the JP Mac ¥
keyboard, the master-off POST /admin/ad save path,
the editor same-context re-login quirk, physical
mouse/keyboard Kanban drags, popup-blocker behaviour,
physical `c`, the editor at narrow widths, and the
users-table staleness after delete-from-edit-modal
(known, left alone).
