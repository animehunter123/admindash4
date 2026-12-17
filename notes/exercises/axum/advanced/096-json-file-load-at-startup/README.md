
# 096 — Waking Up With Yesterday's Data

## Concept

Loading state from a JSON file at startup means: read if present, deserialize, and fall back to a seeded default when the file is missing or corrupt.

## Task

Write load_store(path) -> Store that returns parsed data when the file exists, a default seed when it does not, and seed-plus-a-warning (via eprintln) when parsing fails — never a panic — with tests for all three cases using temp files.

## Starter

```rust
fn load_store(path: &Path) -> Store {
    // TODO: match on read_to_string, then on serde_json::from_str
    todo!()
}
```

## Hints

- Two nested fallible steps (read, parse) want two separate fallbacks.
- std::env::temp_dir plus a unique file name keeps tests hermetic.
- Corrupt-but-present falling back silently would eat user data — the warning matters.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


