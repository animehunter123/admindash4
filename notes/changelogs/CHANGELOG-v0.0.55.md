
# admindash4 v0.0.55 — "Mark as new!" for posts and widgets, expand-by-default trees, a Widgets header that stays one row, and a localStorage audit

Schema **v30 → v31** — one migration, covering items 2, 3 and 5
below. Your existing data file (and every old backup) migrates
on open: the new fields are all optional with safe defaults, so
an old file loads exactly as before and a new file restores
cleanly into an older shape (the fields are simply absent).
Cargo: **316 passed, zero warnings** (59 lib + 243 bin + 7
migrator bin + 7 migrator-compat). Frontend: build +
`tsc --noEmit` clean; node harnesses 192 files (see
"Verification"). Playwright: **59 passed, 23 failed, 5 did
not run** — the same 59/23/5 as v0.0.54, the same 23
pre-existing drift failures (see "Verification"; none of
them is in the nine items here).

## Reading order — smallest change first

1. **§8, the tag dropdown flip** (`frontend/src/app.ts`,
   one block in `render()` + one CSS rule) — the smallest
   fix, and the clearest mechanism (a dialog clips
   anything below its bottom edge).
2. **§9, the tree column** (`frontend/src/styles/panels.css`
   + two `title` attributes in `backend/src/admin.rs`) —
   the same flex-basis lesson as §4, in miniature.
3. **§1, the Widgets header** (`backend/src/apps/widgets/mod.rs`
   + `frontend/src/styles/panels.css`) — why the v0.0.54
   fix did not hold, and what actually holds it.
4. **§4, the home-page wrap** (`frontend/src/styles/panels.css`,
   one rule) — the one-word-per-line mechanism, measured.
5. **§7, the widget activity gate** (no code change — a
   regression harness only) — the gate was already right;
   read this one to see how the harness proves a negative.
6. **§6, the localStorage audit** (`frontend/src/search.ts`,
   `frontend/src/app.ts`, `frontend/src/pages/manage.ts`,
   `frontend/src/apps/copypasta.ts`,
   `frontend/src/apps/remoteshell.ts`) — five small
   validations, each a different way a stored value can lie.
7. **§5, expand by default** (`backend/src/model.rs`,
   `backend/src/layout.rs`, `backend/src/admin.rs`,
   `backend/src/bookmarks.rs`, `frontend/src/app.ts`) — a
   setting that replaces a hardcoded special case.
8. **§2–3, "Mark as new!"** (`backend/src/model.rs`,
   `backend/src/apps/board/mod.rs`,
   `backend/src/apps/widgets/mod.rs`,
   `backend/src/schema.rs`) — the biggest piece; read it
   last, after the shared helper it builds on makes sense.

## 1. Widgets header: one row, both buttons the same style

Your photo showed why the v0.0.54 fix did not hold: "+ From
template" sat on its own line below "+ New", in a different
(outline) style. The v0.0.54 change made the picker
`inline-flex` and shortened the labels, but it left the
button and the picker as two separate flex children of the
wrapping `.actions` span — when the filter + count + both
buttons ran out of room, the picker wrapped to its own line.
And the style difference was real, not a rendering quirk:
"+ New" was `btn primary small` (blue, rgb(47,111,237))
while the template summary was `btn small` only (white).

Both are fixed at the source. The two buttons now ride in
one nowrap group (`span.widget-new-group`, `display:
inline-flex; gap: .5rem; flex: none`) so they can never
split — if the whole header cannot fit, the group wraps as
one unit under the filter instead of splitting in two. The
template summary is `.primary` too, so both buttons share
one style. And the filter is the part that shrinks: its
flex-basis drops from 260px to 160px (max-width 360px) with
`min-width: 0` on its input, so at 1440px the header stays
one row.

Measured in the new harness
`frontend/tests/v055-widgets-header.test.mjs` (25 checks,
all passing): at 1440, 983, 800 and 700px both buttons
share one top and one background, the head is one row tall
at 983px and up, and there is no horizontal page overflow;
at 360px the group wraps as one unit (both buttons still
share a top) with the filter still usable; the template
picker still opens as a popover and picking a template
still opens the pre-filled form.

## 2. "Mark as new!" for Message Board posts

This mirrors the navbar "Mark as new!" (v0.0.27 §10)
exactly, because the design already solved the hard part.
A navbar node carries three fields — `is_new` (the tick),
`new_set_at` (when it was ticked, as an RFC 3339
timestamp), `new_duration_hours` (72, 168 or 336) — and the
badge is computed at render time: active only while
`new_set_at + duration` has not passed. A post carries the
same three fields now, with the same shared helpers in
`backend/src/model.rs` (`NEW_DURATIONS`,
`new_duration_valid`, `new_flag_expiry`,
`new_flag_active_at`, `apply_new_flag_form`).

The composer (create and edit share it) gains the checkbox
+ duration select, in the same words as the navbar form
("Mark as new!", "for", 72 hours / 1 week / 2 weeks). The
flag is MANUAL and only there: editing a title or body
never sets it. The form rule is the node's rule, shared
verbatim — ticking re-flags an expired flag from now,
ticking a live flag keeps its set-time and changes only
the duration, unticking clears it. The edit form clears an
expired flag on load (the node's rule) and still says the
flag expired, so the checkbox comes back unticked with an
explanation instead of a stale tick. The badge renders in
both post views (the single-line summary and the full
article), next to the pin badge, with the expiry on hover
("New until …"). Cloning keeps the flag with its original
timestamp (TRUE-CLONE, like pinned/protected/tags) — a
clone of a new post is new for the remainder of the
original's time, not for a fresh duration.

The expiry is computed from the stored timestamp, never
from the restore time — that is the whole point of storing
a timestamp instead of a boolean. A backup restored two
weeks later shows no badge for a 72-hour flag, because the
stored `new_set_at` is two weeks old by then. The migrator
(v30 → v31) cleans malformed flag keys on posts and
widgets (a non-boolean `is_new`, a non-string
`new_set_at`, a non-number `new_duration_hours` are
removed so a hand-corrupted file still opens); an
unparsable timestamp and an out-of-range duration are left
alone — they read as inactive / clamp to 72 hours, so they
can never crash a load or show a badge that should be
dead.

Verified in `frontend/tests/v055-new-flag.test.mjs` (20
checks, all passing): a post marked new (72h) and a widget
marked new (1 week) show their badges; backdating the
post's timestamp 10 days (data file edited, server
restarted) removes the post badge while the 1-week widget
badge stays live; backup → restore into a fresh data dir
keeps the expired badge gone and the live badge live; and
unticking the flag in the widget edit form clears the
badge. The expiry rule itself is also a unit test
(`model::tests::widget_new_flag_expiry_and_form` and
`board::tests::post_new_flag_expiry`): live at +71h, dead
at +73h, dead after a restore 14 days later, a 1-week flag
set 10 days ago dead, an unparsable timestamp never
rendering.

## 3. Same "new-badge" for widgets

The same three fields on `Widget`, the same shared
helpers, the same form rule — with one widget-specific
detail. The widget form is also submitted by the workbench
Save, which posts the same fields WITHOUT the flag row;
like the login-only checkbox before it, the flag row
carries a hidden `is_new_present` marker, and only a form
that HAS the marker may change the flag. A workbench Save
can never silently clear a "new" flag.

The badge sits right after the title, inside the same
`<strong class="widget-name">`. The card's flex column
already has `min-width: 0`, so the badge wraps to the next
line instead of forcing the row wider — that placement was
checked at narrow widths as part of §4 (the widget row
stays within 2 title lines at 360px with the badge on).
The widget edit form clears an expired flag on load with
the same "expired" note as the board's, and cloning keeps
the flag with its original timestamp.

## 4. Responsive reactivity for ALL home-page boards

Your photo 2 was the Widgets board at sidebar 373px,
shell ~998px: the title "Server time (calls
/api/widget/time)" wrapped one word per line. The
mechanism, measured before fixing: `.widget-row` was a
no-wrap flex row. The actions span (~459px of buttons)
claimed its width first, and `.widget-main` — `flex: 1`
with `min-width: 0` — was squeezed to 92px wide, so the
name wrapped to 3 lines of one word each. (The same
measurement found `document.body.scrollWidth` 1600 at
viewport 1440 — horizontal overflow whose cause was not
identified then; it does not reproduce on the fixed tree,
see Verification.)

The fix is one rule: the row wraps (`flex-wrap: wrap`),
the main column keeps a 16rem basis (`flex: 1 1 16rem`)
so it never shrinks to a sliver, and the actions keep
`min-width: 0` so they wrap among themselves instead of
pushing the row wider than the panel. When the row cannot
fit, the actions drop below the main column instead of
squeezing it. The name itself may wrap — it is a title,
not a code snippet — but never one word per line.

The same check was repeated for every board that can sit
on the home page (Widgets, Message Board, Links,
ButtonBoard, CopyPasta, RemoteShell, Kanban — whichever
render on home), at 1440, 1100 (sidebar 373), 1000, 768
and 360px, in `frontend/tests/v055-home-responsive.test.mjs`
(33 checks, all passing): no horizontal page overflow at
any width; every widget row's main column stays >= 150px
and its title within 2 lines; message-board rows stay
short; no Links card or ButtonBoard tile squeezes under
40px wide (measured on /links and /buttonboard too, since
the seed home page shows no visible cards there). Nothing
renders one character per line anywhere. The board's own
`.post header` already wrapped, and the Links grid, Kanban
columns, CopyPasta items and RemoteShell items needed no
change — the widget row was the only squeezer.

## 5. "Expanded by default (left navbar)" per tree

Manage > Trees gains a table — one row per registry tree
(Bookmarks, Administrative, every clone) plus the viewer's
own My Bookmarks list — with an "Expanded by default
(left navbar)" checkbox per row, saved by POST
`/admin/trees/expand-defaults` (admin-only, undoable
through the same stash as every other Manage save, and
the redirect lands back on the Trees section). Each row
carries a hidden `<name>_present` marker (the login-only
checkbox's trick) so an unticked box still submits —
without it, unchecking a tree would silently keep it open.

The setting is stored, so this is part of the v30 → v31
migration: `TreeEntry.expand_by_default` (true only for
Bookmarks in the built-in registry; a fresh clone starts
collapsed) and `UserBookmarkList.expand_by_default`
(false; a cloned list starts collapsed). The migrator
writes `expand_by_default: true` onto the Bookmarks
registry entry ONLY when the key is absent — it never
rewrites an explicit value — and removes non-boolean
values. The migration is idempotent, preserves unknown
fields, and the seed (v11) migrates to v31 with Bookmarks
true.

The setting drives the initial state in left-navbar mode
only: `layout.rs` renders `open` from
`e.expand_by_default` for registry trees and from the
current user's default list for My Bookmarks, replacing
the hardcoded `open[is_bookmarks]` special case. The
defaults match the previous behavior exactly — Bookmarks
open, Administrative closed, My Bookmarks closed — so a
fresh install looks identical; the difference is that the
behavior is a setting now, not a special case. Top-nav
mode never renders these `<details>` elements, so the
setting cannot affect it.

One subtlety in `app.ts`: the sidebar-open restore runs
after the server render, and the v0.0.34 rule force-closes
Administrative on every load unless the user explicitly
opened it. That rule now also stands down when the server
rendered Administrative open — a deliberate "expanded by
default" tick must not lose to a stale stored set. A
stored open set still wins exactly over the server
render (your own toggles after first paint), and the
first-visit case (no stored set) renders the setting.

Verified in `frontend/tests/v055-expand-default.test.mjs`
(12 checks, all passing): fresh load shows Bookmarks
open, the other two closed; the Manage table shows the
same defaults; ticking Administrative + My Bookmarks and
saving opens both on the next load (Bookmarks stays open);
a fresh browser (no localStorage) still sees the stored
setting; unticking Administrative closes it again.

One real bug found while wiring this: the seed ships no
My Bookmarks list entry at all (the default list is
created on first use), so the first version of the save
handler found no list to update and the tick silently did
nothing. The handler now goes through
`bookmarks::set_default_list_expand`, which creates the
entry the same way every other default-list mutation does.

## 6. localStorage audit — invalid values never break the app

Every localStorage (and sessionStorage) key the app reads
was re-audited against the current tree — the v0.0.36
audit covered the toggle list; this one covers all of
them. The sweep found four real bugs, all the same shape:
`JSON.parse` succeeding on a value of the wrong type, and
the code after it assuming the type:

- **`eu_freq` / `eu_recent`** (`search.ts`): a stored
  string, number, null or array passed the try/catch (the
  parse succeeded) and then `bump()` threw assigning a
  property on it — the search input died on the first
  click after the bad value was read. Both now read
  through a `readCountMap` validator (plain object, finite
  numeric values only; anything else reads as an empty
  map) and non-numeric counts are dropped per key.
- **`eu_sidebar_open`** (`app.ts`): a non-array value
  threw on `.includes` inside the restore, and the throw
  skipped the admin-close rule in the same try block, so
  Administrative stayed open. The value is validated now
  (array of strings, else "no stored value": the
  server-rendered state stands), and the admin rule was
  restructured so it runs regardless (see §5).
- **`ad4-row-changed`** (`pages/manage.ts`
  `restoreFlashes` + `app.ts` `flashChanged`): the
  restore loop ran OUTSIDE the try, so a stored `[null]`
  threw on `entry.until` and broke the rest of Manage
  init. Both read sites now validate (array of
  `{key: string, until: number}`, else "no flashes").
- **`cp_view`** (`copypasta.ts`): any garbage value was
  applied as-is (it healed on the next toggle, but the
  stored garbage stayed until then). Only `"list"` and
  `"grid"` are accepted now.

Also guarded (same rule, no bug found): the RemoteShell
form snapshot is `history.state`, not localStorage, but
its `detailsOpen` was iterated without an Array check — a
non-array snapshot value threw and skipped the scroll
restore. One line now guards it.

Already safe, verified by reading, not changed:
`eu_theme` (validated against the theme list),
`ad4_nav_position` (`"top"` / `"left"` only),
`eu_sidebar_collapsed` / `eu_sidebar_admin_choice` /
`ad4_bb_local` / `eu_board_single` / `cp_preview`
(exact-string checks), `eu_sidebar_width` (clamped
180–440), `eu_sidebar_scroll` / `eu_topnav_scroll`
(numeric, guarded), `eu_board_size` / `eu_board_sort`
(option-exists check), `cp_filter` / `ad4_kb_search` /
`ad4_rs_tag_filter` / `ad4_widget_search` (plain strings
into inputs), `admindash4.remoteshell.mode` (string
compare), `ad4_search_scope` / `ad4_search_sel`
(sessionStorage, regex / type / clamp validated),
`ad4-pending-undo` (array + token/expiry filter).

No key's legitimate persistence was removed: every fix
only narrows what an INVALID value does, and a bad value
now reads as "no stored value" so the feature falls back
to its default and heals on the next write.

Verified in `frontend/tests/v055-localstorage-garbage.test.mjs`
(11 checks, all passing): garbage seeded for every key
(bad JSON, wrong types, huge numbers, unknown enum values,
stale keys) before loading `/`, `/board`, `/widgets`,
`/kanban`, `/copypasta`, `/buttonboard`, `/admin/tree` —
no page error on any of them, the sidebar still renders
with its defaults, the search input still works, and
typing in search (the `eu_freq` crash) completes cleanly.

## 7. "Recent widget activity (last 100 events)" — admin-only

No code change: the server gate was already correct.
`render_history_panel` returns empty markup unless
`Viewer::is_admin()`, and it is called from the home page
and `/widgets` alike. What this round adds is the
regression harness proving it in a real browser, three
ways — `frontend/tests/v055-widget-history-admin.test.mjs`
(5 checks, all passing): anonymous on /widgets and on
home sees no `details.widget-history`; logged in as
editor, still nothing; logged in as admin, the section is
there on both pages.

One trap the harness documents: the anonymous home page's
`body.textContent` DOES contain "Recent widget activity" —
that is the string inside the inlined i18n catalog
`<script>`, not a rendered section. The harness checks for
the element, not the string.

## 8. Tag modal dropdown cut off — it flips up now

Your photo 3 was precise: in "Tags in Bookmarks" the "Add
a tag to the site tag list" dropdown showed only #backup,
#docs. The mechanism: `dialog.tag-editor` has
`overflow: hidden`, and the shared helper's suggestion box
drops BELOW the Add input (`top: calc(100% + 4px)`), so
the eight-option list ran past the dialog's bottom edge
(box top 776, bottom 974, dialog bottom 848 — only 2
options visible inside the dialog).

The fix is in the shared helper (`attachTagAutocomplete`
in `app.ts`, used by every tag input on the site), not in
one modal: after showing the box, it measures the room
below the input inside the nearest `<dialog>` and flips
the list above the input (`.drop-up` — `bottom:
calc(100% + 4px)`, `app.css`) when it does not fit below
but fits better above, clamping its height to the room
above. When there IS room below, the class is removed —
the default drop-down stays everywhere else (filters,
node forms, RemoteShell). The choice of flip-over-scroll
is deliberate: the tag-editor dialog's list above the Add
row already scrolls, and a flip keeps all eight options
visible without changing the dialog's height or its
scrolling.

Verified in `frontend/tests/v055-tag-dropdown.test.mjs`
(11 checks, all passing): "Tags in all trees" and "Tags
in Bookmarks" both show all 8 tags, every option visible
inside the dialog, flipped up; picking a tag from the
flipped list still fills the input; and the RemoteShell tag
filter outside any dialog still drops DOWN, not up.

## 9. Manage > Trees long column

Your photo 4: a long URL rendered one character per line
in a very tall narrow column. The mechanism: `.tree.meta`
was `flex: 1` (flex-basis 0%), so it only got whatever was
left after the title took its full content width — 56px at
your width — and `.tree.meta code` had
`overflow-wrap: anywhere`, so the URL broke anywhere down
to one character. The v0.0.42 "may shrink + break" comment
was the bug, stated as a feature.

The fix shares the row fairly: the title truncates with an
ellipsis (`flex: 1 1 10rem`, `min-width: 0`, `white-space:
nowrap`, `text-overflow: ellipsis`), the meta claims a
16rem basis up front (`flex: 1 1 16rem`), and the URL
truncates with an ellipsis too (`white-space: nowrap`,
`flex: 1 1 auto` so it shrinks inside the meta) instead
of breaking anywhere. The full values stay reachable: the
title is on the title's `title` attribute and the full URL
on the code's, both added in `tree_item` (`admin.rs`).

Verified in `frontend/tests/v055-tree-ellipsis.test.mjs`
(13 checks, all passing): the seeded "A very long menu
title for testing ellipsis in the sidebar!!" item at
1440px and at 1142px with the sidebar at 373px (your
photo's conditions), plus a 120-character URL (data file
edited, server restarted) — the row stays <= 64px tall,
the URL never wraps over more than one line, both values
truncate with ellipsis, and both full values are on the
`title` attributes.

## Schema v30 → v31

One migration, `ad4_v30_to_v31` in `backend/src/schema.rs`
(31 steps now, current version 31):

- Posts and widgets gain `is_new`, `new_set_at`,
  `new_duration_hours` (§2–3). Old items load with no flag
  at all — nothing is wiped, and the fields are
  `skip_serializing_if` absent when unset, so an old file
  stays byte-identical in shape apart from the version.
- Registry trees gain `expand_by_default` (§5): Bookmarks
  true when the key is absent, never rewritten when
  present; non-boolean values removed. Clones start false.
- The user's default My Bookmarks list gains
  `expand_by_default` (false; created on first use).
- Malformed new-flag keys are cleaned (see §2); unknown
  fields survive; the step is idempotent; the v11 seed
  migrates to v31.
- Backup/restore round-trips the new fields (proven by
  the §2 harness, which restores a real backup zip into a
  fresh data dir); the migrator binary and
  migrator-compat tests are updated (the v29→v30 test's
  hardcoded version assertions moved to 31, the store
  fixture to 31, and the four version pins in the node
  harnesses — cleaner-recursive-fetch, favicon,
  kanban-multiboard, single-json — moved to 0.0.55 / v31,
  as their own comments say the pins move with the
  version).

## Verification

Everything was verified in headless Chromium driving the
real UI (real form submits, real mouse paths), per the
project's testing skill. New harnesses, all green (130
checks total):

- **Widgets header (item 1):** `v055-widgets-header.test.mjs`,
  25 passed — one row at 1440/983/800/700px, both buttons
  one style, group wraps as one unit at 360px, picker
  popover intact.
- **"Mark as new!" (items 2–3):** `v055-new-flag.test.mjs`,
  20 passed — badges live, backdated expiry, backup →
  restore into a fresh dir, untick clears.
- **Home responsive (item 4):** `v055-home-responsive.test.mjs`,
  33 passed — no overflow and no squeezed columns at
  1440/1100-sidebar-373/1000/768/360px on home, plus
  /links and /buttonboard.
- **Expand by default (item 5):** `v055-expand-default.test.mjs`,
  12 passed — defaults, save, fresh-browser persistence,
  untick.
- **localStorage garbage (item 6):** `v055-localstorage-garbage.test.mjs`,
  11 passed — garbage for every key, seven pages, no page
  errors, features still work.
- **Widget activity (item 7):** `v055-widget-history-admin.test.mjs`,
  5 passed — anon/editor see nothing, admin sees it.
- **Tag dropdown (item 8):** `v055-tag-dropdown.test.mjs`,
  11 passed — all 8 tags visible, flipped up, pick works,
  out-of-dialog still drops down.
- **Tree ellipsis (item 9):** `v055-tree-ellipsis.test.mjs`,
  13 passed — seeded item + 120-char URL, rows stay short,
  ellipsis + full value on hover.

Full battery: cargo **316 passed** (59 lib + 243 bin + 7
migrator bin + 7 migrator-compat), zero warnings;
frontend build + typecheck clean; i18n catalog
regenerated to **2495 keys** (was 2490, +5 for the
expand-default table) and its test passes; **192 node
harness files** — parallel run **169 passed / 23 failed**;
every failing file re-run sequentially: **12 passed on
re-run** (parallel-load flakes: browser-v008,
kanban-new-card-modal, navbar-actions-matrix-browser,
responsive-viewports, v044-fixes-browser, v046-top-mode,
v047-nav-folder-link-click, v052-iframe-open,
v053-menu-ergonomics; v015-editor/v015-search pass when
run from `frontend/` — the parallel runner's tree-root
cwd made them `ENOENT` on `dist/editor.js`; v018-features
pass after the pattern was updated for the item-5
`open[e.expand_by_default]` shape — see "Verification").
**11 residual failures**, all pre-existing: six browser
launch crashes (`history-live-browser`,
`kanban-undo-browser`, `nav-reveal-browser`,
`restore-browser`, `search-pill-browser`,
`v049-restore-video-browser` — exit code 127, the known
no-`pipe:true` launch issue, failing before any test code
runs), the favicon 404, the bike asset, the
cleaner-login-redirect (favicon 404), the
us-spelling-guard (fails only on the old
CHANGELOG-v0.0.54.md's UK spellings — this changelog is
clean), and `v052-visibility-banner` (a flaky
logout-navigation race: 50 checks pass, then
`net::ERR_ABORTED` on the logout `goto`; the same failure
on the pristine v0.0.54 baseline — the harness's own
fetch-then-goto race, not the product). Net: **181
passed, 11 failed** after sequential re-runs.
Playwright: **59 passed, 23 failed, 5 did not run** — the
same 59/23/5 as v0.0.54, and the same 23 failures by
category (5 ButtonBoard folder-seeding, 11 cleaner
fixture-restore, 3 hidden-app, 1 Manage "saved" toast,
1 search scope, 2 login-modal/¥); none of them is in the
nine items here.

The v0.0.54 baseline (pristine tree, same parallel
runner): 156 passed / 28 failed — mostly parallel-load
flakes (browser launch failures, detached frames, port
9997 already listening) plus the same pre-existing drift
(favicon 404, the bike asset, stale version pins). The
v0.0.55 run is compared against that baseline, not
against zero: 13 more files pass in the parallel run
(169 vs 156), the 8 new v055 harnesses all pass, and the
11 residual failures are all in the baseline's failure
set or the known launch-crash list.

Smoke test (temp data dir, fresh seed, from the extracted
zip): anonymous `/` 200, `/board` 200, `/widgets` 200,
`/kanban` 200, `/help` 200, `/copypasta` 200,
`/buttonboard` 200, `/api/search-index` 200; `/links`
and `/admin/tree` 303 anonymous (login redirect, as
designed) and 200 logged in as admin. Home sizes on a
fresh seed: **42,133 bytes anonymous / 220,088 logged in
as admin**. Live schema after boot: **31** (seed v11
migrated on boot); trees 23/23 nodes, apps 8, kanban
1 board / 3 columns / 4 cards; Bookmarks registry entry
carries `expand_by_default: true`.

As always: this is headless-Chromium verification. The
things only you can check, in your real browser: the
Widgets header at your sidebar width and zoom (the
v0.0.54 fix looked right in the sandbox and still wrapped
on your machine — this one is measured at four widths,
but your width is the verdict); the "new" badge by eye in
both themes; the tag dropdown felt by hand in the real
modals; the expand-default checkboxes felt by hand; the
grayed-checkbox toast, the bike glyph, the dev.sh repair
path and the cleaner login redirect from v0.0.36, plus the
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
