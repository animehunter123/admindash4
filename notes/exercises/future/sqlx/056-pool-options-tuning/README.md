
# 056 — Pool Options, Knobs and Dials

## Concept

PgPoolOptions/SqlitePoolOptions set max_connections, min_connections and timeouts before connecting.

## Task

Build the future admindash pool through the options builder instead of connect(): at most 10 connections, at least 2 kept warm, and a 5-second cap on waiting for one. Print the pool's size and idle count after a query to see the knobs in action.

## Starter

```rust
use sqlx::postgres::PgPoolOptions;
// TODO: PgPoolOptions::new().max_connections(..).min_connections(..)
//       .acquire_timeout(..).connect(&url)
```

## Hints

- PoolOptions::connect is where the builder hands you the actual pool.
- pool.size() and pool.num_idle() exist precisely for this kind of nosiness.
- max_connections is per app instance — three instances at 10 each is 30 database connections.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


