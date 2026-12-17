
# 075 — The Orphan Rule Detour

## Concept

You can't impl a foreign trait for a foreign type; the newtype wrapper is the standard detour for adding behavior to types like Vec<T> from other crates.

## Task

You want Display for Vec<String> (a shopping-list format) but the orphan rule says no. Wrap it in a ShoppingList(Vec<String>) newtype, implement Display and Deref<Target = [String]> for it, and format a list as '1. milk  2. eggs' — then write the two-line comment explaining which rule you routed around.

## Starter

```rust
use std::fmt;
struct ShoppingList(Vec<String>);
// TODO: impl fmt::Display (numbered lines) + Deref to [String]
```

## Hints

- The rule: either the trait or the type must be local to your crate.
- Deref to a slice gives you iteration and indexing for free without exposing the Vec mutably.
- Local helper traits are the other detour — define your own trait and impl it for the foreign type freely.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


