
# 085 — Mini-Project: Migration as a Pure Function

## Concept

A schema migration is a data transform: parse the old shape (structs or Value), produce the new shape, never mutate files in the migration function itself.

## Task

Write migrate_v1_to_v2(v1_json: &str) -> Result<String, StoreError-ish> converting {"links": [{"name", "url"}]} into {"version": 2, "tree": [{"title", "href", "children": []}]}. The function must be pure and unit-testable: string in, string out, no file access anywhere.

## Starter

```rust
use serde::Deserialize;
#[derive(Deserialize)] struct V1 { links: Vec<V1Link> }
#[derive(Deserialize)] struct V1Link { name: String, url: String }
fn migrate_v1_to_v2(input: &str) -> Result<String, String> { todo!() }
```

## Hints

- Parse into V1 structs, build V2 structs, serialize — three boring steps, zero cleverness.
- Field renames (name->title, url->href) are just constructor arguments.
- Pretty-print the output (to_string_pretty) so humans can diff migrated files.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


