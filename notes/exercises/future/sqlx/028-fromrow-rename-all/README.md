
# 028 — rename_all: Diplomatic Relations

## Concept

#[sqlx(rename_all = "camelCase")] on the struct converts all field names to the columns' naming convention at once.

## Task

A table imported from a JavaScript tool names its columns createdAt and updatedAt, while Rust insists on snake_case. Apply one struct-level rename_all so created_at and updated_at map correctly without per-field attributes.

## Starter

```rust
#[derive(sqlx::FromRow)]
// TODO: struct-level attribute here
struct ImportedRow { id: i64, created_at: i64, updated_at: i64 }
```

## Hints

- rename_all accepts spellings like "snake_case", "camelCase" and "PascalCase".
- Per-field rename still wins over the struct-level rule for rebels.
- This is the same convention idea as serde's rename_all — deliberately.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


