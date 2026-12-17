
# 036 — Elision and the 'static Mirage

## Concept

Lifetime elision rules cover most function signatures; 'static means owned-or-forever, and T: 'static bounds are about not borrowing short-lived data.

## Task

Fix a grab-bag of five small broken signatures (provided as commented sketches in your notes): a longest-of-two needing an explicit lifetime, a first-item getter covered by elision, and a thread-spawn helper that truly needs owned data. Write each correctly and label which elision rule applied.

## Starter

```rust
// fn longest(a: &str, b: &str) -> &str  // needs help
// fn first<T>(xs: &[T]) -> Option<&T>   // elision covers it
fn longest<'a>(a: &'a str, b: &'a str) -> &'a str { todo!() }
```

## Hints

- Elision: each input lifetime gets its own parameter, &self wins, otherwise the output borrows from all inputs and needs annotation.
- 'static on a reference means it points to data that lives forever, like string literals.
- A T: 'static bound accepts owned types — it does not force leaks.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


