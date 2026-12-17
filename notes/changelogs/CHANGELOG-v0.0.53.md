
# admindash4 v0.0.53 — one menu under your mouse, a Tag Editor that asks first, a bigger frame

Schema **v30** — unchanged. No data shape changed in this
release: the work is menu behavior, page layout, and one
confirmation step. Your existing data file (and every old
backup) loads exactly as before.
Cargo: **311 passed, zero warnings**. Frontend: build +
`tsc --noEmit` clean; all frontend suites green (see
"Verification").

## 1. The menus are one hover unit now (the big one)

You told us your hand hurts from precisely threading the
mouse to keep submenus and the pencil/+/clone icons open.
Your photo showed why: hovering "Docs" opened its flyout,
and the icon cluster sat at the row's right edge, in the
path — three separate hover targets (row, icons, flyout),
each with its own close timer, and a slow diagonal move
between them could drop the menu mid-travel. In top mode
the same thing happened sideways: park the mouse on the
pencil strip and the dropdown underneath it closed
("if i hover over it for a while the dropdown menu
suddenly closes").

**Row, icons, and flyout are a single menu now.** In left
mode the pieces sit side by side — row, then the icon
cluster, then the flyout to the RIGHT of the cluster (no
more overlap) — and nested flyouts chain the same way. In
top mode the dropdown still drops below the pencil strip.

The rule that makes it feel different: **while your
pointer is anywhere inside the union of the pieces,
nothing closes.** The union includes the *corridors*
between the pieces — picture the bounding box spanning
the row and the flyout: anywhere inside that box counts
as "still in the menu", so a slow diagonal path from the
row to a flyout item, crossing the cluster and the gaps,
never leaves the menu. Hovering the cluster keeps the
flyout open; hovering the flyout keeps the cluster. The
menu closes only after the pointer has been outside the
whole union for a generous grace (at least 500 ms, and
never less than your Manage flyout-close setting), or
when you click elsewhere, press Esc, scroll, or resize.

Moving to a different row switches the menu to that row
after the same show delays as before (flyout 150 ms,
cluster 280 ms, top strip immediate), so sweeping the
mouse down the nav still strobes nothing. Keyboard focus
inside the menu holds it open even with the mouse gone,
and Esc now closes the deepest flyout *and* returns
focus to its row, so Tab travel resumes where you
entered the menu.

Everything hard-won underneath stayed: click-pinning,
the modal-launch pins and dialog shield (a delete's red
flash still plays inside the open panel), the
link-click pinning that keeps your folder open when you
come back from a new tab, drag arming and the blue
landing line, and the cluster's Tab order. What changed
is only *when* things close: one pointer-tracking
mechanism replaces the three separate mouseover/mouseout
timer systems (flyout, strip, cluster) that used to
fight each other.

## 2. Tag Editor: Save shows you the changes first

Staging edits in the Tag Editor and pressing Save used to
apply them on the spot. A tag rename rewrites every item
carrying that tag, so Save now opens a review first —
"Save tag changes?" — listing every staged change in
plain language before anything is written:

- renames with their item counts: `#docs → #guides (3 item(s))`,
  with a merge called out when the target already exists:
  `… — merges into the existing #guides`;
- deletes: `Delete #old (2 item(s))`;
- adds: `Add #newtag`;

and naming the scope ("These changes will be applied in
"Bookmarks":" / "…in all trees:"). **Cancel** returns to
the editor with your staging exactly as it was —
nothing applied. **Save** applies the set with the same
semantics as before: each change gets its own Undo toast
(with its are-you-sure confirm) and its History
sentence, and a partial failure still keeps the failed
changes staged for a retry. With nothing staged, Save
stays disabled, as before.

## 3. The iframe view uses the whole main area

The `/open/{id}` frame view you liked now fills the
space. A subnav bar sits on top of the main area — Back
// title + URL // Open in new tab — and below it the
iframe takes **every remaining pixel**: full width of
the main column (the old 95%/1600px cap is gone on this
page), full height to the bottom of the window, in both
nav modes. The page itself never scrolls; the framed
site scrolls inside the iframe. The "some sites refuse
to be framed" note is now the subnav's second line, so
it stays visible without stealing iframe height or
covering the framed site's own buttons.

One deliberate omission to veto if you disagree: **the
site footer is not shown in the frame view** — Back
returns you to the app, and the framed site gets the
footer's pixels too.

## 4. Widgets page: the filter moved into the top bar

Like the Message Board page, the Widgets page now keeps
its controls in the top bar: the "Filter Widgets" box
sits in the panel head next to the New widget buttons
(it used to be a separate row underneath), with the
description text after. It is the Message Board's own
header pattern — same markup and CSS classes — so the
two pages cannot drift apart again. The filter behaves
exactly as before (type to filter, Enter opens the
first match, Esc clears; your text is remembered), and
the home page's widgets panel stays filter-free. At
phone widths the controls wrap under the heading.

## 5. Node editor: hashtags moved above the icon picker

In the item editor (every entry point — nav pencil,
Manage, ButtonBoard, My Bookmarks), the "Hashtags"
section now sits **above** "Icon (optional)", so tags
are visible early instead of below the icon grid. Pure
reorder; both fields save exactly as before.

## Verification

Everything was verified in headless Chromium driving the
real UI (real form submits, real mouse paths), per the
project's testing skill:

- **Menus (item 1):** slow stepped mouse paths (12–16
  steps, ~90 ms pauses, menu state sampled mid-path):
  Docs row → cluster → pencil with the flyout open at
  every step; a diagonal row→flyout crossing to click
  "htmx docs"; nested Docs → Guides → Setup; parking on
  the cluster for 2 s and on the top-mode strip for 2 s
  with the menus still open; leaving the unit (open at
  ~200 ms, closed by ~1100 ms); keyboard Tab into the
  cluster, focus holding the menu with the mouse gone,
  Esc closing it and returning focus to the row. The
  flyout geometry is asserted (row → cluster → flyout,
  no overlap; nested flyouts chain right). The v0.0.52
  cluster suite, the drag suite, and the flyout/pin/
  flash/link-click suites were re-run; two jsdom
  harnesses were updated to the unit's close function
  (the grace is now `max(500, setting)`).
- **Tag Editor review (item 2):** staged rename + delete
  + add on tags with known counts — the review listed
  all three with correct counts and scope; server data
  was untouched while it was open; Cancel kept the
  staging intact; Confirm applied all three; the
  rename's Undo worked end to end; History carried the
  sentences; a rename onto an existing tag was called
  out as a merge. The v0.0.51/v0.0.52 tag suites and the
  undo sweep confirm the review in their Save flows.
- **Frame view (item 3):** measured in Chromium in both
  nav modes — iframe bottom within a few px of the
  viewport bottom, iframe width equal to the main area,
  subnav above it, no page scroll, footer absent, Back
  returns correctly; narrow-width (390px) subnav stays
  on-screen.
- **Widgets header (item 4):** the filter is inside the
  top control bar (DOM order + measured row band),
  filtering and Esc-clear work, the home panel has no
  filter, and at 360px nothing overflows.
- **Editor order (item 5):** hashtags precede the icon
  picker in DOM order and on screen, from the nav pencil
  and the Manage editor; a tag + icon pick round-trip
  through Save.

Full battery: cargo 311 passed with zero warnings;
all 181 frontend suites green. One suite fix is worth
naming: the pencil-align chevron check compared against
the row's border box, which the designed padding alone
exceeds — it failed identically on the delivered
v0.0.52 tree (verified by rebuilding that zip), so it
now asserts the designed content-edge flush instead.

As always: this is headless-Chromium verification. The
menu *feel* — slow real-mouse paths in your browser, at
your sidebar width and zoom — is the real test, and it
is the first item on the eye-check list in TODO.md.


