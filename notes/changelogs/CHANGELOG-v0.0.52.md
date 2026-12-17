
# admindash4 v0.0.52 — framed links, a Tag Editor with a real Save button, left-nav hover cluster

Schema **v30** — one migration step, v29 → v30, for the new
`open_in_iframe` node field (item 6). A v29 data file (or an
old v29 backup restored later) loads with every URL item
simply not framed until you tick the new checkbox; the
migration also normalizes any hand-edited file so the flag
only ever survives as `true` on a URL item with a real URL.
Cargo: **311 passed, zero warnings**. Frontend: build +
`tsc --noEmit` clean; all frontend suites green (see
"Verification").

## 1. The visitor-visibility sentence: below the heading, and it now tells the whole truth

Every app page carries a sentence telling editors how the
app looks to visitors. Two things were wrong with it.

**Placement.** On Widgets (and the board and CopyPasta) the
sentence sat ABOVE the page heading, pushing the title down.
It now sits below the heading everywhere, in the spot
RemoteShell already used. The board's live refresh swaps
only the post list, so the sentence survives refreshes
without flickering.

**Accuracy.** The old sentence only mentioned the navbar
("Widgets are not shown in the navbar to visitors…"), but
visibility has been a 2×2 grid since v0.0.45 — Homepage and
Navbar, logged out and logged in. The sentence could
therefore be flatly wrong: an app hidden from the navbar
but shown on the homepage was described as if visitors
could not see it at all. One shared renderer now reads the
app's two logged-out slots and says exactly the state:

- homepage on, navbar off → "Widgets is shown on the
  homepage to visitors, but not in the navbar."
- homepage off, navbar on → "…shown in the navbar to
  visitors, but not on the homepage."
- both off → "…is not shown to visitors — only logged-in
  users see it."
- both on → no sentence (the long-standing convention: a
  fully public app needs no warning).

The "Change it from Pages & sections" pointer stays. All
wording goes through the catalog (en+ja). The small
"hidden from visitors" badges on individual widget cards
were deliberately left as they were: they describe navbar
reachability, which is what the card filter actually
gates on.

## 2. Tag Editor: the dead ✕, and a commit model you can see

Your report had two halves, and both were real.

**The dead ✕ — root cause.** The Tag Editor is its own
dialog (`#tag-editor`) that opens ON TOP of other dialogs
(the tree-pencil editor, Manage). Its ✕ button carried
`data-action="close-modal"`. That action means "close
`#modal`" — the tree editor dialog BEHIND the Tag Editor.
So from Manage (where `#modal` was not open) the ✕ did
nothing at all, and from a tree pencil it closed the
pencil modal behind the editor while the editor itself
stayed open — which is why clicking outside afterwards
"finally" closed things. Nothing was covering the ✕; the
v0.0.51 toast-hosting change was probed live and is
innocent (the toast host is 0×0 with pointer-events off,
and the ✕ is the hit target at its own center). The ✕ now
uses `close-dialog` — "close the dialog this button is
in" — like every other ✕ in the app.

**The audit you asked for.** Every emitter of
`data-action="close-modal"` vs `close-dialog` was checked
across the frontend and the server-rendered markup. All
remaining `close-modal` emitters are Cancel buttons inside
forms that load into `#modal` (node editor, clone, move,
tree rename/clone, visibility, user form, My Bookmarks
list rename/clone) — for those, `#modal` IS the dialog
they sit in, so they were correct. The Tag Editor ✕ was
the only wrong-target emitter. As a belt to that audit's
braces, the `close-modal` handler now resolves the
closest dialog first and only falls back to `#modal`, so
this action can never again close a dialog behind the
button's own. The new suite clicks the real ✕ with a real
mouse (the v0.0.51 suite closed the editor
programmatically, which is how this slipped through).

**The commit model.** The old editor applied renames as
you typed (on blur), yet leaving asked "discard without
saving?" — with no Save button anywhere, that question
made no sense. The editor now STAGES changes, the way a
form should:

- Type a new tag name: the row shows it as staged (retype
  the original name and it un-stages).
- Delete: the row strikes through with a "Keep" button to
  un-stage — nothing is deleted yet, so there is no
  pre-delete confirm anymore; staging IS the safety.
- Add: the new tag appears as a staged "New" row with a
  Remove button.
- The footer counts what is staged ("3 change(s) staged")
  and carries **Save** and **Cancel**. Nothing touches the
  server until Save.
- Save applies the staged changes in order (renames, then
  deletes, then adds) through the same scoped endpoints
  as v0.0.51 — so every applied change still gets its own
  Undo toast (with the are-you-sure confirm) and its own
  plain-language History sentence. If one change fails
  mid-Save, the editor stays open with the failed changes
  still staged on fresh rows, ready to retry.
- Cancel, the ✕, a backdrop click and Esc all behave the
  same: with staged changes they ask "Close without
  saving?" (Discard / Keep editing); with none, they
  close silently. An emptied or whitespace-only name
  blocks Save, outlines the field, and the footer explains
  that a tag name is needed.

Scopes, counts, merge semantics (renaming onto an
existing tag merges), the rebuilt scrolling list, and
clickable Undo toasts inside the open editor are all
unchanged from v0.0.51.

## 3. Left-nav hover actions: a vertical cluster outside the row

Top mode's `topnav-actions` strip — hover, wait a beat,
actions appear where your mouse can reach them — is the
behavior you asked to bring to the left nav. The left
nav's pencil/+ /clone (and the webapp eye, tree-head
actions, flyout rows, My Bookmarks pin/pencil/+ /clone)
used to paint ON TOP of the row, over its label.

Now, hovering a row for a short beat (280 ms — sweeping
the mouse down the nav flashes nothing) opens a vertical
cluster of the row's actions hanging just OUTSIDE the
row's right edge, vertically centered on the row. It
never covers the label, not even a truncated one, and
never covers the chevron. Moving from the row onto the
cluster keeps it open (250 ms grace, same mechanism as
the topnav strip), and it flips to the row's left only
if the viewport edge leaves no room on the right. The
cluster takes zero layout space: rows do not resize, the
sidebar does not shift, no extra scrollbar appears. It
is positioned fixed at the body level, so flyouts and
the narrow sidebar (checked at 220 px and at a squeezed
width) behave the same.

Drag interplay is preserved: mousedown on the row body
closes the cluster and arms the drag exactly as before
(the v0.0.38 lesson — the row surface arms, the buttons
do not), and the cluster never reopens mid-drag. One
subtlety the suite caught: when the mouse travels from a
folder row into its flyout, it crosses the folder's
cluster, which overlaps the flyout child's left edge —
the parent's close timer used to cancel the child's
pending open. The grace-close no longer cancels a
different row's pending show.

Keyboard: Tabbing to a row opens its cluster immediately
(keyboard focus only — a mousedown that arms a drag must
not reopen what it just closed), and Tab then walks
row → cluster buttons → next row, Shift+Tab backwards.
Because the cluster lives at the end of the body for
positioning, that Tab path is wired explicitly.

One visible change to judge: the My Bookmarks **pin**
button is now hover-revealed inside the cluster like its
siblings. It previously had no styling at all and sat on
the row permanently as a plain browser button. If you
want the pin back on the row, say so — it is a small
change.

Everything else about left mode — layout, flyouts, pins,
the collapse rail — is untouched, and top mode's strip
is byte-for-byte the v0.0.51 behavior.

## 4. Searchbox: \ and ¥ toggle login at any point while typing

Since v0.0.15, `\` or `¥` in the searchbox toggled the
login modal only as the field's first character. Your
design: in the SEARCHBOX, the toggle fires at any point
while typing. It does now, in every searchbox instance
(sidebar, topbar, homepage): pressing `\` or `¥` mid-query
opens or closes the login modal and the character never
enters the query ("prox" stays "prox"). JIS layouts are
handled by key AND by physical code (`Backslash` /
`IntlYen`), Shift+\ still types `|`, and IME composition
never triggers the toggle (`isComposing` / keyCode 229
guard). Every OTHER text field keeps the old caret-0
rule untouched, so typing `C:\temp` in a path field
still works exactly as before.

## 5. Search: coming back to the tab refocuses the searchbox, query selected

Your flow: search, ArrowDown + Enter (or click a result)
— the result opens in a new tab; you come back to the
admindash4 tab and the searchbox should be focused with
the query fully selected, ready to overtype. Both
activation paths now arm a one-shot "refocus on return":
when the window regains focus (or the tab becomes visible
again, or a bfcache restore lands), the searchbox takes
focus, the results reopen, and the query is selected
0..length. It fires only when it should: within ten
minutes of the activation, only if the query is
non-empty, the results were not user-closed, no dialog
is open, and focus is free (on the body, the box, or the
clicked result) — so an ordinary window refocus never
steals focus from another field you clicked into. A
same-tab activation disarms it (that return belongs to
the existing bfcache restore). The suite repros the
mouse path exactly as you described it — click result →
new tab → return → focused + selected — plus the
keyboard and middle-click paths and the no-steal
control.

## 6. "Open in iframe" for URL items — schema v30

URL items gain an **"Open in iframe"** checkbox in the
node editor (shown only for Type: URL; switching to
Folder hides and disables it, and a folder can never
carry the flag — the server invariant clears it, and the
v29 → v30 migration normalizes hand-edited files the
same way). My Bookmarks items get the same checkbox in
their editor.

A framed item's row shows a small muted monitor badge
(navbar in both modes, flyouts, ButtonBoard tiles and
folder modal, Links, search results, Manage list chip),
and clicking it navigates the MAIN area to a frame view
at `/open/{node-id}` — addressed by node id, never by a
`?url=` parameter, so it cannot be used as an open
redirector. The navbar stays in place: in left mode the
frame fills the area right of the sidebar, in top mode
the area below the topbar (measured in the suite: frame
width > 90% of the main area, bottom gap < 90 px). The
frame view shows the item's title and its real URL, a
Back button, and an "Open in new tab" button. Access
mirrors navbar visibility: a framed Administrative item
(or another user's My Bookmarks item) 404s for anyone
who could not see it in the nav — the same 404 page as
any protected route, no existence leak. Middle-click /
Ctrl-click still opens the frame view in a new tab.
Unticked items behave exactly as before (new tab).

**Framing refusal.** Some sites send `X-Frame-Options` or
a CSP `frame-ancestors` rule and refuse to be embedded;
the frame area then stays blank. A page cannot detect
that refusal cross-origin (the browser deliberately does
not tell it), so the frame view always shows a quiet
note under the frame: "If this area stays blank, the
site refuses to be shown inside another page — use "Open
in new tab" above." (en+ja). The button is the graceful
path; sites that allow framing (your own pages, many
admin UIs) just work.

**History/Undo.** Toggling the checkbox is an ordinary
node edit: the Undo toast confirms like every other
edit, and History names it — "Set "X" to open in an
iframe in Bookmarks." / "Set "X" to open in a new tab in
Bookmarks." (en+ja; the v0.0.51 describe-guard test
covers the new sentences). Clones (row clone, tree
clone, drag-clone) copy the flag with the node.

**The field audit.** A new standing cargo test,
`node_field_matrix_survives_backup_restore_and_zip`,
builds a node with EVERY field populated (kind, title,
url, icon, custom icon, secret, comment, tags,
new_window, open_in_iframe, children, even an unknown
extra key from a hand edit) in a site tree and in My
Bookmarks, then proves byte-identical survival through
snapshot → restore-folder AND ZIP download → restore,
plus a struct round-trip identity check. If a future
field is ever added to the node model but dropped by a
backup path, this test fails the build.

## Verification

- Cargo: 311 passed (57 + 240 + 7 + 7), **zero warnings**
  from `cargo build` and `cargo test`.
- Frontend: build + `tsc --noEmit` clean; icon check
  clean.
- Six new suites, all real-UI in headless Chromium:
  `v052-visibility-banner` (50 checks — all four
  logged-out combinations on Widgets + RemoteShell, text
  and below-heading geometry, plus spot checks on the
  other four pages), `v052-tag-editor-save` (66 checks —
  real ✕ clicks from two doors, staging, discard prompt,
  partial-failure retry), `v052-sidenav-actions` (31
  checks — geometry, traverse, sweep, keyboard, drag,
  narrow sidebar), `v052-search-backslash` (25 checks),
  `v052-search-return` (20 checks — keyboard, mouse,
  middle-click, controls), `v052-iframe-open` (57 checks
  — create via left + / Manage / top flyout, ButtonBoard
  enable, clicks from every surface, clone, History
  sentences, access control, search, middle-click).
- The full frontend battery (176 suites) is green,
  including the full restore matrix: 166 suites passed
  on the first pass; the eight left-mode suites that
  clicked hover-revealed row buttons the old way were
  made cluster-aware (hover → wait for that row's
  cluster → click its center; the pencil-align suite's
  left-mode assertions were re-derived to the cluster
  geometry above) and re-ran green solo, as did two
  suites whose navigation aborted mid-battery. No
  assertion was weakened; the cluster-aware suites now
  assert the new geometry at the same tolerances.
- All visual siting is headless-Chromium-verified only;
  Figa's browser eye-check (TODO.md) is the deciding
  evidence, as always.


