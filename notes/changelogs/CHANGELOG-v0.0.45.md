
# admindash4 v0.0.45

Six changes on top of v0.0.44, all from Figa's list. Schema v26 → v27
(the visibility split, Item 2). Cargo tests: 293 passed. Frontend:
build + `tsc --noEmit` clean; the full frontend suite set passes
(see the delivery report for the count). i18n catalog: 2,306 keys,
en + ja complete (the parity tests enforce it).

## Item 1 — Scale 90%, and the sidebar reaches the bottom

The built-in scale goes from 80% to **90%** (`html { zoom: 0.9 }`,
the `@supports` fallback font-size follows, and the `UI_ZOOM` probe
in app.ts measures the real factor — it reads 0.9, so every flyout /
strip / modal-drag conversion follows automatically).

The bug in the photo: at 80% the left sidebar stopped short of the
viewport bottom, with page background showing below it. Measured in
Chromium: the sidebar is a card inset 16px from the viewport edges,
sized with `height: 100dvh` — and under CSS zoom, `dvh` resolves to
the *visual* number but is then treated as *layout* px, so the card
came out short by exactly the zoom fraction (a 212.8px gap at 0.8 on
a 1000px viewport). The fix is structural, not a zoom hack: the
sidebar no longer carries an explicit height at all — it is
`position: fixed` anchored `top: 16px; bottom: 16px`, so the browser
stretches it between the two insets at any zoom (the fix would have
held at 0.8 too). The bottom edge now lands exactly on the card's
designed 16px inset (measured: 14.39 visual px = 16 × 0.9), the same
inset as the top and left — matching the "perfect" browser-zoom look.
The scale suite asserts the sidebar bottom gap, the collapsed rail,
and the topbar's right edge at 0.9.

One honest deviation from the original ask: the brief said "sidebar
bottom == viewport height". The shipped sidebar is a floating card
whose designed inset is 16px on every side (that's the look Figa
approved in left mode), so the bottom now sits at viewport − 16px
inset rather than flush with the screen edge. If you want it flush,
that's a one-line design change — say the word.

## Item 2 — Visibility is a clean 2×2 (place × audience)

The old three checkboxes were incoherent: "Shown on Homepage"
silently bundled two audiences into one box. Visibility is now
FOUR booleans per app:

|                | Logged out | Logged in |
|----------------|-----------|-----------|
| **Homepage**   | homepage_anon | homepage_user |
| **Navbar**     | navbar_anon   | navbar_user   |

- **Schema v26 → v27**: the migration splits the old `homepage`
  flag into both homepage audiences (true → both true, false →
  both false); the navbar flags carry over untouched. A v26
  backup restores and migrates (cargo-tested), and old backups /
  undo stashes in the old shape still deserialize into the new
  model.
- **One shared control**: Manage → Pages & sections and the
  navbar eye modal render the SAME server-side 2×2 grid partial
  (rows = place, columns = audience, a helper line explains the
  graying), so the two can never drift again. Both save through
  the same admin-gated write path, with undo, as before.
- **Graying rule (your spec, implemented literally)**: for a
  viewer who can manage apps, a navbar row is GRAYED only when
  the app is shown NOWHERE — all four boxes off. One box on →
  normal color. (Who actually SEES a row still follows their own
  navbar slot: a logged-out visitor never gets a row whose
  navbar_anon is off.) Manage's list grays the same way, and an
  all-off app stays listed in the admin's navbar — grayed, with
  its eye modal — so it can always be found and switched back on.
  The eye icon itself becomes eye-off when all four are off.

## Item 3 — Homepage Button Board = the FULL boards, grouped per tree

The homepage Button Board section is no longer a summary. When it
shows, it renders the FULL button boards, **grouped per tree**
with the tree's name as the group heading, through the very same
renderer as the /buttonboard page — one markup source, so the two
can never drift. Logged-in editors get the full perms mode (edit
pencils, folder drill-in); logged-in non-editors and logged-out
visitors get read-only tiles; and a logged-out visitor's page
never contains the Administrative tree's data at all (excluded on
the server, not hidden with CSS). The old mini view and its
"Open full board" button are gone, and the retired
`buttonboard_open_full_default` setting went with them (the
stored field is ignored now; the Manage checkbox is removed).
The section keeps its Pages & sections position and panel chrome.
It's a long section by design — that's what was asked for.

## Item 4 — New-node icon defaults

In the shared node editor: creating a **Folder** starts with the
folder icon already selected; creating a **URL** starts with **no
icon at all**. Switching the Type dropdown updates the default
only until you pick an icon yourself in that modal session (a
dirty flag — after a manual pick, Type switches leave your icon
alone). Opening an existing node for editing never touches its
stored icon. Verified through the real UI: a folder created in
the browser lands in the data with the folder icon; a URL node
lands with an empty icon.

## Item 5 — Floating help button (visitors, homepage only) + video

Logged-out visitors on the homepage get a small round **?**
button, fixed bottom-right (clear of the toast stack top-right
and the sidebar's version footer). At rest it's subtle; on hover
a conic-gradient ring rotates around it (disabled under
`prefers-reduced-motion`). Clicking opens a modal: a title, a
subheading, a short paragraph explaining the site for people
WITHOUT an account (browsing the trees, searching, what the
login is for, that editing needs an account), then a
"Watch: using the dashboard" heading above a video player.

**The video**: the player points at `/usage-video.mp4`, served
from the server's DATA_DIR with Range support. The repo ships a
**0-byte placeholder** at `data/usage-video.mp4` — to use your
own recording, drop the real file into the server's data
directory with exactly that name (`data/` next to the app for
dev.sh / Docker; whatever DATA_DIR your install uses). Until
then the player just shows its empty frame; the modal opens
cleanly either way. (Note: the app never seeds a repo `data/`
folder into a fresh DATA_DIR — the placeholder is in the zip so
the file exists where dev.sh and Docker already point.)

## Item 6 — "Button Board" quick toggle (per browser)

A personal switch for the homepage Button Board section, stored
in your browser only (`localStorage["ad4_bb_local"]`) — it is
NOT a Manage setting, and neither side overwrites the other:

- In the expanded left navbar it sits in the Toggle navbar row,
  between "Open all" and "Toggle navbar" (icon-only at narrow
  sidebar widths like its neighbors; at the very narrowest it
  steps out and the topbar button remains). In top mode it's a
  normal labeled button in the topbar.
- **The contract**: the server renders the homepage section
  whenever you could see the Button Board page itself (your
  navbar slot for it is on, or you're an admin), stamped with
  the Manage default for your audience. Until you ever click
  the toggle, the section follows that Manage default. Clicking
  flips YOUR browser's override and shows/hides the section in
  place — no reload — and the choice survives reloads. Manage
  changes never touch the override, and the toggle never writes
  Manage settings (suite-asserted against the data file).
- If the server didn't render the section at all (the app is
  hidden for your audience everywhere), clicking the toggle
  toasts **"Button Board is hidden by the administrator"**
  instead of silently doing nothing.
- The button shows its state (`aria-pressed`, highlighted when
  the section is currently shown for this browser). When shown,
  the section is the full grouped boards of Item 3, read-only
  for visitors.

All new strings are in the i18n catalog (en + ja), including the
grid labels, the help modal, and the hidden-by-administrator
toast.

## Verification

- Cargo: 293 tests pass (incl. the v26→v27 migration test and a
  v26-file-opens-migrated test).
- The new `v045-features-browser` suite (33 checks) drives every
  item through the real UI in headless Chromium: the 2×2 grid in
  both places, per-audience homepage panels, the graying rule,
  full grouped boards for admin + anon (with Administrative data
  absent from the anon page bytes), the local toggle's
  persistence with the data file byte-identical, the help
  button/modal/video in en + ja, and the icon defaults landing
  in the data file.
- The responsive matrix and all geometry suites pass at 0.9;
  suites that asserted the old 3-field visibility or the old
  graying rule were updated to the 2×2 semantics with comments
  (never weakened — several now assert MORE, e.g. the matrix
  suite waits for the post-create nav refresh that the heavier
  homepage made slower).
- Verified headless only, as always — the eye-check list in
  TODO.md is the by-eye remainder (sidebar bottom at 90%, the
  help button's look, the full-board homepage's length, the
  toggle at narrow sidebar widths).


