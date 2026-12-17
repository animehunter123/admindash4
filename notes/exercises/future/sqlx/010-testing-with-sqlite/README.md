
# 010 — Testing with an In-Memory DB (SQLx (Rust))

## Concept

A SQLite in-memory pool makes repository tests fast and isolated.

Context: SQLx is Rust's async SQL toolkit: compile-time-checked queries (with a database or offline cache), connection pools, migrations and support for Postgres, SQLite and MySQL. In admindash-style apps it pairs with Axum handlers that borrow a pool from app state.

## Task

Write a test that migrates, inserts and fetches a note using an in-memory pool.

Requirements:
- Keep it to the smallest example that proves the concept.
- Note down (as a comment) one thing that surprised you or differed from what you expected.

## Starter

```rust
// starter — TODO: your attempt here
```

## Hints

- Start from the concept sentence: identify the exact command, API or pattern it names and use only that first.
- Try the simplest possible example before adding filters, joins, state or options.
- If it fails, read the actual error message — in this topic it usually names the missing step.

> Hint-only by design: there is no solution in this folder.


