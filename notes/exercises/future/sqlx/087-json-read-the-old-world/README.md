
# 087 — Reading the Old World

## Concept

serde structs mirroring the existing JSON file let the importer parse admindash4.json with full type safety.

## Task

Define serde structs for the current data file's shape (top-level trees, recursive nodes, tag lists) and parse the real file into them. Print a census: trees, total nodes, folders vs links, distinct tags — the numbers every later migration step must reconcile against.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Node { title: String, url: Option<String>, children: Vec<Node> /* TODO: tags */ }
// TODO: read file, serde_json::from_str, census
```

## Hints

- Recursive types need the Vec<Node> inside Node itself — Rust handles this because Vec is a pointer-sized indirection.
- Option<String> for url is how folders (no url) and links (url) share one struct.
- Save the census output; the verification exercise later compares the database against exactly these numbers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


