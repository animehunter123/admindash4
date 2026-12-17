
# Rust 012 - Generic Functions

> Track: Rust · Exercise 12 of 25 · Hints only - no solutions.

## Concept

Generics let one function work over many types, monomorphized at compile time - no runtime cost. Bounds state the minimum behavior required.

## Task

Write fn largest<T: PartialOrd>(list: &[T]) -> Option<&T> and fn first_or<'a, T>(list: &'a [T], fallback: &'a T) -> &'a T. Test largest on numbers and on strings.

## Starter snippet

```rust
// TODO: largest and first_or
```

## Hints

- Only ask for PartialOrd - do not require Clone/Copy you do not use.
- Empty slice has no largest: that is what the Option is for.

## Check yourself

Both work on at least two different element types.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


