
# 053 — The Index That Arrived Late

## Concept

Indexes are added by later migrations as access patterns emerge; CREATE INDEX has backend-specific concurrency options.

## Task

Search by tag got slow (the users noticed before the graphs did). Write a migration adding an index on bookmarks(tree_id, title), and — for the Postgres version — look up and use the option that builds the index without locking writers out, noting why it cannot run inside a transaction block.

## Starter

```rust
-- TODO: CREATE INDEX ... ON bookmarks (tree_id, title);
-- Postgres variant: find the CONCURRENTLY spelling and its caveat
```

## Hints

- A composite index's column order should match your WHERE/ORDER habits: equality columns first.
- sqlx wraps migrations in transactions by default; some DDL refuses that wrapper.
- An index is a bet about future queries — write the query it serves in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


