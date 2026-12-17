
# Rust 021 - Modules, Paths & Visibility

> Track: Rust · Exercise 21 of 25 · Hints only - no solutions.

## Concept

mod organizes code; items are private by default, pub exposes them. crate::, super::, self:: are path roots. admindash4 splits handlers, store, and models into modules exactly like this.

## Task

In one file, create mod store with a private fn validate and a pub fn save(title: &str) -> bool that uses it, and mod ui with a pub function calling crate::store::save. Try (in a comment) accessing validate from ui and note why it fails. Add pub(crate) somewhere it makes sense and explain it.

## Starter snippet

```rust
mod store {
    fn validate(title: &str) -> bool { !title.trim().is_empty() }
    // TODO: pub save
}
mod ui {
    // TODO: call crate::store::save
}
fn main() { }
```

## Hints

- Private means visible to the module and its descendants only.
- pub(crate) is the usual 'internal API' visibility in an app.

## Check yourself

Code compiles; comments correctly explain validate's invisibility.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


