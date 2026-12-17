
# 051 — Maybe Treasure

## Concept

Option<T> is Some(value) or None — Rust's answer to null.

## Task

Write a function that returns Some(gold) when given a map with an X on it and None for a blank map (decide by a bool). Print what each of the two maps yields using debug formatting.

## Starter

```rust
fn treasure(has_x: bool) -> Option<u32> {
    // TODO: Some(100) or None
}
fn main() {
    println!("{:?}", treasure(true));
}
```

## Hints

- Option and its variants live in the prelude; no import needed.
- An Option<u32> prints nicely with {:?}.
- Returning None needs no value inside the parentheses — there are none.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


