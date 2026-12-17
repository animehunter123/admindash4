# admindash4 v0.0.67 — home from short hostnames, Sync visibility, autosort everywhere, redacted export, widget preview toggle

Schema **v33 → v34**, one migration (`ad4_v33_to_v34` in
`backend/src/schema.rs`). It adds the Sync row to the webapp
registry (all four visibility boxes off), puts the webapps in
the new default order, turns the autosort masters and every
tree's autosort switch ON, and leaves existing widgets'
preview behaviour exactly as it was. **JSON is still the
default storage**; sync and SQLite mode are untouched except
that the new fields sync like everything else (a v0.0.66 copy
refuses v34 data, as mixed versions always have).

Cargo: **356 passed** (348 baseline + 8 new), 0 warnings.
Frontend: build + `tsc --noEmit` clean. Harnesses in real
Chromium against real server processes: new
`frontend/tests/v067-items.test.mjs` **40/40**, v066-items
**46/46**, v065-items passed in the full battery; node
harnesses **207 files, effective 193 pass / 14 fail** —
the same 14 pre-existing failures as v0.0.66 (206 files,
192/14), plus the new v067 file passing.

**Heads-up, two visible changes on first load:** (1) autosort
defaults ON, so trees may *display* in a different order
(URLs first, then folders) — your stored manual order is not
touched, and one tick in Manage turns it back off. (2) The
Sync navbar entry starts greyed for admins until you tick
its visibility (Manage → Pages & sections → Sync).

## Reading order — smallest change first

1. **Webapp order** (`model::NAV_APP_ORDER` + the migration
   renumbering `order` fields) — one constant, one sort.
2. **Widget hide-JS-preview** (`apps/widgets/mod.rs`: the
   `hide_js_preview` field, form checkbox, one `if` in the
   list row) — the present-marker checkbox pattern again.
3. **Home from short hostnames** (`auth.rs` Host detection,
   `layout::home_href`, `model::canonical_home_url`,
   `nginx/nginx.conf`) — how the app knows it is being
   viewed through `cp` / `remoteshell`.
4. **Sync visibility** (`store::default_apps`, the migration,
   `layout::nav_apps`) — Sync stops being hard-coded and
   becomes a normal registry row.
5. **Autosort** (`model::autosort_nodes`, `layout.rs`,
   `apps/buttonboard/mod.rs`, `admin.rs`, `app.ts` drag
   guard) — one ordering function shared by navbar and
   ButtonBoard, two master switches, one switch per tree.
6. **The export script** (`scripts/export-admindash4-json.py`)
   — standalone Python, standard library only.
7. **notes/MIGRATION-MAP.md** — the database-migration map
   for the next round; no migration work this round.

## 1. The home button works from `cp/` and `remoteshell/`

The mechanism: the brand link was a relative `/`. On the
main hostname that is the home page, but nginx's short-name
server blocks redirect `/` back to `/copypasta` (or
`/remoteshell`) — that redirect is what makes `http://cp/`
useful — so "home" bounced straight back. There are exactly
two short-name blocks in `nginx/nginx.conf`: `cp` and
`remoteshell`.

Now the app knows when a request arrived through a short
hostname, two ways: the `Host` header is literally `cp` or
`remoteshell`, or nginx says so with an
`X-Admindash4-Short-Host` header (the two short blocks set
it; the default block clears it, so a client cannot fake
it through the main hostname). In that case the brand link
points at the **main hostname** as an absolute URL, e.g.
`http://admindash4/`. You tell the app that hostname in
**Manage → Site settings → Main hostname**, or per
deployment with the `AD4_MAIN_HOST` environment variable
(commented example in `docker-compose.yml`; the env var
wins, because synced copies may each have a different main
hostname while the site setting syncs with the dataset).
Bare `admindash4`, `admindash4:8080`, or a full
`https://…` URL are all accepted; paths/credentials are
rejected with an error in Manage. Until you set it, the
brand link from a short hostname goes to `/buttonboard`,
which proxies fine on every hostname — one click from home
instead of a bounce. On the main hostname (and in `dev.sh`)
nothing changes: the link stays `/`.

**To apply:** set Main hostname in Manage (or
`AD4_MAIN_HOST` in compose), then restart/recreate the
nginx container so the new header lines load — the config
is bind-mounted, no image rebuild.

## 2. Sync visibility — four checkboxes, all off by default

Sync is now a row in the webapp registry like
DNS/DHCP Cleaner, instead of a hard-coded navbar entry.
That one change gives it everything the other webapps
have: the 2×2 visibility grid in Manage → Pages & sections,
the eyeball hover modal in the navbar, drag ordering, and
the greyed-for-admins treatment. All four boxes start
**unchecked**, as asked — so anonymous and logged-in
non-admin users do not see a Sync entry at all, and admins
see it greyed (the "hidden from visitors" tell) until a
logged-out box is ticked. Tick **Navbar Logged-in** to show
it to logged-in users; it stays greyed in your admin nav
while both logged-out boxes are off, exactly like
RemoteShell. Deleting the row cannot make Sync public:
`default_visibility("sync")` is all-off too.

The safety line is unchanged and worth stating plainly:
**the boxes only show/hide the navbar entry. `/sync`
itself is admin-only no matter what is ticked**, because
the page displays the sync token — a non-admin who ticks
their way to seeing the entry just gets redirected to
login. The two Homepage boxes are stored like every other
webapp's, but Sync has no homepage section, so they
currently do nothing; the row's description in Manage says
so.

## 3. Autosort — per tree, plus Navbar and ButtonBoard masters

The model, reconciling "per tree" with "one for Navbar,
one for ButtonBoard": **effective autosort = master switch
for the place AND the tree's own switch**. Manage → Site
settings has the two masters (Navbar, ButtonBoard — the
ButtonBoard one is the same stored flag the ButtonBoard
page checkbox has always toggled, so that checkbox keeps
working). Each tree has its own "Autosort ON for this
tree" checkbox in its rename modal (hover pencil) and in
the Manage → Bookmark trees table (new Autosort column,
My Bookmarks included). New trees start ON; clones inherit
the source tree's switch.

Ordering, identical in navbar and ButtonBoard at every
level: **URLs (leaf items) first, sorted by title
case-insensitively, then folders, sorted the same way**.
It is display-only: sorting happens on a copy, the stored
manual order is never rewritten, so toggling autosort off
— per tree or master — brings your manual order straight
back. My Bookmarks keeps pinned items first, then the same
URLs-then-folders rule. The Manage tree editor always
shows manual order (that is where you edit it).

Drag-reorder: while a tree is autosorted in a place,
dragging it there is off (no grips on ButtonBoard, nav
rows stamped `data-autosort` so the drag never arms).
Dragging a sorted display would write a manual order out
of an arrangement nobody chose; turn autosort off and
dragging returns with the manual order intact.

Migration note: both masters and every tree switch default
ON, including flipping an explicit old `site.autosort:
false` to true — that is the "ON by default across the
website" ask; one tick in Manage (or the ButtonBoard page
checkbox) turns the ButtonBoard master back off.

## 4. `scripts/export-admindash4-json.py` — redacted skeleton export

For debugging/sharing a dataset's *shape* without its
contents:

```bash
python3 scripts/export-admindash4-json.py --data ../data/admindash4.json
# writes /tmp/admindash4-cleaned.json
```

Every value becomes a UUID; keys, nesting, and array
lengths are preserved, and `schema_version` survives
recognisably so skeletons from different versions diff
cleanly. Empty string and `null` stay as-is (they carry no
information, and empty-vs-set is useful shape). By default
the same original value maps to the same UUID within one
run, so you can still see that two fields referenced the
same id; `--unique` gives every value its own UUID.
UUIDs are fresh random each run. History snapshots next to
the data file are skeletonised too, under
`_export_history_skeletons` with their filenames redacted
(`--no-history` skips them). SQLite input works as well:
point `--data` at `admindash4.sqlite3` and the `sections`
table is read (read-only) and skeletonised the same way.
One honest limit, also in `--help`: keys are kept because
keys are the shape — normal admindash4 keys are field
names, but if you hand-edited personal text into a key,
check before sharing. The dataset itself is never modified.

## 5. Widgets — hide the JavaScript preview

Each widget card on `/widgets` showed the first line of its
JavaScript. There is now a **"Hide JavaScript from the
widget preview"** checkbox in the widget editor. New
widgets (including from-template) start with it ticked;
existing widgets keep showing their preview until you tick
it — the stored flag (`hide_js_preview`) is absent = show,
so the migration changes nothing for old cards. Only the
preview line hides; the widget still runs exactly as
before, and the flag rides backups/history/undo/sync like
every other widget field.

## 6. Webapp order

Default order is now exactly: **Button Board, CopyPasta,
Message Board, Widgets, Kanban, RemoteShell, Links, Sync,
Manage** — in both navbar modes, greyed entries keeping
their place. Manage is rendered after the registry as
always; the migration renumbers the registry `order`
fields to this sequence (DNS/DHCP Cleaner and any unknown
webapps keep their relative order after Sync). Order is
still yours to rearrange afterwards in Manage — this is
the new default, applied once by the migration.

## 7. notes/MIGRATION-MAP.md

The groundwork map for the coming JSON-to-database
migration (section storage vs true relational tables, the
four systems that assume one JSON value, sections by
difficulty, a safe order) is now in the repo at
`notes/MIGRATION-MAP.md`. No migration work was done this
round, and no path has been chosen yet.

## Schema v33 → v34

One migration, idempotent, unknown fields preserved:
adds the Sync registry row (all-off) if absent, renumbers
webapp order, sets both autosort masters true, fills
per-tree/My-Bookmarks autosort true where absent (explicit
false kept), drops a non-string `canonical_host` and
non-boolean widget `hide_js_preview`. New fields live in
the dataset sections, so backup/restore, history minidiff
(tree autosort and the site switches are named), undo
stashes (tree rename, trees table, site settings, apps,
widget edit), and sync all carry them without new code
paths. The seed file still ships at its old schema and
migrates up on first boot, as in previous rounds.

## Try first

1. Deploy, open the dashboard: check the navbar order and
   that trees display URLs-first. If you prefer your manual
   order, Manage → Site settings → untick the autosort
   masters.
2. Manage → Pages & sections → Sync: tick **Navbar
   Logged-in** so the entry shows for logged-in users.
3. Manage → Site settings → Main hostname: enter your main
   hostname (e.g. `admindash4`), save. Restart/recreate
   the nginx container, open `http://cp/copypasta`, click
   the admindash4 brand — it should land on the main page.
   Repeat from `http://remoteshell/…`.
4. Hover a tree pencil → rename modal → untick Autosort
   for that tree: manual order and drag grips return.
5. `/widgets` → New widget: the hide-preview box is
   ticked; save and confirm no JS line shows, then launch
   it. Edit an old widget and tick the box there too.
6. Run the export script against your data file and grep
   the output for a known title — it should not be there.

## Not verified in the sandbox

Real Docker/nginx and LAN short hostnames (no Docker here:
verified by config reading plus simulated `Host` /
`X-Admindash4-Short-Host` headers against the real server);
Firefox by eye; autosort drag-off felt with a real mouse;
the export script against a live SQLite-mode install's
database (tested against a synthetic sections database and
the seed); more than three syncing copies. The My
Bookmarks per-user vs admin-only decision is still open
and still not implemented either way.
