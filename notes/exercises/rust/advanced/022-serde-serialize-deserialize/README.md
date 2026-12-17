
# Rust 022 - Serde: Serialize & Deserialize

> Track: Rust · Exercise 22 of 25 · Hints only - no solutions.

## Concept

Serde derives turn structs into JSON (and back) with #[derive(Serialize, Deserialize)]. Field names, defaults (#[serde(default)]), and renames control the JSON shape - the core of admindash4's JSON data file.

## Task

In a scratch cargo project with serde/serde_json: define Node { id: u64, title: String, #[serde(default)] tags: Vec<String> } deriving both traits, serialize a value to a JSON string, and parse a JSON string missing tags back into Node.

## Starter snippet

```rust
// Cargo: serde = { version = "1", features = ["derive"] }, serde_json = "1"
use serde::{Serialize, Deserialize};
#[derive(Serialize, Deserialize, Debug)]
struct Node { id: u64, title: String, /* TODO: tags with default */ }
fn main() { /* TODO */ }
```

## Hints

- Missing field without a default = deserialization error; that is what default fixes.
- serde_json::to_string / from_str are the two entry points.

## Check yourself

Round-trip works and JSON without tags still parses.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


