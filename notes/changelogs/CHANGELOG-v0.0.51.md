
# admindash4 v0.0.51 — kanban board stays put, every change describes itself, Tag Editor everywhere

Schema **v29 (unchanged)** — no migration step this release. The
scoped Tag Editor (item 5) works on the node tags that already
exist in the data; nothing about their stored shape changed, so
no schema bump was needed. Cargo: 306 passed, **zero warnings**
from `cargo build` and `cargo test`. Frontend: build +
`tsc --noEmit` clean; all frontend suites green (see
"Verification").

## 1. Kanban: cloning a card no longer teleports you to Main Board

Your repro: make board02, add card01, open it, Clone — the page
refreshed showing the **Main Board** while the board02 tab still
looked selected.

**Root cause.** The card modal's Clone button is handled by the
generic shell handler in `app.ts`, not by kanban's own code. The
clone itself was correct — the server cloned the card on board02
and even returned the correct board02 fragment — but the generic
handler threw that fragment away and re-fetched the board with a
bare `GET /kanban/board` (no `?board=`). A board-less request
means "the first board" (a documented pre-v0.0.37 contract), so
Main Board's fragment was swapped into the page. The board tabs
live *outside* that swapped fragment, so board02 kept its
highlight while Main Board's cards showed underneath — and from
then on, further edits silently acted on Main Board, because
the page reads the current board from the rendered fragment.

**Fix.** The generic refresh now carries the board you are
viewing: it reads the rendered board's `data-board-id` before
the swap and fetches `/kanban/board?board=<id>`. Highlight and
content now always come from the same board. The server default
(board-less = first board) is unchanged.

**Sibling bug found in the audit:** the card modal's **Delete**
button never carried `?board=` at all, so deleting a card from
the modal on any board except the first failed with
"Card not found" (400). It now carries the board, like Clone
always did. Every other card/board flow (edit-save, drag-move,
column ops, board create/rename/clone/delete, undo) already
carried the board correctly — the audit table is in the
delivery report.

**Subnav width.** The `kanban-board-actions` group now has
`flex: 1 1 auto`, so its tinted box stretches across the
toolbar row instead of hugging its buttons on the left. (The
`cp-nav-group` class it also carries contributes nothing on the
kanban page — CopyPasta's stylesheet is not loaded there;
CopyPasta only *looks* full-width because its two groups are
spread apart with `space-between`.)

## 2. History descriptions: the full sweep — no more undescribed rows

You pinned things and History showed "No description for this
backup (it was taken before descriptions existed)" with raw
JSON lines. Two separate problems were hiding there:

**Problem A — some backups were never stamped.** Every backup
is born with an empty description and a diff against the
*previous* backup; the mutation that caused it then stamps it
with the real description and a proper before/after diff. Three
paths never stamped: the three Manage resets' safety snapshots
and the DNS/DHCP Cleaner's before/after snapshots. An
unstamped snapshot taken after a pin showed exactly what you
saw — the pin lines plus `last_snapshot_at` /
`last_snapshot_stamp` bookkeeping lines. **Now every snapshot
is stamped at birth** ("System snapshot taken." as the floor),
and the reset/cleaner snapshots carry their own specific
sentences ("Safety snapshot taken before emptying the bookmark
trees", "Safety snapshot taken before the DNS/DHCP Cleaner
created reservations", …). The "taken before descriptions
existed" wording now appears only on genuinely legacy
(pre-v0.0.39) backups.

**Problem B — toggles described as "Edited".** Pinning a post
*did* get a description, but it said "Edited the post …", and
whole areas (node tags, icons, comments, secrets, reorders,
visibility slots, domain users, AD settings, per-user prefs…)
either collapsed into that generic "Edited" or into "Changed
the data…". The describer now names the actual change
everywhere. The full coverage table is at the end of this
changelog.

**Regression guard.** A new cargo test,
`every_mutation_kind_describes_in_en_and_ja`, enumerates ~90
before/after mutation cases (the v0.0.40 matrix plus
everything added since) and asserts each one produces a
non-empty, *specific* description in **both** English and
Japanese — the Japanese sentence must differ from the English
one, so an untranslated key fails the test. Adding a new
mutation kind means adding a case; a kind whose describer
returns nothing (or only the generic line) fails the build.

Also fixed along the way: the DNS/DHCP "Ran the cleaner"
sentence could never fire (it counted runs on the wrong JSON
level), and the site-settings describer looked for a `theme`
key that does not exist (the real field is `default_theme`),
so default-theme saves were never named.

## 3. ButtonBoard quick toggle: a disabled board means a true no-op

With the home Button Board disabled by the administrator,
clicking the sidebar toggle showed the "hidden by the
administrator" toast — but still flipped `aria-pressed` and
wrote `localStorage`, so the button looked toggled while
nothing had changed. The click now checks first: on the home
page with no Button Board section rendered (which is exactly
the admin-disabled case for that viewer), it toasts and
returns **before** touching `aria-pressed` or `localStorage`.
Off the home page the preference still flips as before (the
section only exists on the home page). When the board is
enabled again, the toggle works normally.

## 4. Modal maximize: double-click now truly fills the screen

Double-clicking the ButtonBoard folder modal's title expanded
it toward the top-left but never to the bottom-right. There
were three stacked causes:

1. **The maximize toggled twice in one double-click.** The
   ButtonBoard modal bound its own title double-click *and*
   the shared delegated handler also fired — maximize switched
   on and straight back off in the same event, so it never
   engaged at all. Dialogs managed by the shared drag
   machinery are now marked, and the delegated handlers skip
   them.
2. **Size caps beat the maximized class.** `#bb-modal`'s
   `max-width` (ID specificity), the help modal's cap,
   `.cp-modal`'s `max-height`, and leftover inline sizes from
   manual resizes all out-ranked `dialog.maximized`.
   Maximize now writes explicit geometry (inline styles beat
   every cap) and the class carries its own caps as a
   backstop.
3. **Zoom geometry.** Under the app's 90% CSS zoom, `96vw`
   renders at 86.4% of the visual width. Maximize now
   computes the target rect in visual pixels and converts
   through `toLayoutPx`, so the modal lands at 2% from the
   left, 96% wide, 4% from the top, 92% tall — on all four
   sides.

A second double-click restores the exact prior geometry
(including a size you had manually resized to). Starting a
drag on a maximized title no longer un-maximizes on
pointer-down — it waits for real movement (>4px), then
un-maximizes and re-anchors the drag, so the double-click's
second click can no longer land on the backdrop and close
the modal. This is all in the shared machinery, so every
modal with title-double-click maximize behaves the same
(the suite measures the ButtonBoard folder modal and the
kanban card modal).

## 5. The Tag Editor is everywhere now — scoped, shared, scrollable

One tag editor, three doors, explicit scope everywhere:

- **Tree pencil modals.** The edit modal for Bookmarks,
  Administrative, any cloned tree — and each My Bookmarks
  list — has a **Tag Editor** button at the bottom-left,
  beside Clone/Delete. It opens the editor scoped to that
  tree only ("Tags in “Bookmarks”").
- **Manage.** A new **Tags** section lists "All trees" plus
  one editor button per tree.
- **ButtonBoard page.** The head button is now explicitly
  **"Tags in all trees"**, and each tree's board section
  carries its own per-tree editor button.

**Backend.** One scoped operation (`GET /tags?scope=`,
`POST /tags/rename|delete|add`; scope = `all`,
`tree:<registry-id>`, or `my:<list-id>`) replaces the old
two-tree-only editor. Renaming rewrites the tag on every
node in scope in **one** store update (the old editor wrote
up to three times, minting up to three History rows), and
now reaches cloned trees too — the old editor never saw
them. Merge semantics are unchanged: renaming onto an
existing tag folds the two together, each node keeps the
target once. The site tag list follows the same rules as
before (the target is added; the source is dropped only
when no site node carries it any more); a My Bookmarks
scope never touches the site list.

**Tag rename is undoable now** (it was the named exception
in v0.0.40). Rename and delete stash the affected node ids
(plus the site-list state) before the change, so Undo
restores exactly the nodes that were rewritten — in a
merge, nodes that already carried the target keep it. The
undo goes through the standard toast + confirm modal, and
History reads e.g. "Renamed the tag #rust to #rustlang in
“Bookmarks” (2 item(s))" or "…across all trees (N
item(s))". The old `/buttonboard/tags*` endpoints still
work (they delegate to the scoped core with scope=all).

**Scrolling.** The modal is rebuilt as a bounded flex
column: title, intro and the add-row stay fixed, and the
tag list scrolls inside its own area (`overflow-y: auto`,
`min-height: 0`). With 120 tags at a 520px-tall viewport
the dialog fits the screen, the list scrolls, and the last
tag is reachable — measured in the suite. The editor's
inputs keep the one-tag autocomplete the old editor had.

**One shared-machinery fix this needed:** an undo toast
raised from inside a modal (rename a tag, click Undo) used
to render *under* the modal's backdrop — a modal dialog
makes everything outside it inert, so the Undo button could
not be clicked. `#toasts` now moves inside the topmost
open dialog while one is open (it is `position: fixed`, so
its corner spot is unchanged) and returns to `<body>` when
the dialog closes. Every modal-originated toast benefits.

## 6. Navbar drag: the blue landing line now always tells the truth

A leftover from v0.0.38, finally fixed (you approved adding
it to this release on the morning of 2026-12-07, after it
missed v0.0.50). Dragging a Bookmarks row to the very top
edge of Administrative always *committed* the drop
correctly — the node landed as the first Administrative
item — but the blue landing line could stay painted on the
last Bookmarks row while your pointer was already over the
first Administrative row. The indicator and the commit
disagreed, and only the confirm modal naming the right move
prevented confusion. The cause was a ~4px dead sliver
directly under a tree's header row where the browser
reported the drop target as the previous tree's last row,
and the line was painted from that reported target.

The drop row is now resolved **geometrically** from the
pointer position (`rowNear()`), the line is painted on both
`dragenter` and `dragover`, and stale lines are cleared
when the resolved row changes — so the blue line always
sits on the row the drop will actually use, including at
the very top edge of a tree. The drag suite now asserts
the line is on the target row for every move and carries a
dedicated sliver case (drop at the first Administrative
row's top edge: line on that row, node lands first).

## Verification

- Cargo: **306 passed, zero warnings** (`cargo build` +
  `cargo test`), including the new
  `every_mutation_kind_describes_in_en_and_ja` guard.
- Frontend: `npm run build` + `tsc --noEmit` clean.
- Frontend suites: all green (170 suites — the 165 from
  v0.0.50 plus five new v0.0.51 suites). Two older suites
  were updated for the shared Tag Editor's new selectors
  (`undo-sweep`, `tag-autocomplete`) with v0.0.51 comments;
  no assertion was weakened.
- New suites, all driving the real UI in headless Chromium:
  - `v051-kanban-clone-board` — your exact repro (board02 →
    card01 → Clone → rendered board == highlighted tab ==
    URL board, clone visible, no Main Board leak), modal
    delete, edit-save, add-column, a real-mouse card drag,
    toolbar width fill, narrow-width no-overflow. Reverting
    the fix makes it fail exactly as you reported.
  - `v051-history-descriptions` — real clicks pin/unpin/
    protect on a board post, a widget, and a CopyPasta
    item; History shows the seven specific sentences, zero
    "No description" rows, every backup manifest on disk
    described, and a reset's safety snapshot carries its
    sentence.
  - `v051-bb-toggle-disabled` — admin-disabled click leaves
    `aria-pressed` and `localStorage` untouched across two
    clicks; re-enabling in Manage restores normal toggling.
  - `v051-modal-maximize` — measures the maximized rect on
    all four sides (2%/96%/98% horizontally, 4%/92%/96%
    vertically), body fill, exact restore including a
    manually resized geometry, on the ButtonBoard folder
    modal and the kanban card modal.
  - `v051-tag-editor` — scoped rename from the tree pencil
    (other tree untouched, site list follows the rules),
    undo restores, History sentence, Manage all-trees
    rename reaching a clone, ButtonBoard per-section
    scoping, merge-once, and 120-tag scrolling at small
    height.
- The navbar-drag suite (`navbar-drag-browser`) now asserts
  the blue line is on the target row for every move, plus
  the dedicated dead-sliver case from §6.
- Everything visual is verified in headless Chromium only;
  your browser eye-checks (in TODO.md) are the final word,
  as always.

## The description sweep: every mutation kind → its sentence

Every sentence below exists in both English and Japanese in
the one catalog (`desc.*` keys), and the guard test asserts
both. `{…}` are interpolated values (titles, names, counts);
passwords are never printed.

### Bookmark trees & nodes (Bookmarks, Administrative, clones, My Bookmarks)

| Change | Description |
|---|---|
| Node added | Added “{title}” to {label}. |
| Node deleted | Deleted “{title}” from {label}. |
| Node renamed | Renamed “{old}” to “{new}” in {label}. |
| Node edited (URL, icon, comment, secret, visibility, …) | Edited “{title}” in {label}. |
| Dragged under a folder | Dragged “{title}” underneath “{parent}” in {label}. |
| Dragged to top level | Dragged “{title}” to the top level of {label}. |
| Moved above a sibling | Moved “{title}” above “{above}” in {label}. |
| Moved to bottom | Moved “{title}” to the bottom of its group in {label}. |
| Same-group reorder | Reordered items in {label}. |
| Tag added to one node | Added the tag #{tag} to “{title}” in {label}. |
| Tag removed from one node | Removed the tag #{tag} from “{title}” in {label}. |
| Tree created/cloned | Cloned or created the tree “{name}” ({n} item(s) in it). |
| Tree renamed | Renamed tree “{old}” to “{name}”. |
| Tree deleted | Deleted the tree “{name}” ({n} item(s) in it). |
| Tree made login-only / public | Made the tree “{name}” visible only to logged-in users. / …visible to everyone. |
| Trees reordered | Reordered the trees in the navigation. |
| My Bookmarks list created | Created the My Bookmarks list “{name}” for {user} ({n} item(s) in it). |
| My Bookmarks list renamed | Renamed {user}'s My Bookmarks list “{old}” to “{name}”. |
| My Bookmarks list deleted | Deleted the My Bookmarks list “{name}” of {user} ({n} item(s) in it). |

### Tags (item 5)

| Change | Description |
|---|---|
| Tag renamed in one tree | Renamed the tag #{from} to #{to} in {label} ({n} item(s)). |
| Tag renamed everywhere | Renamed the tag #{from} to #{to} across all trees ({n} item(s)). |
| Tag removed from items in one tree | Removed the tag #{tag} from {n} item(s) in {label}. |
| Tag removed from items everywhere | Removed the tag #{tag} from {n} item(s) across all trees. |
| Tag added to items | Added the tag #{tag} to {n} item(s) in {label}. |
| Site tag list add / remove | Added/Removed the tag #{tag} to/from the site tag list. |

### Message Board

| Change | Description |
|---|---|
| Post added / deleted / edited | Posted “{title}”. / Deleted the post “{title}”. / Edited the post “{title}”. |
| Pin / unpin | Pinned/Unpinned the post “{title}”. |
| Protect / unprotect | Protected the post “{title}” (only an admin can edit or delete it now). / Removed protection from the post “{title}”. |
| Tag added / removed | Added/Removed the tag #{tag} to/from the post “{title}”. |
| Reorder | Reordered the posts. |

### Widgets

| Change | Description |
|---|---|
| Widget added / deleted / edited | Added/Deleted/Edited the widget “{title}”. |
| Pin / unpin | Pinned/Unpinned the widget “{title}”. |
| Protect / unprotect | Protected the widget “{title}” (only an admin can change it now). / Removed protection from the widget “{title}”. |
| Enable / disable | Enabled/Disabled the widget “{title}”. |
| Login-only on / off | Made the widget “{title}” visible only to logged-in users. / …visible to everyone again. |
| Tag added / removed | Added/Removed the tag #{tag} to/from the widget “{title}”. |
| Reorder | Reordered the widgets. |

### CopyPasta

| Change | Description |
|---|---|
| Item added / deleted / edited | Added/Deleted/Edited the CopyPasta item “{title}”. |
| Favorite / unfavorite | Marked the CopyPasta item “{title}” as a favorite. / Removed … from favorites. |
| Protect / unprotect | Protected the CopyPasta item “{title}”. / Removed protection from … |

### Kanban

| Change | Description |
|---|---|
| Board created / cloned / renamed / deleted | Created/Cloned/Renamed/Deleted the kanban board … |
| Boards reordered | Reordered the kanban boards. |
| Column added / renamed / deleted | Added/Renamed/Deleted the column … on “{board}”. |
| Columns reordered | Reordered the columns on the kanban board “{board}”. |
| Card added / deleted / edited | Added/Deleted/Edited the card “{title}” … |
| Card dragged between columns | Dragged the card “{title}” from “{from}” to “{to}” on the kanban board “{board}”. |
| Cards reordered in a column | Reordered the cards in “{col}” on the kanban board “{board}”. |
| Card color changed | Changed the color of the card “{title}” on the kanban board “{board}”. |
| Card tag added / removed | Added/Removed the tag #{tag} to/from the card “{title}” … |

### RemoteShell

| Change | Description |
|---|---|
| Host added / deleted / edited | Added/Deleted/Edited the RemoteShell host “{title}”. |
| Host group added / deleted / edited | Added/Deleted/Edited the RemoteShell host group “{title}”. |
| Saved command added / deleted / edited | Saved/Deleted/Edited the RemoteShell command “{title}”. |
| Saved command moved | Moved the RemoteShell command “{title}” above “{above}”. / …to the bottom of the saved list. |
| Saved commands reordered | Reordered the RemoteShell saved commands. |
| Run timeout changed | Changed the RemoteShell run timeout from {from} to {to} seconds. |

### Users & domain users

| Change | Description |
|---|---|
| User added / deleted | Added/Deleted the user “{name}”. |
| User edited | Edited the user “{name}” (details or role changed). |
| Role changed | Changed the role of the user “{name}” from {from} to {to}. |
| Password changed | Changed the password of the user “{name}”. (never the password itself) |
| Domain user added / deleted / edited | Added/Deleted/Edited the domain user “{name}”. |
| Domain user disabled / enabled | Disabled/Enabled the domain user “{name}”. |

### Apps, site settings, preferences

| Change | Description |
|---|---|
| App visibility slots changed | Changed where “{name}” shows: home page (logged out): off, … |
| App renamed / added / removed | Renamed the app “{old}” to “{new}”. / Added/Removed the app “{name}”. |
| Apps reordered | Reordered the apps in Pages & sections. |
| Site setting changed (named) | Changed {items} in the site settings. — site title, default theme, navbar positions, search placeholder/scopes/matching, favicon, flyout delay, autosort, … each named with its new value |
| Home sections on/off/renamed | Turned the “{name}” home section on/off. / Renamed the home section … |
| Keyboard shortcuts changed | Changed the keyboard shortcuts. |
| Preferences created (first sign-in) | Created preferences for the user “{name}” (first sign-in). |
| Theme preference | Changed the theme preference of “{name}” to “{value}”. / Set “{name}” to follow the OS theme. |
| Panel order / board view | Changed the home panel order of “{name}”. / Changed the message-board view preferences of “{name}”. |

### AD & DNS/DHCP Cleaner

| Change | Description |
|---|---|
| AD tools on / off | Turned the Active Directory / DNS tools on/off. |
| Cleaner AD switch on / off | Turned the DNS/DHCP Cleaner AD switch on/off. |
| AD connection settings | Changed the Active Directory connection settings. |
| Cleaner on / off | Turned the DNS/DHCP Cleaner on/off. |
| Site added / removed / changed | Added/Removed/Changed the DNS/DHCP site “{name}”. |
| Active site changed | Made “{name}” the active DNS/DHCP site. |
| Cleaner ran | Ran the DNS/DHCP Cleaner (a new run was recorded). |

### Snapshots themselves

| Change | Description |
|---|---|
| Any system snapshot (floor) | System snapshot taken. |
| Before reset to defaults | Safety snapshot taken before resetting the site to the seeded defaults. |
| Before erasing examples | Safety snapshot taken before erasing the seeded example items. |
| Before emptying trees | Safety snapshot taken before emptying the bookmark trees. |
| Before Cleaner reservations | Safety snapshot taken before the DNS/DHCP Cleaner created reservations. |
| After a Cleaner run | Snapshot taken after the DNS/DHCP Cleaner run finished. |
| Manual backup (v0.0.50) | Manual backup created. |

The two generic fallbacks ("Changed the data (see the diff
below for details)." / "Changed the site settings.") remain
only as the last resort for a change shape no sentence
covers yet — the guard test's job is to make sure every
*known* mutation kind has a real sentence, so the fallback
should never be what a normal change shows.


