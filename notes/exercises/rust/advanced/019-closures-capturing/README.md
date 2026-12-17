
# Rust 019 - Closures: Capturing Environment

> Track: Rust · Exercise 19 of 25 · Hints only - no solutions.

## Concept

Closures are anonymous functions that capture variables from scope - by reference, mutably, or by move (move closures own their captures, required for threads/async).

## Task

Sort Vec<String> titles by a captured reverse: bool flag, and filter by a captured min_len. Then make a move closure that owns a prefix String and tests whether a title starts with it.

## Starter snippet

```rust
fn main() {
    let mut titles = vec!["Admin".to_string(), "Bookmarks".to_string(), "Board".to_string()];
    let reverse = false;
    // TODO: sort_by with captured flag; move closure with prefix
}
```

## Hints

- sort_by's closure returns an Ordering; reversing swaps the comparison.
- Without move, the closure borrows prefix - fine until the closure must outlive the scope.

## Check yourself

Sorting respects the flag; the move closure works where ownership is required.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


