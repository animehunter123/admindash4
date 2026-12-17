
# 080 — Bulk Errors, Mapped Back

## Concept

Bulk write errors come back as a BulkWriteError carrying writeErrors with per-operation indexes, so partial success is inspectable.

## Task

Feed bulkWrite a batch containing one duplicate-key insert among valid operations, unordered. Catch the resulting error, map each writeError back to the operation that caused it, and print a small report: what applied, what failed, and why.

## Starter

```javascript
// TODO: bulkWrite with one deliberate duplicate-key insert among valid ops
// TODO: catch, iterate writeErrors, map indexes back to operations
```

## Hints

- With ordered: false, successful operations still apply — catch the error and read its writeErrors array.
- Each writeError has an index into your operations array and a code (11000 = duplicate key).
- Decide a policy: log-and-continue for duplicates, abort for anything else.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


