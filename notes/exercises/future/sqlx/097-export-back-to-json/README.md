
# 097 — The Way Back Machine

## Concept

Exporting the database back to the original JSON shape proves the new store is a faithful superset and keeps backups portable.

## Task

Write the exporter: read trees, nodes (rebuilt into nested children by parent_id) and tags from sqlx, assemble the exact JSON structure the old file used, and write it out. Round-trip test: import file A, export file B, and diff their censuses.

## Starter

```rust
async fn export_json(pool: &sqlx::PgPool) -> sqlx::Result<serde_json::Value> {
    // TODO: flat node rows -> nested tree by parent_id, ordered by position
    todo!()
}
```

## Hints

- Rebuilding nesting is a group-by-parent pass: fetch all nodes for a tree ordered by position, then assemble recursively.
- Tags come back via a join query grouped per node.
- Pretty-print with serde_json::to_string_pretty so a human diff stays readable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


