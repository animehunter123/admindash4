
# 086 — Mini-Project: The Migration Chain

## Concept

Versioned data upgrades step by step (v1->v2->v3) via a dispatcher that reads the version field and applies each step in order, so any old file reaches current.

## Task

Add a v2->v3 step (v3 adds a 'pinned': false to every node and renames 'tree' to 'bookmarks') and a migrate_to_current(json) dispatcher that detects versions 1, 2, or 3 and chains the right steps. A v3 input must come back semantically unchanged, and an unknown version must error, not guess.

## Starter

```rust
fn version_of(v: &serde_json::Value) -> Option<u64> { v.get("version").and_then(|x| x.as_u64()) }
fn migrate_to_current(input: &str) -> Result<String, String> { todo!() }
```

## Hints

- Working on serde_json::Value suits dispatching; typed structs suit each individual step — mixing is fine.
- Match on the detected version and loop/chain until you reach current.
- Missing version field: decide (treat as v1? error?) and encode the decision in a test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


