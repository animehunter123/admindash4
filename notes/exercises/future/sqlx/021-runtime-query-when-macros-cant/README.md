
# 021 — When Macros Sit This One Out

## Concept

sqlx::query / query_as (the non-macro functions) check nothing at compile time and suit dynamic table names or generated SQL.

## Task

A diagnostics page lets an admin pick which of three tables to count — a table name can never be a bind parameter or a macro-checked literal. Use the runtime query function with the chosen table name formatted in (from a fixed allow-list!) and fetch the count as a generic row.

## Starter

```rust
const TABLES: [&str; 3] = ["bookmarks", "tags", "users"];
// TODO: validate the pick against TABLES, then sqlx::query(&format!(...))
```

## Hints

- Identifiers like table names cannot be bound with $1 — that is precisely the macro's blind spot too.
- The allow-list is the security boundary here; formatting arbitrary user input into SQL is the classic disaster.
- Row::get::<i64, _>(0) reads the count back from the untyped row.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


