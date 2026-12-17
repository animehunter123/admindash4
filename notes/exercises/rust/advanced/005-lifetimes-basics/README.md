
# Rust 005 - Lifetimes Basics

> Track: Rust · Exercise 5 of 25 · Hints only - no solutions.

## Concept

A lifetime annotation describes how long a returned reference may live: it must not outlive the data it points to. Most lifetimes are elided; you write them when the compiler cannot infer which input a returned reference comes from.

## Task

Write first<'a>(a: &'a str, b: &'a str) -> &'a str returning a, and pick_title<'a>(flag: bool, a: &'a str, b: &'a str) -> &'a str. Call them with string literals and with borrowed Strings.

## Starter snippet

```rust
// TODO: write the two functions
fn main() {
    let x = String::from("Bookmarks");
    let y = String::from("Admin");
    println!("{}", pick_title(true, &x, &y));
}
```

## Hints

- 'a ties inputs and output together; it does not make anything live longer.
- String literals are &'static str - they satisfy any lifetime.

## Check yourself

Both functions compile without cloning, and you can say what 'a guarantees.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


