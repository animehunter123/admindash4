
# Rust 013 - Generic Structs & Enums

> Track: Rust · Exercise 13 of 25 · Hints only - no solutions.

## Concept

Structs and enums can be generic too: struct Page<T> { items: Vec<T>, page: usize }; Result<T,E> is the famous generic enum. Methods may add bounds only where needed.

## Task

Define struct Page<T> { items: Vec<T>, total: usize } with len(&self), is_empty(&self), and first(&self) -> Option<&T>. Create a Page<String> (board titles) and a Page<i32>. Add a bounded impl: impl<T: std::fmt::Display> Page<T> with render_titles.

## Starter snippet

```rust
struct Page<T> { items: Vec<T>, total: usize }
// TODO
```

## Hints

- Unbounded impl for plain accessors; bounded impl only for Display-using code.
- Field types substitute T exactly like function arguments.

## Check yourself

Both Page types work; render_titles exists only where Display does.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


