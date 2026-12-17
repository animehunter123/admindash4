
# 027 — The Column With Two Names

## Concept

#[sqlx(rename = "...")] maps one struct field to a differently-named database column.

## Task

The legacy schema calls it link_url, but your Rust struct refuses to be seen in public with that name and wants plain url. Use a field rename attribute so query_as fills url from the link_url column.

## Starter

```rust
#[derive(sqlx::FromRow)]
struct Bookmark {
    id: i64,
    // TODO: url field, renamed to the legacy column
    title: String,
}
```

## Hints

- The attribute sits on the field, not the struct.
- Renaming beats aliasing every query with AS — do it once, in the type.
- The rename string must match the column name the query actually returns.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


