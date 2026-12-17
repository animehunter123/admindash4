
# 058 — Serde Attributes: Defaults and Aliases

## Concept

#[serde(default)], rename, alias, and skip give old JSON files forward compatibility: missing fields fall back, renamed fields still load.

## Task

Evolve a bookmark Node struct: add a pinned field that old data files lack (must default to false), accept the legacy key 'url' for a field now called href via alias, and skip serializing an empty tags list. Prove it by deserializing a v1-shaped JSON string in a test.

## Starter

```rust
use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize, Debug)]
struct Node { title: String, /* TODO: href with alias, pinned with default, tags with skip */ }
const V1_JSON: &str = r#"{"title":"Docs","url":"https://doc.rust-lang.org"}"#;
```

## Hints

- #[serde(default)] uses the field type's Default; bool defaults to false for free.
- alias accepts the old name on read while rename changes the written name — pick carefully.
- skip_serializing_if = "Vec::is_empty" keeps output files tidy.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


