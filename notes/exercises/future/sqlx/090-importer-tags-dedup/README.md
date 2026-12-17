
# 090 — Importer, Step Three: Tags Without Duplicates

## Concept

Tags are inserted once per distinct name (INSERT ... ON CONFLICT DO NOTHING / select-then-insert) and linked via the join table.

## Task

Finish the importer's data path: while inserting nodes, collect their tags, ensure each distinct tag exists exactly once in the tags table, and write node_tags rows linking them. Verify: distinct tag count in SQL equals the census count from the JSON.

## Starter

```rust
// TODO: per node, per tag: ensure tag id (cache in a HashMap<String, i64>)
// TODO: INSERT INTO node_tags (node_id, tag_id) VALUES (...)
```

## Hints

- A HashMap cache plus an upsert is belt and braces; either alone can work — use both and say why.
- Tag normalization (trim, case) is a policy decision: make it NOW and write it in a comment.
- The join insert is where a transaction earns its keep — a crash here must not leave half-tagged nodes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


