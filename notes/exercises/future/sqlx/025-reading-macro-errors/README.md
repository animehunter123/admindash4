
# 025 — Compiler Error Archaeology

## Concept

query! compile errors report the database's own complaint (unknown column, type mismatch) at the macro call site.

## Task

Deliberately break a working query! three ways — a misspelled column, a bind of the wrong Rust type, and a missing table — rebuilding after each. For each, write down what the error said and which layer (Rust types vs database schema) caught it. Breaking things on purpose: the oldest study technique.

## Starter

```rust
// Start from any passing query! from earlier exercises.
// Break 1: rename a column in the SELECT
// Break 2: pass a String where an i64 belongs
// Break 3: point FROM at a table that does not exist
```

## Hints

- Two of the three errors come from the database's own parser/planner, relayed by the macro.
- The wrong-Rust-type error mentions the expected database type name — compare it with your schema.
- Keep the broken versions in comments; future you will want the museum.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


