# Changelog — admindash4

## v0.0.36 — 2026-12-01

Built from the v0.0.35 tree. Ten items: the greyed cleaner
checkbox now explains itself with a toast; `./dev.sh` and the
Docker builds verify the assets and repair them only when the
check fails; the `bike` download failure is answered and fixed
at the source (Lucide renamed it); the CopyPasta status badges
move out of the subnav into the instructions; the Bookmarks
top-level pencil aligns right in left-navbar mode; ButtonBoard
is first in Manage > Pages and sections by default; ButtonBoard
secrets show in red; the home ButtonBoard is the full board in
navbar order; every webapp-page toggle persists in localStorage
for anonymous visitors; and the cleaner page really does require
a login now, plus unknown URLs redirect home. Schema **v22
(unchanged — no new step)**; seed ships v11 and migrates on
boot. **264 cargo tests pass** (48 lib + 202 bin +
7 migrator bin + 7 migrator-compat). Node harnesses: **107
files, all pass** (was 98; 9 new). Playwright:
**87 tests, all pass** (35 admin + 5 editor + 47 public;
0 skipped). Home page 97,849 bytes logged in / 36,302 anon
(fresh seed, raw HTML via curl — see the correction note below);
app.js 88,116 (was 87,096 — the board restore, the Widgets
search save, and the CopyPasta filter save); dnsdhcp.js 40,091
(unchanged); editor.js 335,460 (unchanged).

**Correction to the v0.0.35 changelog (honest, measured).**
The v0.0.35 entry published home sizes of 155,100 / 93,553
and claimed the coordinator's 97,849 / 36,302 "did not
reproduce". That claim was wrong: a from-scratch build of the
shipped v0.0.35 zip, run against a fresh seed with plain curl,
measures **97,849 logged in / 36,302 anon** — exactly the
coordinator's numbers, and exactly what v0.0.36 measures too.
The 155,100 / 93,553 figures do not reproduce from a fresh seed
by that method (how they were produced is not recorded — most
likely the data dir measured then held extra content), so they
are withdrawn here. There is no home-size regression in either
round: the reproducible fresh-seed baseline is 97,849 / 36,302
for both v0.0.35 and v0.0.36.

### 1. The greyed cleaner checkbox now says why — a toast, not silence

**What Lock reported.** "The 'Enable Active Directory / DNS
tools' when it is checkmarked, but the user didnt click save and
instead scrolled down and tried to checkmark to show the
dns-dhcp-cleaner on login or navs, its grey but if they click i
want a toast saying to save your checkmark of enable dns tools
before you can click this checkbox."

**Reproduced first (real headless Chromium).** Fresh seed,
master off, a real mouse click on a greyed cleaner box: zero
toasts, zero click events reaching the form. Same with the
master ticked-but-unsaved.

**Root cause: a disabled checkbox fires no click event of its
own.** In Chrome the click is swallowed at the input itself —
measured with `elementFromPoint` (it returns the `INPUT`) and a
capture listener on the form (it logs nothing). It does not
retarget to the label, so label-delegation alone cannot work.
The fix is `pointer-events: none` on the disabled input, which
takes it out of hit-testing so the click lands on its parent
label and bubbles to the handler (`frontend/src/styles/app.css`
— `#manage-apps-form label.master-gated >
input[type="checkbox"]:disabled { pointer-events: none; }`;
the three cleaner labels get `.master-gated` in
`backend/src/admin.rs`, same condition as `disabled`).

**The toast reads the live form, not the saved state.** The
handler (`frontend/src/pages/manage.ts` §5, delegated on
`#manage-apps-form`) looks at the master checkbox as it is
*right now on the page*:
- (a) master ticked but unsaved: `Save “Enable Active
  Directory / DNS tools” first, then you can turn the cleaner
  on.`
- (b) master off entirely: `Turn on “Enable Active Directory /
  DNS tools” in Site settings first, then you can turn the
  cleaner on.`

The toast is the only effect — the box stays disabled and
unchecked, nothing is marked dirty. Once the master is saved,
the boxes enable and the toast stops (the handler only fires
for disabled boxes).

**Audit: the same silent-dead-click problem nowhere else on
Manage.** `disabled[` appears in `admin.rs` only for these
three boxes, and the harness asserts the whole Manage page has
exactly those three disabled controls. Other disabled controls
live elsewhere and are gated by something else (widget
workbench inputs when not editable, the ButtonBoard autosort
switch for non-editors, cleaner-page Fetch/Run buttons gated by
step prerequisites) — the pattern does not apply there, so
nothing else changed.

**How to test.** On Manage, tick the master box without saving,
scroll to the cleaner row, click a greyed box — the "Save …
first" toast appears. Untick the master, click again — the
"Turn on … first" toast appears. Save the master, reload — the
boxes work and clicking one shows no toast. New harness
`frontend/tests/manage-greyed-toast.test.mjs` (10 checks).

### 2. `./dev.sh` and the Docker builds verify the assets — and download only when the check fails

**What Lock reported.** "when running ./dev.sh or
Dockerfile_Build to make the container, it should really make
sure the assets are correct, and if not should run
./download-assets.sh if so. (I dont want it to download
everytime), but sometimes b/c of git or something when i
navigate to the Manage page, the icons are missing so then i ran
./download-assets and then restart the webserver and now the
icons are there."

**Reproduced first.** With all 186 `icons/*.svg` deleted but
the sprite intact, the old `check-icons.sh` PASSED (exit 0) —
it only checked the sprite, never the files. So `dev.sh:14`
and the Dockerfile script's check both passed while the icons
were gone, and nothing repaired them. (Git is the usual cause:
the downloaded icons are not tracked, so a checkout or a
clean can remove them while the sprite — also untracked but
harder to lose — survives.)

**Fix: the check is now a real gate, and the download runs
only on failure.** `scripts/check-icons.sh` — the single asset
gate — now verifies every manifest name has a valid
`frontend/static/icons/<name>.svg` file AND that `favicon.ico`
(ICO magic `00 00 01 00`) and `favicon.png` (PNG magic) are
valid. `dev.sh`, `Dockerfile_BuildContainer_from_cwd.sh` and
`build-container.sh` (the quick Docker build) all do the same
thing: `if ! bash ./scripts/check-icons.sh` → run
`./scripts/download-assets.sh` once, then re-check; a
still-failing check stops the script. When everything is fine
the check is local and fast (no network, no re-download) —
verified live: with icons present `dev.sh` mentions
`download-assets` zero times and the icon mtimes are
unchanged; with the icons deleted it prints `dev.sh: asset
check failed — running scripts/download-assets.sh to repair`,
downloads 186/186 with 0 failed, the check passes, and the
server boots.

**Pre-existing bug found and fixed along the way.**
`check-icons.sh` and `download-assets.sh` are **not +x in the
tree** (download-assets.sh's own comment says so), so the old
bare `./scripts/check-icons.sh` calls in `dev.sh:14`, the
Dockerfile script and `build-container.sh` died with
`Permission denied` — which the new `if !` gate would have
misread as "assets missing" and re-downloaded every time. All
three call sites now invoke via `bash`, matching the convention
already used inside `download-assets.sh`. This means v0.0.35's
`dev.sh` could not have gotten past line 14 in this tree state.

**How to test.** Delete `frontend/static/icons/*.svg` (keep
the sprite), run `./dev.sh` — it repairs and boots. Run it
again with everything present — no download, straight to the
server. Same gate logic in the Dockerfile build (parse-checked
+ verbatim block dry-run; no Docker in this VM, so no real
image build). Harness `frontend/tests/download-assets-bike.test.mjs`
also covers the gate (icon files deleted with the sprite intact
→ FAIL; favicon.png deleted → FAIL; sprite deleted → FAIL).

### 3. The `bike` failure — yes, it was safe to ignore this time (and it is fixed now)

**What Lock asked.** He pasted the `download-assets.sh`
output — `FAILED bike (no usable file; icon will be missing
from the sprite)`, `sprite: 185 symbols, 1 missing`, `sprite:
KEPT the existing …/icons.svg (186 symbols) — the new assembly
only had 185 (offline run with no icon files?); re-run when
online.`, `downloaded: 185 kept: 0 failed: 1`, `WARNING: 1
icon(s) failed and have no file — re-run when online.`,
`check-icons: OK — 183 referenced names, 186 manifest entries,
all present as 186 symbols in the sprite` — and asked "is it
ok to ignore?"

**Answer: yes, THIS time — and here is exactly why.** The old
186-symbol sprite was kept (the new assembly only had 185),
and that kept sprite still contains a `bike` symbol, so
`check-icons` passed: 183 referenced names, 186 manifest
entries, all present as 186 symbols. No page could have
rendered a blank bike icon. BUT it was a time bomb, not a
false alarm: "bike" **is** referenced — `frontend/src/icons.ts:82`
lists it in the "Home & nature" icon picker group, which is why
check-icons counts it among the 183 referenced names. No page
currently calls `icon("bike")` and no saved item uses it, but
any user could pick it in the picker — and the next sprite
rebuild from scratch (no `bike.svg` file) would have dropped
it, failing check-icons and shipping a blank icon.

**Why the download failed — not transient, not offline.**
`https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/bike.svg`
returns a real **HTTP 404**, while `car.svg`, `house.svg`,
`trash.svg` and `funnel.svg` on the same branch all return
200. Lucide **renamed** it, it did not remove it: PR #5340,
commit `4d3cd58` (2026-11-30, "added consistent `person-*`
icon group") renamed `icons/bike.svg` →
`icons/person-cycling.svg` on main. The fetched
`person-cycling.svg` is the same bicycle glyph, redrawn (new
path data, matching lucide-static v1.85.0's `bike.svg`, which
still ships under the old name in the release). **No
manifest/icon-list change was needed** — the manifest id stays
`bike`, following the existing `home→house` / `trash-2→trash`
/ `filter→funnel` pattern.

**Why the script said "offline run with no icon files?" when
it was not offline:** the kept-sprite message *guessed* a cause
from the symptom (new assembly smaller than old). A single
upstream 404 has the same symptom as an offline run. That guess
is removed; the message reports facts only.

**What the script does now (`scripts/download-assets.sh`).**
- `upstream_name()`: `bike → person-cycling` (with the PR
  #5340 comment).
- Retry: `download_with_retry()` — 3 attempts, 1 s / 2 s
  backoff, **only for transient failures** (no answer, HTTP 429
  / 5xx). A 4xx fails immediately with a message saying the
  icon was renamed/removed upstream and to update
  `upstream_name()`. After 3 icons in a row fail transiently,
  retries switch off (one attempt each) with a one-time note —
  otherwise a fully offline run would sleep ~10 minutes
  (measured 11.9 s for a full offline run: 186 kept, 0 failed,
  exit 0).
- The failure warning is now per-icon and says which icon
  failed + why (HTTP code), **whether it is referenced** (new
  `is_referenced()` — picker, `icon("…")`, `icons.svg#…`,
  CopyPasta maps), and **whether the sprite in use contains
  it**. The misleading "offline run" line is gone (0 occurrences
  in output). The kept-sprite message now lists exactly which
  names are missing from the new assembly.
- The exit code is now honest: the final `check-icons` run fails
  the script when an icon still has no file, even if the kept
  sprite covers it.
- `LUCIDE_BASE_URL` env override for the upstream base (default
  unchanged; the harness uses it to simulate a missing/renamed
  icon with no network).

**Evidence.** A real upstream run after the fix: `downloaded:
186 kept: 0 failed: 0`, sprite 186 symbols, exit 0; `bike.svg`
now byte-identical to upstream `person-cycling.svg` (sprite
41,164 bytes, was 41,042 — the redrawn glyph). Favicons deleted
and re-run → regenerated (ICO 32,038 B, PNG 678 B, valid
magic). Harness `frontend/tests/download-assets-bike.test.mjs`
(23 checks): rename mapping, 404 failure (exactly 1 request,
old sprite kept byte-identical, warning names bike + referenced
+ sprite-covers-it, no "offline run" text, exit 1), transient
500×2 then 200 (retries, 3 requests, exit 0), and the
check-icons gate cases.

### 4. CopyPasta status badges move out of the subnav, into the instructions

**What Lock reported.** "the copypasta subnav seems to have
information, can these be moved to the h2 section instructions
below instead of being on the subnavbar, for 'Total Size: 0 B /
Disk: 346 GB available on /root / Live updates on'. This way it
will fit nicely like the other subnavbars in the webapp pages."

**Fix.** The three badges (`#cp-size-badge` "Total Size: …",
`#cp-disk-badge` "Disk: … available on …", `#cp-live-badge`
"Live updates on/off") moved out of `#cp-subnav` into the
instructions paragraph below it (`p.muted #cp-instructions`,
`backend/src/apps/copypasta/mod.rs:437-453`), keeping the same
ids so `copypasta.ts` keeps updating them live — the values
still update (Total Size grows as notes are added; Disk and
Live update in place). The subnav is then one row at desktop
width (43.4 px at 1440 px), shaped like the other webapp
subnavs. (`frontend/src/styles/pages.css` gains the
`#cp-instructions .cp-badge` spacing rule.)

**Real bug the move exposed, fixed in the same change.**
`disk_info` summed `i.size.unwrap_or(0)`, but notes store
`size: None` — so the JavaScript live update overwrote the
correct first-paint total with "Total Size: 0 B" on every load.
It now uses the same `unwrap_or_else(|| content.len())`
fallback as the page render, so the total is right at first
paint AND after live updates.

**How to test.** Open `/copypasta` — the subnav has no size /
disk / live text; the instructions paragraph below it has all
three with live values. New harness
`frontend/tests/copypasta-subnav-info.test.mjs` (16 checks:
strings out of the subnav, in `#cp-instructions`, live values
— Total Size non-zero after notes, 31.0 B → 46.0 B after a third
note + reload — subnav one row, search still works).

### 5. Bookmarks top-level pencil aligns right in left-navbar mode — a flexbox lesson

**What Lock reported.** "when i log in as admin, and look at
the navbar on the left side, i can mouseover items to see the
pencil, but when i mouseover the toplevel 'Bookmarks' the pencil
item appears to be centered where everything else the pencil is
on the right side, can this toplevel pencil be aligned to look
the same in navbarleft mode? The administrative pencil looks to
be in the right spot."

**Reproduced first (real headless Chromium).** At the default
220 px sidebar both header pencils coincidentally sat at x=146
(the free space was only ~5 px, so the bug hid). Drag the
sidebar wider to 320 px (`--sidebar-width`, the v0.0.17 drag
variable) and hover: Bookmarks pencil x=199, Administrative
x=212, chevron x=277 for both — Bookmarks visibly centred,
Administrative closer to right only because its longer label
left less free space. Both pencils' computed `margin-left` was
~47 px / ~35 px **and** both chevrons' was the same — the free
space was split in half.

**The mechanism, for Lock (flexbox).** In a flex row, free
space is shared *equally* between every `margin-left: auto` in
that row. The pencil had one and the chevron had one, so each
took half the gap — pencil in the middle, chevron at the right.
The rule meant to prevent this (`.side-bookmarks-head:has(>
.nav-edit) > .tree-toggle { margin-left: 0 }`) **lost on
specificity**: it scores (0,3,0) — three classes — while the
chevron's `margin-left: auto` rule (`.side-bookmarks
summary.side-bookmarks-head .tree-toggle`) scores (0,3,1) —
three classes *plus the `summary` element* — so `auto` won.
Child rows never had this problem: their link is `flex: 1`, so
the pencil is the only thing pushing right. The fix
(`frontend/src/styles/app.css`) prefixes the zero-margin rule
with the same `.side-bookmarks summary` path → (0,4,1), so it
finally wins. The Administrative pencil was *not* moved as a
target; it shifts slightly as a side effect (212→246 at 320 px)
because it suffered the same split, just less visibly — both
now sit at the same intended right-aligned spot.

**Measured after (320 px sidebar).** Bookmarks pencil x=246
right=269, Administrative identical (269), chevron x=277
(exactly one 8 px flex gap after the pencil), chevron computed
`margin-left: 0px`, pencil takes all free space (94.4 px /
69.7 px). At 220 px both are 146/169, unchanged. Child-row
pencil: right=283, toggle at 286, flush at row edge 308. Top
mode unchanged (each trigger's pencil sits 2 px left of its
toggle with the toggle flush at the row edge).

**How to test.** Left navbar, drag the sidebar wide, hover
Bookmarks and Administrative — both pencils sit at the same
right spot. New harness
`frontend/tests/navbar-pencil-align.test.mjs` (21 checks: 320 px
+ 220 px left mode, child row, top mode per-trigger).

### 6. ButtonBoard first in Manage > Pages and sections, by default

**What Lock reported.** "in Manage > Pages and sections, can we
make button board at the top of the list by default?"

**Decision: the order is stored, not derived.** `apps[].order`
in the JSON; Manage sorts by it (`admin.rs:1041`), drag+Save
rewrites it (`update_apps`), homepage/nav follow it
(`layout.rs:857`). So the change is default-order only:
- the seed (`backend/seed/admindash4.json`) is reordered +
  renumbered: ButtonBoard 1, CopyPasta 2, RemoteShell 3,
  Message Board 4, Widgets 5, Kanban 6, Links 7, DNS/DHCP
  Cleaner 8 (visibilities untouched);
- `default_apps()` in `backend/src/store.rs` (the fallback for
  a file with no apps) gains the previously-missing ButtonBoard
  row first (order 1, visibility matching the seed) and
  renumbers the rest 2–8;
- the two migration steps that re-add a *missing* ButtonBoard
  row (v10→v11, v11→v12 in `backend/src/schema.rs`) now use
  order **0** instead of 7: a re-added row has no saved order to
  keep, and 0 sorts strictly first without tying with (or
  touching) any other row's 1-based order.

**Existing installs keep their saved order** — no step re-sorts
a live file. Only a fresh boot (or a file with no apps row)
shows ButtonBoard first.

**How to test.** Fresh boot → the Pages and sections list
reads `[buttonboard, copypasta, remoteshell, board, widgets,
kanban, links, dns-dhcp-cleaner]`; drag it into a shuffled order
and save → the shuffled order sticks exactly after reload, in
both the table and the stored file. New harness
`frontend/tests/pages-sections-order.test.mjs` (8 checks).

### 7. ButtonBoard secrets show in red

**What Lock reported.** "when you open a buttonboard the
'secret' is shown when logged in nicely but can you make the
text color of the secrets to show in red."

**Fix.** One rule, `frontend/src/styles/panels.css:688`:
`.bb-row-secret { color: var(--text) }` →
`color: var(--bad)` — the theme's danger red, so it reads on
both themes. That is the only ButtonBoard secret rendering
(inline JS in `buttonboard/mod.rs:922`; there is no
`frontend/src/apps/buttonboard.ts` — rendering is backend
inline + the `app.ts` Tag Editor). Deliberately **not**
changed: `code.secret` in search results and the Links page —
different surfaces, not ButtonBoard. Anonymous visitors still
see only the 🔑 key icon, never the secret.

**Measured.** Before: secret colour `rgb(232,234,238)` dark /
`rgb(27,31,39)` light (plain text). After: `rgb(255,107,107)`
dark / `rgb(214,59,59)` light. New harness
`frontend/tests/buttonboard-secret-red.test.mjs` (11 checks:
anon leaks nothing; logged in, every visible secret red in
both themes).

### 8. Home ButtonBoard defaults to the full board, in navbar order

**What Lock reported.** "if the buttonboard is enabled for the
full screen, i want it to default to 'Open Full board', instead
of having to click a icon to show it. Make sure the order of the
buttons matches the same order shown in the navbar so it is
easier to associate what to click. I dont want to click a button
then navigate to the buttonboard page, but rather the behaviour
of the buttonboard page to be when it is on the home screen."

**What was actually wrong — the setting already existed.**
`site.buttonboard_open_full_default` has existed since v0.0.27
§7 and **already defaults ON** (`model.rs` uses
`#[serde(default = "default_true")]`, and the seed ships
without the field, so a fresh install loads ON). No default flip
was needed. What was actually wrong with ON, reproduced in
headless Chromium (seed + homepage enabled + 8 extra Bookmarks
+ 2 extra admin leaves): home showed a 12/6 main grid plus an
*open* `<details>` ("Show all (6 more)") holding the rest — so
a 13th Bookmark rendered **after** the Administrative tiles,
not in navbar order; and the whole Administrative tree was
missing, because every seed admin top-level node is a folder
and `home_bb_tile(admin)` rendered no tile for folders (0 admin
tiles from seed data).

**Fix (`backend/src/apps/buttonboard/mod.rs`).**
`home_bb_tile(admin)`: folders now render a tile linking to
`/buttonboard` (same as Bookmarks folders) instead of nothing.
`home_buttonboard_panel`: the lists are filtered to
non-dividers with `in_navbar` (the navbar's own filter) in
navbar order (Bookmarks → Administrative → clones, stored
order). With the setting ON (default): one `.bb-grid` with
every tile, no `<details>`, no click — the home board *is* the
full board, in place. With it OFF: the unchanged subset (12/6
+ closed `details.bb-home-more` "Show all (N more)"), so the
collapsed state stays reachable via the Manage checkbox. The
"Open full board" link is kept and live — it navigates to
`/buttonboard` (folder drilling + Tag Editor live there);
nothing dead was left behind. The Manage label (`admin.rs:875`)
and the `model.rs` doc comment were reworded to match (full
board in navbar order; uncheck → subset view).

**Known tension, decided.** With the seed's `autosort=true`,
the `/buttonboard` **page** sorts tiles alphabetically, while
the navbar and the home full board use stored tree order. The
harness asserts navbar/stored order, as Lock specified ("must
match the navbar's order, from the tree order"). OFF-mode
expanded order is still the legacy split (main grid, then
details grid), so it is not navbar order when expanded — the
harness asserts the tile *set* there, exact order only for the
ON default view. Anonymous has one edge: the "Server time"
widget tile shows on the home board but the widget is hidden
from the anonymous navbar (Widgets `navbar_anon=false`), so an
anonymous exact-match comparison would differ by that one tile
(the harness asserts exact order logged in only).

**Measured.** ON, no click: home tiles == navbar top-level
order == stored tree order exactly (23 tiles; early admin leaf
at index 16, after all 15 Bookmarks); no `details.bb-home-more`.
OFF (second boot): Extra F/G/H hidden, closed "Show all (5
more)", expanding it reveals them. New harness
`frontend/tests/buttonboard-fullscreen-default.test.mjs`
(16 checks).

### 9. Every webapp-page toggle now sticks in localStorage

**What Lock reported.** "i noticed that for when you add the
message board to the homescreen, then click the single line on,
or change perpage from 20 to something else, and click refresh
it gets lost, ALL these toggles need to be in localstorage so
that a user if he changes a setting, the behaviour sticks on his
browser. Check this FOR ALL THE WEBAPP PAGES so that if they are
not logged in, at least the toggle."

**Root cause of the reported case: the board view was written
but never read.** `saveBoardPrefs` (`frontend/src/app.ts`) has
written `eu_board_single` / `eu_board_size` / `eu_board_sort`
to localStorage on every change since v3.2, but nothing ever
READ them back: the server renders the panel from its own
defaults for anonymous visitors (there are no server prefs
without a login), so a refresh silently reset single-line /
per-page / sort to the defaults. The fix is
`restoreBoardViewPrefs()` (app.ts): on load, an anonymous
visitor's saved view is applied to the controls first (so the
page never flashes the old values — the toggle button's
`aria-pressed` + `dataset.boardSingle` + label, the two selects,
with a stale size falling back to the rendered one when the
select does not offer it) and the list is re-fetched in that
view. Logged-in users skip it entirely: the server renders
THEIR saved prefs (`POST /prefs/board`), so the server wins for
them and localStorage never fights it.

**The full audit — every toggle/setting on every webapp page,
and what its persistence is now.** Precedence rule for the
whole table: **logged in → the server value wins** (server
prefs, or a site setting rendered by the server);
**anonymous → localStorage wins** (the browser remembers it).
A `*` marks a control this round changed.

| Page | Control | Persistence now |
|---|---|---|
| Message Board | Single-line toggle * | anon: `eu_board_single`, restored on load; logged in: server prefs (`/prefs/board`) |
| Message Board | Per-page select (5–300, All) * | anon: `eu_board_size`, restored on load; logged in: server prefs |
| Message Board | Sort select (newest/oldest/alphabetical/attachment) * | anon: `eu_board_sort`, restored on load; logged in: server prefs |
| Message Board | Search filter open/text | NOT persisted, by design: closing the row clears the filter (v0.0.13) — a hidden filter that still filters would be a trap |
| Widgets | Search text * | `ad4_widget_search`, restored + re-applied on load; Esc clears it and the saved value |
| Kanban | Search text * | `ad4_kb_search`, restored + re-applied on load; Esc clears it and the saved value |
| CopyPasta | Grid/list view | already `cp_view` (localStorage) — unchanged |
| CopyPasta | Preview show/hide | already `cp_preview` (localStorage) — unchanged |
| CopyPasta | All/Files/Notes filter * | `cp_filter`, restored on load (button label + active menu option + list) |
| CopyPasta | Search text (popover) | NOT persisted, by design: Esc clears it, and a restored query would filter the list with the popover closed and no visible search box — confusing |
| RemoteShell | Mode ssh/powershell | already `admindash4.remoteshell.mode` (localStorage) — unchanged |
| RemoteShell | #tag filter text * | `ad4_rs_tag_filter`, restored on load (value + `input` event, so the collapsed sections open and the list filters) |
| RemoteShell | Saved/host picker, script checkbox, wizard fields | NOT persisted: form inputs for a run, not view settings |
| DNS/DHCP Cleaner | Per-step result filter text | NOT persisted: transient table filters, cleared on reload like any search box |
| DNS/DHCP Cleaner | Reviewed checkboxes | already server-persisted (`mark_reviewed`) — unchanged |
| DNS/DHCP Cleaner | Active site, connection settings | already server config — unchanged |
| ButtonBoard | Autosort switch | already a server site setting (`site.autosort`) — unchanged, renders for everyone |
| ButtonBoard | Full-board default | already a server site setting (`site.buttonboard_open_full_default`) — unchanged (§8) |
| Links | — | no toggles on the page |
| Global search | Query / frequency / recents | already `eu_last_query` + `eu_freq` + `eu_recent` (localStorage) — unchanged |
| Home panels | Panel order | already server-side (drag, logged in) — anonymous visitors cannot reorder |
| Nav / sidebar | Position, collapsed, width, scroll, open trees | already `ad4_nav_position`, `eu_sidebar_collapsed`, `eu_sidebar_width`, `eu_sidebar_scroll`, `eu_sidebar_open` (localStorage) — unchanged |
| Theme | Theme picker | already `eu_theme` (cookie, then localStorage) — unchanged |

**How to test.** Anonymous: on home, turn single-line off,
set 50 per page, sort oldest, refresh — all three still
applied. Logged in as admin: set single-line off + 10 per page,
refresh — still applied via the server prefs. Same set →
refresh check for the Widgets search, the Kanban search, the
RemoteShell #tag filter, and the CopyPasta Files filter. New
harness `frontend/tests/localstorage-toggles.test.mjs`
(22 checks: board anon + logged in, widgets, kanban,
remoteshell, copypasta filter — the CopyPasta part pre-seeds
one file + one note, since the seed ships zero items).

### 10. The cleaner page really requires a login now — and unknown URLs go home (Axum `fallback`, explained)

**What Lock reported.** "i noticed that the
http://webserver01:9999/dns-dhcp-cleaner did not redirect to a
login, if the user navigates to this, it requires the same
behaviour to go to login screen first with a toast like some
other pages in the app. Also if they go to /somepagatdoesntexist
it should redirect to just /, i couldnt remember how to do this
in axum."

**Reproduced first — and the hole was narrower than it looked.**
On a fresh seed, anonymous `GET /dns-dhcp-cleaner` ALREADY
303s to `/?denied=dns-dhcp-cleaner&reason=login&why=master`.
With the master ON and the cleaner on for logged-in users it
also 303s. The hole needed one more ingredient: an admin who
ticked **Homepage** (or navbar_anon) for the cleaner. Then
`page_gate` (`backend/src/apps/dnsdhcp/mod.rs`) only asked the
visibility row — `reachable_for(anon)` came back true, every
gate passed, and the page **served to an anonymous visitor**,
with its step-3 writer, despite the doc comment on
`dns_dhcp_cleaner_page` promising anonymous visitors "never
the page". That is the state Lock hit.

**Fix (a): an explicit login check in `page_gate`, after the
master check and before the visibility checks.** Anonymous
visitors now always get the 303 to the login flow
(`/?denied=dns-dhcp-cleaner&reason=login`, toast "You tried to
access DNS/DHCP Cleaner, but it requires a login" + login
modal), no matter which boxes an admin ticked. The check keeps
the `why` slug of the gate that would have fired (apps /
ad-switch / own-switch, in the same order as the gate) — the
home page still shows the generic login toast for
reason=login, but the `why` rides along in the URL for
diagnosis, and the contract the Playwright cleaner-gates spec
pins ("anon always gets reason=login WITH the why of the gate
that fired") is kept. Only when every gate would pass (the
homepage-ticked hole itself) is there no `why` — the blocker
then is the login, and nothing else. Logged-in + master-off
still gets the hidden-app redirect with the why=master toast
(regression-checked). The API gate already required login and
is unchanged.

**Fix (b): unknown routes redirect home — the Axum way, for
Lock.** Axum's `Router` has a method called `.fallback()`: it
registers ONE handler that runs only when NO route matched the
path at all. It must be added to the router AFTER all the real
routes — a fallback is a catch-all, so anything registered
after it would never be reached; Axum matches routes in
registration order and the fallback is the last resort. In
`backend/src/main.rs` the new `unknown_route` handler answers
303 to `/` for page URLs (a mistyped
`/somepagatdoesntexist` lands on home instead of a dead 404
page), but `/api/*` keeps a real 404 with a text body — a
`fetch` client needs a status it can branch on, not a redirect
to an HTML page. `/static/*` and `/uploads/*` never reach this
handler at all: their `nest_service` matched the prefix first
and ServeDir answers its own 404. (A path that matches a route
with the wrong method — e.g. POST to a GET-only page — still
gets Axum's 405, not the fallback; the fallback only fires when
no route matches the path.)

**A mistake caught by the tests, honestly.** The first version
of the login check dropped the `why` for anonymous visitors
entirely — and the Playwright suite caught it: 3 failures in
`cleaner-gates.spec.ts` (anon + apps all off, AD switch off,
own switch off all expect their `why`). The fix above
preserves the `why`, and the suite is green again (87/87).

**How to test.** Logged out, open `/dns-dhcp-cleaner` — home
with the login toast + login modal. Logged out, open
`/somepagatdoesntexist` — home, no toast, no modal. Logged in
as admin with the master off, open `/dns-dhcp-cleaner` — home
with the "turn on Active Directory / DNS tools" toast, no
modal. `curl /api/nonexistent` → 404; `curl
/static/nonexistent.svg` → 404. Rust test
`cleaner_requires_login_even_when_homepage_ticked_and_unknown_routes_redirect_home`
(drives the real router with tower oneshot) + new harness
`frontend/tests/cleaner-login-redirect.test.mjs` (23 checks:
fresh seed + the master-on/homepage-ticked hole state, fetch
and browser landings).

## Verification (v0.0.36, parent-measured)

- `cargo test`: **264 pass** (48 lib + 202 bin + 7 migrator +
  7 migrator-compat), 0 warnings. `cargo build --bins` clean.
  (Bin is 202, not the 201 recorded for v0.0.35 — the +1 is the
  new item-10 router test.)
- Frontend: `npm install` + `npm run build` + `npm run
  typecheck` clean. app.js 88,116; dnsdhcp.js 40,091;
  editor.js 335,460.
- Node harnesses: **107 files, all pass**. New: 10
  manage-greyed-toast, 21 navbar-pencil-align, 8
  pages-sections-order, 23 download-assets-bike, 16
  copypasta-subnav-info, 11 buttonboard-secret-red, 16
  buttonboard-fullscreen-default, 23 cleaner-login-redirect, 22
  localstorage-toggles. (The parallel batch run showed 5
  failures — browser-v008, buttonboard-modal,
  cleaner-fetch-nulls, v015-search, v015-editor — all re-run
  alone and green: fixed-port collisions from running 6 at a
  time, plus two harnesses that must run from `frontend/`; the
  cleaner-fetch-nulls failure was a parallel-load flake, green
  alone twice.)
- Playwright: **87/87** (35 admin + 5 editor + 47 public).
- Dev server (PORT=9999, temp DATA_DIR, `AD4_CLEANER_FAKE_WINRM=1`):
  `/` 200, `/board` `/widgets` `/links` `/kanban` `/help`
  `/copypasta` `/buttonboard` `/admin/tree` `/api/search-index`
  200 logged in; `/dns-dhcp-cleaner` 200 logged in with all four
  gates on, 303 + toast logged out; `/somepagatdoesntexist` →
  303 to `/`; fetch DNS 200 (8 A, 9 PTR), fetch DHCP 200
  (6 reservations, 6 leases), step 1 200; suggestions Excel 200
  (6,883 B), backup Excel 200 (9,303 B); live schema 22.
- `dev.sh` asset gate verified live both ways: icons present →
  0 mentions of download-assets, mtimes unchanged; icons
  deleted → check fails, download runs (186/186, 0 failed),
  check passes, server boots.
- Migrator (built binary): seed v11 → v22 (11 steps), current
  → no-op exit 0, malformed → exit 1 + untouched, newer → exit 2,
  unknown field preserved.
- Backup → restore byte-identical at v22 (sha256) after a real
  mutation (site title changed, then restored from a fresh
  backup). (One earlier attempt restored the wrong backup — an
  older auto-backup, not the fresh one — and mismatched; that
  was the test's mistake, not the restore's: the fresh-backup
  round-trip matches exactly.)
- `scripts/download-assets.sh` + `scripts/check-icons.sh` pass
  (real upstream run: 186/186, exit 0). `docker-compose.yml`
  parses OK and still defaults `RUST_LOG: debug`.
- Zip: `admindash4-v0.0.36-full.zip`, `zip -T` OK; forbidden
  greps 0 matches — the check covers the seven infrastructure
  hostnames/domains from Lock's pasted logs plus the IP from his
  v0.0.31 server log. (The strings themselves are deliberately
  NOT printed in this changelog, or in any shipped file: listing
  them here would put them in the zip and fail the check. They
  live in the agent's memory, not in the shipped tree.)
  Packaging catch, honestly: the first zip attempt leaked the
  tree's own runtime `data/admindash4.json` (written by a
  `dev.sh` verification run) — the exclusion `*/data/*` only
  matches a `data/` below another directory, not the top-level
  one. Fixed with an explicit `data/*` exclusion and the runtime
  file removed; the shipped zip has 0 `data/` entries. 2,214
  entries, ~4.1 MB; the only exclusions vs the tree are
  `target/`, `node_modules/`, `dist/`, `data/`, `.git`,
  `id_rsa`, `__pycache__`, the Playwright `.auth` states,
  `test-results`, `server.pid`, and the 186 downloadable icon
  SVGs (re-downloaded by `download-assets.sh`).
  `data/`, `.git`, `id_rsa`, `__pycache__`, no smoke-test data
  dirs, no `server.pid`, no `.auth` states, no `test-results`,
  no stray log files.

## Not verified in a real browser

- The greyed-checkbox toast and the pencil positions by eye in
  Lock's Brave at his own sidebar width/font settings (measured
  in headless Chromium at 220 px and 320 px); keyboard-only users
  cannot focus a disabled checkbox, so there is no keyboard path
  to the toast (the note text beside the row already says the
  same thing in words).
- The toggles felt by hand (set → refresh → still applied) on
  Lock's own browser, and the `dev.sh` repair path on his own
  machine (verified here with the icons deleted and present).
- The login redirect in his real browser (verified here in
  headless Chromium + fetch, anon and logged in, master on and
  off).
- The bike glyph redraw seen by eye (old vs new path data differ
  slightly; same bicycle). No Firefox in the VM. No Docker in
  the VM — the Dockerfile asset gate is parse-checked + dry-run
  only, no real image build.
- The standing list from before (carried over): live-AD cleaner
  steps on Lock's real servers, the 400-record runspace ping,
  Excel files opened in real Excel/LibreOffice, the tab favicon
  in his real Brave profile, a real JP Mac keyboard for ¥,
  master-off `POST /admin/ad` save path (code inspection only),
  editor same-context re-login quirk, physical mouse/keyboard
  kanban drags, popup-blocker behaviour, physical `c`, editor at
  narrow widths, users-table staleness after delete-from-edit-modal
  (known, left alone), CopyPasta subnav at Lock's real widths,
  RemoteShell tag toggle felt by hand, cleaner checkbox state on
  Lock's own install (his saved value stays if he ever saved it
  checked), two-computer SSE test, Docker build, nginx CNAMEs, AD
  login.
# Changelog — admindash4

## v0.0.35 — 2026-12-01

Built from the v0.0.34 tree. Three items: the CopyPasta
subnav is one row again (the search is a popover, not a
row); the RemoteShell #tag filter is a toggle filter, and
Enter closes it and scrolls to the results; and the cleaner
"Use the AD service account" box is unchecked by default.
NOTE on the version number: Lock's message asked for a
"v0.0.34-full" zip again, but v0.0.34 was already delivered
— this round is **v0.0.35**, the next version. Schema **v22
(unchanged — no new step)**; seed ships v11 and migrates on
boot. **263 cargo tests pass** (48 lib + 201 bin +
7 migrator bin + 7 migrator-compat). Node harnesses: **98
files, all pass** (was 95; 3 new). Playwright:
**87 tests, all pass** (35 admin + 5 editor + 47 public;
0 skipped). Home page 155,100 bytes logged in / 93,553 anon
(fresh seed, raw HTML via curl);
app.js 87,096 (was 86,199 — the tag-filter options and the
popover); dnsdhcp.js 40,091 (was 40,111); editor.js
335,460 (unchanged).

### 1. CopyPasta subnav is one row again — the search was a row even when "closed"

**What Lock reported.** "Copypasta > the subnav has a
search notes and files... can this just be a magnifying
search icon next to the trash icon instead so that the
subnav is only 1 row, its becoming 2 rows..."

**Reproduced first (real headless Chromium).** On
v0.0.34, `/copypasta`'s `#cp-subnav` measured 82.3 px tall
with its children on TWO distinct rows at 1440 px — with
the search CLOSED — and 117.3 px / 3 rows at 360 px with
the search open.

**Root cause: author CSS beats `[hidden]`.** v0.0.34 gave
`#cp-search-wrap` `display: flex` with `flex: 1 1 100%`
inside the subnav (`frontend/src/styles/app.css:1828`),
and an author stylesheet's `display` beats the user-agent
stylesheet's `[hidden] { display: none }` — so the wrap
was ALWAYS a visible full-width second row even when
"closed". (Same disease family as v0.0.31's Choose File
rows: a CSS `display` rule silently defeating `[hidden]`.)

**Fix: the search is a popover, not a row.** The
magnifier now sits right after the trash icon
(`#cp-delete-all-btn`, DOM order help, delete-all,
**search**, view, Copy Recent, New Item), and
`#cp-search-wrap` lives inside the button's
`.cp-nav-group` (`position: relative`) as an
absolutely-positioned panel (`top: calc(100% + 6px);
right: 0; width: min(420px, calc(100vw - 16px))`) with
surface background, border, radius and shadow, so it
overlays the content below and never pushes or wraps the
subnav; plus a `#cp-search-wrap[hidden] { display: none; }`
reinforcement so hidden actually hides. Clicking outside
the panel now closes it (document `mousedown`, like the
filter dropdown). All v0.0.34 search behaviour is
unchanged: typing filters in place (title + preview +
filename, composed with the All/Files/Notes filter), count
text, Enter jumps to the first match (scroll + select +
2.5 s highlight), Esc clears + closes + refocuses the
icon, no `/` shortcut. Measured after: **43.4 px, 1 row**
at 1440 px with search closed AND open (the panel's top
sits below the subnav and `#cp-list` does not move when it
opens).

**Integration catch: `.after()` broke the Node harnesses.**
The first version placed the button with
`deleteAllBtn.after(cpSearchBtn)` — fine in a real
browser, but three CopyPasta harnesses
(`copypasta-keys`, `copypasta-paste-focus`,
`copypasta-upload`) eval the built bundle against a
minimal fake DOM whose elements have no `.after`, so the
whole bundle threw `TypeError: y.after is not a
function` at load and all three failed. The fix uses the
older `insertBefore` API instead
(`deleteAllBtn.parentElement.insertBefore(cpSearchBtn,
deleteAllBtn.nextSibling)`, with the old help-button
fallback) — same placement in a real browser, and the
fake DOM's `?.` chain just no-ops there. All three
harnesses pass again (38/38, 35/35, 45/45).

**Known limit (honest): at ~360 px the two button groups
themselves still wrap.** The page is `nav-left` there
with a 64 px rail, so the content column is only ~215 px
wide while the two `.cp-nav-group` blocks need ~957 px —
the page already scrolls horizontally there in v0.0.34.
The search no longer adds a row (identical row count and
height closed vs open: 78.4 px / 2 rows), but a literal
one-row subnav at that width needs a separate narrow-width
redesign (hiding badges/buttons or a horizontally
scrolling subnav) — out of scope here, and it would
change product behaviour Lock did not ask for. Same note
is documented in the harness header. Related: at 360 px
the right-anchored popover (344 px wide) extends past the
viewport's right edge; it is reachable via the page's
existing horizontal scroll, same as the overflowing
subnav groups.

**How to test.** Open `/copypasta` at 1440 px — the
subnav is one row (43 px) with search closed and open,
and the content below does not move when the panel opens.
New harness
`frontend/tests/copypasta-subnav-one-row.test.mjs`
(20 checks); `copypasta-search.test.mjs` still green
(9/9).

### 2. RemoteShell #tag filter: toggle + Enter

**What Lock reported.** "The remoteshell page has a
filter by tags, make it so that when you press enter it
closes and scrolls to the results that have the tags,
make the filter click be a toggle so if you click once
it added #windows but if you click windows again, it
removes the filter of #windows for example."

**Design.** Both behaviours are opt-in options on the
ONE shared helper (`attachTagAutocomplete`, app.ts), so
no other tag site changes:
- `opts.toggle` — picking a tag that is already a token
  in the input REMOVES it instead of adding it (then
  dispatches `input`, so the filter re-runs at once).
  Tags already on read as `active` +
  `aria-pressed="true"` in the suggestion list, reusing
  the existing active style, and a keyboard pick of a
  highlighted active tag toggles it off too. Design
  decision: the toggle-off removes the existing token
  *and* the half-typed fragment under the caret, so the
  tag is gone entirely instead of leaving a stale "win"
  behind. Toggling the last tag off leaves an empty
  value, which restores the full list.
- `opts.onEnter` — Enter with no option highlighted
  closes the suggestion box FIRST, then calls the
  callback, whether the box was open or already closed.
  Enter with a highlighted option still picks it first;
  Tab and Esc are unchanged.

Wired only to the RemoteShell filter:
`{ format: "hash", separator: " ", getTags: rsTagPool,
toggle: true, onEnter: scrollToFirstVisibleResult }`.
The Enter handler opens the two collapsed `<details>`
(`rs-details-hosts`, `rs-details-commands`) if closed,
finds the first non-hidden `.rs-item`, and
`scrollIntoView({ behavior: "smooth", block: "center" })`;
if nothing is visible it does nothing, and focus stays
in the filter input. The three RemoteShell entry fields
(`rs-host-tags`, `rs-host-group-tags`, `rs-cmd-tags`)
keep plain add behaviour — picking the same tag twice
never removes it there — as do Kanban, Manage node, My
Bookmarks and the ButtonBoard Tag Editor.

**One note for the record:** after any pick, the
dropdown re-opens showing all tags — that is pre-existing
v0.0.34 behaviour (the dispatched `input` event
re-renders it) at every site, not something this change
introduced; the harness asserts around it rather than
changing it.

**How to test.** `node
frontend/tests/remoteshell-tag-toggle.test.mjs`
(19 checks) and `node
frontend/tests/tag-autocomplete.test.mjs` (28 checks,
unchanged); by hand, open `/remoteshell` logged in,
type "win" in the filter, click `#Windows`, click it
again, then type "win" and press Enter.

### 3. Cleaner AD service account is now opt-in (unchecked by default)

**What Lock reported.** "The dns-dhcp-cleaner, i want
this NOT to be checkmarked by default 'Use the AD service
account from /admin/ad (default)'."

**The change.** `creds.use_ad_service_account` defaults
to `false`: a fresh install (and any data file that never
saved credentials) now uses the cleaner's own typed
username/password, and the "Use the AD service account
from /admin/ad" box starts unchecked in both places it
is rendered (Step 0 · Connect and Settings — both read
the same saved setting). Checking the box still reuses
the AdFile username/password from `/admin/ad` exactly as
before. The "(default)" in the label is dropped too —
it is no longer the default.

**Migration: no schema change, no new step, and no
stored value is ever rewritten** — an install that
explicitly saved `use_ad_service_account: true` keeps it
checked; only the default for absent data changed. Two
places carry the default, and both had to change or the
fresh-boot result was unreachable: the `DnsDhcpCreds`
serde/`Default` default (`backend/src/model.rs`) and the
value the v16→v17 step inserts for a fresh cleaner
section (`backend/src/schema.rs:1149`, via
`or_insert_with` — it only ever fills a section that
does not exist yet). Verified in real headless Chromium
against the fake-WinRM executor: fresh boot → both boxes
unchecked, API `false`; a v0.0.34-style data file with
the `creds` key deleted → unchecked in both places;
a v0.0.34-style data file with
`creds.use_ad_service_account: true` explicitly saved →
STAYS checked in both places, API still `true`. The
save path needed no change: the frontend sends
`use_ad_service_account` as an explicit boolean, so an
unchecked box persists `false`.

**The Test button still fails closed, both ways.**
Unchecked + empty creds → 400 "Username is empty — enter
it in Step 0 · Connect", never mentioning the service
account, no crash, no silent fallback. Checked + a saved
AD service account → OK (200, empty override fields —
proof the service-account path was used).

**How to test.** Fresh boot → both boxes unchecked;
delete the `creds` key from `data/admindash4.json` and
reboot → unchecked; set
`creds.use_ad_service_account: true` and reboot → stays
checked; Test with the box unchecked and empty creds →
400; Test with the box checked and a saved AD service
account → OK. New harness:
`frontend/tests/cleaner-ad-account-default.test.mjs`
(19 checks).

### Verification (parent, independent of the builders)

- **Cargo:** 263 pass, 0 fail, 0 warnings (48 lib + 201 bin
  + 7 migrator bin + 7 migrator-compat). `cargo build
  --bins` OK (migrator included).
- **Frontend:** `npm install` + `npm run build` + `npm run
  typecheck` clean. Bundles: app.js 87,096 (was 86,199),
  dnsdhcp.js 40,091 (was 40,111), editor.js 335,460
  (unchanged).
- **Node harnesses: 98 files, all pass.** The first full
  run showed 7 failures; all 7 were integration fallout,
  not product regressions, and each is fixed with its
  cause on the record: the three CopyPasta harnesses
  (`copypasta-keys` 38/38, `copypasta-paste-focus` 35/35,
  `copypasta-upload` 45/45) failed on the new
  `.after()` call against their fake DOM — fixed by
  `insertBefore` (§1 above); `dnsdhcp-cleaner-mininav`
  (61 checks) failed 3 checks because Fetch now starts
  disabled under the new AD default — the harness checks
  the AD box first and asserts the disabled start state;
  `manage-ad-checkbox` (15 checks) timed out waiting for
  the old "(default)" label text — updated to the new
  label; `cleaner-recursive-fetch` (54 checks) asserted
  the Excel Summary app version "0.0.34" — updated to
  "0.0.35"; `tree-rename-clone` passed alone (parallel
  flakiness). A second full run misclassified 36 files
  (the runner only recognised two success-line formats
  and most harnesses print "X: all passed"); re-running
  those 36 with FAIL-marker + exit-code classification
  passed 36/36 except `board-drag-browser`, which failed
  once on a `Failed to fetch` inside the page under
  four-way parallel load and passes alone (7/7) — also
  parallel flakiness. New harnesses: subnav 20/20, tag
  toggle 19/19, AD default 19/19.
- **Playwright: 87 passed, 0 failed** (35 admin + 5 editor
  + 47 public, 0 skipped). The first run failed 2:
  `cleaner-flow.spec.ts` "Fetch DNS unlocks step 1" and
  "Fetch DHCP unlocks the step-3 dry-run" — the Fetch
  buttons are disabled on a fresh install under the new AD
  default, so the spec now checks `#ddc-c-use-ad` first
  and asserts the disabled start state; full re-run 87/87.
- **Dev-server smoke** (PORT=9999, temp DATA_DIR,
  `RUST_LOG=debug`, fake WinRM, multi-zone fixture): `/`
  200, `/board` `/widgets` `/links` `/kanban` `/help`
  `/copypasta` (subnav one row) `/buttonboard`
  `/admin/tree` `/api/search-index` 200;
  `/dns-dhcp-cleaner` 200 logged in with all four gates
  on; cleaner checkbox unchecked on a fresh boot; fetch
  DNS 200 (13 A 8/3/2, 11 PTR), fetch DHCP 200 (7/7),
  step 1 ping done findings=1; suggestions Excel 200
  (6,882 B), backup Excel 200 (9,638 B); live schema 22.
  Login POST 303. Home measured on the fresh seed via
  curl (raw HTML): 155,100 bytes logged in / 93,553 anon
  — the v0.0.34 header figures (154,797 / 93,250)
  reproduce within a few hundred bytes, so there is no
  home-page regression in v0.0.35. (An earlier draft of
  this entry quoted 97,849 / 36,302; that measurement did
  not reproduce — re-measured from the extracted zip with
  a fresh seed (trees 23/23, schema 22), the figures are
  155,100 / 93,553, byte-identical to the working-tree
  build.)
- **Migrator** (built binary): seed v11 → v22 (dry-run
  lists steps; real run + `.bak-` backup); current v22 →
  no-op exit 0; newer v99 → exit 2 refusal; malformed →
  exit 1 + file untouched; unknown fields preserved;
  backup→restore byte-identical at v22 (sha256
  006e860bef392cdc before and after).
- **Import scripts:** `import_admindash3.py` dry-run
  against the canonical source: 0 groups added, 7 merged;
  0 entries added, 15 updated, 1 unchanged; tags 6.
  `import_eudashboard.py` canonical seed: tree 23,
  admin_bookmarks 0, posts 1, widgets 2, kanban 3, users 4
  (admin, editor, sas, bob), domain_users 1, tags 6,
  apps 8.
- **Scripts & hygiene:** `check-icons.sh` OK (183
  referenced, 186 manifest); `download-assets.sh` exit 0
  (185 downloaded, 1 kept, 0 failed);
  `docker-compose.yml` parses, `RUST_LOG: debug`.
- **Zip:** `admindash4-v0.0.35-full.zip`, 2,205 entries,
  4,078,895 bytes, `zip -T` OK. Completeness diff vs the
  tree: the only exclusion is the two Playwright `.auth`
  session files (never ship session state); the 186
  Lucide SVGs are excluded as in v0.0.34 (re-downloaded
  by `download-assets.sh`) and the stale
  `frontend/harness-run.log` is excluded. Zip greps:
  **0 matches** for all seven forbidden live hostnames,
  and 0 for the IP from Lock's pasted v0.0.31 log. Seed
  counts in the extracted zip: schema v11, 16 keys, trees
  23/23, admin_bookmarks 0, users admin/editor/sas,
  domain_users 1 (bob), posts 1, widgets 3, apps 8, tags
  6, kanban 3 cols/4 cards, copypasta 0, RemoteShell 2
  groups/8 commands/0 jobs. "alice" appears only where
  v0.0.33 already had it (migration code/tests, legacy
  seed reference, `CORP\alice` doc examples, test
  fixtures — never as a live user), identical footprint
  to v0.0.34. Extracted-zip from-scratch build
  (under `~/workspace`, not /tmp): cargo build 3m 00s,
  cargo test 263, `cargo build --bins`, npm install +
  build + typecheck clean.

### Not verified in a real browser

The CopyPasta subnav at Lock's real widths (the 360 px
limit above is measured, not felt); the RemoteShell tag
toggle felt by hand (click twice, Enter scroll); the
checkbox state on Lock's own install (his data file
already has a saved value — if he ever saved it checked,
it stays checked, and only a fresh/never-saved install
shows unchecked); real JP Mac keyboard for ¥; master-off
POST /admin/ad save path (code inspection only); editor
same-context re-login quirk; live AD steps for the
cleaner Step 0 flow; physical mouse/keyboard kanban
drags; popup-blocker behaviour; physical `c`; editor at
narrow widths; users-table staleness after
delete-from-edit-modal (known, left alone); plus the
standing list (tab favicon in Lock's real Brave profile,
Firefox, live-AD 400-record ping chunking, suggestions
and backup Excel opened in real Excel/LibreOffice,
amber glow/pulse and spinner ring felt by eye + whether
his OS has reduced motion on, a physically
download-blocked browser for the step-3 Excel gate, the
1 s glow felt by eye, flyout hover/pin, nav-toggle,
responsive breakpoints by eye, modal drag/resize,
physical CopyPasta keys + real-clipboard paste,
RemoteShell clicks, WinRM on a real Windows box, Docker
build, nginx CNAMEs, AD login, two-computer SSE, 25 s
heartbeat, upload progress, favourited star gold by eye,
floating Save/Revert bar, card header at ~320 px, widget
alert popup on a real click).

## v0.0.34 — 2026-12-01

Built from the v0.0.33 tree. Thirteen items: the favicon, still
missing in Brave but fine in Firefox; the ping timeout at
15 seconds on the second batch of 50; the two Excel buttons
(Phase 1 before starting, Phase 2 after running) in the page
and in the floating navbar; the suggestions workbook rebuilt
as a coloured working list with full record context; the
Manage AD checkbox on its own line; "VMware snapshot"
wording that assumed VMware; CopyPasta new-note focus;
`n` on the Widgets page; search on Kanban, Widgets and
CopyPasta; tag autocomplete everywhere; the duplicated
sentence on /links; My Bookmarks shipping with two defaults;
and the Administrative tree opening by itself on login.
Schema **v22 (one new step — the stored favicon URL moves
to a new PNG URL)**; seed ships v11 and migrates on boot.
**263 cargo tests pass** (was 253: 48 lib + 201 bin +
7 migrator bin + 7 migrator-compat). Node harnesses: **95
files, all pass** (was 82; 13 new). Playwright:
**87 tests, all pass** (35 admin + 5 editor + 47 public;
0 skipped). Home page 154,797 bytes logged in / 93,250 anon
(was 156,804 / 91,851 — logged in is smaller because My
Bookmarks ships empty; anon is bigger because app.js grew);
app.js 86,199 (was 79,497 — tag autocomplete, the three
searches, Widgets `n`); dnsdhcp.js 40,111 (was 38,800);
editor.js 335,460 (unchanged).

### 1. Favicon — the ICO was exonerated; Brave's profile cache was the suspect, and the fix sidesteps it

**What Lock reported.** "Ok i did more testing, and I see the
favicon just fine in firefox, but in brave I dont, i tried
another website in brave and it does show a favicon in the
tab... maybe our implementation of favicon in the frontend
has a bug?"

**The decisive experiment (real Brave, not a guess).**
Reproduced in real **Brave 158.1.100.59** (installed in the
sandbox from the official .deb) and stock Chromium 157,
driving both with puppeteer and reading back the profile's
**Favicons SQLite DB** — the store the tab icon actually
renders from, which is stronger evidence than an `<img>`
decode check:

| Scenario | Result |
|---|---|
| Fresh profile, v0.0.33 server (Chromium + Brave, default Shields) | ICO requested twice (`/static/favicon.ico`, 200 `image/x-icon`, then 304); `<link rel="icon">` = `/static/favicon.ico`, no `type`/`sizes`; ICO decodes in `<img>` (naturalWidth 64); Favicons DB stores 16×16 + 32×32 bitmaps, **252/256 opaque** |
| Upgrade profile (old home.svg visit → v0.0.33 server, browser restarted between) | Chromium **does** re-fetch the new URL and **remaps** the page to icon_id 2 with the new bitmaps |
| 404-then-200 (ICO missing on first visit, restored later) | Recovers: revisit fetches 200 and stores the icon |
| PNG entries as raw PNGs | All decode — the PNG data is fine |
| BMP/DIB ICO control (hand-written encoder) | Stored bitmaps **byte-identical** (same sha) to the PNG-compressed ICO |

**Conclusion: the v0.0.33 ICO is exonerated.** In every
configuration that can be constructed in the sandbox, current
Chromium/Brave handles it correctly. The cause lives in
Lock's months-old Brave profile (or his Brave version) — a
stale/poisoned favicon mapping the short simulations cannot
reproduce. Lock's live server is unreachable from the sandbox
(`zelda` resolves but returns empty replies), so his
deployment state could not be inspected directly. The lesson
from v0.0.33 stands but sharpens: the file and the route were
never the problem in Brave either — the *identity* of the
URL in a long-lived profile was.

**Fix — stop depending on the old URL *and* on ICO decoding
at all, both halves at once:**

- The tab icon is now a plain **PNG at a NEW URL:
  `/static/favicon.png`** (48×48, `type="image/png"`,
  `sizes="48x48"`). PNG is decoded identically by every
  browser's favicon path, and a new URL forces every browser
  to treat it as a brand-new icon (fresh fetch, fresh icon_id,
  fresh mapping), bypassing whatever stale mapping Lock's
  profile holds for `/static/favicon.ico`.
- The ICO was **regenerated BMP/DIB-encoded** (16/32/48/64,
  no PNG-compressed entries) via a hand-written writer in
  `scripts/make-favicon.py` — still served at `/favicon.ico`
  (root route, unchanged) and `/static/favicon.ico` for
  browsers requesting the default path.
- `<link rel="icon">` now carries an explicit **`type`** (and
  `sizes` for the PNG), derived from the URL extension by
  helpers in `layout.rs` — so a picked SVG/ICO/upload gets its
  correct type too.
- Navbar brand unchanged in mechanism (same `favicon_url`,
  v0.0.19 design) — now the PNG at 20×20;
  apple-touch-icon untouched.
- **Schema bump v21 → v22.** The stored value must change
  for existing installs (a code default alone cannot reach
  Lock's live file, same reason as v20→v21). New step
  `ad4_v21_to_v22` rewrites exactly `"/static/favicon.ico"`
  (or `""`) → `"/static/favicon.png"`; custom uploads and
  deliberate picks are never touched. The ICO stays pickable
  in Manage (new "ico" grid item; `validate_favicon_url`
  accepts it as an explicit value, only `""` normalises to
  the PNG) — same philosophy as the v20→v21 home.svg re-pick.

**Evidence.** `frontend/tests/favicon.test.mjs` rewritten
(41 checks, uses real Brave when installed, else puppeteer
Chromium): fresh install (schema v22, PNG URL, link
href/type/sizes, network capture, PNG decodes 252/256
opaque, `/favicon.ico` = BMP ICO with no PNG entries,
**Favicons DB maps home → PNG URL with opaque bitmap** via
python3+sqlite3+PIL, brand 20×20, apple-touch-icon);
migrations (v20 home.svg → v22 PNG; v20 custom/picked
untouched; v21 ICO → v22 PNG; v21 custom untouched); and
**Phase G: a profile that cached the old ICO revisits →
requests the NEW PNG URL and the DB remaps to it, no cache
clearing**. Fail-first verified: **16 FAILs against the
v0.0.33 binary** (schema 21, ICO link, no type/sizes, DB
still mapped to the ICO; Phase G errored because the old
binary refuses a v22 seed file). Post-fix: **ALL CHECKS
PASSED in real Brave**. Parent smoke: `/favicon.png` 200
`image/png` 678 B, `/favicon.ico` 200 `image/x-icon`
32,038 B, apple-touch-icon 200 `image/png`, home links
`<link rel="icon" href="/static/favicon.png"
type="image/png" sizes="48x48">`, live file schema 22 with
`favicon_url: /static/favicon.png`.

**Lock's test:** just open the dashboard in your everyday
Brave — no cache clearing, no `/favicon.ico` visit. The new
URL should make the tab icon appear on its own. If it still
does not, report the Brave version (`brave://version`) and
whether a private window shows it.

### 2. Ping timeout — the batch was sequential, so the per-IP timeout was never the lever; now it is parallel, and a killed batch no longer loses finished work

**What Lock reported.** "Then i started the ping test and
it is doing 50 records at a time... A bar started, and it
started the first batch of 50 ip addresses, but then after
waiting it failed with this error: ping fetch failed (step 1
ping batch 2 of 10 (50 IPs)): WinRM command took longer than
15 seconds and was killed."

**The ping set — why 10 batches.** The ping set is **every
DNS A record with a non-empty IP, one entry per record — not
one per distinct IP**. `fetch_dns_dhcp` dedups only the exact
`(hostname, ip, zone)` triple, so two hostnames sharing one
IP ping that IP twice. And since v0.0.32 the fetch enumerates
**every** forward zone, so Lock's "about 400 records" is a
floor. 10 batches of 50 = **451–500 pingable A records**.
(Leases and PTRs are not pinged.)

**Root cause.** The v0.0.33 script pinged
**sequentially**: `foreach` + one `Test-Connection
-TimeoutSeconds {t}` per IP, then an unbounded
`Test-NetConnection -Port 3389` fallback for every host ICMP
missed — against the shared 15 s WinRM kill
(`remoteshell/mod.rs: TIMEOUT_SEC = 15`). Worst case per
50-IP batch at default `t=2`: **50 × (2 + ~3) ≈ 250 s vs
15 s** — the kill was certain whenever a batch had more than
~3 dead hosts. Lock's suggestion alone (10 s per-IP timeout)
makes the sequential design *worse*: 50 × (10 + 3) =
**650 s**. The per-IP timeout is not the lever; parallelism
is. Reproduced as arithmetic in Rust test
`sequential_ping_worst_case_is_the_reported_timeout` (the
fake WinRM answers instantly, so no end-to-end run can
reproduce a wall-clock timeout — same caveat the v0.0.33
harness notes for the command-line limit).

**New design (worst-case arithmetic in the code comments,
pinned by tests):**

- **Parallel runspace pool** (PowerShell 5.1, in-process —
  no per-IP `Start-Job` spawn): one runspace per IP, at most
  `ping_concurrency` (default 20 — the setting finally does
  something; it was clamped/stored in v0.0.33 but never
  reached the script) running at once. Each runspace: ICMP via
  `[System.Net.NetworkInformation.Ping]::Send(ip, t*1000)`,
  and only if ICMP misses, a TCP connect to 3389 hard-bounded
  by `Task.Wait(2000)`.
- **Distinct IPs**: one probe per IP, mapped back onto every
  record sharing it (`distinct_ping_ips`).
- **Batch 50 → 25** (command line ~4,700 chars, still well
  under 8,191).
- **Worst case per batch** = `ceil(B/pool) × (t + 2) + 12`
  overhead. Defaults: `ceil(25/20)=2 × (2+2) + 12 = 20 s`
  against a **computed 25 s** WinRM budget. Worst the UI
  allows (t=10, pool=1): 312 s → **315 s** budget. The
  timeout is computed from the settings, never a fixed number
  the arithmetic can outgrow. Pinned by
  `ping_worst_case_fits_its_winrm_budget` for every (t, pool)
  the UI allows.
- **Partial results / resume**: a killed batch no longer
  loses finished batches. Completed answers are saved
  per-site in memory (`PartialPing`), a `"partial"` run is
  recorded in history with `checked`/`batches_done`/
  `failed_batch`, and the job error names the batch, the
  counts, and the next step — e.g. *"Step 1 ping stopped at
  step 1 ping batch 1 of 1 (7 IPs) — 0 of 8 records were
  already checked and their results are saved (partial run
  …). Re-run step 1 to ping only the remaining 7 IPs…"*. The
  next run pings only the remainder and merges. Cancelling
  also saves the partial. Caveat, stated honestly in the
  message: the save is in-memory — a server restart loses it.

**Per-step timeout audit (every step, not just the ping).**
Lock asked for all of them to be judged, so here is the
table — timeout, what it bounds, whether it can exceed at
Lock's scale (~400 records, /24 scans), and the fix:

| Step / call | Timeout | What it bounds | Can it exceed? | Fix |
|---|---|---|---|---|
| Fetch DNS A / PTR / reservations / leases (each) | **60 s** (was 15) | Per-zone `Get-DnsServerResourceRecord` / per-scope `Get-DhcpServerv4*`; record count lives in the answer, not the script | No — ~400 records ≈ seconds | Raised 15→60 |
| Step 1 ping batch | **Computed 25–315 s** (was fixed 15) | `ceil(B/pool)×(t+2)+12` | No, by construction | Parallel runspaces + distinct IPs + 25/batch + computed budget |
| Step 2 /24 scan chunk | **30 s** (was 15) | Spawn 254 `Test-Connection -AsJob` + `Wait-Job 12 s` + `Receive-Job` ≈ 20 s worst | No (10 s slack); old 15 s did not cover it | Raised 15→30; scan errors now name the /24 + next step |
| Step 3 create (each) | 15 s, unchanged | One `Add-DhcpServerv4Reservation` per call | No — one cmdlet, one record; count only adds calls | None |
| Step 3 failover replication | **60 s** (was 15) | `Invoke-DhcpServerv4FailoverReplication`, all scopes, one call | Possibly — unbounded by design | Raised 15→60 |
| Steps 4–10 | — | Pure Rust over fetched data | No WinRM at all | None |
| Test-connection | 15 s, unchanged | One count query | No | None |
| RemoteShell execute / run-group / run-script, SSH/bash | 15 s, unchanged | One user-typed command | By design — documented cap | **Untouched**: cleaner timeouts go through new `run_winrm_with_timeout` / `run_winrm_many_with_timeout`; `run_winrm`/`run_winrm_many` still pass 15 s. The per-poll operation timeout now follows the command budget, so a long cleaner call isn't killed by a 15 s poll. |

**Evidence.** New `frontend/tests/cleaner-ping-timeout.test.mjs`
**19/19**: slow-dead fixture (100 A, 50 dead) step 1 done
100/100, batch 4 of 4, exactly the 50 even `10.0.3.x`
dead; step 2 done with 3 findings; ping-timeout fixture:
first run fails naming batch 1 of 1 (7 IPs) + "Re-run step
1 … remaining 7 IPs", a `partial` run recorded (checked 0,
batches 0/1), re-run finishes done 8/8 with exactly
10.0.1.12. Updated `cleaner-ping-chunked.test.mjs`
(8→16 batches of 25 only — the design genuinely changed its
expectations) **13/13**, incl. run-all 9 run_ids. Parent
smoke: slow-dead fetch DNS 200 (100 A), step 1 done
findings=50; big fixture fetch DNS 200 (400 A), step 1 done
findings=1 (10.0.1.12). New fixtures: `slow-dead` (100 A,
50 dead) + `ping-timeout` (first ping call fails once).
**Not verified:** the runspace-pool script has not run
against a real DC over WinRM yet — Lock should confirm step
1 completes on his real estate and the per-batch time is in
the expected ~seconds range; all timing proof so far is the
arithmetic + the computed budget.

### 3. Two Excel buttons — Phase 1 before starting, Phase 2 after running, in the page and in the floating navbar

**What Lock asked.** "you now added the 'Download Excel
backup (.xlsx)' before we run step 1! Cool! Lets make it
have 2 buttons: 1. Phase 1: Before Starting, Download Excel
backup (.xlsx). 2. Phase 2: After running, Download DNS/DHCP
Reccomendations (.xlsx). And lets make these buttons also
appear in the floating navbar you made of 'On this page:'.
Make phase 2 not clickable until at least 1 OR ALL of the
tests were ran. If the user runs only the step 1 2 4 for
example then clicks the phase2 excel it will only show those
reccomendations, if he clicks run-all it will show that
version."

**Design.** Both buttons exist in the page body (Fetch
section) **and** in the floating "On this page:" navbar,
wired to the same download functions so a nav download counts
exactly like a body one (step-3 Excel gate, Phase 2
downloaded-key).

- Body: `Phase 1: Before starting — Download Excel backup
  (.xlsx)` / `Phase 2: After running — Download DNS/DHCP
  Recommendations (.xlsx)`.
- Navbar: `Phase 1 · Excel backup` / `Phase 2 ·
  Recommendations` (inside the existing `nav.manage-nav`;
  scroll-spy only tracks `a[data-manage-nav]`, so the buttons
  are invisible to it).
- Phase 2 is **disabled** (not hidden, changed from v0.0.33)
  until ≥1 step has run, with the reason in its status line.
  Its status line names the covered steps (`Ready — Covers
  steps 1, 2, 4. …`), the body button carries
  `data-covers="1,2,4"`, and the nav button's `title` carries
  the same text. The file is built at request time from
  `pure::collect_suggestions` (latest run per step with
  findings / latest step-3 dry-run), so it reflects exactly
  the steps that ran in the current run.

**State machine** (`frontend/src/apps/dnsdhcp.ts`):

- Phase 1 highlight (unchanged v0.0.33 rule): pulses when
  both test connections passed + settings saved + baseline
  fetched + not yet downloaded; stops on download. The nav
  Phase 1 button mirrors the `.ddc-excel-attention` class
  (same amber pulse; static glow under reduced motion via
  the existing CSS).
- Phase 2 key: `phase2Key = "<covered steps>|<latest run id
  per covered step>"`; `phase2DownloadedKey` = key the
  downloaded file was built from (null = not downloaded this
  load). Phase 2 pulses (`★ New results — …` label + same
  attention class, body + nav) while `covered non-empty &&
  phase2Key !== phase2DownloadedKey` — so re-running a step
  re-arms the pulse even when the covered step list is
  unchanged, and downloading clears it. A reload re-pulses
  Phase 2 (file not downloaded this session). Both can pulse
  at once only in the edge case where steps ran but the backup
  was never downloaded — honest, since both are then pending.
- The step-3 confirm dialog's Excel gate is untouched and
  still works through the same `downloadExcel()` (sets
  `excelDownloaded`).

**Evidence.** New `frontend/tests/cleaner-excel-phases.test.mjs`
**43/43**: Phase 2 disabled body+nav before any run; Phase 1
pulses body+nav after tests+save+fetch and stops after a
download **via the nav button**; steps 1, 2, 4 only →
enabled, `Covers steps 1, 2, 4`, downloaded file has ONLY
those 4 sheets (Summary + 3 step sheets, 6 rows); re-running
step 1 from the UI re-pulses Phase 2 and the re-download
still has only steps 1, 2, 4 with the dead host; run-all +
step-3 dry-run → all 11 sheets, status covers all 10 steps;
reduced-motion phase: both highlights animate `none` with
non-none static glow + badge. Parent smoke: both buttons
present in body + navbar; steps 1/2/4 → suggestions file has
only Summary + Step 1 + Step 4 sheets. `cleaner-excel-highlight`
updated (post-download label is now the Phase 1 label)
**13/13**.

### 4. Phase 2 Excel — a real working list, coloured, Ctrl-F-able

**What Lock asked.** "The phase 2 excel should have nice
highlighting and coloring for various things that are
reccomended or diff. Make it easy to follow so a admin can
just open the dns gui or dhcp gui and go fromm top to bottom
and fix the broken data. Make sure the row for that has all
the information for the record so they can just ctrl f in
the excel and in the windows dns or windows dhcp gui."

**Workbook design** (`build_suggestions_xlsx`, documented in
the code comment; row values computed in `pure.rs`).
Summary first, then one sheet per step with findings.

- **Columns — Summary (13):** Step, Step name, Hostname, IP
  address, MAC address, Record type, Zone (DNS), Scope
  (DHCP), Current value, What is wrong, Suggested action,
  Value to create / fix, Reviewed. Per-step sheets: the same
  11 minus Step + Step name.
- **Full context per row:** `record_type` (which GUI to
  open), `current_value` (what the record says now),
  `fix_value` (exact value to type — step-3 stub MAC, step-9
  PTR target, step-2 IP — or the exact record to delete).
  Every row is Ctrl-F-findable on hostname/IP/MAC in Excel
  and in the Windows GUI; the Current-value/Fix-value cells
  repeat those identifiers.
- **Styling:** dark-blue bold headers (white on `0x2F5496`),
  frozen header row + autofilter on every sheet, alternating
  light-grey (`0xF2F2F2`) banding on odd data rows, column
  widths set. Action cell coloured by kind via
  `pure::suggestion_action_kind` (splits step 9 on the reason
  exactly like `suggested_action`, so colour and words agree):
  red `FFC7CE`/dark-red = delete, green `C6EFCE` = create,
  blue `BDD7EE` = fix, amber `FFEB9C` = review manually.
  Reviewed "yes" is bold green; "no" plain. Action colour
  wins over banding.
- Fail-closed 400 with no runs with findings is unchanged;
  Reviewed column still live from the persisted flag.
- Honest gap, documented: steps 5/6 findings carry no scope
  (the pure step functions don't know it), so Scope is empty
  there and the row is found by IP/MAC instead.

**Backend change (suggestions domain only):**
`pure.rs` `SuggestionRow` gained `record_type`,
`current_value`, `fix_value`; new fns
`suggestion_record_type`, `suggestion_action_kind`,
`suggestion_current_value`, `suggestion_fix_value` — all
derived from the finding's own fields, no new stored data.
New Rust test
`suggestion_rows_carry_full_record_context_and_fix_value`;
`mod.rs` suggestions test extended with fix-value/record-type
assertions.

**Evidence.** New
`frontend/tests/cleaner-suggestions-styled.test.mjs`
**42/42**: parses values **and** styles (fills via
`styles.xml` cellXfs→fills, freeze panes, autofilters,
widths). Asserts exact 13/11-column headers, freeze +
autofilter on all 11 sheets, header fill `FF2F5496`, banding
(row 2 plain, row 3 `FFF2F2F2`), action colours (step 4/10
red, step 3/5 green, step 1 amber, every action cell one of
the four fills), and spot-checks: stub
`host-b.example.local / 10.0.1.11 / AA-BB-CC-00-00-02 /
scope 10.0.1.0` with fix value containing the stub MAC;
stale `gone.example.local / 10.0.1.30 /
AA-BB-CC-00-00-09`; blank lease `(no hostname) / 10.0.1.41 /
AA-BB-CC-00-00-0B`; dead `host-c.example.local / 10.0.1.12 /
example.local`; orphan `ghost.example.local / 10.0.1.99 /
1.0.10.in-addr.arpa`. `cleaner-suggestions-excel.test.mjs`
updated (Phase 2 `hidden` → `disabled` semantics, new status
text, Summary column indexes updated) **40/40**. Parent
smoke: parsed the downloaded file — Summary header is the
13 columns, Step 4 row reads `gone.example.local /
10.0.1.30 / AA-BB-CC-00-00-09 / DHCP reservation / scope
10.0.1.0 / "Delete the DHCP reservation for 10.0.1.30
(gone.example.local → 10.0.1.30, MAC AA-BB-CC-00-00-09)" /
Reviewed no`.

### 5. Manage AD checkbox — it was the label's flex direction, not the checkbox

**What Lock reported.** The Manage page checkbox "Use the AD
service account from /admin/ad (default)" sits on another
line from its label, in two places.

**Root cause.** `.stack label { display:flex;
flex-direction:column }` (`panels.css:113`) stacked the
checkbox under its text. **Fix at the source:** `labeled()`
(`dnsdhcp.ts:1483`) now adds the existing `check` class
(`.stack label.check` row pattern, already used by Widgets)
when the control is a checkbox — one change fixes both AD
rows (Connect and Settings) plus the "Enable cleaner" box.
No CSS file touched.

**Evidence.** New
`frontend/tests/manage-ad-checkbox.test.mjs` **15/15**:
both rows measured in the real browser — label is
`flex/row`, box top within 2.9px of label top, box inside the
label row, label row 19.6px tall (single line), box visible
13×13, same label text in both places.

### 6. "VMware snapshot" → "take a backup" — everywhere

**What Lock reported.** The step-3 text says "TAKE A VMWARE
SNAPSHOT OF ALL DOMAIN CONTROLLERS FIRST", but his homelab
is not always VMware — also Proxmox and an old physical Dell
server.

**Fix.** New text: **"TAKE A BACKUP OF ALL DOMAIN
CONTROLLERS FIRST — a snapshot where your platform has one
(a VMware snapshot, a Proxmox snapshot, or a full backup on
a physical server). This edits the directory directly — there
is no undo without that backup/snapshot."** The safety
meaning is unchanged. Whole-tree sweep (backend + frontend +
notes, case-insensitive): the only remaining `vmware`
occurrence in shipped code is that one sentence, where
VMware is one named option among three; `grep -ri "vmware
snapshot of|take a vmware"` → **0 matches** (the old
assumption is gone). The two notes occurrences
(`notes/DNS-DHCP-CLEANER.md`, `notes/TODO.md`) were reworded
the same way. No other hypervisor-specific assumption was
found ("snapshot" elsewhere is platform-generic).

### 7. CopyPasta new note focuses the content field — an override of the v0.0.33 sweep, on purpose

**What Lock asked.** CopyPasta → new note → should autofocus
on `id="cp-new-content"`, so the user can type the note then
press Ctrl+Enter.

**Design decision.** This OVERRIDES the v0.0.33 autofocus
sweep for this one modal (which set CopyPasta New Item →
Title because `openNew` did `newTitle?.focus() ??
newContent?.focus()` and `focus()` returns `undefined`, so
`??` always ran the right side — that bug stays fixed, but
the DELIBERATE target for a new NOTE is now the content
field, not the title). Distinction, documented in the
autofocus table below: new NOTE → Contents; file RENAME →
Title; note EDIT → Contents.

**Evidence.** New
`frontend/tests/copypasta-new-note-focus.test.mjs` **5/5**
(focus Contents; type + Ctrl+Enter saves; edit note →
Contents; upload a file → rename focuses Title).
`autofocus-sweep.test.mjs` updated (CopyPasta row now
expects `#cp-new-content`).

### 8. Widgets page `n` — same pattern as Kanban `n`

Pressing `n` on the Widgets page opens the New Widget
section/modal and focuses its first field, ready to type.
New `initWidgetsPage` in `app.ts`, after the board `n`
handler. Capture-phase + `stopImmediatePropagation`,
Kanban pattern; guards: bare `n` only, not in a field, no
dialog open, no modifiers. Gated strictly on `pathname ===
"/widgets"` (home renders the same `#panel-widgets` panel,
where `n` must stay the board's). Clicks
`button[hx-get="/panels/widgets/new"]` so the form + Title
focus come free; if the form is already open, `n` just
focuses its Title (avoids discarding half-typed code).

**Evidence.** New `frontend/tests/widgets-n-shortcut.test.mjs`
**10/10** (`n` opens form + Title focused; second `n` after
blur keeps typed Title; typing `n` in search does nothing;
board `n` still opens composer; Kanban `n` still opens card
modal; `n` with workbench open does nothing). Widgets logic
lives in `app.ts` (there is no `widgets.ts`); ButtonBoard
logic is an inline script in
`backend/src/apps/buttonboard/mod.rs`.

### 9. Search / filter — Kanban, Widgets, CopyPasta (three designs, one rule: `/` is not stolen)

**What Lock asked.** Kanban needs a search filter to find a
card; Widgets needs something similar; CopyPasta's navbar
needs something similar but just a magnifying-glass or
filter icon. The message board already has a search-button
filter — use it as the pattern where it fits.

**Key decision, documented in code.** The global search box
`#q` exists on **every** page, so `/` is already the global
search everywhere. **None of the three new page searches
steals `/`**; all are click/Tab-reachable. Esc
clears/restores in each.

- **Kanban** (`frontend/src/apps/kanban.ts`): filter box
  `#kb-search` inserted as a sibling BEFORE `#kanban-board`
  (never inside it — `applyBoardHtml` rewrites board
  innerHTML; it re-applies the filter after every swap).
  Matches title + contents + tags, every word must match,
  substring, case-insensitive. Non-matching cards hide;
  empty columns hide; count reads "N of M cards" / "No cards
  match …". Enter scrolls to first match, adds
  `.ad4-search-hit` (2.5 s), clicks the card's editable body
  to open its edit modal (anonymous: scroll + highlight
  only). Harness **13/13**.
- **Widgets** (`frontend/src/app.ts`, `/widgets` only): box
  `#ad4-widget-search` on its own row under `.panel-head`
  (buttons never move). Filters rows in place by title + JS
  preview + owner text; count "N of M widgets". Enter scrolls
  + highlights first match + clicks its
  `[data-widget-launch]` (opens workbench). Re-applied after
  every `#widget-list` swap. No box on home. Harness
  **11/11**.
- **CopyPasta** (`frontend/src/apps/copypasta.ts`):
  magnifier button `#cp-search-btn` (Lucide search icon) in
  the subnav toggles row `#cp-search-wrap` (own full-width
  row, no button moves). Filters in place by title + visible
  preview + filename, composed with the All/Files/Notes kind
  filter. Enter scrolls to, selects, highlights first match.
  Esc clears, restores, closes row. Documented limit: full
  note body is NOT in the DOM (only a preview), so a word
  past the preview's cut cannot match. SSE resync already
  calls `applyFilter()`, so search survives live updates.
  Harness **9/9**.
- CSS for all three + autocomplete went into
  `frontend/src/styles/app.css` (inlined into every first
  response; `pages.css`/`kanban.css` load only on some
  pages).

### 10. Tag autocomplete everywhere — one shared helper, carefully

**What Lock asked.** RemoteShell's "filter by tags" should
autocomplete when clicked and as you type; then check other
pages and modals EVERYWHERE for tag filtering and add the
same autocomplete. "Do this CAREFULLY without breaking the
app as it is working VERY NICELY so far."

**Design.** ONE shared helper, reused everywhere — no
hand-rolled variant per page:
`window.Ad4TagAutocomplete = { attach, tags }` in
`frontend/src/app.ts`, options `TagAutocompleteOptions`
(exported): `getTags?`, `format` ("hash" writes `#tag`,
"bare" writes `tag`), `separator`, `single`, `onPick?`.
Behaviour everywhere: list on focus AND click (all known
tags when token empty, max 10, prefix matches first then
substring); ArrowDown/Up, Enter/Tab pick, Esc closes,
mousedown pick (click would lose to blur); picking replaces
only the token under the caret and dispatches `input` so
filters re-run; no match hides the list — free text still
allowed. Pool: DOM tags (`[data-rs-chip-tag]`,
`.kanban-tag`, `.chip`, embedded `#search-index` `g`
arrays) + cached `GET /api/search-index` (`g` arrays). Tags
stored bare in the pool.

**Sites wired (all harness-verified):** RemoteShell
`#rs-tag-filter` (filter, hash/space), `#rs-host-tags`,
`#rs-host-group-tags`, `#rs-cmd-tags` (hash/space) in
`remoteshell.ts`; Kanban card form `input[name="tags"]` in
`#modal-body` (bare, `", "`, pool = board's `.kanban-tag`)
in `kanban.ts`; Manage node form + My Bookmarks form
`input[name="tags"]` via `attachModalTagInputs` in `app.ts`
(node form hash/space; bookmark form bare/`, `, detected by
action containing `/bookmarks`); ButtonBoard Tag Editor
`#bb-tag-new` + `.bb-tag-row input` (bare, single) via
`initButtonBoardTagAutocomplete` in `app.ts`. Guard:
`attachModalTagInputs` returns early on `/kanban` — Kanban
owns its modal's Tags input, otherwise app.ts's
earlier-registered afterSwap listener would lock the wrong
format via the `dataset.ad4TagAc` guard.

**NOT sites (verified, no tag field exists):** Widgets
(tags hardcoded `vec![]`), CopyPasta (no tags on items),
board composer (no tags field), Links (display-only chips).
DNS/DHCP cleaner: zero tag references in `dnsdhcp.ts`/
`dnsdhcp/mod.rs` — nothing to do.

**Evidence.** New `frontend/tests/tag-autocomplete.test.mjs`
**28/28** (RS filter, RS host/group/cmd tags, Kanban tags,
Manage node tags, Bookmark tags, BB `#bb-tag-new`; per site:
appears on focus/click, narrows on typing, pick applies;
free-text no-match case). Regression: all existing node
harnesses + Playwright stay green (see Verification).

### 11. Links page — the sentence was rendered twice

**What Lock reported.** Logged in as admin, the /links page
shows the sentence, then the h1, then the sentence again.

**Root cause.** The banner was rendered in TWO places —
`backend/src/pages.rs:600` (`links_page`) AND
`backend/src/apps/links/mod.rs:128` (`render_panel`) — both
with the identical copy: "Links are not shown in the navbar
to visitors right now — only logged-in users see the link.
Change it from “Pages & sections” on /admin/tree."

**Fix.** Removed the banner div in `pages.rs` (comment at
~line 599 explains it); kept the identical copy inside
`render_panel` under the "Links" heading. Copy unchanged;
sentence now appears exactly once, after the h1. `vis` is
still used for the gate above, so no unused-variable issue.

**Evidence.** New `frontend/tests/links-banner-once.test.mjs`
**4/4** (sentence once, copy unchanged, after heading; home
has no Links panel — homepage flag is `false` in the seed).
Parent smoke: logged-in `/links` 200, the sentence occurs
exactly once.

### 12. My Bookmarks seed — the two defaults are gone

**What Lock asked.** The seeded My Bookmarks has admindash3
and cp/ in it; remove these defaults and leave My Bookmarks
empty by default.

**Root cause / where the seed lives.** There is no top-level
`my_bookmarks` key — the seed data lives in
`backend/seed/admindash4.json` under
`admin_bookmarks.bookmarks`. Both entries deleted
(`ad3-001` "Admindash3" url `/`, `ad3-002` "cp/" url
`http://cp/`); the section is now `{'bookmarks': []}`.
Existing installs keep their own bookmarks (seed only
applies on first boot). No schema change. Seed file now
24,766 bytes (was 25,298).

**Knock-on fixes (coordinator, at integration).** Three Rust
assertions pinned the old count of 2 and were updated to 0:
`backend/src/model.rs:3852`
(`seeded_value_is_the_migrated_fresh_install_seed`),
`backend/src/store.rs:1039` (`import_counts_from_seed` —
presence assertions for Admindash3/cp/ deleted),
`backend/src/admin.rs` (`reset_to_seed_restores_seed_sections_and_keeps_the_rest`).
Harness `mybookmarks-topnav.test.mjs` updated (seed 2 →
0, so 2 added makes 2 rows, not 4) **10/10**.

**Incident worth knowing.** During the build the seed file
was rewritten back to the 25,298-byte version twice by
parallel workers (one restoring it from the v0.0.33 zip
while the other was removing the defaults — the two workers
were working at cross purposes on the same file). The
coordinator re-verified the seed at packaging time: 24,766
bytes, `admin_bookmarks: {'bookmarks': []}`, and a fresh
boot shows an empty My Bookmarks. The zip's seed was
checked the same way.

**Evidence.** New
`frontend/tests/my-bookmarks-empty-seed.test.mjs` **5/5**
(seed file empty, no `ad3-001`/`ad3-002` anywhere in seed;
fresh boot sidebar lists nothing; adding a bookmark still
works). Parent smoke: fresh boot `admin_bookmarks:
{'bookmarks': []}`.

### 13. Administrative tree starts closed on login

**What Lock asked.** When logged in as admin, the
Administrative bookmarks tree in the navbar opens by
default — keep this drawer closed.

**Root cause.** The Administrative tree is server-rendered
`<details open>` in `backend/src/layout.rs` — not a JS
default. **Fix in two halves:** (a) app.ts
`initSidebarMemory`: on every load,
`details[data-tree-id="admin"]` is forced closed UNLESS
`localStorage.eu_sidebar_admin_choice === "1"`. The flag is
set only on a CLICK on the admin summary (not on the toggle
event, which also fires for the programmatic close — that
distinction is deliberate). The close fires a toggle event
that persists the closed state. This JS fix covers fresh and
returning browsers (stored open sets from before v0.0.34
still listed "admin" because it was open by default, not by
user choice). (b) Server half, by the coordinator: the
`open` attribute removed from the admin-tree `<details>` in
`layout.rs`. Bookmarks tree untouched — stays open by
default (v0.0.6 §10).

**Evidence.** New `frontend/tests/admin-tree-closed.test.mjs`
**7/7** (admin closed by default, children hidden, Bookmarks
still open; click expands; stays open on reload after user
opened it; stays closed on reload after user closed it).
`leftnav-persist.test.mjs` updated (it encoded the old
default in 3 checks) + a new check that a user-opened
Administrative tree stays open after reload **15 checks,
all passed**. Parent smoke: logged-in home HTML shows
`<details class="side-bookmarks admin-tree"
data-tree-id="admin">` (no `open`) while the bookmarks tree
still renders `open`.

### Autofocus table — updated (v0.0.33 table, one row changed)

| Modal | Focus target | Status in v0.0.34 |
|---|---|---|
| Widgets New widget / from template / edit | Title | CONFIRMED (v0.0.33 fix) |
| Kanban New card / Edit card / Edit column | Title | CONFIRMED (v0.0.33 fix) |
| Kanban Add column inline | none, deliberate | CONFIRMED |
| Board New post | Title if Author prefilled else Author | CONFIRMED (v0.0.33 fix) |
| Board Edit post | Title | CONFIRMED |
| **CopyPasta New Item (new NOTE)** | **Contents (`#cp-new-content`)** | **CHANGED in v0.0.34** — deliberate override, §7 |
| CopyPasta Edit note / rename file | Contents / Title | CONFIRMED, deliberate |
| RemoteShell Save command / Add host / Add group | Label / Name / Name | CONFIRMED |
| Manage node Add/Edit item | Title | CONFIRMED |
| Manage Add/Edit/Clone user | Username | CONFIRMED |
| My Bookmarks Add/Edit bookmark | Title | CONFIRMED |
| Tree Rename / Clone modal | Name | CONFIRMED |
| Manage tree Rename/Clone inline forms, Manage Add shortcut inline form | none, deliberate | CONFIRMED |
| ButtonBoard new item, Links new/edit | Title | CONFIRMED, via node form |
| Pages & sections | no modal exists | N/A |
| Login | Username | CONFIRMED, untouched |
| Confirm | Cancel | CONFIRMED, untouched |

Rule for new pages (`notes/WEBAPP-AS-A-PAGE.md`): a new
note is the exception that proves the rule — the first field
is the default, but when the modal's whole point is typing
free text (a note's body), focus the body. Tag autocomplete
(`window.Ad4TagAutocomplete`, §10) and the page-search
pattern (`#kb-search` / `#ad4-widget-search` /
`#cp-search-btn`, §9) are the shared pieces new pages
should reuse, not re-invent.

### Verification (parent, independent of the builders)

- **Cargo: 263 passed, 0 failed, 0 warnings** (48 lib +
  201 bin + 7 migrator bin + 7 migrator-compat; was 253).
  Full run re-done after the last edits (seed-assertion
  fixes + version bump + dead-CSS removal).
- **Frontend:** `npm install` + `npm run build` +
  `npm run typecheck` clean. Bundles: app.js 86,199 (was
  79,497); dnsdhcp.js 40,111 (was 38,800); editor.js 335,460
  (unchanged).
- **Node harnesses: 95 files, all pass.** Parallel loop
  91/95; the 4 failures (`browser-v008`,
  `buttonboard-modal`, `cleaner-fetch-nulls`,
  `manage-ad-checkbox`) all passed on sequential re-run —
  parallel-load flakes, not product bugs
  (`cleaner-fetch-nulls` then passed twice more in a row).
  New harnesses: favicon (41 checks, real Brave),
  cleaner-ping-timeout (19), cleaner-excel-phases (43),
  cleaner-suggestions-styled (42), manage-ad-checkbox (15),
  copypasta-new-note-focus (5), widgets-n-shortcut (10),
  kanban-search (13), widgets-search (11),
  copypasta-search (9), tag-autocomplete (28),
  links-banner-once (4), my-bookmarks-empty-seed (5),
  admin-tree-closed (7).
- **Playwright: 87 passed, 0 skipped, 0 failed** — 35 admin
  + 5 editor + 47 public (parent's own run, 2.2m).
- **Dev smoke** (PORT=9999, temp DATA_DIR, explicit `cargo
  build` first, RUST_LOG=debug, fake WinRM; 4 boots):
  multi-zone — `/favicon.png` 200 `image/png` 678 B,
  `/favicon.ico` 200 `image/x-icon` 32,038 B,
  apple-touch-icon 200 `image/png`, home links PNG with
  type/sizes, footer v0.0.34, live schema 22,
  `favicon_url: /static/favicon.png`, My Bookmarks empty,
  admin tree closed / bookmarks open, `/links` banner once,
  `/board /widgets /kanban /help /copypasta /buttonboard
  /admin/tree /api/search-index` all 200; fetch DNS 200
  (13 A 8/3/2, 11 PTR), fetch DHCP 200 (7/7), step 1 done
  findings=1, step 2 done findings=0, backup Excel 200
  (5 sheets), suggestions Excel 200 (Summary + Step 1 +
  Step 4), Phase 1/2 buttons in body + navbar, backup
  wording present; slow-dead — fetch DNS 200 (100 A),
  step 1 done findings=50; big — fetch DNS 200 (400 A),
  step 1 done findings=1. Home 154,797 logged in / 93,250
  anon.
- **Migrator** (built binary): seed v11 → v22 (all 11 steps
  listed, `.bak-` backup); current v22 → no-op ("already at
  schema v22", exit 0); newer v99 → exit 2 refusal;
  malformed → exit 1 + file untouched; unknown fields
  preserved (top-level + nested). Backup→restore
  round-trip byte-identical at v22 (sha256). Re-imported
  file (`import_eudashboard.py` with the canonical seed)
  boots at v22: kanban 3 cols / 4 cards with `contents`
  restored, 3 widgets, My Bookmarks empty.
- **Scripts & hygiene:** `check-icons.sh` OK (183
  referenced, 186 manifest); `download-assets.sh` exit 0;
  `docker-compose.yml` parses, `RUST_LOG: debug`.
  `import_admindash3.py` dry-run against the canonical
  source: 0 groups added, 7 merged; 0 entries added, 15
  updated, 1 unchanged; tags 6 (matches the doc).
  `import_eudashboard.py` canonical seed: tree 23,
  admin_bookmarks 0 (was 2 — the v0.0.34 seed change, doc
  updated), posts 1, widgets 2, kanban 3, users 4 (admin,
  editor, sas, bob), domain_users 1, tags 6, apps 8.
  Zip greps: **0 matches** for all seven forbidden live
  hostnames, and 0 for the IP from Lock's pasted v0.0.31
  log. Seed counts in the extracted zip: schema v11,
  16 keys, trees 23/23, admin_bookmarks 0, users
  admin/editor/sas, domain_users 1 (bob), posts 1, widgets
  3, apps 8, tags 6, kanban 3 cols/4 cards, copypasta 0,
  RemoteShell 2 groups/8 commands/0 jobs. "alice" appears
  only where v0.0.33 already had it (migration code/tests,
  legacy seed reference, `CORP\alice` doc examples, test
  fixtures — never as a live user).

### Not verified in a real browser

Tab favicon in Lock's real Brave profile (bypassed via the
new URL and simulated with a cached-ICO profile in the
harness — his aged profile itself is untestable here) +
Firefox (no Firefox in this VM; PNG + explicit `type` is
the most universally supported favicon form); live-AD
400-record ping chunking + the runspace-pool script against
his real DC over WinRM (fake-executor + arithmetic only);
suggestions and backup Excel opened in real Excel/LibreOffice;
amber glow/pulse and spinner ring felt by eye + whether his
OS has reduced motion on; a physically download-blocked
browser for the step-3 Excel gate; the tag autocomplete felt
by hand; the three searches felt by hand; real JP Mac
keyboard for ¥; master-off POST /admin/ad save path (code
inspection only); editor same-context re-login quirk; live
AD steps for the cleaner Step 0 flow; physical
mouse/keyboard kanban drags; popup-blocker behaviour;
physical `c`; editor at narrow widths; users-table staleness
after delete-from-edit-modal (known, left alone); plus the
standing list (flyout hover/pin, nav-toggle, responsive
breakpoints by eye, modal drag/resize, physical CopyPasta
keys + real-clipboard paste, RemoteShell clicks, WinRM on a
real Windows box, Docker build, nginx CNAMEs, AD login,
two-computer SSE, 25 s heartbeat, upload progress,
favourited star gold by eye, floating Save/Revert bar, card
header at ~320 px, widget alert popup on a real click).

## v0.0.33 — 2026-11-30

Built from the v0.0.32 tree. Nine items: the missing tab favicon;
run-all spinners that visibly animate; the ping "command line is
too long" at ~400 DNS records, plus a command-length audit of
every cleaner command; an Excel-download highlight and a second
suggestions Excel; the CopyPasta green glow 5s → 1s; the
RemoteShell "lsssh-key" spacing; board composer autofocus; an
autofocus sweep of every "New …" modal; and `n` on Kanban.
Schema **v21 (one new step — the stored favicon URL is
rewritten off the old default)**; seed ships v11 and migrates
on boot. **253 cargo tests pass** (was 244: 47 lib + 192 bin +
7 migrator bin + 7 migrator-compat). Node harnesses: **82
files, all pass** (was 73; 9 new, 1 renamed). Playwright:
**87 tests, all pass** (35 admin + 5 editor + 47 public;
0 skipped). Home page 156,804 bytes logged in / 91,851 anon
(was 156,813 / 91,860 — the shorter favicon URL); app.js
79,497 (was 79,161); dnsdhcp.js 38,800 (was 36,013);
editor.js 335,460 (unchanged).

### 1. Favicon — the tab icon was the wrong picture, not a missing file

**What Lock reported.** "the favicon.ico is missing... I ran
./scripts/download-assets.sh again just in case, but then
after restarting still dont see it. I do see a icon in the
navbar but not in the browser tab for the favicon."

**Root cause (reproduced first, on the unmodified tree).**
The favicon file was never missing and serving was never
broken — the bug was *which picture* the tab was told to
use. `GET /favicon.ico` → 200, `image/x-icon`, 8,095 bytes
(byte-identical to `frontend/dist/favicon.ico`);
`/static/favicon.ico` → 200; apple-touch-icon → 200
`image/png`, 2,294 bytes; `/static/icons/home.svg` → 200.
But the shell's `<link rel="icon">` pointed at
`/static/icons/home.svg`, because `default_favicon_url()` in
`backend/src/model.rs` returned that URL and the seed carries
no `favicon_url` key. The same URL is the navbar brand
`<img>` — which is why Lock saw the icon in the navbar but
not the tab: one URL, two very different jobs. The SVG is a
Lucide outline — thin `stroke="currentColor"` strokes on a
transparent background, no fill. In the page it inherits the
theme text colour and reads fine at 20 px; as a 16 px tab
icon it is a faint black house outline with nothing behind
it — near-invisible on a dark tab bar, and not the indigo
dashboard mark on any tab bar. Measured in headless Chromium
(draw the linked icon into a 16×16 canvas and count opaque
pixels): the SVG is **120/256 opaque**, the ICO is **252/256
opaque** — a solid indigo square that reads on any tab colour.

Why changing the default alone would NOT have fixed Lock's
install (the reason this needed a schema step): the store
persists the whole `SiteConfig` — serde defaults included —
whenever it writes the file, so a live file that started from
the key-less seed **already stores
`"favicon_url": "/static/icons/home.svg"` explicitly after
its first boot**. Proved, not assumed: a fresh boot into an
empty `DATA_DIR` on the unmodified tree wrote a live
`admindash4.json` containing that value (schema v20). A new
code default only reaches files that still lack the key.

Two red herrings, checked and cleared: `download-assets.sh`
never touched the favicon at all (it only fetches Lucide
icons and assembles the sprite), so re-running it "just in
case" could never help; and a stale comment on the
`/favicon.ico` route in `main.rs` said "the `<link>` in the
shell points at /static/favicon.ico" — it did not (the
comment is fixed; the route itself was already correct).

**Design decision.** Fix the data at its source, keep one
source of truth — do not hard-code the `<link>` in the shell
or split brand vs. tab icon:

1. **Code default → the ICO.** `default_favicon_url()` now
   returns `"/static/favicon.ico"`. This is also what "Reset
   default" in Manage already wrote, so the code default, the
   Reset button and the `<link>` now finally agree. The navbar
   brand keeps using the same URL (the v0.0.19 design: one
   image, favicon + brand). The ICO renders fine in the 20×20
   brand box — the harness asserts the brand still loads at
   20×20.
2. **Schema v20 → v21 migration** (`ad4_v20_to_v21` in
   `backend/src/schema.rs`, appended to `AD4_STEPS`; the
   standalone `admindash4-migrate` binary picks it up with no
   code change, because it reuses `AD4_STEPS`). The step
   rewrites a stored `site.favicon_url` of **exactly**
   `"/static/icons/home.svg"` — plus an empty string, which
   the save path already normalises to the ICO, so `""` was
   never a deliberate choice (a hand-edited `""` would render
   `<link rel="icon" href="">`, i.e. no icon at all) — to
   `"/static/favicon.ico"`. **Any other value is never
   touched:** a custom upload (`/uploads/favicons/…`) and any
   other deliberately picked built-in icon are the admin's
   choice. The step cannot tell a `home.svg` the admin picked
   on purpose from one the default baked in, so it rewrites
   the exact old-default string — and the Manage picker still
   offers `home.svg`, so anyone who wants the house outline
   back as their brand mark can re-pick it in one click. A
   file with no `site` section, or a `site` with no
   `favicon_url` key, is untouched (the new serde default
   covers it). Idempotent.
3. **No `type=` on the `<link>`.** The value can be an ICO,
   an SVG or an uploaded PNG; hard-coding
   `type="image/x-icon"` would be wrong for the other two.
   The browser sniffs it from the URL and the served
   content-type, which are both correct.
4. **`download-assets.sh` now covers the favicon too**
   (best-effort, never fails the script): if
   `frontend/static/favicon.ico` is missing or not a valid
   ICO (magic bytes `00 00 01 00`), and Python + Pillow are
   available, it runs `scripts/make-favicon.py` to regenerate
   it (and `apple-touch-icon.png` alongside it); if Pillow is
   missing it warns with the exact command to run. A
   regenerated file reaches `dist/` — and therefore
   `/favicon.ico` and `/static/favicon.ico` — on the next
   frontend build (`./dev.sh` rebuilds on every start). When
   the file is valid the new block does nothing.

**Evidence.** New harness `frontend/tests/favicon.test.mjs`
(22 checks, real headless Chromium): **pre-fix on the
unmodified tree: 12 passed, 10 failed** — every failure is
exactly the bug (stored `favicon_url` is home.svg, `<link>`
is that SVG, the linked icon is 383 bytes and decodes
120/256 opaque, schema v20, no `v20 -> v21` step in the boot
log); every serving check passed pre-fix, proving the routes
were never broken. **Post-fix: 22/22** — fresh install stores
`favicon_url: /static/favicon.ico` at schema v21; `<link>`
and brand both use it; linked icon decodes **252/256
opaque**; `/favicon.ico`, `/static/favicon.ico` and the
apple-touch-icon are all 200 with the right content-type and
byte-identical to `dist/`; a v20 file with the old default
migrates to v21 with the ICO (unknown fields survive); a v20
file with a custom upload keeps its upload; a v20 file with a
deliberately picked `star.svg` keeps it. Migrator binary by
hand: v20 `home.svg` dry-run prints `v20 -> v21` and writes
nothing; real run rewrites to the ICO with a `.bak-` backup;
seed v11 → v21 through all 10 steps (it adds **no**
`favicon_url` key — correct, the serde default supplies it).
`download-assets.sh` with the ICO deleted regenerated it
**byte-identical** (sha256 `551252f7…` before and after).
Integration note, applied by the coordinator: the schema bump
legitimately broke three `store.rs` bin tests whose test seed
is pinned to the previous current version — `SEED`
`"schema_version":20` → `21` (plus its comment) and the
restore assertion `20` → `21`; the migrator doc comment
"(v20 at the time of writing)" → v21.

**How Lock tests it.** Restart normally (`./dev.sh` — no
manual steps). The first boot migrates his live
`data/admindash4.json` v20 → v21 and rewrites the stored
favicon to the ICO; the log shows
`[migrate] schema v20 -> v21 (1 step(s) applied)`. Open the
dashboard in a **fresh browser profile**: the tab shows the
indigo dashboard icon — rounded square, two panels + amber
dot — the same mark as the navbar brand. **In his everyday
browser the tab may still show nothing (or the old outline)
on the first load after the upgrade.** That is not the fix
failing — browsers cache favicons aggressively, including a
cached "there is no icon here" answer from when the `<link>`
pointed at the SVG. Fix it by visiting
`http://<server>/favicon.ico` directly once in that browser
(the indigo icon on its own), then hard-refresh the
dashboard (`Ctrl+F5` / `Cmd+Shift+R`). If the tab still shows
nothing after that, check `data/admindash4.json`:
`site.favicon_url` should read `"/static/favicon.ico"` and
`schema_version` should be `21`. The navbar brand is
unchanged in layout — same 20×20 box, same place — it just
shows the indigo icon now instead of the house outline; the
Manage icon grid still offers "home" for anyone who wants it
back.

### 2. Animated run-all spinners — a ring, plus a progress bar

**What Lock reported.** "ran run-all, saw 'run in progress',
saw a spinner icon thingy but its not animating css rotate
or something."

**Root cause (reproduced first, on unmodified v0.0.32 code,
real headless Chromium).** Two causes, and the animation
itself was never missing from the code — `panels.css:542`
had `.ddc-spinner { animation: ddc-spin 1s linear
infinite; }` and the keyframes existed: (1) the old spinner
was the `⟳` character, which is nearly rotationally
symmetric — even when the animation ran, the rotation was
hard to see; (2) under `prefers-reduced-motion` it was
completely static (`animation: none` in the media query —
measured: `animation-name: none`, `transform: none`,
opacity constant `1`). With reduced motion OFF it DID rotate
(10/10 samples with distinct transforms). This is the third
feature that behaved differently for Lock because of reduced
motion (after the CopyPasta copy flash) — his machine very
likely has reduced motion on. The poll-recreation theory was
checked and ruled out: the spinner element is not re-created
per poll.

**Design decision.** The spinner is now a **CSS ring**
(`.ddc-spinner`: a 1 rem circle, `border: 2px solid
var(--border)` with a coloured top arc
`border-top-color: var(--accent)`, `animation: ddc-spin 0.9s
linear infinite`). A ring with one coloured arc is
unmistakably rotating; the page markup span is now empty
with `aria-hidden="true"` (the status text carries the
words). Under reduced motion the ring **pulses** instead
(`ddc-pulse` keyframes: opacity 1 → 0.25 → 1, 1.2 s, nothing
rotates) and the status text + progress bar carry the
progress in words. Same lesson as the copy glow: a spinner
that goes static under reduced motion reads as "stuck".
Run-all now has a **determinate progress bar + text**: bar =
finished batch steps / 9 plus the job progress/total
fraction inside steps 1–2; text `Batch step N of 9 running —
<progress_detail> · <pct>%`; `pollJob` gained an
`onProgress` callback that flips finished batch steps to
`done (run-all)` and hides their spinner as the batch goes;
final text `Run-all done — 9 of 9 batch steps finished.`
The bar stays visible with the final text until the next
run-all. No stuck spinners on failure/timeout: the v0.0.32
`finally` clearing is kept unchanged.

**Evidence.** New harness
`frontend/tests/cleaner-spinners-animated.test.mjs` **18/18
PASS** (3 consecutive runs): motion OFF — animation-name
`ddc-spin`, transforms changing over time; motion ON —
animation-name `ddc-pulse`, opacity observed changing
(0.998 → 0.25 → 0.69), transform always `none`. Pre-fix:
motion ON was `animation-name: none`, transform `none`,
opacity constant `1` — completely static, which IS Lock's
report. Two harness checks were changed during development
(neither a code bug): against the instant fake executor the
whole run-all finishes inside one 1 s poll interval, so the
mid-batch flip / mid-run bar-fill assertions are
unobservable there — replaced with run-history and
deterministic end-state checks; on a real DC (seconds per
step) the mid-batch behaviour is the normal case.

**How Lock tests it.** Run-all with reduced motion off:
every running step shows a visibly rotating ring and the bar
fills with "Batch step N of 9 running — … · N%". Turn
reduced motion on (OS setting): the rings pulse instead of
rotating and the bar + text still show progress. After the
batch, all spinners are gone and the bar reads "Run-all done
— 9 of 9 batch steps finished."

### 3. Ping "command line is too long" — chunked at 50, plus a command-length audit

**What Lock reported.** `ping fetch failed (exit 1): The
command line is too long.` His DNS has ~400 records.

**Root cause (measured, not assumed).** Step 1 is "Ping
every DNS A record". `ping_batch_script(ips, timeout_secs)`
built **ONE script carrying ALL IPs twice** — once in
`$ips=@(...)`, once in the `# AD4-PING` marker (`marker =
ips.join(",")`). A Python replica of the exact format
string, confirmed by a Rust test, gives for 400 IPs: script
**9,561 chars**; base64 `-EncodedCommand` WinRM actually
sends **25,496 chars** (25,560 counting the 64-char launcher
allowance). The Windows CreateProcess ceiling is 32,767
chars, but the WinRM path trips over the much shorter
**8,191-char** cmd.exe limit in practice — 25,496 is past it
three times over. The old step-1 batching was ~100 records
per call (a 100-IP script is 2,577 chars, ~6,936 base64) —
under the limit, but with little headroom.

**Design decision.** **Chunk size 50** (`PING_BATCH_SIZE`):
one WinRM call per 50-IP batch, results aggregated. A 50-IP
script is 1,475 chars, 3,936 base64 (3,997 with the launcher
allowance) — under the limit with room to spare. A 400-record
ping is 8 batches. 50 was chosen over 100 because 100 leaves
only ~15% headroom against 8,191 and hostnames/IPs can be
longer than the fixture's; 50 leaves ~51%. **Progress
shown:** the job carries a new `progress_detail` field set
per batch, e.g. `ping batch 3 of 8 · 150/400 records`, final
`ping batch 8 of 8 done · 400/400 records`; `pollJob` shows
it in the status line when present. **Errors name the
batch:** a failed batch's error is `step 1 ping batch 3 of 8
(50 IPs) failed: …` — never just "exit 1".
**Fail-closed length guard in `run_job`:** a batch script
over the limit is never sent; the job fails with a
plain-words error naming the batch. **New fake fixture
`big`:** 400 DNS A records across two /24s
(`host-big-000`…`host-big-399`), only 10.0.1.12 dead; DHCP
halves answer the default dataset (6 reservations / 6
leases).

**Per-step command-length audit (every command the cleaner
builds).** Measured as `encoded_command_len` — the base64
`-EncodedCommand` WinRM sends, including the 64-char
launcher allowance — against the **8,191**-char limit.
Pinned by the Rust test
`command_lengths_stay_under_the_limit` (and the disease
pinned by
`ping_400_records_unchunked_is_too_long_and_chunked_is_not`).

| Command | Script chars | Encoded chars (limit 8,191) | Grows with record count? | Verdict |
| --- | --- | --- | --- | --- |
| Export DNS A | 916 | 2,506 | No — fixed zone list; the record count lives in the ANSWER, never in the script | OK |
| Export PTR | 645 | 1,784 | No — fixed | OK |
| Export reservations | 632 | 1,749 | No — fixed | OK |
| Export leases | 655 | 1,810 | No — fixed | OK |
| Scan one /24 chunk (step 2) | 448 | 1,258 | No — one call per /24, capped at 256 chunks | OK |
| Test-connection DNS | 181 | 546 | No — fixed | OK |
| Test-connection DHCP | 191 | 573 | No — fixed | OK |
| Failover replication | 176 | 533 | No — once at the end, never per item | OK |
| Create one reservation (step 3, longest plausible values: 63-char hostname, 48-char description) | 477 | 1,336 | No — one call per item by design, never a batch | OK |
| Ping batch of 50 (chunked, v0.0.33) | 1,475 | 3,997 | Yes — chunked at 50 | OK |
| Ping batch of 100 (old size, for reference) | 2,577 | 6,936 | Yes — under, but ~15% headroom only | Superseded |
| Ping unchunked, 400 IPs (the disease) | 9,561 | 25,560 | Yes — the whole list in one script | **OVER — must stay over; the test asserts it** |

Only the ping grew with the record count. The fetch
exports, scan, test-connection and failover replication are
all fixed-size scripts; step 3 creates one reservation per
call by design.

**Evidence.** New harness
`frontend/tests/cleaner-ping-chunked.test.mjs` **12/12
PASS**: fetch DNS 400 A; step 1 done, `progress_detail` =
`ping batch 8 of 8 done · 400/400 records`, findings exactly
`[10.0.1.12]`; run-all done with 9 run ids. The pre-fix
failure is reproduced at script level in Rust (the fake
executor never enforced a command-line limit, so a pre-fix
end-to-end run would have passed while failing against a
real DC — the Rust test pins the disease instead).

**How Lock tests it.** With ~400 DNS records, run step 1:
it completes, the status line walks through "ping batch N
of 8 · …/400 records", and the only finding is the genuinely
dead host. Before this fix the same run failed with "The
command line is too long."

### 4. Excel download highlight + suggestions Excel

**4(a) Excel backup highlight.** After both test connections
pass, the settings are saved, and a baseline exists for both
halves, the **"Download Excel backup (.xlsx)"** button is the
next thing to do — it is the only copy of the current
DNS/DHCP records outside the DC, and step 3's gate wants it
in hand before the first write. So it gets a **pulsing amber
glow** (`.ddc-excel-attention`, `ddc-excel-pulse` keyframes:
box-shadow 2 px/6 px ↔ 4 px/18 px amber
`rgba(217,119,6,…)`, 1.6 s) + a **"★ Save this first"**
badge + the button label becomes `★ Save this first —
Download Excel backup (.xlsx)` while highlighted. Amber, not
the accent blue, so it reads as "do this first" in both
themes. The highlight **stops once the file has been
downloaded** (label restored). "Settings saved" is a real
flag: `settingsSaved` set in `saveConfig()` — a fetch saves
first, so a fetched baseline implies a save, but a page load
where only the tests passed does not highlight.
`refreshExcelHighlight()` is called from `refreshGates()`,
from test-connection success, and from `downloadExcel()`
success. **Reduced motion:** a static amber glow
(`animation: none`, `box-shadow: 0 0 0 3px
rgba(217,119,6,0.5)`) + the same badge/label — the emphasis
is in the words, not the movement. A CSS cascade bug found
and fixed on the way: the first version put the
reduced-motion override BEFORE the base rule; same
specificity, so source order made the base rule win. Fix:
the reduced-motion override now comes AFTER the base rule +
keyframes, with a comment explaining the ordering. Same
class of mistake as the v0.0.32 `[hidden]` trap.

**Evidence.** New harness
`frontend/tests/cleaner-excel-highlight.test.mjs` **13/13
PASS**: no highlight before tests/save/fetch; highlighted +
badge + label + pulse + non-none shadow after UI Test DNS +
Test DHCP + Save + Fetch DNS + Fetch DHCP; a real browser
download landed
`admindash4-dns-dhcp-cleaner-2026-11-30_13-42-16.xlsx` and
the highlight stopped with the label restored; motion ON:
highlighted + badge, `animation-name: none`, static shadow
`rgba(217, 119, 6, 0.5) 0px 0px 0px 3px`.

**How Lock tests it.** Test DNS + Test DHCP (both pass),
Save, Fetch DNS + Fetch DHCP: the Excel button pulses amber
with the "★ Save this first" badge. Download it: the pulse
stops and the label goes back. With reduced motion on, the
same badge appears with a static amber outline instead of a
pulse.

**4(b) Suggestions Excel.** A SECOND spreadsheet, separate
from the backup export. What Lock's PS1 actually prints: the
script has no single literal "END SUMMARY" table; what it
prints is one table per step plus the four-rule summary
comment at the bottom ("MAIN ()" — DNS-without-reservation
→ stub; DHCP-without-DNS → ping it, delete the reservation
if dead, ask a human if alive). The suggestions workbook
mirrors that shape honestly: per-step sheets + an aggregated
Summary. It is **not** presented as a literal copy of a PS1
end-table.

**Design decision.** `GET /dns-dhcp-cleaner/api/suggestions`
(same `api_gate` as fetch), built by
`build_suggestions_xlsx(rows, version)` with rust_xlsxwriter
(the same crate + pattern as the v0.0.32 backup export).
Sheets: **Summary first** (Step, Step name, Hostname, IP,
MAC, Zone, Scope, Reason, Suggested action, Reviewed — one
row per recommendation), then **one sheet per step that
produced findings** (Hostname, IP, MAC, Zone, Scope, Reason,
Suggested action, Reviewed). Rows come from
`pure::collect_suggestions(runs)`: the latest finished run
per step (runs are newest-first; the first run per step with
findings wins; status `done` only for steps 1, 2, 4–10).
Step 3 contributes the latest **dry-run's PLANNED
reservations** — an executed run's reservations already
exist, so they are not suggestions. **No schema change** —
derived at request time from data already stored (run records
+ baseline + findings). **Fail-closed:** no runs with
findings/planned → **400** `No suggestions yet — run the
steps first (Run all, or any single step), then download the
suggestions. Nothing was exported.` — never an empty
workbook. **Reviewed is a real column** (`yes`/`no`, from the
finding's persisted review flag via `POST
/api/runs/{id}/reviewed`; planned stubs are `no`), so the
spreadsheet IS the admin's working list, not a dead end.
**Suggested actions** (`pure::suggested_action(step,
detail)`), mapped to the PS1's rules:

| Step | Suggested action |
| --- | --- |
| 1 dead host | Review manually — delete the DNS A record if the host is really gone |
| 2 live device, no DNS | Create a DNS A record for this live device (or review manually) |
| 3 planned stub | Create the stub DHCP reservation |
| 4 stale reservation | Delete the DHCP reservation |
| 5 lease, no reservation | Create a DHCP reservation (or review manually) |
| 6 inactive reservation | Review manually — delete the reservation if the machine is gone (ignore it if the machine has a static IP) |
| 7 duplicate A | Delete the duplicate A record |
| 8 duplicate PTR | Delete the duplicate PTR record |
| 9 A–PTR mismatch | no PTR → Create the missing PTR record; single PTR → Fix the PTR record so it points at this host; multiple → Fix the PTR records — keep the one that matches the A record, delete the rest |
| 10 orphan PTR | Delete the orphan PTR record |

Steps 1 and 6 stay "review manually" on purpose: a dead host
may just be switched off, and an inactive reservation may be
a static-IP machine — never a blind delete.
**Button availability rule:** `#ddc-suggestions-download` in
the Fetch section, initially `hidden`, with a status line
stating the rule (`Appears after a run finishes with findings
— run a step (or Run all) first.` / `Ready — the latest runs
produced findings; download the working list.`).
`refreshSuggestionsButton()` checks `GET /api/runs` (any
`done` run with `finding_total > 0`, or a `dry-run` with
planned rows); called at boot and after every UI run
completes. A full run-all is **not** required — any single
step that produced findings is enough. Download via
`downloadSuggestions()` (same blob-anchor pattern as the
backup Excel; filename
`admindash4-cleaner-suggestions-<stamp>.xlsx`). Note: runs
made through the API directly (not the page's buttons) only
surface the button at the next boot/reload — the page
re-checks at boot and after UI runs.

**Evidence.** New harness
`frontend/tests/cleaner-suggestions-excel.test.mjs` **39/39
PASS**: full fixture run → 11 sheets (`Summary`, `Step 1
dead hosts`, `Step 2 live no DNS`, `Step 3 stub
reservations`, `Step 4 stale reservations`, `Step 5 leases
no reservation`, `Step 6 inactive reservations`, `Step 7
duplicate A records`, `Step 8 duplicate PTR records`, `Step 9
A-PTR mismatches`, `Step 10 orphan PTR records`), Summary 21
recommendation rows + header, the spot-checked
recommendations match the fixture (10.0.1.30 → Delete the
DHCP reservation; 10.0.1.11 → Create the stub DHCP
reservation; 10.0.1.41 → Create a DHCP reservation;
10.0.1.99 → Delete the orphan PTR record; 10.0.1.12 →
Review manually), every row starts Reviewed `no`, a
marked-reviewed finding re-downloads as `yes`, backup Excel
still 5 sheets. Two harness bugs found on the way, both
fixed in the harness (not the product): the button only
appears after a UI run or a boot re-check, so API-only runs
need a reload first (a second phase now proves the live
UI-run path with no reload); the xlsx parser was positional
and empty cells shifted columns — it is now column-aware via
the cell `r` attribute.

**How Lock tests it.** Run all steps (or any single step
with findings), then the "Download Suggestions (.xlsx)"
button appears in the Fetch section. Download it: Summary
first, one sheet per step with findings, each row with a
reason, a suggested action, and Reviewed `no`. Mark a
finding reviewed on the page and re-download: that row says
`yes`. The backup Excel still downloads with its 5 sheets.

### 5. CopyPasta green glow — 5 seconds → 1 second

**What Lock asked.** "The green glow is good, make it 1
second instead of 5."

**Fix — one duration, three places agreeing.**
`CP_COPY_FLASH_MS` 5000 → **1000**
(`frontend/src/apps/copypasta.ts`); the CSS animation
`cp-copy-flash 5s` → `1s`
(`frontend/src/styles/pages.css`); the reapply/expiry logic
reads the same constant, so a re-applied glow after a resync
still ends at the original 1s, never longer. Nothing else
changes: same green (`#22c55e` ring + halo + 24% tint), same
linear fade, same toast alongside, same reduced-motion
behaviour — the glow still shows at full static strength
under `prefers-reduced-motion: reduce` (the v0.0.32 fix is
untouched; no `matchMedia` early-return was re-added). The
2.5s accent tint is NOT reintroduced anywhere. (Reproduced
first: on unmodified v0.0.32 code the glow was present at
~2s and gone at ~5.6s — the 5s timing, working as
specified. Nothing else was wrong with it.)

**Evidence.** The v0.0.32 harness is renamed, not
duplicated: `frontend/tests/copypasta-copy-glow.test.mjs` →
`frontend/tests/copypasta-copy-glow-1s.test.mjs` (old file
deleted), timings updated to present at ~0.5s, gone after
~1.2s. **35 passed, 0 failed** — dark + light
UI-create-then-`c`, selected-card and copy-button paths,
toast alongside, reduced motion on and off (static green
glow, no animation), animation running when reduced motion
is off.

**How Lock tests it.** Create a note (New Item → type →
Save), press `c`: the note glows GREEN for 1 second, with
the toast. Same with a card clicked first, and with the copy
button.

### 6. RemoteShell "Commands & scripts" spacing

**What Lock reported.** Rows read like "lsssh-key ·
command" — the command name ran straight into the method
badge.

**Root cause (reproduced first).** Every seed command row
rendered concatenated: `hostnamebash · command`,
`lsssh-key · command`, `uptimessh-key · command`, … — all 8.
It is a Maud fact, not CSS: Maud emits NO whitespace
between sibling elements, and the row was written as
`strong { (c.label) } span.muted { (c.method) … }` with
nothing between them (`backend/src/apps/remoteshell/mod.rs`,
the Commands & scripts section). `remoteshell.ts` never
rebuilds these rows (it only appends job `<p>` lines, which
already carry their spaces), so the Rust template is the
only place the text is built.

**Fix — at the source, not a CSS margin.** A literal `" "`
text node between the `<strong>` and the `<span>` in the
template. A CSS margin was deliberately NOT used: it would
have moved every `.row` on the page. Whole-list audit, same
file, same disease: the Saved hosts rows had it too
("localhostlocalhost · bash") and the host-group rows had it
("My group(2 hosts)") — both fixed in the same pass.
Checked and clean: the saved-command picker options already
carry `" · "`, the preview line's `" (+N more lines)"`
already starts with a space, the tags / Host: / Group: lines
already separate. Raw HTML now reads
`<strong>ls</strong> <span class="muted">ssh-key ·
command</span>` and the page contains 0 occurrences of the
concatenated forms.

**Evidence.** New harness
`frontend/tests/remoteshell-commands-spacing.test.mjs`:
**23 passed, 0 failed** — every one of the 9 command rows (8
seed + 1 script row created through the API, since the seed
ships commands only), every host row, and the host-group row
(created through the API, since the seed ships no groups);
each asserted as exact text `"<name> <detail>"`, including
the reported row reading exactly `ls ssh-key · command` and
the script row reading `bash · script`.

**How Lock tests it.** Open `/remoteshell`, expand "Commands
& scripts": every row reads e.g. `ls ssh-key · command`,
`hostname powershell-winrm · command`. Same in "Saved hosts"
(`linux-svr01 linux-svr01 · ssh-key · operator`).

### 7. Message Board composer autofocus — prefilled Author → Title

**What Lock reported.** When the new-post composer opens and
the Author field is already populated (JS detected the
username, e.g. "admin"), focus should go to Title so the user
can keep typing; when Author is blank, focus stays on Author.

**Reproduced first.** Logged in as admin, Author prefilled
`admin`, the composer opened with focus on Author.

**Fix (one branch in `frontend/src/app.ts`
`focusComposer`, the composer-open path — no second focus
call racing it).** If Author is present, not readonly, and
blank → focus Author. Otherwise → focus Title. That covers
all three branches with one rule: prefilled Author → Title
(the name is already typed, nothing left to do there); blank
Author → Author (the name is mandatory and untyped); editing
a post → Title (Author is readonly, same reason).

**Evidence.** New harness
`frontend/tests/board-author-focus.test.mjs`: **6 passed, 0
failed** — logged-in new post → Title with Author `admin`;
blank-Author → Author; editing the seeded Welcome post
(Author readonly) → Title; logged out → no "+ New post"
button at all. Note on the blank branch: anonymous visitors
get no composer (the button only renders logged in and the
endpoint needs a login), so it is reached by clearing the
field and re-firing the exact `htmx:afterSwap` the open
fires — the same `focusComposer` code, not a copy of it.

**How Lock tests it.** Log in as admin, click "+ New post":
the cursor is in Title — type straight away. Log out: there
is no composer to open.

### 8. Autofocus sweep — every "New …" modal

**What Lock reported.** The Widgets "New widget" modal does
not autofocus on Title.

**Reproduced first.** "+ New widget" opened with focus
nowhere (`BODY`); the Kanban new-card modal opened focused
on a BUTTON; the Manage node "Add item" and user "Add user"
modals already focused Title / Username correctly.

**Root cause.** The shared `#modal` is shown by the
`htmx:afterSwap` handler (`showModal()` directly, never
through `app.ts` `openDialog`), so its forms never got
`openDialog`'s first-field focus rule. Chrome happened to
honour the `autofocus` attribute on insertion for some forms
(node Title, user Username) and not for others (kanban card
landed on a button) — the inconsistency was the bug, not any
one form.

**Fix — one shared rule, not per-modal patches.**
`frontend/src/app.ts` gains `focusDialogFirstField()`: the
`[autofocus]` field wins, else the first visible
`input/textarea/select` — the same rule `openDialog` uses —
called from the `#modal-body` afterSwap branch and from
`editNodeFromSearch` (which also shows `#modal` without
htmx). A `#widget-form` afterSwap branch focuses the inline
widget form's Title the same way (it is not a dialog, so
neither `openDialog` nor the `#modal` branch ever reached
it). Two `autofocus` attributes name the targets:
`backend/src/apps/kanban/mod.rs` (card + column Title) and
`backend/src/apps/widgets/mod.rs` (widget Title). The
attribute alone would not do it — it only fires on page
load, and these forms arrive by htmx — so the JS focus is
the fix and the attribute is the marker it reads.

**Found by the sweep — a real second bug.** CopyPasta's New
Item modal opened on the Contents textarea, not Title,
because `openNew` did `newTitle?.focus() ??
newContent?.focus()` — and `focus()` returns `undefined`,
so `??` ALWAYS ran the right side. Fixed in
`frontend/src/apps/copypasta.ts` with an explicit if/else
(Title if present, else Contents). No other `?? focus()`
pattern exists in the app.

**The full table (every "New …" modal checked).**

| Modal / form | Focus target | Result |
| --- | --- | --- |
| Widgets "+ New widget" (inline `#widget-form`) | Title | FIXED — was BODY |
| Widgets "New widget from template" | Title (prefilled) | FIXED — same form |
| Widgets edit (pencil) | Title | FIXED — same `form_markup` + same afterSwap branch (not separately harnessed) |
| Kanban New card (`#modal`) | Title | FIXED — was a button |
| Kanban Edit card (`#modal`) | Title | FIXED — same `card_form` + same branch (not separately harnessed) |
| Kanban Edit column (`#modal`) | Title | FIXED — harnessed |
| Kanban Add column (inline form, always visible) | — none, deliberate | CONFIRMED — focusing it on load would swallow the `n` shortcut (item 9) |
| Board New post (composer) | Title if Author prefilled, else Author | FIXED — item 7 |
| Board Edit post | Title (Author readonly) | CONFIRMED |
| CopyPasta New Item | Title | FIXED — was Contents (`??` bug above) |
| CopyPasta Edit note / rename file | Contents / Title | CONFIRMED, deliberate — editing continues the text; renaming starts at the name |
| RemoteShell "Save command" dialog | Label | CONFIRMED — was already right (`openRsDialog` honours `autofocus`); now pinned by a harness |
| RemoteShell "Add host" dialog | Name | CONFIRMED |
| RemoteShell "Add host group" dialog | Name | CONFIRMED |
| Manage node "Add item" / Edit item (`#modal`) | Title | CONFIRMED |
| Manage "Add user" / Edit / Clone (`#modal`) | Username | CONFIRMED |
| My Bookmarks "Add bookmark" / Edit (`#modal`) | Title | CONFIRMED — via the first-field fallback (no `autofocus` attr in `bookmarks.rs`) |
| Tree Rename modal (nav pencil, `#modal`) | Name | CONFIRMED |
| Tree Clone modal (`#modal`) | Name | CONFIRMED — no UI button opens the GET clone form (Manage has inline POST clone forms instead; pre-existing), so the harness opens it through a temporary hx-get button on the real htmx path |
| Manage tree Rename / Clone inline forms | — none, deliberate | CONFIRMED — always-visible forms; focusing one on load would swallow keyboard shortcuts |
| Manage "Add a shortcut" (inline form) | — none, deliberate | CONFIRMED — Key is the first field, but the form is always visible; focusing it on Manage load would swallow shortcuts |
| ButtonBoard new item | Title | CONFIRMED — no separate creation modal: tiles are tree nodes, added via Manage "Add item" or edited via the tile pencil (node form) |
| Links page new / edit | Title | CONFIRMED — Links edits go through the node form |
| Pages & sections | — no modal exists | N/A — Manage inline toggles, nothing to open |
| Login modal | Username | Pre-existing, untouched |
| Confirm modal | Cancel (safe default) | Pre-existing, untouched |

**Evidence.** New harness
`frontend/tests/autofocus-sweep.test.mjs`: **23 passed, 0
failed** — every row above that opens a modal, in turn, in
one logged-in session, plus the three deliberate no-focus
cases asserted as not-focused on load.

**How Lock tests it.** Open each "New …" thing and look at
where the cursor is: Title (or Label / Name / Username per
the table) everywhere, with nothing to click first. The two
inline forms (kanban add-column, Manage shortcut/tree forms)
are deliberately unfocused until clicked.

### 9. Kanban `n` shortcut

**What Lock asked.** Pressing `n` on the Kanban page creates
a new card in the FIRST column; if there are no columns at
all, it creates the first column (and then the card flow).

**Reproduced first.** On unmodified v0.0.32 code, `n` on
`/kanban` did nothing (no modal, no column).

**Fix (`frontend/src/apps/kanban.ts`, inside `initKanban` —
page-local, so it only ever runs on `/kanban`).** A
capture-phase `keydown` listener for bare lowercase `n` (no
modifiers), with the same guards as the other shortcuts:
never while typing in an `input` / `textarea` / `select` /
`[contenteditable]` (the Tiptap Contents editor is
contenteditable, so typing `n` in a card never opens a
second modal), never while any `<dialog>` is open, and
`stopImmediatePropagation()` so the board page's bare-`n`
handler (new post, `app.ts`) never sees the key here —
page-local wins on its own page, per the v0.0.8 precedence
rule. With columns it clicks the first column's "+ Add
card" button — the existing htmx flow, so the modal and its
Title focus (item 8) come for free.

**Design decision — the zero-column behaviour.** `n` with
no columns creates a first column titled **"To do"** (the
seed's first column name), toasts "Created your first column
“To do” — now add your first card.", and opens the new-card
modal for it. The alternative — create the column and tell
the user to press `n` again — was rejected: it wastes a
keypress and leaves the user wondering why nothing opened.
`n` means "new card", so the user gets a card modal.
Anonymous (no add-column form renders when logged out): a
toast says "Log in to add a card." instead of POSTing into a
401.

**Evidence.** New harness
`frontend/tests/kanban-n-shortcut.test.mjs`: **21 passed, 0
failed** — `n` with columns opens "New card" for the first
column with Title focused; typing `n` in the card editor
types the letter (no second modal, no new column); `n` with
a modal open does nothing; zero columns → exactly one "To
do" column is created, the modal opens for it, and the toast
names it; board `n` still opens the new-post composer (Title
focused); anonymous `n` on kanban opens nothing and creates
nothing.

**How Lock tests it.** On `/kanban`, press `n`: the New card
modal opens for the first column. Delete all columns, press
`n`: one "To do" column appears and the New card modal opens
for it. Type `n` inside a card's Contents: it just types `n`.

### Verification (coordinator, independently re-run)

- **Cargo: 253 passed, 0 failed, 0 warnings** — 47 lib +
  192 bin + 7 migrator bin + 7 migrator-compat integration
  (was 244). Full `cargo test` re-run by the coordinator
  after integration.
- **Frontend:** `npm install` + `npm run build` +
  `npm run typecheck` clean. Bundles: app.js 79,497 (was
  79,161); dnsdhcp.js 38,800 (was 36,013); editor.js 335,460
  (unchanged).
- **Node harnesses: 82 files, all pass** (was 73; 9 new:
  favicon 22, cleaner-spinners-animated 18,
  cleaner-ping-chunked 12, cleaner-excel-highlight 13,
  cleaner-suggestions-excel 39, remoteshell-commands-spacing
  23, board-author-focus 6, autofocus-sweep 23,
  kanban-n-shortcut 21; 1 renamed: copypasta-copy-glow-1s
  35). Two integration fixes by the coordinator:
  `cleaner-recursive-fetch` expected schema 20 / app 0.0.31
  (now 21 / 0.0.33), and the `cleaner-fetch-nulls` "UI Fetch
  DHCP shows the counts" wait race (the wait resolved
  instantly on the stale "8 reservations" text already on
  the page — it now waits for a fresh "Fetched" line with a
  new timestamp). The full harness loop came back 81/82 on
  the first pass; the one failure was `single-json.test.mjs`
  asserting "schema is v20 after boot" — a hardcoded
  expectation from v0.0.32, not a product bug — updated to
  v21 (assertion + two comments), re-run green, loop 82/82.
- **Playwright: 87 passed, 0 skipped, 0 failed** — 35 admin
  + 5 editor + 47 public (coordinator's own run).
- **Smoke (coordinator, PORT=9999, temp DATA_DIR, explicit
  `cargo build` first, RUST_LOG=debug, fake WinRM +
  multi-zone fixture):** `/` 200 (91,851 anon / 156,804
  logged in); `/board`, `/widgets`, `/kanban`, `/help`,
  `/copypasta`, `/buttonboard`, `/api/search-index` 200;
  `/dns-dhcp-cleaner` 200 logged in with all four gates on
  (303 anon / master-off); fetch DNS 200 (13 A, 11 PTR,
  per-zone 8/3/2 and 9/2, missing ghost.local + warning);
  fetch DHCP 200 (7 res, 7 leases, 6+1 per scope); step 1
  ping on the `big` fixture (400 A) → 200, 8 batches of 50,
  findings exactly `[10.0.1.12]`; backup Excel → 200, 5
  sheets; suggestions Excel → 200, 11 sheets (Summary + one
  per step); `/favicon.ico` → 200 `image/x-icon`, 8,095 B;
  `/static/apple-touch-icon.png` → 200 `image/png`; step-3
  dry-run still gated; backup→restore round-trip
  byte-identical at v21.
- **Migrator (built binary):** seed v11 → v21 through all 10
  steps with `.bak-` taken; v20 → v21 (favicon rewrite);
  current v21 → no-op, byte-identical, backup still taken;
  malformed → exit 1, input untouched; newer v99 → exit 2,
  refusal; unknown fields (top-level + `site` + tree-node) →
  all survive at v21.
- Scripts: `check-icons.sh` OK (183 referenced, 186
  manifest, 186 symbols); `download-assets.sh` OK (186
  downloaded, 0 failed; favicon regenerated byte-identical
  when deleted); compose parses OK with `RUST_LOG: debug`.
- Imports: `import_admindash3.py --dry-run` (7 groups
  merged, 15 updated + 1 unchanged, tags 6);
  `import_eudashboard.py` (tree 23 nodes, posts 1, kanban 3
  cols, users 4, tags 6, apps 8).
- Zip hygiene: 0 matches for all seven forbidden hostnames +
  0 for the IP from Lock's pasted v0.0.31 log (never printed
  literally in the tree); "alice" only in migration code and
  tests, the pre-existing legacy seed reference, and the
  `CORP\alice` doc example / test fixtures — never as a live
  user (store.rs has a test asserting alice is gone from the
  seed users).

### Not verified in a real browser

The icon seen by eye in a real tab bar (light/dark themes)
— headless proxy is the 252/256-opaque decode; Lock's
fresh-profile check is the real confirmation, and the
hard-refresh / visit-`/favicon.ico`-once step in his
everyday browser. Live-AD fetch against Lock's real
DNS/DHCP servers, incl. the 400-record ping chunking
(fake-executor + Rust measurements only). The suggestions
and backup Excel files opened in real Excel/LibreOffice
(parsed as zip + read by hand here). The amber glow/pulse
and spinner ring felt by eye, and whether his OS has
reduced motion on (emulated in headless Chromium). A
physically download-blocked browser for the step-3 Excel
gate. The 1s glow felt by eye on his real screen. Real JP
Mac keyboard for the ¥ tests. Master-off POST /admin/ad save
path (code inspection only). Editor same-context re-login
quirk (reproduced twice, works in a fresh context, cause
unknown). Physical mouse/keyboard kanban drags. Popup-blocker
behaviour in a real user browser. Physical keyboard `c`/`n`.
Editor at narrow widths. Users-table staleness after
delete-from-edit-modal (known, left alone — follow-up
ticket). Plus the standing list (two-computer SSE +
reconnect, 25s heartbeat, upload progress and Ctrl+Enter by
hand, favourited star gold by eye in both themes, floating
Save/Revert bar by hand, flyout hover/pin with a real mouse,
nav-toggle clicks, card header at ~320px, widget alert popup
on a real click, RemoteShell wizard and dialogs by hand,
flyout delay felt by hand, modal drag with a real pointer,
physical CopyPasta keys + real-clipboard paste, WinRM on a
real Windows box, Docker build, nginx CNAMEs, AD login).

## v0.0.32 — 2026-11-30

Built from the v0.0.31 tree. Five items: the CopyPasta copy
glow, still invisible on Lock's third report; the cleaner Fetch
DNS returning 0 A records while PTR found 171; step spinners;
an Excel backup of the results; and the exercises, 52 → 150,
organised by level. Schema **v20 (one new step — the baseline
now stores the fetched cleaner records)**; seed ships v11 and
migrates on boot. **244 cargo tests pass** (was 236: 46 lib +
184 bin + 7 migrator bin + 7 migrator-compat). Node harnesses:
**73 files, all pass** (was 72; 3 new, 2 deleted). Playwright:
**87 tests, all pass** (35 admin + 5 editor + 47 public;
0 skipped). Home page 156,813 bytes logged in / 91,860 anon
(unchanged); app.js 79,161 (unchanged); dnsdhcp.js 36,013 (was
31,366); editor.js 335,460 (unchanged).

### 1. CopyPasta `c` copy glow — green, 5 seconds, and it shows even with reduced motion on

**What Lock reported.** Third report of the same symptom:
"I created a copypasta note, then pressed c, and i see a
toast, but the note that i just created i expected it to
have a green glow for 5 seconds or something so i can tell
which one was copied into my copybuffer." This time with an
explicit spec: GREEN glow, 5 SECONDS. That overrides the
v0.0.30 / v0.0.31 design reasoning recorded in the code
comments (green "read as an error state", "green on gold
fought the favourite card") — implement what he asks now.

**Root cause (reproduced first, on unmodified v0.0.31, real
headless Chromium).** Lock's exact flow was reproduced
through the UI: seed one older note, click New Item, type
title + content, Save (which POSTs and
`location.reload()`s), then press `c` with nothing
selected. The targeting was CORRECT, the visibility was not:

- Targeting: after the reload the just-created note renders
  first, nothing is `selected`, and `c` resolves via
  `resolveCopyTarget` to the most recent text note — the
  flash class landed on the just-created card, and the toast
  said "Most recent text card copied to clipboard". No SSE
  resync swapped the node (the probed node was the same
  object before and after the copy).
- Reduced motion: OFF in the headless environment — but the
  code path is the smoking gun for Lock's exact symptom.
  Under `prefers-reduced-motion: reduce`, `flashCopyCard`
  AND `reapplyCopyFlash` both returned early and added NO
  class at all: toast-only, literally what Lock described.
  Verified in the repro (emulated reduce → zero flashed
  cards, toast still shown). Whether or not Lock's OS has
  reduced motion on, this was the one path in the code that
  produces exactly "I see a toast but no glow".
- Even without reduced motion the signal was too weak in
  practice. It WAS measurable: background distance from an
  unflashed card ~77 RGB units @150ms, ~45 @~1s, ~9 @~2s,
  gone @~3s (2.5s timeout). But a blue accent tint reads as
  a selection highlight, not as "copied" — and by ~2s it has
  faded to ~9 units, i.e. by the time Lock looks away from
  the toast and at the card, the flash is effectively gone.

So the v0.0.31 fix was honest ("the mechanism worked, the
tint was too faint") but incomplete — it measured the tint
and never questioned the colour, the duration, or the
reduced-motion skip.

**Fix (Lock's spec).** `CP_COPY_FLASH_MS` 2500 → **5000**;
GREEN glow, fixed `#22c55e` (a real green in every theme —
`var(--good)` is lime/teal/olive in some themes): an outer
**box-shadow** ring (tight 2px ring + soft 22px halo) plus a
gentle 24% green tint, fading LINEARLY over the 5s, toast
still alongside. Outer box-shadow on purpose: it never
touches the card's border or tint, never fights the gold
favourite border, and never touches the selected card's
accent outline (the v0.0.31 outline ring is gone).
Reduced motion: the glow MUST still show. The glow lives
on the class's static styles and the animation only fades
colours (nothing moves, nothing slides or shakes), so under
`prefers-reduced-motion: reduce` the CSS sets
`animation: none` and the static green glow shows at full
strength until the JS timer removes the class at 5s. The
`matchMedia` early returns in `flashCopyCard` and
`reapplyCopyFlash` are deleted, with a comment saying not to
re-add them. Favourite cards: their 3px inset gold bar is
itself a box-shadow, so a combined
`.cp-item.favorite-card.cp-copy-flash` rule (higher
specificity, both themes) keeps bar + glow together on the
static (reduced-motion) path; while the glow ANIMATION runs,
the keyframes override box-shadow, so the inset bar is
covered for the 5s (the gold border, gold star and FAVORITE
line stay) — stated plainly rather than hidden.

**Evidence.** New harness
`frontend/tests/copypasta-copy-glow.test.mjs` asserts the
computed GREEN box-shadow/tint, not just the class, for
Lock's exact UI-create-then-`c` flow in both themes,
selected-card and copy-button paths, toast alongside, still
present at ~2s, gone after 5s, reduced motion on and off.
Pre-fix on unmodified v0.0.31: **18 passed, 17 failed** —
every green-glow assertion failed (box-shadow `none`, blue
background, reduced-motion added no class at all). Post-fix:
**35 passed, 0 failed.** The two old harnesses
(`copypasta-copy-flash-visible`, `copypasta-copy-flash`)
were deleted — their 2.5s accent expectations no longer
match the spec, and their coverage is folded into the new
one, so no stale failing harness remains. Neighbours:
`copypasta-keys` 38/38, `copypasta-sse` 37/37.

**How to test (by hand, Lock).** Create a note (New Item →
type → Save), then press `c` with nothing selected: the
note you just created glows GREEN — ring + halo + green
tint — for 5 seconds, with the toast alongside. Same again
with a card clicked first (the SELECTED card glows), and
with a card's copy button. Favourite a card, then copy it:
green glow on the gold card. If your OS has "reduce motion"
on: the glow still shows (static, full-strength green for
5s) — that setting used to give you toast-only, which was
very likely a large part of this bug. Report back whether
your machine has reduced motion on.

### 2. Cleaner Fetch DNS — recursive: every forward zone, per-zone counts, missing zones named

**What Lock reported.** "Fetched ✓ — 0 A records, 171 PTR
records" and "Fetched ✓ — 114 reservations, 152 leases".
Isn't it supposed to recursively fetch everything in DNS
including reverse scopes or multiple DNS domain names, just
like the PowerShell script?

**Root cause (verified in the code, not assumed).** The A
export queried ONLY the site's two configured zones
(`$zones=@({zone1},{zone2})` in
`export_dns_a_script`), while the PTR export already
enumerated ALL reverse zones via `Get-DnsServerZone`. The
seed ships zone1 == zone2 == `example.local`, so the A
export queried one zone twice and any other forward zone on
the server was invisible — a forward zone whose name does
not match zone1/zone2 exactly returned nothing at all,
while PTR found every reverse zone. That asymmetry IS the
0-A shape. (The PS1's own `get_dns` also used only
Zone1+Zone2 — but its duplicate-search steps,
`search_dns_fwd_duplicates` (PS1 lines ~189-207) and
`search_dns_ptr_duplicates` (~210+), enumerated ALL forward
/ reverse zones via `get-dnsserverzone | Where-Object
{$_.isreverselookupzone -eq $false / $true}` — which is the
behaviour Lock was asking for.)

**Fix.** The A export now enumerates every forward zone
(`Get-DnsServerZone -ComputerName … | Where-Object { -not
$_.IsReverseLookupZone }`, then
`Get-DnsServerResourceRecord -RRType A` per zone, same `@` /
`ForestDnsZones` / `DomainDnsZones` filter as before) and
answers `{"ok":true,"records":[…],"zones":[…],
"missing_zones":[…]}` — `zones` is every forward zone
found, `missing_zones` is every configured zone1/zone2 name
that does not exist on the server (deduped, so zone1==zone2
reports once). PTR keeps enumerating all reverse zones and
now also answers its `zones`. The fetch response carries
`dns_a_by_zone` / `ptr_by_zone` /
`reservations_by_scope` / `leases_by_scope` plus
`dns_zones` / `reverse_zones` / `missing_zones` and a
plain-words `warning`. Exact-duplicate A records (same
hostname + IP + zone) are deduped in Rust after the parse
(`pure::dedup_a`), so a zone listed twice can never
double-count. Leases gained a `scope` field — the export
emits it (`$s=$_.ScopeId.ToString()` per scope) — so
per-scope lease counts and the Excel sheet can show leases
per scope (before this a lease had no scope at all).

**Per-zone counts, everywhere.** The status line next to
each Fetch button shows totals AND the per-zone breakdown —
"13 A records (example.local: 8, other.local: 3,
branch.local: 2)" — server-rendered from the stored
baseline on first load (`baseline_line`) and live-updated
by the page after a fetch, so a reload shows the same text.
Keeping the total as well as the breakdown was deliberate:
the first version showed ONLY the breakdown, and the older
harnesses asserting "8 A records" / "6 reservations"
failed — the total is the text the page always showed, the
breakdown is what stops a 0 hiding inside it.

**Missing zones, in plain words.** If a configured
zone1/zone2 name does NOT exist on the server, the fetch
says so in all three places (API `warning`, status line,
Excel Summary): "configured zone ghost.local was not found
on the server — fetched the 3 zones that do exist:
example.local, other.local, branch.local" — instead of
silently returning 0.

**Design decision — zone1/zone2 stay "primary".** The
configured zones are still what steps that need a zone to
WRITE to use (step 3 plans reservations against the site
config); the fetch just no longer pretends they are the
only zones that exist. Nothing in the step logic keys on
zone1/zone2 for READS anymore — the reads enumerate.

**Step audit.** Every step reads `fetch_dns_dhcp` (one
fetch, then the pure comparison), so widening the export
scripts widened all of them at once. Audit result: **no
step had its own zone filter left to widen** — verified one
by one, not assumed. Step 1 pings every A record
(`fetched.a`, all zones); step 2 compares live IPs against
every A record; step 3 plans from every A record (dry-run
+ execute use the same fetch); steps 4 / 7 / 9 compare
against every A record, steps 8 / 10 against every PTR,
steps 5 / 6 against every lease; the pre-change snapshot
(step 3 execute) uses the same fetch, so it snapshots the
full set too. Proof is the multi-zone fixture counts: step
4 = 1, step 5 = 5, step 6 = 1, step 7 = 1, step 8 = 2,
step 9 = 8 (default 5 + the PTR-less A records in
other.local and branch.local), step 10 = 1, step-3
dry-run = 6.

**Schema v19 → v20.** The old `DnsDhcpBaseline` stored
only counts (`dns_a`, `ptr`, `reservations`, `leases`) —
that cannot carry per-zone counts or the rows an Excel
export needs. The baseline now stores the fetched records
(`dns_a_records`, `ptr_records`, `reservation_records`,
`lease_records`) plus `dns_zones`, `reverse_zones`,
`missing_zones`. The count fields are still written for
backward compat, and per-zone/per-scope counts are derived
from the stored vecs at display time
(`DnsDhcpBaseline::dns_a_by_zone()` etc. in `model.rs`).
The four record structs moved from `pure.rs` to
`model.rs` (the baseline lives there, and the library crate
only exposes `model` + `schema`); the null tolerance moved
with them (`model::null_to_empty`, every String field) —
the v0.0.31 behaviour is unchanged. `pure.rs` re-exports
the structs, so every existing `pure::{DnsA, …}` use keeps
working. Migration `ad4_v19_to_v20` adds the seven empty
keys to an existing `dns_dhcp.baseline` and NEVER rewrites
the counts; a file with no `dns_dhcp` section is left
alone; a baseline that already carries records is never
wiped. Idempotent. The migrator needed no code change (it
reuses `AD4_STEPS`); its doc comment's version number was
bumped v19 → v20. The backwards-compatibility guarantee
(v0.0.30) holds: unknown fields are preserved (tested).

**Evidence.** New multi-zone fake-WinRM fixture
(`AD4_CLEANER_FAKE_FIXTURE=multi-zone`): three forward
zones under different domain names (example.local: 8 A;
other.local: 3; branch.local: 2), two reverse zones (9 +
2 PTR), reservations 6+1 and leases 6+1 across two scopes,
plus the null-hostname lease carried over from the v0.0.31
nulls fixture (10.0.1.41, `"hostname": null` — still
parses, counts and flows). The missing configured zone is
set by the harness via the config save (zone2 =
`ghost.local`). Dev-server smoke with curl: fetch DNS →
200, **13 A (8/3/2), 11 PTR (9/2)**,
`missing_zones ["ghost.local"]`, warning "configured zone
ghost.local was not found on the server — fetched the 3
zones that do exist: example.local, other.local,
branch.local"; fetch DHCP → 200, **7 reservations / 7
leases (6+1 per scope)**. Harness
`cleaner-recursive-fetch.test.mjs` **54 checks, all
pass**. The v0.0.31 nulls fixture still passes (53
checks).

### 3. Step spinners

Running steps show a spinner ON THE STEP ROW ITSELF (a
`.ddc-spinner` span next to the status line in each step's
actions row, `⟳` rotating via CSS in `panels.css`), not
only in a status line. "Run all" spins EVERY step it is
about to run (1, 2, 4–10) from the start; a single-step run
spins only that step; the step-3 dry-run spins step 3. The
spinner is replaced by the result state (✓/✗ + counts)
when the step completes, and every exit path — success,
failure, cancel, poll timeout (10 min in `pollJob`),
request timeout (120 s `AbortSignal.timeout` in `api()`) —
clears it in a `finally`, so a spinner can never stick.
One CSS trap on the way: a class-only `#spin` rule once
overrode `hidden` and the spinner never hid — the
`[hidden]` rule is specific enough now, and the spinner
stops animating under `prefers-reduced-motion`. Harness
`cleaner-spinners.test.mjs`: **18 checks, all pass**
(single step spins only itself, run-all spins all nine,
dry-run, and a failing step — the `bad-type` fixture —
whose spinner clears and whose error shows).

### 4. Excel backup of the results

`GET /dns-dhcp-cleaner/api/excel` (any logged-in user who
may fetch; same `api_gate` as the fetch) downloads the
CURRENT stored baseline as a real `.xlsx` using the
already-present rust_xlsxwriter 0.79, copying the board
export's pattern (`Workbook::new`, one worksheet per sheet,
bold header row, freeze panes, `save_to_buffer`,
spreadsheet content-type + attachment disposition). Five
sheets: **DNS A records** (Hostname, IP, Zone), **DNS PTR
records** (IP, Target, Zone), **DHCP reservations** (IP,
Hostname, MAC, Scope, Description), **DHCP leases** (IP,
Hostname, MAC, State, Scope), **Summary** (fetch
timestamps, counts per zone/scope, server names, app
version, schema version, missing zones). Rows are the
stored baseline records verbatim, in fetch order. The app
version in the Summary is the Cargo package version
(`env!("CARGO_PKG_VERSION")`) — NOT `st.cfg.version`,
which is a cache-busting timestamp for static assets.
Fail-closed: no baseline for the active site (either half
unfetched) is a 400 ("No baseline yet — Fetch DNS and Fetch
DHCP first, then download the Excel backup. Nothing was
exported."), never an empty workbook. The page has a
**"Download Excel backup (.xlsx)"** button next to the
Fetch buttons — it stays enabled with no baseline but
refuses with the reason instead of exporting (the server
400s too).

**Step-3 flow.** The confirm dialog has a "Download Excel
backup (.xlsx)" button and the confirm stays BLOCKED until
that download has happened — the admin must have the file
in hand before the first write. If the browser blocks the
download, the button is still there to retry, and the
blocking message names the download ("Download the Excel
backup (.xlsx) above first — you need the current DNS/DHCP
records in hand before the first reservation is created.").
The two older step-3 harnesses were updated to download
the Excel backup in the dialog before confirming — their
scope/backup-box refusal checks now test what they claim
(the mininav one had passed for the wrong reason: the Excel
message contains the word "backup").

**Evidence.** The downloaded file was unzipped and read by
hand (python3 zipfile, cell-reference parse): 5 sheets,
headers exactly as specified, rows 14 / 12 / 8 / 8 incl.
headers; Summary: app 0.0.32, schema 20, zones found,
missing ghost.local, per-zone 8/3/2 and per-scope 6/1
counts. The null-hostname lease 10.0.1.41 is present with
an empty Hostname cell (rust_xlsxwriter omits empty-string
cells — the row is intact by cell reference).

### 5. Exercises — 52 → 150, organised by level

`notes/exercises/` grows from **52 to exactly 150
exercises** (98 new), reorganised into six subfolders so
the level and topic are obvious at a glance. The global
numbering is kept: exercise01–52 keep their numbers; new
exercises continue 53–150 in the appropriate folder,
ordered so each assumes only earlier ones.

| Subfolder | Exercises | Count |
| --- | --- | --- |
| `notes/exercises/rust-basic/` | 01–08, 53–69 | 25 |
| `notes/exercises/axum-basic/` | 09–16, 70–86 | 25 |
| `notes/exercises/maud-basic/` | 17–20, 87–97 | 15 |
| `notes/exercises/htmx-basic/` | 21–28, 98–114 | 25 |
| `notes/exercises/typescript-basic/` | 29–39, 115–128 | 25 |
| `notes/exercises/typescript-intermediate/` | 40–52, 129–150 | 35 |
| **Total** | | **150** |

Placement note: exercise29–39 are `typescript-basic`
(TypeScript from zero + first webpages: types, DOM,
events, forms, render, search filter) and exercise40–52
are `typescript-intermediate` (fetch/JSON/APIs + browser
tools + the final project) — by each exercise's actual
topic from its README. New exercises continue each track
naturally: Rust (strings, vectors, HashMap, lifetimes,
traits, generics, `?` errors, custom errors, closures,
iterator chains, pattern matching, smart pointers,
threads, file I/O, CLI args, table-driven tests, todo
CLI); Axum (middleware, headers, static files, RwLock
state, JSON validation, pagination, nested paths, forms
II, cookies, redirects, error pages, full CRUD, handler
tests, content negotiation, timeouts, tiny blog); Maud
(components, two layouts, forms, escaping II, tables,
partials, conditional classes, selects, error pages,
HTML+JSON, bookmark list); htmx (out-of-band swaps,
polling, infinite scroll, modal, validation, indicators,
swap styles, edit-in-place, tabs, toast, sorting,
pagination, lazy load, debounced search, shared-fragment
rule, two dashboard capstones); TypeScript basic (unions,
classes, destructuring, strings, dates, timers,
querySelectorAll, tables, delegation, form validation,
drafts, `<dialog>`, sorting, counter + notes widget);
TypeScript intermediate (async/parallel, query params,
error handling, users API, combined search/filter/sort,
debounce, paging, CRUD create/edit/delete,
skeletons/empty states, cache, system theme, command
palette, hash tabs, modal form, toasts, drag-and-drop,
server validation, online/offline, notes app, dashboard
capstone).

Every exercise keeps the existing convention exactly:
`question/` (starting code + README with the task + one
runnable command + "Check you got it right") and
`solution/` (completed code + README explaining the
MECHANISM). Rust exercises run with `cargo run` /
`cargo test`; TypeScript webpage exercises run with
`python3 -m http.server` (or `node` where the track
already uses it); API exercises run with `python3
server.py`. Exercises 130–150 share one richer `server.py`
(notes + users + widgets, PUT/DELETE, `/api/boom` always
500, 400 for an empty title); exercises 40–42 and 48–52
keep their original smaller one. New Axum/Maud/htmx
servers listen on ports 3021–3065.

**Where the old paths went.**
`notes/exercises/exerciseNN/` (flat) →
`notes/exercises/<subfolder>/exerciseNN/` — the mapping
table in `notes/exercises/README.md` lists every old path
against its new one, so old links and memories still
resolve. One relative path inside a moved exercise was
fixed by the move: `typescript-basic/exercise29/solution/
README.md` now points at the project's TypeScript compiler
with one more `../` than before. Twelve old question
READMEs (exercise01–08, 30–33) had no "Check you got it
right" section; short ones were added, worded from the
actual solution output (verified by running those
solutions). The v0.0.27 entry's §2 ("Exercises — 52 of
them…") describes the old flat layout and count; it is
history and stays as-is — this entry and the README's
old-path map cover the move.

**Evidence.** Structural check (scratch script, outside
the repo): every one of the 150 exercise folders has
`question/README.md` + `solution/README.md` + the code
files its README promises; every question README states
one runnable command and a "Check you got it right"
section; every solution README explains the mechanism; no
exercise README references a path that no longer exists.
Full compile pass over the new exercises: all 98 new Rust
solutions AND questions through `cargo check --offline`;
all 36 new TypeScript exercises through `tsc -p .` for
both `question/` and `solution/` (final clean pass: 72
dirs, 0 failures; the shipped `main.js` files are the
compiler's output). Bugs caught and fixed by this pass:
ex109 `div_ceil` on an ambiguous integer type (annotated
`usize`); top-level `const name` / `open` / `close` /
`status` in TypeScript scripts colliding with DOM lib
globals — renamed to `person`, `openBtn`/`closeBtn`,
`statusEl`; ex53's Check section said length 15, the real
answer is 16. Sample runs, new exercises: ex53 `cargo
run` → `Hello admindash4`, length 16; ex68 `cargo test` →
2 tests pass; ex75 `cargo run` + curl → 422 for an empty
title, 201 for a real one; ex91 `cargo run` + curl `/` →
header + 3 item rows + Total row, total 30; ex98 `cargo
run` + curl POST `/add` → new `<li>` plus
`<span id="count" hx-swap-oob="true">2</span>`; ex115
`node main.js` → `panel #3`, `panel board`; ex121
`python3 -m http.server` + fetch `/` and `main.js` → both
200; ex132 `python3 server.py` + curl `/api/users` →
three users, page 200; ex150 `python3 server.py` + curl
`/api/widgets` and `/api/notes` → both answer, page 200.
One intentional non-compile survives the move:
ex03/question does not compile (borrow-of-moved-value is
the task — its README says so).

### Verification

- Cargo: **244 passed, 0 failed, 0 warnings** (46 lib +
  184 bin + 7 migrator bin + 7 migrator-compat).
- Frontend: `npm install` + `npm run build` + `npm run
  typecheck` clean; dist/app.js 79,161, dnsdhcp.js 36,013,
  editor.js 335,460.
- Node harnesses: **73 files, all pass** — new:
  copypasta-copy-glow 35/35, cleaner-recursive-fetch 54,
  cleaner-spinners 18; updated: dnsdhcp-cleaner 58,
  dnsdhcp-cleaner-mininav 60, cleaner-fetch-nulls 53,
  cleaner-fetch-error-message 40, cleaner-log-noise 9,
  cleaner-navbar 35, cleaner-test-draft 13.
- Playwright suite: **87 passed, 0 skipped** — 35 admin +
  5 editor + 47 public.
- Smoke (PORT=9999, temp DATA_DIR, `RUST_LOG=debug`,
  fake WinRM + multi-zone fixture): `/` 200 (91,860 anon
  / 156,813 logged in); `/board`, `/widgets`, `/kanban`,
  `/help`, `/copypasta`, `/buttonboard`, `/api/search-index`
  200; `/dns-dhcp-cleaner` 200 logged in with all four
  gates on; fetch DNS 200 (13 A, 11 PTR, per-zone 8/3/2
  and 9/2, missing `ghost.local` + warning); fetch DHCP
  200 (7 reservations, 7 leases, 6+1 per scope); Excel
  download 200, valid .xlsx (5 sheets, rows 14/12/8/8,
  Summary app 0.0.32, schema 20); step-3 dry-run still
  gated; backup download 200, `admindash4.json` inside the
  zip sha256 byte-identical to the live file; fresh boot
  logs all `[migrate]` steps v11→v20, live file schema 20,
  19 keys.
- Migrator (built binary): v11 dry-run (prints steps,
  changes nothing) + real → v20 with `.bak-` taken; v19 →
  v20; current → no-op, byte-identical, backup still
  taken; malformed → exit 1, untouched; newer v99 → exit
  2, refusal; unknown fields (top-level + `site` +
  tree-node) → all survive at v20.
- `scripts/download-assets.sh` + `scripts/check-icons.sh`
  pass (186 symbols, 183 referenced). Import scripts
  reproduce the seed (record counts in the v0.0.30 entry —
  unchanged). Zip hygiene: 0 matches for all seven
  forbidden live hostnames, and 0 for the IP address from
  Lock's pasted v0.0.31 server log. Zip contains no
  target/, node_modules/, dist/, data/, .git, id_rsa,
  __pycache__, .auth, test-results, server.pid, or
  smoke-test data dirs.
- docker-compose.yml parses OK and still defaults
  `RUST_LOG: debug`.

### Not verified in a real browser

- The live-AD fetch against Lock's real DNS/DHCP servers
  (only he can run it — the multi-zone fixture models it,
  but a real DC's forward-zone list is still his to
  confirm, and the real-DC before/after SOAP-line count
  for the log-noise change is still his to confirm).
- The Excel file opened in real Excel/LibreOffice
  (parsed as a zip + read by hand here).
- The green glow felt by eye on Lock's real screen, and
  whether his OS has reduced motion on (the fix covers
  both cases, but the confirmation that THIS was his
  trigger is his to report).
- A physically download-blocked browser for the step-3
  Excel gate (the gate logic is exercised in the harness
  via the real fetch + anchor download in headless
  Chromium, where the download succeeds).
- Real JP Mac keyboard for the ¥ tests; master-off POST
  /admin/ad save path (code inspection only); editor
  same-context re-login quirk (reproduced twice, works in
  a fresh context, cause unknown); physical mouse/keyboard
  kanban drags; popup-blocker behaviour in a real user
  browser; physical keyboard `c`; editor at narrow widths;
  users-table staleness after delete-from-edit-modal
  (known, left alone — follow-up ticket); plus the
  standing list (two-computer SSE + reconnect, 25s
  heartbeat, upload progress and Ctrl+Enter by hand,
  favourited star gold by eye in both themes, floating
  Save/Revert bar by hand, flyout hover/pin with a real
  mouse, nav-toggle clicks, card header at ~320px, widget
  alert popup on a real click, RemoteShell wizard and
  dialogs by hand, flyout delay felt by hand, modal drag
  with a real pointer, physical CopyPasta keys +
  real-clipboard paste, WinRM on a real Windows box, Docker
  build, nginx CNAMEs, AD login).

## v0.0.31 — 2026-11-30

Built from the v0.0.30 tree. Four items, all four reproduced
before fixing: the CopyPasta copy flash that was invisible in
real use, the RemoteShell ▶ Run button that skipped the
confirm Ctrl+Enter asks, the kanban New-card modal with two
"Choose File" rows, and the cleaner Fetch DHCP failure — plus
the full audit it triggered, actionable fetch errors, and
quieter logs. Schema **v19 (no new step — nothing stored
changes)**; seed ships v11 and migrates on boot. **236 cargo
tests pass** (was 223: 45 lib + 177 bin + 7 migrator bin + 7
migrator-compat). Node harnesses: **72 files, all pass** (was
65; 7 new). Playwright: **87 tests, all pass** (35 admin + 5
editor + 47 public; 0 skipped). Home page 156,813 bytes
logged in / 91,860 anon (unchanged); app.js 79,161 (unchanged); dnsdhcp.js 31,366 (was
30,799); editor.js 335,460 (unchanged).

### 1. CopyPasta `c` copy flash — now actually visible

**What Lock reported.** Pressing `c` showed only the toast,
no card highlight — even though v0.0.30 said the card flashes
softly for 2.5 s.

**Root cause (measured, not guessed).** The v0.0.30 mechanism
worked fine — that is the finding. A reproduction probe in
real headless Chromium on the unmodified v0.0.30 code showed,
after pressing `c`: `.cp-copy-flash` WAS added to the right
card (the most recent text note with nothing selected), the
animation WAS running (`getAnimations()` → `cp-copy-flash`,
`playState: running`), the card it landed on WAS the visible
one — copying is a read (GET the content), it emits no SSE
event, so nothing rebuilds the list — and
`prefers-reduced-motion` was off, so the reduced-motion skip
was not the cause either. What was wrong was the strength of
the highlight itself: a 14% accent mix, fading with
`ease-out` — which fades fastest at the start. Measured
computed-background distance, flashed vs unflashed card
(Euclidean distance in sRGB; under ~20 is barely noticeable):
dark 31.4 at ~150 ms, 11.6 at ~1.2 s; light 33.1 at ~150 ms.
In the dark theme the flashed card was rgb(33, 43, 65)
against a rgb(24, 27, 34) surface — a slightly lighter
blue-grey that reads as "the card is a touch lighter", not a
deliberate highlight, and it had already halved by ~500 ms.
Meanwhile the toast draws the eye to the top-right corner.
So Lock saw the toast and missed the flash. The v0.0.30
harness only asserted the class was present, never the
colour — that was the gap.

**The fix (`pages.css`, `copypasta.ts`).** Three CSS changes:
the tint starts at a **32% accent mix** instead of 14%
(measured after the fix: flashed card rgb(44, 61, 101) in
the dark theme, distance **~78** from an unflashed card,
**~77** in the light theme — about 2.5× stronger, clearly
visible in both themes, still soft: a muted blue-grey in
dark, a pale blue in light, not a flash-bang); the fade is
now **linear** instead of `ease-out`, so the highlight is
still visibly different ~1.2 s in (harness asserts distance
> 25 there; v0.0.30 measured 11.6); and a **2 px outline
ring** in the accent (60% mix) fades with the tint, so the
highlight reads as deliberate even where the tint alone is
subtle. Design decision — outline, not border or
box-shadow: the favourite gold border and the inset gold /
slate bar must stay untouched (the v0.0.30 rule, still
holds). A border-colour animation would have turned a
favourite's gold border blue for 2.5 s, and a box-shadow
animation would have overridden the inset bar (the animation
wins over the rule). An outline draws outside the border and
conflicts with neither. Two JS hardening changes:
`copyById` now re-queries the card **after** the content
fetch and clipboard write, instead of flashing the node
captured before them (if an SSE resync had replaced the node
in between, the old code flashed a detached node nobody
sees); and the flash is remembered by card id + expiry, and
`reapplyCopyFlash()` puts it back on the fresh node after a
live resync or an "updated" event — still ending at the
original 2.5 s, never longer. Reduced motion is unchanged
and is NOT the cause here: if you ever see only the toast
again after this fix, check your OS "reduce motion" setting
first; that is the one remaining way to get toast-only
behaviour, and it is deliberate. The copy button uses the
same `copyById` path, so it gets the same visible flash.

**Harness.** New `copypasta-copy-flash-visible.test.mjs` —
asserts computed-colour distance, not just the class, in
both themes, plus the outline ring, timeout expiry, the
copy-button path, and reduced-motion (no flash, toast still
appears). **Pre-fix run on v0.0.30 code: 12 passed, 6
failed** — the six failures are exactly the visibility
assertions. **Post-fix: 18/18.** The old
`copypasta-copy-flash.test.mjs` is kept as-is and still
passes (11/11).

### 2. RemoteShell ▶ Run button — now asks the same confirm as Ctrl+Enter

**Root cause.** v0.0.30 added the "Are you sure you want to
run this command on this host …?" confirm to Ctrl+Enter
only. There were two run entry points in `remoteshell.ts`:
`confirmAndRun()` (Ctrl+Enter: validate → EUConfirm modal
naming command + host → run) and `runFromForm()` (everything
else: validate → run directly, NO confirm). The blue ▶ Run
button (form submit), the subnavbar ▶ Run button, plain
Enter in a form field, and a saved command's ▶ Run row all
called `runFromForm`, so they all ran unconfirmed while
Ctrl+Enter asked.

**The fix.** `runFromForm` is **deleted**, not deprecated.
`confirmAndRun()` is now the single "validate → confirm →
run" entry point, and every trigger calls it and nothing
else; `dispatchRun` is only ever called from
`confirmAndRun`, so the paths cannot drift apart again.
Same wording, same command + host naming, same validation
(missing fields show "Pick a host (or a host group) and type
a command first." in the output panel, with focus on the
field to fix — no modal, no run). Audit: no other run
trigger exists on the page and nothing is exempt (the add /
edit host, group and command dialogs only save, never run;
there is no test/try button on this page — the cleaner's
Test button lives on the cleaner page).

**Found while writing the harness: HTML `required` blocked
the Run button.** The run form's `#rs-target` and
`#rs-command` carried HTML `required` in
`backend/src/apps/remoteshell/mod.rs`. Clicking ▶ Run with a
missing field never fired the submit event at all — the
browser's native validation stopped it and showed its own
bubble, while the app's validation message never appeared
(a MutationObserver probe confirmed the output panel was
never even written to). Worse, a **host-group run could
never start from the Run button**, because its target is
legitimately empty and `required` blocked the submit. Fix:
`required` removed from those two fields only; the shared
`validateRun()` owns the check now, and group runs reach
the confirm. Deliberately left unchanged: `validateRun`
does not check that the password box is non-empty —
pre-existing shared behaviour, and the server still refuses
a run that needs credentials.

**Harness.** New `remoteshell-run-confirm.test.mjs` —
**40/40**: big Run (confirm → cancel → confirm → run), big
Run with missing fields (validation, no modal, no run),
subnav Run, plain Enter, Ctrl+Enter regression, script mode
("Run script?", `POST /api/remoteshell/run-script`),
saved-command rows (no-target → validation; with-host →
confirm → run), and a host-group run from the big Run button
with an empty target (confirm naming the group →
`POST /api/remoteshell/run-host-group`).

### 3. Kanban New-card modal — the two "Choose File" rows

**What Lock saw.** The New card modal (dark theme) showed,
under the Contents label, TWO stacked "Choose File / No file
chosen" rows, then the Tiptap toolbar, then "Attach" on its
own row, then the typed text.

**Root cause — a CSS rule, not a second editor and not a
second input.** The modal markup has exactly ONE file input
of its own: the "Attachments" field (`kanban/mod.rs`). The
two extra rows were the shared Tiptap editor's own file
pickers, created in `frontend/src/editor.ts` (`mount()`):
an image picker wired to the toolbar's "Img" button and an
attach picker wired to "Attach". Both are created with
`picker.hidden = true`, so they SHOULD be invisible — and
the editor mounts exactly once (one `.tt-bar` in the modal;
the `dataset.mounted` guards in `kanban.ts`/`app.ts` hold).
What beat `[hidden]` was this rule in
`frontend/src/styles/kanban.css`:

```css
.kanban-form label input,
.kanban-form label textarea,
.bookmark-form label input { display: block; width: 100%; … }
```

As a *descendant* selector it also matched every input
nested inside a label, including the editor's toolbar inputs
two levels down (`label > div.editor > div.tt-bar >
input`). An author rule that sets `display` beats the
browser's built-in `[hidden] { display: none }` (the UA
stylesheet is the lowest-priority origin), so both pickers
computed to `display: block` at full width. Two full-width
flex items at the front of the wrapping `.tt-bar` pushed
everything after them — including the "Attach" button —
onto later rows, which is exactly the screenshot. Same
disease class as the v0.0.30 RemoteShell fix (`.stack label
{display:flex}` beat `[hidden]` on the script wrap), but a
different rule: the prime suspect, `panels.css:116`
(`input:not([type=checkbox]) { width: 100% }`), was checked
first and cleared — it sets width only, never `display`.
Proved in the live DOM (pre-fix): the modal held 3
`input[type=file]`; both editor pickers had `hidden` set
yet computed `display: block`, 506×39 px boxes at y=195 and
y=242; the modal's own Attachments input was third, at
y=936. The same probe showed the toolbar's text-colour
input was also 506 px wide from the same rule, while the
board composer was clean (its editor is not inside a kanban
label).

**The fix (CSS only — no Rust, no `editor.ts`, no markup
change).** The card model DOES support attachments, so the
modal keeps exactly ONE card-attachment affordance (its own
"Attachments" input); the editor's Img/Attach pickers stay,
hidden behind their toolbar buttons as `editor.ts` intended.
(1) Source fix — `kanban.css`: the rule is now
direct-child only (`.kanban-form label > input, …`), so it
stops at the editor boundary; every real field of both forms
IS a direct child of its label, so styling is unchanged.
(2) Hardening — `panels.css`, next to the `.tt-bar` rules:
`.tt-bar input[hidden] { display: none; }` (following the
`pages.css:327` RemoteShell precedent), protecting EVERY
editor instance against any current or future author rule;
the same block sizes the toolbar's text-colour input as a
2.2rem swatch instead of a full-width strip.

**Harness.** New `kanban-new-card-modal.test.mjs` —
**17/17**: new-card modal (3 file inputs total, exactly 1
visible — the Attachments one; both pickers `hidden` +
`display:none` + 0×0; editor mounts once; colour swatch
35 px), field order Title → Contents → Colour → Custom →
Tags → Due date, Img button still opens its hidden picker
(Puppeteer file-chooser observer, then cancelled), edit-card
modal same census, board composer (2 pickers, 0 visible —
the disease never lived there, reinforcement holds).
Negative control: with both CSS changes temporarily
reverted and `dist` rebuilt, the same harness failed 6
checks — visible inputs `["(editor picker)", "(editor
picker)", "files"]`, pickers `display: block` 506×39. Post-fix
screenshot saved by the harness:
`frontend/tests/kanban-new-card-modal.png`. Existing
kanban harnesses re-run after the fix, all pass
(contents, column, drag-anywhere).

### 4. Cleaner Fetch DHCP fails — null hostname, full audit, actionable errors, quieter logs

**What Lock reported.** Enable DNS+DHCP, type the fields,
Test connection to both DNS and DHCP works, click Save,
click Fetch DNS and wait — works. Then Fetch DHCP →
"Fetch DHCP failed: DHCP leases fetch failed: could not
parse the records (invalid type: null, expected a string)".
His server log showed the WinRM calls SUCCEEDING (shell
opened, both export scripts ran, rcs=[0,0]) and then
`POST /dns-dhcp-cleaner/api/fetch -> 400 Bad Request` — the
failure was purely the parse, after a successful retrieval.

**Root cause — the exact null field and the exact parse
chain.** The field: `DhcpLease.hostname` — one DHCP lease
whose `HostName` came back `$null` from Windows (a lease
with no registered hostname). The chain: (1) the
lease-export PowerShell emitted `hostname=$_.HostName`;
`Get-DhcpServerv4Lease` returns `$null` `HostName` for a
lease with no registered hostname, and `ConvertTo-Json`
turns that into `"hostname": null`. (2)
`parse_export::<DhcpLease>` did
`serde_json::from_value(records)`. (3)
`DhcpLease.hostname` was a plain `String` with
`#[serde(default)]` (`pure.rs`) — `#[serde(default)]` only
fills in a **missing** field; a present JSON `null` still
fails serde with `invalid type: null, expected a string`.
(4) The fetch is fail-closed, so the one null poisoned the
whole DHCP fetch: 400, nothing saved, steps stayed locked.
Reproduced before fixing: three new Rust tests failed on
the pre-fix code with exactly Lock's error, parsing the
synthetic payload `{"ip": "10.0.1.41", "hostname": null,
…}` (placeholders only — Lock's log values never entered
any file). `pure.rs` even knew null hostnames exist (its
header says blank-hostname leases are reported, not
skipped) — but the parse struct did not tolerate them.

**The fix — both ends.** Rust (`pure.rs`): every String
field of all four record structs (`DnsA`, `PtrRec`,
`DhcpRes`, `DhcpLease`) now uses a `null_to_empty`
deserializer — a JSON `null` (or a missing field) reads as
`""`, so null and `""` are the same value everywhere
downstream (step 5 already reported blank leases as
`(no hostname)`). A present non-string still fails — that
is genuinely malformed data, and the fetch now diagnoses
it by field instead of failing silently. PowerShell
(`mod.rs`, the four export scripts): belt and braces — the
scripts now emit `""` instead of `$null` for every nullable
field (`ps_str` / `ps_tostring` helpers; the lease hostname
is the exact field that broke Lock's fetch), and the
A-record zone filter now passes null hostnames instead of
filtering them out. Display + grouping guards: an empty
hostname renders as `(no hostname)`, never the bare zone
(`fqdn("", "example.local")` is `".example.local"`);
records with an empty IP are skipped in the grouping steps
(no phantom duplicates); step 1 skips IP-less records when
pinging; a nameless A record still gets a step-3 dry-run row
under `unnamed-<ip>`, never silently dropped. A lease with
no hostname still appears in the baseline — it is real data.

**Full audit — "check every single step and every single
field".** The fake WinRM executor now takes a fixture from
`AD4_CLEANER_FAKE_FIXTURE` (unit tests call
`fake_winrm_inner(script, fixture)` directly — the env var
is process-global, so tests never mutate it). Fixtures (all
placeholders, `example.local` / `10.0.x.x`):

| Fixture | Rows | Exercises |
| --- | --- | --- |
| `nulls` | DNS 11 A / 10 PTR, DHCP 8 res / 9 leases | Lease null hostname, lease null MAC, lease null AddressState, lease unknown AddressState (`Expired`), reservation null name + null description, reservation null MAC, DNS A null hostname, PTR null target, IPv6-ish A (`fe80::1`), trailing-dot hostname |
| `empty` | 0 / 0 / 0 / 0 | A scope with zero reservations AND zero leases; a wholly empty result set — reads as empty, never as a failed fetch |
| `empty-res` | 0 res / 6 leases | A scope with zero reservations |
| `empty-leases` | 6 res / 0 leases | A scope with zero leases |
| `bad-type` | one lease hostname = the number `42` | A genuinely malformed record, on purpose — so the fetch-error message is testable end to end |

What each proves (Rust unit tests + the
`cleaner-fetch-nulls` harness through the HTTP fetch
endpoint): `nulls` — fetch DNS 200 (11 A, 10 PTR) + fetch
DHCP 200 (8 res, 9 leases); the null-hostname lease is IN
the baseline (step 5 reports it as `(no hostname)`), step 4
finds the null-MAC reservation stale, step 6 finds only the
inactive reservation, step 7 still 1 duplicate IP, step 8
still 2, step 9 finds 8, step 10 still 1 orphan PTR,
step-3 dry-run plans 4, step 1's job finds only the
known-dead host. `empty` — both fetches 200 with 0 counts,
steps 4/5/7/9 run with 0 findings, dry-run plans nothing,
UI shows "0 reservations, 0 leases" with no error banner.
`empty-res` — step 5 sees every active lease as unreserved
(4). `empty-leases` — dry-run still plans host-b + host-c,
both with generated `99-99-99-` stub MACs. `bad-type` —
fetch DHCP 400 with the diagnosed message; fetch DNS still
200. Every endpoint audited: `test-server` (draft path,
pinned by `cleaner-test-draft`), `fetch` (the four fixtures),
steps 1–10 (step 1 skips IP-less records; step 2 unchanged —
the fake scan answers per /24, not per record; steps 4–10
per the fixture table; step-3 dry-run + execute gating
unchanged), step 11 (information only), `parse_ping_results`
/ `parse_scan_live` (already null-tolerant — no change).
Design decision — **fail-closed stays**: a malformed record
still fails the whole fetch; the message says "Nothing was
saved — the steps still use the previous baseline." A
partial-save ("keep the records that parsed") was
considered and rejected: the safety model is that a step
never runs on partial data, and a half-baseline would let
it. The task's example wording ("the data was still saved
for the records that parsed") was therefore NOT adopted —
the message says what is actually true instead.

**Actionable fetch errors — no raw serde text.**
`parse_export` now takes the record kind and its field list,
and `diagnose_records` names the fetch, the record
(1-based, with its IP when it has one) and the field in
plain words, e.g. `DHCP leases fetch failed: one DHCP lease
could not be read — record 5 (IP 10.0.1.41) has a hostname
that is not text. Nothing was saved — the steps still use
the previous baseline. Retry the fetch; if it keeps
failing, check the server log.` The raw serde error goes
only to the server log at WARN. Frontend
(`dnsdhcp.ts`, `friendlyFetchError`): a message that names
the fetch is shown as-is; a message that does not gets the
kind + the what-to-do line; any raw serde/JSON fragment
that ever leaks through is replaced wholesale. A real bug
the harness caught: after a failed fetch, the status line
next to the button showed "Not fetched yet" — the `finally
{ refreshGates(); }` in `doFetch` re-rendered the status
from the (still empty) baseline right after the catch had
set the error text. Fix: a per-kind `fetchErrors` map — the
catch stores the message there, a new attempt clears it,
and `updateFetchStatus` shows the stored error until the
fetch succeeds.

**Log noise — `RUST_LOG=debug` now means "ours debug,
third-party quiet".** winrm-rs 1.4.1 logs through `tracing`
under target `winrm_rs::…` (a debug instrument span per
call plus trace-level SOAP bodies), over reqwest/hyper (the
connection-pool lines); `html5ever` was already documented
noisy in the RUNBOOK. New `build_log_filter`
(`main.rs`, `config.rs` doc): a plain level now expands to
`admindash4=<level>,winrm_rs=warn,reqwest=warn,hyper=warn,
hyper_util=warn,html5ever=warn` — WARN, not a mute, so a
winrm-rs warning or error still reaches the log. A plain
level quieter than WARN caps the third-party crates at that
level too. A value that already contains per-target
directives (`=`) is used exactly as given — the escape
hatch is `RUST_LOG=admindash4=debug,winrm_rs=debug`, which
re-enables the SOAP-level detail when Lock actually needs
it. dev.sh / docker-compose.yml need no change: they
already export `RUST_LOG=debug`, which now produces the
quiet behaviour. Evidence: Rust unit tests driving the real
subscriber prove the default filter drops winrm-rs/reqwest
DEBUG and keeps admindash4 DEBUG (WARN still passes) and
the hatch re-admits it; the `cleaner-log-noise` harness
boots show default `RUST_LOG=debug` logging `[boot]` /
`[cleaner] fetch DNS` / `[cleaner] fetch DHCP` / `[http]`
with **zero** lines matching
`winrm_rs|SOAP|hyper|reqwest|html5ever`, longest log line
226 chars (no base64 SOAP blob), and the escape-hatch boot
still logs `[cleaner]` lines. Honest limit: with the fake
WinRM executor there is no real WinRM call, so there are no
winrm-rs lines to count either way — the before/after on a
*real* DC (SOAP lines present before, gone after) still
needs Lock's box; the filter behaviour itself is proven by
the unit test.

**Draft-creds regression.** New focused harness
`cleaner-test-draft.test.mjs` (**13/13**): draft creds typed
and unsaved → Test DNS and Test DHCP both OK through the
UI, the test never saves (the saved config still has the
empty AD account afterwards); missing username → 400 naming
Username in Step 0 · Connect; missing password → 400 naming
Password; no creds anywhere → 400 naming the Step 0 field,
never "Cleaner settings"; the AD service-account path with
an empty AD account → 400 naming `/admin/ad`.

**Harnesses (new, all pass).**
`cleaner-fetch-nulls.test.mjs` **53**,
`cleaner-fetch-error-message.test.mjs` **40**,
`cleaner-log-noise.test.mjs` **9**,
`cleaner-test-draft.test.mjs` **13**; existing
`dnsdhcp-cleaner` **57**, `dnsdhcp-cleaner-mininav` **59**,
`ad-tools-master` **29**. Cargo +13 this round (4 pure + 5
mod.rs + 4 main.rs).

### Verification

Verified by the coordinator after the three workers reported,
in this VM:

- `cargo test` (backend): **236 passed, 0 failed, 0
  warnings** — 45 lib + 177 bin + 7 migrator bin + 7
  migrator-compat. (One worker saw 2 flaky dnsdhcp failures
  on a first parallel run; the coordinator's clean run passed
  236/236 and the flake did not reproduce.)
- Frontend: `npm install` + `npm run build` + `npm run
  typecheck` clean. Bundles: app.js 79,161, dnsdhcp.js
  31,366, editor.js 335,460.
- Node harnesses: **all 72 files pass** (65 old + 7 new:
  copypasta-copy-flash-visible 18/18, remoteshell-run-confirm
  40/40, kanban-new-card-modal 17/17, cleaner-fetch-nulls,
  cleaner-fetch-error-message, cleaner-log-noise,
  cleaner-test-draft 13/13 — plus the existing cleaner,
  kanban, copypasta and remoteshell suites). Full per-file
  list in `/tmp/harness-v031.log` on the coordinator's VM.
- Playwright suite: **87 passed, 0 skipped** (35 admin + 5
  editor + 47 public), run by the coordinator after the
  workers finished.
- Dev-server smoke (PORT=9999, temp DATA_DIR, explicit
  `cargo build` first, `RUST_LOG=debug`,
  `AD4_CLEANER_FAKE_WINRM=1 AD4_CLEANER_FAKE_FIXTURE=nulls`):
  `/` 200 (91,860 anon / 156,813 logged in), `/board`,
  `/widgets`, `/kanban`, `/help`, `/copypasta`,
  `/buttonboard`, `/admin/tree`, `/api/search-index` 200;
  `/links` 303 anon (login-gated redirect, as before);
  `/dns-dhcp-cleaner` 303 anon, 200 logged in with all four
  gates on; fetch DNS 200 (11 A, 10 PTR) + fetch DHCP 200 (8
  reservations, 9 leases) against the nulls fixture — the
  exact fetch that failed Lock now succeeds; log shows
  `[cleaner] fetch DNS … a=11 ptr=10` and `[cleaner] fetch
  DHCP … reservations=8 leases=9` with **zero** lines
  matching `winrm_rs|SOAP|hyper|reqwest|html5ever`; backup
  download 200, and the `admindash4.json` inside the backup
  zip is **sha256 byte-identical** to the live file
  (schema v19, baseline holding the fetched counts). Live
  file after boot: schema 19, 19 keys. Note: the smoke's
  second server failed to bind (the first smoke server was
  still listening — the coordinator's kill had taken the
  subshell PID, not the server's), so the phase-2 curls ran
  against the first server, which already had the nulls
  fixture env; the fetch evidence and log lines above are
  from that server and stand as recorded.
- Migrator (built binary): seed v11 dry-run prints the steps
  (exit 0, nothing written) and a real run migrates to v19
  with a `.bak-` backup; malformed file → exit 1, input
  untouched; schema v99 → exit 2, refusal.
- `scripts/download-assets.sh` + `scripts/check-icons.sh`
  pass (183 referenced, 186 manifest, 186 symbols);
  docker-compose.yml parses OK and still defaults
  `RUST_LOG: debug`. Import scripts unchanged from v0.0.30
  (a full seed reproduction was not re-runnable here because
  their inputs are Lock's live admindash3/eudashboard files,
  which are not in this VM).
- Zip hygiene (extracted zip): 0 matches for all seven
  forbidden hostnames, and 0 for the IP address from Lock's
  pasted server log (his real values never entered any file);
  seed reference and the `CORP\alice` doc example, as in
  v0.0.30. No target/, node_modules/, dist/, data/, .git,
  id_rsa, __pycache__, .auth, test-results, server.pid, or
  smoke-test data dirs in the zip.

Not verified in a real browser: the live-AD fetch against
Lock's real DHCP server (only he can run it — the nulls
fixture models it, but a real DC's before/after SOAP-line
count for the log-noise change is still his to confirm);
a real JP Mac keyboard for the ¥ tests; master-off POST
/admin/ad save path (code inspection only); editor
same-context re-login quirk (reproduced twice, works in a
fresh context, cause unknown); physical mouse/keyboard
kanban drags; felt copy-flash softness by eye;
popup-blocker behaviour in a real user browser; physical
keyboard `c`; editor at narrow widths; users-table staleness
after delete-from-edit-modal (known, left alone — follow-up
ticket); plus the standing list (two-computer SSE +
reconnect, 25s heartbeat, upload progress and Ctrl+Enter by
hand, favourited star gold by eye in both themes, floating
Save/Revert bar by hand, flyout hover/pin with a real mouse,
nav-toggle clicks, card header at ~320px, widget alert popup
on a real click, RemoteShell wizard and dialogs by hand,
flyout delay felt by hand, modal drag with a real pointer,
physical CopyPasta keys + real-clipboard paste, WinRM on a
real Windows box, Docker build, nginx CNAMEs, AD login).
Extracted-zip full build was not run (zero files removed vs
v0.0.30, working tree builds clean, zip is a direct copy of
that tree).

## v0.0.30 — 2026-11-30

Built from the v0.0.29 tree. Sixteen items: dev.sh + real
backend logging + the migrator's backwards-compatibility
guarantee, the cleaner navbar bug, the ButtonBoard editor field
order, live widget activity on home + the home-page sweep,
CopyPasta open-in-new-tab, the copy flash, the protected-delete
second confirm, RemoteShell Ctrl+Enter + script gating, true
clone everywhere, +New widget from template, kanban drag
anywhere, kanban Contents + colour + history, kanban column
edit/clone/colour, undo delete everywhere, the cleaner subnet
default, and the cleaner Test button + logging + snapshot +
backup-before/after. Schema **v19 (18 steps)**; seed ships v11
and migrates on boot. **223 cargo tests pass** (was 192: 45 lib
+ 164 bin + 7 migrator bin + 7 migrator-compat). Node
harnesses: **65 files, all pass** (was 51; 14 new). Playwright:
**87 tests, all pass** (35 admin + 5 editor + 47 public; 0
skipped — same count as v0.0.29). Home page 156,813 bytes
logged in / 91,860 anon (was 154,718 / 91,860); app.js 79,161
(was 73,723); dnsdhcp.js 30,799 (was 27,355); editor.js
335,460 (Tiptap + the kanban colour extensions).

### 0. Two bugs found while integrating (not in the ask)

**Board composer Ctrl+Enter ate the text.** ProseMirror binds
Mod-Enter to `setHardBreak`, which replaces the current
selection with a hard break — with Ctrl+A then Ctrl+Enter the
whole post became `<p><br></p>` before the old bubble-phase
save handler ran (the editor handles the key at the target
before it bubbles to `document`). Fixed the same way the
kanban editor was fixed this round: a capture-phase listener
in `app.ts` that `stopPropagation()`s, so the key never reaches
the editor keymap — Ctrl+Enter means "save" and only "save".
Flagged by the kanban agent while verifying; the fix is in
`app.ts` next to the composer key handler, with a comment
explaining the trap.

**Edit-modal Clone 415.** Clicking Clone in the item editor
posted a bare `fetch(url, {method: "POST"})` with no body or
content-type, but `admin.rs` `clone()` takes
`Form<CloneForm>` — axum's Form extractor refuses that with
415, the toast said "Failed (415)", and the modal stayed open.
The Manage tree's clone never hit this (a real htmx form,
urlencoded, with a title). Fix: the shared Clone/Delete
handler now sends an empty urlencoded body (`title: None` →
default "X (copy)"). Found by the home-page sweep (§4); the
sweep's link-clone check is the regression test.

### 1. dev.sh + backend logging + migrator compatibility

**dev.sh.** It runs the server explicitly as `cargo run --bin
admindash4` now (was plain `cargo run`), with the same env as
before (`DEV=1`, `DATA_DIR`, `STATIC_DIR`, `PORT`) plus
`RUST_LOG=debug` unless already set. The unconditional
`cargo clean` on every start is gone — it made every start
slow (it was an HMR workaround); a clean is opt-in via
`./dev.sh --clean` or `AD4_CLEAN=1 ./dev.sh`, documented in
comments in the script. Frontend watch + icon check untouched.

**Logging — design decision.** `tracing` +
`tracing-subscriber` (fmt layer, env-filter), one global
subscriber installed first thing in `main()`, so even the
first migration step is logged. Level from `RUST_LOG`, alias
`LOG_LEVEL`, default `"debug"` (`config.rs` `log_level`,
`log_level_from_env()` so `main()` can init logging before
`Config` exists). Values are EnvFilter directives: plain
levels (`debug`, `info`) and per-module filters
(`admindash4=debug`) both work; an invalid directive warns on
stderr and falls back to `debug`. Format: one line per event,
human-readable, timestamp + level + a component tag in the
message (`[boot]`, `[http]`, `[migrate]`, `[store]`,
`[backup]`, `[auth]`, `[cleaner]`, `[remoteshell]`);
module-path target disabled to keep lines short. No subscriber
(unit tests, migrator binary) → the macros are no-ops.
**What is logged where:** boot line + listening/shutdown
(`main.rs`); every request method/path/status/duration at DEBUG
(`main.rs` `log_requests` middleware, outermost layer, path
only — never the query string, which can carry search text);
every migration step at DEBUG + a summary at INFO
(`schema.rs`); store open/write/snapshot/restore + load errors
(`store.rs`); snapshot/delete/restore (`backup.rs`); login
success/failure + logout (`auth.rs`). Deliberately NOT logged:
SSO auto-login in the `Viewer` extractor (it runs on every
request — would spam). **Never passwords, hashes, or tokens**
— verified by grep over the boot log (0 matches).
`dev.sh`, `docker-compose.yml` (`RUST_LOG: debug` in the app
environment) and the `Dockerfile` (`ENV … RUST_LOG=debug`) ALL
default to debug, all overridable (`RUST_LOG=info ./dev.sh`,
`docker run -e RUST_LOG=info …`).

**Reported wart, not reproduced in verification:** the logging
agent reported that with plain `RUST_LOG=debug`, dependency
crates log too — one page render emitted 26 `html5ever` DEBUG
lines ("processing EOF in state Data…"). The verification
smoke (two fresh boots, many pages served, `RUST_LOG=debug`)
found **0 `html5ever` lines**, so the noise may depend on the
page or the build; the quieter override
`RUST_LOG=admindash4=debug` (or `admindash4=debug,html5ever=warn`)
still stands as the documented escape hatch. Worth a
coordinator decision for v0.0.31 only if the noise shows up
again: default `log_level` to `admindash4=debug` instead of
`debug`.

**Migrator backwards compatibility — the guarantee.** From
v0.0.30 on, `admindash4-migrate` understands every schema from
v11 (the shipped seed) to current, applies the SAME steps as
boot migration (it imports `AD4_STEPS` from the library —
never a second list), and **never silently drops unknown
fields**: unknown top-level keys AND unknown fields inside a
section survive a migration. The rule for every future schema
change is in the binary's `--help` and header comment: add the
step to `schema.rs` (`AD4_STEPS`) and the migrator picks it up
with no code change — and add a test.
**How preservation works (three layers, no step function
changed, `AD4_STEPS` untouched):** (1) the driver
(`schema::migrate`, Value-level) preserves by construction —
steps only touch keys they know; the known-obsolete deletions
(`user_bookmarks`, `enabled`, `*_hidden`, `buttonboard`)
still happen. (2) The migrator binary reuses `AD4_STEPS`
directly. (3) The server write path (`store.rs`): `load()`
now returns the migrated raw `Value` alongside the struct;
`write_file()` deep-merges struct output over that raw value
(`merge_preserving_unknowns`: objects merge recursively with
disk key order preserved, known keys overwrite, unknown keys
survive, arrays/scalars replaced wholesale). The merge base is
always post-migration, so deliberately deleted keys can never
come back. `restore()`/`reload_restored()` switch the base to
the restored file's raw first, so a restore can't leak
pre-restore unknowns. **Finding that shaped the work** (the
pre-fix behaviour was reproduced first): the migrator binary
(Value-level) already preserved unknown fields, but the
**server** did not — booting the pre-fix binary against a v11
file with unknowns migrated it while **silently dropping the
unknown top-level key and the unknown `site` field** (only a
tree-node field survived, via `Node`'s existing
`#[serde(flatten)] extra`). The drop was the struct round-trip
in `store.rs::write_file`. **Documented limit:** unknown
fields inside *array elements* other than tree nodes are still
dropped by the server's struct round-trip (the merge replaces
arrays wholesale; the migrator preserves them). `Node` is safe
via its own `flatten` — that is the established pattern for
any struct that needs its own unknowns later.

**How to test.** `cargo test`: migrator-compat integration
tests (`backend/tests/migrator_compat.rs`, 7 tests spawning the
built binary: v11 seed → current, previous version → current,
current → no-op + backup, malformed → error + untouched,
newer → refusal, unknown-field round-trip) + unit tests
(`migrate_preserves_unknown_top_level_and_section_fields`,
`unknown_fields_survive_open_and_update`,
`merge_preserving_unknowns_keeps_unknown_keys`,
`unknown_fields_survive_file_migration`). Boot evidence
(scratch tree, temp DATA_DIR, v11 seed + 3 unknown fields,
port 9998): `[boot] admindash4 0.0.29 | bind 0.0.0.0:9998 |
… | schema v19 | log level debug`, `[migrate] applying step
v11 -> v12 … v18 -> v19`, `[migrate] schema v11 -> v19 (8
step(s) applied)`, `[store] opened … (schema v19, 23 nodes, 23
admin nodes)`, `[http] GET / -> 200 OK in 9.889114ms`,
`[auth] login failed user=admin`, `[auth] login succeeded
user=admin role=admin`, `[auth] logout user=admin` — and the
file on disk afterwards was schema 19 with all three unknowns
intact (`my_future_plugin`, `site.my_custom_field`, node
`my_node_note`). With `RUST_LOG=info`: boot line reads `log
level info`, the `[migrate]` summary still shows, 0 DEBUG
lines.

### 2. Cleaner navbar visibility — root cause (two defects)

**Reproduced first** (fresh temp `DATA_DIR`, admin login,
real headless Chromium, built binary): master OFF + seed row
`navbar_logged_in: true` → **no cleaner link in the left
nav**; master ON → link appears; uncheck/re-check via the real
Manage form → the saved row persists correctly and the nav
follows it in both modes. So the stored row was never broken —
the checkbox *looked* broken because of two defects:

**Defect A — the master-flag filter vs. a lying default.** On
a fresh install the apps row shipped `navbar_logged_in: true`
while the master flag shipped OFF. `nav_apps()` in
`layout.rs:830` filters the cleaner out whenever the master
flag is off, so the row *claimed* "on" while the link was
hidden from both navs — with nothing on the Manage row saying
why. (Lock could open the cleaner page, so his master flag was
on; what he hit was the same disagreement in his upgraded
file: the row and the flag disagreed, silently.)

**Defect B — a dead homepage switch.** The cleaner was not in
the panels registry (`panels/mod.rs` `REGISTRY`), so its
"Shown on Homepage" box flipped a flag no panel ever read.
Reproduction: homepage checked → **no
`#panel-dns-dhcp-cleaner` on home**.

**Fix.** The shipped row is now **ALL OFF** in all four
places that can create it: `AppEntry::default_visibility` arm
(`model.rs`), seed (`backend/seed/admindash4.json`),
`store.rs::default_apps()`, and the v13→v14 schema append
(`schema.rs`). Hidden by default until an admin checks a box,
exactly like the other apps. The cleaner is added to the
panels registry + a `render_home_panel` link card
(`dnsdhcp/mod.rs`, wired in `pages.rs`); Manage kind is now
"App page + Home section" with its own description. The
master-flag nav filter is **kept** (correct: the page cannot
exist while the master is off) but made honest: while the
master is off, the cleaner's three Manage checkboxes render
**disabled + greyed with a note** pointing at the Site-settings
master switch (`admin.rs`), and `update_apps` **preserves the
stored row** while the master is off (disabled inputs submit
nothing — without this guard a table save would silently zero
the row). **Audit of other apps:** the cleaner is the only app
with an extra nav filter in `nav_apps` (verified by grep);
ButtonBoard uncheck/re-check verified working in the new
harness. No other app has the disease.

**How to test.** New harness
`frontend/tests/cleaner-navbar.test.mjs` **34 checks, all
pass**: fresh seed all-off + master off; boxes disabled + note
+ save preserves row; master on + all-off still hidden; each
of the 3 boxes checked/unchecked with left-nav AND top-nav AND
home-section assertions in both nav modes; anon visitor with
navbar-anon on (fresh browser context); ButtonBoard control.
Known trap found while testing: if you enable the master flag
by posting the Site form without reloading, the cleaner boxes
stay disabled until reload — the real Save button reloads, so
a human never hits it, but a script that POSTs the forms
back-to-back will (the harnesses reload between the two steps
for exactly this reason).

### 3. ButtonBoard editor field order

**What changed.** The item editor is the shared `node_form()`
in `admin.rs` — there is no ButtonBoard-local editor, so the
reorder applies to the navbar, ButtonBoard, Links and Manage
pencils alike. Order before (DOM indices): Title 7 < URL 9 <
**Launch widget 11** < Icon picker 12 < … < **Comments 802 <
Secret 804**. Order now: Title < URL < **Comments < Secret** <
Icon picker < **Launch widget**. Exactly Lock's ask:
comments + secrets directly above the launch-widget field, the
launch-widget field below the icon section. `POST /admin/nodes`
unchanged; saving still works, and the values persist after
F5. New harness `frontend/tests/buttonboard-field-order.test.mjs`
**14 checks, all pass** (order + save + persistence, ButtonBoard
modal + navbar pencil).

### 4. Live widget activity on home + the home-page sweep

**Root cause.** The activity list is server-rendered once at
page load (`render_history_panel`, `details.widget-history`
inside `#panel-widgets`, admin-only). Launching records the
history server-side before answering, but `launchWidget` only
filled the workbench modal — nothing re-fetched the list.
There was already a pattern for this: the home-page widget
**count** re-fetches `GET /panels/widgets`, and the board
re-fetches fragments after a save. The fix follows it: a new
`GET /panels/widgets/history` fragment +
`refreshHomeWidgetActivity()` in `app.ts`, called after a
widget launch and on workbench close (per-console-line refresh
would hammer the server), preserving the
details open/closed state, no-op for non-admins. No second
SSE channel — the one live-update mechanism already exists
(CopyPasta SSE) and this page has no live feed to join; a
fragment re-fetch is the established idiom here.

**The home-page sweep — every action, logged in and logged
out:**

| Action | Before | After |
|---|---|---|
| Board post / pin / clone / edit / delete | confirmed live | confirmed live (new harness also asserts `data-protected` is present on post containers) |
| Widget launch | **stale until F5** | fixed — activity refreshes; also the "Run widget" button inside the workbench |
| Widget Run | stale | fixed |
| Links pencil rename | **stale** | fixed — new `refreshHomeLinks()`; **also fixes link add-by-clone and node delete as a side effect** |
| Search-index refresh after a node save (new links must be searchable) | stale | fixed in `refreshAfterModalChange()` |
| Tree changes reflected on home | confirmed live | confirmed live |
| Theme toggle | confirmed live | confirmed live |
| Search (both states) | confirmed live | confirmed live |
| Logged-out board | read-only | N/A |
| Logged-out activity panel | admin-only | N/A |

Nothing is left stale. New harnesses:
`frontend/tests/widget-activity-live.test.mjs` **9 checks**
(launch → activity shows the new entry, no reload) and
`frontend/tests/home-live-sweep.test.mjs` **25 checks** (the
sweep list above, logged in + out). Regressions:
buttonboard-stale 16/16, buttonboard-modal 25/25,
copypasta-sse 37/37 — all still pass.

### 5. CopyPasta "open note content in a new tab"

**Reproduced first.** A note whose content is `google.com` —
clicking the open icon opened `/api/copypasta/{id}/content`
(raw JSON) in the new tab. The bug was exactly as described:
a plain `<a href="/api/copypasta/{id}/content"
target="_blank">` (`copypasta/mod.rs` ~505).

**Fix** (`frontend/src/apps/copypasta.ts`): `openNoteInNewTab`
intercepts the `data-cp-open` click and `resolveOpenUrl`
(pure, exposed as `window.__cpResolveOpenUrl` for tests)
decides: trim; empty or anything with whitespace
(multi-line / a sentence) → not a URL; scheme if present must
be `http:`/`https:` (`javascript:` / `data:` / `file:` /
`mailto:` refused); no scheme → assume `https://` only for a
plausible host (bare domain with ≥ 1 dot, `localhost` with an
optional `:port`, or an IP); refuses `< > " ' \`` + backslash,
over 2048 characters; returns the parser-normalised URL
(`google.com` → `https://google.com/`). **Non-URL content →
toast** ("This note's content is not a URL, so there is
nothing to open.") and **no tab** — chosen over opening a
rendered view because a tab that shows the raw text is a
surprise, and the note is already readable on its card. The
content is read synchronously from the card preview `<pre>`'s
`title` attribute (the full content), so `window.open` stays
inside the click gesture and the popup blocker stays out of
it; only fetched if the card has no preview text. File cards
untouched; the `data-cp-link` button (a URL *inside* the
content) untouched; the raw-content endpoint kept for
copy/edit (`c` copy unaffected). New harness
`frontend/tests/copypasta-open-tab.test.mjs` **9 checks, all
pass** (pre-fix: 3 passed / 6 failed): URL note → new tab at
`https://google.com/`; non-URL note → toast, no tab; missing
content fetches the endpoint; non-URL content never fetches
the endpoint; file cards still fetch the file download;
`data-cp-link` kept as-is. Caveat: the offline VM cannot load
google.com, so the harness asserts the new tab's URL, not a
successful load. Harness lesson (recorded for future
harnesses): after a new tab opens, the page is backgrounded
and the next `page.click` hangs — call `page.bringToFront()`
first. Not verified by hand: popup-blocker behaviour in a
real user browser.

### 6. CopyPasta copy flash

**What changed.** Pressing `c` (or the copy button) now
flashes the card that was copied: `flashCopyCard` via
`copyById` (both paths), `.cp-copy-flash` for **2.5 s**
(`CP_COPY_FLASH_MS = 2500`), a soft accent tint fading
(`color-mix(in srgb, var(--accent) 14%, var(--surface))` →
surface), **background-only** so a favourited card keeps its
gold border/bar. One timer per card (WeakMap), a second copy
restarts the flash. The card resolved is the same one `c`
copies (selected card, else the most recent text note). The
old 1 s green-outline `.cp-copied` looked like an error and
was gone by 1.8 s; the new flash is deliberately soft — Lock:
"flash but not hurt the eyes". **Reduced motion:** no
`prefers-reduced-motion` hook existed anywhere in the app —
this is the first one (JS skips the class + CSS
`animation: none` under the media query). New harness
`frontend/tests/copypasta-copy-flash.test.mjs` **11 checks, all
pass** (pre-fix: 6 passed / 5 failed): `c` flashes the
selected card; the flash class is gone after the timeout;
copy-button path flashes too; a second copy restarts; gold
favourite styling survives. Not verified by hand: felt
softness by eye, physical keyboard `c`.

### 7. Protected-delete second confirm

**What changed.** Deleting a protected (key-locked) item now
asks twice: the normal delete confirm first, then a
protection-specific modal — "Are you really sure you want to
delete "X"? It was marked as protected." — naming the item.
Cancel at the second → the item survives; confirm both → it
is deleted. Unprotected items still need only the one confirm
(no new friction where nothing is protected). Implemented for
CopyPasta (own div modals, `#cp-delete-protected-modal` in
`copypasta/mod.rs:729`; delete-all gets the second modal when
any visible card is protected), Board + Widgets via one shared
helper `confirmDeleteWithProtection` in `app.ts:1019`
(exposed as `window.Ad4ConfirmDelete`); `data-protected="1"`
added to board post containers (board/mod.rs:403,434) and
widget rows (widgets/mod.rs:324). No backend/schema changes.

**Audit of other delete paths** (every path that can delete a
protected item — or a documented reason it cannot): kanban
card/column — N/A, `KanbanCard` has no `protected` field;
tree nodes / bookmarks / ButtonBoard items — N/A, `Node` has
no `protected` field; users / backups / reset / tag delete /
RemoteShell commands — N/A, no protected concept; CopyPasta
delete-all — covered (second modal when any visible card is
protected). If a `protected` flag is ever added to Kanban,
apply the identical pattern in the kanban delete handler
(~line 525) with `data-protected="1"` rendered from
`kanban/mod.rs`.

**Bug found en route (EUConfirm sequential-confirm race).**
A `<dialog>` `close` event is delivered asynchronously in
Chromium, so confirming the first modal and immediately
opening the second let the first close's queued event land on
the second promise's listener — resolving it `false`,
stripping buttons, Cancel did nothing, the dialog stuck open.
Fixed with a stale-close guard: `onClose` ignores a close
event whose `timeStamp` predates this call opening the dialog.
New harness `frontend/tests/protected-delete.test.mjs`
**36 checks, all pass** (pre-fix: timed out waiting for the
second modal): protected card/post/widget → two modals,
cancel-at-second survives, confirm-both deletes; unprotected
→ one confirm. Regressions: copypasta-keys 38/38,
copypasta-sse 37/37, copypasta-preview 31/31, board-keys
14/14.

### 8. RemoteShell Ctrl+Enter + script gating

**Reproduced first.** Pre-fix, Ctrl+Enter did nothing at all
(no handler existed): with fields filled there was no
confirm, no output change, zero `/api/remoteshell/*`
requests. Script gating was broken in a worse way: with the
checkbox OFF, Tab from `#rs-target` went method → username →
password → saved-picker → checkbox → command → **script box —
and got stuck there** (every further Tab appended two
spaces); the script textarea was focusable and typeable while
off. Root cause, proven by computed style: `.stack label {
display: flex}` in panels.css beats the UA stylesheet's
`[hidden] { display: none }`, so `#rs-script-wrap[hidden]`
still rendered at 1045×174 px.

**Fix** (`frontend/src/apps/remoteshell.ts`, no Rust changes):
a keydown listener on `#rs-custom` (Ctrl/Cmd+Enter; ignored
while any `<dialog>` is open). Flow: `validateRun()` → shared
`EUConfirm` modal → `dispatchRun()`. Confirm wording: title
`Run command?` / `Run script?`, message `Are you sure you
want to run "echo hi" on localhost?` (script: first line +
line count; one-liners over 120 chars truncated with …).
Cancel is focused (safe default), the button is relabelled
**Run**; Cancel / Esc / backdrop / ✕ run nothing; native
`confirm()` fallback if EUConfirm is unavailable. The old
`runFromForm()` was split into `validateRun()` +
`dispatchRun()`; Run button, subnav Run, saved-command Run
rows and Ctrl+Enter all go through `validateRun()`; failures
print in `#rs-output` exactly as before, plus focus moves to
the first field to fix. One deliberate tightening: a group run
with an empty command was posted to the server before; now it
is refused client-side with the same message. Plain Enter in
the one-line box still runs immediately. Script gating is two
layers: `setScriptVisible()` toggles `disabled` conversely on
the two fields + scoped CSS `#rs-command-wrap[hidden],
#rs-script-wrap[hidden] { display: none; }` in pages.css;
boot calls `setScriptVisible(checkbox)`. Focus order, script
OFF: host picker → target → method → username → password →
saved picker → script checkbox → command → ▶ Run; script ON:
same with the script box in place of the command box; Tab
inside the script box indents (code-editor convention),
Shift+Tab moves back out, Ctrl+Enter runs from inside it.
New harness `frontend/tests/remoteshell-ctrl-enter.test.mjs`
**42 checks, all pass** (run three times): validation,
confirm naming host + command, script gating + tab order.
Regressions: hidden-redirect + browser-v008 pass. `npm run
build` + `npm run typecheck` pass.

### 9. True clone — full audit

**The rule** (write it down — it is the contract for every
clone in the app from now on): *"A clone copies EVERY
user-visible field + EVERY state flag (pinned,
protected/locked, colour, tags/hashtags, comments, secrets,
icon, widget code where applicable) — with ONLY the identity
(id) and creation timestamp regenerated — and where a cloned
item's name/title would collide, disambiguate it ("… (copy)")."*

**Reproduced first.** Board clone of a pinned + protected
post → the clone had `pinned: false, protected: false`
(tags survived). CopyPasta duplicate of a protected +
favourite note → `protected: false`.

**Fix.** The explicit resets are deleted (`copy.pinned =
false; copy.protected = false;` in `board/mod.rs` `clone()`;
`copy.protected = false;` in `copypasta/mod.rs`
`duplicate_item()`). **Audit of every clone path:**
widget clone, node clone (`model::clone_node`, children too),
tree clone (`clone_tree_entry` + `clone_detached`), user clone
— all already whole-struct; pin tests added, no code change.
Drag-clone (Alt+drop, `POST /admin/nodes/{id}/drag
{"clone":true}`): flags already copied but the title was NOT
disambiguated — new `clone_title_for_drop()` helper in
`admin.rs` (looks up the destination folder's children, picks
"X (copy)" / "X (copy 2)"), 2 call sites in `drag()`.
**Deliberate exception** (documented in code): CopyPasta
`expires_at` is a deadline, not a flag — a non-favourite
duplicate gets a fresh 14-day expiry instead of inheriting the
original's remaining time; a favourite inherits the original's
expiry. Kanban card clone: whole-struct, only id + timestamps
+ title new; desc/tags/due/assignee/attachments survive
(audit only — the kanban agent owns it). Cleaner run clone:
does not exist. ButtonBoard/button clone: no dedicated route
(buttons ARE tree nodes; node clone or Alt+drop drag-clone
cover it). RemoteShell: no clone action. Board edit-form Clone
button: same route as board clone.

**Column-clone decision (overrules a contrary note).** The
true-clone agent's report said a column clone should copy
every card inside. The task brief's item 13 says column-only
by default, and the brief wins: cloning a column clones the
column definition only — name + colour, no cards (cloning
cards would duplicate every card). The kanban agent
implemented column-only, documented in code. The contrary
note is overruled here, not silently dropped.

**How to test.** 7 new cargo tests (board
`clone_keeps_pinned_protected_and_tags`, copypasta
`duplicate_keeps_protected_and_favourite`, widgets
`clone_keeps_code_settings_and_flags`, admin
`node_clone_keeps_every_flag`,
`tree_clone_keeps_nodes_and_flags`,
`user_clone_copies_password_and_role`,
`drag_clone_gets_copy_title_and_keeps_flags`); new harness
`frontend/tests/true-clone.test.mjs` **18 checks, all pass**
(port 18101 to avoid clashing with sibling harnesses — note:
`/copypasta` needs `waitUntil: "domcontentloaded"`, not
`networkidle0`; its open SSE stream means the network is
never idle). Regressions: tree-rename-clone 13,
board-drag-multi 21/21, board-drag-browser pass, tree-drag-move
23. (The agent also added `log_level: "test".into()` to 6
`Config` literals in tests — 3 theirs, 3 pre-existing in
`admin.rs` — because the new `log_level` field broke them.)

### 10. Widgets: +New widget from template

**What changed.** On the Widgets page, next to the admin "+New
widget" button, there is now "+New widget from template": it
opens a picker listing the three seeded templates —
`clock001` "Server time (calls /api/widget/time)",
`alert001` "Plain JavaScript button", `async001` "Async button
(red while a POST + sleep runs)" — and the chosen template
opens the ordinary New-widget form **pre-filled** from the
template (name, HTML, CSS, JS, height), which the admin edits
then saves (the same flow as "+New widget"). **The templates
come from the same seed source as the shipped widgets** so
they cannot drift: built from the same seed constants in
`model.rs` (`CLOCK001_NEW_*`, `ALERT001_NEW_*`, `ASYNC001_*`)
that the seed file and the `migrate_*` rewrites use — no
second copy; added `CLOCK001_ID/TITLE` and `ALERT001_ID/TITLE`
consts (ASYNC001 already had them). No `app.ts` edit was
needed: the picker is a plain `<details>` whose entries are
`hx-get` buttons into `#widget-form`. New harness
`frontend/tests/widget-from-template.test.mjs` **17 checks, all
pass**: picker opens, pick a template → editor pre-filled
with that template's code/name, save → the new widget runs.

### 11. Kanban drag anywhere

**What changed.** A `mousedown` anywhere on `.kanban-card`
sets `draggable=true` — except on `button, a, input, textarea,
select, [contenteditable]`, so interactive controls inside a
card still work. Hover shows the grab cursor + the existing
lift (`translateY(-2px)`, shadow); dragging adds a stronger
lift; the ⠿ grip stays as a visual affordance (not removed).
Plain click still opens edit; the post-drag click is still
swallowed. **Trade-off** (documented in code): dragging across
card text now starts a drag instead of selecting text (select
with keyboard or double/triple-click). New harness
`frontend/tests/kanban-drag-anywhere.test.mjs` **7 checks, all
pass**: pointer drags from the card body (not the icon)
within a column and across columns, asserting the order/column
changes. Regressions: board-drag-multi still passes. Not
verified by hand: physical mouse/keyboard drags.

**Real bug found while verifying** (kanban slot rule). The
kanban `cardSlot` used only `rowBelow`; the shared story rule
says the target is the row UNDER the pointer first, `rowBelow`
only as a gap fallback — a drop on a card's top edge landed
AFTER it instead of before it. Fixed by trying
`ev.target.closest(".kanban-card")` first, then `rowBelow`.
`board-drag-multi` still passes.

### 12. Kanban Contents + colour + history

**(a) Rename.** "Description" → **"Contents"** everywhere:
editor label, card display, `KanbanCard.contents`, form
field, seed JSON's 4 kanban cards, docs. (Remaining `desc`
keys in the seed belong to `admin_bookmarks` — left alone.)
**Rich text — why it is acceptable now** (the v0.0.5
decision was deliberate: plain text "to keep the Kanban page
fast"). It holds because **no new bundle is loaded and no
new dependency is added**: Contents reuses the board's
existing Tiptap island (`editor.js`, lazy-loaded on demand)
via `window.EUEditor.mount`; the only additions are two
Tiptap 2.11 extensions from the same vendor line
(`@tiptap/extension-text-style` + `@tiptap/extension-color`,
now direct deps in package.json + package-lock.json) for text
colour, gated to kanban hosts only (`data-kanban="1"`); the
board composer gets no colour button and no new extensions.
Sanitised server-side with the board's own sanitiser
(`ammonia::Builder::default()`) plus a `style` attribute on
`<span>` only, scrubbed so ONLY a `color:` declaration
survives (no positioning/backgrounds/URLs) — sanitised on
save AND on render.

**(b) Colour.** A palette of 8 — None, Red `#e5484d`, Orange
`#f76b15`, Yellow `#eab308`, Green `#46a758`, Blue `#3e63dd`,
Purple `#8e4ec6`, Pink `#d6409f` — **plus** a native `<input
type="color">`; stored per card as `KanbanCard.color`
(`#rrggbb` or `""`, validated server-side); shown as the left
border + a `color-mix()` background tint (10% into
`var(--panel)`), both themes; browsers without `color-mix`
keep the plain panel; the colour lives in a CSS variable
(`--kanban-card-color`), not an inline style.

**(c) Ctrl+Enter** saves + closes in the card and column
forms, including from inside Tiptap — capture-phase +
`stopPropagation()`, for the ProseMirror Mod-Enter trap (see
§0: the same trap was fixed the same way in the board
composer). The kanban agent's own first card-form edit
duplicated the Tags/Due/Assignee fields (422 "duplicate field
`tags`") — fixed by removing the duplicate.

**(d) History.** No new history code: kanban is a section of
the single JSON, so every `st.kanban.update` already snapshots
the pre-change file into `data/history/admindash4/` + a system
backup. **Verified end-to-end:** create a card (rich contents
+ colour `#123456`) → 3 history snapshots exist → delete it →
restore the newest system backup from Manage history (`POST
/admin/history/restore-backup`) → the card returns with its
bold + red contents, colour, and column (To do).

**(e) Schema.** Appended `ad4_v18_to_v19` + registered in
`AD4_STEPS` (nothing else touched): renames each card's
`desc`→`contents` (existing `contents` wins, stray `desc`
dropped, neither → `""`), adds `color:""` to every card and
column; idempotent; no-op when there is no kanban section.
Also updated the 25 test assertions of current version 18→19
and the step-list doc header. `KanbanCard.contents` has
`serde(alias="desc")` so un-migrated files still load.

**Protected delete for kanban: skipped** — `KanbanCard` has
no `protected` field and no protect toggle anywhere (see §7
audit).

New harnesses: `frontend/tests/kanban-contents.test.mjs`
**21 checks, all pass** (rich text renders, colour palette +
picker, Ctrl+Enter, history restore of a deleted card with
contents + colour + column); regressions board-drag-multi +
widget-modal-gating pass. Not verified by hand: physical
mouse/keyboard drags, real-clipboard use, editor at narrow
widths.

### 13. Kanban column edit / clone / colour

Every column header has an edit pencil: **rename + colour**
(palette + picker). Column colour shows as a 3px top-border
accent, both themes. **Clone decision (documented in code):
cloning a column clones the column definition ONLY — name +
colour, no cards** (cloning cards would duplicate every
card); follows the true-clone rule for the column definition
(fresh id + timestamp, `" (copy)"` / `" (copy N)"` on
collision, empty card list). This overrules the true-clone
agent's contrary note (see §9). New harness
`frontend/tests/kanban-column.test.mjs` **11 checks, all
pass**: edit a column (rename + colour), clone a column
(original keeps its cards, clone is empty), palette + picker
both apply.

### 14. Undo delete — full frontend sweep

**Design — one shared mechanism, server-side trash.** Every
delete handler stashes the deleted item WHOLE (serialised
struct, original id, original index/parent) in
`data/trash.json` BEFORE removing it, and hands the browser a
one-time token. The browser shows one shared Undo toast for
**20 s**; Undo POSTs `POST /api/undo/{token}` and the page
reloads. Restore re-inserts the whole struct at its original
index — same id, every field intact (the true-clone rule).
Implementation: new `backend/src/trash.rs` (`TrashEntry` /
`TrashDoc`, `stash()`, `stash_file()`, `stash_backup()`,
`undo_headers()`, `encode_label()`, `undo_redirect()`,
`restore()` dispatch, `undo` handler, `prune_now()`;
`UNDO_WINDOW_SECS = 20`, `TRASH_TTL_SECS = 300`,
`MAX_ENTRIES = 50`; token = random 128-bit uuid v4,
**one-shot** (second POST 404s); possession = authorisation
(same model as a password-reset link); a failed restore
re-stashes so the user can retry). Route `/api/undo/{token}`
in `main.rs`; `From<serde_json::Error> for AppError` in
`error.rs`. Token delivery per delete type:
`X-Ad4-Undo-Token` / `X-Ad4-Undo-Label` headers (fetch/htmx
deletes), `?undo=<token>&undo_label=<label>` on redirect
deletes, `undo_token` / `undo_label` JSON fields (RemoteShell,
ButtonBoard tag delete). **Reload survival:** the token rides
in `?undo=` params (stripped via `replaceState`) or
`sessionStorage["ad4-pending-undo"]` (a list — two quick
deletes give two stacked toasts); manual F5 inside the window
re-shows the toast with time remaining; closing the tab drops
it. Files: deleted CopyPasta file bytes and board-post
orphaned uploads are copied into `data/trash/<token>/` and
copied back only if the destination is missing (never
clobbers a re-upload); a deleted backup is MOVED into
`data/trash/backups/` and moved back. Events: CopyPasta
restores publish one `CopyPastaEvent::created` per item (one
empty event would build a broken phantom card); RemoteShell
group restore re-points saved commands whose `target_group`
was cleared. Confirm copy unchanged: board/CopyPasta confirms
still say "cannot be undone" (the protected-delete harness
asserts it) — now true only once the 20 s window closes.

**Frontend** (`app.ts`): `window.Ad4Undo` (`show`,
`fromResponse`, `windowMs`), `showUndoToast` (message + Undo
+ × + draining countdown bar), `initPendingUndos()`, an
`htmx:afterRequest` hook reading the undo headers (covers
widget / Manage / backup / cleanup deletes with no per-button
wiring), board delete + shared `[data-action="delete-item"]`
wiring; `kanban.ts`, `copypasta.ts` (`postDelete` follows the
303, `location.assign(finalUrl)`), `remoteshell.ts`,
`manage.ts` (delete forms use `redirect: "follow"` — with
`manual` the response is an opaque redirect whose Location JS
can't read); `panels.css` `.toast.undo` styles.

**Per-surface coverage** (all server-side trash, all
verified in the harness): kanban card (same id; contents,
colour, tags, due, assignee, attachment intact), kanban
column + its cards, MessageBoard post (protected — two
confirms, then undo; protected + pin-first intact), widget
(protected), CopyPasta note (protected — double confirm,
redirect toast, content/protection/favourite intact),
CopyPasta file item (bytes identical), CopyPasta delete-all
(all items back under one token), tree node + subtree
("Virtualization"), ButtonBoard tile ("Storage"), shortcut
(key `z` → `go-board`), RemoteShell host, My Bookmarks
bookmark (comment + tag intact), user (login restored exactly,
whole `UserRec` incl. plaintext password), backup (moved to
trash, moved back, listed again), ButtonBoard tag `#example`
(removed from exactly the affected nodes, restored to them),
expiry (after 21.5 s: toast gone, pending forgotten, item
stays deleted).

**Deliberately left without undo:** Manage reset
(seed/empty-trees) — wipes whole trees; takes a full system
backup FIRST, its undo path is Manage → Backups → Restore;
shortcut reset — rewrites the whole table; Manage history
restores it; ButtonBoard tag rename — not a delete, nothing
lost; cleaner runs, widget history — no delete endpoint
exists; files deleted outside the app / a kanban attachment
deleted by hand — trash only knows what the app's own delete
handlers stashed.

**One-file-rule exception (flagged for the record).** Trash
lives in a second file, `data/trash.json`, not in
`admindash4.json`. It is ephemeral (20 s toast, 5 min TTL),
not user data; `backup.rs` snapshots every file directly
under `data/`, so it IS backed up. Accepted as built.

**Two things the regression run caught.** (1) **REAL
REGRESSION — the 20 s toast blocked clicks:** the toast is
`position: fixed` top-right; after deleting a protected board
post it covered the next post's delete button, so
protected-delete failed at the unprotected-post step. The
first fix (`pointer-events: none` on `.toast.undo` alone) was
INSUFFICIENT — the fixed `#toasts` container itself
intercepts clicks. Final fix: `pointer-events: none` on
`#toasts`, `pointer-events: auto` only on the Undo/dismiss
buttons. Plain toasts never had buttons, so nothing else
changes. protected-delete then passed 36/36, undo-sweep
re-run 97/97. (2) **PRE-EXISTING STALENESS FOUND, LEFT
ALONE:** after deleting a user from the edit modal, the users
table is stale until reload — `refreshAfterModalChange()`
never re-renders `#users` (the handler returns fresh markup
but the fetch path ignores the body). Not this round's change;
the harness checks server state for "gone" instead. Worth a
follow-up ticket.

**Honest limits.** Undo lives 20 s (UX choice); the server
entry lives 5 min but the toast is the only way to use a
token; closing the tab drops pending undos; if a kanban card's
column (or a tree node's parent) was deleted first, restore
fails with an error toast — restore the parent first via
Manage → History; two users deleting different items
concurrently each restore only their own; very large CopyPasta
files are copied into the trash (bounded by the 50 MB upload
cap); board restore covers only files orphaned by that post's
delete.

**How to test.** Cargo 223 passed — incl. 4 new trash
round-trip tests (kanban card with all fields via real router
oneshot, board post, label encoding, redirect joining; second
POST of a token 404s; unknown token 404s); `npm run build` +
`npm run typecheck` pass; NEW `frontend/tests/undo-sweep.test.mjs`
**97 checks, all pass** (~90 s incl. the 21.5 s expiry wait);
full regression of 19 harnesses all pass (protected-delete
36/36, copypasta-keys 38, copypasta-sse 37, board-keys pass,
board-drag-multi pass, tree-rename-clone pass, tree-drag-move
pass, kanban-contents pass, kanban-column pass,
kanban-drag-anywhere pass, widget-from-template pass,
widget-modal-gating pass, buttonboard-stale 16,
buttonboard-modal 25, cleaner-navbar pass, dnsdhcp-cleaner
pass, hidden-redirect pass, manage-save 57, reset-defaults
pass).

### 15. Cleaner default subnet

One line, verified on a fresh install: the "subnet to ping"
default is now `192.168.0.0/24` (was `10.0.0.0/16`), changed
in `DnsDhcpFile::default` (model.rs) AND the v16→v17 schema
step (so upgraded files get it too). The site network stays
`10.0.0.0/16` — only the scan default changed. Coverage is
two checks inside `frontend/tests/dnsdhcp-cleaner.test.mjs`
(config seeds `192.168.0.0/24`; Step 0 shows it) — there is
no separate `cleaner-subnet-default.test.mjs`; the checks were
folded into the cleaner harness rather than given their own
file.

### 16. Cleaner Test button — root cause, logging, snapshot, backups

**Root cause (draft vs. saved).** The test-connection handler
read ONLY the saved config: `resolve_creds()` /
`run_script()` / `run_many()` in `dnsdhcp/mod.rs` (~431–470)
never saw the Step 0 form. Lock typed the credentials on the
page and clicked Test without saving — the backend saw no
credentials and answered "Cleaner WinRM credentials are not
configured: set the AD service account on /admin/ad, or an
override username/password in the cleaner Settings." The
fake-WinRM executor had masked the bug in testing: the fake
short-circuits before the credential check, so the harness
never hit the missing-credential branch. **Reproduced
verbatim with the fake executor OFF** (real path, placeholder
host, draft creds typed but not saved → the exact error
Lock reported).

**Fix.** The Test button (Step 0 + Settings) sends the
credentials currently on the page; the backend `test_server`
resolves draft creds when present, saved config otherwise,
validates before the WinRM call, and **never persists the
draft** (harness asserts the saved config still has empty
creds after a draft test). Missing-credential errors name
the field **on this page** — "Username is empty — enter it in
Step 0 · Connect (Admin test account)." — and "Cleaner
settings" appears nowhere in these errors. **Error toasts
are persistent now:** `showCleanerError` / `clearCleanerError`
in `dnsdhcp.ts` (styled in `panels.css`) — a red banner with
a × Dismiss that stays until dismissed; wired to
test-connection, fetch, step runs, dry-run, and step-3
execute. (No global toast API change in `app.ts` — left to a
future round.)

**Logging — the proof.** With `RUST_LOG=debug` and the fake
executor on, draft creds typed in Step 0: `[cleaner]
test-connection kind=dns server=dc01.example.local
creds=draft form values (override) by admin` + the result=ok
line. With the fake OFF, saved override, placeholder host:
`[cleaner] winrm call target=dc01.example.local creds=saved
override script=# AD4-TEST` and `[remoteshell] winrm call
target=dc01.example.local:5985 user=testadmin@example.local
script=# AD4-TEST`, then rc=-1 connection error — the
connection attempt itself is visible, proving the request,
the credential source, and the WinRM call are all in the log
(see §1 for the full logging design). Old `println!`s in the
cleaner are converted to `tracing`; the same never-password
logging is in `run_winrm` / `run_winrm_many`
(remoteshell/mod.rs).

**AD correctness audit.** `winrm-rs = "1.4"`; the path is
`run_winrm` / `run_winrm_many` → `WinrmClient::new` NTLM →
`run_powershell_with_timeout` (15 s) on 5985 — the right
crate, a sound path. The fake executor was NOT extended (the
existing fake dataset is already realistic: 8 A / 9 PTR / 6
reservations / 6 leases); a new snapshot test
`snapshot_from_fake_executor_and_draft_creds` asserts it
parses 8/9/6/6.

**Snapshot (real, pre-change).** `take_snapshot()` runs
immediately before step 3 creates anything, **fail-closed**
(a snapshot failure refuses the execute). It takes a fresh
DNS + DHCP export over WinRM using the same export scripts
the dry-run compares — DHCP `Get-DhcpServerv4Scope` +
`Get-DhcpServerv4Reservation` + `Get-DhcpServerv4Lease` per
scope, DNS `Get-DnsServerZone` + `Get-DnsServerResourceRecord`
A + PTR per zone — plus a system backup before the first
create. The run record keeps `snapshot: {taken_at, dns_a,
ptr, reservations, leases, dhcp_export, dns_export,
backup_before, backup_after}` (new `DnsDhcpSnapshot` in
`model.rs`, serde-default, no schema step). The full export
JSON is deliberately NOT stored in the run record (too
large). The page shows "Snapshot taken …"; History shows the
snapshot + backup stamps.

**Backup before AND after every cleaner change.** Step-3
execute forces a browser backup download before AND after
(`downloadBackup()` in `dnsdhcp.ts`: GET
`/admin/backup/download` → blob-URL anchor; status in the
confirm dialog "Downloading backup (before)…" → "Backup saved
✓ (before)…" → "Downloading backup (after)…"); a failed
BEFORE download refuses execute (fail closed); a failed
AFTER only warns; the server independently records the pair
on the run record. **Documented limit:** config saves get NO
forced download — not a destructive AD change, and the store
already backs up on every mutation.

**How to test.** Cargo 219 at the agent's final run (223
after integration); new harness cleaner-navbar 34/34,
dnsdhcp-cleaner 57/57, dnsdhcp-cleaner-mininav 59/59,
ad-tools-master 30/30, hidden-redirect pass; smoke: anon
cleaner → 303, logged-in enabled → 200, step-3 dry-run
without fetch → 400; forbidden-hostname grep 0.

### Verification (v0.0.30, VM)

- `cargo test --no-fail-fast` (backend/): **223 passed, 0
  failed, 0 warnings** — 45 lib + 164 bin + 7 migrator bin +
  7 migrator-compat integration (run twice, consistent).
  `cargo build --bins` clean, 0 warnings.
- Frontend: `npm install` + `npm run build` + `npm run
  typecheck` clean. Bundles: app.js 79,161; dnsdhcp.js 30,799;
  editor.js 335,460.
- Node harnesses (`frontend/tests/*.test.mjs`, sequential loop
  over all files): **65 files, all pass** (51 old + 14 new).
  New: cleaner-navbar 34, buttonboard-field-order 14,
  widget-activity-live 9, home-live-sweep 25, copypasta-open-tab
  9, copypasta-copy-flash 11, protected-delete 36,
  remoteshell-ctrl-enter 42, true-clone 18, widget-from-template
  17, kanban-drag-anywhere 7, kanban-contents 21,
  kanban-column 11, undo-sweep 97. Updated: dnsdhcp-cleaner
  57 (was 37), dnsdhcp-cleaner-mininav 59 (was 58),
  ad-tools-master 30 (was 26). One harness caught a stale
  expectation during verification (`single-json.test.mjs`
  asserted schema v18 after boot — updated to v19, now
  passes; the product was correct, the test was behind).
- Playwright (`frontend/tests-playwright/`, `npm run
  test:playwright`): **87 passed, 0 skipped, 0 failed** (35
  admin + 5 editor + 47 public).
- Dev-server smoke (PORT=9999, temp DATA_DIR, RUST_LOG=debug,
  explicit `cargo build` first, fake WinRM on): `/` 200
  (91,860 bytes anon / 156,813 logged in), `/board` 200,
  `/widgets` 200, `/links` 303 anon (login-gated redirect),
  `/kanban` 200, `/help` 200, `/copypasta` 200,
  `/buttonboard` 200, `/admin/tree` 303 anon,
  `/api/search-index` 200; `/dns-dhcp-cleaner` 303 anon, 303
  logged-in with master off, **200 logged-in with all four
  gates on**; test-connection with draft creds → 200
  `{"ok":true,"detail":"Fake WinRM … 3 zones/scopes found."}`
  with the log lines `[cleaner] test-connection kind=dns
  server=dc01.example.local creds=draft form values (override)
  by admin` + `result=ok`; test-connection with no creds
  anywhere → 400 "Username is empty — the AD service account
  on /admin/ad has no username; set it there, or uncheck "Use
  the AD service account" in Step 0 · Connect and type a
  username + password here."; step-3 dry-run without fetch →
  400 "This step needs fetched DNS + fetched DHCP first";
  backup download 200 and the `admindash4.json` inside the zip
  is **sha256 byte-identical** to the live file
  (56c394230ed031364759c9ed13170051be6ac17e4afc901818d73ea2adc316c6).
  Fresh-boot log shows all 8 `[migrate]` steps v11→v19 + the
  INFO summary; 0 `html5ever` lines (see §1); 0 password
  matches in the log.
- Migrator (built binary, all six cases): seed v11 → v19
  (dry-run prints all 8 steps, changes nothing; real run
  writes v19 + one `.bak-<timestamp>`); v18 → v19 (title
  preserved); current v19 → no-op, byte-identical, backup
  still taken; malformed → exit 1, input untouched; newer
  (v99) → exit 2, refusal; unknown fields (top-level +
  `site` + tree-node) → all survive at v19.
- `scripts/download-assets.sh` + `scripts/check-icons.sh`:
  both pass (check-icons: 183 referenced names, 186 manifest
  entries, 186 symbols in the sprite; download: 186
  downloaded, 0 failed). Import scripts reproduce the seed:
  `import_admindash3.py --dry-run` — 7 groups merged, 15
  entries updated + 1 unchanged, tags 6 total, autosort
  already True; `import_eudashboard.py` — tree 23 nodes,
  posts 1, widgets 2 (example file), kanban 3 columns, users 4,
  domain_users 1, tags 6, apps 8.
- docker-compose.yml parses OK, `RUST_LOG: debug` present.
- Zip: `workspace/work/admindash4-v0.0.30-full.zip`, **1,105
  entries, ~2.4 MB**, `zip -T` OK,
  forbidden-hostname grep 0 for all seven names, no `alice`
  outside notes/migration/doc-examples (the only hits are the
  pre-existing legacy v1 seed reference in
  `backend/seed/legacy/` — what migration v3→v4 replaced —
  and the `CORP\alice` doc example in `backend/src/ad.rs`,
  both already in the v0.0.29 zip), no smoke-test data dirs /
  server.pid / .auth states / test-results inside. File count
  is up from 902 in v0.0.29: +203 files, almost all of them the
  vendored Lucide icon sources (`frontend/static/icons/*.svg`,
  186 files) that `scripts/download-assets.sh` downloads —
  the verification run of that script populated the directory
  for the first time in this tree, and they ship as legitimate
  full-source content (the sprite is built from them). Zero
  files removed vs v0.0.29.
- Seed (extracted zip): schema v11, 16 top-level keys, trees
  23/23 nodes, cleaner visibility all-off, kanban 3 cols / 4
  cards with `contents`.

### Not verified in a real browser

Carried over from v0.0.29, plus the new items: a real JP Mac
keyboard for the ¥ tests; master-off POST /admin/ad save path
(code inspection only); the editor same-context re-login quirk
(reproduced twice, works in a fresh context, cause unknown);
live AD steps for the cleaner Step 0 flow (Lock must run
these himself, snapshot first); physical mouse/keyboard
kanban drags; felt copy-flash softness by eye;
popup-blocker behaviour in a real user browser; physical
keyboard `c`; editor at narrow widths; the users-table
staleness after delete-from-edit-modal (known, left alone —
follow-up ticket); two-computer SSE live-update test and
reconnect, 25 s heartbeat, upload progress and Ctrl+Enter by
hand, favourited star gold by eye in both themes, floating
Save/Revert bar by hand, flyout hover and pinning with a real
mouse, nav-toggle clicks, bar heights at narrow widths, the
card header at ~320px, the widget alert popup on a real click,
RemoteShell wizard and dialogs by hand, the flyout delay felt
by hand, modal drag with a real pointer, physical CopyPasta
keys and real-clipboard paste, WinRM on a real Windows box,
the Docker build, nginx CNAMEs, AD login.

## v0.0.29 — 2026-11-29

Built from the v0.0.28 tree. Nine items: AD/DNS hidden by
default even for admins (master flag), a Playwright test suite
alongside cargo + node, hidden-app redirect + toast + login
modal, a standalone schema-migrator binary, ¥ = backslash
everywhere, Manage reset-to-defaults, a collapsed-rail login
icon, the ButtonBoard stale-state fix, and the cleaner
mini-navbar + required-fields-first flow. Schema **v18 (17
steps)**; seed ships v11 and migrates on boot. **192 cargo
tests pass** (was 127: 43 lib + 143 bin + 6 migrator-bin).
Node harnesses: **51 files, all pass**. Playwright: **87
tests, all pass** (35 admin + 5 editor + 47 public; 0 skipped).
Home page 154,718 bytes logged in / 91,860 anon (was 153,662 /
90,208); app.js 73,723 (was 70,685); dnsdhcp.js 27,355 (was
16,402 — Step 0 + fetch + live gating).

### 0. A bug the new test suite caught on its way in

The Playwright suite was written before the other workers
landed, so it carried one `test.fail` tripwire: the search
back-nav test "query text fully selected" for a result opened
in a **new tab**. That is the v0.0.27 §4 gap Lock originally
reported ("the input text isn't FULLY REHIGHLIGHTED") — the
v0.0.27 fix covered the same-tab/bfcache return but not the
new-tab return. Two root causes, both in how the browser hands
the page back:

1. The browser restores the caret to the end of the input
   when the window/input regains focus, **after** the
   `visibilitychange` / window-focus handlers run — so
   `search.ts` `reassertSelection()` selected the text, and
   the browser's own caret-restore then un-selected it.
2. In the Playwright/headless flow **no event fires at all**
   around a tab switch (a probe spec logged an empty event
   list: no window focus/blur, no `visibilitychange`, no input
   focus — the input never even blurs, `activeElement` stays
   the input the whole time), so `reassertSelection()` never
   ran there. The puppeteer node harness passed because its
   flow does produce the events.

Fix (`frontend/src/search.ts`): `reassertSelection()` now
also re-asserts on the next frame and once more 60 ms later
(cause 1), plus an event-independent backstop (cause 2):
opening a result in a new tab arms a flag (`armReturnSelect()`,
called from the Enter new-tab branch, from the box click
handler when the anchor carries `target="_blank"` or a
modifier key, and from auxclick button 1 / middle-click), and
a `requestAnimationFrame` loop re-asserts the selection while
armed. rAF pauses while the tab is hidden (zero cost) and
resumes on the first frame after return; it only selects when
the selection is not already 0..len, and stops on any
keydown/typing/mousedown in the box, on box close, on bfcache
restore, or after 10 minutes. It never steals focus and never
runs when the box is closed or empty. Disarm is deliberately
NOT on focus — focus is how the box is handed back after a
tab switch. Verified: the Playwright search spec is now 6/6
(the tripwire's `test.fail` was removed and its comment
rewritten to describe the fix); the node `search-backnav`
harness still passes. The probe specs were deleted.

### 1. AD/DNS hidden by default even for admins

**Design decision — one master flag, fail closed.** The flag
is `ad.ad_tools_enabled` (boolean, default false; a missing
field loads as false) in the `ad` section — not SiteConfig,
because it belongs to the AD feature, not the site chrome.
Fresh seed ships `"ad_tools_enabled": false`.

**Gate precedence (decided, not emergent).** Master OFF
hides `/admin/ad` AND `/dns-dhcp-cleaner` entirely, for every
viewer including admins, regardless of the apps row, the AD
page's `cleaner_enabled`, or the cleaner's own switch. Master
ON lets the existing three v0.0.28 gates decide exactly as
before (apps row → AD switch → own switch). The master switch
lives in Manage → Site settings ("Active Directory / DNS
tools" fieldset + one sentence saying what it unlocks) — it
cannot live on `/admin/ad` itself, because that page is hidden
while the flag is off. JSON-only enable: set
`"ad_tools_enabled": true` under `"ad"` in `admindash4.json`
and restart (note: sessions do not survive a server restart,
so log in again after the restart — a stale cookie reads as
anonymous, which is why the first JSON-enable smoke test still
redirected).

**Migration (v17→v18, `ad4_v17_to_v18`).** Existing installs
do NOT lose access silently: the master flag comes up ON only
when BOTH `ad.cleaner_enabled` AND `dns_dhcp.enabled` are
explicitly true; either off, or no cleaner config at all,
→ OFF. A file that already carries an explicit flag is never
rewritten. Schema is now **v18, 17 steps**.

**How to test.** Harness `ad-tools-master.test.mjs` 26/26:
fresh seed → AD page + cleaner hidden even for admin; enable
in Manage → both appear; disable again → both hidden;
JSON-only enable (edit file, restart, re-login) works.
Verified by smoke too: master off → `/dns-dhcp-cleaner` and
`/admin/ad` both 303 for anon and for logged-in admin;
master on (JSON edit + restart + fresh login) → both 200.
One caveat: `update_site` follows the form's checkbox rule,
so a partial `POST /admin/site` without `ad_tools_enabled`
turns the master flag off — the same as every other checkbox.
The master-off `POST /admin/ad` save path is covered by code
inspection only (not a live browser run).

### 2. Playwright tests

**Setup.** `frontend/playwright.config.ts`,
`frontend/tests-playwright/` (README.md, `fixtures.ts`,
`global.setup.ts`, `start-server.mjs`,
`specs/admin|editor|public/` (incl. `specs/public/yen-key.spec.ts`). `npm run test:playwright` (+ `:headed`, `:ui`) in
`package.json`; `@playwright/test ^1.55.1` in devDeps. The
suite is self-contained: it starts its own server on fixed
port 10099 via `start-server.mjs`, with a fresh temp DATA_DIR
seeded from `backend/seed/admindash4.json` and
`AD4_CLEANER_FAKE_WINRM=1`; `AD4_BASE_URL` points it at an
existing server instead, `AD4_TEST_PORT` for concurrent runs.
`global.setup` logs in as admin/admin and editor/editor via
real `POST /login` and saves storage states to
`tests-playwright/.auth/` (gitignored, regenerated per run).
One worker (serial) because tests toggle global switches.

**Browser binary (this VM).** `npx playwright install
chromium` cannot reach the Playwright CDN from this VM, so the
config reuses the real Chrome from the puppeteer cache
(`~/.cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome`),
falling back to the cached Playwright headless shell
(`~/.cache/ms-playwright/chromium_headless_shell-1255/...`).
Documented in the suite README; a machine with network would
use the normal `npx playwright install` path.

**Coverage — 87 tests in 19 spec files, all pass.**
Admin (35): board, buttonboard-stale-state (2, see below),
buttonboard, cleaner-flow, cleaner-gates, copypasta,
hidden-app, login-menu, manage. Editor (5): editor. Public
(47): board-public, cleaner-gates, copypasta-public,
hidden-app-redirect, login-modal, nav-modes, search, yen-login
(5), yen-key (7, `specs/public/yen-key.spec.ts`). Final run: **87 passed, 0 skipped, 0
failed**.

**Two tests were skipped at first, then enabled.** The
ButtonBoard stale-state spec shipped `test.skip`ped ("W5:
ButtonBoard stale-state fix not yet landed") because the fix
hadn't landed when the suite was written. Once W5's fix was
in, the skip was removed — and both tests failed, not because
the fix was wrong but because the sketch's pencil selector
was: it used `#bb-modal-body .bb-edit`, which matches nothing
in the folder modal (the top-level tiles use `button.bb-edit`;
folder-modal rows use `.bb-modal-row button[title="Edit"]`).
Corrected to the selector the node harness uses; both tests
now pass (comment + secret, no F5). The suite README's skip
note was updated to match.

### 3. Hidden-app redirect + toast + login modal

**Mechanism.** The server returns **303 to
`/?denied=<app-id>&reason=login|disabled[&why=<gate>]`**;
the home page (`frontend/src/app.ts` `handleDeniedRedirect`,
called at the end of init after search focus) reads it,
strips the query with `history.replaceState` (no re-toast on
refresh/back), shows the toast, and opens the login modal
only for anonymous viewers. Exact toasts: anon — "You tried
to access RemoteShell, but it requires a login" + modal;
logged in — "RemoteShell is disabled — enable it in Manage",
no modal. Cleaner/AD denials map a `why` slug
(`master`/`apps`/`ad-switch`/`own-switch`) to the specific
blocker sentence. Applied to page routes `/remoteshell`,
`/dns-dhcp-cleaner`, `/copypasta`, `/kanban`, `/board`,
`/widgets`, `/links`, `/admin/ad` (master off). API and SSE
endpoints keep their 404s.

**Route-rule update.** The v0.0.5 rule is unchanged for
SERVING (a page serves a viewer iff `homepage OR that
viewer's navbar flag`); this changes only the RESPONSE for a
denied viewer: redirect + toast instead of a bare 404.

**Evidence.** Smoke: anon `/remoteshell` → 303
`/?denied=remoteshell&reason=login`; anon
`/dns-dhcp-cleaner` → 303
`/?denied=dns-dhcp-cleaner&reason=login&why=master`;
logged-in admin, master off → 303
`/?denied=dns-dhcp-cleaner&reason=disabled&why=master`.
Harnesses: `hidden-redirect.test.mjs` 24/24 (anon + logged-in
disabled), Playwright `hidden-app` / `hidden-app-redirect`
specs green. The toast + modal-open behaviour itself is
verified in the harnesses, not by curl alone.

### 4. Schema migrator binary — `admindash4-migrate`

**Interface.** `backend/src/bin/admindash4-migrate.rs`, wired
as a `[[bin]]` in `Cargo.toml`; `backend/src/lib.rs` exposes
only `model` + `schema` so the binary reuses the app's own
migration machinery (`migration_plan()` in `schema.rs`) —
no step is re-implemented. Usage:
`admindash4-migrate <path-to-json> [--dry-run] [--in-place |
--output <path>]`, default in-place. **Backup always**:
`<input>.bak-YYYYmmdd-HHMMSS` (local time, `_01`/`_02` on
collision), taken before any write except dry-run/refusal.
Prints each step (`v11 -> v12` … `v17 -> v18`). A file newer
than the binary knows → clear refusal, exit 2, input
untouched. Malformed → exit 1 with line/column, input
untouched. Temp + rename writes (the store's atomic pattern).
A current file is a no-op (not rewritten) but the backup is
still taken. **Adding a future step** = one
`ad4_vN_to_vNplus1` fn in `schema.rs` appended to
`AD4_STEPS`; nothing else changes. It does not implement
pre-v11 versions (Lock's call).

**Verified against the built binary** (not unit tests alone):
dry-run prints the plan, exit 0, nothing written; seed v11
→ v18 with backup, exit 0, resulting schema 18; current v18
→ "already at schema v18 — nothing to migrate", backup still
taken, exit 0; malformed `{not json` → exit 1 with
line/column, input untouched; v99 → exit 2, input untouched.
`cargo build --bins` succeeds; the binary is at
`backend/target/debug/admindash4-migrate`. Unit tests: 6 new
bin tests. Documented in README.md + RUNBOOK.md ("Upgrades").

### 5. ¥ (yen) key = backslash, everywhere

**Sweep.** Every `"\\"` key check in the frontend + backend
was grepped. `manage.ts`, `kanban.ts`, `editor.ts`,
`copypasta.ts`, `remoteshell.ts`, `dnsdhcp.ts` have no
backslash key checks (`copypasta.ts:301–302` is regex
escaping, `admin.rs:166` is JS-string escaping — untouched).

**Changes.** `frontend/src/app.ts`: new `isBackslashKey(key)`
helper (`key === "\\" || key === "¥"`), `eventShortcutKey`
canonicalises ¥ to `"\\"`, `normalizeShortcutKey` maps a
stored `"¥"` to `"\\"`; the guards (~3492 in-field, ~3505
dialog-open) use `!isBackslashKey(e.key)`; help text (~3170)
appends "On a Japanese Mac keyboard the same key produces ¥,
which works exactly like backslash." The stored key stays
`"\\"` (unchanged). `frontend/src/search.ts:439–443`: `if
((ev.key === "\\" || ev.key === "¥") && firstChar)` with the
same preventDefault + stopPropagation. `backend/src/model.rs`:
`SHORTCUT_ACTIONS` help text mirrors app.ts;
`normalize_shortcut_key` stores a bare `"¥"` as `"\\"` (+1
unit assert at :3150). `backend/src/layout.rs:512–515`
(`shortcuts_table`): display-only — the `"\\"` row renders
`` `\` / `¥` `` (two `<code>` elements); registry JSON
untouched; muted paragraph notes "…or ¥ on a Japanese Mac
keyboard…".

**e.key vs e.code (decision).** `e.key` deliberately, not
`e.code` — the code varies by layout (`IntlBackslash` on a
JP keyboard, `Backslash` on US).

**Invariants.** Stored `"\"` shortcuts keep working; ¥ never
inserts literally when the shortcut fires; ¥ still types
literally mid-text in post bodies, notes, and search.

**Evidence.** Node harness `yen-key.test.mjs` **35 checks,
all pass**; run against pre-fix bundles it **fails exactly
the 12 ¥ checks** while every `\` check passes. Playwright
`specs/public/yen-key.spec.ts` (7 tests, uses CDP `dispatchKeyEvent`
because `keyboard.press("¥")` is an unknown key) green.
Real-Chromium smoke with trusted ¥ key events (CDP
`Input.dispatchKeyEvent`, key `¥`, code `IntlBackslash`)
confirms toggle, first-char-in-search, logged-in account
menu, and literal ¥ in the MessageBoard post body (Tiptap
`.tt-content` contenteditable, not a textarea). Existing
harnesses re-run green (shortcuts, v015-backslash,
v015-search, search-expand, search-backnav, manage-save
57/57). Caveats: a real JP Mac keyboard is Lock's own test
(see TODO §0c); one smoke run's logged-in ¥ check failed
once then passed on a clean rerun (judged a harness
artifact, not a product bug).

### 6. Reset to defaults (Manage)

**Where.** Its own Manage section `#manage-reset`, right
after Backup, with a nav link. Two confirm modals
(EUConfirm), each stating a backup is taken first so the
reset can be undone from History: seed reset title "Reset to
seeded defaults?", empty title "Empty all three trees?".

**(a) Reset to #example seeded defaults.** Restores the
content sections only (`tree` incl. registry, `admin_tree`,
`posts`, `widgets`, `tags`, `admin_bookmarks`) via
`model::seeded_value()` — it parses the seed file + runs boot
migration, so the seed is never duplicated by hand.
Users/site/apps/`ad`/cleaner config/widget history untouched.

**(b) Empty trees.** Empties the Bookmarks tree, the
Administrative tree, and the My Bookmarks tree, leaving
everything else untouched. **Judgment call (surface to
Lock):** empty-trees clears **every user's** My Bookmarks
(the whole `admin_bookmarks` section), not just the admin's.
**Second judgment call:** seed reset replaces the whole tree
registry, so user-made clone trees go with it.

Both are admin-only, backup-first via
`snapshot_system_recorded` (if it fails, nothing resets),
then one normal `store.update()`; the redirect back to
`/admin/tree?reset=…#manage-reset` reloads the full page (no
stale UI). Cargo tests: 5 new reset tests. Harness
`reset-defaults.test.mjs` 30/30 (both paths, backup-first
ordering, untouched-sections assertion for (b)).

**Caveat (not investigated).** Editor login stays on `/login`
in the same browser context (reproduced twice; works in a
fresh context) — cause unknown, not the reset worker's area.
It is in the not-verified list for Lock to report on.

### 7. Collapsed-rail login icon

Logged out, the Login link collapses to a centred 40 px icon
box in the icon-only rail; logged in, the chip collapses to
its avatar alone with the menu popping out to the right of
the rail. Same treatment on the mobile rail. Measured
x-centre 48 px desktop / 44 px mobile, spread 0 — the v0.0.28
rail alignment is undisturbed, and the side-user empty box
does not come back (`collapsed-sidebar.test.mjs` updated:
side-user is now visible in the rail). Harness
`collapsed-login-icon.test.mjs` 21/21 (icon present, on-axis,
clickable, opens the login modal; logged-in state shows the
account affordance, not a second login icon).

### 8. ButtonBoard stale state after edit — root cause + fix

**Reproduction (v0.0.28 code, real headless Chromium).**
Edit Proxmox inside Virtualization (title → `PVE-Edited`,
comment/secret → `STALE-TEST … 4821`), save — without reload
the folder-modal row still showed the page-load values
(`Proxmox`, `https://pve.lab.local:8006`, `2 items`); after
F5 all three new values showed; the top-level tile was
likewise stale.

**Root cause — two stale snapshots, not a save failure.**
(1) Folder-modal rows render from a JS `data` object parsed
ONCE at page load from `#bb-tree-data`
(`backend/src/apps/buttonboard/mod.rs`, `renderLevel()` ~770,
`data` parsed ~722); nothing ever updated it or re-called
`renderLevel` after a save. (2) Grid tiles are
server-rendered HTML, and the `htmx:afterRequest`
node-mutation handler in `frontend/src/app.ts` refreshed only
sidebar nav, top nav, `#tree`, and the search index — never
the board.

**Fix.** New `window.EURefreshButtonBoard()` in the inline
board script: re-fetches the current page, re-parses `data`
from fresh `#bb-tree-data`, swaps each `.bb-section.bb-grid`
paired by section key and re-processed by htmx, and
re-renders the open folder modal's current level. The
`afterRequest` handler now calls `EURefreshButtonBoard?.()`
(same window-global pattern as `EURefreshSearchIndex`).
New `refreshHomeButtonBoard()` re-fetches and swaps
`#panel-buttonboard`. Both are also called from
`refreshAfterModalChange()`, so edit-modal Clone/Delete
refresh too.

**Audit of the other edit-save paths (same file).** Widget
workbench Save did a bare `list.innerHTML = …` with no
`htmx.process`, so fresh rows' pencils/toggles were dead
until F5 — fixed with `processHtmx(list)` (probe: without the
fix the refreshed row's pencil did nothing; with it, it opens
the edit form with the new title). Tree item edit confirmed
correct (`hx-swap="none"`, `refreshTree()` +
`revealTreeNode()` flash). Widget edit (form) confirmed
correct. Board post edit confirmed correct. Cleaner config
save confirmed correct for the form — **but** server-side
normalisation on save (ping clamps, `active_site` fallback,
baseline reset in `save_config`, `dnsdhcp/mod.rs:1169–1221`)
is never re-fetched into the form; flagged, not fixed here
(the cleaner Step 0 rewrite in §9 replaced the draft handling
instead — see §9).

**Evidence.** Harness `buttonboard-stale.test.mjs` — 16
checks, 3 scenarios (folder-modal child, top-level tile,
home-panel tile via sidebar pencil), each with an F5 control:
**before fix 5 passed / 6 failed; after fix 16/16**.
Playwright `buttonboard-stale-state.spec.ts` 2/2 (see §2).
Existing harnesses re-run: buttonboard-modal 25/25,
manage-save 57/57, board-drag all passed.

### 9. DNS/DHCP Cleaner — mini-navbar + required-fields-first

**New page order.** 1. **Step 0 · Connect**
(`#ddc-connect`) — required fields first, red `* required`,
live checklist. 2. **Fetch data** (`#ddc-fetch`) — Fetch DNS /
Fetch DHCP with counts + timestamps. 3. **Steps**
(`#ddc-steps`) — the 11 steps with read-only / mutating /
info badges and a reason line each, Run-all at top. 4. Run
history. 5. Settings (the full form as before; it edits the
same draft object as Step 0).

**Mini-navbar.** Reuses Manage's `.manage-nav` +
`data-manage-nav` exactly, so `app.ts` `initManageNav`
scroll-spies it with zero new JS. Links: Step 0 · Connect /
Fetch data / Steps / Run history / Settings; sticky, same
styling as Manage's "On this page".

**Required fields.** Domain (non-empty); DNS server + DHCP
server (plain hostnames); subnet to ping (a valid CIDR in
scan ranges, else the site network); admin test account (AD
service account, or typed override username + password when
the AD box is off). Test connection is recommended, not a
hard gate.

**Prerequisite table.** Run-all needs fetched DNS + DHCP +
subnet; step 1 needs fetched DNS; step 2 needs fetched DNS +
subnet; step 3 dry-run needs fetched DNS + DHCP (the dry-run
itself gates the confirm); step 4 needs both; steps 5, 6 need
fetched DHCP; steps 7, 8, 9, 10 need fetched DNS; step 11
nothing (info only, no button). **Live enabling:** every
`input` event in Step 0 re-runs `refreshGates()` in
`dnsdhcp.ts` from the shared draft; fetch buttons save the
draft first, then `POST /api/fetch`, then re-read the
server-recorded baseline and re-run gates; buttons mid-run
stay disabled via a `runningSteps` set, `finally` blocks call
`refreshGates()`. **The server enforces the same table**
(`step_missing_prereqs` in Rust, mirrored as `STEP_PREREQS`
in TS): a direct `POST /api/run` without its fetch gets a 400
with the same reason the button shows (verified by curl:
step 1 → 400 pre-fetch, job id post-fetch).

**Schema decision: no new schema step.** `dns_dhcp.baseline`
(`{site, dns_fetched_at, dns_a, ptr, dhcp_fetched_at,
reservations, leases}`) is an optional field with serde
defaults; a v17/v18 file without it reads as "never fetched"
(unit-tested). Baseline is site-scoped; saving connection
settings that change domain/sites/servers/scan
ranges/scopes/creds clears it (steps lock until re-fetched);
ping-timing/enable-only saves keep it.

**Two real bugs found and fixed while building.**
(1) Stale draft objects (data loss) — the post-save re-read
used `Object.assign(cfg, fresh)`, swapping nested site objects
the form closures had captured, so a typed DNS server silently
never reached the server (debug repro proved it); fixed with
`syncServerOwned()`, which copies only server-owned fields
(baseline, runs, clamped ping values, active site) and never
replaces a nested object. (2) Status/gates race — fetch
status text was set from the fetch response before the
baseline re-read, so a waiter could see "Fetched ✓" while
steps were still disabled; fixed by rendering status from the
baseline inside `refreshGates()` after the re-read.

**Evidence.** Cargo 192 passed, 0 warnings; new harness
`dnsdhcp-cleaner-mininav.test.mjs` **58/58** (run twice);
v0.0.28 harness `dnsdhcp-cleaner.test.mjs` 37/37 (fetch-first
preamble added, 3 new checks); W1's gate harnesses still
pass. Smoke (port 9997): anon 303
`/?denied=dns-dhcp-cleaner&reason=login&why=master`,
logged-in admin 200, fetch DNS 8 A / 9 PTR, fetch DHCP 6
reservations / 6 leases. The brief's old "404 anon" smoke
expectation is superseded by §3's redirect. Not verified:
live AD against a real Windows box is Lock's test.

### Verification (v0.0.29, VM)

- `cargo test` in `backend/`: **192 passed, 0 failed**
  (43 lib + 143 bin + 6 migrate bin), 0 warnings. `cargo
  build --bins` succeeds (migrator binary built).
- Frontend: `npm run build` + `npm run typecheck` clean.
- Node harnesses `frontend/tests/*.test.mjs`: **51 files,
  all pass** (ad-tools-master 26/26, hidden-redirect 24/24,
  collapsed-login-icon 21/21, buttonboard-stale 16/16,
  reset-defaults 30/30, yen-key 35/35,
  dnsdhcp-cleaner-mininav 58/58, dnsdhcp-cleaner 37/37,
  flyout-pin 87/87, flyout-unpinned 48/48, manage-save
  57/57, copypasta-upload 45/45, copypasta-sse 37/37,
  manage-search 37/37, modal-drag 29/29, and the rest —
  full list in the delivery report).
- Playwright `frontend/tests-playwright/`: **87 passed, 0
  skipped, 0 failed** (35 admin + 5 editor + 47 public).
- Dev-server smoke (PORT=9999, temp DATA_DIR): `/` 200,
  `/board`, `/widgets`, `/links`, `/kanban`, `/help`,
  `/copypasta`, `/buttonboard`, `/admin/tree`,
  `/api/search-index` 200; `/dns-dhcp-cleaner` 200 logged in
  when enabled, 303 + toast redirect when anon or master off;
  `/admin/ad` 303 master off, 200 master on.
- Migrator binary verified directly (see §4).
- `scripts/download-assets.sh` + `scripts/check-icons.sh`
  pass; both import scripts still reproduce the seed.
- Zip greps 0 for the seven forbidden live hostnames (listed
  in the delivery report, not in this file, so the zip itself
  stays clean);
  no "alice" outside notes/migration/doc-examples.
- docker-compose.yml parses OK.

### Not verified in a real browser

Same standing list as v0.0.28 (see the section at the end of
this file), plus new in v0.0.29: a real JP Mac keyboard for
the ¥ tests (Lock's test — see TODO §0c), the master-off
`POST /admin/ad` save path (code inspection only), the
editor same-context re-login quirk (§6 caveat), live AD steps
for the cleaner Step 0 flow (test-connection, step 1, step-3
dry-run then execute only with a snapshot).

## v0.0.28 — 2026-11-28

Built from the v0.0.27 tree (Lock's own v0.0.24 code + the v0.0.27
work). Five items: the collapsed-sidebar fixes, the full DNS/DHCP
Cleaner page, the source refactor into webapp folders, and the
single-JSON merge (widget history + backup manifest). Schema **v17
(16 steps)**; seed ships v11 and migrates on boot. **127 cargo tests
pass** (was 107). Home page 153,662 bytes logged in / 90,208 anon;
app.js 70,685; new dnsdhcp.js 16,402.

### 1. Single JSON — widget history + backup manifest

Widget history is now part of the single file: `data/widget-history.json`
is gone as a live store. `admindash4.json` gains two top-level sections
and the schema goes **v14 → v16 (15 steps)**. The old history file is
left in place on disk, untouched, as a backup — the app never reads or
writes it again. VERSION is 0.0.28 everywhere (VERSION, Cargo.toml, package.json).

### Root cause / why the old file existed

The history was deliberately separate (the old `widget_history.rs`
header said so): "a noisy widget must not create a full-system backup
for every console line" — because every `JsonFileStore::update`
writes a history snapshot AND a full-system backup folder. A naive
merge would have done exactly that: one backup folder per console
line. The merge therefore had to answer the churn problem, not just
move the data.

### Design decisions

1. **History in the single file.** `AdmindashData::widget_history:
   Vec<WidgetHistoryEntry>` (newest first, capped at 500), entry type
   moved from the deleted `widget_history.rs` into `model.rs`
   (`WIDGET_HISTORY_KEEP = 500`). `AppState.widget_history` is a
   normal section view (`JsonStore<Vec<WidgetHistoryEntry>>`) in
   `main.rs`. The two writers (workbench launch, `POST
   /api/widgets/{id}/history`) and the one reader (admin history
   panel, last 100) all go through it. `WidgetHistoryStore` is
   deleted entirely — leaving it half-alive would have recreated
   the old file on open.
2. **The cheap write path (the churn answer).** `JsonFileStore::
   update_cheap` / `JsonStore::update_cheap`: the same atomic
   tmp+rename whole-file write under the same write lock, but it
   SKIPS the history snapshot and the system snapshot. History
   appends use only this path. A console line is one small file
   rewrite; the history is picked up by the NEXT normal snapshot.
   Tradeoff, stated plainly: a crash loses at most the
   not-yet-snapshotted history tail — telemetry, not critical data.
   Normal updates keep the existing snapshot behaviour unchanged.
   Verified: 11 cheap appends create zero backup folders; one
   normal update creates exactly one.
3. **Migration is two honest steps.** v14→v15 adds the empty
   `widget_history` array; v15→v16 adds the default `backup_meta`
   object. Both are Value-level steps that never touch an existing
   section. The HISTORY IMPORT cannot be a schema step (a step only
   sees `admindash4.json`), so it happens at open time in
   `JsonFileStore::open_with_steps` → `import_legacy_widget_history`:
   if `data/widget-history.json` exists AND the section is empty,
   its entries (already newest-first, truncated to 500) are written
   in with ONE normal update. Malformed old file: warn in the server
   log, keep the file, import nothing, never delete unread data.
   Section non-empty: skip (it already ran).
4. **Manifests STAY as backup artifacts — the honest answer.** A
   backup manifest is the integrity/listing mechanism: `list_backups`
   reads manifests without opening payloads, and
   `validate_backup_zip` / `restore_backup_folder` require the
   manifest's file list to match the payload exactly (names +
   sizes). Moving the manifest into `admindash4.json` would break
   restore/listing of every pre-existing backup and create a
   self-reference — the manifest would have to describe the file it
   lives in. Instead the single file records backup METADATA:
   `backup_meta { last_snapshot_at, last_snapshot_stamp,
   last_snapshot_file_count, last_snapshot_app_version }`, so the
   file answers "what was the last backup?".
5. **The metadata write must not re-enter.** `snapshot_system` is
   called from `update()` AFTER the write and is best-effort;
   writing the metadata back through `update()` would trigger
   another snapshot (a ping-pong of snapshots). So
   `record_backup_meta_locked` writes the file with the low-level
   `write_file` under the already-held write lock: no history
   snapshot, no second system snapshot, no re-entry. Consequence:
   `backup_meta` may lag one mutation behind — the snapshot folder
   it describes holds the file as it was BEFORE this metadata
   write, and the metadata itself is only picked up by the next
   snapshot. The "Backup now" button now goes through
   `snapshot_system_recorded()` so an on-demand backup records its
   stamp too.
6. **The retired file must not haunt snapshots.** `backup::
   data_files` now skips `widget-history.json`: the file stays on
   disk (see §1) but is no longer part of the dataset, or every
   post-merge snapshot would back the history up twice and a
   post-merge manifest could never list only `admindash4.json`.
   Pre-merge backups that still list it restore it, and the
   open-time import picks its entries up again — it is just never
   snapshotted forward.

### Files changed

- `backend/src/model.rs` — `WidgetHistoryEntry`,
  `WIDGET_HISTORY_KEEP = 500`, `BackupMeta`.
- `backend/src/store.rs` — `widget_history` + `backup_meta` on
  `AdmindashData`; `update_cheap` / `update_impl`; `system_snapshot_locked`
  + `record_backup_meta_locked` + `snapshot_system_recorded`;
  `import_legacy_widget_history` at open; `JsonStore::update_cheap`;
  5 new tests.
- `backend/src/schema.rs` — `ad4_v14_to_v15`, `ad4_v15_to_v16`,
  `AD4_STEPS` now 15 steps, current version 16; 2 new tests.
- `backend/src/main.rs` — `widget_history` / `backup_meta` section
  views; `mod widget_history` removed.
- `backend/src/apps/widgets/mod.rs` — launch + history-record
  writers use `update_cheap`; history panel reads the section;
  caption updated (history "lives in data/admindash4.json, so it
  is included in every system backup automatically").
- `backend/src/widget_history.rs` — DELETED.
- `backend/src/backup.rs` — `data_files` skips the retired
  `widget-history.json`.
- `backend/src/admin.rs` — "Backup now" uses
  `snapshot_system_recorded()`.
- `frontend/tests/single-json.test.mjs` — NEW harness, 28 checks.
- `notes/CHANGELOG.md`, `notes/TODO.md` — this entry + test steps.

### Test evidence

- `cargo test`: **113 passed, 0 failed, 0 warnings** (was 107).
  New: schema v14→v16 (fresh + upgrade + v11 seed through all 15
  steps), open-time import (N entries in, old file untouched;
  malformed kept + warned; non-empty section skips; >500 capped),
  cheap append (no backup folder; normal update makes one),
  `backup_meta` records the stamp, pre-merge backup restore
  (history preserved, ≤500, newest-first, orphan not re-included),
  post-merge manifest lists only `admindash4.json`, zip validates,
  history-snapshot restore migrates v14→v16, panel shows last 100
  after restore, append still works after restore.
- Frontend: `npm install` + `npm run build` + `npm run typecheck`
  clean; `scripts/download-assets.sh` + `scripts/check-icons.sh`
  pass (186 icons, all present).
- Existing harnesses still green: `widget-modal-gating` all passed,
  `copypasta-sse` 37 passed, `manage-save` 57 passed.
- NEW harness `frontend/tests/single-json.test.mjs`: **28/28 PASS**
  (real headless Chromium, own temp DATA_DIR server): legacy import
  at boot, panel shows imported entries, API + launch writes land
  in `admindash4.json`, old file byte-identical throughout, cheap
  appends create no backup folder, "Backup now" manifest lists only
  `admindash4.json`, `backup_meta` stamp matches the folder,
  restore round-trip byte-identical (see below).
- Dev smoke (PORT 9999, temp DATA_DIR, explicit `cargo build`
  first): `/` 200, `/widgets` 200, launch + console write land in
  the temp `admindash4.json` (2 entries), no `widget-history.json`
  ever appears; backup→restore round-trip byte-identical at
  schema v16 — sha256
  `e4b78bbfa48da27c67193c5755e5c21fbc1113dbcb15dcd4ab07a25c0d296911`
  before and after the restore; history panel still shows the
  probe line after the restore.

### Deliberately left as-is

- `data/widget-history.json` on existing installs is NOT deleted
  (it is the pre-merge backup of the history itself).
- Backup manifests are NOT moved into `admindash4.json` (see
  decision 4 above).
- Restores of pre-merge backups still restore the old file
  (their manifest lists it); the import + the `data_files` skip
  make that harmless.
- `backup_meta` may lag one mutation (see decision 5 above);
  restores taken through `backup::restore_backup_folder` /
  `restore_backup` snapshot the pre-restore state with the raw
  `snapshot_system`, so their stamp is recorded only by the next
  normal update.

### 2. Collapsed sidebar — hide the empty side-user box, trees show closed

Two sidebar items only — the empty `.side-user` box on the collapsed
rail, and expanded trees spilling their items as icons down the rail
— plus scroll/state preservation on un-collapse.

### Root cause

1. **The empty box.** In the desktop collapsed rail
(`@media min-width: 861px`, `body.nav-left.sidebar-collapsed`) the
old rules hid the Login link but kept the logged-in user chip as a
centred 40px avatar (`frontend/src/styles/app.css`, the
`.side-user` rules that were there before). A 40px avatar in a
bordered, padded block reads as an empty box at the bottom of the
rail — the chip's name, chevron, and menu are all hidden, so
nothing in the box does anything.
2. **Trees spilling.** Nothing in the collapsed CSS ever hid a
tree's *contents*. The v0.0.9 "one straight line" fix centred the
spilled icons (zeroed the list indent, centred the rows) but the
`<details open>` stayed open, so every item of every expanded tree
(Bookmarks, Administrative, My Bookmarks, clones) rendered as a
centred icon down the 64px rail. The header icon itself was already
correct — only the list underneath needed to go.
3. **Rename-fragile tree memory.** `initSidebarMemory`
(`frontend/src/app.ts`) identifies trees by `data-tree-id || id`,
falling back to the summary label — and no sidebar `<details>`
carried an `id` or `data-tree-id`, so in practice the open state
was stored by renameable label. Renaming a tree orphaned its stored
entry. Separately, collapsing clamped `.side-nav`'s `scrollTop`
toward 0, and the 80ms debounced scroll writer could both miss a
fast toggle and then *overwrite* the good saved scroll with the
clamped value — so un-collapse (and reload-then-un-collapse) lost
the scroll position.

### Design decisions

- **Desktop rail: hide `.side-user` entirely**
  (`body.nav-left.sidebar-collapsed .side-user { display: none; }`,
  replacing the old avatar-collapse rules). Nothing is lost: the
  same chip lives in the top bar, and expanding the rail brings the
  block back.
- **Desktop rail: trees show closed, presentation only.** The
  collapsed rail hides `.side-bookmarks-list`, `.my-bookmarks-add`,
  and `.side-bookmarks > .user-bookmarks` with `display: none`, so
  the rail shows one closed-tree header icon per tree. The
  `<details>` itself is never closed in JS and the `<summary>` is
  never hidden: `display: none` on the list fires no `toggle`
  event, so `eu_sidebar_open` is untouched, the `open` attribute
  survives, and un-collapsing restores the exact tree state for
  free. (`.user-bookmarks` was already hidden by the shared
  collapsed hide list; it is listed again in the new rule so the
  rule reads as the complete tree-contents set in one place.)
- **Mobile rail (390px): hide only the logged-in chip.**
  `.sidebar .side-user .user-menu { display: none; }` — the
  logged-out **Login button stays**, because on mobile the rail can
  never expand and the top bar is `display: none` in left mode, so
  hiding Login would leave mobile left-mode users with no way to
  log in at all. **Mobile tree lists are deliberately NOT hidden:**
  the mobile rail is permanent, and tapping a tree header only
  toggles its native `<details>` — there is no flyout or panel for
  a top-level tree header (flyouts exist only for `.tree-node` rows
  *within* a list, `app.ts` `openFlyout`), so a hidden list would
  have no way back in. Hiding the lists on mobile would remove tree
  access entirely. Both exceptions are commented at the rules in
  `app.css`.
- **Stable tree ids.** All four sidebar `<details>` now carry
  `data-tree-id`: `bookmarks` / `admin` (the `TREE_BOOKMARKS_ID` /
  `TREE_ADMIN_ID` constants), the clone id for cloned trees, and
  `my-bookmarks` (`backend/src/layout.rs`). `eu_sidebar_open` now
  keys on the id; the label stays only as a fallback for entries
  stored before this existed.
- **Scroll preservation, two layers.** (1) The collapse toggle
  (`toggle-sidebar-collapse` in `app.ts`) saves `scrollTop`
  synchronously into `eu_sidebar_scroll` *before* adding the
  collapsed class, keeps a copy in the module variable
  `sidebarScrollBeforeCollapse`, and restores it on the next
  animation frame after un-collapsing (layout must settle first).
  The in-memory copy matters because the collapse itself clamps
  `scrollTop` and fires a scroll event — a plain
  read-`scrollTop`-at-un-collapse would read the clamped value.
  (2) The debounced scroll writer in `initSidebarMemory` now skips
  writes while the *desktop* rail is collapsed (the clamp would
  otherwise overwrite the good saved value with ~0, breaking
  reload-then-un-collapse). Mobile is exempt from that guard: the
  collapse class changes nothing there, so mobile rail scroll is
  real and still persists.
- **v0.0.9 regression guard re-verified, not re-fixed.** The
  unconditional collapse restore for left-default installs
  (`app.ts`, the block after `initSidebarResizer`) is untouched and
  still holds: the new harness reloads while collapsed and the rail
  stays collapsed (see test evidence, item (c)). No second fix was
  needed.

### Test evidence

- `cargo test`: **107 passed at baseline** (before this change).
  At the final run the tree showed **107 passed + 1 failed** — the
  failure is `schema::tests::ad4_v14_to_v16_adds_widget_history_and_backup_meta`
  in `backend/src/schema.rs`, the widget-history worker's new test,
  failing in isolation too; that file was being edited concurrently
  (mtime after this work's baseline) and was never touched by this
  section's changes (backend change here is `layout.rs` only).
  `cargo build` is warning-free for this change.
- Frontend: `npm install` + `npm run build` + `npm run typecheck`
  all clean.
- New harness `frontend/tests/collapsed-sidebar.test.mjs` (real
  headless Chromium, the `search-backnav.test.mjs` launch pattern —
  `pipe: true` + real Chrome from the puppeteer cache): **27/27
  PASS**. Before/after measurements, logged in at 1440×700 with 20
  seeded probe nodes (43 Bookmarks items): collapsed rail —
  `.side-user` `display: none`, 0px height (was a 69px block),
  0 bookmark item icons visible (was 45), 3 tree header icons at
  x-centres [48, 48, 48], spread 0 (was spread 143 expanded);
  Bookmarks `<details>` still `open: true` with its list
  `display: none`. Un-collapse — Bookmarks still open, 43/43 items
  back, scrollTop restored 80/80. Reload while collapsed — rail
  still collapsed, `.side-user` still hidden; un-collapse after the
  reload still restores scroll 80/80. Mobile 390px — logged in:
  user chip hidden, no Login button; logged out: Login button
  visible, labelled "Login", and clicking it opens `#login-modal`.
  One harness subtlety worth knowing: after un-collapse,
  Puppeteer's mouse can sit over a has-sub row and open its hover
  flyout, which moves that panel (6 `<li>`) to `<body>` — a naive
  descendant count then reads 37 instead of 43. That is pre-existing
  flyout behaviour, not lost data (moving the mouse away closes the
  flyout and the count returns to 43); the harness moves the mouse
  into `<main>` before counting.
- Regression harnesses, all green: `leftnav-persist` 13/13,
  `flyout-pencil` 6/6, `left-hero-search` 51/51,
  `browser-v007` 27/27, `browser-v008` 25/25. Note:
  `browser-v007`/`browser-v008` as committed use plain
  `puppeteer.launch` with no `pipe: true`, which fails at browser
  launch in this VM (hatch-chromium-sandbox "no network" error) —
  they were run from temporary launch-patched copies (real Chrome +
  `pipe: true`, same pattern as the new harness) and the copies were
  deleted; the committed files were not changed.
- Dev smoke (explicit `cargo build` first, `PORT=9999`, temp
  `DATA_DIR`): anon `/` 200, `POST /login` 303, logged-in `/` 200,
  logged-in `/admin/tree` 200. Served home HTML carries
  `data-tree-id="bookmarks"`, `"admin"`, `"my-bookmarks"` (no clones
  in the seed). All three new rules are present in the built
  `frontend/dist/app.css`.

### How to test it (by hand)

1. Log in, left mode, desktop width. Expand Bookmarks (it starts
   open). Click the collapse chevron in the sidebar head: the rail
   must show only icons — no user box at the bottom, no bookmark
   items, just one header icon per tree (Bookmarks, Administrative,
   My Bookmarks), all on one vertical line.
2. Click the chevron again: Bookmarks must still be expanded with
   the same items, and the sidebar must be scrolled to where it was.
3. Collapse, press F5: the rail must still be collapsed (not
   silently expanded), the user box still gone. Un-collapse: scroll
   position back again.
4. Rename a tree (pencil), reload: its open/closed state must
   survive the rename.
5. Mobile width (390px), logged out: the Login button must be in
   the rail and open the login modal. Logged in: the user chip must
   be gone from the rail, but the tree lists must still be there
   (tapping a tree header opens/closes its list).

### Files changed

- `backend/src/layout.rs` — `data-tree-id` on the four sidebar
  tree `<details>` (+ comment).
- `frontend/src/styles/app.css` — desktop collapsed rail hides
  `.side-user` and the tree lists; mobile rail hides only
  `.side-user .user-menu`, keeps Login, keeps tree lists (both
  decisions commented at the rules).
- `frontend/src/app.ts` — toggle handler saves/restores scroll
  (`sidebarScrollBeforeCollapse`); debounced writer skips
  collapsed-desktop writes.
- `frontend/tests/collapsed-sidebar.test.mjs` — new harness, 27 checks.

### 3. DNS/DHCP Cleaner — the full page

The v0.0.27 stub (seeded in-memory stale-lease list +
`/dns-dhcp-cleaner/api/check`) is now the full web version of
the PowerShell cleanup script (11 menu steps), at
`/dns-dhcp-cleaner` — logged-in only. It fetches DNS A + PTR
records and DHCP reservations + leases live from the DC / DHCP
server over WinRM (PowerShell → JSON), compares them in Rust,
and renders the findings in place. Schema **v16 → v17 (16
steps)**; the `dns_dhcp` top-level section holds the config +
run history. Full guide: `notes/DNS-DHCP-CLEANER.md`.

### Safety model (the point of the round)

1. **Every step except step 3 is read-only** (queries only —
   the page says so per step). Step 3 is the only mutating step
   and it never runs as part of a batch.
2. **Step 3: dry-run → confirm → one-by-one.** The dry-run
   shows exactly what would be created (IP, hostname, MAC,
   scope, description, failover target) and requires the admin
   to review the list; the confirmation modal states the count
   + the failover replication it will trigger and requires the
   admin to **type the scope(s)** and check **"I have a
   backup/snapshot of DHCP & DNS"** (both); execute then creates
   items one by one and a failure **stops the batch** ("stopped
   at item N"); `Invoke-DhcpServerv4FailoverReplication` runs
   **once at the end, only if every planned item applied**.
3. **Step 11 stays information-only** (DHCP re-import +
   ADSI-Edit notes rendered as a guide, snapshot warning
   prominent — never a button). The page header carries the
   script's warning: back up / snapshot DHCP & DNS before
   proceeding.
4. **Fail-closed fetch:** a failed fetch aborts the step with an
   error, never proceeds on partial data. "Fetched, genuinely
   empty" (`{"ok":true,"records":[]}`) is a different outcome
   from "fetch failed" (unparseable / non-zero rc / WinRM error).

### Gates (both must allow — semantics picked + documented)

- (a) **Apps row**: an explicit `"dns-dhcp-cleaner"` arm in
  `AppEntry::default_visibility` (homepage false, navbar anon
  false, navbar logged-in true) — deleting the row can never
  silently make the cleaner fully public (the `_` fallback is
  all-true). All-off → the Manage 404; not reachable for the
  viewer → `section_hidden`.
- (b) **AD switch + own switch**: a cleaner enable switch on
  `/admin/ad` (`AdFile::cleaner_enabled`, defaults on so an
  upgrade never suddenly hides the page) **and** the cleaner's
  own `enabled` flag in Settings. The page 404s unless both
  allow, and the 404 names which gate blocked (Manage / AD
  setting / own settings). One deliberate exception: the
  Settings API stays reachable for admins while the cleaner's
  own switch is off — otherwise the off switch would be a
  one-way door only a hand-edit of `admindash4.json` could undo.
- Every API handler checks `app_reachable` + both switches;
  config save and step-3 execute require admin.

### Design decisions

1. **Config all from the frontend, all in `admindash4.json`**
   (plaintext, homelab stance, labelled as such): domain, sites
   list (key, label, dns/dhcp server, zone1/zone2, network CIDR,
   per-site `excluded_prefixes` — config-driven, NOT the PS1's
   hardcoded per-site lists), active site, DNS + DHCP server
   lists (each DHCP server with a failover-group name), scan
   ranges, scopes, WinRM credentials (`use_ad_service_account:
   true` by default — reuses the AdFile username/password from
   `/admin/ad`; override username/password optional), ping
   concurrency/timeout. Seed is **placeholders only**
   (`example.local`, `dc01.example.local`,
   `dhcp01.example.local`, `10.0.0.0/16`, scope `10.0.1.0/24`) —
   the real hostnames/domains from the PS1 are never in the seed,
   docs, or tests. The page has its own Settings section (not
   buried in Manage) with add/remove/edit per server list, a
   "Test connection" button per server, and saves through the
   normal store + history/backup path.
2. **Steps as a webpage, in order**: the 11 steps as a step list,
   each with a Run button, live spinner + status
   (idle/running/done with counts/failed), results rendered in
   place (filterable tables: hostname/IP/MAC/zone/scope).
   Steps run one at a time on demand. "Run all (read-only
   steps)" runs 1, 2, 4–10 in order — step 3 never in a batch.
   Step 2 (the /16 scan) is a background job (spawn, return a
   job id, poll status — the souji pattern), chunked one WinRM
   call per /24 (a single WinRM call has a 15 s budget), with
   progress + elapsed time and a cancel flag checked between
   chunks. Step 1 chunks too (batches of ~100 per WinRM call).
3. **AngryIP deviation**: step 2 does NOT use AngryIP + choco
   install. It does a native ping sweep from the DC via WinRM
   PowerShell (`Test-Connection` jobs, 12 s wait per /24 chunk).
   Documented in the module header and the guide.
4. **Pure logic in Rust** (`apps/dnsdhcp/pure.rs`): duplicate A
   / duplicate PTR, A↔PTR cross-check with normalisation
   (lowercase, strip trailing dot, FQDN compare) — reporting a
   single wrong PTR too, unlike the PS1 — missing-reservation
   computation incl. 99-99-99 MAC generation + uniqueness
   checked against reservations AND leases across ALL scopes,
   scope from configured scopes by longest-prefix match (never
   /24 from the IP), stale reservations, active leases WITHOUT
   reservation (actually checked, fixing the PS1 bug), inactive
   reservations.
5. **Execution through the existing RemoteShell WinRM path**
   (`run_winrm` / `run_winrm_many`, now `pub(crate)`) — each
   step generates the PowerShell it needs from the config and
   parses structured JSON back. The executor is swappable: a
   test-only env flag `AD4_CLEANER_FAKE_WINRM=1` (read at
   startup in `Config`, documented as test-only, never on in
   production) wires a fake executor returning canned
   PowerShell stdout, so the page flow can be tested end to end
   in headless Chromium with no Windows box.
6. **Logging**: every step run (who, when, step, parameters,
   result counts, failures) goes into the run history in
   `admindash4.json` under `dns_dhcp` (`runs` array, cap 50,
   newest first — normal store data, not per-line telemetry)
   AND to server log lines (`[cleaner] …`). Findings stored in
   the run record capped at 1000, total always shown; a finding
   can be marked "reviewed" (persisted on the run record, via
   `POST /dns-dhcp-cleaner/api/runs/{id}/reviewed` — the server
   stamps each finding with its run id + index in `finish_run`,
   so job-aggregated findings still persist against the right
   run).
7. **Frontend**: `frontend/src/apps/dnsdhcp.ts` (new
   `dnsdhcp` entry in `build.mjs`, 16.0 KB bundle) — step list
   interactions, job polling, dry-run/confirm flow (a
   `<dialog>`; the shared `EUConfirm` cannot capture a typed
   scope + checkbox), filters, mark-reviewed. Follows the
   app's patterns (Manage cleanup filter pattern for the
   findings tables; per-page script tag like RemoteShell).
8. **Version bump to 0.0.28**: `VERSION`,
   `backend/Cargo.toml`, `frontend/package.json`, top-level
   README title, footers (via `EU_VERSION` from `VERSION`).

### PS1 bugs fixed (do not reintroduce)

Step 5 listed every active lease and never checked for a
reservation; step 9 only reported when the PTR count was > 1
(a single wrong PTR was invisible); the `fa` branch of step 9
tested a stale `$ptr_ip` from the previous iteration;
stub-MAC uniqueness was checked against leases in ONE scope
only; scope was derived by assuming /24 from the IP; step 3's
only guard was "exit if either list is empty", which is exactly
what a failed fetch looks like. Souji bugs dropped, not copied:
`reservations_have_options_set` keys its option map wrong;
`OLD_DOMAIN_ENTRIES` binds never happen;
`fetch_dns_ping_failures` returns duplicates;
`leases_with_no_reservations` skips NULL hostnames (here a
blank-hostname lease is still reported). Reused from souji
(sound): the Step enum + dispatch shape,
`derive_reverse_ip` / `fwd_has_rev_record`, duplicate
detection, the spawn-and-poll job pattern, ping concurrency via
batches, the export-script contents and CSV shapes.

### Test evidence

- `cargo test` in `backend/`: **127 passed, 0 failed, 0
  warnings** (was 107 at v0.0.27). New coverage: pure logic
  (`pure.rs`: duplicates, cross-check incl. single wrong PTR,
  missing-reservation incl. MAC generation + uniqueness across
  scopes, scope derivation, step-5 check), fake-executor tests
  (every export parses through the fail-closed path and
  exercises every finding kind), schema v16→v17 (fresh +
  upgrade + v11 seed through all steps). Three test
  expectations were wrong on first write and the code was
  right each time: the duplicate IP flags both A records in
  step 9, host-dup2 shares a reserved IP so it is not a missing
  reservation, and host-b/host-c are also active leases without
  reservations — the tests were corrected, not the code.
- Frontend: `npm install` + `npm run build` + `npm run
  typecheck` clean; `dist/dnsdhcp.js` 16.0 KB.
- New harness `frontend/tests/dnsdhcp-cleaner.test.mjs`
  (real headless Chromium, server with
  `AD4_CLEANER_FAKE_WINRM=1` + temp `DATA_DIR`): **32/32
  checks pass** — config save + test-connection, step-1
  read-only run (dead host 10.0.1.12), step-2 scan job (live
  no-DNS 10.0.1.40/41/99), step-3 dry-run (2 planned, lease
  MACs reused) + confirm modal (wrong scope refused, then type
  `10.0.1.0` + backup box → execute, both created + failover,
  run-history record), mark-reviewed persists, anon 404,
  config-off 404, AD-off 404 (each naming its gate), and
  re-enable through Settings / the AD form. One real bug found
  by the harness and fixed: the findings table put its header
  `<tr>` outside `<thead>`, so the browser auto-wrapped it in
  its own `<tbody>` and the data `<tbody>` was the second one
  (also fixed in the findings table). A second real bug: sync
  step responses returned findings before `finish_run` stamped
  run id/index on them — now the stamped copies are returned.
- Full frontend sweep after the round: **all 44 harnesses pass**
  (40 in the first sweep; the 4 failures were triaged, not
  hidden — `browser-v006` and `buttonboard-modal` failed only
  because stale test servers from the killed first sweep still
  held ports 9996/9997; `single-json` asserted schema v16 and
  was updated to v17 for this round's migration step;
  `v018-features` read the deleted `backend/src/
  widget_history.rs` — its two history checks now point at
  `model.rs` (`WIDGET_HISTORY_KEEP`) and `store.rs`
  (`update_cheap`, `reload_restored`), and its two other stale
  expectations were corrected to the current code: trees render
  `open` with a stable `data-tree-id` and `app.ts` restores the
  open/closed state from `eu_sidebar_open`, and the launch
  record goes through `update_cheap` + `h.insert(0, …)`). No
  production code changed for any of these four.
- A design trap
  found the same way: the cleaner's own off switch also blocked
  its Settings API, a one-way door — the Settings endpoints now
  stay reachable for admins while that one switch is off.
- Dev server (PORT=9999, temp `DATA_DIR`, explicit `cargo
  build` first): `/` 200, `/board` 200, `/widgets` 200,
  `/links` 404 anon (expected — links is logged-in-only by
  default), `/kanban` 200, `/help` 200, `/copypasta` 200,
  `/buttonboard` 200, `/admin/tree` 303 anon (redirect to
  login), `/api/search-index` 200; `/dns-dhcp-cleaner` 200
  logged in, 404 anon, 404 when the config switch is off,
  404 when the AD switch is off (each with its own message),
  200 again after re-enabling. Schema v17 on disk; widget
  history still in the single JSON.
- `scripts/download-assets.sh` + `scripts/check-icons.sh`
  pass (186 icons, 186 symbols). Both import scripts reproduce
  the documented counts (`import_admindash3.py`: tree 23,
  admin_bookmarks 2, tags 6 incl. #example, apps 8;
  `import_eudashboard.py`: tree 23, posts 1, widgets 2, kanban
  3 columns, users 4 incl. re-added `bob`, domain_users 1).
  `docker-compose.yml` parses OK (PyYAML; no `docker` binary in
  the VM, so `docker compose config` could not be run).
  Zip exclusions `*/target/*`, `*/node_modules/*`, `*/dist/*`.
- Sizes (DEV off, fresh seed): home page **153,662 bytes
  logged in / 90,208 anon** (v0.0.27: 153,830 / 90,425),
  `dist/app.js` 70,685 bytes (v0.0.27: 70,189),
  `dist/dnsdhcp.js` 16,402 bytes.

### Not verified in a real browser (Lock must run these)

The live-AD steps: test-connection per server, then step 1
read-only, then a step-3 dry-run — against his real Windows
box (see `notes/DNS-DHCP-CLEANER.md` "How to test it against
real AD" and `TODO.md`). **Snapshot every domain controller
first.** Also still unverified from earlier rounds: two-computer
SSE, Docker build, nginx CNAMEs, AD login (SSO), WinRM on a
real Windows box outside the cleaner, physical keyboard/mouse
drags, and the full Dockerfile script end to end.

### Files changed

- `backend/src/apps/dnsdhcp/mod.rs` (rewritten: page + API +
  gates + WinRM scripts + jobs + fake executor), `pure.rs`
  (new: pure comparison logic + tests)
- `backend/src/model.rs` (`DnsDhcpFile` + site/server/run
  types, `dns-dhcp-cleaner` visibility arm, visibility +
  config tests), `store.rs` (`dns_dhcp` section),
  `schema.rs` (v16→v17 + tests), `ad.rs`
  (`cleaner_enabled` + AD-page switch), `main.rs`
  (`AppState::dnsdhcp` + router), `config.rs`
  (`cleaner_fake_winrm` flag), `apps/remoteshell/mod.rs`
  (`run_winrm`/`run_winrm_many` now `pub(crate)`)
- `frontend/src/apps/dnsdhcp.ts` (new), `frontend/build.mjs`
  (`dnsdhcp` entry), `frontend/tests/dnsdhcp-cleaner.test.mjs`
  (new)
- `VERSION`, `backend/Cargo.toml`, `frontend/package.json`,
  top-level `README.md` (title + cleaner + schema v17)
- Docs: new `notes/DNS-DHCP-CLEANER.md`; `notes/README.md`,
  `notes/OPERATOR-GUIDE.md`, `notes/RUNBOOK.md`,
  `notes/WEBAPP-AS-A-PAGE.md`,
  `notes/WINDOWS-ACTIVE-DIRECTORY.md`,
  `notes/DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md`,
  `notes/ADMIN-BOOKMARKS.md`, `notes/MEMORY.md`, `TODO.md`,
  `notes/TODO.md`

### 4. Refactor — source into webapp folders

Moves only: no logic, schema, or VERSION change in this section
(verified: `cargo test` stayed 107 passed at every step, all 41
harnesses green, `dist/app.js` byte-identical at 70,189 through the
move). Each webapp now lives in its own folder, so a new webapp is
one folder to add and the five registration places from
`notes/WEBAPP-AS-A-PAGE.md` are the only core touchpoints.

#### Old → new path map

| Before | After |
| --- | --- |
| `backend/src/copypasta.rs` | `backend/src/apps/copypasta/mod.rs` |
| `backend/src/remoteshell.rs` | `backend/src/apps/remoteshell/mod.rs` |
| `backend/src/kanban.rs` | `backend/src/apps/kanban/mod.rs` |
| `backend/src/panels/board.rs` | `backend/src/apps/board/mod.rs` |
| `backend/src/panels/widgets.rs` | `backend/src/apps/widgets/mod.rs` |
| `backend/src/panels/links.rs` | `backend/src/apps/links/mod.rs` |
| `backend/src/pages.rs` (ButtonBoard block) | `backend/src/apps/buttonboard/mod.rs` (new) |
| `backend/src/pages.rs` (DNS/DHCP stub) | `backend/src/apps/dnsdhcp/mod.rs` (new; now the full page, §3) |
| `frontend/src/pages/copypasta.ts` | `frontend/src/apps/copypasta.ts` |
| `frontend/src/pages/remoteshell.ts` | `frontend/src/apps/remoteshell.ts` |
| `frontend/src/kanban.ts` | `frontend/src/apps/kanban.ts` |

`backend/src/pages.rs` shrank 2303 → 929 lines (home/help/
`search_index` + the shared `app_disabled`/`section_hidden`
helpers). `backend/src/panels/mod.rs` is now registry-only for the
home panels. Core files stay at `backend/src/` top level (no `core/`
folder this round — that would have re-pointed ~95 `crate::` uses
for no behaviour gain). Data-shape structs (`PostsFile`,
`WidgetsFile`, `KanbanFile`, the widget seed constants) moved into
`model.rs`, the single home of data shapes — `model.rs` still has
zero `crate::` uses — so core no longer imports types from an app
module. The widget constants moved first, because `schema.rs`
imports them and core must never depend on an app module.
`frontend/src/app.ts` stays the shared shell monolith (documented
as future work, not split this round). `notes/templates/
webapp-as-a-page/dns-dhcp-cleaner.rs` is now a pointer to
`apps/dnsdhcp/mod.rs`, not a second copy of the code; the minimal
template is `notes/templates/webapp-as-a-page/hello-webapp.rs`.
The three `notes/CHANGELOG-v0.0.27-fragment-*.md` worker-scratch
files are one-line stubs pointing at this changelog (their content
was assembled into the v0.0.27 entry). Historical records keep
their old paths on purpose (`notes/CHANGELOG.md` v0.0.27 history,
`notes/MEMORY.md`, `notes/exercises/exercise28/solution/`).

## v0.0.27 — 2026-11-28

Built from Lock's own v0.0.24 code (his v0.0.10–v0.0.24, handed back
for this zip), not from v0.0.9: the working tree had diverged hugely
— renamed trees, the ButtonBoard home section gone, left-default nav,
search scope per login state, schema v12, the `sas`/`operator` seed
account. Version was inconsistent in his tree (VERSION said 0.0.25,
Cargo.toml + package.json said 0.0.24); this round is 0.0.27
everywhere. Schema is now **v14** (13 steps): v12→v13 is the trees
registry + "New!" flag, v13→v14 appends the dns-dhcp-cleaner apps
row. **107 cargo tests pass** (baseline 95). The three worker
fragments this entry is condensed from are kept in the tree as the
detailed record:
`notes/CHANGELOG-v0.0.27-fragment-drag-search.md`,
`notes/CHANGELOG-v0.0.27-fragment-trees.md`,
`notes/CHANGELOG-v0.0.27-fragment-board-template.md`.

### 1. Docs accuracy review — the notes describe v0.0.27, not v0.0.9

The `notes/` in the tree was recovered from the v0.0.9 zip and was
stale in ways that matter. Every guide was re-read against the
shipped code and rewritten: schema v14 (not v7), trees are
Bookmarks (`tree`) / Administrative (`admin_tree`), the ButtonBoard
home section/app are gone (v0.0.14) but the `/buttonboard` page
exists (re-added v0.0.20), left-default nav (v0.0.13), search scope
defaults are BOTH Bookmarks (v0.0.20 changed the logged-in default
from Administrative), seed accounts `admin`/`admin`,
`editor`/`editor`, `sas`/`operator`, seed counts counted by script
(trees 23/23 nodes, admin_bookmarks 2, posts 1, widgets 3, apps 8,
tags 6, kanban 3 cols/4 cards, copypasta 0, RemoteShell 2 groups /
8 commands / 0 jobs). Two guides that were linked but missing now
exist: `notes/WINDOWS-ACTIVE-DIRECTORY.md` and
`notes/FUTURE-IDEAS.md`, plus the new
`notes/SYSTEM-ADMINISTRATOR.md` (backups, restores, and how to
recover a damaged JSON file — see §18).

### 2. Exercises — 52 of them, two tracks (`notes/exercises/`)

52 exercises, each as `exerciseNN/question/` (starter + README
stating the task) + `exerciseNN/solution/` (completed code + README
explaining the mechanism), with a top-level README (reading order,
what each group teaches, how to run/check each one). Track A (28):
Rust beginner (01–08) → Axum (09–16) → Maud/htmx (17–24) → a mini
admindash4-like page (25–28). Track B (24): TypeScript from zero
(29–33) → webpages via `python3 -m http.server` (34–39, 43–47) →
fetch/JSON + a tiny Python API server (40–42, 48–52). Every exercise
is self-contained (cd in, read README, run the stated command).
Verified by running, not by reading: Track A first/middle/last
(ex01, ex14, ex28) + ex16's full API round-trip, Track B first /
middle / last (ex29, ex40, ex52), all 24 Track B exercises through
`tsc`, all 28 Track A solutions through `cargo check`. Two real bugs
caught by that verification and fixed: axum 0.8 routes use `{id}`,
not the 0.7 `:id` spelling, and three `cargo check` errors in the
solutions. One intentional non-compile: ex03/question does not
compile (borrow-of-moved-value is the task — its README says so).

### 3. Webapp-as-a-page template + dns-dhcp-cleaner example

Adding a future page is now five places, each one line, documented
in `notes/WEBAPP-AS-A-PAGE.md` (the guide's first draft said three
places; the audit found two more that bite — the icon and the
search entry — and the guide now lists all five): (1) route in
`main.rs`, (2) page function in `pages.rs` reusing
`layout::shell`, (3) apps row in the seed AND `default_apps()`,
(4) icon arm in `layout.rs` `app_icon`, (5) search entry in
`pages.rs` `search_index` only if the page must be findable (an
apps row does NOT put a page in the search index). No wide refactor
to make it one place — additive + documented beats clever; the
guide says why. The template example is Lock's named
dns-dhcp-cleaner: a page with a form + a table + ONE API endpoint
(`POST /dns-dhcp-cleaner/api/check`, read-only — it reports whether
a hostname still resolves), wired in as a real page (route in
`main.rs`, apps row order 8 in the seed + `default_apps()`, icon
`network`, and a v13→v14 migration step that appends the row for
existing installs — the v10→v11 Button Board pattern). Logged-in
only, like RemoteShell. Its lease data lives in memory, not in the
single JSON store (a template must not grow the production schema
for every copy-paste; a restart re-seeds it). Verified live:
logged in 200 with the nav link and the three seeded leases, anon
404, `POST .../api/check hostname=localhost` → "still live".
Honest caveat: this sandbox's resolver answers every name (even
`.invalid`), so the "stale" branch is verified by code reading,
not by a live lookup — it fires on NXDOMAIN on a real LAN.
`notes/templates/webapp-as-a-page/` holds the copy-pasteable file.

### 4. Search back-nav: listbox stays open AND the text re-selects

Lock's report was half right, and the reproduction proved which
half. Two return paths, measured in real Chromium: (A) result in a
new tab → close tab → back — the listbox WAS open, same row, focused,
but the text was NOT selected (`selectionStart=7, selectionEnd=7`,
caret at the end). (B) same-tab Back via bfcache — value restored,
listbox open, same row, focused, but selection `4..4`. F5 selected
`0..4` but reset the row selection to 0. The mechanism: on a full
load the init path runs end to end (value restored, then
`autofocusHomeSearch()` focuses + `select()`s); on a back-nav the
page comes back from the bfcache, no script re-runs, so nothing
re-issues `select()` — and `reopenIfNeeded` never touched focus or
selection at all. Fix (`search.ts`): a sessionStorage key
`ad4_search_sel` (`{q, sel}`) saved on move/Enter, restored by
`run()` instead of resetting `sel = 0`; a new `restoreOnReturn()`
on persisted pageshow (clear `closedByUser`, restore the value,
`run()`, focus + `select()` with an rAF re-assert, guarded so it
never steals focus from a dialog or another field); a
`reassertSelection()` on window focus / visibilitychange. After:
both variants return selection `0..7` of 7, same row, listbox open,
focused. Harness `search-backnav.test.mjs`: **15/15**. The
"listbox is closed" half did NOT reproduce in top mode — reported
honestly; the fix still forces the re-open defensively.
Coordinator addition: `search_index` now ALWAYS emits `w` (1 =
new tab, 0 = same tab). Before, only new-window entries got a `w`,
and search.ts treats a missing `w` as "new tab", so NO result
could ever open in the same tab via Enter — the same-tab Back path
could only be exercised synthetically.

### 5. Board drag — the full audit, one drag story everywhere

Lock re-reported this after several of his own fix attempts, so the
audit covered the whole codebase first. Every reorder drag is
HTML5 DnD (the only pointer-based drag is modal dragging, a
separate system). The audit table (full version in the
drag-search fragment):

| Board | Root cause (measured) |
| --- | --- |
| Message board | Midpoint rule: the grip/title centre sits at frac 0.566 of a 74px post, so drops on a post deterministically landed *below* it; `dragleave` cleared the landing line on every child crossing |
| Widget board | Gap drop fired NO drop event — `rowOf(e.target)` is null in the measured 8px gap |
| Kanban | NO `dragenter` handler at all — all 4 drags failed pre-fix (`moves: []`, no drop). A capture-phase probe adding a `dragenter` preventDefault made the drop fire: the missing cancel was the whole cause |
| Panels (home) | Optimistic: DOM moved first, then save; on failure only a toast, DOM stayed moved (divergence); no `drop-before/after` styles exist |
| Manage Pages & sections rows | No `dragenter` — fast-drag starvation risk |
| ButtonBoard (`pages.rs`) | No `dragenter`; failure used native `alert()`; no confirm before move |
| Manage tree editor | No drag UI existed |

The one drag story now (`window.Ad4Drag`: `rowBelow`, `after`,
`setSlot`, `clearSlots`): (1) `dragenter` is ALWAYS cancelled over
a valid target (the Chrome rule the v0.0.6 fix already knew for the
board); (2) target row = the row under the pointer, or the nearest
row BELOW it (gaps belong to the row below); (3) slot by fraction —
under 0.35 before, over 0.65 after, middle band decided by drag
direction; (4) the landing is SHOWN while dragging (a 3px accent
line through the same computation the drop commits through); (5)
commit is server-confirmed, then re-render. Also found: dragover is
sparse in headless Chrome (1 in 12 events), so the line is
refreshed from dragenter as well as dragover. Harness
`board-drag-multi.test.mjs`: **22/22** — seven sequential board
drags (bottom→above top, FAST top→below last, onto a title top
edge, DOWN onto a grip → after with the landing line asserted
mid-drag, UP onto a grip → before, gap release, cross-boundary
onto a pinned post → refused + toast), four widget drags (incl.
the gap release that failed pre-fix), four kanban drags. Pre-fix
the same harness failed 10 of 17. Order asserted after EACH drag.
Coordinator additions: the ButtonBoard drag in `pages.rs` now
follows the same story (dragenter cancel via a shared `drawDrop`,
EUConfirm before the move, toast instead of `alert()` on failure);
and `model::place()` had a real bug underneath it — its no-op
check (`index == last || index == last + 1`, pre-removal `last`)
swallowed a downward move by exactly one sibling while the same
index inserted one slot too far when it did move. `place()` now
takes POST-REMOVAL coordinates (stated in its doc comment, both
clients send them — the tree client already did, the ButtonBoard
client converts its displayed-list index before POSTing), the
no-op is only `index == last`, and a test pins the down-by-one
move. Dead `cardBefore` removed (kanban); panels restore the DOM
order from a snapshot if the save fails.

### 6. Move button for Edit Items

The Edit Item modal has a Move control: one destination picker (a
`<select>` grouped by tree — Bookmarks / Administrative / My
Bookmarks / any clone — with the folders inside each) and a confirm
step. Same-tree moves use the existing `move_to`; cross-tree moves
run in ONE `st.data.update` closure (remove + insert atomically),
so a refused destination can never lose the node. Server
validation: no folder into itself/descendants, no moving the root,
destination must exist. The moved item keeps ALL its metadata
(URL, comments, secret/key, hashtag, New! flag + timestamp).
Moving INTO My Bookmarks converts the node to an owned
`UserBookmark` (folders with children refused). Fixed alongside:
the Clone/Delete footer buttons looked the node up in Bookmarks
even for Administrative items (missing `?tree=`). HTTP smoke:
cross-tree move → 200 with metadata intact; self/descendant
moves → 400. (Browser-harness coverage for Move is still open —
unit tests + these manual steps cover it for now.)

### 7. ButtonBoard "Open full Board by default"

New Manage setting (Site settings — it answers how the home
section renders, not whether the page exists):
`SiteConfig.buttonboard_open_full_default`, default ENABLED. Home
renders the first 12 Bookmarks + 6 Administrative tiles, extras
in a native `<details class="bb-home-more">` ("Show all (N
more)"), `open` when the setting is on; no JS. The expand/collapse
control remains for users who want the subset. Existing installs
get the enabled default via the serde default alone — no schema
step (proved by test: old JSON without the field loads `true`;
explicit `false` round-trips).

### 8. ButtonBoard modal: metadata + drag/resize

The board list (and back-button navigation, submodals, nested
lists) now shows the same metadata admindash3 showed and the
navbar shows: Title, Url, Comments, and the secret (logged in) or
a key (logged out) — not just the title. The server blanks secrets
deep for anonymous viewers but leaves the `extra.h = 1` flag, so a
key renders without the secret ever being sent. Styled in
`panels.css`; `#bb-modal` max-width raised to
`min(56rem, 94vw)`. Drag/resize never worked, measured: the inline
script runs before deferred `app.js` defines `Ad4Modal` (the guard
was always false), and `#bb-modal-title` lacked the `.modal-title`
class the delegated drag needs; resize was never wired. Fix in
`pages.rs`: `.modal-title` class added; the inline wiring retries
until `Ad4Modal` exists (50 ms poll, ~2 s), then `makeDraggable` +
`makeResizable`. Native-grip hit-test measured: the browser's own
grip owns the bottom-right ~16px, so the JS grip was enlarged to
28px — a drag from there resized 560×341 → 680×411 with the dialog
staying open. Coordinator addition: the delegated backdrop-close
in `app.ts` now ignores clicks in the bottom-right ~20px of an
open dialog (the native resize-grip release, not a dismiss) —
without it, dragging the native corner grip resized but closed the
dialog on release. Harness `buttonboard-modal.test.mjs`: **25/25**
(anon modal shows the URL + key and never the secret text; nested
Monitoring → Grafana URL, Back returns; logged-in row shows URL +
comments + the secret; modal drag moves it; resize 560→710 ×
341→431).

### 9. Search on the ButtonBoard page

When logged in, the searchbox now shows on `/buttonboard` too —
top-bar slot in top mode, hero in left mode — built from the same
search index `home()` builds (same scope, same secret rule).
`layout.rs` needed no change: the shell already keys the slot off
`search_index.is_some()`. Manage still passes `None` (the v0.0.7
"no search on Manage" rule intact — the harness asserts Manage
has no `#q`). Naming resolved: the "ButtonBoard page" is the
`/buttonboard` route (`buttonboard_page`, backed by the
Administrative tree); the ButtonBoard home section/app are gone,
`/buttonboard` is the board view.

### 10. "New!" flag

A MANUAL "Mark as new!" checkbox in the Edit Item UI with a
duration choice — 72 hours / 1 week / 2 weeks. Nothing else ever
sets it: editing/saving a URL never sets it, a plain edit+save
leaves a live flag untouched; unticking clears it explicitly.
Storage: `Node.is_new`, `new_set_at` (RFC 3339), `new_duration_hours`
— serde defaults, skipped when empty. Expiry is computed
(`is_new_active()` = now < set_at + duration); the render path
calls it, so an expired flag can never render. Opening the Edit
form clears an expired flag from the file but remembers
`was_expired` first, so the "has expired" note still renders. The
badge shows in the navbar (topnav + sidebar), the Manage list, the
ButtonBoard top-level tiles, the home-panel tiles and the folder
modal rows (the modal JS computes the same expiry from the
serialised fields); the Edit UI shows "New until <date>".
Schema step v12→v13 touches no node (registry only — see §11).
Harness `new-flag.test.mjs`: **12 passed** (+1 pending at the
time, now landed: the ButtonBoard badge).

### 11. Tree rename + clone

Manage lets an admin rename "Bookmarks" and "Administrative" —
a pencil next to the tree name in the nav (topnav trigger +
sidebar summary, admin-only, covered by the existing `.nav-edit`
guard) AND a "Tree name" field on the Manage Trees tab — and clone
a whole tree (default "Bookmarks2"), which appears as another tree
in Manage Trees and in the nav. Clones can be deleted (confirm
modal); built-ins can be renamed but never deleted. Tree model
(the minimal change): the registry is ONE field, `trees:
Vec<TreeEntry>`, on the Bookmarks `TreeFile` (`tree.trees` in the
JSON). The two built-ins keep their nodes in the existing `tree` /
`admin_tree` keys (registry entries carry `nodes: []` + a
`nodes_key`); only clones carry their nodes inside their entry.
Existing installs keep working: the v12→v13 migration just adds
the two built-in entries; nothing moves. Clone deep-copies with
fresh ids throughout (`clone_detached`) and inherits the source's
nav visibility (`admin_only`). Undo = delete the clone.
Follow-up (not this round): the canonical home for the registry
is a top-level `trees` key on `AdmindashData` — mechanical,
helpers move unchanged. Coordinator additions: cloned trees now
render in the ButtonBoard page (sections + home-panel tiles +
folder-modal rows via a `clones` map in `#bb-tree-data`), in the
search index (with `tr: "clone:<id>"` so the pencil opens the
clone's editor — app.ts `editNodeFromSearch` learned the
`clone:` form), and in the ButtonBoard drag (tree names and the
`?tree=clone:<id>` query). Harness
`tree-rename-clone.test.mjs`: **15 passed**. One unreproduced
observation from the round: a first run showed a "Links2" label
in a final nav read; runs 2–3 and the HTTP-level probe are clean
— treated as a one-off read flake, flagged here in case Lock
ever sees it again.

### 12. My Bookmarks as a real tree

(a) Left-nav styling matches Bookmarks/Administrative exactly —
same 34px rows, same label x (spread 0.0). Two real alignment bugs,
found by measuring: the shared reset `ul.user-bookmarks-list
{ padding: 0 }` (specificity 0,1,1) beat `.side-bookmarks-list`
(0,1,0), putting labels 12px left (fixed with
`ul.user-bookmarks-list.side-bookmarks-list`); and the 40px
`.icon-btn` action buttons stretched rows to 40px even at opacity
0 (sized to 28px inside bookmark rows). The ＋ Add button is its
own row, so adding never disturbs alignment. (b) My Bookmarks
appears in Manage as a tree tab with the same edit/clone/delete
actions. (c) It appears in TOP-nav mode too, as the "Mine"
dropdown with a header row (label + ＋ Add) over the same flat
`.tree-row` list as the sidebar — before, the old "Mine" panel
embedded the whole sidebar section inside the flyout, so its rows
never got the tree-row layout. Per-user verdict: it STAYS
per-user (`UserBookmark.username` filter + ownership checks
everywhere); tree-ification is presentation, not a data-model
merge — the harness's anonymous check proves no leak. Known
pre-existing behaviour: which nav carries the section is decided
server-side from `navbar_position` — one nav per render, the other
appears after a full reload. Harness
`mybookmarks-topnav.test.mjs`: **10 passed**.

### 13. Manage > Trees drag

New `initTreeDrag()` in `manage.ts`: a ⠿ grip on each tree row
(re-applied after htmx swaps); the slot uses the shared drag
story (§5) — a folder row's middle band (0.33–0.67 of the visible
row rect) means 'into'; the indicator is an inline box-shadow
line (before/after) or outline (into) on the row; self/descendant
drops refused client-side; a confirm modal ("Are you sure you
want to move “X” above/below/into “Y”?") before anything commits.
Commit uses the existing endpoints (`/down` for down-by-one,
`/place` otherwise, `?tree=` preserved); the fresh `#tree` is
swapped in, ancestors expanded, moved row flashed. Harness
`tree-drag-move.test.mjs` (jsdom, 23 checks): **all passed**,
incl. cancel leaves the order unchanged and descendant-drop
refusal.

### 14. "Run in sandbox..." → "Render view in sandbox iframe..."

Renamed everywhere: the workbench button label + its `title`
attribute, the history log message, and the docs (operator guide,
TODO lists). No "Run in sandbox" remains in any `.rs` / `.ts`
source file. The RemoteShell "▶ Run" buttons are a different
feature, not this button.

### 15. Widget render modal: preview + console first, gated by login

Before: toolbar → code editors → preview → console, and a
logged-out visitor saw the code and could Run it. After: preview
→ console → (logged-in only) toolbar → code editors. Logged-out
shows ONLY preview + console, preview first, console second;
logged-in shows all four in the same top order. The gate is
`v.logged_in()`, not `editable`. The alert shim is untouched
(`initWidgetWorkbench` is all `?.`-guarded; `buildWidgetSrcdoc`
is only reached from Run / live typing, which do not exist for a
logged-out visitor). Harness `widget-modal-gating.test.mjs`:
**13/13**.

### 16. Seed cleanup: #example + Manage cleanup UI

(a) `#example` added to all sample/seed data: 44 tree nodes (22 +
22, the 2 dividers skipped), 4 kanban cards, the site tags list,
and — coordinator addition — all 3 seed widgets and the welcome
board post (`Widget`/`Post` gained a `tags: Vec<String>` serde-default
field for exactly this). Left untagged deliberately: the 2
`admin_bookmarks` (real migrated entries, not examples). (b) Manage
→ Trees has a cleanup filter on every tree tab (including My
Bookmarks): free text (name / comments / URL) + one hashtag.
Picking `#example` selects the matching seed items; "Delete all N
matching" (or per-item delete) asks "Are you sure you want to
delete?" in the shared confirm modal. Deletes go through the
NORMAL store + history path — no bypass. The filter is a plain
server-side GET form on purpose (no `manage.ts` change — the live
section filter is a different search and the two must never fight
over the input). HTTP smoke: cleanup-delete → 200, item gone.

### 17. Left-nav persistence

Verdict: the v0.0.9 fix was BACK (the bug had returned). The server
never renders `sidebar-collapsed`; the restore lived only inside
`applyNavPosition()`, called only when a stored nav choice differed
from the server default — so server-default-left + no stored choice
never restored the collapse. Fixed: unconditional restore in left
mode after the stored-nav block. Trees were partially broken too:
`initSidebarMemory` persisted `eu_sidebar_open` but only ever
*opened* trees, never closed them — now an existing stored value
is applied exactly (even `"[]"`); absent key keeps server
defaults. Same keys reused, no new key. Harness
`leftnav-persist.test.mjs`: **14/14** (collapse sidebar + collapse
Bookmarks → reload → both restored; expand → reload → both
restored). Note for the harness reader: the collapse control is
`.side-collapse`, not `#nav-toggle` (which switches nav position).

### 18. Backup restore check (schema v14)

PASS, byte-identical — re-run by the coordinator at v14 after the
v13→v14 step landed (the board worker's v13 check is in its
fragment). Backup `20261128-...` sha256 matched the pre-mutation
live file; after mutating the title, restore returned 303 and the
live file sha256 matched the backup again, title back to
"admindash4", trees `[bookmarks, admin]` intact. No drift, so
`backup.rs` was not changed.

### Dockerfile homework (from Lock's TODO.md)

- **Node/npm in the offline tar: verified, and a real bug fixed.**
  The script already claimed to copy Node, but it did `cp -a
  "$npm_modules_root/."` — copying npm's whole parent dir. On
  non-Debian layouts npm lives somewhere else (here:
  `/opt/hatch-image/bin/npm-package/...`), so the staged `bin/npm`
  wrapper pointed at a nonexistent `lib/node_modules/npm/bin/npm-cli.js`.
  Fixed: the script copies npm's own package dir to
  `lib/node_modules/npm`, copies only Debian-style sibling packages
  named in npm's own `package.json` dependencies,
  `--no-preserve=ownership` (plain `cp -a` aborts under `set -e`
  when it cannot chown), refuses export when `cargo`/`rustc` are
  missing, and smoke-tests the staged `node`/`npm` before tarring.
  Verified by simulation (the full script needs Docker): stage →
  tar → extract into a fresh home → fresh shell after
  `enable-bash.sh` gives `cargo 1.100.0`, `rustc 1.100.0`, `node
  v24.22.1`, `npm 10.9.4`. Not testable here: the full Docker
  build, Fish auto-load, the Debian sibling path, `npm ci --offline`
  from the exported cache.
- **Rename done:** every `rustenviron` → `rustnpmenviron` in the
  script, README, and notes (tar filename, variable names, docs).

### Favicon

`scripts/make-favicon.py` now runs to a default `favicon.ico`
(8,095 bytes, ICO 16/32/48/64) + `apple-touch-icon.png` in
`frontend/static/`, served at `/static/favicon.ico` and
`/favicon.ico` — so the browsers' default `/favicon.ico` request
no longer 404s. The site's configured default is unchanged:
`site.favicon_url` still defaults to `/static/icons/home.svg`
(`default_favicon_url` in `model.rs`), and "Reset default" in
Manage writes `/static/favicon.ico`. No conflict with the v0.0.19
upload feature: uploads live in `data/uploads/favicons/` and
`site.favicon_url` still picks the uploaded one; the generated
file is only the on-disk default.

### Verification (this round)

- `cargo test`: **107 passed, 0 failed** (baseline 95; +12 this
  round), **0 warnings** in both `cargo build` and `cargo test`.
  Four pre-existing warnings fixed on the way: `board.rs` had a
  duplicated `#[test]` on `file_attachments_and_orphans` (which
  registered that test twice — the old "107" included the
  duplicate) and `html_to_text_and_upload_refs` was a test fn
  missing its `#[test]` (dead code, never run — it now runs and
  passes); `model.rs` `default_tree_registry` and
  `move_node_between` are used only by tests, so they are
  `#[cfg(test)]` now. Frontend `npm run build` + `npm run typecheck` clean.
- Harnesses: all 41 `frontend/tests/*.test.mjs` run sequentially
  with `env -u PUPPETEER_EXECUTABLE_PATH` — **41/41 pass** on the
  final run (see "Verification fixes" below for the three that
  first failed on stale servers). New ones: search-backnav 15/15,
  board-drag-multi 22/22, tree-drag-move 23 checks,
  widget-modal-gating 13/13, leftnav-persist 14/14,
  buttonboard-modal 25/25, new-flag 12, tree-rename-clone 15,
  mybookmarks-topnav 10; the older suites green. Three
  pre-existing static-grep harnesses had stale expectations and
  were fixed to match the shipped code (v017: the launcher label
  never had a literal "▶" glyph, the Run label is the §14 rename,
  the admin guard is two lines not one; v018: the history-panel
  guard is two lines, the run-event message is the §14 rename, and
  the missing `notes/SYSTEM-ADMINISTRATOR.md` now exists; v019:
  the Dockerfile copy line is the fixed npm-package copy).
  Five old harnesses fail at launch in this sandbox only (the
  hatch-chromium-sandbox wrapper has no network here — run with
  `env -u PUPPETEER_EXECUTABLE_PATH`); v015-editor/v015-search
  must run from `frontend/` (relative `dist/` paths).
- Dev-server smoke (PORT=9999, explicit `cargo build` first,
  STATIC_DIR=frontend/dist): `/`, `/board`, `/widgets`, `/links`,
  `/kanban`, `/help`, `/copypasta`, `/buttonboard`,
  `/dns-dhcp-cleaner` (200 logged in, 404 anon), `/admin/tree`,
  `/api/search-index` all 200; clone Bookmarks→Bookmarks2 via
  Manage (303, registry gains the clone with 7 top-level nodes),
  `/buttonboard` renders its section, search index carries
  `tr: "clone:<id>"`, shortcut G add still 303 (v0.0.9 guard),
  backup→restore byte-identical at v14 (see §18).
- `scripts/download-assets.sh` + `scripts/check-icons.sh` pass
  (186 icons, 186 symbols); both import scripts run cleanly —
  `import_admindash3.py` with the documented command is now a
  no-op against the current seed, and `import_eudashboard.py`
  reproduces the eudashboard2-side counts (tree 23, posts 1,
  widgets 2, kanban 3 cols, users 4, domain_users 1, apps 8 kept,
  tags kept incl. #example) with the §16 `example` markers
  carried over (see "Verification fixes" for the two bugs found
  and the known drift left alone). Zip exclusions
  `*/target/*`, `*/node_modules/*`, `*/dist/*`.
- Sizes (measured on the final build — the extracted-zip
  server, PORT=9998, fresh login): home page **153,830 bytes
  logged in / 90,425 anon**, `dist/app.js` 70,189 bytes,
  `dist/app.css` 45,509, `dist/panels.css` 18,951. (An earlier
  draft of this entry said 90,425 logged in / 36,144 anon —
  those were measured against a misconfigured smoke server
  (no STATIC_DIR, so the page shipped without its static
  assets) and a stale session cookie from before a restart, so
  the "logged-in" read was really anonymous. The numbers above
  are from a fresh login against a correctly configured server.
  The board worker's 152,441-byte home figure was the same page
  on its scratch copy with slightly different state. Up from
  81,906 in v0.0.9 — the growth is the bigger nav/search index
  and the inlined styles for the new panels.)

### Verification fixes found on the way (coordinator)

Three things the verification pass itself caught and fixed — they
are not v0.0.27 features, but they would have bitten Lock next:

- **Warnings to zero.** `cargo build` and `cargo test` both had
  warnings (see the Verification section). Fixed, not hidden.
- **`scripts/download-assets.sh` could destroy the icon sprite.**
  The sprite assembly always rewrote `frontend/static/icons.svg`
  from the individual `*.svg` files — but those files are NOT in
  the tree (excluded from zips by design). On an offline run every
  download failed and the script wrote a 69-byte, 0-symbol sprite
  over the good 186-symbol one (caught by `check-icons.sh` right
  after). Fixed: assemble to a temp file and only replace the
  sprite when the new one has at least as many symbols as the old
  one; otherwise keep the old and warn. The final
  `check-icons.sh` call also ran via `[ -x … ]`, which always
  skipped it (the script is not +x in the tree) — it now runs via
  `bash`. Re-ran: 186 downloaded, 186 symbols, check-icons OK.
- **Stale-server cross-talk in the harnesses.** Three harnesses
  failed in the full-suite run and the cause was NOT the app: a
  harness killed mid-run (timeout, crash) orphans its server on
  its fixed port, and the next run silently tests THAT server's
  data. The evidence: a stale server on 9997 (from an earlier
  run) kept the first login's session across browser-v006's
  "restart", so the second login found Log-out buttons instead
  of a form; a stale server on 9996 served old data, so
  buttonboard-modal saw an empty home tile list; and the
  tree-rename-clone run on 9999 talked to the coordinator's own
  smoke server, which already held a "Bookmarks2" clone — so the
  delete check saw a clone that was never the harness's. Fixed:
  the three harnesses now refuse to start if their port already
  answers (`assertPortFree`, with the exact kill command in the
  message) and SIGKILL their child synchronously on process exit
  (a node killed by timeout never runs its finally blocks). All
  three pass individually and in the suite after the fix. This
  also explains the trees worker's "Links2" flake — the same
  cross-talk, not a read flake: a stale server's data carried a
  "Links2" clone from an earlier run.
- **Import scripts.** `import_admindash3.py`'s default
  `--target` was `tree` (public Bookmarks) while its own header
  says the buttons merge into `admin_tree` — running the
  documented command duplicated all 7 groups + 16 entries into
  the public tree. Default is now `admin_tree`. Its update path
  also overwrote `tags` wholesale, stripping the v0.0.27
  `example` marker on every re-import — tags are now unioned on
  update. `import_eudashboard.py` now carries the `example`
  marker from the base onto rebuilt tree nodes/posts/widgets/
  kanban cards by id (verified: tree 22/22, post, both widgets,
  all 4 cards). Known drift left alone on purpose:
  `import_eudashboard.py` still re-adds `bob` to `users` (its
  v0.0.3 model; the seed has admin/editor/sas since v0.0.16),
  rebuilds widgets from the eudashboard2 side only (2, the seed
  has 3), and writes `schema_version: 1` (the runtime migrates
  to v14 on boot, by design) plus an empty `buttonboard` key
  the seed does not have. Also fixed: a `SyntaxWarning`
  (`\*` in the scp docstring line).

### Not verified in a real browser

Rail flyouts with a real mouse; physical keyboard/mouse for the
shortcut and drag flows (harnesses use synthetic input); the `d`
shortcut on a real keyboard; brand tint by eye in both themes;
search-at-the-right felt by hand at narrow widths; hero search by
eye at 1440px and ~320px + felt scroll-into-view; grey hidden
treatment by eye; upload progress by hand; Ctrl+Enter Ready→Done
by hand; star gold by eye in both themes; SSE reconnect + two
computers live; 25s heartbeat; flyout pinning with a real mouse;
card header at ~320px; widget alert popup on a real click;
RemoteShell wizard/dialogs by hand; Manage search + floating bar
by hand; flyout delay felt by hand; modal drag with a real
pointer; physical CopyPasta keys + real-clipboard paste; WinRM on
a real Windows box; Docker build; nginx CNAMEs; AD login; the
full Dockerfile script end to end; Fish auto-load; the Debian
sibling-copy path; `npm ci --offline` from the exported cache;
Move (§6) + cleanup (§16) browser-harness coverage (unit tests +
manual steps cover them for now). All in `notes/TODO.md` §0
(Lock's test list).


## v0.0.9 — 2026-11-23

The left-nav head is home-first with a labelled Toggle, the collapsed
icon rail is one straight line, and the shortcut-add "Save failed
(404)" is fixed — twice over, because it turned out to be TWO bugs:
the browser never posted to `/admin/shortcuts` at all (a `<select
name="action">` shadowed the form's `action` attribute, so the POST
went to `/admin/[object%20HTMLSelectElement]`), and even with the
right URL the multipart `FormData` body would have come back 415
from axum's `Form` extractor. Schema stays v7 (no data-model
change), 76 cargo tests.

### 1. Left-nav head — home first, Toggle second, labelled

Lock's screenshot of v0.0.8 showed the v0.0.7 two-line head still
looking wrong in left mode: the toggle on row 1, the brand below it,
and no label saying what the toggle is. The head is now home-first:

- Row 1: the brand/home link — home icon + the full "admindash4",
  no truncation.
- Row 2: the nav-toggle button, now with a visible text label
  "Toggle" next to its icon (tooltip stays "Switch to top bar"),
  and the collapse "<" button at the right end of row 2
  (`margin-left: auto`).

The label shows ONLY in left mode (expanded, ≥861px): in top mode
the toggle stays icon-only, and the top bar is untouched. The
implementation is CSS `order` only — the DOM order in `layout.rs`
is already brand, toggle, collapse, so no markup reordering was
needed — plus a real `<span class="nav-toggle-label">Toggle</span>`
text node inside `#nav-toggle` (a real node, not a `::after`, so
screen readers and the harness see it). One wrinkle found while
doing this: `#nav-toggle` is NOT one node moved between bar and
sidebar, as the v0.0.7 notes claimed — `app.ts` removes the sidebar
copy on switch-to-top and builds a fresh copy on switch-to-left, so
the label span went into all three sites (topbar copy, sidebar-head
copy, and the JS-created copy in `ensureSidebarToggle`).

Measured in real Chromium (`browser-v009-nav` 30/30): brand
y-centre 38.0, toggle y-centre 74.6, collapse y-centre 74.6 (same
row 2); toggle `innerText` is `"Toggle"`, button width 97.3px
(was a 40px icon button); tooltip still "Switch to top bar". Top
mode unchanged: brand and toggle share y-centre 48.4, toggle
`innerText` is `""`, label `display: none`.

### 2. Collapsed rail — one straight line

Lock's second screenshot: after clicking "<" to collapse the
sidebar, the icons did not line up — the System expanded list's
children sat at a different x-offset from the app icons. Root
cause: the collapsed-rail rules centred `.side-link` and
`.tree-row > a` rows, but the nested `.tree` container kept its
indent (`.tree .tree { margin-left: 1.4rem; border-left;
padding-left: .6rem }` from `panels.css`), so every nested System
child was shifted right by the indent. The fix zeroes ALL tree
nesting offsets inside the collapsed sidebar (nested `.tree`
margin/border/padding, `.side-bookmarks-list` padding, section
header padding) and centres every row type — app links, System/Admin
top-level items AND their expanded children, widget rows, the Search
button, the user chip, Login, the head buttons — in both the desktop
collapsed rail and the mobile ≤860px rail.

Measured in real Chromium: desktop rail, logged in — 21 icons, every
x-centre exactly 48.00 (spread 0), sidebar centre 48; mobile rail,
390px — 14 icons anon / 21 logged in, all x-centre 44.00 (spread 0);
no horizontal overflow in the rail (sidebar scrollWidth 62 =
clientWidth 62). The expanded System list in collapsed mode renders
its children as icons on the same axis, not as an indented sub-list.

Two pre-existing bugs found by the harness and fixed in the same
round (both documented in the code, both predate v0.0.9):

- **Collapsed rail silently expanded on reload** (left-default
  installs): init only called `applyNavPosition` when the stored
  position differed from the server render, so a collapsed rail
  re-expanded on every navigation/reload. Init now restores
  `sidebar-collapsed` on every load in left mode.
- **System/Admin header chevron visible on the mobile rail**: the
  `.side-bookmarks summary … .tree-toggle` rule (specificity
  0,3,1) beat the mobile hide rule `.sidebar .tree-toggle
  { display: none }` (0,2,0). The redundant `display: flex` was
  removed (base `.tree-toggle` already sets it), so expanded mode
  is unaffected.

### 3. Shortcut add — the 404 was real, and the 415 was a second bug

Lock's report: Manage → Keyboard shortcuts → Key `G`, Action "Go
to CopyPasta", Label `Gpasta`, On checked → "Save failed (404)",
and the browser console said "Failed to load resource: the server
responded with a status of 404 (Not Found)".

**The v0.0.8 reproduction was wrong, and this round does not repeat
it.** The v0.0.8 coordinator "reproduced" with `curl -d`
(`application/x-www-form-urlencoded`) and got 400/303, concluding
no 404 exists. That tested the wrong request two ways: it posted to
the right URL (the browser never did) with the wrong encoding. A
browser-form bug must be reproduced with the browser's actual
request — real Chromium, real submit-button click, network capture
— never with `curl -d`. Standing rule for future rounds, recorded
here so it is not repeated a third time.

**Real-Chromium capture BEFORE the fix** (admin/admin,
`/admin/tree`, Key=G / Action=Go to CopyPasta / Label=Gpasta / On
checked, real submit click):

- Requests to `/admin/shortcuts`: **none — zero.** The POST never
  reached the endpoint.
- 404 on the wire: `404 /admin/[object%20HTMLSelectElement]` (plus
  the pre-existing `404 /static/favicon.ico`, see §4).
- Toast: `New shortcut: Save failed (404).` Inline error: the
  fallback `Save failed (404).` — axum's 404 body is empty, so
  there was no server message to surface.

**Mechanism (proven, not inferred):** both shortcut forms contain
`<select name="action">` (`admin.rs:799` row-edit, `:838` add). In
browsers a form control named `action` shadows the form's `action`
IDL attribute, so `fetch(form.action, …)` in `submitManageForm`
received the `<select>` element, coerced it to
`"[object HTMLSelectElement]"`, and POSTed to
`/admin/[object%20HTMLSelectElement]` → axum 404. The shadowing
reproduced live a second time inside the harness itself:
`f.action.includes(…)` threw `includes is not a function` on a
row's save form. The node harness never caught it because its
`FakeForm.action` was a plain string.

**The 415 is the latent second bug** (the parent's live curl result
on v0.0.8): even with the right URL, `new FormData(form)` sends
multipart/form-data and axum's `Form` extractor rejects it — `415
"Form requests must have Content-Type:
application/x-www-form-urlencoded"`; the same fields urlencoded →
303. Fixing only the URL would have turned Lock's 404 into a 415.
The changelog does NOT claim the 415 *is* the 404: the capture
proves they are two distinct bugs, and both are now fixed.

**The fix (frontend only, 2 source files):**

- `frontend/src/pages/manage.ts` `submitManageForm` — the one
  fetch call, two changes: (1) URL is
  `form.getAttribute("action") ?? ""` instead of `form.action`
  (never shadowed; `app.ts:3339` already uses this pattern);
  (2) body is `FormData` → `URLSearchParams`, string values only,
  with `Content-Type: application/x-www-form-urlencoded` (the exact
  pattern `kanban.ts` already uses). File-input audit: no
  `data-manage-fetch` form contains a file input — the page's only
  one is the restore form (`admin.rs:710`), which is deliberately
  NOT intercepted and posts multipart to a `Multipart` endpoint —
  so a `File` value would be skipped, never sent as
  `"[object File]"`.
- `frontend/src/app.ts` nav-radio change handler — the same two
  changes. The site form has no `action` field today, but this
  handler posted the same multipart body to `/admin/site` (a `Form`
  endpoint), so it would 415 on every radio pick in a real browser.
- No server change: the `Form` extractor rejecting multipart with a
  clear 415 is correct behaviour; the client was sending the wrong
  encoding. Error surfacing needed no change either — the handler
  already reads `r.text()` and shows it inline + toast.

**Real-Chromium capture AFTER the fix:**

```json
{ "method": "POST", "url": "/admin/shortcuts",
  "contentType": "application/x-www-form-urlencoded",
  "bodyHead": "key=G&action=go-copypasta&label=Gpasta&enabled=on" }
{ "url": "/admin/shortcuts", "status": 303, "body": "<no body — redirect>" }
```

No `/admin/*` 404 anywhere in the whole harness run. End to end
(`browser-v009-shortcut` 27/27): toast `New shortcut saved ✓`,
the new row appears in the table
(`{ action: "go-copypasta", label: "Gpasta", enabled: true }`),
`/api/shortcuts` lists
`{"key":"G","action":"go-copypasta","label":"Gpasta","enabled":true}`,
and **Shift+G navigates to `/copypasta`**. One behaviour to know:
the stored key is `"G"` and bare letters are case-sensitive by
design (`"T"` is Shift+T, `"t"` is a plain t — same as the default
T binding), so a plain lowercase `g` correctly does nothing; if
Lock presses lowercase `g` and expects navigation, the key must be
stored as lowercase `g`. Precedence still holds: on the CopyPasta
page `d` opens the delete-all confirm (page-local wins, closed via
Cancel in the harness without deleting), and `g` is claimed by no
page-local handler there (`copypasta.ts` claims `?`, `c`, `n`, `d`,
`j`, `k`, arrows only), so Shift+G fires the global there too.
Duplicate G → `“G” is already used by “Gpasta” (…)` inline under
Key + `.field-error` + toast, no reload, still exactly 1 G row;
`Esc` → `“Esc” is reserved (…)` inline, no reload.

**Audit of every other `data-manage-fetch` form** (all via real
submit-button clicks in Chromium):

| Form → endpoint | Verdict |
|---|---|
| Add shortcut → `POST /admin/shortcuts` | FIXED (404 URL + multipart) |
| Shortcut row edit → `POST /admin/shortcuts/{id}` | FIXED (same two bugs; verified with the T row relabel) |
| Shortcut delete → `POST /admin/shortcuts/{id}/delete` | CONFIRMED-OK (worked pre-fix: no `action` field, no `Form` extractor; now urlencoded too) |
| Shortcuts reset → `POST /admin/shortcuts/reset` | CONFIRMED-OK (verified reset restores exactly the 4 defaults) |
| Site settings → `POST /admin/site` | FIXED (multipart → 415 in a real browser pre-fix; now urlencoded + toast) |
| Pages & sections → `POST /admin/apps` | FIXED (same 415; now urlencoded + toast) |
| Backup now → `POST /admin/backups/now` | CONFIRMED-OK (no `Form` extractor; now urlencoded, navigates to `?backed_up=`) |
| Nav-position radios → `POST /admin/site` (app.ts) | FIXED (multipart → 415 pre-fix; now urlencoded, no failure toast) |
| Theme picker → `POST /admin/theme` | CONFIRMED-OK (already urlencoded via `URLSearchParams`) |
| Link-tree / Users forms (htmx `hx-post`) | CONFIRMED-OK (htmx sends urlencoded by default; the only `enctype="multipart/form-data"` in the codebase is the restore form) |
| Restore form (file input) | CONFIRMED-OK, untouched (plain multipart POST to a `Multipart` endpoint, deliberately not intercepted) |

The encoding half was NOT shortcut-specific: in v0.0.8 every
`Form`-extractor Manage endpoint (site, apps, shortcut add/edit)
415'd in a real browser; only the shortcut forms additionally
404'd. All are fixed by the one `submitManageForm` change.

**Regression tests:** `browser-v009-shortcut.test.mjs` (27 checks,
two clean runs) posts the Manage form the way the browser does —
real Chromium, real submit-button click, the page's own JS — and
asserts success (303, toast, row, API, key navigation), and it
prints the POST capture block on every run, pass or fail.
`manage-save.test.mjs` 60/60 (5 new v0.0.9 checks): its fake form
now models browser truth (`FakeForm.action` getter returns the
`<select name="action">` when present; fake `FormData.forEach`;
asserts the add posts to `/admin/shortcuts` as urlencoded with
`key=G&action=go-copypasta`). The same fake-FormData fix was
applied to `manage-flash.test.mjs` (it crashed on the new
`fd.forEach` call — its stub `FormData` had no `forEach`; now
36/36). No server-side multipart test was added: the chosen fix
layer is the client, and the server correctly rejecting multipart
with a clear 415 is intended behaviour.

### 4. Known limit, out of scope

The favicon 404 is pre-existing: `layout.rs` links
`/static/favicon.ico` but no such file exists in `frontend/dist`
(`main.rs` serves it if present). It 404s on every page load in
v0.0.8 and v0.0.9; the harness's 404 check excludes it with a
note. One-line fix for a later round, not this one. The
pre-existing ≤1024px ButtonBoard-title overflow (v0.0.8) is also
unchanged: the mobile-rail document scrollWidth 1055 vs
clientWidth 390 is recorded but not asserted.

### 5. Verification

- Cargo test: **76 passed, 0 failed, 0 warnings** (unchanged —
  no backend logic changed, schema stays v7).
- Frontend: `npm run build` + `npm run typecheck` clean;
  `download-assets.sh` + `check-icons.sh` pass (182 referenced
  names, 186 symbols). Both import scripts reproduce the seed
  byte-identically. `docker-compose.yml` parses OK.
- Harnesses (all re-run by the parent): flyout 9/9,
  flyout-unpinned 48/48, flyout-pin 87/87, copypasta-keys 38/38,
  copypasta-preview 31/31, copypasta-whitespace 29/29,
  copypasta-upload 45/45, copypasta-sse 37/37, modal-drag 29/29,
  shortcuts pass, manage-search 37/37, manage-save **60/60** (was
  55/55), search-expand pass, board-drag pass, board-keys pass,
  copypasta-paste-focus 35/35, manage-flash **36/36** (fixed after
  the v0.0.9 `forEach` change — see §3), left-hero-search pass,
  board-drag-browser pass, browser-v006 pass, browser-v007 pass
  (its one stale assertion — toggle-above-brand from v0.0.7 —
  updated to the v0.0.9 layout: brand-above-toggle), browser-v008
  pass, **browser-v009-nav 30/30 (new)**,
  **browser-v009-shortcut 27/27 (new)**.
- Dev-server smoke (PORT=9999, explicit `cargo build` first —
  the v0.0.8 stale-binary trap: `cargo test` alone does NOT
  refresh `backend/target/debug/admindash4`): `/` 200 (label span
  in served HTML), `/admin/tree` 200 logged in, G add urlencoded →
  303 and `/api/shortcuts` lists `("G", "go-copypasta")`,
  multipart add → 415 with the clear message (server correctly
  rejects it; the client no longer sends it), `/board`,
  `/widgets`, `/links`, `/kanban`, `/help`, `/copypasta` 200,
  anon `/remoteshell` 404, schema 7 after boot.
- Counts: tree **23 nodes**, Admin Bookmarks **2**, ButtonBoard
  **7 groups / 16 entries / 1 divider**, 16 top-level JSON keys.
  Home page 81,906 bytes (was 81,226); app.js 58,427 (was 58,075);
  manage.js 8,297 (was 8,115). Growth is the label span + the
  urlencoded serialisation.

### 6. Not verified in a real browser

Rail flyouts opened from a rail row with a real mouse, and the rail
by eye at real device widths (only headless 1440px and 390px
measured); a real hand on a physical keyboard/mouse for the
shortcut flow (harness uses synthetic input); the `d` shortcut
pressed on a real keyboard; brand tint by eye in both themes;
search-at-the-right felt by hand at narrow widths; hero search by
eye at 1440px and ~320px + felt scroll-into-view; grey hidden
treatment by eye; upload progress by hand; Ctrl+Enter Ready→Done
by hand; star gold by eye in both themes; SSE reconnect + two
computers live (Lock's two-computer test); 25s heartbeat; flyout
pinning with a real mouse; card header at ~320px; widget alert
popup on a real click; RemoteShell wizard/dialogs by hand; Manage
search + floating bar by hand; flyout delay felt by hand; modal
drag with a real pointer; physical CopyPasta keys + real-clipboard
paste; WinRM on a real Windows box; Docker build; nginx CNAMEs; AD
login.

## v0.0.8 — 2026-11-23

The brand loses its blue underline, the top-bar search moves to the
right next to Login, left-mode search becomes a full-width hero in
`<main>`, hidden-from-visitors apps go muted grey instead of a
"hidden" pill, and adding `d` as a shortcut to CopyPasta works.
Schema stays v7 (no data-model change), 76 cargo tests.

### 1. Brand active style — no more blue underline

- **What Lock saw:** on the home page the "admindash4" brand had a
  blue underline, in both top and left mode, and it looked weird.
- **Root cause:** the active-link rule was shared —
  `.topnav-app.active, .brand.active` got the same accent
  underline (an accent `box-shadow` underline under the link). The
  brand IS the home link (v0.0.6 §8), so on the home page it was
  "active" and underlined like a nav item.
- **Fix:** the rule is split. Nav links keep the tint + accent
  underline; `.brand.active` gets the soft tint only —
  `background: var(--hover); box-shadow: none;
  text-decoration: none` — one rule covering both modes, since the
  top-bar and sidebar brands are both `a.brand`. The brand is
  always "home", so the tint alone is enough; the choice is
  documented in a `v0.0.8 §1` comment in app.css.
- **Verified:** headless Chromium — brand on home (top + left)
  computes `text-decoration: none`, `box-shadow: none`, tinted
  background (`rgb(234, 240, 254)` in the light theme);
  `browser-v008.test.mjs` 23/23.

### 2. Search to the right in top mode

- **What Lock saw:** the search box sat in the middle of the top
  bar, with a gap between it and Login. He wants it at the right,
  close to Login.
- **Root cause:** `topbar()` in layout.rs rendered the search slot
  after `topnav()` and before Manage/Login, and the slot kept a
  flex share (v0.0.4) — so it stretched across the middle.
- **Fix:** the slot moved to after `topnav()`, immediately before
  Manage/Login, with a new always-rendered
  `<div class="topbar-spacer">` taking the free middle space. The
  slot is now `flex: 0 1 360px` (320px pill + 40px magnifier); the
  expanded input is `min(320px, 100%)`. On pages without search the
  empty slot keeps its old flex share via
  `.topbar-search-slot:empty { flex: 1 1 auto; }` — `:empty`, not a
  server class, so it still follows `placeSearchWrap` when the bar
  is restored from the template on a live mode switch, with no JS
  change. The magnifier/expanded behaviour from v0.0.7 (always open
  on home) is unchanged.
- **Verified:** headless Chromium at 1440px, home top mode — slot
  360.0px wide, gap slot→Login **9.6px**, Login→bar-edge 15.4px,
  bar one row (56.4px). Live left→top switch by clicking the
  toggle: slot stays 360px, gap to Manage 9.6px. `/admin/tree`:
  slot `:empty`, 0 children, user chip at the right edge, bar one
  row (64.8px).

### 3. Left-mode search — hero in `<main>`

- **What Lock saw:** in left mode the search input + results lived
  inside the ~220px sidebar, so the results were squeezed, cut
  off, and horizontally scrollable (his screenshot shows a result
  list cramped into the sidebar with a scrollbar). His own
  suggestion: reposition it at the top of the page, as part of
  `<main>` on the home page, pushing the other sections down; in
  top mode it can stay where it is. F5 should remember it from
  localStorage.
- **Fix:** in left mode on the home page the search is a HERO at
  the top of `<main>` (above the System section), full main width,
  with its in-flow results pushing the sections below down. The
  sidebar search block is gone in left mode (no empty gap — the
  v0.0.6 §9 rule still applies: no slot, no divider, no space).
  Design decisions, all documented in code:
  (a) the ONE `#search-wrap` is reused — `placeSearchWrap` keeps
  the single-element move; left mode's target changed from
  "sidebar slot, or hero above 860px" to hero-always, and
  `ensureHeroHome()` inserts the created hero before `.panels`
  (not before the first child) so an editor error banner stays on
  top, matching server order. Exactly one `#search-wrap` / `#q`
  in every state (served left, served top, after live switches,
  after F5, after button click).
  (b) The sidebar keeps NO search input in left mode — the hero IS
  the search. There is a small Search button
  (`#sidebar-search-btn`, icon + "Search" + `/` hint, home only,
  under the same `search_index.is_some()` guard so non-home pages
  render nothing there) that scrolls the hero into view and
  focuses `#q`, for when the hero is scrolled off-screen; it
  collapses to a magnifier on the icon rail.
  (c) `/` needed no new code: the hero input IS `#q`, so
  search.ts's own `/` handler and the registry `focus-search`
  action already focus it in left mode exactly as in top mode.
  The capture-phase handler in `initExpandableSearch` is top-only
  because its job is expanding the collapsed pill, which left mode
  has no equivalent of.
  (d) F5 persistence needed no new key: search.ts already restores
  `eu_last_query` into `#q` and `run()` re-renders the results;
  the hero is inherently open (a full-width input, not a
  collapsible pill), so "open after F5" = query + results
  restored. The restore runs before the deferred bundle moves the
  wrap, and moving the node preserves value + rendered results.
  Top mode is unchanged.
- **Verified:** new jsdom harness `left-hero-search.test.mjs`
  48/48 (wrap in hero at 1440px and 800px, typing renders results
  in `<main>` before the panels, `/` focuses, button focuses, F5
  restore, top↔left switches, non-home left page has no
  button/wrap/hero and Login directly follows the nav). New
  real-Chromium harness `browser-left-hero-search.test.mjs` 33/33:
  at 1440px left home the input is 1081px / main 1113px (ratio
  0.971); typing "proxmox" gives 4 results at 1081px / 1113px
  (0.971), inside the main column, panels pushed down (top 119 →
  372), document overflow 0px; `/` focuses; the sidebar button
  focuses + scrolls the hero to top; a real F5 with
  `eu_last_query=proxmox` restores value `proxmox` + 4 rendered
  rows with the wrap still in the hero. At 800px the ratio is
  0.952 with 0px search-scoped overflow.
- **Known limit (found while measuring, out of scope):**
  pre-existing horizontal overflow at ≤1024px, unrelated to the
  search — at 800px the document overflows ~265px (left) / ~195px
  (top); at 1024px left ~206px. Cause, measured: the seed's
  unbreakable 100+ char "Rust Programming111…111" ButtonBoard title
  (`.bb-title` scrollWidth 943px) plus `.widget-preview` code at
  624px. Top mode overflows identically, and the hero subtree
  itself measures 0px overflow. Fixing that is a ButtonBoard /
  seed-data change; the browser test asserts search-scoped
  no-overflow at 800px and documents the finding instead of
  asserting document-level no-overflow there. At 1440px the
  document has 0px overflow with results open.

### 4. "hidden" → grey, no extra width

- **What Lock saw:** after logging in, apps hidden from anonymous
  visitors showed a "hidden" pill in the navbar (top and left) that
  took navbar space. He wants it grey/muted instead — still obvious
  to an admin, but taking no extra width, in both themes.
- **Root cause:** three render sites in layout.rs all emitted
  `span.hidden-badge { "hidden" }` — the navitemjs widget row
  (~366), the topnav app link (~720), the sidebar app link
  (~1065) — and `.hidden-badge` (app.css:869) is a pill with
  padding and a 999px radius.
- **Fix:** all three pills are gone. The nav item itself gets
  `.nav-hidden` — `color: var(--muted)` with its icon dimmed to
  `opacity: .55` (an extra-specificity rule for widget buttons,
  whose `color: var(--accent)` would otherwise win) — plus a
  title/aria-label "Hidden from visitors", so the meaning is not
  lost. No new element, no extra width. The helper was renamed
  `app_hidden_badge` → `app_hidden_from_visitors`. The eye-off
  glyph was deliberately omitted, documented in the CSS comment:
  swapping the app's own icon would destroy its identity, and an
  extra glyph would cost the width the badge used to cost; grey +
  tooltip carries the meaning. The `.hidden-badge` CSS was kept:
  `backend/src/panels/links.rs` (3 sites) still uses it for home
  link cards, which are out of scope — Lock's complaint is only
  about the navbar — and its comment now says the nav no longer
  uses it. The Manage tables still show visibility in words.
- **Verified:** headless Chromium, logged in as admin — no
  `hidden-badge` / `>hidden<` in either nav's HTML; the RemoteShell
  link carries `.nav-hidden` with the exact title, colour =
  `--muted` in dark (`rgb(139, 147, 163)`) and light
  (`rgb(106, 114, 128)`), icon opacity 0.55, in the top bar and
  the sidebar. Anonymous (fresh context): no RemoteShell link at
  all. Parent smoke test: 0 `>hidden<` in the logged-in home nav,
  12 `nav-hidden` classes, 8 "Hidden from visitors" titles.

### 5. Shortcut 'd' → CopyPasta — the 404 that was a 400

- **What Lock saw:** Manage → Keyboard shortcuts → Add key `d`,
  action "Go to CopyPasta" → toast "Save failed (404)."
- **Reproduction (honest finding):** no 404 is reproducible for
  this form on the current code. The route exists
  (`POST /admin/shortcuts`, admin.rs:57), the Add form posts to
  it, and a live drive of the exact submission returns **400**
  with body "“d” is a CopyPasta page key (c copies, n new, d
  delete) and cannot be a global shortcut" — while the same form
  with key `g` returns 303 (success). Anonymous POST is 403, not
  404. The "(404)" in the report matches no server response on
  the current code — the thing that blocked Lock was the 400
  validation rejection itself, and that is what this fix removes.
  (If the 404 reappears on a real browser, it is worth reporting
  with the exact toast text — the server side has been checked.)
- **Root cause:** the blanket ban was too strict.
  `normalize_shortcut_key()` in model.rs (and its mirror
  `normalizeShortcutKey` in app.ts) rejected bare `c` / `n` / `d`
  as global shortcuts because they are CopyPasta page keys. The
  conflict only exists ON the CopyPasta page, and page-local
  handlers already keep precedence there (v0.0.4 rule).
- **Fix — precedence rule, documented in model.rs, app.ts, and
  the Manage help text:** bare `c` / `n` / `d` are now allowed as
  global shortcuts. On the CopyPasta page the page-local key wins
  (so `d` still opens the delete-all confirm modal there, `c`
  still copies, `n` still opens a new card, `?` still opens
  CopyPasta help); everywhere else the global shortcut fires (so
  `d` navigates to CopyPasta). The reserved-key ban (Esc / Tab /
  Enter / arrows / navigation keys) and the case-insensitive
  duplicate check are untouched. A bare key stays case-sensitive
  (`d` ≠ `D`, same as `t` vs `T`). Correction to the brief's
  wording: on CopyPasta, `d` does not "delete a card" — it opens
  the delete-all confirm modal (`openDeleteAll`).
- **Ordering gap found while verifying the dispatcher:** the
  CopyPasta guard in the global keydown listener matched
  `e.key === "c" / "n" / "d"` exactly, so **Shift+D / Shift+C /
  Shift+N slipped past it** (copypasta.ts lower-cases the key, so
  Shift+D opens delete-all there). The guard is now
  case-insensitive. The two layers enforcing precedence are the
  CopyPasta capture-phase handler (`stopPropagation`) and the
  app.ts guard — either alone suffices; both together leave no
  ordering gap.
- **Dispatcher completeness:** all 12 registry actions have a
  `runShortcutAction` case in app.ts — focus-search, open-help,
  toggle-theme, open-login, toggle-nav, go-home, go-copypasta,
  go-remoteshell, go-board, go-kanban, go-widgets, go-links. No
  missing ones, nothing added.
- **Edit path:** `shortcut_update` (POST `/admin/shortcuts/{id}`)
  calls the same `validate_shortcut`; the new test exercises it
  (edit to `c` → 303). The only 404 in the shortcut code is
  `shortcut_update` for an unknown id — not the add path.
- **Error display (checked, no bug):** `submitManageForm` already
  reads `r.text()`, puts it inline in the form's
  `.manage-form-error` slot (`#shortcut-add-error` for the Add
  form) plus `.field-error` on the Key field, and toasts
  `New shortcut: <server message>`; the bare
  `Save failed (status)` appears only when the body is empty.
  Verified live: a duplicate `d` returns 400 with body
  "“d” is already used by “Go to CopyPasta” (4167ad6b)".
  `manage-save.test.mjs` (55 passed) already covers the
  400-inline+toast path.
- **Tests:** new Rust test
  `admin::tests::shortcut_create_d_go_copypasta_via_http` drives
  the real router with tower oneshot (new `[dev-dependencies]`
  `tower = { version = "0.5", features = ["util"] }`) against a
  throwaway seeded data dir: POST `d` + `go-copypasta` as admin →
  303 to `/admin/tree#manage-help`; `GET /api/shortcuts` shows the
  row; edit of that row to `c` + `go-board` → 303; duplicate `c` →
  400 with "already used" in the body. `shortcuts.test.mjs`
  extended to 29 checks, all pass — 18 sanitiser /
  canonicalisation checks (updated: `c` now survives) plus 11 new
  dispatch checks driving the real captured document keydown
  listener with synthetic events: `d` off-page → `/copypasta`,
  `g` → `/board`, `C` → `/links`, `?` → `/help`, in-field `d` →
  nothing; on the CopyPasta page `d`, `?`, `D`, `C` → nothing,
  while `g` still navigates. The `C`-on-CopyPasta check fails
  without the guard fix, so it pins the fix.
- **Verified by the parent, live:** admin POST
  `key=d&action=go-copypasta` → 303 to
  `/admin/tree#manage-help`; `/api/shortcuts` then returns 5 rows
  including `("d", "go-copypasta")`.

### 6. Regression guard + verification

- v0.0.7 behaviours re-checked and green: home search always open
  (top mode), left brand two lines, fit-based icon-only, no top
  search on Manage, table hover + 5s flash, paste focus +
  Ctrl+Enter upload-close, SSE live updates, board n/tab/
  Ctrl+Enter + two drags, single-pin, theme merge, silent toggle.
- **cargo test: 76 passed, 0 failed, 0 warnings** (75 in v0.0.7
  + 1 new shortcut HTTP test). Frontend `npm run build` +
  `npm run typecheck` clean. `download-assets.sh` +
  `check-icons.sh` pass (182 referenced names, 186 symbols).
  docker-compose parses OK. Both import scripts reproduce the
  seed byte-identically.
- **Harnesses, all re-run by the parent:** flyout 9/9,
  flyout-unpinned 48/48, flyout-pin 87/87, copypasta-keys 38/38,
  copypasta-preview 31/31, copypasta-whitespace 29/29,
  copypasta-upload 45/45, copypasta-sse 37/37, modal-drag 29/29,
  shortcuts 29 checks, manage-search 37/37, manage-save 55/55,
  search-expand all passed, board-drag all passed, board-keys all
  passed, **left-hero-search 48/48 (new)**,
  **browser-left-hero-search 33/33 (new, real Chromium)**,
  **browser-v008 23/23 (new, real Chromium)**,
  browser-v006 all passed (one check updated: the v0.0.6-era
  "cold load: pill hidden" expectation was stale since v0.0.7
  serves the home slot expanded — it now asserts the pill is
  visible from the first paint, i.e. the served state IS the
  painted state), browser-v007 all passed, board-drag-browser all
  passed.
- **Dev-server smoke (PORT=9999, parent):** `/` 200 top
  (`.brand.active` rule in built CSS, search slot at the right)
  + left (hero search in `<main>`, sidebar Search button, no
  sidebar slot); `/admin/tree` 200 logged in (0 live
  `#search-expand-btn`, `#manage-search-toggle` present);
  `/board`, `/widgets`, `/links`, `/kanban`, `/help`,
  `/copypasta` 200; `/remoteshell` 404 anonymous (hidden from
  anon by default — correct) ; `/api/shortcuts` returns the 4
  defaults + the new `d` row after the add. Schema v7 after boot;
  16 top-level JSON keys; tree 23 nodes, Admin Bookmarks 2,
  ButtonBoard 7 groups / 16 entries / 1 divider, users
  admin/editor/bob.
- **Bundle sizes:** app.js 58,075 (was 57,953 in v0.0.7),
  copypasta.js 45,844, manage.js 8,115, search.js 5,491; home
  page 81,226 bytes (was 80,140). Growth is the hero move + the
  sidebar button + the spacer — about 1 KB total.
- **Stale-binary trap (worth knowing):** `cargo test` alone does
  NOT refresh `backend/target/debug/admindash4` — a smoke test
  that spawns that binary must run an explicit `cargo build`
  first, or it tests the old binary. Found during this round
  (the first harness run passed only the CSS checks until a
  rebuild).

## Not verified in a real browser

Brand tint by eye in both themes; search-at-the-right felt by hand
at a narrow window; hero search by eye at 1440px and ~320px widths
and the felt scroll-into-view on sidebar-button click; the grey
hidden treatment seen only via computed styles in headless Chromium
(no real-mouse/eyeball check); the `d` shortcut pressed on a real
keyboard (dispatch proven with synthetic events; the CopyPasta
capture-phase half is covered by copypasta-keys 38/38); the
dialog-open guard for shortcuts (existing `anyDialogOpen()` check,
unchanged, not covered in the harness); pre-existing horizontal
overflow at ≤1024px from the unbreakable ButtonBoard title (see
§3); upload progress by hand, Ctrl+Enter Ready→Done by hand, star
gold by eye in both themes, SSE reconnect + two computers live
(Lock's two-computer test), 25s heartbeat, flyout pinning with a
real mouse, card header at ~320px, widget alert popup on a real
click, RemoteShell wizard/dialogs by hand, Manage search + floating
bar by hand, flyout delay felt by hand, modal drag with a real
pointer, physical CopyPasta keys + real-clipboard paste, WinRM on a
real Windows box, Docker build, nginx CNAMEs, AD login. New in
v0.0.29: a real JP Mac keyboard for the ¥ tests (synthetic CDP key
events only so far); the master-off `POST /admin/ad` save path
(code inspection only); the editor same-context re-login quirk
(reproduced twice in one browser context, works in a fresh one —
cause unknown); live AD steps for the cleaner Step 0 flow
(test-connection, step 1, step-3 dry-run then execute only with a
snapshot). All in `notes/TODO.md` §0 (Lock's test list).

## v0.0.7 — 2026-11-23

CopyPasta paste focuses Done and Ctrl+Enter uploads + closes, the
home search is always open, the left-nav brand is two lines, the top
nav shrinks to icon-only when it does not fit, no top search on the
Manage page, and every Manage table highlights on hover + flashes
blue for 5 seconds after a change. Schema stays v7 (no data-model
change), 75 cargo tests.

### 1. CopyPasta paste — focus Done, Ctrl+Enter uploads + closes

- **What Lock saw:** pasting an image into a New card auto-focused
  the Upload button, and Ctrl+Enter made the card appear with the
  image — but only after the upload had already happened. He wants
  Ctrl+Enter to do the upload AND close the modal, nothing more.
- **Root cause (focus):** `attachFileToNew` in copypasta.ts ended
  with `window.setTimeout(() => uploadArea?.focus(), 50)` — the
  upload area was the focus target after every paste.
- **Fix:** (a) After a paste the focus lands on the Save/Done
  button (`newSave`) — Done is the affirmative end of the flow,
  and it is the same physical button that reads "Upload" before
  the file is on the server and "Done" once it is Ready, while
  Enter/Space on the upload area just re-opens the file picker.
  (b) Ctrl+Enter with a pasted file now sets a `saveOnUploadReady`
  flag and starts the upload: on `xhr.onload` success (Ready) the
  modal saves and closes automatically — no separate Upload click.
  If Ctrl+Enter is pressed while the upload is still in flight, the
  flag is set and the save fires on completion ("Still uploading…
  — will save when ready"). The manual Upload button click passes
  no queue flag, so a clicked upload still stops at Ready and waits
  for Done — that flow is unchanged. On upload failure the flag is
  cleared, the error toast fires, the modal stays open, and the
  user can retry; the flag is also cleared in `resetNewModal`, so a
  discarded modal can never trigger a stray save from a late XHR.
- **How to test:** paste an image into a New card, check the focus
  is on Done (not Upload), press Ctrl+Enter, and check the card
  appears with the image and the modal closes. Press Ctrl+Enter
  while the upload is still running and check it still saves once
  the upload finishes. The new harness
  `copypasta-paste-focus.test.mjs` covers this (35/35) plus the
  in-flight queue and the failed-upload retry.

### 2. Home search — always open

- **What Lock saw:** opening the page still showed the magnifier
  with the search closed; he wants it always open on first load,
  with a restored localStorage query already in it, ready to type.
  Ctrl+`/` worked fine — this is appearance only.
- **Root cause:** v0.0.6 made "collapsed" the served default, and
  `syncSearchExpandState` only opened it when the input already
  had text or focus.
- **Fix:** on the home page the slot is served as
  `.search-expanded` and the body as `nav-top search-expanded`,
  so the OPEN state is what the CSS paints first — JS never fixes
  anything after load, so the v0.0.6 no-flash rule still holds.
  `syncSearchExpandState` opens on home unless the user
  deliberately collapsed it in this page session (a
  `searchUserCollapsed` flag set only by Esc / blur / magnifier
  collapse, never by a programmatic sync, so a later sync never
  re-opens it behind the user). The collapsed state is still
  reachable: Esc with an empty input, blur with an empty input,
  or the magnifier — which is now a real toggle that stays visible
  while expanded (click collapses even with text; the query stays
  in the input and returns on re-expand). No autofocus was added:
  focusing the input on every home load would swallow the global
  `\` / `?` / `T` shortcuts. Home is detected in JS by the
  presence of `#search-index` (rendered only on home — no new
  marker). The left-mode hero search is already open and
  unchanged. The expanded-label rules are now gated on `html.js`
  too (the server serves the body class, so without the gate a
  no-JS user would lose their labels with no way back).
- **How to test:** load `/` in top mode and check the search box
  is open from the first paint, with your last query already in
  it; press `/` once and check the cursor lands in it; click the
  magnifier to collapse, reload, and check it opens again.
  `search-expand.test.mjs` now 31/31, and the real-Chromium
  `browser-v007.test.mjs` checks the open state, the restored
  query, and `/` on a cold page.

### 3. Left-nav brand — two lines

- **What Lock saw:** in left mode the sidebar head showed the home
  icon, then "admindash4..." truncated, then the toggle icon
  pushed out.
- **Root cause:** `.side-head` is one flex row (`display: flex`,
  `align-items: center`) with the brand `flex: 1; min-width: 0`
  and the label ellipsised, so at the 220px sidebar width the
  brand, toggle, and collapse button squeezed each other.
- **Fix:** CSS only, no markup change — the DOM order (brand,
  toggle, collapse) is unchanged and `order` does the reordering.
  In nav-left, at ≥861px and not sidebar-collapsed, `.side-head`
  wraps: row 1 is the toggle (order 1) + collapse (order 2,
  `margin-left: auto`); row 2 is the brand (order 3,
  `flex: 1 1 100%`) with its label set to `white-space: normal;
  overflow: visible`, so the full "admindash4" shows. Top mode is
  untouched (the sidebar is `display: none`; the brand lives in
  the top bar), and the collapsed-rail / mobile-rail vertical head
  is excluded by the `:not(.sidebar-collapsed)` scope and the
  861px floor.
- **How to test:** switch to left mode and check the head is two
  rows — toggle on the first, home icon + full "admindash4" on the
  second, nothing clipped. The browser harness measures it: head
  88.6px tall, toggle above the brand, label not truncated.

### 4. Top nav — icon-only when it does not fit

- **What Lock saw:** on the Manage page in top mode the nav items
  sometimes overflowed — there is more in the bar there (Manage
  link, user chip) at the same viewport width where other pages
  fit.
- **Root cause:** the icon-only rule is viewport-width based
  (861–1100px). Width alone cannot know that the Manage page has
  more items than the home page at the same width.
- **Fix:** a fit-based rule on top of the viewport floor. New
  `checkTopNavFit()` / `initTopNavFit()` in app.ts measures
  `nav.topnav.scrollWidth > clientWidth + 1` and toggles
  `body.topnav-fit-icons`, which reuses the same label-hiding
  selectors as the 861–1100px rule. It runs on load, on the
  debounced window resize (the same 150ms timer as
  `placeSearchWrap`), after every search expand/collapse, and
  after a nav-mode switch, plus a `ResizeObserver` on the live
  nav (re-attached after a template restore; guarded for
  jsdom/old browsers). Two details: the measurement is on
  `nav.topnav`, not the bar — the bar is already
  `flex-wrap: nowrap` in top mode and its groups scroll
  internally, so the bar's own `scrollWidth` would never fire;
  and the class is removed before measuring, so the answer ("do
  the labels fit?") is stable and cannot flap. Below 860px the
  class is never added, so the Menu overlay panel keeps its
  labels. Labels hide, icons + tooltips stay, the bar stays one
  row high.
- **How to test:** open `/admin/tree` at 1440, 1024, and 860px
  and check the bar is one row with no overflow (browser harness:
  64.75px tall, `scrollWidth == clientWidth` at all three
  widths). The node harness mocks an overflowing nav and checks
  the class is added, then removed when it fits again.

### 5. No top search on the Manage page

- **What Lock saw:** clicking Manage in top mode left the top-bar
  magnifying glass in place, even though the Manage page has its
  own subnavbar search.
- **Root cause (confirmed by reading topbar()):** the
  `#search-expand-btn` was rendered OUTSIDE the `@if has_search`
  block in layout.rs — only `search_wrap` was inside it. So on
  every non-home page the slot was empty of an input but still
  carried the magnifier.
- **Fix:** the button moved inside the `has_search` guard. On
  non-home pages the slot div is still rendered but completely
  empty — deliberately kept as the flex spacer that holds
  Manage/Login at the right edge, and as the `placeSearchWrap`
  target when the template bar is restored on home. The Manage
  subnavbar search (`#manage-search-toggle`) is untouched and is
  the only search on that page.
- **How to test:** open `/admin/tree` logged in and check there
  is no magnifier in the top bar (the served HTML has zero
  `id="search-expand-btn"` — the one grep hit is the CSS selector
  in the inlined stylesheet) while the "On this page" search icon
  is still there.

### 6. Manage tables — hover everywhere + 5-second change flash

- **What Lock saw:** Link-tree rows highlight blue on hover, but
  Users rows (and other tables) do not. And he believed the Link
  tree already flashed blue for 5 seconds after a change — he
  wants that on every setting.
- **Root cause (hover):** the Link-tree hover is `var(--hover)`
  (light `#eaf0fe` pale blue, dark `#202638` dark slate-blue) —
  that IS the blue Lock sees. Users/Shortcuts/Pages/Backup rows
  lacked it because no hover rule ever covered them: the existing
  rules are scoped to sidebar `.tree-row` (app.css) and Link-tree
  `.tree .row` (panels.css), while every Manage table is a plain
  `table.history` `<tr>`.
- **Root cause (flash):** the Link tree DID have a flash — but it
  was a 2.6s `.flash` class in app.ts (`revealTreeNode`), tree
  only, not 5 seconds and not wired to any other setting.
- **Fix:** (a) ONE shared hover rule in panels.css, next to the
  table: `table.history tbody tr:hover td { background:
  var(--hover); }` — the background goes on the `<td>`s, not the
  `<tr>`, because with `border-collapse: collapse` a `<tr>`
  background is unreliable; the header row has only `<th>`s so it
  never highlights. Same token in all 10 themes, no hard-coded
  blue. (The Disk-usage list is a `ul.disk-list`, not a table, so
  it is out of scope for this rule.) (b) ONE 5s flash: a single
  helper `flashChanged(el, {key?, ms?})` in app.ts, exposed as
  `window.Ad4FlashChanged`; manage.ts delegates to it, with a
  behaviour-identical local fallback for when app.js is absent.
  The class is `.row-changed`; the old v3.13 `.tree .row.flash` /
  `tree-flash` (2.5s, tree-only) is deleted, and
  `revealTreeNode()` now calls
  `flashChanged(row, {key: "tree:<id>"})`. The flash colour is
  `color-mix(in srgb, var(--accent) 30%, var(--hover))` — the
  hover blue deepened with accent, so it reads as the same blue,
  only stronger, visible in light and dark. Re-flashing restarts
  the 5s (old timer cleared, forced reflow restarts the
  animation); duration is driven by `--ad4-flash-ms` (default
  5s). (c) Surviving the 900ms reload: a successful Manage save
  reloads after 900ms, which would kill a live flash at 0.9s. So
  a flash with a `key` is stashed in `sessionStorage`
  (`ad4-row-changed`, key + deadline); `restoreFlashes()` in
  manage.ts runs at load, consumes the stash, and re-applies the
  flash to the FRESH row/section for the remaining time. Keys are
  stable across reloads: `form:<form id>` (re-derives its
  `<tr>`/section), `section:<section id>`, `tree:<node id>`,
  `user:<username>`. A restored flash is applied without its key,
  so it cannot re-stash itself forever. Wired everywhere:
  `submitManageForm` (site, Pages & sections / visibility
  checkboxes, shortcut row/add/reset, Backup-now navigate),
  theme pick (Site section), nav-position radio save (app.ts,
  flashes `manage-site` on server success), link-tree edits
  (`revealTreeNode`), user add/edit/clone (username captured in
  `htmx:afterRequest`, fresh row flashed in `htmx:afterSwap`; a
  delete has no row, so the Users section flashes instead).
  Deliberately NOT flashed: the `#nav-toggle` click (per-browser
  localStorage only, no server setting changes).
- **How to test:** hover any Users/Shortcuts/Pages/Backup row and
  check it highlights the same blue as a Link-tree row (both
  themes); change any setting and check its row/section flashes
  blue for 5 seconds — including across the post-save reload.
  New harness `manage-flash.test.mjs` (36/36): flash on save
  with a 5000ms timer, no flash on a 400, re-flash restarts,
  reload-restore with remaining time + stash consumed + no
  third-load re-flash, `user:bob` restore, expired entry dropped,
  theme-pick flash, hover/flash CSS assertions for both themes.

### Verification

- `cargo test`: **75 passed, 0 failed, 0 warnings** (no backend
  logic changed — layout.rs markup only — so the count is
  unchanged from v0.0.6; schema stays v7).
- Frontend: `npm run build` + `npm run typecheck` clean (one
  pre-existing-looking type error in the Users flash code turned
  out to be a mid-flight edit — clean after the final cast).
  `download-assets.sh` + `check-icons.sh` pass (182 referenced
  names, 186 symbols).
- Harnesses, all re-run: flyout 9/9, flyout-unpinned 48/48,
  flyout-pin 87/87, copypasta-keys 38/38, copypasta-preview 31/31,
  copypasta-whitespace 29/29, copypasta-upload 45/45,
  copypasta-sse 37/37, modal-drag 29/29, shortcuts pass,
  manage-search 37/37, manage-save 55/55, search-expand 31/31
  (was 11/11), board-drag 15/15, board-keys 14/14, **new**
  copypasta-paste-focus 35/35, **new** manage-flash 36/36,
  **new** browser-v007 26 checks, all passed.
- Dev-server smoke (PORT=9999): `/` 200 top (served body class
  `nav-top search-expanded`, placeholder "Search…", home page
  80,140 bytes vs 79,341 in v0.0.6); `/admin/tree` 200 logged in
  (zero live `#search-expand-btn`, `#manage-search-toggle`
  present, floating bar present, `.row-changed` + hover rules in
  built CSS); `/board`, `/widgets`, `/links`, `/kanban`, `/help`,
  `/remoteshell`, `/copypasta` 200; `/api/shortcuts` returns the 4
  defaults. Real-Chromium `browser-v007.test.mjs`: home search
  open + restored query "kanban" populated + `/` focuses; left
  brand two lines (head 88.6px, toggle above brand, label not
  truncated); Manage at 1440/1024/860 — no top search, subnav
  search present, bar one row (64.75px), no overflow.
- Both import scripts reproduce the seed byte-identically;
  docker-compose parses. Bundle sizes: app.js 57,953 (was
  55,742), copypasta.js 45,844, manage.js 8,115 (was 6,186),
  search.js 5,491.

### Not verified in a real browser

Real-clipboard paste by hand (Ctrl+V from the OS clipboard) and
the felt focus order with a real keyboard; hover blue and 5s flash
by eye in both themes at the 220px sidebar width; the flash
restoring after a reload when the tree node sits under a collapsed
parent (drops silently by design); the fit-based icon-only rule
under a real narrow window with a long site title (node harness
covers the logic with mocked widths); upload progress by hand,
Ctrl+Enter Ready→Done by hand, star gold by eye in both themes,
SSE reconnect + two computers live, 25s heartbeat, flyout pinning
with a real mouse, card header at ~320px, widget alert popup on a
real click, RemoteShell wizard/dialogs by hand, Manage search +
floating bar by hand, flyout delay felt by hand, modal drag with a
real pointer, physical CopyPasta keys + real-clipboard paste,
WinRM on a real Windows box, Docker build, nginx CNAMEs, AD login.

## v0.0.6 — 2026-11-23

Search without a flash and with `/` working first time, the topbar gap
measured and fixed, CopyPasta star gold + upload to 100% with Ctrl+Enter
+ live updates over SSE, Message Board `n` / Tab / Ctrl+Enter and the
second-drag fix, active-page highlight, the left nav's System
auto-expanded with no search gap, one combined Theme section, silent
nav toggling, Manage search as an icon, inline shortcut errors with a
full Manage form audit, a floating Save/Revert bar, correct sticky
offsets in left mode, and a full backup/history/single-file safety
audit for the 30+ admins. Schema v7, 75 cargo tests.

### 1. Search — no flash, `/` works first time, placeholder "Search…"

- **What Lock saw:** on first paint the search was a pill input for a
  split second, then became a magnifying glass (top mode only). And
  pressing `/` did not focus it — only the second `/` did. The
  placeholder said "Search everything…". And when localStorage
  already had a search going, he wanted it to start expanded and push
  the top-nav app labels to icon-only.
- **Root cause (flash):** the topbar search slot in layout.rs served
  BOTH the `#search-expand-btn` magnifier AND the full search pill
  in the HTML; app.ts only collapsed it to the magnifier once the
  deferred bundle ran (`syncSearchExpandState`). So on first paint
  the pill was visible, then it collapsed.
- **Root cause (`/`):** the capture-phase `/` handler expanded the
  search and left the focus to search.ts's bubble-phase handler —
  but the input was still `visibility: hidden` until the class
  change painted, and a focus call in that window silently fails in
  a real browser. (jsdom did NOT reproduce this: its `focus()`
  does not enforce `visibility: hidden` — the harness guards the
  ordering contract instead.)
- **Fix:** (a) the slot is served as
  `div.topbar-search-slot.search-collapsed.search-expandable`; the
  collapse rule only applies under `html.js` — an inline head
  script adds the `js` class — so without JS the input is still
  usable (no-JS fallback), and with JS the pill is hidden before
  the bundle runs. No flash is possible. (b) The capture-phase
  `/` / Ctrl+K handler now expands AND focuses synchronously, in
  the same task, and the CSS flips `visibility` with a `0s`
  transition on expand (delayed on collapse, so the fade plays).
  (c) Placeholder is now "Search…" — changed in the seed, both
  import scripts, and the Manage field's default; the schema v7
  step rewrites only the exact old default in live files (see
  §17). (d) A restored query (`eu_last_query`) starts expanded,
  and `document.body` gets `search-expanded`, which hides the
  top-nav app labels (icon-only) while the search is open — the
  expanded input has room and nothing is pushed off-screen.
  Clearing the query + Esc (or blur-when-empty) collapses it and
  the labels return. The collapse rule is "empty AND blurred":
  a focused empty input stays expanded, because the user is about
  to type.
- **Test:** new harness `frontend/tests/search-expand.test.mjs` —
  **11 passed, 0 failed** (served collapsed, `html.js` gating, cold
  start collapsed, one `/` expands + focuses, one Ctrl+K expands +
  focuses, restored query starts expanded + body class, CSS label
  hiding, seed placeholder is "Search…"). Real Chromium
  (`frontend/tests/browser-v006.test.mjs`): cold load shows the
  pill hidden + magnifier visible; one `/` on a cold page focuses
  `#q`; restored "kanban" starts expanded with labels icon-only;
  clearing + Esc brings the labels back.
- **Design note (say it plainly in the guide):** searching is the
  dashboard's most important feature. The search box is plain
  JavaScript inlined into the first HTML response — no WASM, no
  waiting — and the restored-query behaviour is admindash3's
  pre-WASM search coming back.

### 2. Topbar gap — measured, not guessed

- **What Lock saw:** unusual space in the top nav between the brand
  and the toggle button (top mode only).
- **Measurement (headless Chromium, Puppeteer, at 1440 / 1024 /
  1800 / 1920 / 2560):** the brand→toggle box gap is exactly 10px
  (the `.6rem` flex gap) at every width; `.topnav-menu-btn` is
  `display: none` (0 width); brand margin 0, toggle margin 0.
  Pixel analysis of Lock's screenshot (3624×2200): the top bar is
  68px tall in the image vs 56px headless → scale 1.21×; once
  scaled, Lock's layout matches the headless render within a few
  px — no rogue element, no extra margin.
- **Root cause of the *perceived* gap:** `.icon-btn` is a fixed
  40×40px borderless button with a 20px icon centred, so 10px of
  invisible box sits on each side of the glyph; the brand text sat
  ~19px from the toggle glyph, nearly double the bar's rhythm.
- **Fix:** `.topbar #nav-toggle { width: 32px; height: 32px; }` (the
  glyph now sits ~16px from the brand text). The sidebar toggle
  keeps 40px (it matches the collapse chevron). No new spacing
  hacks on top of the measured rule.
- **Test:** real Chromium: box gap is 10px and the toggle is 32px
  at both 1440px and 1024px (glyph gap 16px).

### 3. CopyPasta star colour — and a duplicate-`class` bug found

- **What Lock saw:** favouriting worked ("FAVORITE · Protected
  from automatic 14-day cleanup" appears), but the star toggle
  button itself was not yellow like the FAVORITE line.
- **Root cause:** the old `.is-favorite` rule coloured the button
  in dark brown-gold (#8b6200 light / #ffdc82 dark), not the card
  gold — and, worse, the buttons had BOTH the `.cp-card-btn` Maud
  selector AND an explicit `class="is-favorite"` /
  `class="is-protected"`, so Maud emitted **two `class`
  attributes** and HTML parsing keeps only the first: a freshly
  loaded favourited card never had `is-favorite` in the DOM at all.
  Found by a real HTML parser on the served page, not by reading
  the CSS.
- **Fix:** new `.cp-card-btn[data-cp-fav].is-favorite` — light
  `color: #d6a72c; background: #fff0b8` + inset gold ring; dark
  `color: #c7a34b; background: #44391f` + ring; filled glyph via
  the existing FILL rule. Protect keeps dark slate (#111827 light /
  #f9fafb dark, filled lock) **plus a slate pill background**
  (#e5e7eb light / #374151 dark + inset ring). Honest contrast
  note: #d6a72c on #fff0b8 is ~1.9:1, so the gold is carried by
  four cues together (filled glyph + gold pill + gold card bar +
  FAVORITE line). The duplicate-`class` pattern was fixed by
  merging into one attribute — and the same pattern was found and
  fixed on the "All" filter button and the New-card Text tab
  (`copypasta.rs:395`, `:590`), which never looked active on first
  paint.
- **Test:** smoke test — star a note via POST, re-fetch, the card
  carries `favorite-card` + `is-favorite` and the star button
  carries the gold class; the built CSS contains both gold rules.

### 4. CopyPasta upload — progress to 100% + Ctrl+Enter to save

- **What Lock saw:** Ctrl+V photo/file switches to the Upload tab
  and uploads, but the 0% bar never reaches 100% when done; he
  wants to press Ctrl+Enter to save and close the card once it is
  ready — for files and images, Ctrl+V or manual Upload.
- **Root cause (reproduced in the harness, not guessed):** nothing
  ever wrote 100% — the only writer was `xhr.upload.onprogress`,
  and browsers often never fire a progress event with
  `loaded === total` (small files may fire none), so the bar froze
  at the last % (or 0%) and the label stayed "Uploading…" until
  `onload` reloaded the page.
- **Fix:** `uploadState` ("idle" | "uploading" | "ready") +
  `setUploadProgress`; `xhr.upload.onload` sets 100%;
  `xhr.onload` success sets 100% + label "Ready" + Save becomes
  "Done", with **no reload yet**; failure resets to 0% + retry.
  The same XHR path serves manual Upload + Ctrl+V paste, files and
  images. Ctrl+Enter: modal-level keydown handlers on the New +
  Edit modals (skipping the textarea target); in flight → toast
  "Still uploading…"; Ready → close + reload (no re-upload); idle
  → start upload. `requestClose("new")` closes outright once
  Ready. Alt+1/Alt+2 + VSCode tricks untouched.
- **Test:** new harness `frontend/tests/copypasta-upload.test.mjs`
  — **40 passed, 0 failed**. Before/after, with the old `saveNew`
  restored: old 24 passed / 16 failed → fixed 40/40.

### 5. CopyPasta live updates (SSE) — the big one, carefully

- **What Lock wanted:** the old CopyPasta (MeteorJS) updated the
  list immediately on every computer at the same time, so the other
  computer could press `c` and copy the latest note. Now, with
  Rust — carefully, without breaking CopyPasta.
- **Design (no Meteor, no new framework):** axum 0.8's `Sse`
  response type **is** available (pinned axum 0.8.9; `keep_alive`
  needs axum's `tokio` feature, on by default). One new dependency
  only: `tokio-stream = { version = "0.1", features = ["sync"] }`.
  New file `backend/src/events.rs` (311 lines): `CopyPastaEvents`
  hub (`tokio::sync::broadcast`, capacity 64) +
  `CopyPastaEvent` ({type, id?, title?, kind?, filename?,
  created_at?, favorite?, protected?, by?, removed?}; type ∈
  created / updated / deleted / favorite / protect / deleted-all /
  cleaned / resync; **no note content, no nulls**) + handler
  `copypasta_events` returning `Sse` with `KeepAlive` 25s
  (`: heartbeat` comments). Gated exactly like the page (off →
  404), never touches the store. Lagged subscribers get
  `{"type":"resync"}`.
- **Publish points** (all AFTER the store write + backup, never
  inside the closure): create, upload, edit (updated), delete,
  delete-all, favorite, protect, duplicate (created with the
  copy's title/created_at), clean-expired (only when removed > 0).
  `by` = the viewer's name (absent when anonymous).
- **Frontend** (`copypasta.ts`): EventSource on `/copypasta` only,
  auto-reconnect; first open after a drop re-fetches the full list
  once (`resyncLive`: GET /copypasta + DOMParser swap, filter +
  selection re-applied). In-place apply: created → client-built
  card (`buildLiveCard`, same classes/data attrs/seven action
  buttons) inserted favourites-first/newest-first + toast
  `New card: <title>`; updated → `replaceWith`; deleted → remove;
  favorite/protect → shared `applyCardFavState` /
  `applyCardProtectState`; deleted-all/cleaned/resync → resync.
  Dedupe: `markLocalLive` + 10s `type:id` echo window (`__cpLive`
  exposes applyEvent/markLocal/isEcho/resync for the harness).
  Failure is silent — only `#cp-live-badge` in the subnavbar flips
  ("Live updates on/off", plain `.cp-badge`, no new CSS). `c`
  copies the most recent text card after a live update, because
  `resolveCopyTarget` reads the live DOM.
- **Limits (documented, not hidden):** live cards are functional
  but not byte-identical to server cards (note preview plain — the
  event carries no language — file cards show no size in the foot
  until next navigation); one connection per open CopyPasta page;
  best-effort deltas + resync, no history replay or
  `Last-Event-ID`; no per-user filtering beyond the page
  visibility gate. The stream never holds the store lock while
  sending.
- **Test:** server tests (3, in events.rs): two subscribers both
  receive one publish; publish-with-no-subscribers is a no-op +
  no replay; JSON shape has no nulls. New harness
  `frontend/tests/copypasta-sse.test.mjs` — **37 passed, 0 failed**
  (32 SSE + 5 subnav). Live smoke: GET /api/copypasta/events →
  200, `content-type: text/event-stream`, `cache-control: no-cache`;
  a live stream received
  `data: {"type":"created","id":"…","title":"SSE smoke note",…}`
  after a create. The 25s heartbeat was **not** observed (6s curl
  window) — code-level only. All existing CopyPasta harnesses stay
  green (keys 38/38, preview 31/31, whitespace 29/29, upload
  40/40).
- **How Lock tests it:** two browsers/computers, paste a note on
  one, watch it appear on the other, press `c` on the other and
  paste — the new note is what gets copied.

### 6. Message Board keyboard flow — `n`, Tab into the message, Ctrl+Enter

- **What Lock wanted:** press `n` to open a new post → type author
  → Tab → type a title → Tab goes **directly into the message
  text field** (not into the Tiptap toolbar) → Tab goes to Save →
  and Ctrl+Enter from inside the message (or Author, or Title)
  attempts to save.
- **Fix:** `n` opens the New Post composer (new keydown listener
  in app.ts after the global handler; clicks the
  `hx-get="/panels/board/compose"` button; guarded: not in a
  field, no dialog open, not on the CopyPasta page which owns `n`
  itself, no modifiers). Ctrl/Cmd+Enter from Author/Title/message
  submits via `form.requestSubmit()` — native validation + htmx,
  exactly like Save. The Tiptap toolbar buttons get
  `b.tabIndex = -1` (Tab order Author → Title → message → Save) +
  roving tabindex: **Alt+T** enters the toolbar deliberately, ←/→
  move between its buttons, exactly one tabbable at a time, and
  focusout of the bar resets all to -1. The toolbar stays clickable
  with a mouse; keyboard users reach it only via Alt+T, on purpose.
  Shortcuts table in layout.rs gained fixed rows: `n` → "New post
  on the Message Board", `Ctrl+Enter` → "Save the post from inside
  the composer", `Alt+T` → "Enter the editor toolbar (…); ←/→ move
  between the toolbar buttons".
- **Test:** new harness `frontend/tests/board-keys.test.mjs` —
  **14 passed, 0 failed** (n opens composer; n while typing /
  Ctrl+n / n on CopyPasta do nothing; Ctrl+Enter in Author/Title/
  message submits; plain Enter in Title does not submit; tab order
  Author, Title, message, Save, Cancel with only toolbar buttons
  tabindex=-1; Alt+T focuses the first toolbar button + makes it
  tabbable). Note: jsdom reports tabIndex -1 for a contenteditable
  host while a real browser treats editing hosts as tabbable — the
  harness asserts DOM order + that only toolbar buttons are
  explicitly tabindex=-1.

### 7. Message Board drag — the second drag

- **What Lock saw:** clone a few messages, drag to re-order — the
  first drag works and updates visually, the second drag does NOT
  work.
- **Reproduction (before any fix):** jsdom harness 8/8 and the
  real-Chromium harness 3/3 drags PASSED against the old code, and
  two server-side moves via curl worked too — the per-node
  re-binding was NOT the failure. The real cause was found against
  the live server: dragging an **unpinned** post above a **pinned**
  post returns 200 but the displayed order does NOT change —
  `move_post` (board.rs) re-sorts pinned posts to the top on every
  render, so the cross-boundary move is a silent no-op. Lock's
  screenshot shows pinned posts at the top, matching this.
- **Fix (three parts):** (a) `initBoardDrag` rewritten as
  DELEGATED listeners bound ONCE on `#board-list` (guarded by
  `data-drag-delegated`), so no re-binding can ever go stale —
  mousedown/mouseup/dragstart/dragend/dragover/dragleave/drop all
  delegate via `closest("[data-post-id]")`; old call sites kept
  (now no-ops after first bind). (b) Pinned-boundary check in the
  drop handler: if dragged and target are in different pin groups
  (read from the new `data-pinned` attribute on posts), refuse
  with the toast "Pinned posts always stay at the top — drag within
  the pinned group or within the unpinned group." and post NO move;
  dragover adds the `drop-target` outline only for same-group
  drops. (c) Page preservation: `boardViewFromPage()` now also
  returns `page` (from the new `data-board-page` on `nav.pager`),
  and reloads pass `&page=` — previously every reload after a
  drag/pin/clone jumped back to page 1.
- **The second round — the browser-harness toast failure:** after
  integration, `board-drag-browser.test.mjs` failed exactly one
  check: "cross-boundary drag toasts the reason" (order unchanged
  ✓, but `#toasts` empty). A minimal repro (2 posts, anonymous,
  800×600) PASSED the toast; the full harness state (admin,
  1440×900, 6 posts incl. 2 clones, pin + reload, then
  cross-boundary drag) failed it. Timestamped event logging showed
  the mechanism: in the failing drag, `dragover` fired ONCE and
  then never again, while `dragenter`/`dragleave` kept firing per
  mouse step and `dragend` fired with NO `drop` event — so the drop
  never became allowed and the toast never fired. A slow probe drag
  DID fire dragover/drop/toast. Two candidate fixes were tried:
  (1) Puppeteer's `mouse.dragAndDrop` **hangs forever** (unsettled
  top-level await; killed by timeout at 90s) — unusable in this
  environment. (2) Gap-tolerant `dropPost` (dragover/drop resolve
  the target via the nearest post below by Y when the pointer is
  in the margin gap between posts, where the event target is
  `#board-list` itself; `.post` has a real margin gap) — improved
  things but did NOT fix it. (3) **The real fix: cancel
  `dragenter` too.** An experiment adding a capture-phase
  `dragenter` listener that calls `preventDefault()` made the full
  harness pass. Mechanism (confirmed empirically): Chrome only
  keeps dispatching `dragover` — and only allows the drop — on
  elements whose `dragenter` was canceled; the app only canceled
  `dragover`, never `dragenter`, so a fast drag that crosses a gap
  or a new post before the second dragover stops getting dragover
  events entirely. This is also a real-user fix, not just a harness
  fix (a fast real drag across a gap could silently do nothing).
  Applied: a delegated `dragenter` listener on `#board-list` that
  resolves the target via `dropPost` and calls `preventDefault()`
  + sets `dropEffect = "move"`. The harness's `dragPost` was also
  slowed to 20 steps × 100ms (a real user drags over hundreds of
  ms; the rapid synthetic move was the artifact that exposed the
  missing dragenter cancel).
- **Test:** jsdom `frontend/tests/board-drag.test.mjs` —
  **15 passed, 0 failed** (cross-boundary posts NO move + order
  unchanged + toast shown; drags 2/3/4 on reloaded nodes all move;
  position-aware rect mock with a gap case: drag p2, drop on the
  list at clientY=95 in the gap → move {id:"p2", before:"p3"} →
  order [p1,p2,p3]; dragenter/dragover canceled checks). Real
  Chromium `frontend/tests/board-drag-browser.test.mjs` —
  **7 passed, 0 failed** (clones landed, drags 1/2/3 reorder,
  pinned sorts to top, cross-boundary leaves order alone + toasts
  the reason).
### 8. Active-page highlight — top and left modes

- **What Lock wanted:** the nav (top AND left modes, collapsed rail
  too) highlights the current page, Manage included, so he knows
  what page he is looking at.
- **Fix:** `Shell` (layout.rs) gained `pub current: &'a str`; helper
  `nav_active(current, route)` — exact match, except `/admin/tree`
  matches every `/admin/*` page. Threaded literal paths through all
  14 call sites (ad.rs "/admin/ad", auth.rs "/login" ×2, kanban.rs
  "/kanban", pages.rs "/" / "/board" / "/widgets" / "/links" /
  "/help", copypasta.rs "/copypasta", admin.rs "/admin/tree" /
  "/admin/backups" / "/admin/history", remoteshell.rs
  "/remoteshell"). The matching link gets `.active` +
  `aria-current="page"` (maud dot-toggle form
  `.active[nav_active(...)]` — see the Maud note in §18): topbar
  brand (active on "/"), topbar Manage link, topnav app links,
  sidebar brand, sidebar side-links. A Manage side-link (settings
  icon) was added to the sidebar for editors — in left mode there
  was nothing to highlight on /admin/* pages before. CSS:
  `.topnav-app.active,.brand.active` and `.side-link.active`
  already existed; added `.topbar a.btn.small.active` (Manage link
  in topbar).
- **Two honest limits:** no /help link exists in the nav — on /help,
  no nav link can be active (documented; the smoke test asserts
  zero `aria-current="page"` there); same for /login. And
  /widgets + /links have no nav link by default (homepage-only
  visibility), so nothing is active there either — that is the
  correct state, not a missing highlight.
- **Test:** smoke test fetches each page and asserts the distinct
  active href (both navigations are in the DOM — one hidden by
  CSS — so each active href appears twice, once per nav): / → "/",
  /board, /kanban, /copypasta, /remoteshell, /admin/tree,
  /admin/backups, /admin/history all highlight correctly in both
  modes; /help and /login have zero.

### 9. Left-nav search divider — no gap above Login

- **What Lock saw:** in left mode, on a page with no search box,
  a divider line sat above the search area and occupied space.
- **Fix:** `div.side-search #sidebar-search-slot {}` in layout.rs
  `shell()` is now rendered ONLY when `opts.search_index.is_some()`
  (home only). Rendering nothing leaves no gap at all — a CSS hide
  could still have left padding behind.
- **Test:** smoke test — GET /board in left mode has no
  `id="sidebar-search-slot"` and no `<div class="side-search">`;
  real Chromium confirms the slot element is absent on /board and
  present on /.

### 10. Left-nav System auto-expanded

- **What Lock wanted:** in the left sidebar, "System" auto-expanded
  and listed below it with a slight indent, before CopyPasta /
  Message Board / Kanban — and nested items opening their flyouts
  to the right.
- **Fix:** sidebar System is now an expanded
  `<details class="side-bookmarks" open>` (not a dropdown) with a
  summary header (bookmark icon + "System" + chevron) and
  `ul.side-bookmarks-list` of the same `menu_item` top-level rows,
  indented (app.css `.side-bookmarks-list { padding-left:.75rem }`);
  nested items still fly out rightward from their row (same
  `positionFlyout` rule: rightward unless inside `nav.topnav`).
  Clicking the header collapses it natively; the chevron rotates
  via CSS (`.side-bookmarks:not([open]) summary.tree-toggle svg`).
  Admin gets the same treatment when logged in (details open under
  an "Admin" header wrapping `bookmarks::sidebar_section`,
  left-server-mode only — id guard kept; the section keeps its own
  "Admin Bookmarks" header with the ＋ Add button). The top-mode
  dropdown in `topnav()` is unchanged. The stale sidebar comment
  in `shell()` (which wrongly said System was a dropdown) was
  updated.
- **Test:** smoke test — left-mode home contains
  `<details class="side-bookmarks" open>` with the top-level items
  (Virtualization, Storage, Docs, the long title, wiki/, JS demo)
  in `side-bookmarks-list`.

### 11. Theme — ONE combined section, and the bug fixed

- **What Lock saw:** switching the "Default theme for new visitors"
  dropdown light → dark did nothing visible. Then he saw there were
  two sections and asked for one.
- **Root cause (verified, not guessed):** a saved theme wins over
  the site default at every layer — first-paint script in layout.rs
  (~847: `eu_theme` cookie, else `data-default-theme`, else OS),
  `auth.rs` Viewer.theme, app.ts `syncTheme()` — so changing the
  default changed nothing for a browser that had ever picked a
  theme. The two sections made it worse: the default picker and
  the "your theme" picker were separate actions with separate
  saves.
- **Fix:** ONE "Theme" section inside `#manage-site` (admin.rs
  ~440–520): "Allow a saved theme" checkbox (belongs to the site
  form via `form="manage-site-form"`), ONE picker (`#theme-picker`,
  unchanged id, gained a "System" option — the way back to
  OS-following, and the value an admin picks to save "system" as
  the site default), one explanatory paragraph (admin vs editor
  wording). The control does BOTH things in one pick: app.ts
  applies it to this browser immediately via POST `/prefs/theme`
  (live swap, no reload, overwriting the saved choice) AND, for
  admins, manage.ts POSTs the same value to the new endpoint
  `POST /admin/theme` (admin only, guarded by
  `#theme-form[data-admin="1"]`); handler `theme_default_save`
  (admin.rs:1424) + route (line 50), JSON
  `{"ok": true, "default_theme": …}`, failure inline in
  `#theme-form-error` + error toast. New pure helper
  `combined_theme_values()` (admin.rs:1413);
  `parse_default_theme` delegates to it. `theme_selected` computed
  server-side. Editors without admin: the pick applies to their
  browser only, and the section says so.
- **Test:** Rust test `combined_theme_values_mapping` (admin.rs).
  Smoke test: POST /admin/theme theme=dark → 200 JSON ok; the
  served page's `data-default-theme` becomes "dark"; POST
  /prefs/theme dark → the page renders `data-theme="dark"`.

### 12. Nav-toggle toasts removed

- **What Lock wanted:** toggling top ↔ left must be silent — no
  "Navigation: Left" / "Navigation: Top" toast.
- **Fix:** removed the `toast(\`Navigation: …\`)` line in BOTH
  app.ts handlers (the `#nav-toggle` click handler ~3548 and the
  Manage radio-card `change` handler ~3580 — both switch the nav,
  so both go silent). The radio handler's `.catch` error toast
  ("Navigation switched in this browser, but the server setting
  did not save — try again.") is kept: a failed save is still
  worth knowing about.
- **Test:** grep for the removed strings (gone); real Chromium:
  clicking the toggle leaves `#toasts` empty.

### 13. Manage search as an icon

- **What Lock wanted:** the Manage search should live in the Manage
  subnavbar ("On this page: …") as a magnifying-glass icon at the
  right end, expanding into the input on click.
- **Fix:** the standalone `div.manage-search` is deleted
  (admin.rs:304); search now lives inside `nav.manage-nav` at the
  far right as `span#manage-search-wrap.manage-search-wrap.
  manage-search-collapsed` with `button#manage-search-toggle`
  (magnifier, `aria-expanded="false"`), same `input#manage-search`,
  "Esc clears" hint. manage.ts:142–260 `setSearchExpanded()`;
  Esc-with-text clears the query and stays expanded/focused;
  second Esc collapses + blurs; focusout-empty collapses (120ms
  grace). Same pill styling, same live filtering with `<mark>`
  highlights as v0.0.5. CSS in panels.css (`.manage-search-wrap`
  with `margin-left: auto`, collapsed input width 0 / padding 0 /
  border 0 / opacity 0 / visibility hidden, hint hidden when
  collapsed).
- **Test:** harness `frontend/tests/manage-search.test.mjs` —
  **37 passed, 0 failed** (was 24 in v0.0.5). Smoke test asserts
  `#manage-search-toggle` + `#manage-search-wrap` are in the
  subnav.

### 14. Manage shortcut errors inline + audit of ALL Manage forms

- **What Lock saw:** in Manage → Add a shortcut, errors did not
  show in the modal — the page just navigated away. (Correction
  to the report: there is no Add-shortcut *modal* — it is the
  inline form on the page. The disease was the same: a plain form
  POST that navigated away and swallowed the error.)
- **Fix:** the Add-shortcut form (`#shortcut-add-form`) submits
  via fetch; a 400 shows the server message inline in
  `#shortcut-add-error` under the Key field + `.field-error` on
  the Key input + toast; the page stays put; success toasts +
  reloads after 900ms. Generic `submitManageForm` in manage.ts
  intercepts every `form[data-manage-fetch]`: non-2xx → inline
  `.manage-form-error` + toast; network failure → "Could not reach
  the server — nothing was saved"; success → toast + 900ms delayed
  reload.
- **Audit — every Manage form checked (all in admin.rs unless
  noted):**
  - Site settings `#manage-site-form` → POST `/admin/site` —
    FIXED (fetch + inline error).
  - Pages & sections `#manage-apps-form` → POST `/admin/apps` —
    FIXED.
  - Theme `#theme-form` → POST `/prefs/theme` (handler in auth.rs)
    — checked; the JS path was already fetch, but its failure path
    was silent: `postTheme` in app.ts now checks `r.ok` and toasts
    `Theme did not save (${r.status}) — try again.` on failure,
    `Theme did not save — could not reach the server.` on network
    failure.
  - Shortcut edit rows — FIXED. Shortcut add — FIXED. Shortcut
    delete — FIXED (toast-only). Shortcut reset — FIXED
    (toast-only).
  - Backup now → POST `/admin/backups/now` — FIXED (success
    navigates to the redirect target `?backed_up=` banner, failure
    inline + toast).
  - Restore → POST `/admin/backup/restore` (multipart) — fixed
    SERVER-side (admin.rs:2066 now redirects with
    `?restore_error=…` for every failure, incl. multipart failures
    that used to be a bare 400 error page), because `app.ts` calls
    `form.submit()` which bypasses submit listeners.
  - Link tree add/edit/clone/move (modal, htmx) — checked OK as-is
    (global `htmx:responseError` toast, modal stays open).
  - Users add/edit/clone (modal, htmx) — checked OK
    (`hx-on--response-error` ERROR_TOAST). Users delete — checked
    OK. Disk usage — N/A (no form).
  - History restore POST `/admin/history/restore` (on
    /admin/history) — fixed the same way (failure now redirects
    with `?restore_error=…` instead of a bare 400 error page).
    History/backup restore-one POST
    `/admin/history/restore-backup`, `/admin/backups/{name}/restore`
    — same fix pattern applied.
- **Test:** smoke test — POST /admin/shortcuts with a duplicate
  key `/` → 400 with the plain-text reason
  `"/" is already used by "Focus search" (focus-search)` (AppError
  returns plain text + status, no redirect, no navigation).
  History/backups pages render the `?restore_error=` banner
  ("Restore failed: {e} — nothing was changed.").

### 15. Floating Save / Revert

- **What Lock wanted:** the Manage page has a ton of settings and
  the Save buttons are all over the place — a floating Save icon
  at the bottom right, plus a cancel/revert icon.
- **Fix:** `div#manage-floating-bar.manage-floating-bar` (rendered
  `hidden`, admin.rs:870) with `button#manage-floating-save` (icon
  `save` + "Save") and `button#manage-floating-revert` (icon
  `undo-2` — `rotate-ccw` does not exist in the sprite — +
  "Revert"). manage.ts:372–497: dirty-tracked forms are
  `form[data-manage-dirty]` (site, apps, shortcut add, each
  shortcut edit row, in document/section order);
  `snapshotForm()` serialises named controls (checkbox/radio by
  checked-ness); baselines at load; Save submits every dirty form
  sequentially via `submitManageForm({reload:false})`, one toast
  per section, a failure never skips later sections; reloads once
  at the end only if all succeeded. Revert uses `window.EUConfirm`
  (never `window.confirm`); on Confirm it `form.reset()`s every
  dirty form, clears errors, re-baselines, toasts. Deliberate
  exclusions: the theme picker (saves live) and the
  `navbar_position` radios (app.ts saves them on pick; tracking
  them would offer a lying Revert — Revert holds the radios'
  current choice across reset). The existing per-section Save
  buttons stay and keep working. CSS in panels.css, including the
  load-bearing `.manage-floating-bar[hidden] { display: none; }`
  (since `display: flex` would otherwise override the browser's
  built-in `[hidden]` hiding).
- **Test:** new harness `frontend/tests/manage-save.test.mjs` —
  **55 passed, 0 failed** (dirty → bar appears; save → toasts;
  revert → values restored). Smoke test asserts the bar + both
  buttons are present on /admin/tree.

### 16. Sticky subnav offsets in left mode

- **What Lock saw:** in left mode the Manage subnav was not at the
  top any more — and the same would happen to the other floating
  subnavs.
- **Root cause:** the sticky top values were computed from the top
  bar's height (`.manage-nav` top 4.5rem / 72px; CopyPasta /
  RemoteShell subnavs top 52px via `placeSubnav`). In left mode
  there is no live top bar, so the offset was wrong.
- **Fix (one place each, not three copies):** panels.css:
  `body.nav-left .manage-nav { top: .5rem; }` (was 4.5rem in both
  modes); pages.css: `body.nav-left .cp-subnav,
  body.nav-left .rs-subnav { top: 8px; }` (was 52px).
  `placeSubnav` in `frontend/src/pages/remoteshell.ts` rewritten
  to mirror copypasta.ts: no live `.topbar` → `"8px"`, plus a
  MutationObserver on `document.body` class (a resize alone never
  sees the mode toggle). copypasta.ts's `placeSubnav` was already
  correct — its follow-up fix in this round: it only wrote the top
  when a `.topbar` existed; in left mode the bar rides in a
  `<template>` (invisible to `querySelector`), so the subnav kept
  the CSS `top: 52px` and a live top→left switch left the stale
  inline value. Other sticky bars checked: `.sidebar` (top 16px,
  viewport-relative, correct in both modes), `.topbar` (top 0,
  correct). A grep for `position: sticky` confirmed these are the
  only sticky bars.
- **Test:** real Chromium — top mode: Manage subnav top 72px,
  CopyPasta subnav top = topbar height (65px, logged in — the user
  chip makes it taller than the 56px anonymous bar) + 8 = 73px,
  i.e. directly under the bar. Left mode: both subnavs top 8px.
  The 52px CSS value is now only the pre-JS fallback, and the
  test asserts the measured position, not the fallback.
### 17. Backups / history / single-file safety audit (the 30+ admins)

- **What Lock wanted:** history, minidiff, and backups working
  perfectly regardless of which app page is used — everything of
  every app page in the single JSON, safely updated every time, as
  30+ AI agent Windows 10 VM admins start using it, and still slim
  and fast.
- **Write-path audit:** grepped all 76 `.update(` call sites (ad.rs
  1, auth.rs 2, bookmarks.rs 5, kanban.rs 8, panels/board.rs 7,
  panels/widgets.rs 4, prefs.rs 3, copypasta.rs 9, admin.rs 18,
  remoteshell.rs 11, plus store-internal). **All** go through
  `JsonStore::update` → `JsonFileStore::update` (store.rs ~280):
  clone under lock → mutate → history snapshot
  (`data/history/admindash4/`, newest 50) → atomic temp+rename
  write → in-memory state update → full-system backup
  (`data/backups/<stamp>/`, newest 100, via
  `backup::snapshot_system`). No-op updates write nothing. No
  direct `fs::write` to the JSON exists anywhere else.
- **Bypasses found and fixed:** (1) **Backup restores bypassed the
  store lock** — the three Manage handlers called
  `backup::restore_backup` / `backup::restore_backup_folder`
  directly (5 call sites in admin.rs). Fix: new
  `JsonFileStore::restore_backup_folder(&self, name)` and
  `restore_backup_zip(&self, bytes)` in store.rs (~440–490) —
  take `write_lock`, call the backup function, then reload
  in-memory state from the restored file (migrating + writing back
  if the backup is an old schema version). (2) **Shared temp
  filename** — every writer used fixed `admindash4.json.tmp`;
  fixed to unique per-write temp names
  (`admindash4.json.<pid>-<n>.tmp`, still ending `.tmp` so
  `backup::data_files` skips leftovers) via `store.rs::tmp_path()`
  and `backup.rs::restore_tmp_path()`. (3) **`get()` migration
  write raced updates** — the reload path wrote a hand-edited
  migrated file while holding only the state `RwLock`, not
  `write_lock`; fixed to only write when `write_lock.try_lock()`
  succeeds (never blocks; `update()` calls `get()` while holding
  the lock and just skips the write; data is already migrated in
  memory, next update persists it), and it snapshots to history
  first.
- **Concurrency:** `write_lock: Mutex<()>` in store.rs (~165)
  **is real and effective**: `update()` and `restore()` hold it
  for the entire clone-mutate-write-snapshot sequence. Test
  `store::tests::concurrent_updates_lose_nothing` — 24 threads ×
  10 updates, each appending its own tag; **all 240 tags present,
  file parses afterwards. Passes.** Test
  `store::tests::store_restore_backup_folder_is_byte_identical` —
  snapshot, mutate, restore via the new wrapper; file byte-identical
  to pre-mutation bytes **and** in-memory state follows. **Passes.**
  `backup_now` (read-only snapshot) needs no lock because the
  atomic rename means it always reads a complete old-or-new file.
- **Restore verified end-to-end on the live server** (PORT=9999,
  temp data dir, seed copy — with the NEW store-wrapper handler
  path, re-verified after the coordinator's patch): boot
  healthz=200, `/`=200, home HTML contains
  `placeholder="Search…"`, file on disk after boot:
  `schema_version 7`, placeholder `Search…`. Login admin/admin →
  303, `/auth/whoami` → logged in as admin. `POST
  /admin/backups/now` → 303 `backed_up=20261123-071614-980`.
  Pre-mutation sha256 `3a0f8efbb541…`. Mutations via HTTP as admin:
  `POST /copypasta/notes` (title `RestoreSmokeNote`) → 303;
  `POST /api/remoteshell/hosts` (`RestoreSmokeHost`) → 200;
  `POST /admin/apps` with all visibility keys **except**
  `nav_anon_kanban` → 303 (kanban `navbar_anon` flips false).
  `POST /admin/backups/20261123-070710-853/restore` → 303.
  **Post-restore sha256 = `3a0f8efbb541…` — byte-identical.**
  Server still serves after restore: `/healthz` 200, `/` 200 with
  `placeholder="Search…"`, `/copypasta` 200 (0 occurrences of
  `RestoreSmokeNote`), `/api/remoteshell/hosts` = the 5 seeded
  example hosts, kanban visibility back to `navbar_anon: true`,
  `schema_version 7`. Backups grew (restore snapshots the
  pre-restore state first, as designed). One nuance: a later `GET
  /api/remoteshell/hosts` fired the lazy `ensure_migrated`
  (remoteshell.rs, converts legacy groups → saved hosts/commands
  and writes) and rewrote the file — afterwards **only** the
  `remoteshell` top-level key differs from the pre-mutation file.
  Expected, runs once; the byte-identical check was done
  immediately after the restore, before that read.
- **Single file still holds EVERYTHING** (16 top-level keys):
  `schema_version, site, tree, buttonboard, posts, widgets, kanban,
  admin_bookmarks, users, domain_users, user_prefs, ad, apps, tags,
  copypasta, remoteshell`. No second JSON store exists at runtime —
  the only runtime JSON read is `data/admindash4.json`;
  `backend/seed/legacy/*.json` are reference copies, never loaded.
  Only non-JSON data is uploads + CopyPasta attachment bytes.
- **Data deliberately outside the single JSON** (by design, not a
  bypass — for the docs): `data/uploads/` (user-uploaded files);
  `data/copypasta/` (CopyPasta attachment **bytes** — metadata incl.
  filenames is in the JSON, but bytes are **not** in backups since
  `backup.rs::data_files` only takes top-level files — so a restore
  can reference an attachment whose bytes were deleted after the
  backup; pre-existing design gap, not changed); `data/history/
  admindash4/` and `data/backups/` are the store's own dirs.
- **Slim and fast (measured after the build):** app.js 55,742
  bytes; copypasta.js 45,631; remoteshell.js 18,395; kanban.js
  8,971; manage.js 6,186; search.js 5,491; CSS app.css 28.8kb,
  panels.css 15.8kb, pages.css 14.0kb, kanban.css 4.0kb. Home page
  79,341 bytes. The growth over v0.0.5 is the SSE client, the
  upload state machine, and the Manage floating bar — a few KB
  total; the page is still one small HTML response with inlined
  search, no WASM, no CDN.
- **Schema v7:** live file whose `site.search_placeholder` is still
  the old default is rewritten to `Search…` on load (with a
  history snapshot first); custom placeholder never touched; file
  with no placeholder key gets the new default written in. See
  §1.
- **Import reproduction (both to /tmp, `diff` vs seed — empty diff,
  byte-identical):** import_admindash3.py → buttonboard **7 groups
  / 16 entries / 1 divider**; tree **23 nodes** (eudashboard2 only;
  dropped duplicate `wiki/`; top01 sample nodes removed: 14);
  admin bookmarks **2** (`Admindash3 -> /`, `cp/ ->
  http://cp/`); tags **5** `[#dioxus, #docs, #rust, #tests,
  #ubuntu]`; apps **7**; posts 1, widgets 2, kanban 3 columns;
  users 3 (admin, editor, bob); domain_users 1.
  import_eudashboard.py → tree **23 nodes**; admin_bookmarks **2**
  (rescued 0, merged 0); posts 1, widgets 2, kanban 3; users 3;
  domain_users 1; kept from base: buttonboard 7/16, tags 5, apps 7.

### 18. Stale per-file names fixed (bonus, found during the audit)

- **What was wrong:** user-visible strings and code comments across
  the codebase still named the old eudashboard2 per-file layout —
  `data/ad.json`, `data/config.json`, `data/tree.json`,
  `data/users.json`, `data/domain-users.json`,
  `data/user-prefs.json`, `data/history/tree/` — files that do not
  exist in admindash4. The Manage page told Lock to "edit
  data/tree.json by hand"; the login page said the default accounts
  "live in data/users.json"; the AD page said settings "were written
  to data/ad.json". Lock edits the single JSON by hand — those
  strings sent him to files that are not there.
- **Fix:** every occurrence now names `data/admindash4.json` (and
  `data/history/admindash4/`), with the section where it matters
  (`tree`, `site`, `users`, `domain_users`, `user_prefs`, `ad`).
  Files: ad.rs, auth.rs, admin.rs, model.rs, panels/mod.rs,
  panels/board.rs, prefs.rs, config.rs, layout.rs, pages.rs,
  schema.rs, search.ts, app.ts. The one historical sentence in
  store.rs ("the old eudashboard2 per-table files … are gone at
  runtime") was already accurate and is unchanged. Verified by grep:
  zero remaining references to the old file names in code.
- **Maud lesson (for the next person who touches the nav):** class
  toggles use the DOT form `p.cupcake[is_cupcake]` —
  `class=[("active", cond)]` is NOT a toggle list; it parses as a
  Named attribute with an Optional value whose cond is the tuple,
  producing `expected (&str, bool), found Option<_>`. Optional
  attributes use `attr=[Option]` brackets (parens render the
  Option literally — E0599). All 6 active-link sites were converted
  to the dot-toggle form. Also: `&` in a sed replacement means the
  whole match — one sed pass corrupted admin.rs:255 that way and
  had to be repaired by hand.

### Verification (v0.0.6, this VM, 2026-11-23)

- `cargo test`: **75 passed, 0 failed, 0 warnings** (68 in v0.0.5
  + 1 combined-theme test + 3 SSE server tests + 3 store tests).
  `cargo build` clean; binary 146,497,728 bytes (debug).
- Frontend: `npm install` + `npm run build` + `npm run typecheck`
  all clean. Bundle sizes above (§17).
- Harnesses (all green): flyout 9/9, flyout-unpinned 48/48,
  flyout-pin 87/87, copypasta-keys 38/38, copypasta-preview 31/31,
  copypasta-whitespace 29/29, **copypasta-upload 40/40 (new)**,
  **copypasta-sse 37/37 (new)**, modal-drag 29/29, shortcuts
  (all passed), manage-search 37/37 (was 24), **manage-save 55/55
  (new)**, **search-expand 11/11 (new)**, **board-drag 15/15
  (new, jsdom)**, **board-drag-browser 7/7 (new, real Chromium)**,
  **board-keys 14/14 (new)**.
- HTTP smoke test `scripts/smoke-v006.py`: **71 checks, all
  passed** (top + left modes, every page's active highlight, SSE
  stream + event, star gold, single Theme section, Manage search
  icon, floating bar, duplicate-key 400, theme default change,
  backup → mutate → restore byte-identical, left-mode System
  auto-expanded, no search gap on /board). Real-Chromium checks
  `frontend/tests/browser-v006.test.mjs`: **17 checks, all
  passed** (brand→toggle gap 10px at 1440/1024, no search flash,
  one `/` focuses, restored query + icon-only labels, sticky
  offsets in both modes, silent nav toggle).
- `scripts/download-assets.sh` passes (186 downloaded, sprite 186
  symbols 41040 bytes, Material Symbols kept, fonts.css ok);
  `scripts/check-icons.sh`: OK — 182 referenced names, 186
  manifest entries, all present. `docker-compose.yml` parses OK.
  Both import scripts reproduce the seed byte-identically (§17).
- No live credentials: grep of the delivered zip for the old live
  hostnames returns 0 matches; no `id_rsa` private key anywhere.

### Not verified in a real browser

- Upload progress / `upload.onload` behaviour in a real browser;
  Ctrl+Enter + Ready→Done flow by hand; star/protect gold by eye
  in both themes; SSE EventSource reconnect, badge flips, two tabs
  seeing each other's cards live (the two-computer test is Lock's
  — see §5); the 25s SSE heartbeat (code-level only); subnav fix
  on a real live toggle click; flyout pinning with a real mouse;
  card header alignment at ~320px grid width; widget alert popup
  on a real click; RemoteShell wizard + details + edit dialogs by
  hand; Manage search by hand; flyout delay felt by hand; the
  floating Save/Revert bar by hand (harness only); modal
  drag/resize with a real pointer; physical CopyPasta keys +
  real-clipboard paste; WinRM on a real Windows box; Docker build;
  nginx CNAMEs; AD login. See [TODO.md](TODO.md) §0 for Lock's
  test list for this round.

## v0.0.5 — 2026-11-23

Single-pin flyouts, the CopyPasta New-preview fix + card style fix,
RemoteShell hidden by default, the three-visibility-columns model
for Pages & sections, the RemoteShell wizard reorganisation, the
real widget alert popup, a configurable flyout close delay, and a
search box for the Manage page itself.

### 1. Single-pin rule — pinning a second flyout unpins the first

- **What Lock saw:** pin "Virtualization", then pin "Docs", and the
  Virtualization menu stayed open too — multiple pins were allowed,
  so the screen filled up with pinned menus.
- **Root cause:** `pinFlyoutChain` (app.ts) only ADDED to
  `pinnedFlyouts`; `toggleFlyout` only unpinned the one flyout
  clicked. Nothing ever unpinned a previously pinned chain — the
  `openFlyout` pinned path closed non-ancestors, but the
  `toggleFlyout` path (click a hover-opened flyout to pin it) called
  `pinFlyoutChain` directly with no close at all.
- **Fix:** `pinFlyoutChain` first unpins + closes every previously
  pinned flyout that is not the new pin and not an ancestor of it
  (snapshot via `Array.from(pinnedFlyouts)` — `closeFlyout`
  mutates the set), then pins the new flyout + its ancestor chain
  as before. Clicking an already-pinned flyout still unpins just
  that level; Esc still closes only the topmost; hover never unpins.
  Closing only non-ancestors means the new pin's own row is never
  inside a panel closed here, so no rect is ever measured inside a
  just-hidden panel (the v3.4/v0.0.4 (8, 8) rule).
- **Test:** new harness `frontend/tests/flyout-pin.test.mjs` —
  **87 passed, 0 failed** (pin Virt → pin Docs; the regression case
  of click-pinning a level-3 chain then pinning Docs; pin level-3 →
  pin unrelated top-level; click-pinned unpins just that level; Esc
  closes only the topmost; hover never unpins; delay cases). The
  old `pinFlyoutChain` was temporarily restored to prove the
  harness catches the bug: 9 checks failed, then it was restored.
  `flyout.test.mjs` 9/9 and `flyout-unpinned.test.mjs` 48/48 still
  pass.

### 2. CopyPasta New-card preview — reproduced first, then fixed

- **What Lock saw:** the code preview showed in the "New card"
  window even though it is supposed to be hidden by default.
- **Reproduced first:** new harness
  `frontend/tests/copypasta-preview.test.mjs` run against the
  unfixed v0.0.4 build: **16 passed / 13 failed**. Root cause,
  two defects: (a) `previewShown` was read from localStorage
  `cp_preview` **once, at init**; `applyPreviewPref()` ran once at
  init; `openNew()` never re-applied it — so the New modal showed
  whatever init-time state it was left in, not the stored pref. In
  practice Lock had clicked "Show preview" once, and that `"show"`
  persisted in his browser forever. (b) `openEdit()`'s file branch
  wrote `editPreview.hidden = true` directly, bypassing the pref —
  with `cp_preview="show"` the preview hid while its toggle still
  read "Hide preview" / `aria-expanded="true"`.
- **Fix (copypasta.ts):** `applyPreviewPref()` now **re-reads
  localStorage on every call** (on a storage failure, e.g. private
  mode, it keeps the in-memory choice so a toggle still works), and
  it is called on **every modal open**: `openNew()`,
  `attachFileToNew()` (paste-to-attach), and both `openEdit()`
  branches. The file branch now clears stale preview text
  (`innerHTML = ""` — the `:empty` CSS rule hides it anyway)
  instead of forcing `hidden = true`, so label and state always
  agree. Rule as specified: hidden on every fresh open unless the
  stored pref is `"show"` (persists across sessions as before);
  fresh/cleared storage shows it hidden.
- **Test:** `copypasta-preview.test.mjs` **31 passed, 0 failed**
  (fresh storage → hidden; stored `show` → visible; toggle on →
  visible, reopen → visible; toggle off → hidden; storage changed
  after load in both directions → reopen follows the current pref;
  file-edit label/state agreement; paste-to-attach applies the
  pref; CSS/markup assertions). Keys 38/38 and whitespace 29/29
  still pass.

### 3. CopyPasta card style fix (Lock's screenshot)

- **What Lock saw:** in list and grid view, an attached image
  looked odd — a small cropped box with the filename repeated
  beside/below it, laid out differently in each view — and in grid
  view the top-right action icons were not aligned: on the card
  with the least content they dropped to their own row.
- **Root cause:** `.cp-head`/`.cp-actions` were `flex-wrap: wrap`
  (pages.css), so a long title pushed the buttons to a second row;
  the image `<img>` had only an inline style (max-height 180px,
  object-fit contain, display block) and no layout container; and
  the filename was rendered twice (header + `span.cp-filename` in
  the `.cp-file` block).
- **Fix:** (a) the card header is now a FIXED non-wrapping row:
  title on the left (ellipsis when long, full title in its `title`
  tooltip), the 7 action buttons in a fixed non-wrapping row on the
  right (`flex: none`, same 30px buttons, same order). (b) One
  image treatment per view, both fixed `16/10` aspect ratio with
  `object-fit: cover`: grid is a full-width top strip with rounded
  top corners; list is a fixed 120px thumb on the left with the
  type badge to its right. Click/double-click still opens the
  lightbox. (c) The duplicate `span.cp-filename` is gone — the
  filename appears once, in the header; the PNG/type badge stays
  in the meta line. Grid cards are flex columns with
  `.cp-foot { margin-top: auto }`, so the meta line (size, expiry,
  timestamp) pins to the card bottom regardless of content length.
  Buttons, lightbox, favourite gold and per-action colours are
  untouched.
- **Test:** served `/copypasta` HTML + CSS rules verified; the
  preview harness asserts the markup/CSS. The three-cards-one-y
  check is CSS reasoning, not a rendered measurement (no browser
  in the sandbox): the header is a single non-wrapping 30px row
  starting at the same card padding-top in both views, and
  everything variable-height sits below it — confirm visually at
  a narrow grid width (~320px cards), where the title is most
  squeezed (TODO §0).

### 4. RemoteShell hidden by default when logged out

- **What changed:** `remoteshell` ships with `navbar_anon: false`
  (see §5) — a fresh install hides RemoteShell from anonymous
  visitors; it is in the nav only after login. The v5→v6
  migration applies the same default to a live v0.0.4 file: even a
  file that had `remoteshell_hidden: false` migrates to
  `navbar_anon: false` (unit-tested, both old branches). This is a
  deliberate default change, not a bug fix: if Lock wants it
  visible logged out again, it is one checkbox in Manage → Pages &
  sections → RemoteShell → "Shown on Navbar (without logon)".

### 5. Pages & sections — three visibility columns (replaces On + Hidden)

- **Why:** "On" + "Hidden from visitors" could not say what Lock
  wanted: the home page is the SAME for logged-out and logged-in
  visitors, but the nav differs — so one "hidden" flag conflated
  two things, and three apps had no hidden flag at all.
- **New model — ONE home:** `apps[].visibility` in the single JSON
  file, next to the app it describes (`AppVisibility { homepage,
  navbar_anon, navbar_logged_in }` in model.rs, with helpers
  `any_on()`, `is_off()`, `navbar_visible(logged_in)`,
  `reachable_for(logged_in)`, `search_visible(logged_in)`). The
  old `AppEntry.enabled` and all seven `SiteConfig *_hidden`
  fields are deleted; `POST /admin/site/toggle-section` is deleted
  (nothing called it). The table edits it, and nav, home, route
  checks and search all read it through `AppEntry::visibility`,
  so they can never disagree.
- **Columns:** (1) "Shown on Homepage (with & without login)" —
  the panel/button section shows on the home page for everyone;
  (2) "Shown on Navbar (without logon)" — the nav link shows for
  anonymous visitors; (3) "Shown on Navbar (with Logon)" — the nav
  link shows for logged-in users. All three unchecked is OFF (its
  route 404s for everyone, disappears from search). Field names
  `home_<id>`, `nav_anon_<id>`, `nav_loggedin_<id>`; one POST
  (`/admin/apps`) saves the whole table.
- **Defaults (exactly as Lock specified):**

  | App | Homepage | Navbar anon | Navbar logged-in |
  |---|---|---|---|
  | ButtonBoard | ✓ | – | – |
  | CopyPasta | – | ✓ | ✓ |
  | RemoteShell | – | – | ✓ |
  | Message Board | ✓ | ✓ | ✓ |
  | Widgets | ✓ | – | ✓ |
  | Kanban | – | ✓ | ✓ |
  | Links | ✓ | – | ✓ |

  ButtonBoard's homepage box means "the ButtonBoard buttons show
  on home" (its route IS home, so all-off hides the buttons while
  home itself still loads — noted in its row description).
- **Route rule (a correction to the brief, made deliberately):**
  a page serves a viewer iff `homepage OR that viewer's navbar
  flag`. The brief's shorthand ("any flag serves the route")
  conflicts with its own acceptance test (anon `/remoteshell`
  404 by default): any-flag would make "hide RemoteShell when
  logged out" nav cosmetics anyone could bypass by typing the
  URL. This matches the old hidden semantics. Search uses the
  same rule (`search_visible == reachable_for`), so search never
  finds a page its viewer could not open. API endpoints keep the
  old any-flag gate (as in v0.0.4, where they only checked
  `enabled`); only page GETs are viewer-gated.
- **Migration v5→v6 (schema.rs `ad4_v5_to_v6`, unit-tested):**
  enabled=false → all false; enabled=true + hidden=false →
  homepage per the home-apps list, navbar_anon true,
  navbar_logged_in true; enabled=true + hidden=true →
  `{F, F, T}`. RemoteShell `navbar_anon` is false in BOTH old
  branches (§4). Rows that already carry `visibility` (the new
  seed) are kept untouched; old `enabled` + site `*_hidden` keys
  are deleted from the stored file. Schema version is now **6**
  (seed still ships at 1, as the import scripts write it;
  migration brings it to 6 on load). `kanban.rs` had no route
  check at all — its page + `/kanban/board` fragment are now
  gated the same way.
- **Test:** `cargo test` 68 passed (was 62; +6: model defaults,
  3 schema migration tests, search all-off test, store toggle
  test rewrite). Dev-server smoke (46 checks, all pass), two
  phases: a live v0.0.4 file migrates on disk to v6 with old keys
  deleted and RemoteShell `navbar_anon=false`; anon nav preserves
  old visibility except RemoteShell; anon `/remoteshell` 404 by
  default, logged-in 200; Manage shows the three columns with
  Lock's defaults; unhiding RemoteShell via Manage → anon 200
  and persisted to disk; all three boxes off → 404 for anon AND
  logged-in; `home_board` off → board panel gone from home,
  `/board` still 200, restored afterwards. Fresh seed: anon nav
  lacks RemoteShell/Widgets/Links, has CopyPasta/Kanban/Board;
  anon `/remoteshell` 404, `/widgets` and `/links` 200 (homepage
  on).

### 6. RemoteShell reorganisation — wizard first, details below

- **What Lock saw:** the page worked but was long and hard to
  follow — the guided steps were there, but Hosts, Host groups,
  Commands & scripts and history all sprawled down the page.
- **Fix:** (a) the subnavbar is now sticky in CSS (`.rs-subnav`
  in pages.css, exactly CopyPasta's `.cp-subnav` values —
  `position: sticky; top: 52px; z-index: 30`), so the mode switch
  + Run button stay reachable while scrolling; the host picker
  moved out of the subnav into wizard Step 1. (b) The first screen
  is now just the wizard (`section.rs-wizard`, one bordered
  `.rs-step` per step) + Output: Step 1 Where (saved host/group
  dropdown + the One-off host inline form), Step 2 What (saved
  command picker + script toggle + the highlighted editor,
  overlay unchanged), Step 3 Run (one big ▶ Run button). Below
  it, Saved hosts, Commands & scripts and Job history are
  collapsed `<details>` sections — chosen over tabs because they
  need no JavaScript to open/close, each opens independently, and
  they degrade gracefully; the #tag filter and chips auto-open the
  section they match in. Step 1 uses the existing picker dropdown,
  not cards — cards would have duplicated its host/group state and
  sync logic. Editing a host / host group / command now opens a
  native `<dialog>` (drag-by-title, double-click maximise, resize
  grip, Esc-closes-topmost all come from app.ts's existing
  delegated listeners — no second modal system); the three inline
  manage forms are gone, and "＋ Add group" is new (groups
  previously had no add button). A failed save shows its error
  inside the open modal instead of behind it. (c) Friendly
  examples: the migration now creates **linux-svr01, linux-svr02**
  (SSH), **windows-svr01, windows-svr02** (WinRM), plus the kept
  localhost/bash host; example saved commands **ls, uptime,
  hostname, df -h, whoami** (8 migrated commands total). The
  wizard labels them explicitly as placeholders — "edit the
  hostname to point at your own server, they will not resolve
  as-is." `server.example.lan` is gone from the seed, the import
  script, and the page placeholders.
- **Unchanged:** ssh2, winrm-rs, bash guard, run-group/run-script/
  run-host-group endpoints, #hashtags, history, ssh-password
  default (verified `selected` in all three method selects on the
  served page), the 15 s timeout, passwords never stored/logged.
- **Known limit:** the new edit dialogs are not covered by app.ts's
  dirty-modal guard (it only tracks the shell `DIALOG_IDS`), so
  Esc / ✕ / backdrop click closes a half-filled host/command form
  without asking "Close without saving?". Drag, maximise, resize
  and Esc-closes-topmost do work.
- **Test:** `/remoteshell` 200 (76 KB) on the served page: sticky
  `.rs-subnav`, wizard steps 1/2/3, big Run button, host picker in
  Step 1, all three `<details>` + all three dialogs, example
  hosts/commands, placeholder warning text. Live execution: bash +
  localhost + hostname → rc 0; bash + linux-svr01 → refused by
  the bash guard with the exact message. Both import scripts still
  reproduce the seed with 0 diff lines.

### 7. Widget alert — the real popup is back

- **What Lock saw:** the "Plain JavaScript button" widget
  (`console.log("hello world"); alert("hello world");`) showed
  no popup when clicking "▶ Run" or "Say hello" — it used to work
  in eudashboard2.
- **Root cause (found, not guessed):** `buildWidgetSrcdoc`
  (app.ts) deliberately overrode `window.alert/confirm/prompt`
  to log to the console pane instead of opening a modal (v3.14
  §3 comment: "a blocking popup has no place in it"). So in the
  workbench, clicking Run then "Say hello" logged
  `"alert: hello world"` to the console pane and showed NO popup.
  The server srcdoc (panels/widgets.rs, navbar launches) keeps the
  real alert, and the workbench iframe's sandbox already includes
  `allow-modals` (widgets.rs:342) — so a real alert CAN work there.
- **Fix:** the shim now captures the originals before overriding
  (`_alert`, `_confirm`, `_prompt`) and logs AND calls them —
  but only on an explicit Run. `buildWidgetSrcdoc(..., allowModals
  = false)`: Run passes `true` (real popup + console line);
  the live auto-rebuild (HTML/CSS typing, 800 ms debounce) passes
  `false` (log-only). That split is deliberate: the live rebuild
  re-runs the script on every debounced keystroke, so a real alert
  there would pop a modal over the preview you are typing in on
  every edit. The server srcdoc is unchanged.
- **Test:** the shim source contains the log-then-call pattern;
  the iframe sandbox still contains `allow-modals`; Run rebuilds
  through `buildWidgetSrcdoc` (confirmed — `rebuildPreview` is
  the only srcdoc path, used by both Run and the live preview).
  Honest limit: a real popup can only be confirmed by clicking
  in a real browser (headless cannot click it) — Lock's test list
  gets that step (TODO §0).

### 8. Flyout close delay — now a Manage setting

- **What changed:** `SiteConfig.flyout_close_delay_ms` (default
  **600 ms** — "a bit longer" than the old 200 ms; the hover-OPEN
  delay stays 150 ms). Manage → Site settings has a number input,
  "Flyout menus: seconds before a menu closes after the mouse
  leaves (0–2 seconds)", saved via `POST /admin/site`, validated
  server-side (missing → keep current value; out-of-range →
  clamped to 0..=2000 ms; non-finite → 400; non-numeric → axum's
  `Form` rejects the whole post, 400). app.ts reads it from
  `data-flyout-close-delay` on `<html>` (same pattern as
  `data-default-theme`), falling back to the search input `#q`
  (same pattern as the search settings), else 600 ms, clamped
  client-side too, and uses it for the hover-close timer in BOTH
  nav modes. The hardcoded `}, 200)` is gone — the only remaining
  `200`s in app.ts are the `0..=2000` clamp bound, the SVG `2000`
  namespace, and the unrelated 200-char toast truncation.
- **Test:** `flyout-pin.test.mjs` covers the delay (from `<html>`,
  from `#q`, default 600, clamping, non-number fallback) plus
  source guards (no hardcoded 200 ms, hover-open still 150 ms);
  backend unit tests cover the seconds→ms conversion and the
  parse/validation. The served page carries the configured value
  via the new `data-flyout-close-delay` attribute on `<html>`.

### 9. Manage search — a search box for the Manage page itself

- **What changed:** a pill search box at the top of
  `/admin/tree`, in the same style as the main search box
  (`#search-wrap` pill), that searches ONLY this page's own
  settings. Typing filters the Manage sections live: sections
  whose text does not contain the query hide, matching ones stay
  and get their matches highlighted with `<mark>`, the first
  match scrolls into view (only when it changes, so typing does
  not keep yanking the page), and the matching "On this page"
  links hide with their sections. Esc clears the box and shows
  everything again. It never navigates away or searches
  bookmarks. It covers every section: Site settings, Pages &
  sections, Link tree, Users (including the Active Directory text
  inside it), Backup, Disk usage, Keyboard shortcuts.
- **How it works (for study):** `frontend/src/pages/manage.ts`
  (new file, loaded only on the Manage page via
  `/static/manage.js`, new entry in build.mjs). The highlighting
  walks `childNodes` recursively — no TreeWalker, no `innerHTML`
  rewrite — so form fields, buttons and existing markup are never
  touched: only plain text nodes get `<mark>` wrappers, and
  clearing unwraps them again. An `<input>`'s value is not text,
  so a field whose value matches does not by itself match its
  section.
- **Test:** new harness `frontend/tests/manage-search.test.mjs`
  — **24 passed, 0 failed** (empty query, "theme" → only Site
  settings, Esc clears, no-match hides all, "directory" → only
  Users, no re-scroll on the same query, form values never
  highlighted, source guard). One harness bug found while testing
  it (the fake DOM's `className` did not sync with `classList`,
  and `normalize()` broke the `childNodes` alias) — fixed in the
  harness, not in the shipped code.

### 10. Verification (re-run by the coordinator)

- `cargo test`: **68 passed, 0 failed, 0 warnings** (62 at
  v0.0.4 + 6: model defaults, 3 schema migration tests, search
  all-off test, store toggle test rewrite).
- Frontend: `npm run build` + `npm run typecheck` clean;
  `download-assets.sh` + `check-icons.sh` pass. Harnesses:
  flyout 9/9, flyout-unpinned 48/48, flyout-pin 87/87,
  copypasta-keys 38/38, copypasta-preview 31/31,
  copypasta-whitespace 29/29, modal-drag 29/29, shortcuts pass,
  manage-search 24/24.
- Import scripts: both reproduce the seed byte-identically
  (`diff` clean). `docker-compose.yml` parses OK.
- Dev-server smoke (PORT=9999, temp data dirs, servers killed
  afterwards) — see the delivery notes; headline checks: `/` 200
  top + left modes; anon `/remoteshell` 404 by default, 200 after
  unhiding from Manage; Manage shows the three columns with
  Lock's defaults; `/copypasta` 200 with the fixed card header
  and image rules; `/remoteshell` 200 with the wizard +
  `<details>` sections + example hosts; `data-flyout-close-delay`
  present on the served `<html>`; Manage search input present on
  `/admin/tree`; `/board`, `/widgets`, `/links`, `/kanban`,
  `/help` 200; `/api/shortcuts` still works.

### Not verified in a real browser

Flyout pinning with a real mouse (single-pin rule); the CopyPasta
card header alignment at a narrow grid width (~320px cards) and
the image strip by eye; the widget alert popup on a real click
(Run → Say hello); the RemoteShell wizard + `<details>` + edit
dialogs by hand (incl. the missing dirty-guard ask on a half-filled
dialog, §6); Manage search by hand (typing + Esc); the flyout
close delay felt by hand; WinRM against a real Windows box;
Docker image build; nginx CNAME routing; AD login. All listed in
TODO §0 (Lock's test list for this round).

## v0.0.4 — 2026-11-23

Full left-nav move, icon nav + tooltips, the unpinned-flyout fix,
real widget migrations, CopyPasta image/lightbox/whitespace/favourite
fixes, draggable modals everywhere, one toast helper, a beginner
RemoteShell, the System/Admin ButtonBoard model, hidden flags for
every row, and editable global keyboard shortcuts.

### 1. Flyout bug — the unpinned hover chain landed at (8, 8)

- **What Lock saw:** hover System Bookmarks → Virtualization (do
  NOT click/pin) → Proxmox, and node01/node02 landed at the
  top-left of the page instead of next to Proxmox. Left mode did it
  too. Pinning ONLY the root and then hovering deeper worked, which
  is why the pinned path looked fine.
- **Reproduced first:** new harness
  `frontend/tests/flyout-unpinned.test.mjs` (same no-jsdom pattern
  as `flyout.test.mjs`: it extracts the REAL flyout functions out
  of `app.ts`, transpiles them with esbuild, and drives them in a
  `vm` context against a minimal fake DOM that mirrors
  `layout.rs` — move-to-`<body>` on open, hidden panels measuring
  all zeros, `closest(".topnav")` only inside the top navbar).
  **Before the fix: 23 passed / 25 failed.** The unpinned hover
  chain failed in BOTH modes (root + level-2 closed, level-3 at
  "8px"/"8px", and marked `data-downward` in top mode); the
  pin-root-then-hover control passed, exactly as reported.
- **Root cause — two defects that combine:**
  1. `ancestorFlyouts(node)` walked the DOM parent chain. An open
     flyout is MOVED to `<body>`, so a node inside it is no longer
     a DOM descendant of its GRANDPARENT flyout: walking up from
     Proxmox found only the Virtualization panel, never the System
     Bookmarks dropdown. `openFlyout` then closed the root as a
     "non-ancestor", and `closeFlyout(root)` recursively closed
     Virtualization too (its home `<li>` IS still inside the root
     panel). The pinned path hid this — `pinFlyoutChain` +
     `keepPinned` kept pinned ancestors alive — which is why
     pin-the-root-then-hover worked.
  2. `positionFlyout` then measured the Proxmox row inside the
     just-hidden panel (all zeros) — the v3.4 (8, 8) bug, back
     through the hover path. `openFlyout` also decided `downward`
     AFTER the closes, when the row's chain, re-homed back into
     `.topnav` by the closes, made a level-3 flyout think it was a
     root dropdown.
  3. A second failing flow the brief did not name, found by the
     same harness: click-pinning EVERY level in turn also landed
     at (8, 8) — a pinned open is an explicit switch (`keepPinned`
     off), so the pinned root was closed as a non-ancestor and the
     chain collapsed the same way.
- **Fix (app.ts flyout section only):** the ancestor chain is
  recorded at open time — new `flyoutParent` WeakMap (each flyout
  remembers the panel its home row lived in) + `containingFlyout`
  (the immediate parent panel, the one thing a DOM walk can still
  prove after the move) + `flyoutAncestors` (the recorded chain).
  `ancestorFlyouts(node)` now returns the immediate parent from
  the DOM walk plus every deeper level from the recorded chain,
  which the move to `<body>` cannot break; `closeFlyout` closes
  descendants via that chain too (the old `flyout.contains(home)`
  test only found immediate children — a grandchild's home lives
  inside the child's moved panel — and is kept as a fallback).
  And `openFlyout` measures the row rect + the `downward` flag
  BEFORE the close loop and passes the pre-measured rect to
  `positionFlyout(flyout, row, rect)`, so even if a future close
  ever hides the row first, the position still comes from the live
  measurement. The 150 ms open / 200 ms close-grace / click-pin
  behaviour is untouched, and only the root dropdown drops
  downward (the v0.0.3 §2 rule is unchanged).
- **After the fix: 48 passed / 0 failed** (unpinned hover chain,
  click-pin-every-level chain, and pin-root-then-hover, in BOTH
  modes; level-3 lands right of the Proxmox row at every depth
  checked; closing the root closes the whole chain; source guards
  that the rect/`downward` reads sit above the close loop). The
  old harness still passes **9/9**.
- **How to test:** top mode, hover System Bookmarks →
  Virtualization → Proxmox (no clicking) and check node01/node02
  sit to the right of Proxmox; repeat with a click-pin on every
  level; repeat both in left mode; then close the root and check
  the whole chain closes. A real-mouse check at depth 3+ in both
  modes is still on the TODO list (the harness drives `openFlyout`
  the way the 150 ms timer does — the timers themselves are
  unchanged, not re-proved).

### 2. Modals — drag + resize everywhere, one shared helper

- **What Lock saw:** the CopyPasta "New card" modal was NOT
  draggable from its top, even though its code looked like it
  should be.
- **Root cause (measured, not guessed):** CopyPasta's modals are
  custom divs with their OWN drag copy in `copypasta.ts`, and that
  copy set `modal.style.left/top` on drag — but a `.cp-modal` is a
  STATIC flex item inside its overlay (no `position` set), and
  left/top do NOTHING on a static element. The handler ran, the
  numbers were written, the modal never moved. (Its
  relative-offset math was wrong for the same reason: `left =
  e.clientX - startX` is an ABSOLUTE viewport coordinate, which is
  only correct once the modal is `position:fixed`.)
- **Fix — one shared implementation, `window.Ad4Modal =
  { makeDraggable(el, handleSelector), makeResizable(el) }`
  (app.ts):** `startModalDrag` switches the element to
  `position:fixed` at its current rect BEFORE moving it, so the
  same code drags a `<dialog>` and a `.cp-modal` alike. Drag is by
  the header/title bar ONLY — never by a button or input inside it
  (the ✕ and CopyPasta's tab buttons live in the header, and a
  drag started on one is ignored). Position is clamped to the
  viewport (at least 80 px of width and 40 px of height stay on
  screen), so a modal can never be dragged somewhere unreachable.
  Double-click the header maximises / restores (dialogs: the
  `.maximized` class, as before; div modals: the inline geometry
  is saved and restored). `makeResizable` adds an explicit
  bottom-right grip (`.ad4-resize-handle`, styled in `app.css`);
  dialogs ALSO keep their native CSS `resize: both` grip, so a
  dialog resizes either way. A modal whose CSS says `resize:none`
  (CopyPasta's `.cp-modal-small`) gets no JS grip either. Esc
  still closes the topmost modal — native `<dialog>` behaviour
  (plus the `cancel` guard) for shell dialogs,
  `closeTopmost()` for CopyPasta's; this helper deliberately adds
  no second Esc path. The dialog focus-trap / Tab-wrap behaviour
  is untouched (the grip is an `aria-hidden` div, never focusable).
- **Wiring:** shell dialogs get drag/maximise from the two
  delegated listeners (delegation covers dialogs built later, like
  the editor's link dialog, with no per-dialog call) and the
  resize grip from `openDialog` plus a lazy bind on the first
  pointerdown inside any dialog (which covers `#modal`, opened by
  `htmx:afterSwap` via `showModal()`, and the link dialog).
  CopyPasta wires its div modals with the guarded call
  (`if (window.Ad4Modal)`), at load for every server-rendered
  `.cp-modal` and in `ensurePalette` for the dynamically built
  palette modal; `closeModal` resets a modal's inline geometry so
  a reopened modal is centred at its default size again. The old
  local CopyPasta drag handler is deleted.
- **Modal audit (handler attached + headless check where
  possible):**

  | Modal | Drag | Resize | Maximise | Esc |
  |---|---|---|---|---|
  | login (`#login-modal`) | delegated `.modal-title` ✓ | native grip + JS grip via `openDialog` ✓ | delegated dblclick ✓ | native + dirty guard ✓ |
  | widget (`#widget-modal`) | same ✓ | same ✓ | same ✓ | same ✓ |
  | navjs (`#navjs-modal`) | same ✓ | same ✓ | same ✓ | same ✓ |
  | editor (`#modal`: node/user/bookmark/kanban forms, icon picker) | delegated ✓ (title tagged by `tagModalTitle`) | native grip + JS grip via lazy bind ✓ | delegated dblclick ✓ | native + dirty guard ✓ |
  | confirm (`#confirm-modal`) | delegated ✓ (`h2.modal-title` in shell) | native + JS grip via `openDialog` ✓ | delegated dblclick ✓ | native (never guarded) ✓ |
  | editor link dialog (dynamic `.link-dialog`) | delegated ✓ | native grip + JS grip via lazy bind ✓ | delegated dblclick ✓ | native ✓ |
  | CopyPasta New / Edit (`.cp-modal`) | `Ad4Modal` ✓ | JS grip + CSS `resize: both` ✓ | dblclick (new — CopyPasta never had it) ✓ | `closeTopmost` ✓ |
  | CopyPasta Help / Lightbox (`.cp-modal`) | `Ad4Modal` ✓ | same ✓ | dblclick ✓ | `closeTopmost` ✓ |
  | CopyPasta Delete / Delete-all / Discard / Palette (`.cp-modal-small`) | `Ad4Modal` ✓ | none by design (`resize:none`) | dblclick ✓ | `closeTopmost` ✓ |
  | RemoteShell | no custom modal — deletes use native `confirm()` (see §3 note) | — | — | — |
  | Board composer | inline, not a modal | — | — | — |

  The lightbox (`.cp-modal.cp-lightbox`, added this round by the
  CopyPasta worker in `copypasta.rs`) is covered by the same
  load-time enumeration — its head carries `.cp-modal-head`, so
  the shared wiring picks it up with no extra code.
- **Harness:** new `frontend/tests/modal-drag.test.mjs` (same
  extract-the-real-functions pattern): **29 passed / 0 failed** —
  a static div modal moves by the pointer delta (the exact
  CopyPasta bug), a dialog moves the same way, a drag from a
  header button does nothing, clamping at all four edges,
  maximise/restore for dialogs and div modals, grip resize with
  the 240×160 minimum, no grip on `resize:none`, idempotent
  binding.
- **How to test:** open each modal above, drag it by its title
  (not by the ✕), double-click the title to maximise and again to
  restore, drag the bottom-right corner to resize, press Esc.
  Real-pointer checks (drag with a real mouse, the grip under a
  real pointer, the lightbox modal) are still on the TODO list.

### 3. Toasts — one shared helper, everywhere

- **What was wrong:** FOUR separate toast definitions did the
  same job in four places — `app.ts` `toast()`, `editor.ts`
  `toast()`, `kanban.ts` `showToast()`, `copypasta.ts`
  `showToast(message, type)` — same markup, same timing, three
  places to drift. CopyPasta's had already drifted: it rendered
  into its own `#cp-toasts` container bottom-right with its own
  3000 ms timing and a Material icon, while every other toast
  renders top-right in `#toasts` at 2600 ms.
- **Fix:** `app.ts`'s `toast` is now the ONE toast in the app,
  exposed as `window.Ad4Toast(message, type?)`. Position,
  container (`#toasts`, top-right) and duration (2600 ms) are
  exactly the Manage navigation-position toast's — that call site
  passes no type and its look is unchanged. `type` is optional:
  no type = the plain toast every existing call site already
  shows, `"error"` adds the `.error` border (`--danger`),
  `"success"` adds the `.ok` border (`--accent`) — both classes
  already existed in `panels.css`, no CSS change was needed. The
  other three definitions are deleted; their call sites call the
  shared helper (`window.Ad4Toast?.(...)`, or the `ad4Toast()`
  accessor in `kanban.ts`, which is a plain script and cannot
  `declare global` — same cast pattern its `euConfirm()` already
  uses). A missing `app.js` degrades to silence, never a throw;
  in practice `app.js` loads deferred, in document order, before
  every page script that calls it.
- **Call sites changed (36 total):** `editor.ts` 1 (upload error →
  `"error"`); `kanban.ts` 9 (8 errors → `"error"`, "Card saved" →
  `"success"`); `copypasta.ts` 26 (17 errors → `"error"`, 9
  former default-success sites — copy confirmation, "Note saved",
  "File uploaded", "Changes saved", "Item deleted successfully",
  "All items deleted successfully", "Content download started",
  "Attached … — press Upload to save it", the `okMsg` success —
  now pass `"success"` explicitly, so they keep their success
  look instead of going plain).
- **Verified by grep:** exactly ONE toast definition left in
  `frontend/src` (`app.ts:77 function toast(...)`); zero
  `alert(` calls anywhere in `frontend/src`. The two widget JS
  strings that contain `alert(` are product behaviour in backend
  seed data (`backend/src/panels/widgets.rs`, `backend/seed/`),
  not frontend notifications — left alone, as instructed.
  `#cp-toasts` in `copypasta.rs` is now unused (its rules in
  `pages.css` are marked unused until the element itself is
  removed from the backend template — not this worker's file).
- **Out of scope, flagged:** `frontend/src/pages/remoteshell.ts`
  still uses the NATIVE `confirm()` at three delete sites
  (host, host group, saved command — lines 622, 670, 750).
  Those are confirmations, not notifications, and the file is
  not this worker's — replacing them with `EUConfirm` is a
  behaviour change for the RemoteShell worker / coordinator to
  decide, not a toast fix.
- **How to test:** trigger a toast on each page (save a widget,
  upload a file into the board composer, save a kanban card,
  copy a CopyPasta card) and check it appears top-right, once,
  and fades after ~2.6 s; trigger an error (e.g. delete a kanban
  column while logged out) and check the red border.

### 4. Widgets — console.log AND alert, both places, for real (schema v4 → v5)

- **What Lock saw:** the "JS demo" nav item fetched the server
  time and showed it, but logged nothing and alerted nothing; and
  the "Plain JavaScript button" widget (alert001) was claimed
  fixed in v0.0.3, yet a live data file carried over from v0.0.1
  still alerted only.
- **Root cause (checked, not assumed):** the v0.0.3 fix for
  alert001 lived ONLY in `backend/src/panels/widgets.rs`
  (`migrate_alert001`, still there) — it rewrites a CLONE on every
  read path and never touches the stored file, and `schema.rs`
  had no v4 → v5 step at all. (The brief for this round said a
  grep for "alert001" across `backend/src/*.rs` returned nothing;
  that was wrong — the function exists, it just never persisted
  anything. The seed was already correct; only live files were
  stale.) The "JS demo" node (demojs01) simply never had a
  console.log or an alert in its js.
- **Fix:** a REAL migration, `ad4_v4_to_v5` in `schema.rs`
  (schema_version 4 → 5, `AD4_STEPS` now has four steps; the store
  writes the migrated file back on open with a history snapshot,
  so the fix is permanent). It rewrites widget id `alert001`
  only, and only the known old shapes — deliberately NOT "any js
  without console.log", which would clobber a widget Lock edited
  himself (the leave-custom-alone rule from widgets.rs):
  html with an inline `onclick` that alerts (any message text /
  quoting — the check is `onclick` + `alert(`, not the exact
  v0.0.1 string) with js empty or alert-only, or the plain
  `<button>Say hello</button>` with js empty or alert-only. The
  new html/js are the widgets.rs constants (`ALERT001_NEW_HTML` /
  `ALERT001_NEW_JS`), reused, not copied, so the two can never
  drift. Already-correct and custom widgets are untouched;
  idempotent (second run changes nothing).
- **Both places:** the seed's demojs01 js now keeps the fetch +
  `#out` display and adds `console.log('server time:', d.time)`
  and `alert('hello the time is ' +
  new Date(d.time).toLocaleTimeString())` — the alert uses the
  FETCHED time, not the browser clock, so the two agree. The seed
  edit was surgical text surgery on the demojs01 node only: its
  old js string is byte-identical to the clock001 widget's js, so
  a plain replace (or a json.dump of the whole file, which would
  also reformat other workers' concurrent seed edits) would have
  rewritten clock001 too — clock001 is untouched, verified by
  assertion in the script. Both import scripts
  (`import_admindash3.py`, `import_eudashboard.py`) gained the
  same rewrite (`rewrite_demojs01`, recursive, matched by node
  id) plus an assertion, so a re-import reproduces the seed.
  alert001 in the seed and both scripts was already correct and
  is asserted, not re-edited.
- **How to test:** load a v0.0.2-shaped file (schema_version 4,
  alert001 with the onclick html + empty js) and start the
  server — the stored file comes back schema_version 5 with the
  log+alert js (proved live, see Verification). Click "JS demo"
  in the nav: the console shows `server time: …`, an alert says
  "hello the time is …", and #out still shows the JSON. The
  widget workbench console pane shows "hello world" when the
  alert001 button is clicked (the shim forwards console.log).

### 5. CopyPasta images — the `?inline=1` 400, the lightbox, double-click

- **What Lock saw:** image cards showed no preview at all, and
  double-clicking a file/image card did nothing.
- **Root cause (measured with curl before the fix):** the card
  renders `<img src="/copypasta/files/{id}?inline=1">`, but the
  download handler's `InlineQuery { inline: bool }` made axum
  reject the request — serde_urlencoded only accepts
  `true`/`false` for bools, so every preview came back `400
  "Failed to deserialize query string: inline: provided string
  was not 'true' or 'false'"`. `?inline=true` returned `200
  image/png` — the handler itself was fine, the query parsing
  was the bug. Double-click was a second, separate bug: the
  handler in copypasta.ts only fired when
  `item.dataset.cpKind === "note"`. The stored file record has
  no mime type (CopyItem has no such field, and model.rs is
  another worker's file), so nothing was "stored generic" to fix
  at upload — the type was always inferred from the extension.
- **Fix:** `de_inline_bool` accepts 1/true/yes/on (anything else
  is false), so the `?inline=1` URLs the cards already emit —
  and any bookmarked ones — work. On top of that the bytes are
  now sniffed (`sniff_image_content_type`: PNG/JPEG/GIF/WebP
  magic bytes, SVG by `<svg` after an optional BOM/XML prolog):
  the download endpoint serves inline when the extension says
  image OR the bytes sniff as one, sniffed type wins, and a
  non-image with `?inline=1` still downloads (a .zip can never
  render inline). The card preview decision is
  `file_is_previewable` (extension OR magic bytes, first 512
  bytes only), so a PNG saved as `photo.bin` still previews.
  Grid and list are the same elements (the view toggle only
  swaps a class on #cp-list), so the preview shows in both.
  Double-click now routes: text card → editor (unchanged),
  image card → lightbox, other file → download in a new tab.
  Whether a file is an image is read off the card (image cards
  render an `<img>`, others don't) — no new data attribute to
  keep in sync. The lightbox is hand-rolled, no new dependency:
  it is one `<img>` plus two links in a server-rendered modal
  (`#cp-lightbox-modal`, class `cp-modal`, header
  `cp-modal-head cp-modal-title`) opened through the same
  openModal/closeModal stack as every other CopyPasta modal — so
  Esc closes the topmost, backdrop click closes, and the shared
  drag/resize helper (window.Ad4Modal, enumerated over every
  `.cp-modal` at load) attaches with no new wiring and no
  drag/resize code in this piece. A library (or a `<dialog>`)
  would buy nothing here and cost first-paint weight; the
  dashboard's hard rule is instant. Download is the plain
  (attachment) URL; Open-in-new is the `?inline=1` URL so the
  image displays in the tab instead of downloading.
- **How to test:** upload a 1x1 PNG — the card shows the image;
  `curl "/copypasta/files/{id}?inline=1"` returns `200
  image/png` with no Content-Disposition; the plain URL still
  returns `attachment`. Upload the same PNG as `photo.bin` —
  it still previews (sniff). Upload a .zip with `?inline=1` —
  it still downloads. Double-click the image card — the
  lightbox opens with the filename, Download + Open-in-new;
  Esc / ✕ / backdrop closes it. Double-click the .zip card — a
  new tab opens the download.

### 6. CopyPasta whitespace — the real leak was two trims

- **What Lock saw:** (reported) leading/trailing spaces and
  blank lines typed into a note did not survive a save → copy.
- **Root cause (found by byte-compare, not guessed):** there were
  TWO trims, one on each side of the POST. The frontend's
  `saveNew` did `newContent?.value.trim()`, and the server's
  `create_note` did `f.content.trim().to_string()` — the stored
  JSON lost the leading spaces and the trailing spaces/newline
  before any copy path ever ran (reproduced live on the v0.0.3
  server: stored `'leading spaces\n…\ntrailing spaces'` for an
  input of `'  leading spaces\n…\ntrailing spaces   \n'`). The
  copy path itself was innocent: `copyById` fetches the raw
  content endpoint and `navigator.clipboard.writeText`s it, and
  `update_item` (edit-save) already stored content verbatim —
  edits never had this leak. The preview was innocent too:
  `preview_text` only truncates for display, and the `<pre>`
  keeps `white-space: pre-wrap`.
- **Fix:** both trims are gone. `saveNew` sends
  `newContent?.value` verbatim (only the emptiness check trims —
  a whitespace-only note is still refused); `create_note`
  stores `f.content` verbatim (only the emptiness check trims).
  The title keeps its trim — a title is a label, not content —
  and still derives from the first non-blank line.
- **Why plain text + pre-wrap + raw-content copy is the right
  equivalent of the board's HTML approach:** the board renders
  posts as HTML (`render_post_html` into `div.post-body`), so it
  preserves spacing by emitting markup — and must escape and
  sanitise everything it emits. CopyPasta stores plain text and
  renders it escaped into a `<pre>` with `white-space: pre-wrap`,
  which preserves every space, tab and newline by CSS instead of
  by markup — no HTML round-trip exists to lose whitespace, and
  no sanitiser is needed because nothing is ever parsed as HTML
  (the highlighter escapes first, then colours). Copy reads the
  same stored bytes back through the raw content endpoint, so
  save → store → copy is byte-identical by construction; the
  trace proved the only breaks in that chain were the two trims.
- **How to test:** type (or paste) `  leading spaces`, a tabbed
  line, `multiple   spaces`, `& < > "`, a blank line and
  `trailing spaces   `, save, then copy with `c` and with the
  Copy button — the clipboard is byte-identical to what was
  typed (the new harness proves this with exactly that string,
  and the curl smoke test proves the stored JSON and the content
  endpoint are too). Edit the note and save again — still
  byte-identical.

### 7. CopyPasta favourite / protect look — old copypasta2 emulation + optimistic star

- **What Lock saw:** favouriting a card changed almost nothing
  visible (only the star icon), and the star toggle reloaded the
  whole page.
- **Root cause:** the card itself carried no favourite class —
  only the button had `is-favorite` — so no rule could paint the
  card; and the toggle did `postAction(...).then(ok =>
  location.reload())`, so the feedback arrived a reload later.
  The old app (`old/copypasta2/app/client/main.css` ~3040,
  `imports/ui/App.jsx` ~585/~1072) did it differently: the card
  got `favorite-card`, the toggle got `is-favorite` with a
  FILLed star, the FAVORITE line was a gold pill, and Meteor's
  reactivity re-rendered the card — which is why the old app
  needed no optimistic toggle. There is no reactivity here, so
  the toggle has to be optimistic by hand.
- **Fix:** the card now carries `favorite-card` /
  `protected-card` (server-rendered, `copypasta.rs`), and
  `pages.css` copies the old gold verbatim — light `#d6a72c`,
  dark `#c7a34b`, `inset 3px 0 0` left bar. A protected card
  gets the dark lock treatment instead: dark slate border +
  left bar (`#374151` light; `#9ca3af` in the dark theme, because
  a dark border is invisible on the dark surface — same "slate,
  not gold" signal). A card that is both keeps the gold bar
  (favourite rule last); protection is still shown by the lock
  button + the "🔒 protected" foot. The star is a FILLED yellow
  star when favourited (`font-variation-settings: 'FILL' 1`, the
  old app's rule) and the FAVORITE line is the old app's gold
  pill (verbatim colours, light and dark). Per-action icons use
  one `--cp-action` variable per button (copy blue, edit green,
  download purple, delete red, duplicate teal, open-in-new /
  content-link accent; star gold when favourited, lock dark) —
  note the mapping is this round's, not the old app's literal
  one: the old app used copy green (#34d399) and edit orange
  (#f97316); the hue-per-action idea is what's emulated.
  Contrast was measured, not eyeballed (WCAG ratios, light on
  white / dark on #181b22): worst pair is the old app's verbatim
  hover (#9a6b00 on #fff4cf, 4.26:1) — a hover-only state, still
  above the 3:1 bar for icons, with the gold background + border
  as a second cue; every other pair is ≥ 4.5:1 (next-lowest is
  the light accent at 4.55:1). The star toggle is optimistic:
  star + gold card class + FAVORITE line change immediately, the
  POST confirms, and on failure the UI is put back exactly and
  the shared toast reports "Could not update favorite" — the
  card never shows a state the server disagrees with. No reload
  on success: the card's sort position (favourites first) and
  the footer's shield/timer icon only update on the next
  navigation — said outright here rather than hidden behind a
  reload. Toasts use the shared `window.Ad4Toast` (the local
  showToast is gone — see §3; the brief for this piece still
  said "showToast", which predates that migration).
- **How to test:** star a note — the gold bar, gold border, gold
  pill and filled star appear at once, no reload; unstar — all
  gone. Star it, reload, and the card is still favourited and
  sorted to the top. Protect a note (editor only) — dark border
  + filled dark lock. Break the POST (e.g. stop the server) and
  star — the star reverts and an error toasts.

### Verification (CopyPasta/widgets worker, 2026-11-23)

- `cargo test`: **62 passed, 0 failed** (51 in v0.0.3 + 5 new
  here — 3 schema v4→v5 tests, 2 copypasta tests — + 6 from
  other workers). Two notes: the tree was red twice during this
  round from other workers' in-progress edits (admin.rs
  shortcuts routes, then layout.rs `in_topbar`) — not this
  piece's files, and both landed before the final run. And the
  bump itself broke one test outside this piece's files:
  `store::tests::single_file_round_trip_and_backup` hardcodes a
  seed at "the CURRENT schema version (4 in v0.0.3)"; with the
  version now 5 the seed migrated on open and wrote a history
  snapshot, failing the no-history assertion. That is required
  fallout of the bump, not a store change — the seed literal and
  its comment in `store.rs` were updated 4 → 5 and nothing else
  in that file was touched.
- Frontend: `npm run build` + `npm run typecheck` clean.
  Harnesses: new `copypasta-whitespace.test.mjs` **29 passed, 0
  failed** (save verbatim, `c` copy byte-identical, Copy-button
  copy byte-identical, fav optimistic + revert-on-failure,
  lightbox open/Esc, non-image new-tab, edit round-trip,
  whitespace-only refused, preview whitespace + escaping,
  built-CSS checks); `copypasta-keys.test.mjs` **38 passed, 0
  failed** — the 1 failure the §3 verification section calls
  EXPECTED is fixed here, by stubbing `window.Ad4Toast` in that
  harness and pointing its `toastTexts()` at the captured calls
  (the harness file itself was untouched since before this
  round); `flyout.test.mjs` 9/9, `flyout-unpinned.test.mjs`
  48/48, `modal-drag.test.mjs` 29/29, `shortcuts.test.mjs`
  passed.
- Import scripts: both run end-to-end to /tmp and produce the
  fixed demojs01 (console.log + alert) and alert001; the new
  `DEMOJS01_NEW_JS` in both scripts is byte-identical to the
  seed's demojs01 js.
- Dev-server smoke (PORT=9998 — port 9999 was already held by
  another worker's dev server, pid 14376, `/tmp/ad4smoke`; my
  first create POST landed in their server's data dir by
  mistake, harmless test data, their server was not touched):
  whitespace note created via curl — stored JSON
  byte-identical, content endpoint byte-identical, edit
  round-trip byte-identical; 1x1 PNG upload — served page
  contains the `<img ?inline=1>` preview, `?inline=1` returns
  `200 image/png` with no Content-Disposition, plain URL still
  `attachment`; same PNG as `photo.bin` still previews and
  serves `image/png`; `.zip` with `?inline=1` still downloads;
  lightbox markup (`cp-lightbox-modal`, `cp-modal-title`,
  `cp-lightbox-img/download/open`) present in served HTML;
  favourite POST → card carries `favorite-card` + `is-favorite`
  + FAVORITE line, second POST → all gone. Migration live test
  (separate server, PORT=9997): a staged v4 file with the
  v0.0.1 alert001 came back schema_version 5 with the log+alert
  js, history snapshot written. demojs01 launch endpoint serves
  the new js (console.log + alert + #out display).
- **Not verified in a real browser:** the lightbox under a real
  pointer (open, drag by title, resize, Esc — the harness drives
  open/close only); the optimistic star with a real click and a
  real failed POST (harness stubs both); the gold/protected
  colours by eye in light + dark + glass themes (ratios are
  computed, not screenshotted); the widget console pane showing
  "hello world" / "server time:" with a real click (the js is
  served and the shim is unchanged, but no browser ran it).

### Verification (this worker, 2026-11-23)

- Frontend: `npm run build` + `npm run typecheck` clean
  (`dist/app.js` 44.1 KB, `copypasta.js` 35.5 KB).
- Flyout harness `frontend/tests/flyout.test.mjs`: **9 passed, 0
  failed** (unchanged). New `flyout-unpinned.test.mjs`: **before
  23 passed / 25 failed, after 48 passed / 0 failed**. New
  `modal-drag.test.mjs`: **29 passed / 0 failed**.
- CopyPasta harness: **37 passed / 1 failed** — the one failure
  is the `"No text card found"` toast check, and it is EXPECTED
  after §3: that harness loads only the built `copypasta.js`
  (no `app.js`), so `window.Ad4Toast` is undefined there, and it
  reads toasts out of the old `#cp-toasts` container. The
  production page loads `app.js` first, so the toast works there.
  The harness needs a one-line stub to catch up (set
  `globalThis.Ad4Toast` to append into the stub `cp-toasts`
  element, or read `#toasts` instead) — that file is not this
  worker's, so it is left for its owner; the failure is not a
  product bug.
- `cargo test`: **could not run — the backend does not compile
  right now, and the breakage is not this worker's.** Two other
  workers' in-progress edits are broken: `backend/src/admin.rs`
  lines 688–689 (curly quotes `“ ”` inside a Rust string literal
  in the shortcuts table — 8 "unknown start of token" errors) and
  `backend/src/remoteshell.rs:224` (unclosed delimiter). This
  piece touches no backend file, so the last green count stands
  at **51 (v0.0.3)** until those edits land; re-run `cargo test`
  after they do.
- **Not verified in a real browser:** flyout hover/pin with a
  real mouse at depth 3 in both modes (harness drives
  `openFlyout` directly; the 150 ms / 200 ms timers themselves
  are unchanged, not re-proved); modal drag/resize/maximise with
  a real pointer, including the CopyPasta lightbox; toast
  appearance by eye (timing/position are the shared code's, but
  no screenshot was taken). See TODO.md §0 for Lock's test list
  for this round.

### 8. Full left-nav move + short labels + icon nav + expandable search + nav tooltips

One piece, five changes, all in `backend/src/layout.rs`,
`frontend/src/styles/app.css` (topbar/sidebar/nav/search rules
only) and `frontend/src/app.ts` (nav-toggle handler, search-wrap
move, expandable search only). The headline: in left mode there is
now NO top bar at all — the sidebar is the only navigation — and
the toggle still switches modes without a reload.

#### 8a. Full left-nav move — root cause: both navs were always live

- **What Lock saw:** in v0.0.3, left mode still rendered the slim
  top bar (brand, search slot, Manage, login) above the sidebar.
  The sidebar was the nav, but the bar was still there taking a
  row.
- **Root cause (design, not a bug):** v0.0.3 rendered BOTH
  navigations live on every page and hid one with CSS, so the
  toggle could swap body classes without a reload. That made a
  "full move" impossible by CSS alone — hiding the bar is not
  removing it.
- **Design decision — the top bar rides in an inert `<template>`:**
  in left mode `shell()` renders the exact same top-bar markup
  inside `<template id="topbar-template">` instead of as a live
  `header.topbar`. A template is inert: it takes no space, is
  invisible, is not in the accessibility tree, and
  `document.querySelector("header.topbar")` finds nothing. app.ts
  moves the live bar out of the template when the toggle (or a
  stored `ad4_nav_position`) asks for top mode
  (`restoreTopbar`), and stashes it back when leaving top mode
  (`stashTopbar`) — still no reload, no extra request. The two
  alternatives were worse, and this is written down so the choice
  is checkable: (1) rendering the bar live-but-hidden would defeat
  the move; (2) reloading on left→top would LOOP — the server
  default would re-render left mode on every load while
  localStorage still said top, and an anonymous toggle cannot save
  the server default. The honest caveat: a raw-text grep for
  `<header` WILL still see the template's text in the served HTML
  — the check that matters is the live DOM (verified below: 0 live
  `header.topbar` in left mode, 1 in top mode).
- **The sidebar, in order:** brand row ("admindash4" home link +
  the live `#nav-toggle` + collapse button), the "System"
  dropdown, the "Admin" dropdown (logged in only), every enabled
  app in registry order with icons, flexible space, the search
  slot, Login / user chip at the bottom, then the version footer.
  The System section is a DROPDOWN now, not the expanded list
  v0.0.3 §2 described: it reuses the same `topnav_dropdown`
  component as the top nav, so the two modes share one component —
  and because its row is NOT inside `nav.topnav`, app.ts
  `positionFlyout` opens its panel RIGHTWARD like every other
  sidebar flyout (downward is only for rows inside the topnav; the
  chevron points right when closed, down when open). The old
  sidebar Kanban-only link is gone: all apps come from one shared
  helper, `nav_apps()` (same enabled + `*_hidden` rules as the
  topnav), so the two navs can never disagree about which apps
  exist.
- **The toggle is the one node that must also move:** the server
  renders a live toggle only in the visible nav, so a live switch
  to left would strand the sidebar without one (the bar takes its
  toggle into the template with it), and a switch to top would
  leave two live toggles with one id. `ensureSidebarToggle`
  creates the sidebar's toggle (same classes / icon / titles) when
  it is missing; switching to top removes the sidebar's copy,
  since the restored bar brings its own. (In the served HTML, left
  mode has TWO `id="nav-toggle"` strings — one live in the sidebar
  head, one inert inside the template. `getElementById` /
  `querySelector` skip template content, so the live DOM has
  exactly one.)
- **The search moves with the mode** (see §8e): the sidebar slot
  (`#sidebar-search-slot`) starts empty in the served HTML; app.ts
  `placeSearchWrap` moves the ONE `#search-wrap` there on wide
  screens, or leaves it in the hero on narrow screens (≤860px the
  sidebar is the 64px icon rail — no room for an input; on a page
  the server rendered in top mode there is no hero at all, so the
  move creates one rather than stranding the search in the hidden
  slot). The hero is hidden once the search leaves it (an empty
  16vh hero would leave a gap) and shown again if it comes back.
- **Known gap — the stashed bar goes stale after a tree edit:**
  `refreshTopNav` (not this piece's code) no-ops when there is no
  live `.topnav`, so editing a tree node in left mode refreshes
  the sidebar immediately but the template's top bar keeps the
  pre-edit tree until the next full page load. Toggling to top in
  the same session after an edit can therefore show the old tree
  in the System dropdown. The sidebar itself is always fresh.
- **Mobile:** the left nav is the same icon rail as before
  (≤860px). The search slot and the Login link hide on the rail —
  except on mobile the Login link STAYS, compact: on mobile the
  rail can never expand (the 64px rules apply regardless of the
  collapse class), so hiding Login there would leave mobile
  left-mode users with no way to log in at all. The user chip
  collapses to its 40px avatar. On the desktop collapsed rail,
  Login hides and expanding the rail brings it back.
- **How to test:** `curl` the home page in both modes (see
  Verification below for the exact greps: 0 live `header.topbar`
  in left mode, sidebar items in order brand → toggle → System →
  [Admin when logged in] → apps → search slot → Login → footer).
  In a real browser: toggle top→left→top and watch the bar vanish
  / return with no reload and no flicker; in left mode, hover
  System → a submenu must open RIGHTWARD, not downward; edit a
  tree node in left mode, toggle to top, and confirm the stale-bar
  gap above (or that it was fixed).

#### 8b. Short labels — only the nav labels shorten

- "System Bookmarks" → **"System"**, "Admin Bookmarks" →
  **"Admin"**, as the dropdown trigger text in both navs. The full
  names survive everywhere else: the trigger tooltips and
  aria-labels ("Open the System Bookmarks menu" / "Open the Admin
  Bookmarks menu"), the Admin Bookmarks panel heading
  (`bookmarks.rs`, not this piece's file — the task explicitly
  allows the heading to keep the full name), Manage, help text,
  and the search breadcrumb ("Admin Bookmark", unchanged). Grep
  for a trigger showing the full name now finds only tooltips and
  comments, never a visible label.
- **How to test:** open `/` and read the two dropdown triggers;
  hover one and read the tooltip.

#### 8c. Icon nav — every app page gets a Lucide icon

- **The table** (`layout.rs` `app_icon`, same helper for both
  navs): ButtonBoard `layout-grid`, CopyPasta `clipboard`,
  RemoteShell `terminal`, Message Board `message-square`, Widgets
  `layout-template`, Kanban `columns-3`, Links `link`; unknown
  future apps fall back to `layout-dashboard`.
- **Four icons were genuinely missing** from the vendored sprite
  (`layout-grid`, `message-square`, `layout-template`,
  `columns-3`) and were added via
  `scripts/download-assets.sh` (manifest + sprite, 182 → 186
  symbols; `check-icons.sh` passes). Kanban uses `columns-3`
  (the task's mapping) rather than the older `kanban` glyph, which
  stays in the sprite for the icon picker. Widgets uses
  `layout-template`, not the `puzzle` fallback.
- **Design decision — the icon lives in layout.rs, not the
  registry:** `model.rs` (the apps registry) belongs to another
  worker this round, so a registry `icon` field is a follow-up,
  not a silent cross-file edit. Follow-up gap, found while
  verifying: `check-icons.sh` only scans `icon("…")` calls, so it
  does NOT see the `app_icon` table's plain string literals — the
  four names are pinned by the manifest instead (a manifest entry
  with no sprite symbol fails loudly). Extending the script to
  scan the table, or moving the icons into the registry, should
  happen with the registry field.
- **Top nav:** icon + label at wide widths; **icon-ONLY below
  ~1100px** (labels hidden with CSS at 861–1100px, tooltips show
  the name — every app link carries `title=<name>`). The bar must
  never grow vertically: it is now `flex-wrap: nowrap` in nav-top
  mode at ALL widths (it used to be nowrap only below 860px); the
  nav groups scroll internally instead of wrapping. Below 860px
  the whole topnav hides behind the Menu button as before, and
  that overlay panel keeps its labels (the icon-only rule is
  scoped to 861–1100px). **Left nav:** icon + label normally,
  icon-only on the existing collapsed rail (labels hidden, icons
  centred — the same rules as before; the new app links and
  dropdown triggers are `.side-link` / `.tree-row`, so they were
  already covered).
- **How to test:** resize from 1440 → 1000 → 800 and watch the
  top bar stay one row, labels dropping to icons at ~1100px with
  tooltips on hover; collapse the sidebar and check the rail shows
  one centred icon per app.

#### 8d. Tooltips — every button/icon in the top nav + sidebar

- **Nav-toggle:** `title` + `aria-label` "Switch to left sidebar"
  / "Switch to top bar" (was "Switch navigation to left/top"),
  updated live by app.ts `applyNavPosition` whenever the state
  changes — including the toggle that `ensureSidebarToggle`
  creates on a live switch.
- **Everything else audited (all have a title and, where the
  element is a button, an aria-label):** System/Admin dropdown
  triggers + their chevron toggles (full names, §8b); every app
  link in both navs (`title=<app name>`); the sidebar collapse
  button ("Collapse sidebar (icon-only)"); the narrow Menu button
  ("Open navigation menu", was just "Menu"); the Manage link
  ("Open the Manage page (/admin/tree)"); the Login link ("Log in
  to admindash4"); the user chip (name + role, unchanged); the
  sidebar brand ("admindash4 — home"). The tree rows, pencils and
  bookmark buttons already had titles and were not re-audited.
- **How to test:** hover every control in both modes; with a
  screen reader, tab through the bar and check each control is
  named.

#### 8e. Expandable search (top mode) — the pill that stuck out

- **What Lock saw:** the top-bar search pill "sticks out a bit
  too much".
- **The pattern:** by default the top-bar slot shows only a
  magnifier button (`#search-expand-btn`) and `#search-wrap` is
  collapsed to zero width (`.search-collapsed` on the slot, 180ms
  width / 150ms opacity transition, so the pill grows out of the
  icon instead of snapping). Clicking the button — or pressing `/`
  / Ctrl+K — expands it into the input (`.search-expanded`,
  button hidden); Esc with an EMPTY input, or blur with an empty
  input, collapses it back. The slot keeps its flex share while
  collapsed, so Manage / Login never shift — the layout is stable
  either way. In left mode the search is a normal full input in
  the sidebar (no expand/collapse at all).
- **Root cause of the two tricky bits, both handled in app.ts
  (search.ts itself is untouched):** (1) `/` / Ctrl+K are handled
  by search.ts, whose keydown listener registered FIRST (its
  script is inlined; `app.js` is deferred) — a capture-phase
  listener on `document` in `initExpandableSearch` expands the
  pill first, with the exact same guards as search.ts (never while
  typing in a field, never while a dialog is open, never with
  other modifiers), and never focuses anything itself: search.ts
  focuses the now-visible input a moment later. (2) `autofocus`
  would have defeated the collapse: the server no longer renders
  `autofocus` on the top-bar copy (the hero/sidebar copy keeps
  it), so the pill starts collapsed on load. When the input
  already has text (search.ts restores the last query), it starts
  expanded instead.
- **Esc contract, deliberately unchanged:** Esc with TEXT keeps
  search.ts's v3.5 §6 rule — Esc only closes the results list,
  the text stays, and clearing is the native ✕ button's job — so a
  second Esc does not collapse either; clear the text first, then
  Esc (or just click away, which collapses on blur-when-empty).
  Blur waits 120ms before collapsing, so clicking a result (which
  moves focus inside `#search-wrap`) does not hide the list under
  the click. No-JS still gets the plain always-visible input: the
  button is `display: none` until app.ts adds
  `.search-expandable` to the slot.
- **How to test:** load `/` in top mode — the bar shows a
  magnifier, no pill, Manage/Login unmoved. Click it (or press
  `/`): the pill grows and is focused; type a query, Esc closes
  the list but keeps the text; clear the text, Esc collapses to
  the icon; click the icon, then click the page background —
  blur-when-empty collapses it. Switch to left mode: the sidebar
  search is a full input with no magnifier. Disable JS: the input
  is always visible.

#### Verification (this worker, 2026-11-23)

- `cargo test`: **62 passed, 0 failed** (51 at v0.0.3 + 11 from
  other workers' concurrent v0.0.4 work, incl. the schema v5
  migration — this piece adds no tests). Note for the record: an
  earlier run in this session showed 61 passed / 1 failed
  (`store::tests::single_file_round_trip_and_backup`), caused by
  another worker's in-progress schema bump (seed still v4, current
  v5) — not this piece; the same worker fixed the seed before the
  final run. `cargo test` also caught two of this piece's own
  mistakes first: `autofocus=[!in_topbar]` (Maud has no
  conditional bare attribute — the input is now written twice in
  `search_wrap_inner`, differing only in `autofocus`) and a
  `check-icons.sh` FAIL from a literal `…` inside a code comment
  (the script's regex scans comments too — reworded).
- Frontend: `npm run build` + `npm run typecheck` clean;
  `check-icons.sh` OK (182 referenced names, 186 manifest entries,
  all present as 186 symbols); flyout harness 9/9, CopyPasta
  harness 38/38, flyout-unpinned harness 48/48 (all unchanged by
  this piece).
- Dev-server smoke (own server on port 19998, temp data dir,
  killed afterwards — note: other workers are running their own
  servers on 9999/9998 with the same `/tmp/ad4smoke` path, so this
  piece used its own port + dir to avoid colliding with them):
  - `GET /` 200 top mode, anonymous — 1 live `header.topbar`;
    toggle `title="Switch to left sidebar"`; "System" trigger ×2,
    zero "System Bookmarks" trigger text, full-name tooltip ×4;
    all 6 app links icon + label (`clipboard`, `terminal`,
    `message-square`, `layout-template`, `columns-3`, `link`);
    `#search-expand-btn` ×1, `#search-wrap` ×1, input with NO
    `autofocus`, no `topbar-template`, `body.nav-top`; sidebar
    (hidden) in order brand → System → apps → search slot → Login
    → footer, search slot empty.
  - Same page logged in as admin — "Admin" trigger ×1, "Open the
    Admin Bookmarks menu" ×2, Manage link present.
  - `GET /` 200 left mode (server default flipped in the data
    file), anonymous + admin — **0 live `header.topbar`** (template
    stripped; a raw grep finds 1 — the inert template copy, see
    §8a); `topbar-template` present; `body.nav-left`; 1 live
    `#nav-toggle`; sidebar in order brand → toggle → System →
    [Admin when logged in] → 6 app links (all 6 icons) → search
    slot → Login/user → footer; `#user-bookmarks` exactly once
    when logged in, zero when anonymous; `#search-wrap` ×1 in the
    hero with `autofocus` (app.ts moves it to the sidebar on load).
  - Manage round-trip as admin (full site form reposted):
    `POST /admin/site` 303 top → persisted `top`, 303 left →
    persisted `left`, 303 top → persisted `top` in the single JSON
    file.
  - `GET /copypasta`, `/remoteshell`, `/board`, `/widgets`,
    `/links`, `/kanban`, `/help` all 200 (nothing else broke).
- **Not verified in a real browser:** the toggle click itself
  (restore/stash, sidebar-toggle creation, search move on switch
  — the served HTML + the code paths are verified, no pointer);
  the expandable search under a real keyboard (`/` expand,
  Esc/blur collapse, the 180ms transition by eye); the
  861–1100px icon-only breakpoint and the one-row bar at
  1440/1024/768/480 (CSS reasoning only); sidebar dropdowns
  opening rightward with a real mouse; the collapsed rail hiding
  search/Login; the stale-template gap after a tree edit in left
  mode (§8a). See TODO.md §0 for Lock's test list for this round.

### 9. RemoteShell beginner redesign + ButtonBoard System/Admin unification + hidden flags for every row + editable global keyboard shortcuts

(This worker's piece. Files: `backend/src/remoteshell.rs`,
`frontend/src/pages/remoteshell.ts`, `backend/src/buttonboard.rs`,
`backend/src/pages.rs`, `backend/src/bookmarks.rs`,
`backend/src/model.rs` (SiteConfig + AdminBookmark only),
`backend/src/admin.rs` (Pages & sections table + POST, Keyboard
shortcuts section + POSTs only), `backend/src/layout.rs`
(`shortcuts_table()` only), `frontend/src/app.ts` (global keydown
dispatch only), `frontend/src/styles/pages.css` (RemoteShell
sections only), `frontend/tests/shortcuts.test.mjs` (new),
`notes/ADMIN-BOOKMARKS.md`, `notes/REMOTESHELL-MODEL.md`,
`notes/OPERATOR-GUIDE.md` (shortcuts part only).)

#### 9a. RemoteShell — beginner redesign

- **What Lock saw:** the v0.0.3 page worked, but a beginner could
  not see what to do first. "Ad-hoc host" meant nothing, the run
  form's fields were in no obvious order, the manage column was
  three lists with their add forms hidden below them, and the
  script box was plain text — a `#` comment and a command looked
  identical.
- **What changed:**
  - Guided 3-step flow, labelled in the UI: "1. Where — pick a
    host" (saved host/group in the subnavbar picker, or a one-off
    host typed below), "2. What — pick a command or script"
    (saved picker, or type one), "3. Run — and see the output per
    host". The subnavbar, mode switch, run endpoints and job
    history are untouched — only grouping and wording changed.
  - "Ad-hoc host" is gone everywhere: the picker option now reads
    "One-off host (type below — not saved, just this once)", the
    target field is labelled "One-off host" with the same one-line
    explanation. The code never stored an ad-hoc host anyway; the
    word was the only confusing part.
  - Default method **verified, not assumed:** `ssh-password` is
    the `selected` method in **all three** method selects on the
    page (run form, add-host form, save-command form) — checked in
    the source and re-checked on the served page (3 occurrences of
    `value="ssh-password" selected`), and the mode switch still
    defaults to SSH (username/password).
  - Two clear panels on the right: "Hosts" (saved hosts + host
    groups) and "Commands & scripts", each with a visible
    "＋ Add host" / "＋ Save command" button that scrolls to the
    inline add form and focuses its first field — no hidden menus.
    Each list has hashtag filter chips on top (one chip per
    distinct tag, plus "All"); a chip filters only its own panel,
    the subnavbar `#tag` box still filters every list at once.
    Every item still has Edit / Delete, as before.
  - Syntax highlighting for the script/command boxes: the same
    overlay trick as the widget workbench — a highlighted `<pre>`
    under a transparent `<textarea>` (`.rs-code-*` in `pages.css`,
    wired by `remoteshell.ts`), with bash highlighting (comments
    `#…`, strings, shell keywords, common commands, numbers). No
    Monaco, no new dependency; the highlighter is a local copy of
    the `highlight.ts` pattern inside `remoteshell.ts` (bash only),
    because `highlight.ts` itself is not this piece's file. The
    submitted text is the textarea's value, unchanged — the `<pre>`
    is display-only. Tab in either box inserts two spaces, like
    the workbench.
- **What did not change:** ssh2 key/password, winrm-rs WinRM/NTLM,
  the bash guard, run-group / run-script / run-host-group, saved
  hosts/groups/commands, the 15 s timeout, job history, the
  password rule (never stored, never logged), the lazy migration.
- **How to test:** type a script with a comment and a command
  (`# check disk` newline `df -h`) in the script box — the comment
  renders coloured (grey italic) and `df` renders as a command;
  submit it and check the run used the exact text you typed.
  Click a `#linux` chip above Hosts — only hosts with that tag stay
  visible; click "All" — everything comes back. Click "＋ Add
  host" — the form scrolls into view with Name focused.
- **Verified in the smoke test:** `GET /remoteshell` 200 anon,
  all three step labels present, "One-off host" present, zero
  "Ad-hoc" occurrences, `ssh-password selected` ×3,
  `.rs-code-pre` ×2, both add buttons present; host create via
  `POST /api/remoteshell/hosts` 200 (returned id `8122b323`),
  command create 200; chips appear once hosts/commands carry tags
  (35 `rs-chip` occurrences, `#linux` ×3); bash localhost
  `echo hello-smoke` returned `rc 0` with the text; bash + remote
  target `zelda` refused by the guard with the exact v0.0.3
  message.

#### 9b. ButtonBoard — System + Admin, one model

- **Root cause:** Admin Bookmarks were a different shape from a
  system tree link — `desc` instead of `comments`, no `new_window`
  — so the home page could not render the two lists with the same
  card, and the ButtonBoard was a third, unrelated list.
- **What changed:**
  - `UserBookmark` now has exactly the system link's fields:
    `title, url, tags, comments, icon/custom_icon, new_window,
    pinned, owner`. Migration is a serde alias: `comments` has
    `#[serde(default, alias = "desc")]`, so old desc-only files
    load with `comments = desc` and the next save writes
    `comments`; `new_window` defaults to `true`, like the
    ButtonBoard links. (No schema.rs step — schema.rs is not this
    piece's file. Limitation, documented in the code: a file
    carrying BOTH `desc` and `comments` on one bookmark is a serde
    duplicate-field error; that shape never occurs in practice,
    because the old writer only ever wrote `desc`.) The form
    renames "Description" to "Comments" and adds an "Open in a new
    tab" checkbox; the sidebar link opens in a new tab only when
    `new_window` is true. Clone copies the struct, so it inherits
    the new fields automatically. Unit test:
    `bookmarks::tests::old_desc_bookmark_migrates_to_comments`.
  - The home page ButtonBoard section is now three groups rendered
    by ONE card component (`link_card()` in `buttonboard.rs` —
    identical `<a class="bb-btn">` markup, tooltip = full title +
    comments, tags, editor-only secret, conditional new-window
    target): **System** — the system tree's link leaves grouped by
    their top-level section (widget leaves render as
    `<button class="bb-btn" data-widget-id=…>` that launches the
    widget, navitemjs leaves as `data-navjs-id=…` buttons, dividers
    render nothing); **Admin** — the viewer's own bookmarks as
    identical cards in one group, only when logged in; then
    **ButtonBoard** — Lock's curated admindash3 groups, below the
    other two, unchanged. `render_buttonboard()` (the old
    curated-only renderer) is removed — `render_home_board()`
    covers it via the shared `groups_markup()`.
  - Search still covers all three lists with dedupe-by-URL
    (v0.0.3 rule kept): bookmarks now index `comments` (was
    `desc`) and emit `w: 1` only when `new_window` is true; when
    `buttonboard_hidden` is on and the viewer cannot edit,
    ButtonBoard entries leave the index while tree + bookmark
    entries stay. Unit test:
    `pages::tests::search_index_covers_all_three_lists_with_dedupe`.
- **How to test:** logged out, home shows System and ButtonBoard
  groups and NO Admin group; logged in, all three, and the Admin
  cards look byte-identical to the System ones (same class, same
  hover, same tooltip). Edit an Admin Bookmark, set a comment and
  uncheck "Open in a new tab" — the card's tooltip shows the
  comment and the link opens in the same tab.
- **Verified in the smoke test:** anon home 28 `.bb-btn` cards
  (System + ButtonBoard, 0 Admin headings, 3 `data-widget-id` +
  3 `data-navjs-id` launch buttons); admin home 30 cards (+2 admin
  bookmarks, 1 Admin heading); search index anon 32 entries,
  logged-in 34 (the 2 extra are `p: "Admin Bookmark"`), dedupe
  holds.

#### 9c. "Hidden from visitors" for every row

- **Root cause:** `buttonboard_hidden`, `copypasta_hidden` and
  `remoteshell_hidden` did not exist in `SiteConfig`, so the Manage
  table rendered "—" for those three rows and there was nothing to
  save or enforce.
- **What changed:** the three flags exist (default false, same
  pattern as `hide_board/widgets/kanban/links`); the Manage table
  shows a working checkbox for all seven rows; `POST /admin/apps`
  saves them; `POST /admin/toggle-section` accepts the three new
  section names. Visibility rules, matching the board/widgets
  behaviour exactly: hidden means anonymous visitors do NOT see it
  (not in the nav, not on home, its route answers 404), editors
  and admins still see it WITH a "hidden from visitors" badge.
  Route-level enforcement is done in this piece's files for
  RemoteShell (`remoteshell.rs` `page()` 404s, same shape as
  `pages.rs` `section_hidden()`) and ButtonBoard (`pages.rs`
  `home()` hides the section, editors see it with a banner).
- **Two gaps this piece could NOT close (other workers' files):**
  1. `copypasta.rs` `page()` has no hidden check — with
     `copypasta_hidden` on, anonymous `GET /copypasta` still
     returns 200. It needs the same two-line check as
     `remoteshell.rs`.
  2. `layout.rs` topnav/sidebar filtering (the other worker's
     region) does not yet filter copypasta/remoteshell/buttonboard
     by the new hidden flags — anonymous visitors still see the
     nav links (verified: with copypasta hidden, anon home still
     has 1 `href="/copypasta"` link; board/widgets/kanban/links
     links are correctly absent when hidden).
- **How to test:** Manage → Pages & sections, tick "RemoteShell"
  hidden, save → logged out, `/remoteshell` is 404 and the nav
  link is gone; logged in, the page loads with the badge. Same
  for ButtonBoard (home section disappears for visitors, badge
  for editors).
- **Verified in the smoke test:** all seven `hide_*` checkboxes
  present in `/admin/tree`; hide remoteshell → anon 404, admin
  200 + badge, unhide → anon 200 again; hide buttonboard → anon
  home has 0 `id="buttonboard"`, admin home still 30 cards +
  badge; hide board/widgets/links → anon 404, admin 200, nav link
  absent on anon home; hide kanban → anon route stays 200 (that
  is the pre-existing v0.0.3 behaviour — hidden only removes the
  nav link, which is confirmed absent); hide copypasta → anon
  route still 200 (gap 1 above).

#### 9d. Editable global keyboard shortcuts (admin-only)

- **Root cause:** the shortcuts were a static table in
  `layout.rs` `shortcuts_table()` and hard-coded `switch`
  branches in `app.ts` — Lock could not rebind a key, and the
  table and the keys that actually worked could drift apart.
- **Correction to the brief:** there is **no "L" shortcut in
  v0.0.3**. The default set is exactly `/` focus-search,
  `?` open-help, `T` toggle-theme, `\` open-login (login key is
  the backslash; searched the whole repo). `T` is Shift+T only
  (`e.key === "T"` needs Shift); plain `t` never toggled the
  theme. Both are preserved exactly.
- **What changed:**
  - `SiteConfig.shortcuts`: a list of `{id, key, action, label,
    enabled}`. The action comes from a FIXED registry of 12:
    focus-search, open-help, toggle-theme, open-login, toggle-nav,
    go-home, go-copypasta, go-remoteshell, go-board, go-kanban,
    go-widgets, go-links. Defaults are exactly the v0.0.3 set
    above.
  - Manage gains a "Keyboard shortcuts" section (admin-only
    editing; editors see the table only): one form per row (a
    `<form>` may not wrap a `<tr>` — browsers hoist it — so each
    row uses the `form` attribute pattern), plus an Add form and a
    "Reset to defaults" button. Routes: `GET /api/shortcuts`
    (public, like `/help`), `POST /admin/shortcuts` (create),
    `POST /admin/shortcuts/{id}` (update),
    `POST /admin/shortcuts/{id}/delete`,
    `POST /admin/shortcuts/reset`. Every handler re-validates
    through `model::validate_shortcut`; a bad row is a 400 with
    the reason and nothing is written.
  - Validation refuses: duplicate keys, reserved keys (Esc, Tab,
    Enter, Space, Backspace, Delete, arrows/navigation, F1–F12),
    CopyPasta page keys `c`/`n`/`d` as globals, unknown actions,
    empty or multi-character keys. `?` is the exception — it is
    the default global AND a CopyPasta page key; CopyPasta claims
    it first on its own page, as in v0.0.3.
  - Shift canonicalisation (Rust and TS, both sides): Shift is
    already encoded in a single character (`?`, `T`), so a stored
    `Shift+T` becomes `T`, `Shift+?` becomes `?`,
    `Ctrl+Shift+K` becomes `Ctrl+K`; Shift is kept only for named
    keys. The event-side matcher applies the same rule, so a
    stored row and a pressed key can never disagree about Shift.
  - `app.ts` loads the registry from the inlined
    `#shortcuts-registry` JSON on `/help` and `/admin/tree`, else
    `GET /api/shortcuts`, else the built-in defaults, and
    dispatches through the same code paths as the v0.0.3 switch
    (plus toggle-nav and the go-* navigations). Precedence is
    unchanged: Esc handling first, CopyPasta guard, then the
    registry match before the in-field/dialog guards; a row with
    modifiers may reach through the modifier guard; only
    open-login (`\`) reaches through an open dialog. Page-local
    handlers run first via `stopPropagation` (document bubble
    listener). `focus-search` only focuses `#q` when one exists on
    the page; on pages without a search box `/` does nothing, as
    in v0.0.3.
  - `shortcuts_table()` now renders from the stored registry and
    inlines the `#shortcuts-registry` JSON (with `</` escaped),
    plus the static Esc / arrows / drag-title rows — so `/help`
    and Manage can never drift apart.
  - Safety: a malformed stored registry (bad key, unknown action,
    duplicate) is ignored row-by-row with a console warning and
    the built-in defaults are used for the missing rows — never a
    crash, never a blank page. Two real bugs found by the TS
    harness and fixed on BOTH the Rust and TS sides: a stored row
    that took a default's key (e.g. `/` → go-home) must NOT cause
    the default row to be re-added alongside it (two rows, one
    key) — a default is filled back only if its id is missing AND
    its key is free; and a blank label is now filled from the
    action's label map, not the action id. Unit tests:
    `model::tests::shortcut_key_validation`,
    `model::tests::effective_shortcuts_ignores_malformed_rows`
    (including the stolen-key case),
    `model::tests::site_config_hidden_flags_and_shortcut_defaults`,
    and the new headless harness `frontend/tests/shortcuts.test.mjs`
    (18 checks: malformed-row sanitising, canonicalisation,
    empty→defaults, stolen-key case).
- **How to test:** Manage → Keyboard shortcuts, add key `G`
  action "Go to the home page" → `/help` shows `G` in the table
  and pressing `G` (outside a text field) goes home; delete it →
  gone from `/help`. Try adding key `/` again → refused with
  "already used". Try `Esc` → refused ("reserved"). Hand-edit
  `data/admindash4.json` `site.shortcuts` to include a row with
  action `"explode"` → reload `/help`: the page still renders, the
  bad row is gone, the defaults are back.
- **Verified in the smoke test:** `GET /api/shortcuts` returns
  the 4 defaults; add `G` → 303, `/help` shows `G` + label;
  duplicate `/` → 400 "already used by Focus search"; `Esc` →
  400 "reserved"; `c` → 400 "CopyPasta page key"; delete → 303,
  keys back to `/ ? T \`; reset → 303, defaults restored;
  hand-edited malformed registry (unknown action, reserved key,
  duplicate key, plus a row stealing `/`) → `/api/shortcuts`
  returned only the two good custom rows plus the three
  still-free defaults (`?`, `T`, `\`), `/help` still 200, and
  Reset restored the defaults.

#### 9e. Verification (this worker, 2026-11-23)

- `cargo test`: **62 passed, 0 failed** (was 51 at baseline; the
  11 new tests are the shortcut/hidden/migration/home-board/search
  tests above). Note: one run mid-session showed 61 passed / 1
  failed on `store::tests::single_file_round_trip_and_backup` —
  NOT this piece: another worker added a schema v4→v5 step in
  `schema.rs` (widget `alert001` fix), so the test's v4 seed
  migrated on open and created a history snapshot, breaking its
  no-history assertion. That worker has since fixed the seed; the
  final run is 62/0. (Also: several mid-session compile failures
  were the other worker mid-edit in `layout.rs` — search_wrap /
  topbar refactor — not this piece's `shortcuts_table()` region.)
- `npm run build` passes; `npm run typecheck` (`tsc --noEmit`)
  passes; `node frontend/tests/shortcuts.test.mjs` passes 18/18.
- Dev-server smoke: own server on PORT 9996, temp data dir
  `/tmp/ad4smoke-mine/data`, killed afterwards (port 9996 free).
  Every URL + status + evidence is in §9a–§9d above. (One
  collision worth recording: another worker used the same
  `/tmp/ad4smoke` dir and port 9999 at the same time, and my first
  `rm -rf /tmp/ad4smoke` deleted their server's data file — their
  server then answered reads from memory but refused all updates
  with "currently has an error on disk". My smoke was re-run on
  the fresh 9996 server; the home/RemoteShell numbers in §9a/§9b
  are from that server.)
- **Not verified in a real browser:** the highlighted script box
  under a real pointer/keyboard (colour by eye, Tab inserting two
  spaces, overlay scrolling in sync with the textarea on a long
  script); the chip click and the "＋ Add host" scroll-into-view
  with a real mouse; the `G` shortcut actually navigating when
  pressed (the dispatch code path is the v0.0.3 one, verified
  headless, but no physical keypress was sent); Manage shortcut
  forms by hand; the hidden-badge rendering on a narrow window and
  in glass themes; WinRM on a real Windows box (unchanged code,
  still untested here); AD login (unchanged).

### 10. Coordinator integration — the two cross-file gaps the workers left

The four v0.0.4 workers owned disjoint files, so two seams fell
between them. Both are fixed here, in the coordinator's own edits
(layout.rs `nav_apps`/`app_hidden_badge`, copypasta.rs `page`):

1. **CopyPasta had no hidden check.** The RemoteShell worker added
   `site.copypasta_hidden` + the Manage checkbox + the route check
   for RemoteShell, but `copypasta.rs::page()` never got the matching
   check — with "Hidden from visitors" on, anonymous `GET
   /copypasta` still returned 200. Fixed the same way as RemoteShell:
   a `section_hidden()` 404 ("CopyPasta is hidden from visitors —
   ask an editor to show it again…") for anonymous visitors, plus
   the same banner for editors on the page.
2. **The nav did not filter the new hidden flags.** `layout.rs`
   `nav_apps()` (the one helper serving both the top bar and the
   sidebar) filtered board/widgets/kanban/links by their `*_hidden`
   flags but not copypasta/remoteshell, so a hidden CopyPasta still
   showed its nav link to anonymous visitors. Added both flags to
   `nav_apps()` and to `app_hidden_badge()` (editors still see the
   link, with the "hidden" badge). Verified in the smoke test:
   hide CopyPasta → anonymous `/copypasta` 404 and no nav link,
   admin 200 + badge; same for RemoteShell.

Known limitation kept from the nav worker (documented, not hidden):
in left mode the top-bar markup rides in the served HTML inside a
`<template id="topbar-template">` — that is what makes the toggle
work with no reload and no extra request. A raw-text grep for
`<header` finds one copy in left mode; the live DOM has zero top
bars. A second known gap: after a tree edit in left mode the
stashed template goes stale until reload (`refreshTopNav` no-ops
with no live `.topnav`).

### Verification (coordinator, 2026-11-23)

- `cargo test`: **62 passed, 0 failed, 0 warnings** (51 at v0.0.3
  + 11 new), after the two integration fixes above.
- Frontend `npm run build` + `npm run typecheck` clean;
  `check-icons.sh` 186/186; harnesses: flyout 9/9,
  flyout-unpinned 48/48 (23/48 before the fix), modal-drag 29/29,
  CopyPasta keys 38/38, CopyPasta whitespace 29/29, shortcuts 18/18.
- Dev-server smoke (PORT=9999, temp data dir, killed afterwards):
  `/` 200 top mode (live topbar, System/Admin labels, icon apps,
  expand search button, toggle with title) and left mode (no live
  `header.topbar`, sidebar in order brand/toggle/System/apps/search/
  Login); `/board`, `/widgets`, `/links`, `/copypasta`,
  `/remoteshell`, `/kanban`, `/help` 200; CopyPasta image upload
  shows the `<img>` preview, `?inline=1` returns 200 image/png;
  whitespace note stored byte-identical; RemoteShell default
  method ssh-password; hidden-flag checks (see §10 above).
- Not verified in a real browser: flyout hover/pin with a real
  mouse at depth 3 in both modes; toggle clicks, expandable-search
  transitions, the 861–1100 px icon-only breakpoint; modal
  drag/resize/maximise with a real pointer (incl. lightbox);
  CopyPasta physical keys + real-clipboard paste; RemoteShell
  button clicks + highlighted script box by eye; WinRM against a
  real Windows box; Docker image build; nginx CNAME routing; AD
  login. All listed in [TODO.md](TODO.md) §0.

## v0.0.3 — 2026-11-23

The round Lock asked for after testing v0.0.2 in a real browser: the
ButtonBoard renders as real buttons again, nested flyouts open
rightward in both nav modes, the nav gets a toggle button, search
lives only on the home page, CopyPasta gets its missing buttons +
image previews + VSCode-style editor tricks, RemoteShell grows saved
hosts and saved commands, Message Board / Widgets / Links become
real pages, every page shares one width, AD leaves the nav, Manage
gets radio-card nav position + one merged "Pages & sections" table,
alice leaves and bob arrives, importing is documented with real
examples, and "User Bookmarks" becomes "Admin Bookmarks" with a new
import model (System = eudashboard2 tree, Admin = admindash3 links).
`VERSION` / `Cargo.toml` / `package.json` are all `0.0.3`.
51 cargo tests pass (44 in v0.0.2 + 7 new), 0 warnings; frontend
build + typecheck clean; CopyPasta harness 38/38 (was 17), flyout
harness 9/9.

### 1. ButtonBoard fix — root cause: the home page never loaded its CSS

- **What Lock saw:** the ButtonBoard on the home page was a list of
  plain-text links, not the clickable button cards admindash3 had.
- **Root cause (measured, not guessed):** `buttonboard.rs` did render
  `<a class="bb-btn">` links in a `.bb-grid`, and the styles existed
  in `frontend/src/styles/pages.css` — but the home page never loaded
  `pages.css`. `layout.rs` loads only `panels.css` on home; `pages.css`
  was linked only on `/copypasta` and `/remoteshell`. Unstyled links.
- **Fix:** the `.bb-*` rules moved from `pages.css` into `app.css`,
  which is inlined into every page — zero extra requests, and the
  buttons can never lose their styles again. The grid is now a real
  grid (`repeat(auto-fill, minmax(220px, 1fr))`); cards are
  flex-column links with hover accent + `:focus-visible` ring;
  titles and tags truncate with an ellipsis (the long "Rust
  Programming111…" and "docs.rs-aaa…" titles no longer blow the
  layout — verified: 16 `.bb-title` spans on the served home page);
  the divider is a rule spanning the full grid row; links open in a
  new tab; secrets stay editor-only. The link's tooltip now shows
  the full title (plus comments when there are any) — the old
  tooltip showed only the comments, so a truncated title had no way
  to reveal itself.
- **How to test:** open `/`, count the button cards (7 groups, 16
  entries), hover a long title and read the tooltip, resize narrow
  and watch the grid reflow instead of overflowing.

### 2. Flyout fix — only the root dropdown drops downward

- **What Lock saw:** in top mode, hovering System Bookmarks →
  Virtualization → Proxmox put node01/node02 at the top-left of the
  page instead of next to Proxmox. Left mode was fine.
- **Root cause:** `app.ts` `openFlyout()` marked a flyout
  `data-downward` when its home row was in the top navbar **or** any
  ancestor panel already dropped downward — so a *nested* submenu
  inherited "downward" from its parent. Reproduced first with a
  headless harness (`frontend/tests/flyout.test.mjs`): before the
  fix 8 passed / 1 failed ("nested submenu in TOP mode opens
  rightward"), after the fix 9 passed / 0 failed.
- **Fix (the rule, in one sentence):** only the root dropdown drops
  downward; every nested submenu opens **rightward** from its own
  row's `getBoundingClientRect()` in **both** modes, clamped/flipped
  to the left when there is no room on the right. A flyout is never
  positioned from a hidden parent panel's rect (that was the old
  v3.4 (8,8) bug — not regressed). Hover (150 ms open / 200 ms close
  grace) and the click-pin chain are unchanged at every level.
- **Left mode, "expanded":** the sidebar System Bookmarks stays an
  expanded visible list (top-level rows shown as a list, exactly as
  in eudashboard2) with hover flyouts — it was never turned into a
  single dropdown. "Expanded" means the list is always visible, not
  that every subtree is open at once.
- **How to test:** top mode, hover System Bookmarks → Virtualization
  → Proxmox and check node01/node02 sit to the right of Proxmox;
  repeat in left mode; shrink the window until the submenu flips
  left instead of running off the right edge.

### 3. Nav toggle button + no more "Home" link

- A `#nav-toggle` button now sits in the top bar in **both** modes,
  visible **before login** too (Lucide `layout-dashboard` icon —
  there is no `panel-left` in the vendored sprite). It swaps
  `body.nav-top` / `body.nav-left` and applies **immediately, no
  reload**. Storage rule: localStorage `ad4_nav_position`
  (`"top"` | `"left"`) wins for *this browser* when present; when
  absent, the server default (`site.navbar_position`) wins. Saving
  the Manage setting (see §12a) writes the same key, so Manage and
  the toggle never disagree on the machine you used. To make the
  switch truly immediate, both navigations are now always in the DOM
  and CSS hides the unselected one; the Admin Bookmarks section
  renders only once (in the nav the server rendered visible) and
  appears in the other nav on the next full page load.
- The "Home" app link is gone from the top nav and the sidebar —
  the admindash4 brand already goes home. ButtonBoard stays the
  home page (route `/`, name ButtonBoard); there is simply no
  redundant row for it any more, in the nav or in the Manage table.

### 4. Responsive top nav — one row, always

- Below ~860 px the apps/bookmark dropdowns collapse into a single
  "Menu" (hamburger) dropdown; the bar itself is strictly one row
  (`flex-wrap: nowrap`, brand + toggle + Menu + search + login
  visible) and the menu opens as an overlay panel under the bar
  (max-height `min(70vh, 560px)`, its own scroll) — opening it
  never grows the bar. Above 860 px the nav groups scroll
  horizontally inside themselves. Bar-height reasoning per width
  (CSS rules, not a real-browser measurement): 1440 / 1024 / 768 /
  480 all stay one row, ~57 px. A real-browser check at those
  widths is still on the TODO list.

### 5. Search placement — home page only, and where depends on the mode

- The search box now lives **only on the home page**. Top mode: it
  is docked in the top-right navbar (the existing sticky-search
  slot; the hero section on home is gone — the top bar is the
  search input's home). Left mode: it shows as the hero search on
  the home page, and **not** in the top bar. Every other page
  (CopyPasta, RemoteShell, /board, /widgets, /links, /kanban,
  Manage, /help) has **no** global search box — those pages keep
  only their own filters. Implemented by passing `search_index`
  only from `pages::home` (every other handler passes `None`).
  Verified by curl: `id="q"` present on home in both modes,
  absent on all eight other pages.

### 6. Widget fix — console.log AND alert

- The seed widget `alert001` "Plain JavaScript button" used to
  alert only — and the alert lived in an inline `onclick` with an
  empty `js` field. It now does both: its `js` is
  `document.querySelector("button").addEventListener("click",
  function () { console.log("hello world"); alert("hello
  world"); });` and its `html` is a plain `<button>Say
  hello</button>` (leaving the old `onclick` would have alerted the
  old message too). A migration in `panels/widgets.rs`
  (`migrate_alert001`, exact-match only, idempotent, 3 unit tests)
  rewrites the old shape on every read path, so Lock's live data
  gets it too — a seed-only change would have left his existing
  widget alerting the old way. The seed, the migration, and the
  import scripts all agree (both scripts reproduce the seed
  byte-identically, see §14).

### 7. CopyPasta — buttons, images, sorted languages, editor tricks

- **Per-card buttons, every card (note and file):** Favourite,
  Protect (editors only), Open in new window (notes open the
  content endpoint, files open the download, both in a new tab),
  Copy, Edit, Download, Duplicate, Delete. Verified on the served
  page: each button appears once per card (2 cards → 2 of each;
  Download on a file card is an anchor, not a button). New route
  `POST /copypasta/{id}/duplicate` ("X (copy)", "X (copy 2)", …;
  file bytes are copied on disk before the metadata write; a copy
  inherits favourite, gets a fresh 14-day expiry unless it is a
  favourite, and is never protected). Edit on a file card is now a
  rename (content/language disabled — a file's bytes can't be
  edited there; the old code refused to save a title-only edit).
- **Image preview:** an uploaded png/jpg/jpeg/gif/webp/svg shows an
  `<img>` preview on its card (max-height 180 px) from the download
  endpoint with `?inline=1` (only honoured for image extensions;
  default download behaviour is unchanged). The type is inferred
  from the extension at render time — `CopyItem` stores no mime
  type, and a wrong guess only shows/hides a preview. Verified
  with a real 1×1 PNG upload in the smoke test.
- **Language dropdown sorted:** one `LANGUAGES` const (Rust) +
  matching `LANGS` (TS): "plaintext" first (the sensible default),
  the rest purely alphabetical: bash, cpp, css, go, html, java,
  javascript, json, markdown, php, powershell, python, ruby, rust,
  sql, typescript, yaml.
- **Preview hidden by default:** the code preview pane in the
  New/Edit modal starts collapsed, with a "Show preview" toggle
  persisted per browser in localStorage `cp_preview`.
- **VSCode-like editor tricks** (hand-rolled, ~150 lines of pure
  functions in `copypasta.ts`, exported as `window.__cpEditor` and
  covered by the harness — **no Monaco**, because Monaco is
  megabytes for a textarea editing a few hundred lines and would
  break the fast rule): Alt+Shift+Up/Down duplicate the line (or
  selection) up/down; Alt+Up/Down move the line; Ctrl+Shift+K
  delete the line; Ctrl+/ toggle line comment (marker per language:
  `//` js/ts/rust/go/java/cpp/php/css, `#` python/bash/yaml/
  powershell/ruby, `--` sql, `<!-- -->` html/xml); Tab indents,
  Shift+Tab outdents; **Ctrl+Shift+P** opens a command palette
  (every trick + the page actions, filterable by typing, Enter
  runs, Esc closes). All tricks are listed in a "Keyboard tricks"
  section in the CopyPasta help modal.
- **List-view highlighting fixed:** card previews (`.cp-preview`,
  both list and grid views — one class swap) are now
  syntax-highlighted with the existing `highlight.ts` (HTML is
  escaped first, then highlighted, so user HTML can never run).
  The harness checks a saved `fn main` Rust note renders
  `tok-kw`/`tok-num`/`tok-str` spans, and that `<script>` input
  renders as `&lt;script&gt;`. Honest limitation, documented in
  code: `highlight.ts` has no Rust tokenizer, so `fn` itself stays
  plain while shared keywords/strings/numbers colour; Python/bash/
  yaml/sql stay plain-escaped rather than mis-coloured.
- **Paste-to-attach:** pasting (Ctrl+V) in the New/Edit modal, or on
  the bare CopyPasta page, with an image/file in the clipboard
  attaches it — an image preview appears immediately and the file
  uploads when you save (attach-to-pending-card, not an immediate
  orphan item; a text draft is kept, not discarded). Plain-text
  paste is untouched (no `preventDefault` when the clipboard has no
  file). Detection reads both `clipboardData.files` and `.items`
  (the `.items`-only bug the board composer already documents).
  Headless-tested via `extractPastedFiles`; a real-clipboard
  end-to-end paste still needs a real browser.
- Harness: `frontend/tests/copypasta-keys.test.mjs` went **17 → 38
  checks, all pass** (duplicate/move/delete line, comment
  toggle incl. round-trip, Tab indent/outdent, Rust highlight +
  escaping, paste file detection/dedupe).

### 8. RemoteShell redesign — saved hosts, host groups, saved commands

- The execution itself is unchanged (ssh2, winrm-rs 1.4, bash
  guard, run-group/run-script, 15 s timeout). The *page* is
  redesigned around saving and organising — see the one-page model
  in [notes/REMOTESHELL-MODEL.md](REMOTESHELL-MODEL.md).
- **Subnavbar** (CopyPasta pattern): mode switch defaulting to
  **SSH username/password** (key option included) vs **PowerShell**
  (WinRM username/password), persisted per browser in localStorage
  `admindash4.remoteshell.mode`; a host picker; a Run button. The
  mode only changes the visible fields and the method sent; a saved
  host keeps its own method, and loading a saved command flips the
  mode to match. Bash stays reachable in SSH mode as "bash (local
  only)".
- **Saved hosts** (`remoteshell.hosts`): name, hostname, method,
  username, #hashtags; full CRUD on the page. **Passwords are never
  stored** — the add-host form's password box has no `name` and is
  never submitted; the password is typed per run or a key is used.
  **Host groups** (`remoteshell.host_groups`): named groups of
  hosts, with #hashtags; running on a group runs on every host in
  it with per-host output sections (`POST
  /api/remoteshell/run-host-group`). **Saved commands/scripts**
  (`remoteshell.saved_commands`): label, method, command or
  multi-line script, tags, target host or group, created/updated —
  saveable **before or after** running (a Save button on the output
  panel + a save form), loadable later from a picker, editable,
  deletable. A host referenced by a saved command or group cannot
  be deleted until retargeted (400, verified in the smoke test);
  deleting a group clears the pointer on its commands instead of
  deleting them. Job history is kept and now records host + tags.
- **Migration:** the old Example Linux/Windows command buttons
  (`remoteshell.groups`) become saved commands by a lazy migration
  in `remoteshell.rs` (one `SavedCommand` per old command, tagged
  with the old group name, pointed at a deduplicated saved host;
  old groups kept as-is, never runs twice; unit test
  `migration_converts_legacy_groups_to_saved_commands`). Verified
  live: a fresh data file migrates to 3 hosts + 4 saved commands.
  CRUD verified by curl: create host 200, create command 200, run
  on a group 200 (`group-run-ok` back per host), delete command
  200, delete-in-use host correctly refused 400.
- API routes live in `remoteshell::router()` (merged by `main.rs`),
  JSON in/out, CopyPasta's route shape. The password rule and the
  "any visitor who can run can save" auth rule (no new login gate)
  are flagged in the model doc for a future decision.

### 9. Real pages — /board, /widgets, /links

- `GET /board`: only the Message Board panel, full width.
  `GET /widgets`: every widget as a card (title, one-line preview,
  Launch per widget / per command). `GET /links`: all nav-tree
  links as cards (title, URL, tags, breadcrumb). Home keeps
  ButtonBoard first + the three panels below it. Registry routes
  changed from `/#board` / `/#widgets` / `/#links` to `/board` /
  `/widgets` / `/links` (seed + import scripts). All three are
  enableable/disableable from Manage and return the same disabled
  404 as other apps when off (verified: `/board` 404 with
  "disabled — enable it on Manage (/admin/tree), in the Pages &
  sections section." then 200 after re-enabling). No search box on
  any of them.

### 10. Page widths — one rule

- `main.wide` is now **95% width, max-width 1600 px, centred, same
  gutters on every page** (home, board, widgets, links, kanban,
  copypasta, remoteshell, manage, help, login-adjacent pages).
  `main` (900 px) survives only as the base; the login page keeps
  its narrow 380 px form (documented reason: genuinely a form
  page). `kanban.css`'s local uncapped override is removed — kanban
  keeps the width Lock liked, now as the standard, not an
  exception. Verified: every served page's `<main>` is
  `class="wide"` except login.

### 11. AD removed from the nav

- The Active Directory link is gone from the top nav **and** the
  sidebar, in both modes (verified: 0 AD links in served HTML,
  anonymous and logged in as admin). AD stays as configuration in
  Manage only (`/admin/ad` + the Users section links to it).

### 12. Manage fixes

- **(a) Navigation position, rebuilt as radio cards.** Two
  side-by-side `.nav-card` labels (radio + title + one-line
  description, selected card highlighted via `:has(input:checked)`).
  **Root cause of the weird old layout:** `panels.css` has
  `input:not([type=checkbox]) { width: 100% }` — a radio is not a
  checkbox, so the radio itself filled the whole label row and
  pushed its text to the far right. Fixed with a higher-specificity
  rule in `app.css`, no `!important`. Selecting a card saves the
  system setting (same `POST /admin/site`), writes localStorage
  `ad4_nav_position` on that browser, and applies it immediately
  (body class swap, no reload, toast "Navigation: Top/Left").
  Verified by curl round-trip (top → left → top, setting persisted
  in the single JSON file).
- **(b) "Applications" + "Page sections" merged into one table
  "Pages & sections"** (one section, one Save, `POST /admin/apps`
  extended to save both columns). Columns: Page | Kind (Home page /
  App page / App page + Home section) | Route | On | Hidden from
  visitors | a one-line description stating exactly what turning it
  off hides — e.g. Message Board: "hides the panel on home AND the
  /board page (everyone gets a 404)". The `*_hidden` flags still
  exist in the data; the table is a new UI over the same flags, not
  a data migration. Verified: turning off Message Board removes
  the home panel *and* makes `/board` 404.

### 13. Users — alice out, bob in

- Seed users are now admin / editor / **bob** (`bob` / `bob`,
  role `user`); alice is gone from `users` and from `domain_users`
  (which now has only bob). A migration (`ad4_v3_to_v4`) removes
  alice from `users` in existing data files and adds bob when
  absent; `domain_users` in old files is left alone (it is AD
  directory data, not a login — remove her there from Manage if
  wanted). Unit-tested. Remaining "alice" hits in the project are
  intentional and listed in the integration notes: `CORP\alice`
  examples in `ad.rs`/`auth.rs`, reference-only
  `backend/seed/legacy/` files, and migration/test/notes mentions
  explaining the removal. The seed file itself has **zero** alice.
  One user-visible string was also fixed: the login page's
  "Default accounts…" line now says `bob / bob`.

### 14. Importing — documented, with real examples

- New `notes/importing/`: `IMPORTING.md` (beginner step-by-step for
  both directions, expected counts, verification, what to do when
  counts differ), `examples/admindash3/` (the real
  `data_buttons.v3.json`, `data_navbar.v2.json`, `data_tags.json`,
  `system_preferences.json` Lock gave — `cp` copies, 9/9
  byte-identical to the sources, checked with `cmp`), and
  `examples/eudashboard2/` (the real `tree.json`, `config.json`,
  `posts.json`, `widgets.json`, `kanban.json`).
- New `scripts/import_eudashboard.py`: re-imports the eudashboard2
  per-file seeds into the single file (keeps the admindash4-only
  sections from the base), mirroring `import_admindash3.py`.
  **Both scripts were run in the sandbox and both reproduce the
  shipped seed byte-identically** (`diff` clean):
  admindash3 → `buttonboard: 7 groups, 16 entries, 1 divider;
  tree: 23 nodes; admin_bookmarks: 2; tags: 5; users: admin,
  editor, bob; domain_users: 1`; eudashboard2 → same counts, plus
  `rescued from base tree: 0, merged: 0` from a v0.0.3 base.
  The scripts also carry the v0.0.3 seed rules (apps routes
  `/board` etc., alert001 rewrite, alice dropped from both user
  lists), so a re-import cannot silently resurrect the old shapes.

### 15. Admin Bookmarks + the parity question

- **Rename:** "User Bookmarks" is now **"Admin Bookmarks"
  everywhere user-visible** — top-nav dropdown, sidebar section,
  Manage, help, search breadcrumb ("Admin Bookmark"), toasts.
  JSON key renamed `user_bookmarks` → `admin_bookmarks` with a
  migration that reads the old key when the new one is absent
  (`ad4_v1_to_v2`, unit-tested; old data files keep working). The
  Rust type stays `UserBookmark` — renaming it would have touched
  the type across the codebase for no user-visible benefit, and
  that decision is recorded in
  [notes/ADMIN-BOOKMARKS.md](ADMIN-BOOKMARKS.md). CSS/DOM ids
  (`#user-bookmarks`) are deliberately unchanged (the CSS targets
  them).
- **New import model:** System Bookmarks = the eudashboard2 tree
  **only (23 nodes)**. Admin Bookmarks (seeded, hidden until login)
  = the admindash3 navbar nodes **not** already in the system tree:
  exactly **2** — `Admindash3` → `/` and `cp/` → `http://cp/`,
  both owned by `admin`. The admindash3 `wiki/` node is already in
  the system tree, so it is **not** duplicated; the admindash3
  ButtonBoard entries stay as the home ButtonBoard and are **not**
  duplicated into Admin Bookmarks. Search: logged **out** searches
  System + ButtonBoard only (verified: 0 Admin Bookmark entries in
  the anonymous index); logged **in** searches System + ButtonBoard
  + Admin Bookmarks (verified: both entries present, each URL
  exactly once — the dedupe in `search_index` skips a bookmark
  whose URL already appears as a tree or ButtonBoard URL).
  Caveat, documented in ADMIN-BOOKMARKS.md: seeded Admin Bookmarks
  belong to `admin`, so `editor`/`bob` see an empty list until they
  add their own — widening that is a one-line filter change if
  Lock wants it.
- **Parity answer:** [notes/ADMIN-BOOKMARKS.md](ADMIN-BOOKMARKS.md)
  maps **every** eudashboard2 v3.17 feature to where it lives in
  admindash4 v0.0.3 (same / moved / renamed). Headline, corrected
  during integration: **there is no known parity gap.** The first
  draft of the parity file listed the v3.16 search settings
  (Label/URL/Tags checkboxes) as the one gap — that was a bad grep
  by the data worker (it searched for `search_label` etc., but the
  fields are named `search_match_label` / `search_match_url` /
  `search_match_tags`). The coordinator verified the settings exist
  end to end: `SiteConfig` fields with defaults true, the three
  Manage checkboxes present in the served Manage page, and the
  served search input carrying
  `data-search-label="1" data-search-url="1" data-search-tags="1"`,
  read by `search.ts`. Everything else is at parity, with a long
  tail honestly marked "carried over, not re-verified" (mostly
  frontend behaviour). So: **yes, admindash4 can do everything
  eudashboard2 did** — the import model Lock asked for (eudashboard2
  links as System Bookmarks, admindash3 links as Admin Bookmarks)
  is exactly how v0.0.3 ships.

### Verification (coordinator, 2026-11-23, VM)

- `cargo test`: **51 passed, 0 failed, 0 warnings** (44 + 3
  schema migrations + widget migration + RemoteShell migration +
  dedupe/count updates). Two integration fixes were needed before
  it went green: `migrated_widgets(st)` → `migrated_widgets(&st)`
  at 5 call sites, and a copy-duplicate error type
  (`anyhow::Error` → `AppError::bad`); two tests then failed on
  real semantics (a stale `user_bookmarks` key at v2 was never
  dropped; the store test seed at v1 triggered an on-load
  migration that snapshotted history) and were fixed at the root,
  not by weakening the assertions.
- Frontend: `npm run build` + `npm run typecheck` clean;
  CopyPasta harness 38/38, flyout harness 9/9;
  `download-assets.sh` + `check-icons.sh` pass (182 icons).
- Dev-server smoke (PORT=9999, temp data, killed afterwards):
  `/` 200 top (nav toggle present, 16 `.bb-btn`, search in top
  bar, no Home/AD/alice/top01, `main.wide`) and left (sidebar,
  hero search, no AD); logged in shows Admin Bookmarks + Manage;
  nav-position round-trip persisted in the single JSON file;
  `/board` / `/widgets` / `/links` 200, no search box, `/board`
  404 when disabled then 200 re-enabled, home panel hides with
  it; `/copypasta` 200 (all per-card buttons on note + file cards,
  image preview, sorted languages, preview hidden by default);
  note create 303, PNG upload 303, duplicate 303 ("Dup me
  (copy)"), content endpoint 200; `/remoteshell` 200 (subnavbar,
  host picker, CRUD + group run + delete guard, bash guard still
  refuses remote bash); `/help` 200; `/admin/tree` 200 (merged
  table, radio cards); data file after boot: schema v4, tree 23,
  admin bookmarks 2, users admin/editor/bob, no alice, no top01,
  no `user_bookmarks` key. `docker-compose.yml` parses OK.
- **Not verified in a real browser:** flyout hover/pin with a real
  mouse at every depth in both modes; nav-toggle click (logic +
  served markup verified, no pointer); bar heights at
  1440/1024/768/480 (CSS reasoning only); radio-card rendering;
  CopyPasta physical keys + palette under a real keyboard +
  real-clipboard paste-to-attach; RemoteShell button clicks;
  WinRM against a real Windows box (unchanged from v0.0.2); Docker
  image build; nginx CNAME routing; AD login. See TODO.md §0 for
  Lock's test list for this round.

## v0.0.2 — 2026-11-23

The nav is now one top nav; CopyPasta is rebuilt Meteor-style; RemoteShell
really runs remotely. `VERSION` / `Cargo.toml` / `package.json` are all
`0.0.2` (v0.0.1 shipped `Cargo.toml` as `0.1.0` by mistake — fixed here).

### Merged top nav + navbar position (the headline change)

- **One top nav, no sidebar by default.** The left sidebar and the old
  top bar are merged into a single top navbar:
  `[System Bookmarks ▾] [My Bookmarks ▾ — logged in only] [Apps: every
  enabled app in registry order, incl. Kanban] — filler / search slot —
  [Manage — editors/admins, logged in] [Login / user chip]`.
  System Bookmarks is a dropdown whose nested items open as flyouts
  **downward** (same hover 150 ms / click-pin / 200 ms close grace as the
  old sidebar flyouts, which opened rightward). My Bookmarks is the same
  user-bookmark list + add/edit/delete/pin as before, as a dropdown,
  logged in only — user bookmarks are never shown to anonymous visitors.
- **Left mode still exists.** `SiteConfig.navbar_position` (`"top"` |
  `"left"`, default `"top"`, stored in the single JSON file) picks the
  shell: `body.nav-top` or `body.nav-left`. Manage → Site settings has
  a Top / Left radio in the same `POST /admin/site` form. Left mode
  restores the v0.0.1 sidebar exactly (Home, System Bookmarks tree with
  rightward flyouts, Kanban, AD, User Bookmarks, collapse rail,
  side-foot) under the same slim top bar as top mode. The sidebar code
  was kept and gated, not deleted.
- **Retired from the top bar, with reasons:** the live clock (time is
  still available via the Server time widget/nav item); the theme picker
  (moved to Manage → Site settings, see below); the `?` shortcuts
  button (shortcuts now live on Manage and on a public `/help` page,
  see below). The page title moved to each page's own `<h1>`; the
  side-foot version already lives in the site footer.
- **`?` now navigates, it no longer opens a modal.** `?` goes to
  `/admin/tree#manage-help` for editors/admins, otherwise to the public
  `/help` page (same shortcuts table). On CopyPasta, `?` opens CopyPasta
  help instead. The `shortcuts-modal` dialog was removed — nothing
  opens it any more. `T` (dark/light toggle) is **kept** and listed in
  both help tables.
- **Left-nav audit checklist** (each item checked against the merged
  nav; nothing on the list silently disappeared):
  Home ✓ · System Bookmarks flyouts + pinning ✓ · icons / custom icons
  + 16 px spacer ✓ · widget launch ✓ · navitemjs (unsandboxed) ✓ ·
  dividers ✓ · new-window ✓ · `in_navbar` filter ✓ · Kanban + hidden
  badge ✓ · Active Directory (admin only) ✓ · User Bookmarks CRUD +
  pin (logged in only) ✓ · collapse rail (left mode only) ✓ · sticky
  search in both modes ✓ · Manage ✓ · Login / user chip ✓ · toasts ✓ ·
  dialogs — login, widget, navjs, tree-editor modal, confirm (5 remain;
  shortcuts-modal removed, see above) ✓.
  Verified by curl + reading the served HTML in both modes (top and
  left), logged in and anonymous. Downward-flyout hover/click-pin
  behaviour, sticky-search docking on scroll, and narrow-window
  wrap/scroll were **not** verified under a real pointer — see Known
  gaps below.

### Manage takes theme + help

- Manage → Site settings now has a **Theme** section: the existing
  "Allow saved themes" checkbox, plus `site.default_theme` (`"system"`
  = follow the OS, the default for new visitors, or one of the 10
  themes), plus a live theme picker that sets the current browser's
  theme (posts to the existing `POST /prefs/theme`). First paint now
  honours cookie → site default → OS (OS always wins when saved themes
  are disallowed).
- Manage → **Keyboard shortcuts** section (`id="manage-help"`) holds
  the full shortcuts table, and `/help` is the public copy of it.

### top01 sample data removed

- `scripts/import_admindash3.py` now drops any top-level node titled
  exactly `"top01"` or `"top01 (copy)"` with its whole subtree (7 nodes
  each, 14 total). The seed regenerates to **25 tree nodes**
  (39 − 14; ButtonBoard still 7 groups / 16 entries / 1 divider).
  The import-counts unit test in `backend/src/store.rs` asserts 25 and
  asserts no `top01` node remains. The only remaining mentions of
  `top01` in the project are the removal notes in `notes/`, the import
  script, and that regression test (which names the removed titles so
  a re-import cannot silently bring them back) — no `top01` node
  remains in the seed, the data, or any served page.

### Frontend clean sweep

- Grepped the frontend + `layout.rs` for sidebar / clock / theme-picker
  / `open-shortcuts` / side-collapse references: every hit is now
  gated by `nav-left`, moved to Manage, or deleted. Dead CSS for the
  removed top-bar items is gone (including a leftover `.top-apps` rule
  in `frontend/src/styles/pages.css`). `scripts/check-icons.sh` passes
  (182 names, all present). One subtlety found in verification: the
  string `#clock` still appears once in served home HTML — it is the
  Lucide icon `#clock` inside the "Server time" nav item, not a clock
  element; likewise `select#theme-picker` rules in the inlined CSS are
  the Manage picker's styling, not a top-bar picker.

### CopyPasta rebuilt to match the Meteor original

- **Root cause of the `c` bug (v0.0.1):** `copypasta.ts` only copied
  when a `selected` item existed (set by click/focusin). On fresh
  navigation `selected` was `null`, so `c` silently did nothing. The
  Meteor original's `c` copies the **most recent text card**
  regardless of selection. Fixed: `c` copies the selected card if one
  is selected, otherwise the most recent text note, otherwise it toasts
  "No text card found" — never silently nothing. Proved by
  `frontend/tests/copypasta-keys.test.mjs` (**17 passed, 0 failed**):
  resolver cases + a jsdom-style handler harness against the built
  bundle (fresh `c` fetches the most recent *note*, not a newer file;
  `c` with a selection copies the selection; `?` opens CopyPasta help
  and stops propagation so the global handler never sees it; Esc
  closes modals; `n` opens New Item; arrows/`j`/`k` move selection).
- **Copy no longer reads a data attribute.** v0.0.1 put full note text
  in `data-cp-text`, which breaks on quotes/newlines. New endpoint
  `GET /api/copypasta/{id}/content` returns `{id, title, content}`
  for notes (file download for files); the page renders no
  `data-cp-text` at all.
- **Floating sticky subnavbar** under the top nav, in the dashboard
  theme: "CopyPasta" title (click reloads), filter All / Files / Notes
  **with counts**, total-size badge + disk-available badge, Help (`?`),
  Delete All (`D`, with confirm), grid/list view toggle (persisted as
  `cp_view` in localStorage), Copy Recent (`C`), New Item (`N`,
  autofocus on mount). Cards: favourites first, newest first within
  each group; star, open-in-new for URLs, Copy, Edit, Download,
  Delete, verified/shield badge on favourites, timer badge + expiry
  date on expiring items, file-type label, truncated filename,
  created timestamp (`YYYY/MM/DD HH:mm:ss`), content preview (max
  ~500 chars, syntax-highlighted via the existing `highlight.ts`).
- **New-item modal:** draggable by title, resizable, dirty-guard on
  close, Text Note (Alt+1) / Upload File (Alt+2) tabs, language select
  with auto-detect + live preview, upload with progress + 50 MB limit,
  expiry select **defaulting to 14 days** (the original's
  `EXPIRATION_DAYS`; favourites exempt). Edit modal (same editor),
  delete confirm showing the note content, delete-all confirm, toasts,
  clean-expired on mount + hourly.
- **Keyboard:** `c` (above), `n` New Item, `d` Delete All confirm,
  `?` CopyPasta help (capture phase + `stopPropagation`, and the page
  sets `document.body.dataset.page = 'copypasta'`; the global handler
  in `app.ts` ignores `?`/`c`/`n`/`d` while that is set — it also sets
  it itself from the URL pathname, so the guard works even if the page
  script loads late), Esc closes the topmost CopyPasta modal,
  Alt+1/Alt+2 switch tabs, ArrowUp/Down (or `j`/`k`) move selection.
- **Libraries — Material Symbols, vendored, no CDN, no Monaco.**
  `scripts/download-assets.sh` now also vendors the Material Symbols
  Rounded font the Meteor app shipped
  (`old/copypasta2/app/public/fonts/material-symbols/
  MaterialSymbolsRounded.woff2` + `fonts.css`) into
  `frontend/static/fonts/`, served as `/static/fonts/` with a local
  `@font-face` — so CopyPasta uses the **exact old icons** (star,
  content_copy, edit, download, delete, help, delete_forever,
  view_list/grid_view, add, close, expand_more, schedule, shield,
  timer, folder, sync, check_circle, error, upload_file, edit_note,
  description, info). Monaco was **not** added: it would add megabytes
  and break the fast rule; editing is a plain textarea with a live
  preview coloured by the tiny regex highlighter in `highlight.ts`
  (the same trade-off as the widget workbench, v3.11). Everything
  still works fully offline.

### RemoteShell — real remote execution

- **Bug reproduction (v0.0.1 code, before the fix):** container
  hostname `htch-runtime`;
  `POST /api/remoteshell/execute {"target":"zelda","method":"bash",
  "command":"hostname"}` returned `{"stdout":"htch-runtime\n",
  "rc":0,"error_msg":""}` — the "remote" hostname was the container's
  own, with no error. Same for `server.example.lan`.
- **Root cause:** the custom form's method select defaulted to `bash`,
  and `bash` runs **on the container**. Typing a remote hostname while
  leaving `method=bash` ran locally. The `ssh-key` branch itself did
  run `ssh`, and `powershell` shelled to `pwsh Invoke-Command` (absent
  in the container, so it errored) — but nothing stopped the silent
  local run.
- **Fix 1 — ssh2 crate.** Added `ssh2 = "0.9"` (resolved 0.9.7,
  libssh2 0.3.4 vendored statically — `ldd` shows **no** `libssh2.so`,
  so no `libssh2-1` runtime package is needed). `ssh-key` and
  `ssh-password` now both run through libssh2 (no `ssh` CLI, no
  `sshpass`), in `tokio::task::spawn_blocking`, 15 s session timeout +
  20 s outer guard. Host keys are not verified (matches the old Flask
  `StrictHostKeyChecking=no` / Paramiko `AutoAddPolicy`; documented in
  code). `target` may carry a port (`127.0.0.1:2222`, default 22).
  The binary does link `libssl.so.3` / `libcrypto.so.3` / `libz.so.1`
  dynamically, so the `Dockerfile` gains one documented minimal
  exception: `apt-get install libssl3 zlib1g` (runtime libraries only,
  no compilers, no `-dev` package — the build host already has
  `libssl-dev` in the build script's apt line; cmake is not needed).
  Release binary is 12 MB (was 7.7 MB).
- **Fix 2 — WinRM crate.** Added `winrm-rs = "1.4"` (resolved 1.4.1),
  pinned to 1.x deliberately: 2.x changes defaults to HTTPS/5986,
  1.x defaults are HTTP 5985 + NTLM — the pypsrp
  `Client(target, user, pass, ssl=False)` equivalent. Method renamed
  to `powershell-winrm` (`powershell` and `winrm` kept as aliases).
  The old `pwsh Invoke-Command` path is gone entirely — WinRM is
  never faked with a local PowerShell. `DOMAIN\user` is split for
  NTLM.
- **Fix 3 — bash guard.** `bash` + a non-local target is refused
  **before running** with
  `error_msg` "bash runs on THIS container — choose ssh-key,
  ssh-password or powershell-winrm for a remote host" (`rc -1`, empty
  stdout). Local = `localhost` / `localhost.localdomain` /
  `127.0.0.1` / `::1` / the container's own hostname, optional `:port`
  stripped. The custom form auto-switches `bash` → `ssh-key` when the
  target changes away from localhost (same guard client-side in
  `remoteshell.ts`).
- **Groups + scripts.** `POST /api/remoteshell/run-group {group,
  username?, password?}` runs every command in a group sequentially,
  sharing **one** ssh2 session / one WinRM shell where the transport
  supports it, per-command 15 s budget, per-command output sections,
  one `RemoteJob` per command (label `group: <name> / <label>`).
  `POST /api/remoteshell/run-script {target, method, username?,
  password?, script}` runs a multi-line script as one session (ssh
  feeds it to `bash -s` on stdin; WinRM runs one PowerShell script
  block; bash runs `bash -c`). Single-command
  `POST /api/remoteshell/execute` keeps its shape
  `{stdout, stderr, rc, error_msg, details}`. Passwords are never
  stored or logged (verified: no password string in job history).
- **Seed:** Example Linux is now one bash/localhost `hostname` + one
  ssh-key `server.example.lan`/`operator` `hostname`; Example Windows
  is ssh-key + powershell-winrm on `server.example.lan`/`operator`
  (placeholder host only).
- **Verification (this VM):** a real `sshd` was installed and run on
  port 2222 with a generated ed25519 key + a password user.
  `ssh-key root@127.0.0.1:2222` returned
  `SSH_CONNECTION=127.0.0.1 … 127.0.0.1 2222` — the `SSH_CONNECTION`
  value proves a real SSH session (same box, so the hostname alone
  cannot discriminate). `ssh-password` correct → rc 0; wrong password
  → `SSH password authentication failed … [Session(-18)]`; wrong user
  → `[Session(-18)] Username/PublicKey combination invalid`.
  Run-group over one session (2× ssh-key to 127.0.0.1:2222) → both
  rc 0. Run-script (ssh-key, multi-line) → `line1` + `SSH_CONNECTION`
  rc 0. WinRM against a fake HTTP server on 5985 returning plain-text
  404 → `WinRM auth failed: expected 401 for NTLM negotiate, got 404
  Not Found` — the real client did the NTLM negotiate and reported the
  server's real response; against no listener it reports the honest
  connection error. **WinRM was never tested against a real Windows
  box here** — Lock must test that (steps in TODO.md).

### Verification (2026-11-23, in this VM)

- `cargo test`: **44 passed, 0 failed** (36 inherited + 3 nav/Manage
  + 5 RemoteShell; CopyPasta's tests are the JS harness above).
  Zero warnings. `cargo build --locked --offline` succeeds from cache
  after the registry fetch.
- Frontend: `npm run build` (`search.js` 5.4 KB, `app.js` 40.8 KB,
  `copypasta.js` 21.3 KB, `remoteshell.js` 3.9 KB, `editor.js`
  323.6 KB) + `npm run typecheck` clean.
  `scripts/download-assets.sh` (182 Lucide icons + Material Symbols
  kept) and `scripts/check-icons.sh` (182 names, all present) pass.
- Dev-server smoke test (PORT=9999, temp data dir, server killed
  afterwards): `/` 200 in **top** mode (`body.nav-top`, System
  Bookmarks dropdown, apps Home/CopyPasta/RemoteShell/Kanban, no
  clock/theme-picker/`?`/shortcuts-modal/page-title in the HTML) and
  in **left** mode after `POST /admin/site navbar_position=left`
  (`body.nav-left`, sidebar present) and back to top; logged-in `/`
  shows Manage + My Bookmarks + AD; `/help` 200; `/copypasta` 200
  (subnavbar, filter counts, badges, all buttons) + note create +
  `GET /api/copypasta/{id}/content` 200 returning the note text, no
  `data-cp-text` in the page; `/remoteshell` 200 (Run group, Run
  script); bash guard (`bash` + `zelda` → the refusal above, rc -1;
  `bash` + `localhost` → `hello-ad4`, rc 0); ssh-key / run-group /
  run-script / WinRM as listed above; `/manage` → `/admin/tree`;
  search index 34 entries on the home page, no `top01` anywhere in
  the served HTML.
- `docker-compose.yml` parses OK. Docker image build with the new
  `libssl3 zlib1g` line was **not** tested here (no Docker in the VM).

## Unreleased / known gaps

Things that are **not verified in a real browser** — everything above
was curl/headless only (plus the node key harness for CopyPasta):

- Merged top nav: downward-flyout hover/click-pin behaviour and
  positioning, sticky-search docking on scroll, narrow-window
  wrap/scroll of the top nav, collapse-rail interaction, the `?`
  keypress navigation, `T`, the Manage live theme picker under a real
  pointer.
- CopyPasta `c`/`n`/`d`/`?` keys under a real keyboard (the logic is
  proved by the 17-case node harness; the physical keys are not).
- RemoteShell button clicks (only the API was exercised by curl);
  WinRM against a real Windows box (see TODO.md for Lock's steps);
  the 15 s timeout path against a hanging remote command (only the
  timeout plumbing, not a live hang); WinRM run-group sharing one
  shell against a real host; Docker image build with the new apt line.
- nginx CNAME routing (`cp` / `remoteshell`) — no Docker/nginx in
  the VM.
- AD login against a real domain controller.
- admindash3 test `secrets` values still in the ButtonBoard data —
  must be replaced (see [TODO.md](TODO.md)).
- `SqliteStore` is a `todo!()` stub; there is no SQLite migration yet.

## v0.0.1 — 2026-11-23

First release. Copied from **eudashboard2 v3.17**, rebranded to
admindash4, with the admindash3 ButtonBoard, CopyPasta, and RemoteShell
imported in.

### Data store — one file

- Single data file: `data/admindash4.json` (seed
  `backend/seed/admindash4.json`, generated by
  `scripts/import_admindash3.py`). Old per-file eudashboard2 seeds are
  kept under `backend/seed/legacy/` for reference only.
- `backend/src/store.rs`: `Store` trait, `JsonFileStore` (atomic
  temp + rename write; history snapshots in
  `data/history/admindash4/`, newest 50; system backup folder in
  `data/backups/`, newest 100, on every mutation).
- `JsonStore<T>` section views, so old handlers
  (`st.tree.get()`, `st.site.update(...)`, …) did not change.
- `SqliteStore` stub with `todo!()` and no `sqlx` dependency yet —
  a marker for a future migration, not working code.

### Import from admindash3 (verified counts)

- **ButtonBoard:** 7 groups / 16 entries / 1 divider, from
  `data_buttons.v3.json` (latest wins; v1/v2 not used).
- **Nav tree:** 39 nodes total = 23 eudashboard2 + 16 appended
  admindash3 nodes. Only **one** exact `(title, url)` duplicate was
  dropped: `("wiki/", "http://wiki/")`.
- **Tags:** exactly `[#dioxus, #docs, #rust, #tests, #ubuntu]`.
- **Site:** `site.autosort = true`, from `system_preferences.json`.
- The admindash3 `secrets` field values were imported **verbatim**
  (test values like `admin password123` /
  `aministrator password1234`). These are **admindash3 test data to
  replace — never real credentials**.

### Correction: 39 nodes, not 38

An earlier brief said 38 nodes. The correct count is **39**. The
miscount happened because "The Rust Book" is **not** in
`data_navbar.v2.json` — it was counted as if it were, and the
arithmetic came out one short. 23 + 16 = 39, minus the one dropped
duplicate is already accounted for in that total (the 16 appended
nodes are the count after de-duplication).

### Apps registry

- Top-level `apps` section in the single JSON, 7 entries:
  buttonboard (`/`), copypasta (`/copypasta`), remoteshell
  (`/remoteshell`), board, widgets, kanban (`/kanban`), links.
- Manage page (`/admin/tree`, also `/manage` redirects there) has an
  **Applications** section with enable/disable checkboxes (admin-only
  `POST /admin/apps`).
- Disabled app routes return 404 naming the app and pointing to
  Manage. Top bar shows only enabled apps: Home, CopyPasta,
  RemoteShell, then the dynamic nav tree in the sidebar, spacer,
  clock, login.

### Home — ButtonBoard

- Home (`/`) is the ButtonBoard (groups as sections, divider as a
  rule, buttons open in a new tab) above the Message Board panel and
  Widgets panel, both preserved and honouring their panel toggles.

### Search

- `pages.rs` `search_index` covers **both** the nav tree **and** the
  ButtonBoard: 44 entries in the smoke test (29 nav + 15 ButtonBoard
  link entries; the 1 divider is skipped).
- Frontend `search.ts` keeps the localStorage keys `eu_freq` /
  `eu_recent` **exactly** — existing history survives the upgrade.
  History is newest-first with a Clear button; limit from
  `data-history-limit`; field toggles for label / URL / tags; same
  scoring as eudashboard2 (label prefix 100, word-boundary 80,
  keyword 75, substring 60, tag prefix 55, breadcrumb 30, URL 20,
  subsequence 15, `#tag` 60/40).
- New key `eu_last_query` restores the last query on load (admindash3
  pre-WASM behaviour).
- `/` focuses search, `Esc` closes the list only, arrows + Enter
  navigate.
- Search stays inlined (`app.css` + `search.js` in the first HTML
  response) — no WASM, instant first paint.

### CopyPasta (`/copypasta`)

- Notes + file uploads (multipart, 50 MB, stored under
  `data/copypasta/files/<id>-<filename>`, metadata in the single
  JSON).
- Favourite toggle (favourites never auto-expire, pinned first);
  protect toggle (editors only to set; protected items need login to
  edit/delete); expiry never / 1 / 7 / 14 / 30 days (expired hidden,
  `POST /api/copypasta/clean-expired` purges them).
- Copy button per item + keyboard `c` copies the selected item;
  filter box; `GET /api/copypasta/disk`.
- Meteor method mapping is in the header comments of
  `backend/src/copypasta.rs`.

### RemoteShell (`/remoteshell`)

- Groups of command buttons from the `remoteshell` section of the
  single JSON. Seed has **only 2 placeholder groups**: Example Linux
  (`bash hostname` / `uptime` on `localhost`) and Example Windows
  (`powershell hostname` on `server.example.lan`, user `operator`,
  **no password stored**).
- `POST /api/remoteshell/execute` `{ target, method, command }`,
  methods `bash` | `ssh-key` | `ssh-password` | `powershell`,
  `TIMEOUT_SEC` 15, response `{ stdout, stderr, rc, error_msg,
  details }` (same shape as the old Flask `ApiResponse`).
- `bash` runs locally; `ssh-key` uses `ssh -i <key> -o
  StrictHostKeyChecking=no -o BatchMode=yes` (key from
  `remoteshell.ssh_key_path` or `data/ssh_keys/id_rsa` if present,
  else a clear error); `ssh-password` uses `sshpass` only if
  installed, else an error naming `sshpass` as missing, password
  per-request and never logged/stored; `powershell` uses
  `pwsh`/`powershell` with `Invoke-Command`, else an error explaining
  WinRM/`pwsh` is required.
- Job history: last 50 runs in the single JSON,
  `GET /api/remoteshell/jobs`.
- **No live hosts, usernames, or passwords from the old RemoteShell
  config were copied.**

### nginx

- `docker-compose.yml` gains an nginx service (`nginx:alpine`) with
  `nginx/nginx.conf`: `server_name cp` returns `302 /` →
  `/copypasta/`; `server_name remoteshell` returns `302 /` →
  `/remoteshell/`; the default host proxies `/` as-is to `app:8080`.
- `./dev.sh` does **not** use nginx (local dev is direct on
  http://localhost:9999).

### Dev / Docker

- `./dev.sh` (port 9999, `DEV=1`, `DATA_DIR=$ROOT/data`,
  `STATIC_DIR=$ROOT/frontend/dist`), `scripts/download-assets.sh`,
  packaging-only `Dockerfile` (host-built binary +
  `frontend/dist`, no network in the image),
  `Dockerfile_BuildContainer_from_cwd.sh`, docker-compose app service
  with `./data:/data` and no data in the image.

### Verification (2026-11-23, in this VM)

- `cargo test`: **36 passed, 0 failed**.
- Frontend: `npm install` (registry reachable, 64 packages) +
  `npm run build` succeeded (`dist/search.js` 5.4 KB, `app.js`
  39.8 KB, `copypasta.js` 1.6 KB, `remoteshell.js` 1.3 KB) +
  `npm run typecheck` clean.
- Dev-server smoke test: `/` 200 (all 7 ButtonBoard groups including
  the very long Rust title, Message Board panel, inlined search);
  `/copypasta` 200; `/remoteshell` 200; `/manage` 303 → `/admin/tree`;
  `/admin/tree` anonymous 303 → `/login`;
  `POST /api/remoteshell/execute` with `bash echo hello-ad4` returned
  stdout `"hello-ad4\n"`, `rc 0`, and the job was recorded;
  `GET /api/copypasta/disk` 200; CopyPasta note create 303 + visible
  on the page; disabled-app check — disabling copypasta via Manage
  gave 404 "CopyPasta is disabled — enable it on Manage
  (/admin/tree)…" and re-enabling gave 200 again.

## Unreleased / known gaps

Things that are **not verified in a real browser** — everything above
was curl/headless only:

- ButtonBoard layout in a real browser.
- CopyPasta `c` key under a real keyboard.
- RemoteShell button clicks (only the API was exercised by curl).
- Manage Applications checkboxes clicked by hand.
- Top-bar apps nav on a narrow window.
- nginx CNAME routing (`cp` / `remoteshell`) — no Docker/nginx in
  the VM.
- AD login against a real domain controller.
- Search last-query restore under a real keyboard.
- CopyPasta file edit UI: editing currently updates title/content
  for notes only.
- admindash3 test `secrets` values still in the ButtonBoard data —
  must be replaced (see [TODO.md](TODO.md)).
- `SqliteStore` is a `todo!()` stub; there is no SQLite migration yet.
