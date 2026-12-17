
# Importing — admindash3 and eudashboard2 data into admindash4 (v0.0.38)

Two Python scripts (stdlib only) move older dashboards' data into
admindash4. They go in **different directions** — picking the wrong
one is the main way to confuse yourself, so start with the table.

| | `scripts/import_admindash3.py` | `scripts/import_eudashboard.py` |
|---|---|---|
| Direction | admindash3 → a **live** admindash4 data file (merge) | eudashboard2 seeds → the admindash4 **seed file** (rebuild) |
| Use when | The admindash3 box has new/changed buttons & tags | The eudashboard2 seeds changed and the shipped seed must be refreshed |
| Writes | `data/admindash4.json` (in place, with backup) | `backend/seed/admindash4.json` (or `--out`) |
| Idempotent? | Yes — re-running is a no-op when nothing changed | Yes — output is rebuilt from base + sources each run |
| Examples | `examples/admindash3/` | `examples/eudashboard2/` |

Both scripts' header comments are the authoritative spec; this
guide is the map and the safety briefing.

## 1. admindash3 → live file (`import_admindash3.py`)

### The workflow

```bash
# on the admindash3 server, copy its JSON files down:
scp root@admindash3:/opt/admindash3/app/*.json ./admindash3-export/

# merge them into the running admindash4 data file:
python3 scripts/import_admindash3.py --from ./admindash3-export --data data/admindash4.json

# preview first, always available:
python3 scripts/import_admindash3.py --from ./admindash3-export --data data/admindash4.json --dry-run
```

### Inputs (in the `--from` directory)

| File | Required | What happens to it |
|---|---|---|
| `data_buttons.v3.json` | **Yes** | Groups → folder nodes, buttons → child nodes, merged into the target tree |
| `data_tags.json` | No | A JSON list like `["#rust", …]` — union-merged into the file's `tags` |
| `system_preferences.json` | No | `{"autosort": true}` → applied to `site.autosort` |
| `data_navbar.v2.json` | Ignored | Noted and skipped — the admindash3 navbar became My Bookmarks back in v0.0.3; that move is complete |

### Target tree

Default (since v0.0.37): **`tree`** — the Bookmarks tree, so
imported bookmarks are immediately searchable in the default
scope. `--target admin_tree` imports into the Administrative tree
instead (the v0.0.14–v0.0.36 default).

### Merge rules

- Groups and entries are **matched by title**: new ones appended,
  existing ones updated in place, identical ones left alone.
- A button whose value is `""` becomes a **divider** node.
- `hashtags` is whitespace-split; the leading `#` is stripped
  (node tags are stored bare — see ADMIN-BOOKMARKS.md §4).
- On update, **tags are unioned, not replaced** — tags the live
  file has that the source doesn't know about (notably the
  `example` seed-cleanup marker) survive a re-import.
- If the data file still has a legacy `buttonboard` section, it is
  converted to `admin_tree` first (mirroring the app's own
  v8 → v9 schema step) and the old key removed.
- Every other section of the file is carried through untouched,
  key order included.

### ⚠ Secrets warning

admindash3 `secrets` values are imported **verbatim** into nodes'
`secret` field, exactly as admindash3 stored them. If the source
files contain real passwords, they land in `admindash4.json` *and
its backups*. Treat both accordingly (this is the project's
plain-text homelab rule — see MEMORY.md — but an import is the
moment it surprises people).

### Safety built into the script

- The data file is backed up first, next to itself:
  `admindash4.json.bak-YYYYmmdd-HHMMSS` (skipped with `--dry-run`).
- The write is atomic (temp file + rename) and the JSON is
  re-parsed after writing.
- If nothing would change, nothing is written and no backup made.

### Example input

`examples/admindash3/data_buttons.v3.json` (shape — group name →
button name → object or `""`):

```json
{
  "Network": {
    "Router":  { "url": "https://router.example.local", "hashtags": "#network #infra", "comments": "Main gateway" },
    "Divider after router": "",
    "NAS":     { "url": "https://nas.example.local", "hashtags": "#storage", "secrets": "see password safe" }
  }
}
```

## 2. eudashboard2 → seed file (`import_eudashboard.py`)

### The workflow

```bash
python3 scripts/import_eudashboard.py \
  --eudashboard-seed /path/to/eudashboard2/backend/seed \
  --base backend/seed/admindash4.json \
  --out  backend/seed/admindash4.json
```

Defaults for all three paths are baked into the script (see its
`DEFAULT_*` constants) — check them before running; they point at
historical workspace locations, so pass the flags explicitly.

### Inputs

Required: `tree.json`, `config.json`, `posts.json`,
`widgets.json`, `kanban.json`.
Optional (used when present): `users.json`, `domain-users.json`,
`user-prefs.json`, `user-bookmarks.json`, `ad.json`.
The shapes are exactly the old per-file seeds — the copies under
`backend/seed/legacy/` are real examples, and
`examples/eudashboard2/` holds a small synthetic set.

### Rules (the v0.0.3 model — same as `schema.rs`, so re-importing and migrating agree)

- **Tree = the eudashboard2 tree only.** Before it replaces the
  base tree, any admindash3 (`Admindash3` → `/`) or `cp/`
  (`http://cp/`) nodes still in the base tree are **rescued** into
  My Bookmarks, deduped by URL.
- **My Bookmarks are not touched**, except that rescue and merging
  a non-empty eudashboard2 `user-bookmarks.json` (owners kept,
  deduped by `(username, url)`).
- **Site** = the eudashboard2 config with `site_title` forced to
  `admindash4` and base-only keys (e.g. `autosort`) kept; the dead
  per-section `*_hidden` flags are stripped.
- **Users:** `alice` is replaced by `bob` (role `user`); domain
  users are copied with `alice` dropped.
- The **`example` marker is carried** from the base onto rebuilt
  tree nodes, posts, widgets and kanban cards by id — the
  eudashboard2 sources never carry it, and a re-import must not
  strip it.
- admindash4-only sections of the base (apps, tags, copypasta,
  remoteshell, admin bookmarks, …) are kept verbatim.

### Known drift (read before being surprised)

The shipped seed's login users are `admin` / `editor` / `sas`
(since v0.0.16), but this script's user rules are the v0.0.3 model:
**a re-import re-adds a `bob` login user.** That is recorded,
deliberate-until-changed behavior, not a bug you discovered —
fix the seed's users after a re-import, or fix the script in the
open, with a changelog entry.

### The count assertions — why the examples won't "just run"

At the end, the script **asserts the real seeds' counts**:
tree nodes == 23, posts == 1, widgets == 2, kanban columns == 3
(the `EXPECTED_*` constants). The small files in
`examples/eudashboard2/` demonstrate *shape*, so a run pointed at
them fails those assertions by design. Run the script against the
real eudashboard2 seeds (or `backend/seed/legacy/`-complete data),
and treat an assertion failure on real data as "a seed changed —
update the constant deliberately", never as noise to delete.

## 3. After any import

1. Read the script's printed stats (groups added/merged, entries
   added/updated/unchanged) and sanity-check them.
2. Restart (live-file import) or boot the rebuilt seed, then run
   `admindash4 check` and compare the counts.
3. Click the imported items — title, URL, tags, comments, secret —
   in Manage and in search. Imports are exactly the kind of change
   the trash/history systems cannot undo item-by-item; the
   script's `.bak` file (admindash3) or git (seed) is your way back.

## Where to look in the code

| Topic | File |
|---|---|
| admindash3 merge, conversion, tag union | `scripts/import_admindash3.py` (`convert_entry`, `merge_tree`) |
| eudashboard2 rebuild, rescue, assertions | `scripts/import_eudashboard.py` (`main`, `rescue_admin_bookmarks_from_tree`, `EXPECTED_*`) |
| The schema steps both scripts mirror | `backend/src/schema.rs` (v1→v2 rename, v2→v3 rescue, v8→v9 ButtonBoard conversion) |
| Node/tag conventions the imports produce | `notes/ADMIN-BOOKMARKS.md` |


