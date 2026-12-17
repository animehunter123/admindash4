
# 004 — Update and Delete (SQLite) (SQLite)

## Concept

UPDATE/DELETE without WHERE affect every row — always double-check.

Context: SQLite is an embedded, file-based SQL database: zero server, transactions, indexes and full SQL in a single file. Ideal for local-first apps, tests and small deployments; writers are serialized, so design for that.

## Task

Update one note's title by id, delete another, and verify with SELECT COUNT(*).

Requirements:
- Keep it to the smallest example that proves the concept.
- Note down (as a comment) one thing that surprised you or differed from what you expected.

## Starter

```sql
-- starter / TODO: your attempt here
```

## Hints

- Start from the concept sentence: identify the exact command, API or pattern it names and use only that first.
- Try the simplest possible example before adding filters, joins, state or options.
- If it fails, read the actual error message — in this topic it usually names the missing step.

> Hint-only by design: there is no solution in this folder.


