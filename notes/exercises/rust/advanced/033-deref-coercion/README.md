
# 033 — Deref: The Polite Fiction

## Concept

Implementing Deref lets a wrapper act like its inner type, and deref coercion turns &Box<T>, &String, and &Vec<T> into &T, &str, and &[T] automatically.

## Task

Build a Shouty(String) newtype that implements Deref<Target = str> so it can be passed anywhere &str is expected, plus a loud() method of its own. Show a plain fn shout(&str) accepting a &Shouty, a &String, and a &Box<str> with no manual conversions.

## Starter

```rust
use std::ops::Deref;
struct Shouty(String);
// TODO: impl Deref for Shouty with Target = str
fn shout(s: &str) -> String { s.to_uppercase() }
```

## Hints

- deref() returns &Self::Target — here, &self.0 as &str via &self.0[..].
- Deref is for smart-pointer-like types; ordinary structs should use explicit methods instead.
- The coercion happens at call sites, so shout needs no overloads.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


