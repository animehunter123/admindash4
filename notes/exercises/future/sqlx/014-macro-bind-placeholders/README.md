
# 014 — Placeholder Ping-Pong

## Concept

Macro queries bind arguments positionally: $1, $2 in Postgres and ? in SQLite, in argument order.

## Task

Search the future bookmark table by tree name and a minimum title length — two conditions, two binds. Write the query! twice: once with Postgres placeholders, once with SQLite placeholders, and notice which parts changed and which did not.

## Starter

```rust
// Postgres version:
// let rows = sqlx::query!("SELECT ... WHERE tree = $1 AND ...", tree, min_len)
// SQLite version:
// TODO: same query, different placeholder style
```

## Hints

- Only the placeholder tokens differ between the two dialects; the argument list stays the same.
- Arguments are matched to placeholders by position, not by name.
- In SQLite every placeholder is the same character, so order is the only thing keeping you honest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


