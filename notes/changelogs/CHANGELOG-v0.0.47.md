
# admindash4 v0.0.47 — configurable RemoteShell timeout, navbar folder fix, help tooltip

Schema v27 → **v28** (item 1's migrator step; nothing else needed
one). Cargo: 300 passed, **zero warnings** from `cargo build` and
`cargo test`. Frontend: build + `tsc --noEmit` clean; all suites
green (see "Verification").

## 1. RemoteShell: the run timeout is a setting (schema v28)

The runner killed every command at a hard-coded 15 seconds, so a
legitimate `sleep 600` could never finish. The timeout is data
now:

- **Storage.** `remoteshell.timeout_sec` in admindash4.json. The
  v27→v28 step in `backend/src/schema.rs` only guarantees the key
  exists, with the historical default **15** — an existing value
  is kept untouched, and a file with no `remoteshell` section is
  left alone (the serde default covers it). The standalone
  migrator bin reuses the same `AD4_STEPS`, so there is no second
  step list to keep in sync. The seed carries `"timeout_sec": 15`
  explicitly. Because the value lives in the one file, it rides
  everything the file rides: Backup now, Restore Folder,
  download-ZIP / restore-ZIP, and the History snapshots — and a
  **v27 backup restored onto v28 code gains the default 15** on
  the reopen's migration (cargo-proven both ways: a stored 600
  survives backup→restore; a v27 file gains 15).
- **The field.** Step 3 of /remoteshell ("3. Run — and see the
  output per host") has a numeric **Timeout (seconds)** field and
  a Save button, placed just AFTER the Run button in the section
  so the page's keyboard flow is untouched (Tab from the command
  box still lands on Run — the ctrl-enter suite pins that order,
  and it caught an earlier placement of the field in front of
  Run during development). It is deliberately NOT part of the
  run form (the input has no `name`, the button is
  `type="button"`), so changing it can never start a run and a
  run can never change it; `remoteshell.ts` saves it on its own.
  Enter in the field saves too.
- **Validation.** Whole numbers **1–3600** only. Anything else is
  a 400 whose message names the range ("Timeout must be a whole
  number of seconds between 1 and 3600.") — the write path never
  silently clamps. Readers clamp instead (`run_timeout_sec`), so
  a hand-edited file can never push a runner outside the range.
- **One source for every run kind.** All runners read the same
  `RunTimeout` (configured seconds + the kill messages,
  pre-rendered in the request's language before the run starts —
  the i18n language is a task-local and does not reach
  `spawn_blocking`, where the ssh2 runners live): bash via
  `run_timed`, SSH via the session timeouts and the outer guard
  (configured + 5 s), multi-line scripts the same way, host
  groups, and PowerShell via `run_winrm_with_timeout(configured)`.
  The old fixed-15 s wrappers `run_winrm` / `run_winrm_many` are
  deleted; every caller now names its budget. The kill messages
  interpolate the CONFIGURED value through the catalog:
  `remoteshell.err_timeout` ("command took longer than {seconds}
  seconds (TIMEOUT_SEC) and was killed"),
  `remoteshell.err_timeout_ssh`, `remoteshell.err_timeout_winrm`.
- **The constant.** `TIMEOUT_SEC` is renamed
  `DEFAULT_TIMEOUT_SEC` — it now means only "the default". Its
  one remaining outside consumer is the DNS/DHCP cleaner, whose
  single-cmdlet budget stays 15 s **by the cleaner's own audited
  choice**: raising your RemoteShell timeout does not stretch the
  cleaner's budgets, and vice versa (its 30/60 s bulk budgets are
  untouched).
- **Mutation conventions.** Saving follows the page's existing
  path exactly: the previous value is stashed for Undo (new kind
  `remoteshell-settings`, applied in trash.rs), the store update
  persists atomically, and the response carries the same undo
  headers the host/command saves use, so the toast + Undo +
  confirm flow is identical. History describes the change in
  plain language ("Changed the RemoteShell run timeout from 15
  to 600 seconds." — `desc.rs_timeout_changed`, generated in
  describe.rs; a missing key reads as 15 on either side, so a
  bare v27→v28 migration diff stays silent).

## 2. Navbar: clicking a URL no longer closes (or "kills") its folder

Your repro: add folder01 under Bookmarks, add url01 under it,
click url01 (new tab), come back — folder01 is closed and its
toggle feels dead until F5. **No schema change was needed** —
this was a state bug, not a data bug. Reproduced first in a real
(headed) browser with an event log:

- The folder was open as an **unpinned hover flyout**. Switching
  to the new tab fires window `blur` plus a `mouseout` with
  `relatedTarget === null`; the hover machinery read that as
  "the pointer left the menus" and started the hover-close
  countdown — the folder closed while you were reading the new
  tab. Any later close (the sidebar's own scroll listener closes
  flyouts too) dropped the pin the same way, and after that a
  click on the hover-opened folder only **pinned** it — no
  visible change, which is exactly the "dead toggle" feel.
- In the pinned state everything worked in Chromium, which is
  why the permanently-dead form of the bug did not reproduce
  here; the fix targets the shared root, so both forms die:
  1. **A nav-link click now pins its flyout chain** before the
     browser follows the link (the same `pinFlyoutChain` the
     reveal path uses). A click is the strongest engagement
     signal the menu system has — the row-click path pins for
     exactly that reason — so the folder stays open with the
     clicked item visible however you got there, and every later
     toggle reads the pinned state.
  2. **The hover-close machinery stands down while the window
     is unfocused**: a `blur` listener cancels any pending
     hover open/close timers, and the close countdown checks
     `document.hasFocus()` before firing — a tab switch can
     never shut a menu behind your back again.

The regression suite drives your exact steps with a real mouse
(add folder01 → add url01 → click → tab focus lost → folder
still open → toggle close/open/close, the nested folder02 case,
and the same click in a top-mode flyout).

## 3. Help button: a spin that animates everywhere + the 3 s tooltip

- The v0.0.46 ring animated a registered `@property` custom
  property — evidently not in your browser. Gone. The ring
  layer (`::before`) now carries an **asymmetric** conic
  gradient (one long accent comet arc, one short dimmer arc —
  v0.0.45's element-turn read as static precisely because its
  arcs were 180°-symmetric) and is rotated by a plain
  **`transform: rotate()` keyframe animation** on hover, which
  works everywhere `@property` does not. The glow stays (now on
  the button's own shadow, since the spinning layer is clipped
  to the disc). `prefers-reduced-motion` still disables it.
  Cost: ~+650 bytes of CSS, no assets.
- **Tooltip.** After **3 continuous seconds** of hover, a
  tooltip reading **"Help for visitors"** appears (the existing
  catalog key `help.button_aria`, en + ja, fed through a new
  `data-tip` attribute). It is pure CSS: the tooltip's
  transition carries the 3 s delay, so leaving early shows
  nothing, leaving late hides it promptly, and no timer can
  drift or fire early. The button's native `title` attribute
  was removed — it would have popped at the browser's own ~1 s
  and doubled up with ours.

## 4. Secrets: no gap between the key icon and the secret text

Your screenshot circled the gap in the **search dropdown**:
"Proxmox Backup Server" rendered 🔑, then a visible space, then
the secret pill. The row (`.res`) is a flex row with a .6rem
column gap, and the key chip and the pill were two separate
flex items — the gap landed between them. They now ride in
**one** flex item (`.secret-pair`, gap 0), so the pill starts
immediately at the key's right edge. (What is asserted is
icon-to-pill adjacency — the pill keeps its own internal
padding, which is inside the pill and was never the gap in the
photo.) The audit of the other surfaces, measured in a real
browser rather than eyeballed:

- **ButtonBoard rows** had a literal space character between
  the icon and the text in the row template — removed, and
  `.bb-row-secret` is now an inline-flex unit so the pair can
  never split across lines either.
- **Links page** looked adjacent in the markup (maud emits no
  whitespace there) but **was not** in the browser: the inline
  pair wrapped, stranding the key icon at the end of the tags
  line with the secret on the next line. `.secret-revealed` is
  now an inline-flex unit too, so the pair moves together.
- **Navbar tree rows** never render secret text (unchanged).

All three surfaces measure **0 px** between the icon's right
edge and the secret in the suite.

## 5. Seed: Proxmox Backup Server gets its comment + secret

The seeded "Proxmox Backup Server" node now carries comment
**`testcomment01`** and secret
**`secretusername01/secretpassword01`** in
`backend/seed/admindash4.json` (the values you specified; it
previously had neither in the shipped seed — the "comm" and the
old secret you saw live in your own data file). Because
`model::seeded_value()` runs the seed through the same
migration as boot, the new values flow into fresh installs AND
both reset paths (Reset to defaults, Erase seeded examples)
with no extra wiring. The retired pre-merge snapshot
`backend/seed/legacy/tree.json` also mentions the node but is
not read at runtime and its format has no comment/secret fields
— deliberately untouched. **Running installs keep their current
values** — seed changes never rewrite an existing data file;
reset if you want the new example values.

## Verification

- Cargo: **300 passed, 0 failed, zero warnings** (build + test).
  New: the v27→v28 migration test (missing key → 15, stored 600
  kept, no-section file untouched, idempotent); RemoteShell
  clamp/serde/runner tests (a 1 s `RunTimeout` kills `sleep 5`
  with the configured message; a stored 600 survives load/save);
  the store test (600 survives backup→restore; a v27 file gains
  15); the describe test (the timeout sentence, both directions,
  silent when unchanged). The v26→v27 schema test and three
  store tests pinned "current version = 27" — updated to the
  chain's new end with comments, per the fixture convention
  those tests themselves document. The same pin lived in four
  frontend suites (favicon ×4 checks, kanban-multiboard,
  single-json, and the cleaner suite's Excel summary) — all
  moved to 0.0.47 / schema 28 with the reason in the check
  text. The flyout-pin suite's fake window/document grew
  `addEventListener` / `hasFocus` stubs: its extraction window
  now includes item 2's blur listener, and the fakes describe
  a focused window, as before.
- Frontend: build + `tsc --noEmit` clean; `check-icons.sh` OK.
- Suites: 149 pre-existing + **4 new v047 suites** + the updated
  v0.0.46 help suite (its ring guard now samples the `::before`
  transform instead of `--help-angle` — same assertion, new
  mechanism, commented as a stale-guard update). New coverage:
  the timeout end-to-end (set 2 s via the real UI → data file
  carries 2 → `sleep 5` dies with "2 seconds" in the message →
  0 rejected with the range → 30 s lets `sleep 1` finish →
  value survives a server restart); the navbar repro (22 checks:
  exact steps, toggle, nested, top mode); the help tooltip
  (transform samples prove rotation; tooltip hidden at ~1.5 s,
  visible after 3 s, gone on leave); secret adjacency + seed
  values (0 px gaps on all three surfaces; `testcomment01` and
  the new secret read from a fresh boot).
- Still headless/headed-Chromium verification only — the
  eye-check list in TODO.md is the final word, as always.


