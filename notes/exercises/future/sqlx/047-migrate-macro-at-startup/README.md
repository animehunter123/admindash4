
# 047 — Migrations While the Kettle Boils

## Concept

sqlx::migrate!() embeds migrations into the binary and runs pending ones at startup.

## Task

Make the app self-sufficient: run the embedded migrations as the first thing in main, before the Axum server starts listening, so a fresh database becomes correct with zero CLI steps. Prove it by deleting the database file and restarting.

## Starter

```rust
#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // TODO: create pool, run sqlx::migrate!(), then start the server
    Ok(())
}
```

## Hints

- migrate!() with no argument looks in ./migrations relative to the crate root.
- The macro embeds the .sql files at compile time — new migration, new build.
- Running migrations twice is a no-op the second time; verify by starting the app twice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


