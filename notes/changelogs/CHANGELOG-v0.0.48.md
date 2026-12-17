
# admindash4 v0.0.48 — RemoteShell state survives, help halo, topbar separator + CRUD audit

Schema stays **v28** (no migration was needed). Cargo: 300 passed,
**zero warnings** from `cargo build` and `cargo test`. Frontend:
build + `tsc --noEmit` clean; check-icons OK; all frontend suites
green (see "Verification").

## 1. RemoteShell: typed state is never lost

Your repro was exact: type a host, credentials and commands, then
change the step-3 timeout from 15 to 600 and click Save — the page
saved, and came back with every field blank and the scroll reset.

- **Root cause.** The v0.0.47 timeout save was not effectively
  in place: `remoteshell.ts` routed it through `saveAndReload()`,
  which ends in `location.reload()`. The run form is rendered
  empty by the server, so the reload wiped everything typed into
  steps 1–3. Reproduced through the real UI before fixing: fill
  the fields, save 42, get blank fields and scroll 0 — while the
  timeout itself did persist.
- **Timeout and pure settings saves are in place now.** The same
  POST, the same server-side 1–3600 validation, the same undo
  headers and toast/Undo flow — just no navigation at all, so no
  field, selection or scroll position can move. A test marker
  planted on `window` survives the save, proving no reload
  happened.
- **The flows that genuinely re-render keep your state too.**
  Host, host-group and saved-command saves/deletes still reload
  (the server-rendered lists stay the source of truth — those are
  the only remaining reload flows on the page). Before they run,
  the page snapshots every step 1/2/3 value — host picker,
  target, method, username, password, saved-command picker, the
  script toggle, the one-line command, the script text, the
  timeout, the hidden host/group ids — plus which `<details>`
  panels are open and the scroll position. The snapshot lives
  **only in the current history entry's in-memory History-API
  state** (`history.replaceState`): no Web Storage, never sent
  to the server, never written to the database, never echoed
  into served HTML (the suite asserts the typed password does
  not appear in the page HTML). On the reload the snapshot is
  consumed and removed from the history entry and every field
  and the scroll position are restored.
- **Runs never moved the fields** (they are fetch-based), and
  the suite re-asserts every field after a real run completes.

## 2. RemoteShell: "Run as a script" starts checked

The server renders `#rs-is-script` with `checked` on the initial
render only, so multi-line and semicolon commands just work. The
snapshot carries the user's own state after that: uncheck it,
save something that reloads, and it is still unchecked; a fresh
tab gets the checked default again.

## 3. RemoteShell: Tab flow, Ctrl/Cmd+Enter hint, highlighting

- **Tab.** Plain Tab from the run form's password field jumps
  straight into the multi-line script box — the password is the
  last field of step 1 and the script is where you are headed.
  Shift+Tab is untouched, every other field keeps the natural
  order, and with script mode off the natural order stands (the
  script box is disabled then) — the older ctrl-enter suite's
  off-mode tab pin still passes, with a comment recording the
  one intentional on-mode change.
- **Ctrl+Enter.** The shortcut existed but was invisible. A hint
  line under the script box now says so (new catalog key
  `remoteshell.run_shortcut_hint`, en + ja), and Ctrl+Enter /
  Cmd+Enter from the script box or the one-line command box both
  run through the same confirm + busy-guarded Run path — during
  a run, the shortcut does nothing, like the button.
- **Highlighting.** A bash overlay highlighter already existed
  (transparent textarea over a scroll-synced `<pre>` underlay —
  the textarea stays the single source of truth). It now also
  colors bash **variables**, and a dependency-free PowerShell
  flavor (cmdlets, `-Parameters`, `$variables` including `$env:`
  and `$_`, comments, strings, keywords) follows the method
  select. Cost: about +1.1 KB of minified JS and +23 bytes of
  CSS; no new dependency, no new asset.

## 4. Help button: diagnosed, then rebuilt so it cannot hide

Two earlier hover effects verified in headless Chromium and
still looked like a static blue tint in your browser. This time
the served page was pixel-diffed **before** changing anything:

- **Diagnosis, in plain terms.** The v0.0.47 ring was not
  covered or clipped — it painted, inside the wrong box. Its
  layer was `inset: 0`: exactly the button's filled disc. Every
  animation-changed pixel sat **inside** the disc; there was no
  ring around the button at all. The conic painted a soft wedge
  across the button's face, fading to transparent, with a second
  arc at 45% opacity. At the real 44 px in the light theme that
  is a faint blue smudge on the face — your screenshot exactly.
  Worse: with `prefers-reduced-motion` on (which a real desktop
  reports when the OS animation setting is off), the old media
  query froze the wedge solid — a literally static tint. The old
  suites "proved" motion by sampling a computed transform on a
  pseudo-element whose pixels nobody could see.
- **The rebuild.** The ring is now a **real child element**
  (`.help-fab-halo`) sized **outside** the disc (`inset: -8px`),
  masked to a ~5 px ring band so the face stays clean, with
  hard-stop conic arcs (a solid accent comet + a short opposite
  arc) spun by the same plain transform keyframes — it circles
  the button in open space, where nothing can cover it. Two more
  cues ride on the button itself: it scales to 1.12× on hover,
  and its box-shadow **pulses** (box-shadow is never clipped).
  Reduced motion now shows the ring and a strong static glow
  with no spin/pulse/scale, instead of a frozen tint. The 3 s
  "Help for visitors" tooltip is unchanged.
- **Pixel proof, not computed-style proof.** The new suite
  screenshots the button during a real hover: rest vs hover
  differs by thousands of pixels, ~1,650–1,740 of them **in the
  ring band outside the disc**, and two hover screenshots
  ~400 ms apart differ by ~870–1,380 px in that same band — the
  halo visibly moves through open space, in **both** themes.
  Cost: +591 bytes in the built stylesheet, one empty `<span>`
  in the homepage HTML, no assets.
- **Text.** The welcome modal's sentence now ends ", please
  let us know!!!" (ja adjusted faithfully). A repo-wide grep
  found the old sentence only in the i18n fragment + catalog.
- **A trap found and fixed on the way:** the v0.0.47
  RemoteShell-timeout catalog keys existed only in the merged
  `catalog.json`, never in the fragments — running the merge
  script silently dropped them. They now live in the fragments
  (`frag-apps.json` / `frag-admin.json`), so a merge can never
  drop them again (catalog: 2,316 keys).

## 5. Top navbar mode: the separator after My Bookmarks

Left mode has had a subtle separator after My Bookmarks since
v0.0.42; top mode had nothing between the trees and the webapps.
`layout.rs` now renders a `.topnav-sep` span right after the
last tree dropdown (My Bookmarks when logged in) and before
`.topnav-apps`, and the CSS is the sidebar rule turned vertical:
a 1 px `var(--border)` line with minimal margins (it turns
horizontal in the narrow menu-open layout, like its twin).
Logged in at 1920 the topbar still measures
scrollWidth == clientWidth at rest — the separator costs no
meaningful width. Left mode is untouched.

## 6. Top-mode CRUD: the full audit

Every top-mode navbar operation was driven through the real UI
in a server-rendered top mode (the locally switched path stays
covered by the v0.0.46 suite), each asserting the change lands
**in place** — a `window` marker survives, so no reload happened:

| Operation | Result |
| --- | --- |
| Add via trigger strip + | In place, new row flashed `.nav-changed` |
| Add via flyout row + | In place, nested under the folder |
| Pencil edit save | In place, renamed row flashed |
| Clone via flyout row | Confirm first, copy in place |
| Tree clone via strip | Lands via redirect + `?hl=`, trigger flashed |
| Tree rename via strip pencil | Lands via redirect + `?hl=`, trigger flashed |
| App visibility eye | Grays and un-grays in place |
| My Bookmarks add via dropdown head + | In place |
| Delete via pencil modal | **Red `.nav-deleting` flash observed on the row before it vanished**, gone in place, gone from the data file |
| Drag reorder of trees | Insertion line, confirm modal, order swapped in place, registry order in the data file matches |
| Drag reorder of webapps | Insertion line, confirm modal, order swapped in place |

The honest finding: after the v0.0.46/v0.0.47 refresh fixes, the
server-rendered top path was already updating in place for
these operations — what was missing was **proof**, plus the
separator. The delete flash works because the shared modal
delete flow adds `.nav-deleting` to the row before the refresh
removes it; the new matrix suite watches the class during the
~600 ms window, so a future regression that skips the flash (or
the in-place refresh) fails loudly. Tree clone/rename remain
plain-form POSTs in both modes by design, landing via redirect
with the `?hl=` flash — the same behavior as left mode. No
shared-layer code changed for this item, so left mode is
byte-for-byte as it was; its spot checks in the suite (mode
toggle back, exactly one `.side-sep` before the apps) pass, and
the full suite run below re-verifies every left-mode suite.

## Verification

- Cargo: **300 passed, 0 failed, zero warnings** (`cargo build`
  and `cargo test`, forced full recompile after the version
  bump).
- Frontend: build + `tsc --noEmit` clean; `check-icons.sh` OK.
- Suites: **all 156 frontend suites pass** (153 pre-existing + 3 new v0.0.48 suites), each run individually in sequence with a fresh server kill between runs. New in this release:
  `v048-remoteshell-state` (38 checks), `v048-help-halo`
  (26 checks, pixel proof in both themes) and
  `v048-top-crud-matrix` (the item 5+6 matrix above). Updated
  with comments, never weakened: the RemoteShell ctrl-enter /
  run-confirm / spinner / timeout suites (default-on script
  checkbox, in-place timeout save, snapshot-survives-reload),
  the v0.0.45–v0.0.47 help suites (their ring guards now target
  the halo element, same assertion shape), and the cleaner
  suite's app-version pin (0.0.48 / schema 28, per its own
  convention).
- Everything was verified in headless Chromium through the real
  UI — real typing, real keyboard, real mouse drags, real form
  submits. How the halo *looks* in your browser is still your
  eye-check (TODO.md), and if it still does not move there, the
  browser + version is the clue we need — two computed-style
  "proofs" missed your environment, which is why this release
  proves pixels instead.


