

# admindash4 — v0.0.78

The new admindash4 upgrade to admindash3, importing capabilities
from eudashboard2 / CopyPasta / RemoteShell — an all-in-one
homelab dashboard. Rust/Axum + Maud + htmx backend, TypeScript
frontend. Fully offline in the lab, super fast on 3G/4G: the first
paint is server-rendered with the CSS and search JS inlined, no
WASM, no heavy dependencies.

- **Home** is the Message Board and the Widgets panel by default
  (Links is one Manage tick away — the Homepage box in its
  visibility grid).
- **Two tree lists live in the nav** (v0.0.14): **Bookmarks** —
  the public tree (data key `tree`; it was called "System" before
  v0.0.14) — and **Administrative** — the imported admindash3
  groups as a tree (data key `admin_tree`; it was called "Admin"
  before), logged-in only and red-tinted. They replaced the
  ButtonBoard home section and app: its data became the
  Administrative tree in v0.0.14. The ButtonBoard did **not**
  disappear entirely — v0.0.20 re-added it as a **page**
  (`/buttonboard`) that visualizes the two trees as buttons, and
  v0.0.23 made it hidden from the navbar until login by default.
  Your own per-user bookmarks ride along as "My Bookmarks"
  (a tree in Manage since v0.0.27, shown in both nav modes).
- **The nav defaults to the left sidebar** (v0.0.13; the two
  trees, enabled apps with icons, Login) — the toggle button (or
  Manage → Site settings) moves the whole nav to a top bar
  instead, and in top mode there is no sidebar at all. The
  position can also differ per login state
  (`site.navbar_position_user`). Every icon button has a
  mouse-over hint. In left mode a submenu is one popup:
  a folder's pencil/+/clone live in an action row at the
  top of its flyout (v0.0.54; leaf rows and top mode keep
  their old clusters), and the visibility eye sits inside
  its app row, scrolling with it. Theme and shortcuts live on Manage now
  (shortcuts are editable by admins). Search lives on the home
  page — an always-open box at the top of the page in left mode,
  an expandable magnifier in the top bar in top mode — and it is
  autofocused on load in both. WHICH list the search searches is
  a Manage setting per login state
  (`site.search_scope_anon`, `site.search_scope_user`):
  **both default to Bookmarks** (the logged-in default was
  Administrative until v0.0.20 changed it to Bookmarks). A
  logged-in user can flip scope from the search box itself; a
  Manage setting (`site.search_scope_toggle`, off by default)
  hides that toggle. When the scope is Administrative the
  logged-in search box turns red to say so.
- **CopyPasta** (`/copypasta`, or `http://cp/`) and **RemoteShell**
  (`/remoteshell`, or `http://remoteshell/`) are enableable pages,
  managed from **Manage** (`/admin/tree`, or `/manage`). Message
  Board, Widgets, Links, Kanban and Button Board are real pages
  too (`/board`, `/widgets`, `/links`, `/kanban`,
  `/buttonboard`). **DNS/DHCP Cleaner** (`/dns-dhcp-cleaner`,
  logged-in only) is the full web version of the PowerShell
  cleanup script: 11 steps, read-only except step 3 (stub DHCP
  reservations — dry-run + typed-scope confirm + backup checkbox
  first). It now opens with Step 0 · Connect (domain, admin test
  account, servers, subnet — all marked required), then Fetch DNS
  / Fetch DHCP, and only then do the steps unlock. (Guide notes for the
  cleaner lived in `notes/DNS-DHCP-CLEANER.md`, not in this
  paste; the page itself documents each step.)
- **Active Directory / DNS tools are hidden by default, even for
  admins** (v0.0.29): `/admin/ad` and `/dns-dhcp-cleaner` do not
  exist until the "Active Directory / DNS tools" switch in Manage
  → Site settings is turned on (or `ad.ad_tools_enabled: true`
  in `admindash4.json`). Upgrades keep access only if the cleaner
  was already fully enabled (schema step v17→v18).
- **A hidden app no longer 404s** (v0.0.29): visiting e.g.
  `/remoteshell` while logged out redirects to home with a toast
  ("You tried to access RemoteShell, but it requires a login")
  and opens the login modal; a logged-in viewer gets a toast
  naming the blocker instead ("…is disabled — enable it in
  Manage") and no modal.
- **Tests are three layers now** (v0.0.29): cargo tests, the node
  harnesses in `frontend/tests/`, and a Playwright suite in
  `frontend/tests-playwright/` (admin / editor / public projects,
  self-contained server, `npm run test:playwright`). Japanese Mac
  keyboards work too: **¥ behaves exactly like backslash**
  everywhere backslash does (login shortcut, first character in
  the search box, help text shows `\` / `¥`).
- **Manage → Reset** (v0.0.29; three buttons since v0.0.37):
  admin-only resets at the very END of the Manage page, each
  behind a DOUBLE confirm modal (two successive confirms) and
  each taking a backup first — "Reset to defaults (seed data)"
  (the shipped seed data), "Erase seeded examples"
  (v0.0.37: removes ONLY items tagged #example from the trees,
  My Bookmarks, board posts, widgets and kanban cards, keeping
  everything else), and "Reset to empty trees" (Bookmarks,
  Administrative, My Bookmarks, nothing else). Since v0.0.38
  the two tree-affecting resets also restore the default tree
  NAMES ("Bookmarks" / "Administrative") if they were renamed;
  empty-trees leaves cloned trees alone, the seed reset drops
  them as part of the full reset.
- **Kanban: multiple boards** (v0.0.37): `/kanban` has a
  subnav with one tab per board; each board is independent
  (own columns/cards) and can be created, renamed, cloned
  (true clone — fresh ids for board, columns and cards) and
  deleted, all behind the usual confirm/Undo flow. Schema
  v22→v23 wraps a pre-v0.0.37 single board as "Main Board".
- **Navbar tree "+" and drag-and-drop** (v0.0.37): hovering a
  navbar tree row shows ONLY the pencil and a new "+" (no
  trash icon — delete lives in the pencil modal). "+" opens
  the node form with the placement prefilled and stated in
  plain text (folder → inside it; link → sibling directly
  after it; tree header → top level). Tree rows are draggable
  between levels and between the Bookmarks and Administrative
  trees, with blue insertion lines and a confirm modal before
  the move POSTs. Undoing a "+" add or a drag asked for
  confirmation first in v0.0.37; since v0.0.38 EVERY undo does
  (see the next bullet).
- **v0.0.38 fixes and tree headers**: Kanban board create/rename
  no longer die with a 415 (the frontend sent multipart to
  urlencoded-only handlers), board Clone asks first, and the
  four board actions sit in one toolbar row. Navbar drag works
  in a real browser now (the arming refused the very elements a
  row is made of), and "+" adds render instantly in both trees
  (the refresh path missed the `?tree=` URLs and collapsed the
  section). Tree HEADERS gained a clone button (deep-clone a
  whole tree from the navbar; My Bookmarks clones become extra
  per-user lists), and a cloned tree's rename modal carries its
  Delete (built-ins can never be deleted; tree deletes are
  undoable). EVERY undo toast now asks "are you sure?" first.
  Schema v23→v24. Full story: `notes/changelogs/CHANGELOG-v0.0.38.md`.
- **v0.0.39 — search follows the navbar, My Bookmarks is a
  real tree, undo + history everywhere**: the search box now
  searches exactly what the signed-in state can SEE in the
  navbar — logged out: the public trees only (Bookmarks +
  public clones; never Administrative, never anyone's My
  Bookmarks); logged in: everything in your own navbar,
  including Administrative and your own My Bookmarks. The old
  per-state scope settings are gone from Manage (the stored
  values are inert and can never widen the index). My
  Bookmarks lists became Node trees (schema v24→v25) with the
  SAME editor modal as the site trees; cloned trees start
  closed; the Kanban board controls sit on their own first
  row with the board list centered below and the selected
  board highlighted yellow. EVERY mutation now has a working
  Undo (node clone/edit, tree rename/clone, kanban card/
  column create, board rename, widget create/clone, post
  create, CopyPasta create joined the set), and Manage →
  History shows a plain-language description of every change
  above the minidiff. The exercise course is consolidated
  under `notes/exercises/<language>/<level>/`. Schema
  v24→v25. Full story: `notes/changelogs/CHANGELOG-v0.0.39.md`.
- **v0.0.50 — History & backups unified, RemoteShell saved-list
  library completed, URL-required node editor, warning-free
  install**: History and Backups were two windows onto the same
  snapshots, so they are one page now ("History & backups",
  History first): every change row carries its description,
  minidiff, Restore, Download and Delete, the Backups section
  holds Backup now / ZIP download / ZIP restore, "Backup now"
  snapshots are stamped "Manual backup created.", and the old
  /admin/backups route redirects to the unified page. The
  RemoteShell saved list ("Previously saved commands and
  scripts") gained grip drag-reorder (stored array order is the
  display order), full-record edit including the connection
  fields, clone-below-original, shared-modal delete, a live
  text filter, and slim cards. The node editor now requires a
  URL when Type is URL (inline error + server 400 — a URL item
  can never silently become a folder), Manage's Backup section
  gained the "View all history (minidiffs)" button, the tree
  was triple-checked for hardcoded hostnames (clean — routes
  only), and `dev.sh` installs are warning-free on npm 12
  (esbuild + puppeteer install scripts pre-approved). No schema
  change (v29): the saved-list order is the stored array order.
  Full story: `notes/changelogs/CHANGELOG-v0.0.50.md`.
- **v0.0.49 — visibility graying rule, RemoteShell saved-command
  library, folder/URL kind integrity, sticky footer**: a webapp
  is grayed out in the nav only when BOTH logged-out visibility
  boxes (Homepage and Navbar) are unchecked — logged-in boxes no
  longer affect graying — in the eye modal, Manage and both nav
  modes. RemoteShell saved commands became a small library:
  the section moved to the top of the page (collapsed), Load
  restores every field including username/password and the typed
  host, saves stamp `saved_at` and sort newest-first, seeded
  examples carry the `example` tag and obey the Manage resets,
  the Save label is pre-selected and auto-generated from
  hostname + the script's first 20 characters, Load scrolls to
  the script and Run scrolls to Output. Folder/URL kind is now
  enforced in the data model (schema v28→v29): folders never
  carry a URL, and an untouched icon picker stores "folder" for
  folders and no icon for URLs at every editor entry point. The
  help button's hover is a plain flat accent fill (the conic
  halo is gone), kanban column titles get their own line, the
  footer sits at the bottom of every page, top-mode flyout
  deletes keep the flyout open through the red flash, and
  restores no longer trip over `usage-video.mp4`. Full story:
  `notes/changelogs/CHANGELOG-v0.0.49.md`.
- **v0.0.48 — RemoteShell state that survives, help halo,
  topbar separator + CRUD audit**: saving the RemoteShell run
  timeout is now in place (no reload), and the page's remaining
  reload flows restore every typed step 1–3 field and the
  scroll position from an in-memory History-API snapshot —
  the password is never stored in the database or echoed into
  HTML. "Run as a script" starts checked, Tab from the password
  field jumps to the script box when script mode is on, the
  Ctrl/Cmd+Enter hint is visible, and the script overlay now
  highlights PowerShell as well as bash variables. The visitor
  help button's hover effect was rebuilt after pixel-level
  diagnosis: a real halo element spins outside the button disc,
  the button scales, and its glow pulses; the welcome text now
  ends "please let us know!!!". Top navbar mode gains the
  subtle separator after My Bookmarks, and a full real-UI CRUD
  matrix proves top-mode add/edit/clone/delete (with the red
  delete flash), tree clone/rename, the visibility eye and
  drag reorder all update in place. Schema stays v28. Full
  story: `notes/changelogs/CHANGELOG-v0.0.48.md`.
- **v0.0.47 — configurable RemoteShell timeout, navbar folder
  fix, help tooltip**: the RemoteShell run timeout is a setting
  now (schema v27→v28): a seconds field in step 3 (1–3600,
  default 15) persisted in admindash4.json, used by every run
  kind, with the kill message naming the configured seconds,
  undo + a plain-language History line like every other
  RemoteShell mutation. The navbar folder that closed (and
  felt dead) after clicking a URL inside it is fixed at the
  root: a nav-link click pins its flyout chain, and the
  hover-close machinery stands down while the window is
  unfocused — no schema change was needed for that one. The
  help button's ring now spins via a plain transform
  animation (the @property technique did not animate in
  Lock's browser) and its "Help for visitors" tooltip waits a
  full 3 seconds of hover. Revealed secrets sit directly
  against their key icon on every surface (search dropdown,
  ButtonBoard, Links), and the seeded Proxmox Backup Server
  example carries comment `testcomment01` and secret
  `secretusername01/secretpassword01`. Full story:
  `notes/changelogs/CHANGELOG-v0.0.47.md`.
- **v0.0.46 — zero warnings, top-mode parity, runner spinner**:
  the build is warning-clean (the seven warnings Lock's build
  showed — redundant braces, a snake_case constant, two dead
  functions — are fixed at the root, the dead code deleted);
  the Button Board quick toggle gets its own `layout-template`
  icon and, in the topbar, moves to just before the mode switch;
  the RemoteShell Run button spins and locks while a run is in
  flight; a cloned tree's JS items launch again (the launcher
  now searches cloned trees too); URL creates can no longer pick
  up a stray folder icon (the picker re-derives the icon from
  the Type at submit time); the help ring's gradient angle
  actually rotates on hover and the Welcome modal drags and
  resizes like every other modal (and inside clicks no longer
  close it); revealed secrets show the key icon AND the text;
  and top mode reaches parity with left — the visibility eye
  rides the below-item strip so app rows stay clickable, and
  navbar CRUD refreshes and highlights in place without F5.
  Full story: `notes/changelogs/CHANGELOG-v0.0.46.md`.
- **v0.0.45 — 90% scale, 2×2 visibility, full homepage boards**:
  the built-in scale rises to 90% and the left sidebar is
  anchored top+bottom so it always reaches the card's bottom
  inset (the 100dvh-under-zoom shortfall is gone); app
  visibility is a clean 2×2 — Homepage/Navbar × Logged out/
  Logged in — one shared grid control in Manage → Pages &
  sections AND the navbar eye modal, with the graying rule
  "grayed only when shown nowhere" (schema v26→v27, old
  backups migrate); the homepage Button Board renders the
  FULL boards grouped per tree through the /buttonboard
  renderer (no summary, no "Open full board"; visitors never
  receive Administrative data); new folders start with the
  folder icon, new URLs with none; logged-out visitors get a
  floating ? help button on the homepage (conic hover ring,
  modal with a usage video at /usage-video.mp4 — 0-byte
  placeholder in data/, replace it in the server's data dir);
  and a per-browser "Button Board" toggle in the navbar
  (localStorage only, never a Manage setting) shows/hides the
  homepage section for this browser. Full story:
  `notes/changelogs/CHANGELOG-v0.0.45.md`.
- **v0.0.44 — 80% scale, Japanese/English UI, no white pages**:
  the whole app renders at the built-in 80% scale; every visible
  string renders in English or Japanese by the browser's language
  (one shared catalog, `i18n/catalog.json`, enforced bilingual by
  tests); top-mode trigger actions moved to a strip below the
  trigger (no blank slots, no scrollbar); clone modals select the
  prefilled name; the left sidebar remembers its scroll position;
  form errors land as toasts and any remaining error renders
  inside the app layout; anonymous visitors can't arm navbar
  drags; webapp rows gained a visibility eye (the Manage
  Pages & sections settings, in place); the node + modal defaults
  its Type to Folder at the top level / URL inside a folder; US
  spelling swept through all docs and UI strings. Schema
  unchanged (v26). Full story: `notes/changelogs/CHANGELOG-v0.0.44.md`.
- **v0.0.42 — drag the navbar itself, one-file database**:
  whole TREE sections and WEBAPP links in the navbar now drag
  to reorder (confirm modal + Undo, writing the same registry /
  app order Manage edits; the Manage page follows live); the
  trash/undo entries moved INTO admindash4.json (schema v26 —
  a backup is now complete by construction, and old
  trashcan.json files import themselves on boot/restore);
  "Backup now" lands on the Backups page instead of a dead
  URL, and the Backups page has its own button; creating the
  first Kanban board from the empty state no longer
  white-screens; hovering the topbar no longer sprouts a
  scrollbar or shifts the layout; navbar row clones ask
  first; the left navbar gains an Open all / Close all trees
  toggle and a separator line after My Bookmarks. Full
  story + the data-directory inventory:
  `notes/changelogs/CHANGELOG-v0.0.42.md`.
- **v0.0.41 — History/Backup restore actually restores**:
  the system backup behind each History row was taken AFTER
  the change it described, so "Restore folder" put back the
  state WITH the change (Figa's renamed kanban board stayed
  renamed, and the restore appeared to re-log the rename).
  Mutation backups are now taken BEFORE the write and
  stamped with the change's description; restores stamp
  their own safety backup the same way, so a restore is
  itself undoable and the newest History entry describes
  the restore. A restore matrix (3 mechanisms × 12 app
  areas) proves every area returns byte-identical. Also:
  the kanban board Delete button is always in the subnav
  and the LAST board can be deleted (friendly empty state);
  the kanban subnav floats like CopyPasta's; rename modals
  select the whole name; navbar rows have their clone
  button back (and My Bookmarks list clone works again);
  adds inside closed folders reveal reliably; navbar
  deletes flash red first; History minidiffs highlight the
  changed values in light yellow. Schema unchanged (v25).
  Full story + matrices: `notes/changelogs/CHANGELOG-v0.0.41.md`.
- **v0.0.40 — undo everywhere, verified through the real UI**:
  the v0.0.39 kanban card fix had only been proven at the HTTP
  layer — kanban.ts discarded the undo headers its own fetches
  returned, so the second card on a new board still saved with
  no Undo. Every app's mutations were re-swept by driving the
  actual UI (kanban card/column edit, clone, move and COLOR;
  board post edit/clone/pin/protect/move; widget edit/move/
  pin/protect/toggles; CopyPasta edit/duplicate/favorite/
  protect/upload; RemoteShell create/edit; tree move/cleanup;
  and — new in this release — Manage saves: site settings,
  Pages & sections, shortcuts, AD settings, theme default,
  user create/edit/clone, ButtonBoard tag add + autosort,
  DNS/DHCP saves). The Kanban toolbar/board-list rows no
  longer touch (the subnav's flex never applied — its
  stylesheet wasn't loaded). The "Searching:" scope label
  moved below the search box and is hidden unless a new
  Manage setting enables it. Navbar CRUD now preserves scroll
  + open folders and scrolls to + flashes the changed item.
  The History page refreshes itself in place when you change
  something from the navbar. Schema unchanged (v25). Full
  story + the verified mutation matrix:
  `notes/changelogs/CHANGELOG-v0.0.40.md`.
- **Real backend logging** (v0.0.30): `tracing` everywhere,
  `RUST_LOG=debug` by default in `./dev.sh` and in
  `docker-compose.yml` (overridable) — every request, every
  WinRM call, every cleaner step, every migration step, every
  backup/restore, every login. `./dev.sh` runs the server as
  `cargo run --bin admindash4` and no longer wipes the build
  cache on every start (`./dev.sh --clean` when you really want
  one).
- **Undo everywhere** (v0.0.30): deleting anything — a kanban
  card or column, a board post, a widget, a CopyPasta card (or
  all of them), a tree node, a shortcut, a RemoteShell host, a
  user, a backup — shows an **Undo** toast for 20 s. Undo puts
  the item back whole, same id, same place, same data. The
  mechanism is a server-side trash (`data/trash.json`,
  one-time tokens, `POST /api/undo/{token}`); Manage reset is
  the one exception — its undo path is the full backup it takes
  first.
- **True clone** (v0.0.30): a clone copies *everything* — every
  field, every flag (pinned, protected, color, tags, comments,
  secrets, icon, widget code) — regenerating only the id and
  the timestamp, disambiguating a colliding name with
  " (copy)". The board post clone and the CopyPasta duplicate
  used to reset pinned/protected to false; they don't any more.
- **Kanban, grown up** (v0.0.30): drag any card from anywhere
  on the card (not just the grip); **Contents** replaces
  Description — rich text (bold, color, …) in the board's own
  Tiptap editor, no new dependency; every card and every column
  can have a color (palette + picker); columns have an edit
  pencil (rename, color, clone — column-only, never its cards);
  Ctrl+Enter saves + closes; every change is in history and a
  deleted card restores from Manage history.
- **Widgets from a template** (v0.0.30): next to "+New widget"
  there is "+New widget from template" — pick one of the three
  shipped templates (Server time, Alert demo, Async demo) and
  the New-widget form opens pre-filled from the same seed
  constants the shipped widgets come from, so a template cannot
  drift.
- **CopyPasta** (v0.0.30, flash fixed v0.0.31, green glow v0.0.32, 1s v0.0.33): "open note content in a new tab"
  now opens the note's *content* as a URL (`google.com` → a new
  tab at `https://google.com/`; non-URL content gets a toast
  and no tab); pressing `c` glows the card that was actually
  copied GREEN for **1 second** (was 5s in v0.0.32 — Lock asked
  for 1s) — a green outer ring + halo + gentle green tint,
  alongside the toast. v0.0.31 made the old accent tint clearly
  visible (32% mix, linear fade, outline ring), but Lock still
  saw toast-only: two causes — the glow was still a blue tint
  that read as "selected" and faded by ~2 s, and under
  `prefers-reduced-motion` the code added no class at all. The
  green glow now shows even with reduced motion on (it fades
  opacity only, nothing moves); deleting a **protected** card,
  post or widget asks twice — the normal confirm, then "Are you
  really sure? It was marked as protected."
- **RemoteShell** (v0.0.30, Run confirm v0.0.31): Ctrl+Enter asks first ("Are you
  sure you want to run "…" on …?") and validates first when
  fields are missing — and since v0.0.31 the blue ▶ Run button,
  the subnav ▶ Run, plain Enter and saved-command ▶ Run rows
  all ask the SAME confirm (one shared `confirmAndRun` path);
  the Script block is typeable only when
  "Run as a script" is checked (Tab walks host → command →
  ▶ Run otherwise).
- **Cleaner, fixed where it hurt** (v0.0.30, Fetch DHCP fixed v0.0.31): the apps row
  ships **all off** and the Manage checkboxes do what they say
  now (the row used to claim "on" while the master flag hid the
  link, and the Homepage box flipped a flag no panel read);
  **Test connection uses the credentials on the page** — the
  draft values, no save needed — and a missing field is named
  on the page ("Username is empty — enter it in Step 0 ·
  Connect"); errors stay in a dismissable banner instead of a
  vanishing toast; the "subnet to ping" default is
  `192.168.0.0/24`; step 3 takes a real snapshot (fresh DNS +
  DHCP export + system backup) before creating anything, and
  the browser downloads a backup **before and after** the
  change. v0.0.31: **Fetch DHCP no longer fails on leases with
  no hostname** — null fields in real Windows data (null
  HostName, MAC, AddressState, reservation name/description,
  DNS name, PTR target) parse as empty instead of failing the
  whole fetch, on both the Rust and the PowerShell side; a
  fetch that does fail now says which fetch, which record and
  which field, in plain words, with no raw serde text. And the
  backend log is quiet now: `RUST_LOG=debug` means
  "admindash4 debug, third-party crates at WARN", so the
  winrm-rs SOAP chatter is gone unless you ask for it with
  `RUST_LOG=admindash4=debug,winrm_rs=debug`.
  v0.0.32: **Fetch DNS now enumerates every forward zone** on
  the server (it used to query only the two configured zones,
  so a zone whose name did not match them returned 0 A records
  while PTR found every reverse zone); the status line shows
  per-zone counts, and a configured zone that does not exist is
  named in plain words instead of silently returning 0. The
  baseline now stores the fetched records themselves (schema
  v20), which is what makes per-zone counts survive a reload
  and what the new **Excel backup** exports: a "Download Excel
  backup (.xlsx)" button on the cleaner page (DNS A / PTR /
  DHCP reservations / leases / Summary sheets), and the step-3
  confirm stays blocked until that download has happened, so
  you always have the records in hand before the first write.
  Running steps show a **spinner on the step row** — run-all
  spins every runnable step, a single run spins only that step,
  and every exit path clears it, so a spinner can never stick.
  v0.0.33: the spinner is now a **CSS ring** (the old ⟳ glyph
  was nearly rotationally symmetric, so its rotation barely
  read) plus a **determinate run-all progress bar** ("Batch
  step N of 9 running — … · N%", ending "Run-all done — 9 of
  9"); under reduced motion the ring pulses instead of
  rotating and the bar + text carry the progress. **Step 1
  ping is parallel now (v0.0.34)** — v0.0.33 chunked it 50 at
  a time but still pinged sequentially inside the batch, so a
  batch with dead hosts hit the 15 s WinRM kill (50 × (2 + ~3)
  ≈ 250 s worst case). Now a PowerShell 5.1 runspace pool
  pings up to `ping_concurrency` (default 20) at once, one
  probe per distinct IP, batches of 25, and the WinRM budget
  is **computed** from the settings (25 s at the defaults) so
  the arithmetic can never outgrow it; a killed batch saves
  its finished work and the next run pings only the remainder.
  Every other cleaner timeout was audited too (fetch 60 s,
  /24 scan 30 s, failover 60 s; RemoteShell's 15 s cap
  untouched). **Two Excel buttons (v0.0.34): Phase 1** ("Before
  starting — Download Excel backup") **and Phase 2** ("After
  running — Download DNS/DHCP Recommendations"), in the page
  AND in the floating "On this page:" navbar. Phase 2 is
  disabled until a step has run and says which steps it covers
  ("Covers steps 1, 2, 4"); re-running a step re-arms its
  pulse. **The suggestions workbook (v0.0.34)** is a colored
  working list: 13-column Summary + one sheet per step with
  findings, every row with hostname, IP, MAC, record type,
  zone/scope, current value, what is wrong, the exact value to
  create/fix, and Reviewed — Ctrl-F-able in Excel and in the
  Windows DNS/DHCP GUI — with action cells colored red =
  delete, green = create, blue = fix, amber = review
  manually. **The Excel backup button pulses amber** ("★ Save
  this first") once tests pass, settings are saved and a
  baseline exists, and stops once downloaded. And after the
  steps run there is a **second spreadsheet — "Download
  Suggestions (.xlsx)"** — Summary first, then one sheet per
  step with findings, each row with a reason, a suggested
  action (delete / fix / create stub / review manually) and a
  real Reviewed column, so it is the admin's working list.
- **Favicon** (v0.0.33, reworked v0.0.34): the tab icon is a
  plain PNG at a NEW URL, `/static/favicon.png` — v0.0.33
  fixed the wrong default (the Lucide "home" SVG) by moving
  to the real indigo ICO, but Brave still showed nothing
  while Firefox was fine. A decisive experiment in real Brave
  exonerated the ICO file itself (fresh and upgraded profiles
  both store it correctly), so the cause is a stale favicon
  mapping in a long-lived Brave profile — and the fix
  sidesteps it: a new URL forces every browser to fetch a
  fresh icon, and PNG is decoded identically everywhere. The
  ICO was also regenerated BMP-encoded (no PNG-compressed
  entries) and stays served at `/favicon.ico`. A schema step
  (v21→v22) rewrites the old default out of existing installs;
  custom uploads and deliberately picked icons are never
  touched. No cache clearing needed — just open the dashboard
  in Brave.
- **Autofocus everywhere** (v0.0.33, one deliberate override
  v0.0.34): every "New …" modal focuses its first field
  (Title / Label / Name / Username) when it opens — one
  shared rule, not per-modal patches — and the board composer
  focuses Title when Author is already filled, Author when it
  is blank. **CopyPasta new note** is the exception that proves
  the rule: it focuses the Contents field (`#cp-new-content`)
  so you type the note and Ctrl+Enter. **Kanban `n`** opens a
  new card in the first column (or creates a "To do" column
  first when there are none); **Widgets `n`** opens New Widget
  the same way; typing `n` in an editor just types `n`.
  **Search** (v0.0.34): Kanban, Widgets and CopyPasta each
  have their own filter (Kanban matches title + contents +
  tags, Enter jumps to the first match and opens it); `/`
  still opens the global search everywhere. **Tag
  autocomplete** (v0.0.34): one shared helper
  (`window.Ad4TagAutocomplete`) on every tag field —
  RemoteShell filter/host/group/command tags, Kanban card
  tags, Manage node tags, My Bookmarks tags, ButtonBoard tag
  editor — list on click, narrows as you type, Enter picks.
  **RemoteShell spacing** (v0.0.33): Maud emits no
  whitespace between sibling elements, so the Commands &
  scripts rows read "lsssh-key · command" — a literal space
  node now separates name and method, on command, host and
  group rows alike. **Links** (v0.0.34): the "Links are not
  shown in the navbar…" sentence was rendered twice (pages.rs
  AND links/mod.rs) — now once, after the heading. **My
  Bookmarks** (v0.0.34): the seed ships empty (the admindash3
  and cp/ defaults are gone); existing installs keep their
  own bookmarks. **Admin tree** (v0.0.34): the Administrative
  tree starts CLOSED on login (server no longer renders
  `open`, and app.ts only opens it on your click, remembered
  in localStorage); the Bookmarks tree still starts open.
- **ButtonBoard + home, live** (v0.0.30): the item editor now
  reads Title, URL, Comments, Secret, Icon picker, Launch
  widget; launching a widget updates "Recent widget activity"
  on home immediately (no F5), and the whole home page was
  swept for the same staleness (Links edits, clones, deletes —
  all live now).
- **Migrator guarantee** (v0.0.30): `admindash4-migrate`
  understands every schema from v11 to current, reuses the
  server's own steps, and never silently drops unknown fields —
  a file with unknown keys round-trips intact (tested).
- **Kanban modal, fixed** (v0.0.31): the New-card modal no
  longer shows two "Choose File" rows above the Contents
  toolbar — those were the Tiptap editor's own hidden Img /
  Attach pickers, revealed by a descendant CSS selector
  (`.kanban-form label input { display: block }`) beating the
  `[hidden]` attribute. The rule is now direct-child only, and
  `.tt-bar input[hidden]` is reinforced, so every editor
  instance is protected.
- **Schema v24.** The seed file ships at schema v11 and the
  server migrates it to v24 on first boot (23 steps in
  `backend/src/schema.rs`, `AD4_STEPS`). Do not trust any doc
  that says v7 — that was v0.0.6-era. v16→v17 adds the
  `dns_dhcp` section (the DNS/DHCP Cleaner config + run
  history) and turns the AD page's `cleaner_enabled` switch on.
  v21→v22 rewrites a stored `site.favicon_url` of exactly
  `/static/favicon.ico` (the v0.0.33 default) or empty to
  `/static/favicon.png`; any other value is never touched.
  v20→v21 rewrites a stored `site.favicon_url` of exactly
  `/static/icons/home.svg` (the old default) to
  `/static/favicon.ico`; any other value is never touched.
  v19→v20 stores the fetched cleaner records in the baseline
  (per-zone counts + the Excel export read from them).
  v22→v23 wraps a single-board kanban (`kanban.columns`) into
  `kanban.boards[0]` ("Main Board") for multiple boards; a
  backup taken before v0.0.37 restores and migrates the same
  way, and new backups round-trip the boards as-is.
  v23→v24 is registry hygiene: the tree registry (`tree.trees`)
  is made whole (both built-in trees guaranteed entries, in nav
  order, names filled in, Administrative marked logged-in-only)
  and `admin_bookmarks.lists` (per-user extra bookmark lists)
  is created empty when absent. It never renames a tree or
  moves a node — restoring the default tree NAMES is the two
  tree-affecting Manage resets' job.
  v17→v18 sets the AD/DNS master flag (`ad.ad_tools_enabled`)
  from the cleaner's enabled state. v18→v19 renames kanban
  card `desc` → `contents` and adds `color: ""` to every card
  and column. The same steps are available as a standalone
  binary, `admindash4-migrate`
  (`backend/src/bin/admindash4-migrate.rs`), which migrates a data file
  by hand and always leaves a `.bak-<timestamp>` backup next
  to it — and since v0.0.30 it guarantees unknown fields
  survive the migration.
- **All data lives in one file**: `data/admindash4.json` — one file
  to `vi`, one file to back up, one file to restore. The code is
  written so SQLite/sqlx can replace it later (see
  `backend/src/store.rs`). Importing admindash3 data is
  `scripts/import_admindash3.py` (see its header docstring).
  One exception to the one-file rule, new in v0.0.30:
  `data/trash.json` holds short-lived undo entries (20 s toast,
  5 min server TTL) — ephemeral, not user data.

## Seed data (verified against `backend/seed/admindash4.json`)

| Thing | Seed count |
| --- | --- |
| Bookmarks tree (`tree`) | 16 nodes |
| Administrative tree (`admin_tree`) | 16 nodes |
| Admin Bookmarks (per-user list) | 0 (the seed ships empty since v0.0.34) |
| Login users | 5 — `admin`/`admin` + `admin2`/`admin2` (admin group), `editor`/`editor` + `sas`/`operator` (power user), `none`/`none` (none group, read-only everywhere) |
| Domain users | 1 — `bob` (Bob). Note: `bob` the *domain* user is not a login user; the old login user `bob` was renamed to `sas` in v0.0.16 |
| Message-board posts | 1 (`Welcome!`) |
| Widgets | 3 (`clock001`, `alert001`, `async001`) |
| Apps in the registry | 8 (copypasta, remoteshell, board, widgets, kanban, links, buttonboard, dns-dhcp-cleaner) |
| Tags | 6 (`#dioxus`, `#docs`, `#rust`, `#tests`, `#ubuntu`, `#example`) |
| Kanban | 1 board ("Main Board") with 3 columns (To do / Doing / Done), 4 cards |
| CopyPasta items | 0 |
| RemoteShell | 2 groups (Example Linux: 6 commands, Example Windows: 2 commands), 0 jobs, no SSH key configured |

Board mutations (new post, edit, pin, delete, drag) need a login
since v0.0.16 (`require_login` in `backend/src/apps/board/mod.rs`);
reading the board does not. Widgets can be marked "Only show
when logged in" (`login_only`); a hidden widget is invisible to
visitors everywhere (list, nav, search) and shows to an admin as
a Disabled card with an enable/disable toggle.

## Start here

```bash
./dev.sh        # http://localhost:9999 (no Docker, no nginx)
```

Docker: `./Dockerfile_BuildContainer_from_cwd.sh`, then
`docker compose up -d` (app on :8080, nginx on :80 for the
`cp` / `remoteshell` hostnames — see `nginx/nginx.conf`).
Docker helpers (v0.0.77): `./docker-restart-containers.sh`
(down + up -d + ps), `./docker-stop-containers.sh` (down +
remove both containers, `./data` untouched), and
`./docker-upgrade-inplace.sh` (load-notes step 1 tags the
current image `admindash4:prev-…` and backs the whole
install up to `/opt/admindash4.bak.YYYYMMDD-HHMM` BEFORE
docker load/tar overwrite anything; the script reuses that
backup, diffs `docker-compose.yml` and warns if your edits
were overwritten, reminds you to upgrade all sync servers
simultaneously, recreates, then greps the startup logs and
shouts about any error/warning; rollback retags prev).
v0.0.78: **autosort + non-standard-URL toasts, AD4_MAIN_HOST
wears the navbar title, upgrade logging** — dragging an item
in an autosort tree (navbar/flyout/top-nav, ButtonBoard
tiles + folder modal) now toasts why it will not drag and
points at the tree's edit pencil; clicking a malformed /
non-standard stored URL still tries to open it and also
raises a copyable toast with the URL text and the item's
comments (normal and short-hostname links unaffected);
`AD4_MAIN_HOST` now also shows as this copy's navbar site
title (brand, page title, footers) while Manage and the
dataset keep the synced values; the Manage top section is
headed "Description" and version-history sentences are
stripped from user-facing text (EN+JA); the load-notes
paste blocks moved to the BOTTOM of the txt and the
toolchain line names the actual tar in /tmp;
`./docker-upgrade-inplace.sh` logs every run to
`./logs/upgradeslogs/YYYYMMDD-HHMM-upgraderesults.log`
(`logs/` gitignored; behaviour and exit codes unchanged).
Schema stays v38, no migration. See
`notes/changelogs/CHANGELOG-v0.0.78.md`.
v0.0.77: **history in your browser's language only, docker
helpers, expand-all closes first** — History descriptions
are stored in both languages (`{en, ja}`) and rendered in
the viewing browser's language only (the old bilingual
sync lines split at render; undo toast verbs localized
too); all changelogs moved to `notes/changelogs/`;
`restart-docker-containers.sh` renamed to
`docker-restart-containers.sh` with new stop/upgrade
siblings (above) and the load notes reordered into
highlightable `# 1. Load it / # 2. Start it / # 3.
Optionally install compile environment` blocks;
`AD4_MAIN_HOST` is a superficial per-copy override (Manage
shows it read-only, the synced Manage value is unchanged,
boot log prints it); the sidebar Open all/Close all button
now closes everything on the FIRST click when anything is
open (one click minimizes on a fresh load). Schema stays
v38, no migration. See
`notes/changelogs/CHANGELOG-v0.0.77.md`.
v0.0.76: **expanded posts, login restores the pinned
folder, sync-not-green banner** — each Message Board post
gains a "Show fully expanded" checkbox in its editor
(default off = one line, click to expand; on = the full
body shows in the list, `<details open>`); logging in after
pinning a nav folder open restores that folder and skips
the search autofocus (only in that case); an admin logging
in while sync is enabled but not green (conflict / peer
problem / needs setup) sees a banner at the top of home,
same place as the data-file error, linking to /sync.
Schema v37→v38 (posts gain `expanded`). CopyPasta and
Widgets restrictions deliberately untouched (Lock is still
thinking). See notes/changelogs/CHANGELOG-v0.0.76.md.
v0.0.75: **Message Board read/write = board admin (two
modes only)** — the leftover non-admin restriction layer on
the board (delete/protect/protected-edit/move admin-only,
edit author-or-admin) is removed, so sas/editor (power,
board read/write) see every icon and can delete any post,
protected included (second confirm kept); read-only
(none/none, anonymous) is view-only with writes refused.
Kanban column delete follows the same rule. The Manage →
Role access matrix alone decides. Schema stays v37, no
migration. See notes/changelogs/CHANGELOG-v0.0.75.md, notes/ROLE-ACCESS.md.
v0.0.74: **power = board+kanban only, schema upgrade
contract, sync conflict minidiff, navbar tree spacing** —
role defaults tightened (power writes only Message Board +
Kanban, none read-only everywhere; sas is power, new
none/none login; an untouched v0.0.73 matrix moves to the
new defaults, a customized one is kept); copying ./data
from any old version is a documented, tested contract
(schema v36→v37, garbage/newer versions refused untouched,
`notes/SCHEMA-UPGRADES.md`); a sync conflict now shows a
per-candidate minidiff since the last agreed version plus
an export-all-versions zip for manual diffing; left-navbar
tree heads pitch like the webapp rows. See
notes/changelogs/CHANGELOG-v0.0.74.md, notes/ROLE-ACCESS.md, notes/SYNC.md.
v0.0.73: **tree export/import zip + role ACL** — Manage
tree section gains Export tree zip / Import tree zip
(import over the selected tree with a confirm, or as a new
tree; both undoable, corrupt files rejected with no
change). Users belong to a group — **admin / power user /
none** — and Manage → Pages & sections → Role access is a
checkbox matrix per webapp: ticked = read/write, unticked
= read only, enforced server-side (403 on writes), admin
always read/write. Defaults preserve the old roles: sas
(none) is read-only for the navbar but can write the
Message Board. Second admin **admin2** seeded (and added
once on upgrade). Schema v35→v36; the matrix lives in the
dataset (`access` section) so it syncs, backs up, and
works in SQLite mode. Alt-drag divider clones renumber
DIVIDERnn correctly. See `notes/changelogs/CHANGELOG-v0.0.73.md`,
`notes/ROLE-ACCESS.md`, `notes/TREE-IMPORT-EXPORT.md`.
v0.0.72: **DIVIDERnn names + kind-change warning** —
choosing Type=Divider in an add form prefills the title
with the tree/list's next free hidden name (`DIVIDER01`,
`DIVIDER02`, …), grayed and selected: save as-is for a
plain line, type over it for a section label (every add
path: navbar/flyout/top-nav/ButtonBoard/Manage/My
Bookmarks; clones and stale forms are renumbered
server-side so numbers stay unique per tree/list).
Editing an item, changing its Type and clicking Save now
warns first ("Warning: format change from Folder to
URL…") with the real per-conversion impact (children
kept/hidden, URL removed, icon reset, code/widget kept
inactive); Keep editing returns with edits intact, no
warning on create or unchanged type, UI gate only (API
unchanged). Audit fix: My Bookmarks Folder -> URL no
longer deletes children. Schema stays v35, no
migration. See `notes/changelogs/CHANGELOG-v0.0.72.md`.
v0.0.71: **search filter row + tree icon editor +
tree-drag fix + divider rows** — search results gain a
sticky ALL/per-tree pill row (match counts, defaults to
the `DEFAULT_SITE_BOARD` tree, unset = ALL, tab-session
memory, inside the dropdown in both navbar modes so the
top bar never moves); the tree rename modal gains an
Edit tree icon button (picker expanded in-modal, saves
with Rename, Undo restores); tree drag reorder no longer
fails "out of date" when a tree is hidden from the navbar
(the navbar submits visible trees, hidden trees keep
their registry slots — same fix for app drag); dividers
are autosort section boundaries and real rows with a
hover pencil everywhere (navbar, flyout, top-nav,
ButtonBoard, Links), labeled only when the title is a
real one; env-var docs now say recreate
(`docker compose up -d app`), not restart. Schema stays
v35, no migration. See `notes/changelogs/CHANGELOG-v0.0.71.md`.
v0.0.70: **DEFAULT_SITE_BOARD exclusive + Manage section
moved** — when `DEFAULT_SITE_BOARD` names an existing tree
(e.g. `OR`), ONLY that tree starts open in the left navbar
(Bookmarks, Administrative, My Bookmarks and custom trees
start closed) and the home-page ButtonBoard shows ONLY its
board; unset/empty/unmatched = Manage navbar settings and
only the Bookmarks board at home. The `/buttonboard` page
still shows every board. Visibility/access still win (a
hidden or logged-in-only candidate: navbar falls back to
Manage, home panel shows no board with a muted note).
Stored sidebar state (including v0.0.69's) re-applies the
exclusive state once, then manual toggles stick. The Manage
"Default site board" section moved below the floating
subnav, formatted like the other Manage section text.
Schema stays v35, no migration. See
`notes/changelogs/CHANGELOG-v0.0.70.md`.
v0.0.69: **Sync floating subnav + DEFAULT_SITE_BOARD** —
the Sync page's badge, Sync on/off, sync-now icon, Check
peers now and Manage now sit in a real floating subnav like
CopyPasta's (the bar was never actually floating: its
`.cp-subnav` rules live in `pages.css`, which /sync never
loaded — measured `position: static`, 147px tall; now
sticky, controls grouped right with spacing, badge message
on its own row). New per-deployment environment variable
`DEFAULT_SITE_BOARD` (docker-compose.yml / dev.sh, commented
in both): if it names an existing tree, that tree starts
expanded in the left navbar and its ButtonBoard section
comes first on the home page, overriding the Manage tree
defaults; unset/empty/unmatched = Manage exactly as before.
It is **not synced** and never enters the dataset, history
or backups, so synced copies can each default to their own
site's tree (Site #1 `OR`, Site #2 `SW`). Manage shows the
override state at the top (admin-only, read-only, warning
for an unmatched or hidden tree). Schema stays v35, no
migration. Guide: `notes/SYNC.md`. See
`notes/changelogs/CHANGELOG-v0.0.69.md`.
v0.0.68: **Sync toggle + force-sync icon, hidden login
hints, Sync navbar follows the Cleaner, Cleaner before
Sync, search-result icons** — the Sync page badge row gains
a Sync on/off checkbox (the same switch as Manage → Site
settings → Enable Sync) and a force-sync icon that checks
peers immediately; the default-accounts / Windows
auto-login hint text no longer renders in the browser (it
stays in the source); while Enable Sync is off the Sync
navbar entry does not appear at all, exactly like the
DNS/DHCP Cleaner while its master switch is off; webapp
order is Button Board, CopyPasta, Message Board, Widgets,
Kanban, RemoteShell, Links, DNS/DHCP Cleaner, Sync,
Manage; search results show the item's icon in a fixed
slot at the end of the line. Schema v34 → v35 (order
renumber only). See `notes/changelogs/CHANGELOG-v0.0.68.md`.
v0.0.67: **home from short hostnames, Sync visibility,
autosort, redacted export, widget preview toggle** — the
brand home link leaves `cp/` / `remoteshell/` for the main
hostname (Manage → Site settings → Main hostname, or
`AD4_MAIN_HOST`; restart nginx to apply); Sync is a normal
webapp-registry row with the four visibility boxes, all
unchecked by default (`/sync` itself stays admin-only —
the boxes only show/hide the entry); autosort is per tree
(rename modal + Manage trees table) under Navbar and
ButtonBoard master switches, all ON by default, URLs first
then folders, display-only so manual order is never lost
(dragging pauses while a tree is autosorted);
`scripts/export-admindash4-json.py` writes a UUID-redacted
skeleton of the JSON or SQLite dataset for debugging;
new widgets hide their JavaScript preview by default
(existing cards unchanged); webapp order defaults to
Button Board, CopyPasta, Message Board, Widgets, Kanban,
RemoteShell, Links, Sync, Manage; and
`notes/MIGRATION-MAP.md` maps the coming database
migration. Schema v33 → v34, one migration. See
`notes/changelogs/CHANGELOG-v0.0.67.md`.
v0.0.66: **Sync gets its own page + SQLite storage mode** —
Enable Sync toggle in Manage → Site settings (AD/DNS pattern,
off by default; navbar Sync entry greyed and the Sync page's
fields grey/unclickable while off), the guided top-to-bottom
Sync page at `/sync` with a colour status badge, peer Remove
buttons, and storage as a choice: JSON (default, fully
supported) or SQLite (`data/admindash4.sqlite3`, one
transaction per save, JSON kept as a readable mirror export).
Sync works between copies in different modes. Schema stays
v33, no migration. Guides: `notes/SYNC.md`,
`notes/STORAGE.md`. See `notes/changelogs/CHANGELOG-v0.0.66.md`.
v0.0.65: **sync between copies** — run admindash4 on two,
three, or more machines (Docker hosts or dev.sh folders) and
keep one dataset: save anywhere and the others receive it in
seconds, logged-in users there get a press-F5 / auto-reload
notice, and divergent saves become a conflict an admin
resolves in the Sync page instead of a silent overwrite.
Off by default; a single copy behaves exactly like v0.0.64.
Schema stays v33, no migration. Operator guide:
`notes/SYNC.md`. See `notes/changelogs/CHANGELOG-v0.0.66.md`.
v0.0.64: the left-navbar header row (Close all / Button
Board / Toggle navbar) stays on one line at every sidebar
width; the login form is no longer rendered into every page
(it is fetched when the login modal opens and removed when it
closes), so Firefox no longer warns about password fields on
ordinary page loads — it still will while the modal is open
on http, which only HTTPS could change; long ButtonBoard
folder modals (30+ URLs) have exactly one scrollbar and sit
centered in the area right of the sidebar; `bash stop-dev.sh`
also tears down Docker (`docker compose down`,
`docker rm -f admindash4`, `docker rm -f admindash4-nginx`);
the CopyPasta expiry warning now recommends the Message
Board for anything permanent; and a full backend audit
hardened every write path (fsync-durable atomic writes,
backup restores pre-validated before the live file is
touched, duplicate-id repair in every tree/list, NUL
refusal, expiry whitelist). Schema stays v33, no migration.
See `notes/changelogs/CHANGELOG-v0.0.64.md`.
v0.0.63: each bookmark tree has "Show in navbar" /
"Show in buttonboard" switches (Manage > Pages & sections >
Bookmark trees; schema v33) — Bookmarks shows in both by
default, Administrative and My Bookmarks start hidden in
both. The ButtonBoard toggle in the navbar always reveals
the board when clicked; the Manage boxes set only the
default. The `cp/` / `remoteshell/` short hostnames no
longer redirect-loop (nginx redirects to the no-slash
routes; restart the nginx container to apply — no image
rebuild). See `notes/changelogs/CHANGELOG-v0.0.63.md`.
v0.0.62: the binary is STATIC now — built for musl with
vendored OpenSSL (`ssh2` with the `vendored-openssl` feature),
so it links no system libssl and no system libc at all, and
runs on any x86_64 Linux, Rocky 9 included, whichever host
built it. The v0.0.61 REMEMBER (recompile on the target, because
the binary linked the build host's libssl.so.3 or .so.4) is
superseded — the build script proves it with `readelf -d`
(no NEEDED entries at all) instead of hoping. The image ships
no libssl3/zlib1g any more (there is nothing left for them to
do). Build the release binary with the musl target — the build
scripts and dev.sh install it for you (`rustup target add
x86_64-unknown-linux-musl` + musl-gcc) — the full rule is in the
Dockerfile header and in `notes/changelogs/CHANGELOG-v0.0.62.md` §1–2. The image
is x86_64 only; see `docker-compose.yml` for the architecture
note.

## Read the guides

The guides in THIS zip live in [`notes/`](notes/): the system
administrator guide
[`notes/SYSTEM-ADMINISTRATOR.md`](notes/SYSTEM-ADMINISTRATOR.md)
and the exercise course in
[`notes/exercises/`](notes/exercises/README.md), plus
future-technology notes (sqlx / sqlite / postgres / react) in
[`notes/exercises/future/`](notes/exercises/future/README.md). The
per-release write-up for this version is
[`notes/changelogs/CHANGELOG-v0.0.78.md`](notes/changelogs/CHANGELOG-v0.0.78.md)
(v0.0.77 moved every changelog into `notes/changelogs/` to
keep the top level clean).
(Historical guides referenced by older changelogs — RUNBOOK,
WINDOWS-ACTIVE-DIRECTORY, FUTURE-IDEAS, importing notes — are
not part of this source paste; the facts that matter from them
are folded into the README and the administrator guide.)

## Find it fast (grep map)

The codebase is organized so one grep lands you on the owner of a
feature. Start points:

| You want… | Grep / file |
| --- | --- |
| Sync between copies (multi-instance) | `backend/src/sync.rs` (version tree, poll cycle, `/sync` page), guide `notes/SYNC.md`, harnesses `frontend/tests/v065-items.test.mjs` + `v066-items.test.mjs` |
| Storage modes (JSON / SQLite) | `backend/src/store.rs` (the seam: `write_value`, `switch_storage_mode`, `sqlite_write_value`), guide `notes/STORAGE.md` |
| A page or endpoint | `grep -rn "\.route(" backend/src/` — every router in one list |
| All routes at a glance | `backend/src/main.rs` (`router()`), plus `backend/src/apps/mod.rs` (one folder per webapp), `backend/src/panels/mod.rs` (home-panel registry), `bookmarks.rs`, `admin.rs`, `uploads.rs`, `ad.rs`, `prefs.rs` |
| Message board (posts, paging, search filter, Excel export, file attachments) | `backend/src/apps/board/mod.rs` (`export_xlsx`, `post_matches`, `file_attachments`, `MAX_FILE_ATTACHMENTS`) |
| The two tree lists (Bookmarks / Administrative) | data keys `tree` / `admin_tree`; rendering in `backend/src/layout.rs` (`menu_item`, `topnav`), editor in `backend/src/admin.rs` (`TreeSel`) |
| Migrating a data file by hand (old `admindash4.json` → current schema) | `admindash4-migrate` — `backend/src/bin/admindash4-migrate.rs`, `[[bin]]` in `backend/Cargo.toml`; reuses `AD4_STEPS` in `backend/src/schema.rs`, never re-implements a step |
| Reset (defaults / erase examples / empty trees) | Manage → Reset, the LAST section (`#manage-reset` in `backend/src/admin.rs`, routes `POST /admin/reset/seed` + `POST /admin/reset/erase-examples` + `POST /admin/reset/empty-trees`); DOUBLE confirm modals in `frontend/src/app.ts` (`form[data-ask-reset-*]`); seed helper `model::seeded_value`; harness `frontend/tests/reset-defaults.test.mjs` |
| The ButtonBoard page (tree visualizer) | `backend/src/apps/buttonboard/mod.rs` (`buttonboard_page`), routes `/buttonboard`, `/buttonboard/autosort`, `/buttonboard/tags*` in `backend/src/main.rs` |
| Search scope (which list is searched) | `backend/src/model.rs` (`SearchScope`, `SiteConfig::search_scope`, `search_scope_anon`, `search_scope_user`, `search_scope_toggle`), index built in `backend/src/pages.rs` (`search_index`) |
| Search-index refresh endpoint (after an edit) | `GET /api/search-index` (`pages::search_index_json`); re-fetched by `frontend/src/search.ts` (`EURefreshSearchIndex`) |
| Navbar position per login state | `backend/src/model.rs` (`SiteConfig::navbar_top`, `navbar_position_user`), cards in `backend/src/admin.rs` |
| Editor paste/save race (the submit gate) | `frontend/src/editor.ts` (`installSubmitGate`, `pendingUploads`); test `frontend/tests/v015-editor.test.mjs` |
| Board login gate (v0.0.16) | `backend/src/apps/board/mod.rs` (`require_login`); the seed operator account is `sas`/`operator` (schema step `ad4_v9_to_v10` in `backend/src/schema.rs`) |
| Widget login-only visibility | `backend/src/apps/widgets/mod.rs` (`visible_to`, `hidden_ids`, `all_hidden`); enforced in the panel, `layout.rs` nav items and `pages.rs` (`search_index`, home panel filter) |
| Widgets + the workbench + example widgets | `backend/src/apps/widgets/mod.rs` (`fn launch`); the example-widget seed constants (`CLOCK001_`, `ALERT001_`, `ASYNC001_`) live in `backend/src/model.rs` |
| Widget-callable API | `grep -rn "/api/widget" backend/src/` |
| Who is logged in / SSO / roles | `backend/src/auth.rs` (`Viewer`, `clean_remote_user`), env in `backend/src/config.rs` |
| Active Directory settings page | `backend/src/ad.rs` (`/admin/ad`) |
| DNS/DHCP Cleaner (page + API + pure logic) | `backend/src/apps/dnsdhcp/mod.rs` (`router()`, `dns_dhcp_cleaner_page`), `backend/src/apps/dnsdhcp/pure.rs`, `frontend/src/apps/dnsdhcp.ts` — Test connection sends the draft credentials from the page (v0.0.30); step 3 takes a snapshot + before/after backups |
| Undo (server-side trash) | `backend/src/trash.rs` (`stash` → `restore`, `POST /api/undo/{token}`), `frontend/src/app.ts` (`Ad4Undo` toast) — every delete stashes whole, Undo restores whole for 20 s |
| True clone rule | every `clone`/`duplicate` handler copies the whole record, flags included; harness `frontend/tests/true-clone.test.mjs` |
| Kanban contents (rich text) + color | `backend/src/apps/kanban/mod.rs` (`sanitize_html`, `scrub_span_styles`, `KANBAN_COLORS`), `frontend/src/apps/kanban.ts` (Tiptap via `window.EUEditor.mount`, color field), `frontend/src/editor.ts` (kanban-gated TextStyle + Color extensions) |
| Backend logging | `tracing` + `tracing-subscriber` (`backend/src/main.rs` `init_logging`, `log_requests` middleware); level from `RUST_LOG` / `LOG_LEVEL` via `backend/src/config.rs` (`log_level`, default `debug`); tags `[boot] [http] [migrate] [store] [backup] [auth] [cleaner] [remoteshell]` |
| dev.sh | `./dev.sh` — `cargo run --bin admindash4`, `RUST_LOG=debug` by default, `--clean` / `AD4_CLEAN=1` for a clean build |
| Primary JSON data (everything in one file since v0.0.28) | `backend/src/store.rs`, `backend/src/model.rs`, `backend/src/schema.rs` — widget history and backup metadata are sections of `admindash4.json` now (`widget_history`, `backup_meta`); the old `widget_history.rs` / `data/widget-history.json` are gone (the file is left on disk untouched on upgrade, never read again) |
| Playwright suite (admin / editor / public) | `frontend/playwright.config.ts`, `frontend/tests-playwright/` (README, `fixtures.ts`, `global.setup.ts`, `start-server.mjs`, `specs/<role>/`); `npm run test:playwright`; reuses the puppeteer-cache Chrome (see the config + suite README) |
| ¥ key = backslash (JP Mac keyboards) | `frontend/src/app.ts` (`isBackslashKey`, `eventShortcutKey`, `normalizeShortcutKey`), `frontend/src/search.ts` (first-character), help text in `app.ts` `SHORTCUT_ACTION_LABELS` + `backend/src/model.rs` `SHORTCUT_ACTIONS`; harness `frontend/tests/yen-key.test.mjs`, spec `frontend/tests-playwright/yen-key.spec.ts` |
| Hidden-app redirect + toast (no more bare 404) | `backend/src/pages.rs` (`hidden_app_redirect`, `hidden_app_redirect_why`), `frontend/src/app.ts` (`handleDeniedRedirect`); harnesses `frontend/tests/hidden-redirect.test.mjs`, `frontend/tests/ad-tools-master.test.mjs` |
| AD/DNS master flag (hidden by default) | data key `ad.ad_tools_enabled` (default false); switch in Manage → Site settings (`backend/src/admin.rs` `SiteForm.ad_tools_enabled`); gates in `backend/src/ad.rs` + `backend/src/apps/dnsdhcp/mod.rs` (`page_gate`); migration v17→v18 in `backend/src/schema.rs` |
| Nav (top bar / left sidebar), shell HTML | `backend/src/layout.rs` (`fn shell`, `fn topbar`, `fn topnav`) |
| Instant search (index, ranking, history) | `frontend/src/search.ts`, index built in `backend/src/pages.rs` (`search_index`) |
| Board / widget / nav behavior in the browser | `frontend/src/app.ts` (`boardViewFromPage`, `initWidgetWorkbench`, `checkTopNavFit`, `autofocusHomeSearch`) |
| Manage page (settings saves) | `backend/src/admin.rs` + `frontend/src/pages/manage.ts` (`submitManageForm`) |
| Per-user prefs (theme, board view) | `backend/src/prefs.rs` (`BOARD_PAGE_SIZES`) |
| Import admindash3 buttons/tags (into the Bookmarks tree by default since v0.0.37; `--target admin_tree` for the Administrative tree) | `scripts/import_admindash3.py` (idempotent, `.bak` backup first) |
| Kanban multiple boards | `backend/src/apps/kanban/mod.rs` (`boards_subnav`, `create_board` / `clone_board` / `delete_board`, `selected_board`), data `kanban.boards` in `backend/src/model.rs` (`KanbanBoard`), migration `ad4_v22_to_v23` in `backend/src/schema.rs`; undo kinds `kanban-board` / `kanban-board-new` in `backend/src/trash.rs` |
| Navbar "+" add + tree drag-and-drop | `backend/src/layout.rs` (`plus_new`, `menu_item` data attributes), create placement in `backend/src/admin.rs` (`new_form`, `NodeForm.after`), drag endpoint `POST /admin/nodes/{id}/drag` (anchor field `before`/`after`), frontend in `frontend/src/app.ts` (`initNavDrag`, `undoOptsForAction`) |
| A config knob (env vars) | `backend/src/config.rs` (`Config::from_env`) — every env var is read there |
| Why something changed | `notes/changelogs/CHANGELOG-v<version>.md` (one per release, all under `notes/changelogs/` since v0.0.77; this version: `notes/changelogs/CHANGELOG-v0.0.78.md`) |

## v0.0.19 site branding and offline developer toolchain

Manage → Site settings lets an administrator choose a built-in
local SVG icon or upload a PNG/JPG/GIF/WEBP/ICO favicon (2 MB
maximum, `MAX_ICON_BYTES` in `backend/src/uploads.rs`). The
selected image is used for the browser favicon and the top/side
navigation brand mark; the brand mark is constrained to a 20×20 px
box with `object-fit: contain`, so uploaded dimensions do not
change navbar layout. Uploads are stored under
`data/uploads/favicons/` and are included with the normal data
backup. The stored setting is `site.favicon_url`.

Two defaults to know (both easy to confuse):

- The **code default** for `site.favicon_url` is
  `/static/favicon.png` (`default_favicon_url` in
  `backend/src/model.rs`, changed by schema steps v20→v21 and
  v21→v22) — a fresh seed has no `favicon_url` key, so the
  brand mark is the PNG until an admin picks something else.
- `/static/favicon.ico` itself is the **generated default file**:
  `python3 scripts/make-favicon.py` draws it (indigo rounded
  square, dashboard glyph, amber dot) into `frontend/static/`
  together with `apple-touch-icon.png`; `frontend/build.mjs`
  copies `frontend/static/` into `dist/`, so it is served at
  `/static/favicon.ico` and at `/favicon.ico` (route in
  `backend/src/main.rs`). Generating it does not touch uploads:
  if an admin uploaded a favicon, `site.favicon_url` still
  points at the upload and wins.

The optional `admindash4_rustnpmenviron_<version>.tar` export
from `Dockerfile_BuildContainer_from_cwd.sh` includes the Node
executable, the npm CLI package and the npm dependencies it
needs, plus Bash/Fish environment helpers. Extract it into
`$HOME`. For Bash, run
`~/.local/admindash4-toolchain/enable-bash.sh` once (it appends
a managed block to `~/.bashrc`); for Fish, the archive places a
startup file in `~/.config/fish/conf.d/`, and (new in v0.0.60)
also generates `enable-fish.sh` next to it — run that once if
you want the same managed block in `~/.config/fish/config.fish`
instead of relying on the conf.d file. Then open a new shell
and check `cargo --version`, `rustc --version`, `node --version`,
and `npm --version`. The destination must use a compatible Linux
CPU architecture and glibc baseline. The archive includes the
npm command-line runtime and the user's `.npm` cache, not the
project's `frontend/node_modules`; run `npm ci` (or
`npm ci --offline` when the cache is complete) to restore
project dependencies. The export smoke-tests the staged copies
before tarring (`node --version` / `npm --version` from the
staging tree), so a broken staging fails on the build machine
instead of shipping a dead archive. (The export/restore steps were documented in the runbook
notes; the script itself is `Dockerfile_BuildContainer_from_cwd.sh`.)

The admin homepage now includes the same Recent widget activity
history shown on `/widgets`, directly below the Widgets list.




