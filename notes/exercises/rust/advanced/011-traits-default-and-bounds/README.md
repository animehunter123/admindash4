
# Rust 011 - Trait Defaults & Bounds

> Track: Rust · Exercise 11 of 25 · Hints only - no solutions.

## Concept

Trait bounds (fn f(x: impl Trait) / <T: Trait>) restrict generics to types with needed behavior. Supertraits and where clauses keep long bounds readable.

## Task

Write fn print_all<T: Summarise>(items: &[T]) using the previous exercise's trait, and a second version of any function taking two bounds (Summarise + Clone) written with a where clause. Call print_all on a Vec of bookmarks.

## Starter snippet

```rust
// Reuse trait Summarise from the previous exercise.
// TODO: print_all with a bound, and one function with a where clause
```

## Hints

- impl Trait in argument position is sugar for a generic with a bound.
- If the bound list hurts to read, that is the cue for where.

## Check yourself

print_all works for any Summarise slice, not just bookmarks.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


