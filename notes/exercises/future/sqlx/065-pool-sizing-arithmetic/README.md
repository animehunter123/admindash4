
# 065 — Pool Sizing Arithmetic

## Concept

Total database load is instances x pool max_connections, and must stay under the database's own connection limit.

## Task

Capacity-planning on a napkin: the Postgres server allows 100 connections, three app instances will run, and migrations plus an admin shell need headroom. Write a tiny Rust program (or test) that computes a safe per-instance max_connections from those inputs and asserts the total stays in budget.

## Starter

```rust
fn per_instance(db_limit: u32, instances: u32, reserve: u32) -> u32 { todo!() }
// test: per_instance(100, 3, 10) * 3 + 10 <= 100
```

## Hints

- Integer division rounding is your friend — round the per-instance share down, never up.
- The reserve is for everything that is not the app: psql sessions, monitoring, migrations.
- Bigger pools are not free performance; past a point they just queue inside the database instead.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


