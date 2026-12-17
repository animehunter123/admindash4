# Schema upgrades: copying ./data to a new version (v0.0.74)

Lock's workflow, and the one this page exists to make boring:

> Stop the old version. Copy the whole `./data` folder to the
> new version. Start the new version. Done.

That works from **any** old admindash4 dataset — schema v1
through the current v38 — because the program carries a
migration step for every version bump it has ever shipped
and walks them in order on first start. This page explains
the contract in plain words; the same contract is written
as code comments at the top of `backend/src/schema.rs` for
studying, and the tests named at the bottom pin it down.

## The short version (operator steps)

1. Stop the old container / process.
2. Copy the **whole** `./data` directory to the new version
   (not just `admindash4.json` — see "What else is in ./data"
   below). With Docker, that usually means: keep the same
   volume / bind mount and just start the new image.
3. Start the new version and watch the log. You should see
   one line like:

   ```
   [migrate] schema v37 -> v38 (1 step(s) applied)
   [store] opened .../admindash4.json in json storage mode (schema v38, ...)
   ```

4. Log in and spot-check. The exact pre-upgrade dataset is
   kept in `data/history/admindash4/` (newest snapshot) and
   the first save after the upgrade takes a normal system
   backup, so the upgrade itself is undoable from
   Manage → History & backups.

There is no separate upgrade command to run. (There is an
`admindash4-migrate` helper binary that *reports* the steps
a file would take, for studying — the server does the real
thing itself.)

## The contract (what is guaranteed)

1. **Every old version migrates.** `AD4_STEPS[i]` upgrades
   schema `i+1` → `i+2`; the current version is
   `1 + number of steps` (v38 = 37 steps). Steps are never
   removed or reordered. A data dir from the first release
   upgrades straight to today in one boot.
2. **Steps only rewrite the exact old shape.** A step knows
   the old default string / old key name / old layout and
   rewrites only that. Anything you customized — your own
   search placeholder, your own role-access matrix — is left
   alone. (Example: v0.0.74's new power/none defaults replace
   a matrix column only if it still equals the v0.0.73
   defaults exactly; a customized column is kept and the log
   says so.)
3. **Newer data is refused, never mangled.** If
   `schema_version` is higher than the program understands
   (you downgraded the program, or pointed an old copy at a
   new data dir), startup fails with a clear error and the
   file is left **byte-for-byte untouched**. Downgrading the
   program does not downgrade the data — restore the
   pre-upgrade snapshot from History instead.
4. **Garbage fails loudly.** A `schema_version` that is
   present but not a positive integer (`0`, `-1`, `"36"`,
   `36.0`, `null`) is an error, not a guess. Before v0.0.74
   those silently read as "v1" and re-ran every step over
   live data (and `0` crashed the step index). A *missing*
   `schema_version` still means v1 — the very first files
   predate the field. A dataset that is not a JSON object is
   refused the same way, untouched.
5. **Unknown fields survive.** Migrations edit the raw JSON,
   and every save merges the typed data back over the raw
   file, so a field this build does not know (from a newer
   build, a hand edit, an experiment) rides through upgrades
   instead of being silently dropped. Missing fields read
   as their defaults.
6. **Writes are atomic, the old bytes are kept.** JSON mode:
   temp file + fsync + rename. SQLite mode: one transaction.
   A crash mid-upgrade leaves the whole old dataset or the
   whole new one, and re-running the upgrade is safe (steps
   are idempotent — running one twice changes nothing the
   second time).
7. **One dataset, both storage modes.** The schema versions
   the dataset *content*, not the container. JSON mode and
   SQLite mode hold the same `schema_version` and run the
   same steps. SQLite's *table layout* has its own version
   number (`PRAGMA user_version`); a layout newer than the
   program understands is refused untouched, same rule.
   Switching storage mode (Manage → Storage) copies the
   current dataset across — it never changes the schema.

## What else is in ./data (copy all of it)

| Path | What it is | Upgrade behavior |
|---|---|---|
| `admindash4.json` | The dataset (JSON mode truth; mirror export in SQLite mode) | Migrated in place, snapshot kept |
| `admindash4.sqlite3` | The dataset in SQLite mode | Same steps; layout version guarded |
| `storage/mode.json` | Which storage mode is live (absent = JSON) | Read as-is; unreadable = fatal, never guessed |
| `sync/` | Sync config (token, peers, identity), version tree, conflict candidates, last-agreed base | Per-instance; tolerant readers — a corrupt config turns sync **off**, boot still works |
| `history/` | Per-save dataset snapshots + descriptions | Kept; old snapshots migrate when restored |
| `backups/` | System backup folders/zips | Kept; restoring an old backup migrates it on the way in |
| `uploads/`, `copypasta/` | Attachment / CopyPasta files | Plain files, untouched by upgrades |
| (sessions) | Login sessions | In memory only — everyone logs in again after a restart, as always |

Side files are deliberately **not** schema-versioned: they
are per-instance state with serde-default readers, so each
piece degrades safely on its own instead of blocking boot.

## Sync copies: upgrade together

Sync versions the dataset, and an old copy refuses a newer
copy's dataset (rule 3) rather than corrupting it. So when a
release bumps the schema (like v0.0.76: v37 → v38), upgrade
**every** syncing copy before turning sync back on between
them. Copies on the same schema sync regardless of storage
mode — a JSON-mode copy and a SQLite-mode copy are the same
dataset in different containers.

## If startup refuses your data

The error names the reason. The data is untouched, so:

- **"schema_version N is newer than this program
  understands"** — you are running an older admindash4 than
  the data. Run the newer one, or restore a pre-upgrade
  snapshot.
- **"schema_version … is not a positive integer"** — the
  field was hand-edited into a bad shape. Fix it to the
  number it should be (check `data/history/` for the last
  good copy) — do not guess a lower number to "make it
  load": that re-runs steps over live data.
- **Invalid JSON at line X** — fix the syntax, or restore
  the newest snapshot from `data/history/admindash4/`.
- **SQLite layout newer / mode says sqlite but no database**
  — the error says the recovery paths; the JSON mirror plus
  `{"mode": "json"}` in `storage/mode.json` always gets you
  back to a readable dataset.

## For studying: where this lives in code

- `backend/src/schema.rs` — the steps (`ad4_v1_to_v2` …
  `ad4_v37_to_v38`), `migrate()`, `migration_plan()`, and
  the contract comment at the top. Read one small step
  (e.g. `ad4_v1_to_v2`, a key rename) then one with a
  leave-custom-alone rule (`ad4_v37_to_v38`).
- `backend/src/store.rs` — load/migrate/write-back, history
  snapshots, `merge_preserving_unknowns`, both storage
  modes, the SQLite layout guard.
- Tests: `every_schema_version_migrates_to_current` and
  `migrate_refuses_garbage_versions_untouched` in schema.rs;
  `frontend/tests/v074-items.test.mjs` boots the real server
  on copied v33/v35/v36 data dirs and on garbage datasets.
