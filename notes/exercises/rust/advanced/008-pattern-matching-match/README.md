
# Rust 008 - Pattern Matching with match

> Track: Rust · Exercise 8 of 25 · Hints only - no solutions.

## Concept

match must be exhaustive and can destructure enums, tuples, and structs, bind values, and guard with if. It is an expression - it returns a value.

## Task

Given enum Scope { Bookmarks, Administrative, All }, write label(scope) -> &'static str and is_admin_only(scope) -> bool with match. Then match on a (Scope, bool) tuple (scope, logged_in) to produce an access message, using a guard or wildcard for the rest.

## Starter snippet

```rust
enum Scope { Bookmarks, Administrative, All }
// TODO
```

## Hints

- _ is the catch-all; place it last.
- Tuple patterns let you handle combinations without nested matches.

## Check yourself

All variants are handled without a compiler exhaustiveness error.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


