# admindash4 v0.0.57 — Clone names checked everywhere, the board Trees row removed, one button group in Manage > Trees, one duplicate message, and a theme that asks first

Schema **v32 stays v32** — no migration, no new stored field.
Nothing in this round needed to persist anything new: every fix
is a check, a placement, or a flow, so your existing data file
(and every old backup) opens exactly as before.
Cargo: **323 passed, zero warnings** (62 lib + 247 bin + 7
migrator bin + 7 migrator-compat). Frontend: build +
`tsc --noEmit` clean; node harnesses 197 files,
**184 passed / 13 failed** (see "Verification"). Playwright:
**59 passed, 23 failed, 5 did not run** — the same 59/23/5 as v0.0.56, the same 23
failures by category (see "Verification"; none of them is
in the five items here). New harness
`frontend/tests/v057-items.test.mjs`: **51 checks, all pass**.

## Reading order — smallest change first

1. **§4, the duplicate message** (`frontend/src/app.ts`, one
   lookup rewritten) — the smallest fix, and the clearest
   mechanism (the check looked for the message in the wrong
   parent, so it kept creating new ones).
2. **§1, the user Clone button** (`backend/src/admin.rs`, one
   attribute; `frontend/src/app.ts`, one condition) — two
   small fixes for one real bug: user clone was unreachable
   from the UI at all.
3. **§2, the board Trees row** (`backend/src/apps/board/mod.rs`,
   one block deleted) — a removal, not a rewrite.
4. **§3, the Manage > Trees button group** (`backend/src/admin.rs`,
   one section; `frontend/src/styles/panels.css`, one rule) —
   four buttons in one row instead of two inline forms and a
   hover flyout.
5. **§1, the clone/rename audit** (`backend/src/model.rs`,
   `backend/src/admin.rs`, `backend/src/apps/kanban/mod.rs`,
   `backend/src/apps/board/mod.rs`,
   `backend/src/apps/widgets/mod.rs`) — the v0.0.56 rule,
   applied to every path that lets you type a name; read the
   rule first, the places second.
6. **§5, theme confirm + save, and the full Manage audit**
   (`frontend/src/pages/manage.ts`, `backend/src/admin.rs`) —
   the theme picker joins the dirty tracker, and every other
   Manage control is listed with its verdict.

## 1. Clone-name duplication check — the tree clone modal, and every other typed name

The rule is the one v0.0.56 stated once in
`backend/src/model.rs` (`dup_norm`): **trim surrounding
whitespace, then compare case-insensitively**. "Bookmarks2",
" bookmarks2 " and "BOOKMARKS2" are the same name. Every
area gets the same two layers: a client-side live check as
you type (the input goes red with `.field-error` and the red
message "That name is already used — pick a different one.",
and the submit is stopped in a capture-phase listener
before htmx ever sees it) and a server-side rejection as
the backstop, so a duplicate can never be persisted even via
a direct API POST. The server's answer varies by endpoint
by design — a 400 with the duplicate named for the
create/update/clone handlers, and a 303 redirect back with
`?error=` for the tree rename/clone handlers (the v0.0.44
white-page guard: a modal POST must never answer with a
bare text body) — but the effect is the same: no duplicate
is stored.

Lock's repro, in his words: hover Bookmarks > Clone, it
suggests "Bookmarks2"; hover the ORIGINAL Bookmarks >
Clone again, rename it to "Bookmarks2" — it let him create
the duplicate. Reproduced in the sandbox browser first
(baseline v0.0.56): the clone modal's name field carried no
`data-dup-titles`, typing "Bookmarks2" stayed unflagged,
and the submit went through to the server, which refused
it only with a toast — the UI never went red, never
blocked. Now the modal's field carries the live list, the
name goes red with the exact message, and the submit is
blocked; a unique name saves as before.

The audit — every clone/rename path that lets you type a
name, and whether it was already covered or fixed here:

Already covered (live check + server backstop, verified,
not touched):

- **Tree rename** (navbar pencil and Manage): the field
  already carried `data-dup-titles` excluding the tree
  itself — typing its own name back is not a duplicate.
- **New tree modal**: the live list plus the server check.
- **Node create / update** (the add/edit modals): sibling
  titles and sibling URL values.
- **Widget titles** (new-widget form): the live check plus
  the server check.
- **Board post titles** (composer): the live check plus the
  server check.
- **Kanban board names** (new-board form and the rename
  modal): the live check plus the server check.
- **RemoteShell labels**: the live check plus the server
  check.
- **Widget clone button, Kanban card clone**: no typed name
  — the button clones at once, and the auto-name was
  already unique (see below).

Fixed here — missing the live check:

- **Tree clone modal** (the reported hole): the name field
  now carries `data-dup-titles` with every registry name —
  the source tree's own name counts, so typing it back is a
  duplicate. The server backstop already existed
  (`model::clone_tree_entry` refuses it); the modal just
  never showed it.
- **Tree rename modal**: same — the field now carries the
  registry names excluding the tree itself.
- **Node clone modal**: the field now carries the sibling
  titles. The server side was missing too:
  `model::clone_node` had NO duplicate check at all, so a
  direct POST could store a duplicate sibling — it refuses
  one now ("There is already an item called “{t}” at this
  level — pick a different name.").
- **User new / clone / edit forms**: the username field now
  carries `data-dup-titles` with every username (edit
  excludes the user itself). The server backstop already
  existed, case-insensitively, via `user_exists`.

Fixed here — the server auto-naming used the wrong
comparison:

- **Widget clone** and **Kanban column clone**: the
  "(copy)" loop compared with exact `==`, so cloning
  "Server time" twice could make two "Server time (copy)"
  entries that the trim + case-insensitive rule calls
  duplicates. Both loops use `dup_found` now.
- **Board post clone**: there was NO uniqueness loop at
  all — cloning a post twice made two posts both called
  "X (copy)". The clone now walks "(copy)", "(copy 2)",
  "(copy 3)" … under `dup_norm` until the name is free.

Fixed here — a new rule, not in the v0.0.56 scope:

- **Kanban column names** are now unique within their
  board. Create and rename had no duplicate check at all
  (card names are deliberately NOT checked — cards are
  content, not labels — and that stays). The add-column
  form and the column edit modal carry `data-dup-titles`,
  and `create_column` / `update_column` refuse a duplicate
  server-side (new message
  `kanban.err_column_duplicate`: "A column called “{title}”
  already exists on this board — pick a different name.").

Fixed here — the path was unreachable, so the check on it
could never run:

- **User clone** (Edit user → Clone) never opened at all.
  Two bugs stacked on one button. First, the app's
  `htmx:afterRequest` handler closed the modal on ANY
  successful htmx request from inside `#modal` — and the
  Clone button is an hx-get BUTTON inside the modal, so its
  request to load the clone form counted as a "save" and the
  modal closed (with a "Saved ✓" toast for a save that never
  happened). The handler now closes the modal only for a
  FORM submission (`d.elt.tagName === "FORM"`); the tree
  rename modal's Delete button is also a button, but its
  handler answers HX-Redirect, so the page navigates and
  the modal closes that way regardless. Second, even with
  the modal staying open, the clone form REPLACED
  `#modal-body` instead of landing inside it: the button
  sits inside the edit form, whose `hx-swap="outerHTML"`
  it inherited (htmx attributes inherit from ancestors),
  so the swap replaced the target div itself — the dialog
  stayed open with no `#modal-body` at all. The button now
  carries `hx-swap="innerHTML"` explicitly. The kanban
  board rename button was checked for the same trap and is
  safe: it is a sibling of its form, not inside it.
  With both fixed, Edit user → Clone opens the clone form,
  the username field carries the live list, and a duplicate
  username goes red and blocks.

Verified in the sandbox browser
(`frontend/tests/v057-items.test.mjs`, 51 checks): clone →
duplicate name → red + exactly one message + blocked
submit; clone → unique name → saves; the direct-POST
backstops (tree clone 303 to `?error=`, Kanban column 400);
the node-clone and user-clone live checks; cloning a post
twice names the copies "(copy)" then "(copy 2)".

## 2. Remove the Trees row from the Message Board page

v0.0.56 added "Trees: + New Tree / + New Top Level
Bookmarks / + New Top Level Administrative / + New Top
Level Bookmarks2" to the Message Board page by mistake —
Lock's correction, and he is right: those controls belong
in Manage. The whole `.board-trees` block is deleted from
`render_panel` in `backend/src/apps/board/mod.rs`. That
render path is shared, so the row is gone from the board
page AND from the home page's board panel — the home page
never had a Trees row of its own, it was the same block.
The controls stay in Manage exactly as they were
(Manage > Pages / Manage > Trees tree-switch: +New Tree,
per-tree +New Top Level buttons, the modals with the
discard warning) — nothing there was touched for this item.

Verified in the sandbox browser: /board and / show no
Trees row and no +New Tree / +New Top Level buttons;
Manage still has them and they still work (a tree created
from Manage, a top-level button opening the right modal —
covered by the updated `v056-trees-manage.test.mjs`).

## 3. Manage > Trees > "tree-switch": one button group

The Rename tree, Clone tree and Delete tree controls sat
scattered down the section — rename and clone as full-width
inline forms under + New Tree, delete as a hover flyout —
while + New Tree was a small button at the top. They are
now four `btn small` buttons in one `.tree-admin` flex row
in the same place + New Tree always was: **+ New Tree |
Rename tree | Clone tree | Delete tree** (Delete only on
clone trees — built-ins have no Delete button, as before).
The inline rename/clone forms are deleted, the
`.tree-delete-flyout` / `.tree-delete-menu` CSS is deleted,
and the `.board-trees` CSS went with §2.

Behaviour is unchanged, only the placement:

- **Rename** opens the SAME rename modal the navbar pencil
  opens (`GET /admin/trees/{id}/rename`, no `?from=nav`,
  so the POST returns to Manage) — with the §1 live
  duplicate check in its name field. The modal saves
  directly; the floating bar is not raised for it (the
  v0.0.56 item-10 "rename raises the bar" behaviour is
  superseded: a modal that saves on its own button does not
  need the bar).
- **Clone** opens the SAME clone modal (`GET
  /admin/trees/{id}/clone`) with the §1 check.
- **Delete** is a direct danger button with the same
  `hx-on--confirm` ask as before ("Delete tree? … are you
  sure you wanna delete") and the same Undo toast. The
  modals' own dirty guard still asks "Close without saving?"
  on an outside click with unsaved text, like every modal.

Verified in the sandbox browser: the three buttons sit
with + New Tree in one row — measured at 1440px, same top
(within 2px) and same height (within 2px) — no inline
forms, no flyout; rename, clone and delete each work end
to end; no Delete button on a built-in tree.

## 4. Duplicate message not clearing / duplicating — exactly one message

Lock's report: in some modals and in the new-widget form,
typing a duplicate name showed the red "That name is
already used — pick a different one." message, but changing
the name manually did not clear it, or it appeared
multiple times. Reproduced in the sandbox browser first
(baseline v0.0.56, widget form): typing a duplicate showed
1 message, more keystrokes made 2, editing to a unique
name left 2 VISIBLE messages, typing a duplicate again
made 3.

The mechanism is in `dupCheckInput` in
`frontend/src/app.ts`. The function creates the message
element under the input's LABEL's parent, but searches for
an existing one under the input's own parent
(`input.parentElement`). On a label-wrapped input those
are two different elements, so the lookup never found the
message it had just created — every keystroke appended a
fresh one, and the clear path removed a message that was
never there. The v0.0.56 fix for the dirty-tracker
interaction (manage.ts wiping the message) still holds;
this was a different, older bug in the lookup itself.

The fix rewrites the lookup by ADJACENCY instead of by
parent: the message is the `p.error[data-form-error]` in
the input's scope if one exists (the RemoteShell path —
see below), else the `p.error.dup-error` immediately after
the input's closest label (or the input itself), and it is
created with `insertAdjacentElement("afterend")` on the
label/input. Exactly one message element per input: it
appears when the name is a duplicate, and it is hidden the
moment the name becomes unique (or the field is cleared).

The same one-message contract holds on the second path,
which never had the bug but is now covered by the same
cycle: the shared `p.error[data-form-error]` element
(RemoteShell labels, and anywhere else that element is
used) is shown/hidden, never re-created.

Verified per area in the sandbox browser, with the same
cycle each time — duplicate → one red message; edit to a
unique name → message gone; duplicate again → exactly one
message, never two: widget form, board composer, tree
clone modal, tree rename modal, node clone modal, Kanban
column create + rename, RemoteShell label, user clone
form. (`frontend/tests/v057-items.test.mjs`, the
`dupCycle` helper.)

## 5. Manage page: the theme asks first, saves through the floating bar — and the full re-audit

Lock re-tested the v0.0.56 floating-bar fix: text fields
behave now, but switching the Theme dropdown to Forest
applied IMMEDIATELY with no prompt and no save step.
Reproduced in the sandbox browser first (baseline
v0.0.56): picking Forest set `data-theme=forest` at once,
no confirm modal, the floating bar still hidden — and the
change persisted after reload.

The theme picker is now a dirty-tracked Manage field, and
the flow is:

1. Picking a theme asks the shared confirm modal first:
   "Change theme?" / "Are you sure you want to change the
   theme to “{theme}”? It applies when you save."
2. **Cancel** restores the picker to the old value and
   nothing changes.
3. **Confirm** marks the form dirty — the floating Save
   bar appears — but the theme is STILL NOT applied: the
   page keeps the old theme, and a reload before saving
   keeps the old theme too.
4. **Save** in the floating bar posts the browser half
   (`POST /prefs/theme`, the form's own action) and then,
   for admins, the site-default half (`POST /admin/theme`,
   with the Undo toast) — and reloads, so the new theme
   applies. Editors get the browser half only. Revert
   resets the picker to the saved value, like every other
   dirty-tracked field.

The decision Lock asked for: the theme saves through the
floating Save bar, like the rest of the page — no separate
per-form save button. Two edge cases are handled: scrolling
the mouse wheel over the picker goes through the same
confirm, and a second change while a confirm is pending
parks the picker back instead of stacking modals.

History still names the change: a theme save writes
"Changed the default theme to “forest” in the site
settings." (the v0.0.56 minidiff wording — `describe.rs`
`describe_site` + `desc.site_label_default_theme` — was
already right for themes; the fix is that the change now
goes through the bar, so the sentence is actually written
by a save instead of by an immediate apply). A rename +
checkbox change still writes its sentences too ("Renamed
tree “Bookmarks” to “V57 Renamed”.", "Set the tree
“Bookmarks” to expand by default in the left navbar.").

### The full re-audit

Every section and control on the Manage page, checked
against the same rule: a change must (a) show the floating
Save/Revert bar and not apply before saving, or (b) if it
legitimately applies immediately, have a confirm modal
first. Lock believed the theme might be the only offender.
It almost was — the audit found exactly one more.

| Section / control | Verdict |
|---|---|
| Site settings — text fields, toggles (incl. the AD master and the cleaner), selects | Dirty-tracked form (`data-manage-dirty`); bar appears, nothing applies before Save. |
| Theme picker | **Fixed this round (§5 above): confirm modal, then the floating bar.** |
| Pages & sections — app toggles, visibility, order | Dirty-tracked form; bar appears, nothing applies before Save. |
| Trees — expand-by-default checkboxes | Dirty-tracked form; bar appears (v0.0.56 §10); history names the change. |
| Trees — rename / clone (now the §3 button group) | Modal saves with their own Save buttons; §1 live check inside. No bar — a modal that saves on its own button does not need one. |
| Trees — Delete tree | Confirm modal first ("Delete tree?"), Undo toast after. |
| Trees — Filter items | Typing only; Enter does the search. No mutation. |
| Trees — node add / edit / delete / clone | Modal saves (Save button) or confirm-first deletes (Undo toast). |
| Tags — tag editor modal | Staged in the dialog; nothing applies until its own Save. |
| Users — add / edit / clone / delete | Modal saves (Save button); delete asks first (Undo toast). |
| Shortcuts — edit rows, add row | Dirty-tracked forms; bar appears. |
| Shortcuts — Delete button | **Fixed this round: it deleted immediately with no confirm, unlike every other Manage delete. It now asks the shared confirm modal ("Delete the shortcut “{key}”? You can undo it from the toast afterwards.") and the Undo toast already existed.** |
| History & Backups — backup now / restore / delete backup | Explicit buttons; restore and delete ask first (delete has the Undo toast). |
| Reset — reseed / erase / empty | Its own confirm modal first (`form[data-ask-reset-*]`). |
| Navbar-position radios | **The ONE control that still applies immediately with no confirm — deliberate.** A live-layout preview (v0.0.3 §8a / v0.0.6 design): picking a card moves the navbar at once, and picking the other card puts it straight back. Tracking them would offer a Revert that lies — app.ts saves them the moment one is picked, so they are already server state — and resetting them would desync the page from the server. |

Verified in the sandbox browser: switch theme → confirm
modal appears → cancel leaves the old theme → confirm +
Save applies it; reload keeps it; history names the theme
change; shortcut Delete asks first and cancel keeps the
shortcut.

## Schema v32 → v32 (no change)

No new stored field was needed anywhere: the theme
confirmation is a flow, not a value; the duplicate checks
read lists that already exist; the button group is
placement; the message fix is a lookup. Schema stays v32,
the migrator is untouched, and backups restore exactly as
before.

## Verification

- Cargo: 323 passed (62 lib + 247 bin + 7 migrator bin + 7
  migrator-compat), 0 failed, zero warnings. The one
  model.rs test change is new assertions inside the
  existing `unique_copy_titles` test, not new tests — the
  count is the same as v0.0.56.
- Frontend: `npm run build` clean, `tsc --noEmit` clean.
- Node harnesses: 197 files, **184 passed, 13 failed**.
  The first full run was 178 / 19: six harnesses failed
  for the first time because of this round's own changes,
  and were fixed as part of it (the product behaviour is
  intended; the fixtures were written against the old
  behaviour) — board-drag-browser (its "clones landed"
  check counted titles containing "(copy)", which the old
  buggy double-"(copy)" naming satisfied and the fixed
  "(copy)" / "(copy 2)" naming does not), cleaner-
  recursive-fetch (its Excel check pins the app version
  "0.0.56"), manage-flash and manage-save (their §6 theme
  checks assumed the old immediate POST on change, and
  the fake picker has no `.options` list — see §5), undo-
  sweep (the shortcut delete now asks first), v044-fixes-
  browser (its Fix4 duplicate checks expected the server
  error toast; the submit is now blocked client-side).
  After those fixes the re-run is 184 / 13, and the 13
  residual failures are all in the v0.0.56 baseline's
  failure set: favicon 404, the bike asset
  (download-assets), cleaner-login-redirect,
  history-live-browser, kanban-undo-browser,
  nav-reveal-browser, restore-browser,
  search-pill-browser, us-spelling-guard (old
  CHANGELOG-v0.0.54.md's UK spellings — this changelog
  is clean), buttonboard-stale, v052-iframe-open,
  v053-tag-review-confirm, and v049-restore-video-browser.
  The updated v0.0.56 harnesses (`tree-rename-clone`,
  `v056-dup-checks`, `v056-new-badge-manage`,
  `v056-trees-manage`, `autofocus-sweep`) pass with their
  §2/§3/§10 flows rewritten for the removed board row, the
  modal rename/clone, and the button group.
- Playwright: **59 passed, 23 failed, 5 did not run** —
  the same 59/23/5 as v0.0.56, the same 23 failures by
  category (5 ButtonBoard folder-seeding, 11 cleaner
  fixture-restore, 3 hidden-app, 1 Manage "saved" toast,
  1 search scope, 2 login-modal/¥).
- New harness `frontend/tests/v057-items.test.mjs`: 51
  checks, all pass — the per-item, per-area cycles in §1–§5
  above, each reproduced on the baseline first and
  re-verified after the fix.
- Smoke (from the extracted zip, built from scratch):
  `/` 200, `/board` 200, `/widgets` 200, `/kanban` 200,
  `/help` 200, `/copypasta` 200, `/buttonboard` 200,
  `/api/search-index` 200 — all anonymous. `/links` and
  `/admin/tree` are 303 anonymous (login required, as
  designed) and 200 logged in as admin. An anonymous
  cleaner visit still 303s to `/?denied=dns-dhcp-cleaner`
  and an unknown page 303s to `/` (spot-checked, not in
  the table above).
- Home size (fresh seed, from the extracted zip):
  **814,264 bytes logged in / 636,309 anonymous** (v0.0.56:
  634,914 anonymous — the +1,395 is the bigger inline
  i18n catalog, 2,525 keys vs 2,519, plus the slightly
  larger inlined app.js from the new confirm + dup-check
  code; the removed board Trees row shrinks the page, the
  catalog grows it more).

Not verified in a real browser — still only you can check:

- The theme confirm and the floating-bar Save felt by hand
  in your own Brave, at your sidebar width and zoom, and
  the Forest theme seen by eye.
- The + New Tree / Rename / Clone / Delete group seen by
  eye in Manage > Trees (the harness measured the geometry
  at 1440px: same row, same height).
- The duplicate message seen by eye while typing in the
  clone modal and the widget form.
- The standing unverified list from v0.0.56 carries over
  unchanged (live-AD cleaner steps incl. the 400-record
  ping, Excel in real Excel/LibreOffice, favicon in your
  real Brave profile, Firefox, JP Mac ¥ keyboard, the
  master-off POST /admin/ad save path, physical kanban
  drags, popup-blocker behaviour, physical `c`, editor at
  narrow widths, users-table staleness after
  delete-from-edit-modal — known, left alone).
