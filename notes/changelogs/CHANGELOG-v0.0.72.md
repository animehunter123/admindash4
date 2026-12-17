# admindash4 v0.0.72 — DIVIDERnn names + kind-change warning

Schema **stays v35**, no migration. **JSON is still the
default storage**; sync and SQLite mode are untouched.
The two open decisions (My Bookmarks per-user vs
admin-only, migration A vs B) are still open and still
not implemented either way.

Cargo: **366 passed** (364 at the v0.0.71 baseline; the
new divider-numbering test counts in both the lib and
bin suites), 0 failed. Frontend: build +
`tsc --noEmit` clean. New harness
`frontend/tests/v072-items.test.mjs` (**63 checks, all
pass**) in real Chromium against a real server process.
Full battery, working tree and again from the extracted
zip built from scratch: node harnesses **194/212**
(working tree) and **196/212** (extracted zip) after
rerunning the failures — baseline 194/211, and the
persistent failures are the baseline's 17 (the working
tree also caught `buttonboard-stale`, which now fails
the same way on the untouched v0.0.71 tree — a harness
clickability flake, not this change; it passed in the
extract run), Playwright **57 passed / 25 failed / 5
did not run** (working tree) and **58/24/5** (extracted
zip) against a 56/26/5 baseline, the failure sets strict
subsets of the baseline's (the two extra baseline
failures were CopyPasta timeouts that did not recur). Home page 760,680 bytes
anonymous / 827,510 logged in
(`DEFAULT_SITE_BOARD=Bookmarks` smoke, same method as
v0.0.71; growth is the new i18n copy in the bundle plus
the warning/prefill code). Smoke: every page 200, with
the expected 303s (`/links`, `/admin/tree`, `/sync`
anonymous).

## Reading order — smallest change first

1. **Gray name CSS** (`frontend/src/styles/app.css`
   `.divider-placeholder`) — one rule, per-theme `--muted`.
2. **Divider naming model** (`backend/src/model.rs`
   `is_divider_placeholder` / `next_divider_title` /
   `divider_placeholder_taken` / `node_form_kind` + tests;
   clone renumbering in `clone_node`).
3. **Form stamps** (`backend/src/admin.rs` +
   `backend/src/bookmarks.rs` `node_form` — the server
   stamps the next divider name and, on edits, the current
   type/child count; create/edit renumber a colliding
   `DIVIDERnn`; My Bookmarks children fix, item 2 below).
4. **Divider prefill + gray** (`frontend/src/app.ts`
   `syncNodeFormDivider` and its change/input/focusin
   listeners).
5. **Kind-change warning** (`frontend/src/app.ts`
   `kindChangeMessage` + the capture-phase submit gate;
   i18n `ui.kind_*` EN+JA).

## 1. DIVIDERnn: prepopulated divider names

Choosing **Type = Divider** in an add form now prefills
the Title with the next free hidden name — `DIVIDER01`,
`DIVIDER02`, … — shown **gray** (the theme's muted
color) and **selected**, with a hint line under it:
*"A DIVIDERnn name (like DIVIDER07) is hidden — it
renders as a plain line with no label. Type a different
name to show it as a section label on the line."*

- **Save it as-is** → a plain line, nothing shown.
- **Type** → the first keystroke replaces the selected
  gray name; your text renders as the section label on
  the line (the v0.0.71 label behavior), in normal text
  color in the form.
- Every add path behaves the same, because they all open
  one of the two node editors: navbar **+**, flyout **+**,
  top-nav **+**, ButtonBoard Add, Manage add, and My
  Bookmarks **+** (all harness-checked in Chromium).
- A title you typed *before* switching to Divider is
  kept (it becomes the label) — the prefill only fills an
  empty or still-auto-filled title. Switching the Type
  away from Divider clears an untouched auto name, so a
  folder/URL never inherits `DIVIDER07` by accident;
  switching back prefills it again.
- Editing an existing `DIVIDERnn` divider shows the name
  gray again, and focusing it selects it all for
  type-over. Converting a folder/URL to a divider on
  edit keeps its name as the label (no auto-fill on
  edits).
- **Uniqueness scope is the whole tree/list**: the number
  is one past the largest `DIVIDERnn` used anywhere in
  that tree (every level, any kind — a URL titled
  `DIVIDER09` reserves 09), zero-padded to two digits,
  growing past 99 naturally. A different tree/list may
  reuse the same numbers. This sits on top of the
  v0.0.71 duplicate-title exemption (dividers still never
  clash with the sibling duplicate rule); the numbering
  is what makes each plain divider individually
  identifiable in the JSON and the Manage list.
- **Clone** of a plain divider gets a fresh number (the
  clone modal suggests it, grayed; the row clone does it
  silently), including placeholder dividers nested
  inside a cloned folder. A labeled divider still
  clones as "Servers (copy)".
- Two add forms open at once prefill the same number;
  the second save is **renumbered server-side** to the
  next free one instead of erroring or duplicating (same
  on edit and clone). Deliberately typing `DIVIDER07`
  also hides the label — that is the documented way to
  ask for a plain line by hand; if 07 is taken it is
  renumbered. Legacy placeholder titles ("Divider",
  "Divider 2", a bare rule) keep rendering as plain
  lines exactly as in v0.0.71; they just do not get the
  gray/numbering treatment. Dividers remain excluded
  from search. Undo works as before (the toast names the
  final, possibly renumbered, title).

## 2. Kind-change warning modal

Editing an existing item via its pencil, changing the
**Type**, and clicking **Save** now asks first — the
shared confirm modal, stacked above the edit modal:

> **Warning: format change from Folder to URL**
> "Servers" will change from Folder to URL, which will
> impact it as follows:
> • It will become a clickable URL item.
> • Its 2 child item(s) stay stored under it and remain
>   reachable from its submenu (▸).
> • …
> • You can undo this from the toast after saving.
>
> [Change type and save] [Keep editing]

**Keep editing** is the focused, safe default and
returns to the edit modal with every edit intact (nothing
was submitted). **Change type and save** saves exactly
as before, Undo toast included. No warning when the
type is unchanged, and none on create. The gate covers
every edit surface because they all open the same two
editors: navbar/flyout/top-nav pencils, ButtonBoard
grid + folder modal, Manage tree editor, My Bookmarks,
Links, and the search-result pencil.

The bullets are built per conversion from what the save
actually does (audited against `NodeForm::apply`,
`MyNodeForm::apply`, and `Node::apply_kind_icon_invariant`
before writing the copy):

| Conversion | What really happens |
|---|---|
| Folder → URL | Children kept stored, still in the submenu; icon resets to none if the picker was untouched |
| URL → Folder | URL removed; iframe mode off; icon resets to folder if untouched |
| Folder → Divider | Name becomes the line label (or plain line if `DIVIDERnn`); children kept but hidden until changed back; out of search |
| URL → Divider | As above, plus the URL is removed |
| Divider → URL | Normal searchable item again; children back in the submenu |
| Divider → Folder | As above, no URL |
| Folder/URL/Divider → JavaScript | Click opens the HTML/CSS/JS modal; URL removed; empty-code note when there is no code yet |
| JavaScript → anything | Code stays stored, inactive, until changed back |
| Widget-launch item → Divider/JavaScript | Widget id stays stored, inactive under the new type |

Tags, keywords, comments, secret, and the checkboxes
are always saved as shown in the form. One real bug
found by the audit and fixed: **My Bookmarks
Folder → URL (or Divider → URL) silently deleted the
item's children** — the restore-children step only ran
when the save left no URL, unlike the site trees, which
always kept them. Children now survive every type
change on both editors (recoverable before only via the
Undo toast/history; now simply kept).

This is a **UI gate only**: the server accepts the same
POST it always did, with no confirm flag required, so
API clients and hand-posted forms are unaffected — the
Undo toast and history remain their safety net. A
URL-type save with an empty URL still gets the inline
"URL required" error first, not the warning.

Two existing harnesses changed expectation (not
weakened): `v071-items` (divider → URL save) and
`v049-node-kind-browser` (URL ↔ Folder edits) now click
**Change type and save** to complete the saves they
measure.

## Try first

1. **Divider:** navbar **+** → Type: Divider. The title
   is a gray, selected `DIVIDERnn`. Save → plain line.
   Add another and type `Servers` over the gray name →
   labeled line. Hover either for the pencil; the
   `DIVIDERnn` one opens gray again.
2. **Warning:** pencil a folder with children → Type:
   URL → type a URL → Save. Read the warning, click
   **Keep editing** (edits intact), Save again, then
   **Change type and save**. The children are still in
   its submenu; Undo brings the folder back.
3. **No warning:** edit any item without touching Type
   → Save goes straight through. Same for every add.

## Not verified in the sandbox

Real Docker Compose/nginx/LAN hosts and short hostnames,
Firefox by eye, layouts at Lock's width/zoom, physical
mouse/keyboard and clipboard, more than 2–3 syncing
copies, musl on Rocky/CachyOS, the sqlite3 CLI in
Lock's container, kill-mid-sync-apply. The gray name
and warning modal were measured in Chromium (light and
dark themes) and eyeballed from screenshots. The
persistent node-harness and Playwright failures are the
pre-existing baseline set, unchanged (see counts above).
