
# 091 — Importer, Step Four: All or Nothing

## Concept

Wrapping the entire import in one transaction makes the migration atomic: the database holds the old world or the new one, never a blend.

## Task

Refactor the importer so trees, nodes and tags all insert inside a single transaction begun at the top. Prove atomicity by sabotaging the very last tag insert and showing the trees table is empty afterwards.

## Starter

```rust
async fn import_all(pool: &sqlx::PgPool, data: &OldData) -> sqlx::Result<()> {
    // TODO: one tx threaded through trees/nodes/tags steps
    Ok(())
}
```

## Hints

- This is the baton-passing pattern at full scale: every step's signature changes to take &mut tx.
- Sabotage via a tag engineered to violate a constraint at the end, not a panic in the middle.
- For very large files one giant transaction can strain the database — note the batching alternative in a comment, then keep atomicity anyway.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


