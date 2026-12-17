
# 018 — Two Ways to Convince the Compiler

## Concept

Macro checking uses DATABASE_URL at compile time, or the .sqlx offline cache when SQLX_OFFLINE is set — never the runtime connection string.

## Task

A teammate swears the macros read the same .env the app uses at runtime. Demonstrate the truth: build once with only DATABASE_URL pointing at a dev database, then rename that database away and build again using only the offline cache, and write down which build noticed the missing database.

## Starter

```rust
# Build A: DATABASE_URL set, no cache
# Build B: DATABASE_URL unset, SQLX_OFFLINE=true, cache present
# TODO: commands + one-line verdict for each
```

## Hints

- Compile-time and runtime configuration are separate worlds that happen to share a variable name.
- cargo clean (or touching the source) matters — cached build artifacts can hide the experiment's result.
- A .env file in the crate root is read by sqlx at compile time too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


