
# 086 — Designing the Landing Zone

## Concept

A JSON tree (trees -> folders -> links, with tag lists) maps to relational tables: trees, nodes with parent_id, tags and a join table.

## Task

Before any migration code: design the schema for admindash's data file. Trees contain nested folder/link nodes; links carry multiple tags. Write the CREATE TABLE migration with primary keys, a self-referencing parent_id for nesting, and a join table for tags — with a comment defending each foreign key.

## Starter

```rust
-- TODO: CREATE TABLE trees (...)
-- TODO: CREATE TABLE nodes (..., parent_id REFERENCES nodes)
-- TODO: CREATE TABLE tags (...), node_tags (...)
```

## Hints

- Folders and links can be one nodes table with a kind column, or two tables — pick one and defend it in the comment.
- Order within a parent matters for a navbar: keep a position column from day one.
- Tags belong in their own table the moment two nodes can share one — stringly-typed tag columns are future pain.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


