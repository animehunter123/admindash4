
# 045 — The Read-Only Tourist

## Concept

A read-only transaction gives several SELECTs one consistent snapshot without taking write locks.

## Task

A stats page runs three SELECTs (bookmark count, tag count, newest bookmark) that must agree with each other. Run them inside a single read-only transaction and explain in a comment what could have gone inconsistent without it.

## Starter

```rust
async fn stats(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: begin (read-only where the backend supports it), three SELECTs, end
    Ok(())
}
```

## Hints

- On Postgres the repeatable-read snapshot is what makes the three reads agree; read-committed alone re-reads between statements.
- sqlx backend options or a raw SET TRANSACTION statement can request read-only mode.
- Even a read-only transaction holds a pooled connection — keep the tour short.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


