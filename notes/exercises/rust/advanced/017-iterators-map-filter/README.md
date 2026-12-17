
# Rust 017 - Iterators: map, filter, chains

> Track: Rust · Exercise 17 of 25 · Hints only - no solutions.

## Concept

Iterators are lazy adapters over collections: iter() borrows, into_iter() consumes, iter_mut() mutates. Adapters chain; a consumer (collect, sum, count) runs them.

## Task

From Vec<(String, Vec<String>)> (title, tags): collect the titles of items tagged "rust", uppercased, sorted, in one iterator chain. Then count items with no tags using another chain.

## Starter snippet

```rust
fn main() {
    let items: Vec<(String, Vec<String>)> = vec![
        ("Rust Book".into(), vec!["rust".into()]),
        ("News".into(), vec![]),
    ];
    // TODO: one chain for rust titles, one for untagged count
}
```

## Hints

- filter's closure gets references - deref carefully.
- collect needs a type annotation: let v: Vec<_> = ...;

## Check yourself

Chain compiles, result is sorted uppercase rust titles; untagged count is 1.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


