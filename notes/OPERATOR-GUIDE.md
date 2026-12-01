# Operator Guide — admindash4 v0.0.31

How to use the dashboard in the browser. No code knowledge needed.

## The nav (top bar or left sidebar)

The nav defaults to the **left sidebar** (since v0.0.13). There
is a **toggle button** in the nav itself (layout icon, hover it
for a hint) that switches top/left immediately, without a reload,
even before you log in. Your choice is remembered in this browser
(localStorage `ad4_nav_position`); if you never chose, the server
default from Manage is used. Manage → Site settings can also set
a different position for logged-in users
(`navbar_position_user`).

**Top mode, left to right:** **Bookmarks ▾** (the public
navigation tree as a dropdown; the root menu drops downward,
nested items open as flyouts to the **right**), **Administrative
▾** (logged in only — the admindash3 links, red-tinted, with
add/edit/delete/pin), **enabled apps** (CopyPasta, RemoteShell,
Message Board, Widgets, Kanban, Links, Button Board in registry
order — there is no "Home" link; the admindash4 brand at the far
left is the home link), each with its own icon — on a narrow
window the apps shrink to icons only (hover an icon for its
name) — then a filler, the **search** box at the **right end**
of the bar, close to Login (home page only, see below),
**Manage** (editors/admins, logged in), and **Login** / your user
chip. On a narrow window (below ~860 px) the apps and bookmark
menus collapse into a single **Menu** (hamburger) button and the
bar stays one row tall. Every icon button in the bar has a
mouse-over hint explaining what it does.

**Left mode:** the sidebar holds, in order: the brand on the
first row and the **Toggle** button (labelled, with the collapse
button at the right end of its row) on the second row, the
Bookmarks list (auto-expanded), the Administrative list when
logged in, **My Bookmarks** (your own bookmarks, same styling as
the other two trees), all enabled apps with icons, a Search
button on the home page only (it scrolls the hero search at the
top of the main content into view and focuses it — the search
itself lives in `<main>`, not in the sidebar), and Login / your
user chip at the bottom. Clicking the collapse button shrinks
the sidebar to a 64px icon rail in which every icon sits on one
straight vertical line. The sidebar can also be dragged wider
from its right edge (v0.0.27). Whether the sidebar is collapsed,
and which trees were expanded, is remembered in localStorage
and restored on the next visit (v0.0.27).

There is no clock, theme picker, `?` button, or AD link in the
top bar any more: the clock lives in the Server time widget, the
theme picker and the shortcuts table live on the Manage page,
and AD is configuration in Manage only.

The nav highlights the page you are on: the matching link gets
an accent background in both top and left modes — home, Board,
Widgets, Links, Kanban, CopyPasta, RemoteShell, Button Board,
and Manage. The brand itself is the exception: on the home page
it gets only the soft tint, never the blue underline — the
underline belongs to the nav links. `/help` has no nav link, so
nothing is highlighted there; that is correct.

Only apps that are enabled appear in the nav. If an app is
missing, an admin has probably disabled it — see "Pages &
sections" under Manage below. A disabled app's URL redirects
you home with a toast naming the app (since v0.0.29 — no more
bare 404). An app hidden from visitors shows to a logged-in
user in muted grey with a "Hidden from visitors" tooltip —
never a "hidden" pill.

> How to test: open `/` logged out and logged in; check the
> Bookmarks dropdown opens nested flyouts to the right,
> Administrative only appears when logged in, My Bookmarks
> appears in both nav modes, and every enabled app is in the
> bar; click the toggle button and watch the nav move left
> immediately, then back. (Real pointer/hover check still open —
> see [TODO.md](TODO.md).)

## Navbar position (top / left)

Manage → Site settings → **Navigation position**: two cards,
**Top** or **Left** (the default). Selecting a card saves the
system default **and** applies it immediately in this browser
(no reload). The toggle button in the bar (or in the sidebar,
in left mode) does the same thing for this browser only.
Toggling is **silent** — no toast appears (a failed save still
shows an error toast).

## Home — Message Board, Widgets, Links

The home page (`/`) shows the **Message Board** panel and the
**Widgets** panel by default. Links is one Manage tick away
("Shown on Homepage"). There is no ButtonBoard section on the
home page any more — the old ButtonBoard data became the
Administrative tree, and the ButtonBoard is now its own page
(`/buttonboard`, see below).

## Button Board (`/buttonboard`)

The ButtonBoard page visualises the **Bookmarks** and
**Administrative** trees as groups of button cards (title +
`#tags`, long titles truncate with an ellipsis, full title in a
tooltip). Clicking a button opens its link **in a new tab**.
Clicking a button's title opens a modal with the full metadata
— Title, URL, Comments, and secrets (shown only when logged
in, in **red** since v0.0.36) — matching the admindash3
ButtonBoard; the modal is draggable and resizable in both
directions (v0.0.27). The item editor reads Title, URL,
**Comments, Secret, Icon picker, Launch widget** (v0.0.30 —
comments/secrets moved up above the launch-widget field, which
now sits below the icon picker). By default the board shows the
full board; Manage has a setting "Open full Board by default"
(v0.0.27). Since v0.0.36 the home page shows the full board by
default too — one grid, every button, in the same order as the
navbar shows them — instead of a subset behind "Show all".
The page also has a Tag Editor (`/buttonboard/tags`) and an
autosort toggle (`/buttonboard/autosort`).

## Message Board (`/board`)

One welcome post ships in the seed. Reading the board is public.
**Posting, editing, pinning, deleting and dragging need a login**
(since v0.0.16) — logged out, the New Post button sends you to
the login page. Press `n` for a new post; Tab goes Author →
Title → message; Ctrl+Enter saves. Drag a post to re-order it;
pinned posts stay at the top (dragging an unpinned post above a
pinned one is refused with a toast). Dragging was audited across
every board in v0.0.27 (MessageBoard, widget board, ButtonBoard)
so a drop on another post lands where you dropped it.
**Cloning a post clones it truly** (v0.0.30): pin and lock
(protect) survive on the copy, as do tags and the body — only
the id and the timestamp are fresh. The view controls —
single-line, posts per page, sort — stick in your browser
(localStorage when logged out, your server prefs when logged
in, v0.0.36), so a refresh keeps the board the way you left it.
Deleting a **protected** post asks twice: the normal delete confirm, then "Are you really
sure? It was marked as protected." **Undo:** every delete
shows an Undo toast for 20 s — click it and the post comes back
whole (v0.0.30, see "Undo" under Manage).

## Search

The search box is autofocused on the home page (both nav modes).
Type and the listbox opens instantly from a server-built index;
↑/↓ move, Enter opens the selected result in a new tab, Esc
closes. Your past searches are remembered in this browser
(`eu_freq` / `eu_recent`).

**Which list is searched** is a Manage setting per login state:
visitors search **Bookmarks** by default; logged-in users also
search **Bookmarks** by default (changed in v0.0.20 — it used
to be Administrative). A logged-in user can flip the scope from
the search box itself (Bookmarks / Administrative / Both);
Manage → Site settings can hide that toggle
(`search_scope_toggle`). When the scope is Administrative, the
logged-in search box turns **red** to say so. The scope label
("Searching: Administrative") sits next to the box and no
longer overlaps it (v0.0.27). When logged in, the search box
also appears in the navbar on the ButtonBoard page (v0.0.27).

**Returning from a result (v0.0.27):** open a result in a new
tab and come back, and the listbox is still open with your query
in it — and the query is fully re-highlighted, so you can just
start typing to replace it.

## Widgets (`/widgets`)

Three example widgets ship: **Server time** (`clock001`),
**Alert demo** (`alert001`) and **Async demo** (`async001`).
Each widget is a card with a **▶ Open Widger Launcher** button
(Lock's spelling, v0.0.17) that opens the JavaScript launcher
modal directly, and **▶ Run in sandbox...** — in v0.0.27
renamed **▶ Render view in sandbox iframe...** — which opens a
wider sandbox launcher modal. In that modal, **Preview** and
**Console** are at the top for everyone; logged out, those are
the only tabs; logged in, all tabs show.

A widget can be marked **"Only show when logged in"** (checkbox
in the widget modal). Such a widget is hidden from visitors
everywhere — list, navigation and search. Logged in as admin,
hidden widget cards show as **Disabled** with a disable/enable
icon to toggle them.

The widget workbench ("Run" area) lets you try widget HTML/CSS/JS
and see the console output. The **▶ Run** button runs the code
with real `alert`/`confirm`/`prompt`; typing in the editor only
logs (otherwise a popup would fire on every keystroke).

**+New widget from template** (v0.0.30): next to "+New widget"
there is "+New widget from template" — pick one of the three
shipped templates (Server time, Alert demo, Async demo) and the
New-widget form opens pre-filled from it (name, code, settings)
for you to edit and save. The templates come from the same seed
the shipped widgets do, so they cannot drift.

## Kanban (`/kanban`, v0.0.30)

Three columns ship (To do / Doing / Done) with four cards.
**Drag anywhere:** the whole card is the drag handle — grab
any part of a card (it lifts a little to show it) and drag it
up/down in its column or into another column. Buttons and links
inside a card still work as clicks; the ⠿ grip stays as a
visual hint. **Contents** replaces Description: a rich-text
field (bold, colour, …) in the same editor the board uses, and
the formatting shows on the card. **Colour:** every card and
every column can have a colour — pick from the palette or use
the colour picker; it shows as the card's left border + tint,
or the column header's top accent, in both themes. **Columns:**
each header has a pencil — rename, recolour, or clone the
column (cloning copies the column only, never its cards).
**Ctrl+Enter** in the card editor saves + closes. Every change
is in history, and a deleted card restores from Manage →
History. Deleting a card offers Undo for 20 s like everywhere
else.

## CopyPasta (`/copypasta`)

Notes and file sharing. Paste a note or an image (Ctrl+V), star
a card (gold star), protect one (lock), duplicate or delete it.
`c` copies the newest card (and the card that was copied gets a
soft highlight for ~2.5 s, v0.0.30); `n` opens a new card; `d`
opens the delete-all confirm. **"Open note content in a new
tab"** (v0.0.30) opens the note's *content* as a URL — a note
containing `google.com` opens a new tab at
`https://google.com/`; a note whose content is not a URL shows
a toast and opens nothing. (A URL *inside* the content still
has its own link button.) Cards update live between computers
(SSE — open it on two machines and watch a paste appear on the
other). Upload progress goes to 100% + "Ready"; Ctrl+Enter saves
and closes. Deleting a **protected** card asks twice (normal
confirm, then "Are you really sure? It was marked as
protected."); every delete offers **Undo for 20 s**.
`http://cp/` is a shortcut hostname for it (nginx). The
status lines — Total Size, Disk space, Live updates — sit in
the instructions paragraph below the subnav, not in the subnav
itself (v0.0.36); the All/Files/Notes filter you pick sticks in
your browser (localStorage), like the grid/list view and the
preview toggle already did.

## RemoteShell (`/remoteshell`)

Run commands on other machines. The wizard is three steps —
Where / What / Run — with Output on the first screen; Saved
hosts, Commands & scripts and Job history are collapsed sections
below. The seed has two example groups (Example Linux, Example
Windows) with 8 saved commands and no real hosts — replace them
with your own. Commands run over SSH (key or password) or
PowerShell/WinRM, with a 15-second timeout. **Ctrl+Enter**
(v0.0.30) asks first — a confirm modal naming the command AND
the host — and validates first when fields are missing (same
message as the ▶ Run button). **The Script block is typeable
only when "Run as a script (multi-line, one session)" is
checked**; otherwise the command is a one-line input you Tab
through (host → command → ▶ Run). `http://remoteshell/`
is a shortcut hostname. See [REMOTESHELL-MODEL.md](REMOTESHELL-MODEL.md)
for the model and the password rule.

## DNS/DHCP Cleaner (`/dns-dhcp-cleaner`, v0.0.30)

Logged-in only. The web version of the PowerShell cleanup
script: 11 steps in order, each with a Run button and results
rendered in place (filterable tables). Steps 1, 2 and 4–10 only
read. **Step 3 is the only step that writes** — it creates stub
DHCP reservations for DNS entries that have none — and it only
writes after a **dry-run you review**, a confirmation modal
where you **type the scope** and check **"I have a
backup/snapshot of DHCP & DNS"**, and then creates items one by
one (a failure stops the batch; the failover replication runs
once at the end, only if everything applied). **Before step 3
creates anything it takes a real snapshot** (a fresh DNS + DHCP
export plus a system backup), and the browser downloads a
backup **before and after** the change — two zip files in your
Downloads, and the run record keeps both backup stamps.
**Back up / snapshot DHCP & DNS before proceeding.** Step 11 is
information only (DHCP re-import + ADSI-Edit notes, never a
button).

Since v0.0.29 the page opens with **Step 0 · Connect** (domain,
admin test account, DC/DNS/DHCP servers, subnet to ping — all
marked required in red), then **Fetch DNS / Fetch DHCP**, and
only then do the steps unlock — each Run button is disabled with
a reason until its prerequisites are fetched. Fetch DNS
enumerates **every forward zone** on the server (v0.0.32 — it
used to query only the two configured zones, so a zone whose
name did not match them returned 0 A records while PTR found
every reverse zone); the status line shows the total **and**
the per-zone breakdown ("13 A records (example.local: 8,
other.local: 3, branch.local: 2)"), and a configured zone that
does not exist on the server is named in plain words instead of
silently returning 0. Running a step shows a **spinner on the
step row** until it finishes (run-all spins every runnable
step); a spinner can never stick — every exit path clears it.
Since v0.0.33 the spinner is a **rotating ring** (not the old
⟳ glyph) plus a **run-all progress bar** ("Batch step N of 9
running — … · N%"); with reduced motion on, the ring pulses
and the bar + text carry the progress. **Step 1 ping is
parallel** (v0.0.34): a PowerShell runspace pool pings up to
`ping_concurrency` (default 20) IPs at once, one probe per
distinct IP, batches of 25, with a WinRM budget computed
from the settings (25 s at the defaults) — a batch with dead
hosts no longer dies at 15 s, and if one ever is killed the
finished batches are saved and the next run pings only the
remainder. Before step 3 writes anything, download the
**Excel backup (.xlsx)** — the button sits next to the Fetch
buttons (DNS A / PTR / DHCP reservations / leases / Summary
sheets, from the stored baseline) and the step-3 confirm stays
blocked until that download has happened, so you always have
the records in hand — for the GUI cleanups too — before the
first write. Since v0.0.33 that button **pulses amber** with a
"★ Save this first" badge once the tests have passed and the
settings are saved, until you download it. Since v0.0.34 there
are **two Excel buttons, Phase 1 and Phase 2**, in the page
and in the floating "On this page:" navbar: Phase 1 is the
backup before starting; Phase 2 is the recommendations after
running, disabled until a step has run, and it says which
steps it covers ("Covers steps 1, 2, 4"). And after the steps
have run, a second button appears — **"Download Suggestions
(.xlsx)"** — Summary first, then one sheet per step with
findings, each row with hostname, IP, MAC, record type,
zone/scope, current value, what is wrong, the exact value to
create/fix, and a Reviewed column, with action cells coloured
red = delete, green = create, blue = fix, amber = review
manually — so the spreadsheet is your working list. A sticky
mini-navbar (Step 0 · Connect / Fetch data / Steps / Run history
/ Settings) follows you down the page. The "subnet to ping"
default is `192.168.0.0/24` (v0.0.30).

Settings live on the page itself (domain, sites, DNS/DHCP
servers with a Test connection button each, scan ranges,
scopes, WinRM credentials — the cleaner's own typed
username/password by default; check "Use the AD service
account from /admin/ad" to reuse the account from
`/admin/ad` instead, opt-in since v0.0.35). **Test connection uses the credentials
currently on the page** (v0.0.30): type a username + password
in Step 0 and click Test — no save needed, and the test never
saves. If a field is empty, the error names it ("Username is
empty — enter it in Step 0 · Connect") and stays in a red banner
until you dismiss it. Everything ships as a placeholder
(`example.local`, `dc01.example.local`, `192.168.0.0/24`) — replace
it with your real servers first. The page is off unless the
**AD/DNS master flag** (Manage → Site settings, "Active
Directory / DNS tools", off by default even for admins) AND the
apps row (which ships all off — check at least one box) AND the
AD page's "Enable DNS/DHCP Cleaner" switch AND its own "Enable
cleaner" switch all allow — a denial redirects home with a
toast naming the blocker. Full guide, including Lock's live-AD
test steps: [DNS-DHCP-CLEANER.md](DNS-DHCP-CLEANER.md).

## Manage (`/admin/tree`, also `/manage`)

Admins and editors only. Sections: **Site settings** (title,
favicon/brand icon, theme default, nav position, search scope
and scope toggle, flyout close delay, **Active Directory / DNS
tools** master switch — off by default, unlocks `/admin/ad`
and `/dns-dhcp-cleaner`), **Pages & sections** (the three
visibility columns per app — ButtonBoard is first by default
on a fresh install, v0.0.36; your saved order is never
re-sorted). While the master switch is off, the cleaner row's
three checkboxes are greyed out — clicking one tells you to
save the master switch first (v0.0.36), instead of silently
doing nothing. **Link tree** (the Bookmarks and
Administrative trees — drag nodes, move them between folders
with the Move button, rename or clone a whole tree, v0.0.27),
**My Bookmarks** (your tree, same editor), **Users**,
**Keyboard shortcuts**, **Theme**, **Backups / History**,
**Reset** (reset to #example seeded defaults, or empty the
three trees — each behind a confirm modal, backup taken first,
v0.0.29), **AD** (domain login), **Disk**.

- **Trees:** a tree can be renamed with its pencil icon and in
  Manage, and cloned whole (cloning "Bookmarks" makes
  "Bookmarks2", which appears as another tree in Manage).
  The tree editor has drag-to-move with a landing indicator and
  an "are you sure?" confirm (v0.0.27). The Edit Items dialog
  has a **Move** button to move a bookmark between folders
  (v0.0.27).
- **"New!" flags (v0.0.27):** a bookmark URL can be flagged
  "New!" by hand (a checkbox — editing a URL never flags it
  automatically). The flag lasts 72 hours, 1 week or 2 weeks
  from when it was saved, then unflags itself. The tiny "new"
  icon shows in the navbar and on the ButtonBoard.
- **Cleanup (v0.0.27):** the tree views have a search/filter
  for name / description / URL / hashtag. Seed data carries the
  hashtag `#example`, so filtering `#example` selects the seed
  rows and you can delete them all from a confirm modal.
- **Backups:** "Backup now" writes a timestamped folder; a
  download gives a zip; Restore (Manage path or a zip upload)
  snapshots the current state first, so a restore can itself be
  undone. Restoring an old schema file re-runs the migration on
  next load.
- **Undo (v0.0.30):** deleting anything — a tree node, a board
  post, a widget, a CopyPasta card, a kanban card or column, a
  shortcut, a RemoteShell host, a user, a backup — shows an
  **Undo** toast for 20 s (top right, with a draining bar).
  Click Undo and the item comes back whole: same id, same
  place, same data. Two quick deletes stack two toasts;
  refreshing inside the window brings the toast back with the
  time left. After 20 s the item stays deleted (the full
  history/backup restore is still there in Manage → History).
  Manage reset has no Undo toast — its undo path is the full
  system backup it takes first.
- **Unsaved changes:** clicking outside a modal with unsaved
  changes asks whether to discard them, and shows what changed
  (v0.0.27). **Escape** closes all modals, including the logout
  modal and the widget modal (v0.0.17).

## Login and AD

Log in at `/login` (seed accounts: `admin`/`admin`,
`editor`/`editor`, `sas`/`operator` — change these before
exposing the dashboard). Windows domain users can log in
automatically when the dashboard sits behind an authenticating
reverse proxy — see
[WINDOWS-ACTIVE-DIRECTORY.md](WINDOWS-ACTIVE-DIRECTORY.md).
That path is untested against a real domain controller; report
exactly what you see.

## Themes

One Theme section on Manage: one control applies live in this
browser **and** saves the site default. Visitors follow the OS
until they pick a theme; the saved theme never silently wins
over the site default.

## Keyboard shortcuts

Manage → Keyboard shortcuts lists every shortcut (key, action,
label, on/off). Shortcuts are editable by admins; a duplicate
key shows the error inline under the Key field. Keys are
case-sensitive (`G` fires on Shift+G, plain `g` does nothing).
On the CopyPasta page, the page-local keys win (`c` copies,
`n` new card, `d` delete-all) over any global shortcut on the
same key.
