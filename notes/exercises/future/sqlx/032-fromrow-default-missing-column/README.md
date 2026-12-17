
# 032 — Default: Arriving Fashionably Absent

## Concept

#[sqlx(default)] on a field (or struct) substitutes Default::default() when the column is missing from the result.

## Task

Two queries feed one struct: the full bookmark query returns click_count, the lightweight one does not. Put default on the click_count field so the lightweight query still decodes, landing on zero.

## Starter

```rust
#[derive(sqlx::FromRow)]
struct Bookmark { id: i64, title: String /* TODO: click_count with default */ }
// Query A selects click_count; Query B does not. Both must decode.
```

## Hints

- default differs from skip: a present column is still read and used.
- Struct-level default applies the same courtesy to every field.
- A present-but-NULL column is a different problem — that one wants Option.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


