# Sync between copies — the beginner guide (v0.0.69)

admindash4 can run on **two or more machines** (or two folders
on one machine) and keep **one dataset** between them. Save on
any copy and the others receive it within a few seconds.
People logged in on a copy that just received a change see a
notice — *"Data changed on … Press F5, or this page reloads
itself in 30s"* — with **Reload now** and **Stay on this
page** buttons. Nobody logged in is never notified.

Sync is **off by default**. A single copy that never turns it
on behaves exactly like v0.0.64: no checks, no traffic, no
new files.

**Not-green banner (v0.0.76).** When sync is enabled but not
in the green "In sync" state, an **admin** sees a banner at
the top of the home page after logging in — the same place
as the admindash4.json error banner — naming the state and
linking to `/sync`. It banners for **Conflict**, **Peer
problem** (with the peer's own error message), and **Needs
setup**; it does not banner while a check is merely running
("Syncing…" is transient), nor when sync is off or green.
It is not dismissible, exactly like the data-file banner:
it stands while the state stands and disappears by itself
once sync is green again. Power/none/anonymous users never
see it (the Sync page is admin-only).

This guide is the operator manual. The design rationale (why
it is built this way, for studying) is at the end, and the
code is `backend/src/sync.rs` — its module comment is the
short version of this page.

---

## The mental model in one minute

- Every save is a new **version** of the dataset. Versions
  form a family tree: each one remembers the version it was
  made from (its parent) and **which copy made it**.
- Normally there is one newest version and every copy
  fast-forwards to it. That is the whole happy path.
- If two copies save while they cannot see each other (one
  was off, the network was down, or both saved in the same
  few seconds), the tree **forks**. That is a **conflict**:
  nothing is overwritten anywhere, every version is kept,
  and an admin picks the winner in the **Sync page** (`/sync`)**. The
  pick then spreads to every copy by itself.
- Decisions use the family tree and content fingerprints
  (SHA-256 hashes) — **never clocks**. A machine with a
  wrong clock cannot overwrite a newer save.
- Copies **pull**: a copy only ever replaces its own file
  with a version it fetched and checked itself. No copy can
  write into another copy directly.
- Versions are **relayed**: if A talks to B and B talks to
  C, a save on A reaches C through B even if A and C never
  list each other.

## Topology: how copies should list each other

**Recommended: full mesh — every copy lists every other
copy.** With three copies A, B, C: A lists B and C; B lists
A and C; C lists A and B. It is a little more typing, and
any one copy can be off without slowing the others down.

A chain (A lists B, B lists C) also works because versions
relay through B — but if B is off, A and C stop hearing each
other until B returns. There is no hub to configure and no
copy is special; "hub" would just be a chain with a
favorite. Full mesh has the fewest surprises, so the
examples below use it.

---

## Setup (a): two Docker Compose hosts

You already have admindash4 running on both hosts and can
open both dashboards in a browser. Sync uses that same
address and port — no new port, no Docker changes.

1. On **host 1**, open **Manage → Site settings**, tick
   **Enable Sync**, and save — or open the **Sync page**
   (`/sync`) and tick **Sync on/off** at the top, beside the
   status badge; it is the same switch. (Sync is off by
   default; while it is off there is no Sync entry in the
   navbar at all — like the DNS/DHCP Cleaner while its
   master switch is off — and the Sync page's settings
   fields are grey and unclickable. Reach the page by its
   `/sync` address or the link in Manage.)
2. Open the **Sync page** (`/sync`) and read
   it top to bottom — it is written as this walkthrough.
   Type this copy's name (for example `kitchen-pc`).
3. Press **Generate a token**. Copy the token text.
5. In **Other copies**, add host 2's dashboard address,
   for example `http://host2:8080` (or `http://host2` if
   nginx serves it on port 80). The name column is just
   your own note.
6. Press **Test** on that row. Right now it will fail —
   host 2 does not have the token yet. That is expected;
   the error message tells you which part is missing.
7. Press **Save sync settings**.
8. On **host 2**, tick **Enable Sync** in Manage → Site
   settings and save, then open the **Sync page**. Name it
   (`office-pc`), paste the **same token**,
   add host 1's address (`http://host1:8080`), press
   **Test** — this one should say *Connection OK* — then
   **Save sync settings**.
9. Back on host 1, press **Test** again (should be OK now)
   or just **Check peers now**.

**Three hosts:** repeat per host; each lists the other two.
A lists B+C, B lists A+C, C lists A+B. Same token on all
three.

**First sync, what to expect:** if both copies hold
identical data (two fresh installs), they merge silently.
If they hold *different* data — the usual case when one has
your real bookmarks and the other is fresh — you get a
**conflict** on purpose: the fresh copy must never silently
overwrite the real one. Open the **Sync page** (`/sync`) on any copy,
look at the two candidates (each shows its site title and
item counts), and press **Keep this version** on the real
one. Every copy converges within seconds.

> Tip: to start clean, make the new copy's data identical
> first (restore a backup zip from the main copy), then turn
> sync on — no conflict question at all.

## Setup (b): two dev.sh copies on one machine

Each `dev.sh` copy needs its own folder and its own port
(the second copy: `PORT=9998 ./dev.sh`, for example; the
first keeps the default 9999).

1. Copy A: Enable Sync in Manage → Site settings, then the
   Sync page, name `dev-a`, generate a token, peer
   `http://localhost:9998`, save.
2. Copy B: Enable Sync, then the Sync page, name `dev-b`,
   paste the same token, peer `http://localhost:9999`, save.
3. Edit a bookmark on A. Within a few seconds B has it,
   and a logged-in browser tab on B shows the reload
   notice.

A third copy is the same again (`PORT=9997`), listing the
other two addresses; add its address to A and B as well.

---

## How to tell it is working

- the **Sync page** (`/sync`)** on any copy: *Sync is ON*, the current
  version (short id + which copy made it + when), the last
  sync activity, and a **Peer status** table — each peer's
  name, last check time, and result or error in plain
  language.
- **Recent sync log** at the bottom of the section, and
  `[sync]` lines in the server log, record every version
  registered, received, sent, merged, conflicted and
  resolved, with timestamps and direction.
- **History & backups**: every version a copy receives
  lands there as a described row ("Sync: received by sync —
  version … from …") with a minidiff, exactly like a local
  edit. Restoring that row undoes that sync.
- The real test: save something small on one copy (rename a
  bookmark), watch it appear on the other within ~5 seconds
  (the check interval; usually faster — copies nudge each
  other), with the reload notice in a logged-in tab there.

## Conflicts: what they look like, how to resolve

A conflict happens when two copies save different data
while they cannot see each other — one was off, the network
dropped, or both saved inside the same check interval.
**Nothing is overwritten, on any copy.** Each copy keeps
showing its own data; logged-in users get a conflict
notice; the **Sync page** (`/sync`) shows a red panel with
one card per candidate version — every tip, so a three-way
fork shows three cards.

Each card says which copy made that version, when, its site
title and item counts, which one this copy currently holds,
and — since v0.0.74 — a **minidiff**: the plain-language
list of what that side changed since the last version every
copy agreed on ("Added post '…'", "Edited widget '…'",
"Deleted kanban card '…'", role-access flips, user group
moves — the same describer as History, uncapped, first
lines shown and the rest behind "Show N more"). So Lock's
scenario reads exactly as it happened: container01's card
lists what admin1 added there, container02's card lists
what the other admin added there, and you pick with both
stories in front of you.

How the minidiff knows the starting point: each copy keeps
`data/sync/base.json`, the last dataset version it *knows* a
peer also held. The base only advances on proven agreement
(a peer reporting the same version, a fast-forward, an
identical merge, a resolution) — never on a purely local
save, so editing while peers are down cannot move your own
starting point. A peer can serve its base to a copy that
lacks the common ancestor's content. When no usable base
exists (a conflict carried over from before v0.0.74, a reset
identity), cards are compared against this copy's version
instead and the panel says so — it never invents an
ancestor. Attribution is by origin copy + the named
changes; the version tree does not record which user saved
(a post's own author field still shows in its title line
where the describer names it).

**Export all versions (zip)** on the conflict panel
downloads every candidate dataset as JSON plus
`conflict.json` metadata (origin, version id, timestamps,
parents, the minidiff lines) and the ancestor dataset when
held — for a manual `diff -u` before merging by hand.
Admin-only, and the zip contains passwords and secrets
exactly like `admindash4.json`: treat it like the data
file, delete it when done.

To resolve: open the **Sync page** (`/sync`) on **any** copy
(they all see the same conflict), compare the cards, and
press **Keep this version** on the winner. Confirm, and
every copy converges on it within seconds. The losing
version is **not deleted**: it stays in History & backups,
and restoring it there undoes the resolution (which then
syncs onwards like any other save).

With three copies the same rules hold: if A and C both save
while B is watching, B sees the conflict too (three cards
if all three diverged), and resolving on B fixes A and C as
well.

## A copy was off for a while

Just turn it back on. It checks its peers, learns every
version it missed, and fast-forwards. If somebody *also*
saved on the returning copy while it was cut off, that is
the conflict case above — a human picks, nothing is lost.
If a peer is unreachable, the local copy works completely
normally; the peer's row in the **Sync page** (`/sync`) shows the error,
and sync resumes by itself when the peer returns.

## Turning sync off, and removing a peer

Untick **Sync on/off** in the Sync page's floating subnav, or
**Enable Sync** in Manage → Site settings, and save. The
round **sync icon** in that subnav forces a check right
now instead of waiting for the next automatic one (it is
greyed out while sync is off or not set up yet).
That copy
stops checking peers and refuses sync requests immediately;
its data is untouched and it behaves like a single
admindash4 again. The other copies will show it as an
unreachable peer until you remove it from their peer lists
(or turn it back on — the version tree is kept, so it
resumes where it left off). Peers, token and identity are
kept while sync is off; disabling deletes nothing.

**Removing a peer:** every row in the Sync page's peer table
has a **Remove** button (with a confirm). This copy stops
checking that address; versions already received from it
stay — removing a peer is not an undo. The other copy is
not told, so remove this copy there too if it should stop
checking back. Re-adding the address undoes a removal.

## What syncs and what does not

**Syncs:** the whole dataset — bookmark
trees, Message Board, widgets, kanban, users and domain
users, AD settings, app visibility, tags,
CopyPasta cards, RemoteShell groups, DNS/DHCP config, My
Bookmarks. Yes, that includes user accounts and settings:
the copies are meant to be the *same* dashboard in several
places.

**Does not sync (yet):**

- **CopyPasta attachment files and uploads.** The card
  syncs; the file bytes under `data/copypasta/` and
  `data/uploads/` do not. A card created with a file on A
  shows on B, but downloading its file on B fails until the
  file exists there. For anything permanent, the Message
  Board (which syncs fully) is still the right home.
- **History snapshots and backup folders** — each copy
  keeps its own, which is what makes "restore to undo a
  sync" work locally.
- **Login sessions** — logging in on A does not log you in
  on B.
- **These sync settings** — token, peer list and identity
  live in `data/sync/config.json` on each copy, never in
  the dataset and never in backups. Enabling sync on
  one copy never switches it on anywhere else. The Enable
  Sync toggle in Manage → Site settings flips that same one
  flag — there is no second switch that could disagree.
- **Undo entries and widget console history** stay on the
  copy where they happened (the delete syncs; the Undo
  button belongs to the person who clicked it).
- **User preferences** (theme, board page size, panel
  layout) stay per copy — a theme is a per-device choice.
- **`DEFAULT_SITE_BOARD`** (v0.0.69, exclusive since
  v0.0.70) — each copy's default tree, set in that copy's
  docker-compose.yml / dev.sh environment. It is deployment
  configuration, never in the dataset, history or backups.
  See the next section.

## Upgrading syncing copies

Upgrade **all** copies to the same version at (about) the
same time, before turning sync back on between them: a
newer dataset schema is refused untouched by an older copy,
by design. `./docker-upgrade-inplace.sh` (v0.0.77) is built
for this — load-notes step 1 tags the current image
`admindash4:prev-…` and backs the whole install up to
`/opt/admindash4.bak.YYYYMMDD-HHMM` before anything is
overwritten (your rollback copy, compose edits included),
and the script reuses it, diffs `docker-compose.yml` and
warns on overwritten edits, echoes this reminder,
recreates the containers, and greps the startup logs for
errors before you go on. Rollback retags prev as latest.

`AD4_MAIN_HOST` is the same kind of per-copy setting as
`DEFAULT_SITE_BOARD` below: superficial, environment-only,
never in the dataset and never synced (v0.0.77 clarified:
Manage shows it read-only; the synced Manage main-hostname
value is unchanged). Each copy can point its home link at
its own hostname while sharing one synced dataset. Since
v0.0.78 that copy's navbar also shows the AD4_MAIN_HOST
value as its site title (brand, page title, footers);
Manage → Site title keeps the synced value, and the
dataset is still untouched.

## A different default board per site: DEFAULT_SITE_BOARD

Syncing copies share one dataset — but each site may still
want its own tree to be the one people land on. That is what
the `DEFAULT_SITE_BOARD` environment variable is for. It
names a tree, per deployment:

- **Site #1** (the OR office): in that host's
  `docker-compose.yml`, under the app service's
  `environment:`, set `DEFAULT_SITE_BOARD: OR` and recreate
  the app container: `docker compose up -d app`. A plain
  `docker compose restart` reuses the old container
  environment, so the variable silently never applies.
  (dev.sh copies: `DEFAULT_SITE_BOARD=OR ./dev.sh`.)
- **Site #2** (the SW office): the same, with
  `DEFAULT_SITE_BOARD: SW`.

Both copies keep syncing the same trees, posts and settings.
On Site #1 **only** the OR tree starts open in the left
navbar (Bookmarks, Administrative, My Bookmarks and every
other tree start closed) and the home-page ButtonBoard
shows **only** the OR board; on Site #2 the SW tree does.
The `/buttonboard` page still shows every board on both
copies — the restriction is the main-page panel only. The
variable itself never syncs — that is the whole point — so
neither site can overwrite the other's default.

The rules, exactly:

- The name must match an existing **site** tree (Bookmarks,
  Administrative, or a cloned tree like OR/SW). Matching
  ignores case and surrounding spaces (`or`, ` Or ` work).
  Per-user My Bookmarks lists cannot be named — they differ
  per user.
- Unset, empty, or naming no existing tree: the left
  navbar keeps the Manage tree settings, and the home-page
  ButtonBoard shows **only the Bookmarks board** (since
  v0.0.70; before that it showed every board). A name that
  matches nothing also shows a warning in Manage (below
  the floating subnav) and a `[boot]` warning in the
  server log — it is never a silent no-op and never an
  error page.
- The tree must be ticked **Show in navbar** / **Show in
  buttonboard** in Manage → Trees. Hiding a tree still wins
  over the override (Manage warns when that is the case),
  and logged-in-only trees stay logged-in-only. Exactly
  how a hidden/logged-in-only candidate degrades:
  - Hidden from the navbar, or logged-in-only while you
    are anonymous: the left navbar falls back to the
    Manage "Expanded by default" settings (it does not
    close everything around a tree you cannot see).
  - Hidden from the ButtonBoard, or logged-in-only while
    you are anonymous: the home-page panel shows **no
    board at all** (a short muted note says why) — never a
    substitute board. The same applies to Bookmarks
    itself when the variable is unset and Bookmarks is
    unticked from the ButtonBoard.
- The `/buttonboard` page always shows every board the
  viewer may see, whatever the variable says.
- Renaming or deleting the named tree makes the override
  stop matching (clean fallback); creating/renaming a tree
  to the named value starts applying it — no restart needed
  for either, because resolution reads the live registry.
  Changing the variable itself needs the app container
  recreated — `docker compose up -d app`, NOT a plain
  `docker compose restart` (restart reuses the old
  container environment; the variable is read once at
  startup, like every environment variable).
- A browser that had already stored its sidebar open/closed
  state (including under v0.0.69's additive model) gets the
  exclusive start state applied **once** — only the named
  tree open; after that, opening/closing trees sticks,
  like every other tree. Changing the variable to a
  different tree applies that tree's exclusive state once.
- Manage shows the state below its floating subnav
  (admin-only, read-only, formatted like the other Manage
  section text): whether the override is set, which tree
  is effective, what starts open/closed, which single
  board the home page shows, and where it came from.

## Cloning a whole data directory

If you copy an entire `data/` folder to a new machine, the
clone shares the original's sync identity, and sync
refuses to talk to itself ("same sync identity" error in
the **Sync page** (`/sync`)). On the clone, open the **Sync page** (`/sync`) and press
**This is a copy — give it a new identity**, then check
peers. If its data differs from the others you will get a
conflict to resolve; if identical, it merges silently.

## Is it safe? When does a change appear? Who gets the countdown?

The Sync page itself answers these in its Step 3 section;
the short version:

- **Guaranteed:** versions carry parents + content hashes
  (clocks never decide); a received version is validated
  before anything changes; the current state is backed up
  first and History shows the sync (restoring that row
  undoes it); applying is atomic — one temp+rename write in
  JSON mode, one SQLite transaction in SQLite mode. Two
  copies saving different things while cut off from each
  other overwrite **nothing**: a human picks the winner.
- **Not guaranteed / honest limits:** simultaneous edits to
  *different* items on different copies still fork (the
  granularity is the whole dataset); the token and dataset
  travel over plain HTTP on the LAN; attachment files do
  not sync (below). No system is "100% safe" — sync is also
  not a backup, because a delete syncs too.
- **When:** the saving copy nudges the others immediately
  and every copy checks peers every few seconds (5s
  default), so a menu item added on one copy normally
  appears on the others within seconds. F5 is only about a
  browser already showing the old page.
- **Countdown:** only when sync is enabled **and** the
  browser is logged in — toast with Reload now / Stay, and
  unsaved Manage work is never yanked. Logged-out visitors
  get no toast; they see new data on their next load/F5.
- **Storage modes:** copies may mix JSON mode and SQLite
  mode (Manage → Site settings → Storage). The dataset
  syncs, not the file, so switch copies one at a time.
  See `notes/STORAGE.md`.

## Honest limits

- **Plain HTTP only.** Peer addresses must be `http://…`
  (the dashboard's own address). The token and the dataset
  travel unencrypted on your LAN — the same stance as the
  rest of this homelab app today. Do not expose sync (or
  the dashboard) to the internet.
- **Keep copies on the same admindash4 version.** A copy
  refuses data whose schema is newer than it understands
  (nothing is mangled; the **Sync page** (`/sync`) says to upgrade).
  Upgrade all copies together.
- **Sync is whole-dataset, not per-field.** Two people
  editing *different* bookmarks on different copies at the
  same moment still fork the dataset and need one conflict
  resolution. For a homelab this is rare and safe; merging
  field-by-field is what a future database version is for.
- **Unsaved work is never yanked.** If a browser has
  unsaved Manage changes or an open edit dialog when a sync
  lands, its notice has no countdown — it reloads when the
  user presses F5. If they then save, that save is based on
  the pre-sync page; if it forks, sync surfaces a conflict
  rather than overwriting.
- **The token is a shared password.** Anyone with it and
  network reach can read the dataset from a copy. Generate
  a long one (the button makes 48 hex characters) and treat
  `data/sync/config.json` like a credential file.
- Versions are remembered forever (the family tree is
  small — one entry per save). There is no pruning yet.

---

## Design rationale (for studying)

**Why HTTP to the dashboard port, not SSH?** SSH would need
key pairs generated and installed per host, an sshd reachable
from inside each container, and knowledge of file paths on
the other machine — three new things for a beginner sysadmin
to get wrong, and a Docker container usually cannot reach
its host's files at all. A helper binary is another artifact
to install and keep version-matched. The dashboard port
already works from every browser on the LAN; sync rides it,
configured entirely from the GUI. The client is a small
hand-rolled HTTP/1.1 reader in `sync.rs` — no new dependency
to keep alive for ten years — at the honest cost of no TLS
and no redirects.

**Why a version tree, not "newest timestamp wins"?**
Timestamps lie (clock skew, restored backups, hand edits)
and "newest wins" silently destroys the loser's save. The
tree makes the three real cases explicit: fast-forward
(one tip ahead), identical (merge automatically), forked
(human chooses). The origin recorded on every version —
which copy, its counter — is what lets a conflict panel say
*"the version from office-pc at 14:02"* instead of showing
two anonymous files.

**Why is sync state outside `admindash4.json`?** Identity,
token and peer list differ per copy by definition; putting
them in the synced file would propagate one copy's settings
to all the others. And `data/sync/` is a subdirectory
because backups sweep top-level `data/` files — the token
must never ride in a backup zip.

**Why are four JSON sections excluded from sync?**
`backup_meta` (which backup folder *this* copy last wrote)
would make every save look like two changes and ping-pong
forever. `widget_history` is console telemetry appended
constantly — syncing it would toast every user per console
line. `trash` holds Undo entries belonging to one user on
one copy. All three are preserved locally on every apply;
everything else syncs.

**Why pull, and why validate before applying?** The
receiving copy fetches, then proves the candidate loads
(the same validation a backup restore uses: parses, schema
understood, fits the model) and that its content hash
matches the advertised metadata, backs up its current
state, and only then swaps the file atomically
(temp + fsync + rename) under the store's write lock. A
corrupt, hostile or too-new dataset is refused with the
live file untouched.

**Where this goes next:** attachment-file sync, then the
database. The version-tree model survives both: a database
backend would sync rows under the same lineage rules.
