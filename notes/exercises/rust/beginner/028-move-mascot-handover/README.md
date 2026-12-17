
# 028 — The Mascot Handover

## Concept

Move semantics: assigning a String moves it, and the old binding becomes invalid.

## Task

Create a String naming the team mascot, move it to a second variable, and print it from its new home — with a comment explaining why printing from the first variable fails.

## Starter

```rust
fn main() {
    let mascot = String::from("Ferris");
    // TODO: move mascot to a new variable and print from there
}
```

## Hints

- Heap data moves on assignment; it is not copied.
- Try the forbidden print, read the compiler's 'value moved' error, then remove it.
- The move keeps exactly one owner at all times.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


