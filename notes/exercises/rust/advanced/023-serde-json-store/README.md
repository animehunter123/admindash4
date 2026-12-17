
# Rust 023 - Serde JSON Store Pattern

> Track: Rust · Exercise 23 of 25 · Hints only - no solutions.

## Concept

admindash4 persists its whole data file as JSON: load (or seed on missing file), mutate in memory, save back. Errors at load time must distinguish 'no file yet' from 'corrupt file'.

## Task

Implement a tiny store: struct Data { bookmarks: Vec<Node> } (reuse Node), fn load(path) -> Result<Data, Box<dyn Error>> returning a seeded default when the file does not exist but propagating parse errors, and fn save(path, &Data). Use std::fs + serde_json.

## Starter snippet

```rust
// TODO: Data, load (seed on NotFound, propagate other errors), save
```

## Hints

- Match on io::ErrorKind::NotFound instead of checking existence first.
- Saving via a temp string first means a serialize error never truncates the file.

## Check yourself

Load seeds on missing file, errors on corrupt JSON, save+load round-trips.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


