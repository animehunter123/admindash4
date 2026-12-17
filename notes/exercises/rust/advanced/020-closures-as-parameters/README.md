
# Rust 020 - Closures as Parameters: Fn Traits

> Track: Rust · Exercise 20 of 25 · Hints only - no solutions.

## Concept

Functions accept closures via Fn / FnMut / FnOnce bounds. FnOnce can be called once, FnMut mutates captures, Fn is the most reusable. Higher-order helpers keep admindash-style filtering generic.

## Task

Write fn apply_to_matching<T, F: Fn(&T) -> bool>(items: &[T], pred: F) -> Vec<&T> and fn run_twice<F: FnMut()>(mut f: F). Use the first to select admin titles, the second with a closure that increments a captured counter.

## Starter snippet

```rust
// TODO: the two generic functions + calls in main
```

## Hints

- If your closure mutates a capture, Fn alone will not accept it.
- impl Fn(...) -> ... argument syntax is fine for one-off parameters.

## Check yourself

Both helpers compile and are used with two different closures.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


