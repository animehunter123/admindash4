
# 042 — A Struct That Ages

## Concept

A struct instance must be entirely mut before any field can change.

## Task

Define a Cat struct with name and naps fields, create a mutable cat, add two naps after a long afternoon, and print the final nap tally.

## Starter

```rust
struct Cat { name: String, naps: u32 }
fn main() {
    // TODO: create a mut cat and update naps
}
```

## Hints

- mut goes on the instance binding, not on the struct definition.
- cat.naps += 2 changes just that field.
- Rust has no per-field mutability for ordinary structs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


