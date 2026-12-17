
# 058 — The Lazy Pool

## Concept

connect_lazy builds a pool without opening any connection until the first query actually needs one.

## Task

A CLI tool should start instantly and only touch the database if the chosen subcommand needs it. Build its pool lazily, print 'started' before any query runs, and show (via pool.size()) that zero connections exist until the first query.

## Starter

```rust
// TODO: PgPoolOptions::new().connect_lazy(&url)?
// println!("started, size = {}", pool.size());
// TODO: first query, then print size again
```

## Hints

- connect_lazy returns the pool directly, not a future — there is nothing to await because nothing happened yet.
- A wrong URL stays hidden until first use with a lazy pool; that trade-off is the lesson.
- The eager alternative fails fast at startup, which servers usually prefer.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


