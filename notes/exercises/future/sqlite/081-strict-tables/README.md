
# 081 — STRICT Tables, Strict Types

## Concept

STRICT tables enforce real column types (INT, TEXT, REAL, BLOB, ANY) instead of affinity's anything-goes.

## Task

After the affinity surprises of exercise 15, meet the opt-in cure: create a STRICT readings table, try inserting a proper integer and a numeric string, and compare with the same inserts into a normal table. Note in a comment which admindash-style data you would and would not put in STRICT tables.

## Starter

```sql
-- TODO: CREATE TABLE readings (id INTEGER PRIMARY KEY, value INT, note TEXT) STRICT;
-- TODO: insert 42 (fine) and '42' (watch it fail)
-- TODO: same inserts into a non-STRICT twin for contrast
```

## Hints

- STRICT is a table option after the column list: ) STRICT;
- In a STRICT table, '42' into an INT column is an error, not a conversion.
- ANY is the escape-hatch type for columns that genuinely vary.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


