
# 088 — Importer, Step One: Trees

## Concept

An importer inserts parent entities first and records a mapping from old identifiers to new database ids.

## Task

Write the importer's first step: for each tree in the parsed JSON, insert a trees row and record (tree name -> new id) in a HashMap the later steps will consult. Run it against an empty database and list the trees table.

## Starter

```rust
async fn import_trees(pool: &sqlx::PgPool, data: &OldData) -> sqlx::Result<HashMap<String, i64>> {
    // TODO: INSERT ... RETURNING id per tree
    todo!()
}
```

## Hints

- RETURNING id (Postgres) or last_insert_rowid (SQLite) — know which your backend gives you.
- The map is the importer's memory; nodes cannot be inserted without it.
- Wrap steps in a transaction later — for now, get one step observably right.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


