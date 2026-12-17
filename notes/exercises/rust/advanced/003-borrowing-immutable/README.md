
# Rust 003 - Borrowing: Immutable References

> Track: Rust · Exercise 3 of 25 · Hints only - no solutions.

## Concept

A reference &T lets a function read a value without taking ownership. You may have many immutable borrows at once. Handlers in admindash4 borrow State and query data this way constantly.

## Task

Write count_nodes(titles: &[String]) -> usize and longest(titles: &[String]) -> Option<&String> (returning a borrow is a stretch goal - if the signature fights you, return an owned Option<String> and note why). Call both while still owning the vector in main.

## Starter snippet

```rust
fn main() {
    let titles = vec!["Home".to_string(), "Bookmarks".to_string()];
    // TODO: call your functions with a borrow, then print titles again
}
```

## Hints

- Pass &titles, not titles, so ownership stays in main.
- Slices &[String] accept a borrowed Vec - more flexible than &Vec<String>.

## Check yourself

titles is still usable after both calls and the counts are correct.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


