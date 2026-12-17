
# 061 — House Rules on Every Connection

## Concept

PoolOptions::after_connect runs a callback on each new physical connection to apply per-connection setup.

## Task

Every SQLite connection in the future app must switch foreign_keys ON (it defaults off, the rascal). Register an after_connect hook that runs the PRAGMA on each new connection, then prove enforcement by attempting an insert that violates a foreign key.

## Starter

```rust
// TODO: SqlitePoolOptions::new().after_connect(|conn, _meta| Box::pin(async move {
//     conn.execute("PRAGMA foreign_keys = ON").await?; Ok(())
// }))
```

## Hints

- The hook's boxed-future shape is fiddly; copy the signature pattern from the sqlx docs for your version.
- PRAGMA foreign_keys is per-connection — pool connections created later need it too, which is why the hook exists.
- Your proof insert should reference a parent row that does not exist.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


