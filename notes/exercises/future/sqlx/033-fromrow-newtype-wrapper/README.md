
# 033 — Newtypes With Database Manners

## Concept

A tuple struct wrapping a primitive can derive sqlx::Type (transparent) to act as a distinct column type.

## Task

BookmarkId(i64) and TreeId(i64) keep swapping places in function calls — an embarrassment at every party. Make both transparent sqlx types, use them as FromRow fields, and show a function that takes a BookmarkId and cannot be handed a TreeId by accident.

## Starter

```rust
#[derive(sqlx::Type)]
#[sqlx(transparent)]
struct BookmarkId(i64);
// TODO: TreeId the same way, then fields in a FromRow struct
```

## Hints

- transparent means the wrapper costs nothing in the database — same storage, same queries.
- Derive Debug/Clone/Copy yourself for ergonomics; sqlx adds only the type mapping.
- Bind a wrapper value exactly like the inner value in queries.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


