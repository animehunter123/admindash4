
# 040 — Three Tables, One Promise

## Concept

A transaction spanning bookmarks, tags and a join table keeps a many-to-many write consistent.

## Task

Creating a bookmark with brand-new tags touches three tables. Write it as one transaction: insert the bookmark (RETURNING its id), insert-or-reuse each tag, insert the join rows — then deliberately violate the last join insert and watch all three tables stay clean.

## Starter

```rust
async fn create(pool: &sqlx::PgPool, title: &str, tags: &[&str]) -> sqlx::Result<i64> {
    // TODO: one tx across bookmarks, tags, bookmark_tags
    Ok(0)
}
```

## Hints

- INSERT ... ON CONFLICT (name) DO UPDATE or a select-then-insert handles tag reuse.
- The bookmark id from RETURNING feeds every later statement in the same transaction.
- Your sabotage insert should fail on a constraint, not on a Rust panic, to prove the database side of the promise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


