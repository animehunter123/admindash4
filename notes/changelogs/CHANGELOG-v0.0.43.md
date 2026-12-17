
# admindash4 v0.0.43 — the topbar gets its space back, Open all moves in with Toggle navbar

A small, surgical release: two navbar items, nothing else.
No schema change (still v26), no data changes. Built on the
delivered v0.0.42 tree.

## 1. Top navbar mode: hover buttons are an overlay now, not layout

Figa's report on v0.0.42: left navbar mode is PERFECT, but the
TOP navbar looks horrible after logging in — the bar is
"expanded so that it can show hover icons", triggers spread
apart with dead space, and a horizontal scrollbar sits in the
bar at rest.

He was right, and the mechanism is worth understanding (it is
the interesting study material in this release):

- v0.0.42 stopped the *hover* scrollbar by revealing the row
  buttons (pencil / clone / +) with `visibility` instead of
  `display`. That means the buttons keep their layout box at
  all times — in the topbar, every tree trigger permanently
  reserved ~84px (3 × ~28px) of invisible buttons.
- `checkTopNavFit` therefore measured the bar WITH that dead
  space, and escalated its staged fit (narrow search → collapse
  user chip → icon-only labels) far earlier than the real
  content required. Measured on the seed data, logged in:
  before this release, at 1920px the bar ended in ALL THREE
  fit stages (labels off, chip collapsed, search narrowed)
  with triggers 139px wide; at 1366px the same.

The fix splits the two modes — deliberately, and only in CSS:

- **Top mode** (`body.nav-top` selectors only): the buttons
  take ZERO layout space. The row is `position: relative` and
  the buttons are `position: absolute`, floated at the row's
  right edge, vertically centered, in DOM order (pencil, clone,
  plus) stepping left from the chevron in ~28px strides, with
  a solid surface background + halo so they read as one clean
  cluster over whatever they cover (they may cover the
  chevron — that is normal for overlay actions). A trigger's
  resting width is now exactly icon + label + chevron. Flyout
  rows in top mode get the same overlay; leaf rows (no
  chevron) use a stride set that hugs the right edge. The
  reveal is still `visibility` (never `display`), so keyboard
  focus-within reveals them exactly as before.
- **Left mode**: byte-for-byte the v0.0.42 rules. The sidebar
  and its flyouts keep the visibility reveal with the layout
  box — in a fixed-width sidebar that reads perfectly, and
  Figa's instruction was explicit: do not touch it. (In left
  mode the topbar rides in an inert `<template>`, so the
  `body.nav-top` rules cannot fire there anyway; the split is
  belt and braces.)
- **One designed exception inside top mode**: the fit-icons
  stage. When the staged fit hides the trigger LABELS, a
  trigger is ~55px wide — narrower than the 108px overlay
  cluster, which then sprawls left over the neighboring
  trigger and intercepts ITS clicks and drag targets (the
  `nav-reorder-browser` suite caught exactly this: dragover
  events over the Bookmarks trigger were landing on the
  Administrative trigger's sprawled pencil buttons, so the
  insertion line never appeared). So in that stage alone
  (`body.topnav-fit-icons`), the TRIGGER buttons fall back
  to the v0.0.42 in-flow visibility reveal; flyout rows
  (260px wide) keep the overlay in every stage. The overlay
  resumes the moment a wider stage restores the labels.

Measured after (seed data, logged in as admin, headless
Chromium, mouse parked):

| width | before (v0.0.42) | after (v0.0.43) |
|---|---|---|
| 1920 rest | fit stages: search+chip+icons; triggers 139px; topnav 530px | fit stage: search only; triggers 144/166px WITH labels; topnav 1139px, scrollWidth == clientWidth |
| 1920 hover | no growth (but bloated at rest) | scrollWidth identical, neighbors move 0px |
| 1366 rest | fit stages: search+chip+icons; triggers 139px; topnav 530px | fit stages: search+chip+icons (the seed app set genuinely doesn't fit labeled at 1366 — the designed staged fit, unchanged); triggers 139px (icon stage, in-flow reveal per the exception above); topnav 530px, scrollWidth == clientWidth, no overflow |
| 1366 hover | no growth | scrollWidth identical (530), neighbors move 0px |

The hover chain geometry is unchanged where it matters: on
hover the pencil → clone → plus → chevron chain still sits
with 2–4px gaps and the chevron flush at the row's right edge
(`navbar-pencil-align` passes untouched).

Suite: `nav-hover-scrollbars` now runs its TOP section at
1920/1366 with the stricter contract — no topnav overflow AT
REST, neighbor boxes identical before/during every hover,
flyout buttons asserted overlay — and the trigger-width
check is stage-aware: overlay contract (resting width ==
menu-button + chevron, buttons `position: absolute`) while
labels show, in-flow contract (buttons `static`, reserving
their ~86px) in the fit-icons stage. Its LEFT section is the
v0.0.42 contract, unchanged. The old "below ~1200px the
topbar scrolls internally at rest" trade-off note is GONE:
it was a property of the visibility fix, not of the bar.
`nav-reorder-browser` passes again in top mode too — the
fit-icons fallback restored its drag targets exactly.

## 2. Open all / Close all shares the Toggle navbar row

v0.0.42 put Open all on its own full row under Toggle navbar
— a wasted line. Now, in the expanded left sidebar:

- One flex row: **[Open all] [Toggle navbar →]** — Open all
  on the LEFT of the toggle, same 36px height, same row
  styling, vertically aligned with the sidebar's rhythm. The
  sidebar head is back to two rows (brand + collapse, then
  this pair); measured head height 103px, and a suite check
  proves the pair's row is exactly as tall as the toggle row
  alone was (hiding the button changes the head height by
  0px).
- Room-aware: `.side-head` is a size container (its width
  comes from the sidebar grid column, never its contents).
  Below 250px of head content width — where the two labels
  stop fitting side by side — the Open all label hides and
  the button degrades to ICON ONLY, with slimmer padding so
  the Toggle navbar label (143px all-in, measured) still
  fits whole down to a ~200px sidebar; at the 180px resizer
  minimum the toggle label ellipsises (its words stay in the
  title/aria-label). Nothing wraps, nothing pushes the
  sidebar taller, at any width 180–440px (all measured).
- The icon is state-aware: chevrons point DOWN for "Open
  all" and UP for "Close all" (app.ts keeps an `.all-open`
  class in sync; the full words always remain in the
  label text, `title` and `aria-label`).
- Behavior is otherwise the v0.0.42 behavior, untouched:
  tree sections only, label follows manual toggles, hidden
  in the collapsed rail, absent in top mode, survives nav
  re-renders.

Suite: `nav-extras` gained a B3 section (same-row geometry,
no-added-head-height, narrow-sidebar icon-only + still
functional + `.all-open`, wide-sidebar label return).

## Verification

- cargo: **288 passed, 0 failed** (baseline held; no backend
  change beyond the version stamp and the expand-all icon).
- Frontend build + `tsc --noEmit` clean; **all 136 frontend
  suites pass**, including every left-mode suite UNCHANGED —
  geometry, drag, reveal, flyout, pencil-align — which is
  the regression net for "do not break the left navbar".
  Two loop-run notes: `navbar-refresh-align` failed once
  inside the long sequential loop on a puppeteer click race
  and passes isolated; `cleaner-recursive-fetch` needed its
  per-release version pin moved to 0.0.43 (the app was
  reporting the right version; schema pin stays 26).
- Real-browser (headless Chromium) proven: topbar rest/hover
  geometry at 1920/1366 logged in, flyout overlay, topnav
  tree drag-and-drop in both the labeled and fit-icons
  stages, the shared-row geometry at sidebar widths
  180/200/220/260/300/320/360/440, icon-only click-through
  behavior.
- NOT eye-verified (no real browser for localhost here):
  how the overlay cluster LOOKS over long tree names, the
  halo against the glass themes, and the icon-only button's
  affordance at the default 220px sidebar. Eye-check list in
  TODO.md, marked v0.0.43 — the topbar at 1920/1366 logged
  in is THE check.


