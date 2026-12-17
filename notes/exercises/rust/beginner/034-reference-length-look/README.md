
# 034 — Look, Don't Take

## Concept

Passing a reference &String borrows the value so the caller keeps ownership.

## Task

Write a function that takes &String and returns its length. Call it on your favorite book title, then print the title itself afterwards to prove you still own it.

## Starter

```rust
fn length_of(title: &String) -> usize {
    // TODO: return the length
}
fn main() {
    let title = String::from("The Left Hand of Darkness");
}
```

## Hints

- Call it with &title to lend, not give.
- Inside, title.len() works through the reference.
- len() returns usize.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


