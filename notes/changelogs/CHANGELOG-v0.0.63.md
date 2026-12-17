# admindash4 v0.0.63 — trees you can hide, a ButtonBoard that always answers its toggle, and the cp/ redirect loop fixed

Schema **v32 → v33** — one migration (`ad4_v32_to_v33` in
`backend/src/schema.rs`), for item 2's two new per-tree
switches. The migrator binary picks the step up automatically
(it reuses `AD4_STEPS`), backup/restore round-trips the flags
(they live in the same JSON file), history names the toggles,
and the Undo toast for the Manage save works — it also had to
be *added*: see §2.
Cargo: **327 passed, zero warnings** (63 lib + 250 bin + 7
migrator bin + 7 migrator-compat; baseline v0.0.62 tree:
325 passed). Frontend: build + `tsc --noEmit` clean.
New harness `frontend/tests/v063-items.test.mjs`: **37
checks, all pass** in a real Chromium. The folded-in
v058-items fix (§7): **82/82**.

## Reading order — smallest change first

1. **§7, the v058 harness one-liner** (`frontend/tests/
   v058-items.test.mjs`, one line) — `bringToFront()` before
   login; the whole flake was a backgrounded tab not drawing
   frames.
2. **§6, the cp/ loop** (`nginx/nginx.conf` two lines +
   one route alias each in copypasta/remoteshell `mod.rs`)
   — a trailing slash that was not a route.
3. **§1, load notes** (`Dockerfile_BuildContainer_from_
   cwd.sh`, two copies of one block) — `cd ~` gone.
4. **§5, toggle always reveals** (`backend/src/pages.rs`
   one condition removed, `frontend/src/app.ts` one refusal
   branch removed, Manage text in `i18n/frag-admin.json`).
5. **§3, bb-modal geometry** (`frontend/src/styles/
   panels.css` one block + `renderLevel` adds a class).
6. **§4, live ButtonBoard + flash** (`frontend/src/app.ts`
   refresh/flash wiring; the board's own refresh in
   `buttonboard/mod.rs` now swaps whole sections).
7. **§2, tree visibility** — the big one: model, schema
   migration, Manage table, navbar, ButtonBoard, history,
   undo. Read `schema.rs`'s new step first, then
   `model.rs`'s two fields, then the Manage table.

## 1. Load-notes paste block: no `cd ~`

Lock's block, as requested — with ONE deliberate difference,
flagged plainly: his snippet dropped the first
`bzcat admindash4_dockerimage_… | docker load` line and
started with the `docker image tag`. Tagging before loading
would tag the OLD `admindash4:latest` still on the VM, and
`docker compose up -d` would then run the old image. So the
load line stays first; everything else matches his shape and
order exactly: tag admindash4, load nginx, tag nginx, mkdir +
tar source to `/opt/admindash4`, `tar xf ./…rustnpmenviron…
-C ~`, `. ~/.local/admindash4-toolchain/env.sh`,
`cd /opt/admindash4 && docker compose up -d`. No `cd ~`
anywhere. The toolchain lines are now plain (the old guarded
`if` forms are gone); the note under the block says to run it
from the folder the files were copied to, and that without
the toolchain tarball those two lines simply error while the
rest still runs. Both copies of the block (the notes file and
the script's final echo) were changed, the generator was
executed, and the produced notes file read end to end.

## 2. Per-tree visibility: "Show in navbar" + "Show in buttonboard"

Manage > Pages & Sections > Bookmark trees now has three
checkbox columns per tree, in this order: **Show in navbar**,
**Show in buttonboard**, Expanded by default. Defaults, as
asked: Bookmarks ticked in both; Administrative and
My Bookmarks unticked in both. A tree unticked for the navbar
does not appear in the navbar (top or left mode); unticked
for the buttonboard it does not appear on the ButtonBoard
page or the home panel. A tree hidden from BOTH is grayed in
the Manage table like a disabled webapp — live, via a CSS
`:has()` rule reading the two checkboxes, so it grays and
ungrays as you tick, before Save.

**Schema v32 → v33.** `TreeEntry` gains `show_in_navbar` /
`show_in_buttonboard` (serde default `true`, skipped when
true — absent means shown, the old behavior).
`UserBookmarkList` gains the same pair with default `false`.
The migration writes the new defaults into existing data:
Bookmarks shown in both, Administrative hidden in both,
**custom trees shown in both** (they were visible yesterday;
hiding them unasked would look like data loss — a clone made
from now on inherits its source tree's switches instead),
My Bookmarks default lists hidden in both. Explicit values
already in a file are preserved, non-boolean junk is replaced
with the default, unknown fields are untouched, and the step
is idempotent. The seed file stays schema v11 and migrates
up through every step, so fresh installs land on the same
defaults.

Details worth studying:

- **My Bookmarks is one switch pair.** The Manage row is the
  viewer's default list; its switches govern all of that
  user's lists. Checking "Show in buttonboard" for
  My Bookmarks adds your lists as ButtonBoard sections for
  the first time (read-only tiles, tag editor included).
- **Hiding is display-only.** Manage > Trees still edits a
  hidden tree, and search still finds its items for viewers
  who could see them (`admin_only` still gates visitors).
- **The Undo toast for this save was broken before this
  round**: the kind `trees-expand-defaults` has been stashed
  since v0.0.55 but `trash.rs` had no handler for it, so Undo
  always failed. The handler now exists and restores all
  three switches per tree plus the My Bookmarks triple.
- **History** names each toggle ("Hid the tree
  “Administrative” from the navbar." etc.), in English and
  Japanese (`desc.tree_*` / `desc.my_*` i18n keys).

## 3. bb-modal wider and taller for long lists

When a folder has more than 8 items, `renderLevel` adds
`.bb-modal-long` and the dialog leaves the centered 28rem
box: it is pinned into the free rectangle — below a 9rem top
reserve (top navbar + search box stay uncovered), right of
the left navbar (expanded width, 64px collapsed/narrow rail),
1rem from the other edges, capped at 56rem wide, body
scrolling inside. Short lists keep today's centered dialog
untouched; double-click maximise still fills the viewport.
Measured in Chromium at 1440/1024/700/360px: modal left edge
234px vs sidebar right edge 212px at desktop widths, 79px vs
68px at 700/360px; top edge 130px vs search bottom ~93px;
inside the viewport at every width (the shared dialog
`min-width: 320px` had to be lifted for the long form or it
overflowed at 360px); the list scrolls inside.

## 4. Home ButtonBoard panel: live update + blue/red flash

Two root causes. (a) The navbar **drag-drop** handler was the
one mutation path that never refreshed the board — it
refreshed both navs and stopped, so a moved folder left the
home panel stale until F5. It now refreshes the board and
blue-flashes the moved tile, like the navbar row. (b) The
home-panel refresh replaced the panel's whole `innerHTML` —
modal and inline script included — detaching the script's
modal/data references. It now delegates to the board's own
`EURefreshButtonBoard`, which swaps the whole `.bb-sections`
set (so sections can appear/disappear, §2) plus the
folder-modal data, and re-renders an open folder level.
Delete red-flashes the tile (`[data-bb-tile="<id>"]`) with
the navbar row for the same 600ms, then the refresh removes
it; clone/edit/move blue-flash via the same `flashBbTile`
helper. Verified in Chromium: delete from the navbar edit
modal removes the home-panel tile live, no F5.

## 5. side-bb-toggle always reveals the ButtonBoard

Yes, it makes sense, and it works exactly as Lock described:
the Manage boxes now set only whether the ButtonBoard shows
**by default** (homepage/navbar, logged in/out). The home
panel is rendered always (starting hidden when the default
is off), so the toggle reveals it for anyone who clicks —
visitors get the board with secrets stripped server-side,
logged-in users the normal board. The "Buttonboard is hidden
by the administrator" toast is gone, and the Manage
explanation text now describes the special behavior. The
`/buttonboard` page itself stays ungated as before.
Verified: admin hides it everywhere → anonymous click
reveals it (9 tiles, no toast), logged-in click reveals it,
untoggled default still follows Manage.

## 6. nginx cp/ redirect loop — yes, nginx.conf needed changing

Lock asked: is nginx.conf supposed to change, and is there
anything he must do? **Yes to the first, almost nothing to
the second.** Mechanism, confirmed against the app: the cp
server block redirected `/` to `/copypasta/` (302, trailing
slash), but the app route is `/copypasta` without the slash.
`/copypasta/` hit the unknown-URL fallback, which
303-redirects to `/`; nginx redirected `/` again — the loop
in his access log (`GET / 302`, `GET /copypasta/ 303`,
repeating). The `remoteshell/` block had the identical bug.
Fix in both places: nginx now redirects to `/copypasta` and
`/remoteshell` (no slash), AND the app accepts the slash
forms as route aliases, so a stale bookmark to `/copypasta/`
lands on the page too. `nginx.conf` is bind-mounted into the
stock `nginx:alpine` container, so **no image rebuild** —
restart/recreate the nginx container (or `docker compose
up -d` with the new source) and `cp/` works; the HOSTS entry
is fine as-is. One caveat, also in the config comments: if
CopyPasta is hidden for the viewer in Manage, the app still
redirects that viewer home, and on the cp hostname home
redirects back — keep CopyPasta visible to whoever uses the
short hostname. No Docker/nginx in the sandbox: verified by
app-route checks (`/copypasta/` and `/remoteshell/` no longer
303 to `/`) plus config reading; the Docker-host check is
Lock's.

## 7. Folded in: the v058-items harness fix

`await p.bringToFront().catch(() => {});` is now the first
line of `login()` in `frontend/tests/v058-items.test.mjs` —
the flake was never the autologout code; the harness click
waits on an IntersectionObserver that only answers when
Chrome draws a frame, and a backgrounded tab stops drawing.
The harness also ticks Administrative back on at setup (its
item 4/5 checks predate §2's hidden-by-default). **82/82.**

## Verification

- Baseline (v0.0.62 tree, before changes): cargo 325
  passed; frontend build + typecheck clean; node harnesses
  202 files, 179 pass / 23 fail in the parallel suite
  (parallel flakes expected; v0.0.62 delivery recorded
  190/12 standalone); Playwright 59 passed / 5 did not run
  (failed count cut off in the baseline log, presumed the
  same 23 pre-existing drift failures).
- This tree: cargo 327 passed, 0 warnings; frontend build +
  typecheck clean; v063-items 37/37; v058-items 82/82.
- Node harnesses: 203 files, **182 pass / 21 fail** in the
  parallel suite (`xargs -P 4`, 180 s timeout each, run from
  `frontend/`). §2's hidden-by-default Administrative and
  My Bookmarks broke about 30 older harnesses that assumed
  both trees visible; those now tick the trees back on at
  setup through the real Manage form endpoint (the v058
  pattern), except v056-new-badge-manage, whose tick logic
  had to name the `expand_` boxes only now that the form
  also carries the show switches, cleaner-recursive-fetch,
  whose version/schema pin moved to 0.0.63 / v33, and
  v062-items, whose default binary is now the debug build
  like every other harness. Every updated harness passes
  standalone except navbar-actions-matrix-browser (below).
  Of the 21 parallel failures, 8 pass standalone
  (browser-v006 — the fixed-port-9997 collision;
  v044-fixes-browser; v046-top-mode;
  v047-nav-folder-link-click; v052-visibility-banner, the
  known flake; v056-new-badge-manage; v056-remoteshell;
  v056-trees-manage), 12 are the same pre-existing failures
  v0.0.62 listed (favicon; download-assets-bike;
  cleaner-login-redirect; history-live-browser;
  kanban-undo-browser; nav-reveal-browser; restore-browser;
  search-pill-browser; us-spelling-guard, now back to only
  the old CHANGELOG-v0.0.54.md spellings after this round's
  new text was fixed to US spelling; v052-iframe-open;
  v053-tag-review-confirm; v049-restore-video-browser),
  and 1 is new: navbar-actions-matrix-browser. Its admin
  phase passes; the fresh-user phase cannot run, because a
  non-admin user's My Bookmarks now starts hidden and the
  switches form is admin-only while the My Bookmarks row
  governs the viewer's own list — so a non-admin user has
  no way to unhide their own My Bookmarks. That needs a
  decision (see below), not a harness tweak. Effective,
  after standalone re-runs: **190 pass / 13 fail** (v0.0.62:
  190/12 of 202 files; the extra file is v063-items, the
  extra failure is navbar-actions-matrix-browser).
- Playwright: 58 passed / 24 failed / 5 did not run in the
  full suite. The one failure beyond the baseline's 23
  drift failures, the search-scope spec ("default scope is
  Bookmarks"), also fails standalone on the untouched
  v0.0.62 tree with the identical assertion, so it is
  pre-existing / order-dependent, not a v0.0.63 regression.
- Load-notes generator executed; produced file read end to
  end; no `cd ~` in the block.

## Not verified / only Lock can check

- Real Docker host: `cp/` and `remoteshell/` after
  restarting nginx with the new config (no Docker/nginx in
  the sandbox).
- The long-modal geometry by eye in both themes at his
  sidebar width/zoom; top-navbar mode geometry (measured in
  left mode; top mode uses the same top reserve).
- Navbar drag-move flash felt with a real mouse (the delete
  path is harness-verified; drag uses the same refresh+flash
  helper).
- A decision on My Bookmarks for non-admin users: it now
  starts hidden for everyone, and only an admin can tick
  the switches — for the admin's own list. Other users
  cannot unhide theirs at all. If that is not intended,
  the switches form (or at least its My Bookmarks row)
  needs to open to non-admin users, or the default needs
  to differ per role.
- Backup → restore and migrator on his live v32 data file
  (migration is unit-tested incl. seed, explicit values,
  malformed values, unknown fields, idempotence).
