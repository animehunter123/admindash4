
# 007 — Transactions and Isolation (PostgreSQL)

## Concept

Postgres defaults to Read Committed; anomalies depend on isolation level.

Context: PostgreSQL is a full client-server relational database: rich types (JSONB, arrays, enums), strong indexing, transactions, roles/permissions and extensions. The usual production step up from SQLite.

## Task

Run two concurrent updates in transactions and describe what each session sees.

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


