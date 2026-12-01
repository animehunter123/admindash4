# Importing data into admindash4

admindash4 keeps **all** of its data in one file: `backend/seed/admindash4.json`
at build time, `data/admindash4.json` at runtime. There are no per-table
files any more (the old eudashboard2 `tree.json`, `config.json`, … are
kept under `backend/seed/legacy/` for reference only and are never
loaded).

There are two import scripts, one per direction. Both are Python 3
stdlib only — no `pip install` needed. Run them from the project root
(`~/workspace/work/admindash4/`).

## The two scripts

| You want to… | Run | It reads | It writes |
|---|---|---|---|
| Build the seed from scratch (first import, or full rebuild) | `scripts/import_admindash3.py` | admindash3 data + eudashboard2 seeds | `backend/seed/admindash4.json` |
| Re-import eudashboard2 changes into the existing seed | `scripts/import_eudashboard.py` | eudashboard2 seeds + the current `admindash4.json` as base | `backend/seed/admindash4.json` |

The example inputs both scripts accept live in this directory, under
`examples/` — byte-identical copies of the real files Lock gave us
(verified with `cmp`; see "How the examples were made" below). You
can point the scripts at `examples/` to try them without touching the
originals.

## 1. Merge admindash3 data into a live file

`scripts/import_admindash3.py` used to BUILD the seed from
scratch (v0.0.3). That job is done and the seed is committed, so
since v0.0.13 the script is the **merge tool Lock actually runs**:
it merges scp'd admindash3 JSONs into a live `admindash4.json`.

```bash
# on the admindash3 server, copy the JSON files down:
scp root@admindash3:/opt/admindash3/app/*.json ./

# then merge them into the running admindash4 data file:
python3 scripts/import_admindash3.py --from . --data data/admindash4.json
```

With no arguments it uses the current directory and
`data/admindash4.json`. **Use `--dry-run` first, and try it on a
copy of the data file before the live one** — the script writes a
`.bak-<timestamp>` backup next to the data file, but a dry run is
cheaper than a restore.

### What it reads

From admindash3 (`--from` directory):

- `data_buttons.v3.json` — the ButtonBoard. (v1/v2 are NOT inputs.)
- `data_navbar.v2.json` — present but NOT imported (the navbar
  nodes already live in Admin Bookmarks).
- `data_tags.json` — the tag list (union-merged).
- `system_preferences.json` — only `autosort` is used.

### What it does

- **Buttons → the Administrative tree** (`admin_tree.nodes`).
  Each group becomes a folder node, each button a child node
  (title / url / tags / comments / secret). Groups and entries
  are matched by title: new ones are appended, existing ones
  updated in place, identical ones left alone (so re-running is
  a no-op). `--target tree` merges into the public Bookmarks
  tree instead — that is almost never what you want (it would
  publish the admin buttons to visitors); the default is
  `admin_tree` since v0.0.27, when the old default (`tree`)
  was caught duplicating all 7 groups into Bookmarks.
- **Tags are unioned, not replaced** (v0.0.27): an update keeps
  tags the live file has but the source does not — notably
  `example`, the §16 seed-cleanup marker. A wholesale replace
  used to strip it on every re-import.
- `site.autosort` from `system_preferences.json`.
- If the data file still has a legacy `buttonboard` section (a
  pre-v0.0.14 file), it is converted to `admin_tree` first,
  exactly like the app's own v8→v9 schema step, and removed.
- The admindash3 *test* secrets in the source (e.g. "admin
  password123") are merged verbatim — see the warning in the
  script header; replace them before real use.

### Counts to expect (against the current seed)

```
administrative tree (admin_tree): 0 group(s) added, 7 merged; 0 entries added, 15 updated, 1 unchanged
tags: 0 added (6 total)
site.autosort: already True
```

"15 updated" looks alarming but is benign: the update path
rewrites the fields in place (and, since v0.0.27, unions the
tags), so the entries' ids and their `example` tags survive —
running it against the current seed leaves the file
byte-identical. If the count says "added", the source has
buttons the live file does not (or you pointed `--target` at
the wrong tree — check that first).

### How to verify

1. `--dry-run` first: it prints the counts and writes nothing.
2. Run it on a copy of the data file, then
   `diff <copy> data/admindash4.json` — against the current
   seed it must print nothing.
3. `python3 -m json.tool <copy> > /dev/null` (valid JSON).

### If counts differ

- **Groups/entries "added"**: the source has buttons the live
  file does not — or you pointed `--target` at the wrong tree.
  The default is `admin_tree`; `--target tree` puts the admin
  buttons in the public Bookmarks tree.
- **Tags differ**: `data_tags.json` changed, or a ButtonBoard entry
  gained a new hashtag — the script appends new hashtag tokens
  after the `data_tags.json` order, so a new tag is expected
  behaviour, not a bug.

## 2. Re-import eudashboard2 data (keep the admindash3 parts)

Use this when the eudashboard2 seeds changed — a node added to
`tree.json`, a post edited, a widget fixed — and you want those
changes in `admindash4.json` **without** losing the ButtonBoard,
Admin Bookmarks, tags and `autosort` that came from admindash3.

```bash
python3 scripts/import_eudashboard.py \
  --eudashboard-seed notes/importing/examples/eudashboard2 \
  --base backend/seed/admindash4.json \
  --out /tmp/admindash4-test.json
```

With no arguments it reads the real eudashboard2 seed dir and
updates the real seed in place. **Use `--out /tmp/…` first.**

### What it reads

- Required: `tree.json`, `config.json`, `posts.json`, `widgets.json`,
  `kanban.json` (exactly the five files in
  `examples/eudashboard2/`).
- Optional (used when present, base values kept when absent):
  `users.json`, `domain-users.json`, `user-prefs.json`,
  `user-bookmarks.json`, `ad.json`.
- `--base`: the current `admindash4.json`. Its admindash4-only
  sections are kept verbatim: ButtonBoard, Admin Bookmarks, apps,
  tags, CopyPasta, RemoteShell — and any site keys the eudashboard2
  config does not have (notably `autosort`).

### What it does

- Tree, posts, widgets, kanban, site: replaced from the
  eudashboard2 seeds (site title forced to `admindash4`).
- Admin Bookmarks: kept from the base. Two safety nets:
  - If the base is a **v0.0.2 file** (Admindash3/cp/ still in its
    tree, old `user_bookmarks` key), those nodes are rescued into
    Admin Bookmarks before the tree is replaced — nothing is lost.
  - A non-empty eudashboard2 `user-bookmarks.json` merges in,
    keeping its owners. (The shipped seeds have an empty one, so
    this is normally a no-op.)
- Users: `alice` → `bob`, whether the users came from the
  eudashboard2 `users.json` or from the base.

### Counts to expect (measured v0.0.27, base = the shipped seed)

```
tree: 23 nodes (eudashboard2 only)
admin_bookmarks: 0 (rescued from base tree: 0, merged from eudashboard2 user-bookmarks: 0) — v0.0.34: the shipped seed's My Bookmarks is empty, so this is 0 now (was 2 before the seed change)
posts: 1, widgets: 2, kanban columns: 3
users: 4 (admin, editor, sas, bob), domain_users: 1
site: title='admindash4' autosort=True
kept from base: buttonboard 0 groups / 0 entries, tags ['#dioxus', '#docs', '#rust', '#tests', '#ubuntu', '#example'], apps 8
```

`rescued from base tree: 2` (instead of 0) means the base was a
v0.0.2 file — expected on the first re-import after the v0.0.3
upgrade, and the result is identical either way.

### How to verify

1. The script exits 0 and prints the counts above.
2. `diff /tmp/admindash4-test.json backend/seed/admindash4.json`
   does NOT print nothing — a re-import is not a no-op against
   the current seed, and the diff must show ONLY this known
   drift (nothing else may differ):
   - `users` gains `bob` (the script's v0.0.3 model re-adds him
     from the eudashboard2 `users.json`; the seed has
     admin/editor/sas since v0.0.16, and `bob` stays only in
     `domain_users`). Left alone on purpose — that is Lock's
     account design, not a script bug.
   - `widgets` drops to 2 (the third seed widget, `async001`, is
     admindash4-only; the script rebuilds from eudashboard2).
   - `schema_version` becomes 1 — the runtime migrates it to v21
     on first boot, by design.
   - An empty `buttonboard: {"groups": []}` key appears (the seed
     has no such key since v0.0.14); harmless.
   - Everything else keeps the seed's values, including the
     v0.0.27 `example` markers on tree nodes, posts, widgets and
     kanban cards (carried over by id — verified: tree 22/22,
     post, both widgets, all 4 cards). Two caveats, both healed
     by the boot migration, not by the script: the raw file
     carries the eudashboard2 widget bodies (the v4→v5 and
     v7→v8 steps refresh them to the current shapes on boot)
     and the old kanban `desc` field (the v18→v19 step renames
     it to `contents` on boot). So compare the raw file for the
     drift list above, and compare a booted live file if you
     want the widgets/kanban to match the seed exactly.
3. If the eudashboard2 tree DID change, diff the two files and
   check that ONLY the `tree` (and `posts`/`widgets`/`kanban` if
   they changed) differ — Admin Bookmarks, tags and apps must be
   untouched.

### If counts differ

- **Tree is not 23**: `tree.json` changed upstream — count its
  nodes (`python3 -c` with the `count_nodes` helper in the script)
  and confirm the new number is real before updating
  `EXPECTED_TREE_NODES`.
- **"error: base file … does not exist"**: the base must be an
  existing `admindash4.json` — use the shipped seed
  (`backend/seed/admindash4.json`) or a copy of the live
  `data/admindash4.json`. (`import_admindash3.py` used to build
  that seed in v0.0.3; since v0.0.13 it is a merge tool — see §1.)
- **Admin Bookmarks grew**: either the rescue fired (v0.0.2 base —
  fine) or the eudashboard2 `user-bookmarks.json` is no longer
  empty (check its entries; they merge in with their owners).

## How the examples were made

The files in `examples/` are plain `cp` copies — nothing was
retyped. Verified byte-identical with `cmp` on 2026-11-23:

- `examples/admindash3/`: `data_buttons.v3.json`,
  `data_navbar.v2.json`, `data_tags.json`,
  `system_preferences.json` — copied from
  `~/workspace/work/admindash4-baseline-v2/old/admindash3/app/`.
- `examples/eudashboard2/`: `tree.json`, `config.json`,
  `posts.json`, `widgets.json`, `kanban.json` — copied from
  `~/workspace/work/admindash4-baseline-v2/old/eudashboard2/backend/seed/`.

The full originals also live in `backend/seed/legacy/` (reference
only, never loaded). If you re-copy an example, re-run the `cmp`
check — a hand-edited example silently changes what the scripts
produce.
