
# 078 — Dot Commands and CSV Round Trips

## Concept

CLI dot-commands (.mode, .headers, .import, .output) control formatting and move CSV data in and out.

## Task

Export your bookmarks to CSV with the CLI, then import that CSV into a fresh empty table and verify the round trip. Along the way use .mode and .headers to make your interactive output readable, and note which dot-command did which job.

## Starter

```sql
-- sqlite3 CLI
-- TODO: .headers on, .mode csv, .output bookmarks.csv, SELECT..., .output stdout
-- TODO: create an empty twin table and .import the CSV back
```

## Hints

- .mode csv plus .output makes a one-line export; .import reads CSV into an existing table.
- .import's first row becomes data unless you use --skip 1 or a header-aware mode.
- .mode box or column makes terminal output readable while exploring.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


