
# 099 — Retiring the JSON File

## Concept

Final cutover removes the file backend, archives a last export, and leaves the sqlx store as the single source of truth.

## Task

Do the honors: flip the default backend to sqlx, run the exporter one last time to archive the JSON as a dated backup, remove the JsonStore from the startup path (code stays in git history), and update the startup log to announce the database as home. Boot and run the full smoke list.

## Starter

```rust
# TODO: final export -> backups/admindash4-YYYYMMDD.json
# TODO: default ADMINDASH_STORE=sqlx
# smoke: home, search, add bookmark, restart, bookmark still there
```

## Hints

- 'Still there after restart' is the smoke test the JSON era could not pass without the file — savor it.
- Keep the importer and exporter code; backups and future migrations both want them.
- Deleting code is a commit, not a bonfire: the git history is the archive for the implementation itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


