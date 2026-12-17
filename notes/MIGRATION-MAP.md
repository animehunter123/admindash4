# Migration map: what "migrating to the database" can mean next

v0.0.67 (item 7): this map was written as groundwork against the
v0.0.66 code (`backend/src/store.rs`, `backend/src/model.rs`,
`backend/src/sync.rs`, `notes/STORAGE.md`) and is kept in the repo
so the next database round starts from it. No migration work was
done in v0.0.67 — this is the map, not the journey.

## The one decision that shapes the next prompt

v0.0.66 already migrated storage in one sense: SQLite mode is real,
transactional, and syncs with JSON-mode copies. What it deliberately
did **not** do is normalise the dataset into relational tables —
`sections` holds one JSON row per top-level section
(`notes/STORAGE.md`: "normalising every nested tree into relational
tables is a later round's migration, if ever").

So the next prompt is really a choice between:

- **A. Section storage is the migration.** Polish it, run it on real
  copies, decide when SQLite becomes the default, keep the JSON mirror.
  Small, safe round.
- **B. True relational tables.** A multi-round programme, not one zip.
  Worth it only if handlers will actually query rows (search, filtering,
  per-item sync merging) — tables nobody queries buy nothing over
  sections, and every table must reconstruct the dataset exactly.

## Why B is bigger than it looks

Four systems assume the dataset is one JSON value, and all four must
keep working whichever way B goes:

1. **Sync** versions the canonical form of the whole dataset and hashes
   it (`sync.rs:75`, `LOCAL_ONLY_SECTIONS` at `sync.rs:193`). If tables
   reconstruct the dataset with different key order, defaults filled in,
   or unknown keys dropped, two identical copies hash differently and
   manufacture conflicts.
2. **History/minidiff/restore** snapshot JSON text in both modes.
3. **Undo/trash** stashes deleted items as dataset fragments.
4. **Unknown-key preservation**: hand-edited or future-version keys
   survive today, in JSON and as section rows. Relational tables have
   nowhere to put a key they don't know — B needs an explicit
   "unknown sections" escape hatch or it silently loses data.

## The 19 sections, by migration difficulty

`AdmindashData` (`store.rs`, field order = file key order):
`site, tree, admin_tree, posts, widgets, kanban, admin_bookmarks,
users, domain_users, user_prefs, ad, apps, tags, copypasta,
remoteshell, widget_history, backup_meta, dns_dhcp, trash`
(plus `schema_version`).

- **Flat, easy tables:** `users`, `domain_users`, `apps`, `tags`,
  `admin_bookmarks`, `copypasta` items. Rows with an order column.
- **Config singletons:** `site`, `ad`, `dns_dhcp`. One row each, or a
  key/value table. Note `ad` carries the plaintext domain password —
  in a table it is exactly as exposed as in the JSON, no better, no worse.
- **Nested, hard:** `tree`/`admin_tree` — recursive nodes, drag order,
  and the trees registry living inside `tree.trees` with built-ins
  pointing at `nodes_key` while clones carry their own nodes
  (`model.rs:500-526`). Also `kanban` (boards → columns → cards),
  `widgets` (HTML/CSS/JS bodies), `remoteshell` (groups/jobs),
  `posts`. These need parent-id + position columns and a proven
  round-trip before anything reads from them.
- **Local-only, special:** `user_prefs`, `widget_history` (capped 500,
  written on the cheap path per console line, `store.rs:203`),
  `trash` (5-minute undo window), `backup_meta`. These four never sync.
  Migrating them like the rest would put the highest-frequency writes
  (`widget_history`, `trash` via `update_cheap`) through the full
  table-rewrite path for no benefit.

## If B: a safe order

1. Round-trip proof first: sections → tables → dataset must produce the
   identical canonical hash, unknown keys included, on seed + a real
   file. No handler changes yet.
2. Easy flat sections become tables behind the existing store seam;
   nested sections stay JSON rows. Mixed storage is fine — the seam
   already hides it.
3. Trees last, and only with the registry question answered (the code
   already notes the registry's canonical home is a top-level `trees`
   key, `model.rs:519-522` — B is the natural moment).
4. Only then consider per-item sync merging; it is a sync redesign,
   not a storage change.

## Smaller decisions for the next prompt, either way

- When (if ever) does SQLite become the default for fresh installs?
- Does the JSON mirror stay forever in SQLite mode, or become an
  export button?
- CopyPasta attachment files still don't sync and aren't in either
  store — in scope for the database round, or still later?
- The still-open My Bookmarks per-user vs admin-only decision can ride
  along in the same zip either way.
