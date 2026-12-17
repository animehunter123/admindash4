
# admindash4 v0.0.46 — zero warnings, top-mode parity, runner spinner

Schema unchanged (v27). Cargo: 293 passed, **zero warnings** from
`cargo build` and `cargo test` (lib + bin + tests). Frontend: build +
`tsc --noEmit` clean; all suites green (see "Verification").

## 0. The build is warning-clean

Lock's build showed seven warnings — which read as errors when you
are learning. Each is fixed at the root; nothing is hidden with
`#[allow]`:

- **4× `unused_braces`** (`src/apps/dnsdhcp/mod.rs`, the two
  `crate::i18n::tf(...)` calls in the cleaner log summary): the
  arguments were `if … {} else {}` expressions wrapped in a second,
  redundant pair of braces (`{{ … }}`). The extra braces are gone;
  the expressions are unchanged.
- **`STEP_HEADERS should be snake_case`** (same file): the constant
  is a `[(&str, &str); 6]` table of step titles — a value, not a
  type — so it is renamed to `step_headers`; both uses updated.
- **`function tf_in is never used`** (`src/i18n.rs`): DELETED.
  It was a leftover convenience wrapper with zero callers in the
  whole tree — `t()` already routes through `t_in` internally and
  `tf()` covers the request-language case. Nothing was wired in
  because there was nothing left to wire.
- **`function icon_picker is never used`** (`src/layout.rs`):
  DELETED. It was the pre-unification wrapper from before the node
  editor gained the kind-linked picker: every caller in the tree
  (admin.rs, bookmarks.rs) already calls `icon_picker_kind`
  directly. The doc comment on `icon_picker_kind` now records the
  deletion, and a stale comment reference in admin.rs was updated
  to match.

`cargo clippy` is not part of this project's flow (nothing in
dev.sh / build-container.sh runs it), so it was not added as a gate.

## 1. Button Board quick-toggle icon: `layout-template`

The BB local toggle reused `layout-grid`, a near-twin of the mode
switch's `layout-dashboard` at bar size. Both placements (topbar
button + sidebar head row) now use **`layout-template`** — a panel
of blocks that still reads as "board" but cannot be confused with
the mode switch. The Button Board *nav entry* keeps `layout-grid`
(only the toggle changed). No new SVG: the symbol already exists
in the sprite; `scripts/check-icons.sh` passes.

## 2. RemoteShell Run button: spinner + lock while running

The step-3 Run button (`.rs-run-big` on /remoteshell) now shows
the shared `.ddc-spinner` ring and is disabled — together with the
subnav Run and the saved-command Run rows — for exactly the run's
lifetime. The plumbing: `dispatchRun` returns the run's promise
(the three runners settle only when every host's output has
landed or errored), and `confirmAndRun` holds the busy state
around it, clearing in a `finally` — so success, error and abort
paths all re-enable; the button can never wedge disabled. A
re-entry guard in `confirmAndRun` backs the disabled attribute
(Ctrl+Enter during a run is swallowed too).

## 3. Cloned tree: JS items launch again

Cloning Bookmarks and clicking the clone's "JS demo" gave
"Failed to load that JavaScript item." The clone was never
broken — the payload (js/html/css) rides inside the `Node` struct
and the deep clone carries it verbatim under fresh ids (audited:
widget links reference the global widgets store, secrets and
custom icons are in-struct — nothing else is keyed by node id
outside the struct). The blind spot was the launcher:
`GET /panels/navjs/{id}/launch` searched only the two built-in
trees, and a clone's nodes live in the registry entry. It now
searches every registry clone's nodes as a third source. It was
the only by-id node lookup with the two-tree limitation.

## 4. URL creates can no longer land with a folder icon

Figa's eye-check: choose URL in the navbar + modal and the new
node still landed with the folder icon. In headless Chromium the
v0.0.45 kind-linked picker tests green at every entry point
(sidebar +, inside-folder +, topbar strip +, real select
interaction, data-file verified) — the change handler works when
the `change` event is delivered. But any path where the select's
value moves *without* a delivered change event submits the
server-rendered folder default, and the submitted icon disagrees
with the submitted kind. The picker now also **re-derives the
icon from the Type select at submit time** (create forms only,
and only when the user has not manually picked an icon in that
modal session — a manual pick still wins, edits are untouched).
The submitted icon can no longer disagree with the submitted
kind, whatever happened to the event. The regression suite
includes the no-change-event simulation, which fails without the
submit-time sync.

## 5. Help ring: the gradient angle rotates

The v0.0.45 ring animated `transform: rotate` on the pseudo, but
the two accent arcs are 180°-symmetric, so the turn barely read —
Figa saw a static ring. The conic's `from` angle is now a
registered custom property (`@property --help-angle`), and the
keyframes turn *that*, so the arcs visibly sweep; the transform
turn stays in the same keyframes as the fallback for engines
without `@property`. A soft glow joins on hover;
`prefers-reduced-motion` still disables the rotation. Cost: the
functional CSS grew by **+170 bytes** (432 → 602 for the block);
no new assets, fonts or requests.

## 6. Help modal: draggable, resizable, inside clicks stay inside

- The Welcome modal's `<h1>` was the one modal title in the app
  without the `.modal-title` class, so the shared delegated drag
  handler never picked it up. It has the class now — the modal
  drags by its header through the *same* machinery as every other
  modal (no second drag implementation). Resizing was already
  wired (`openDialog` → `makeModalResizable`).
- Clicking inside the modal closed it. The shared backdrop
  handler treated "click target IS the dialog element" as a
  backdrop click — but clicks on the dialog's own padding and
  uncovered areas *inside* the box also target the dialog. The
  handler now ignores any click whose coordinates fall inside
  the dialog's bounding rect (the bottom-right resize-corner
  exception is kept). This is a shared-handler fix: the suite
  asserts the same behavior on a normal #modal form dialog.

## 7. Secrets: key icon + secret text, together

For logged-in users a revealed secret's text used to *replace*
the key marker. Now the key comes first and the text follows, in
all three places a secret renders for editors (they were aligned
to match, per the audit): the ButtonBoard folder-modal rows
(key SVG + text in `.bb-row-secret`), the search dropdown (🔑
chip + `code.secret`), and the Links page rows (key SVG + text).
Logged-out rendering is unchanged and re-asserted: the secret
text never reaches an anonymous page (the server blanks it
before serializing), and the row shows the key marker alone.
Note: the navbar rows themselves never rendered secrets — the
three surfaces above are where editors see them.

## 8. Top mode: the visibility eye joins the below-item strip

In top mode the webapp visibility eye overlaid the app link's
right edge and swallowed its clicks. The eye now rides in a
`.topnav-actions` strip inside the app item — the same strip the
tree triggers use (v0.0.44) — portaled *below* the item on
hover/focus, taking no layout space and never covering the item.
`stripTriggerRow` in app.ts now recognizes app items as strip
rows. The sidebar keeps its right-edge overlay (there it never
blocked the link). Audit of the other top-mode hover actions:
tree triggers (strip — unchanged), flyout rows (right-edge
overlay *inside* the flyout; the row's own link still clicks —
proven in the top-mode suite's delete flow, which clicks a
flyout row's pencil with the overlay visible), theme/scope/user
controls (no overlays).

## 9. Top mode: navbar CRUD refreshes + highlights, like left mode

Root cause: `refreshTopNav` re-fetches the current page and
reads `.topnav` from it — but the server renders *its* default
nav mode, not the browser's local one. For a user who switched
to top mode locally on a left-mode server, the fetched page's
top bar rides inside `<template id="topbar-template">`, whose
content is invisible to `querySelector` — so the fresh topnav
read as null and the refresh silently no-opped until F5.
`refreshTopNav` now falls back to the template's `.topnav`.
Second root cause: `revealNavNode`'s flyout-chain walk looked
for an `li.tree-node` home, but a topbar dropdown's home is a
`<div class="topnav-root">` — the reveal never opened the
dropdown and flashed a hidden row. The walk now accepts any
`.tree-node`. Section reveals (tree clone/rename landings) also
flash the topbar trigger now (`revealTopnavSection`, wired into
both `refreshTopNav` and the `?hl=` landing). The eye-modal save
path (`data-refresh-navs`) rides the same refresh, so visibility
toggles gray/restore in place in top mode too.

## 10. Top mode: BB toggle moves before the mode switch

The topbar's `bb-local-toggle` sat in the right-hand cluster
beside the search box. Its markup now renders immediately before
the `#nav-toggle` mode switch, up by the brand — same classes,
same localStorage behavior. The sidebar placement is unchanged.
(The template copy moves with it, so a locally-restored bar
shows the same order.)

## Version

0.0.45 → 0.0.46 (VERSION, backend/Cargo.toml,
frontend/package.json + package-lock.json, README title).
Schema unchanged (v27). No new i18n strings were needed — every
change reuses existing catalog entries, so en/ja parity is
untouched.

## Verification

Real-browser (headless Chromium, the verify-through-real-UI
skill) — six new suites in `frontend/tests/`:

- `v046-cloned-tree-js` — clone via the real header clone, the
  clone's JS demo launches; payload byte-identical in the data
  file under a fresh id.
- `v046-node-create-icon` — folder/URL/inside/manual creates
  through the real modals, all asserted in the data file,
  including the no-change-event simulation.
- `v046-help-modal` — the computed `--help-angle` changes while
  hovered; drag moves the modal; the grip resizes it; paragraph,
  video and dialog-padding clicks keep it open; backdrop and
  Escape close it; the padding case is also asserted on a normal
  modal.
- `v046-remoteshell-run-spinner` — with the run endpoint held
  open 2.6 s by interception: disabled + aria-busy + animating
  spinner during, no second request from a second click,
  re-enabled with real output after.
- `v046-top-mode` — eye strip below the app item, app label
  navigates, eye modal opens; add via strip + appears in the
  opened dropdown with `.nav-changed`; visibility save grays and
  restores in place; delete removes the node — all without a
  reload, in a locally-switched top mode.
- `v046-chrome-tweaks` — both toggles use `layout-template`, the
  nav entries keep `layout-grid`, the topbar toggle immediately
  precedes `#nav-toggle` and still flips `ad4_bb_local`.
- `v046-secrets-key-plus-text` — editor sees key + text together
  on the Links page, ButtonBoard rows and search results; a true
  anonymous context (fresh browser context — a same-context page
  would share the admin cookie) sees neither the text nor a leak
  in the page's tree data.

Plus: `cargo test` 293 passed with zero warnings,
`scripts/check-icons.sh` OK, and the full frontend suite batch
green (counts in the delivery report).


