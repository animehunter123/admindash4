
# 049 — The Checksum Mystery

## Concept

Editing an already-applied migration changes its checksum and sqlx refuses to run until the drift is resolved.

## Task

Commit a whodunit: apply a migration, then 'helpfully' edit its SQL file to fix a typo in a comment, and run migrations again. Read the error carefully, then restore order the honest way — a NEW migration for real changes — and write down why editing history is forbidden.

## Starter

```rust
# 1. migrate run (applies 0001)
# 2. edit 0001's comment
# 3. migrate run -> ???
# TODO: commands and the moral of the story
```

## Hints

- The checksum lives in _sqlx_migrations and is compared against the file on every run.
- The fix for a comment typo in applied history is: put the file back. Real schema changes get the next number.
- Teams hit this when a migration is edited after a colleague already applied it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


