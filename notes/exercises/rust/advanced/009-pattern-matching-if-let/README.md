
# Rust 009 - if let, while let & let else

> Track: Rust · Exercise 9 of 25 · Hints only - no solutions.

## Concept

When you only care about one pattern, if let / while let / let else are terser than a full match. let else is ideal for early return on the failure case.

## Task

Rewrite three small flows: (1) print a user name only if Option is Some, (2) pop titles from a Vec with while let, (3) a function that returns early with let else when a config Option<String> is None.

## Starter snippet

```rust
fn greet(user: Option<String>) {
    // TODO: if let
}
fn require_name(cfg: Option<String>) -> String {
    // TODO: let else
    todo!()
}
```

## Hints

- let else's else block must diverge (return / break / panic).
- while let Some(x) = vec.pop() ends naturally on None.

## Check yourself

All three compile; no full match is used where a single pattern suffices.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


