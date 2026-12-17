
# 045 — Import It Twice, Keep It Once

## Concept

INSERT ... ON CONFLICT DO NOTHING silently skips rows that would violate a unique constraint.

## Task

A bookmark importer re-runs the same file nightly and must never duplicate or overwrite. Use an upsert that does nothing on conflict to import the same URL twice with different titles, and prove the original title survives and only one row exists.

## Starter

```sql
-- bookmarks(url UNIQUE, title)
INSERT INTO bookmarks (url, title) VALUES ('https://rust.dev', 'Rust');
-- TODO: re-insert the same url with ON CONFLICT DO NOTHING
-- TODO: SELECT COUNT(*) and the surviving title
```

## Hints

- DO NOTHING needs a conflict target only when you must disambiguate multiple unique constraints.
- Compare with INSERT OR IGNORE: similar effect, different reach (OR IGNORE also skips some other constraint failures).
- Count rows before and after to prove the skip was silent and selective.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


