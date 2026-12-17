
# 059 — Tagged, Untagged, Adjacent

## Concept

Serde's enum representations (externally tagged by default, internally/adjacently tagged, untagged) decide the exact JSON shape of each variant.

## Task

Model tree nodes as an enum — Link { title, href } versus Folder { title, children } — and produce JSON shaped {"kind":"folder", ...} using internal tagging. Round-trip a small tree through serde_json and assert the JSON contains the tag field you chose.

## Starter

```rust
use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize, Debug)]
// TODO: #[serde(tag = "kind", rename_all = "lowercase")]
enum Node { Link { title: String, href: String }, Folder { title: String, children: Vec<Node> } }
```

## Hints

- Internal tagging requires the enum to serialize as a map — struct variants only.
- rename_all = "lowercase" makes variant names match JSON conventions.
- Untagged tries variants in order and hides failures — powerful, but debugging gets spooky.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


