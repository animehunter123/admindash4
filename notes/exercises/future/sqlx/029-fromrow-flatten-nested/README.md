
# 029 — Flattening the Family Tree

## Concept

#[sqlx(flatten)] embeds one FromRow struct inside another, filling its fields from the same row.

## Task

A bookmark query joins its tree, returning bookmark columns and tree columns side by side. Model it as a BookmarkRow containing a flattened Tree struct, fetch with query_as, and print 'title (in tree name)'.

## Starter

```rust
#[derive(sqlx::FromRow)]
struct Tree { tree_id: i64, tree_name: String }
#[derive(sqlx::FromRow)]
struct BookmarkRow { id: i64, title: String /* TODO: flattened Tree */ }
```

## Hints

- Use column aliases in the SQL (trees.id AS tree_id) so the flattened fields have unique names.
- The inner struct must itself derive FromRow.
- Flatten consumes columns by name from the same single row — no second query hides inside.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


