
# 040 — From, Into, and a Pinch of Add

## Concept

Implementing From gives you Into for free, and std::ops traits (Add, Mul) let your types use +, *, and friends.

## Task

Give a Metres and a Feet type honest From conversions both ways, then implement Add for a Vec2 so map pins can be offset with +. Deliberately do NOT implement a lossy From<Feet> for u32, and say why in a comment.

## Starter

```rust
struct Metres(f64); struct Feet(f64);
// TODO: impl From<Metres> for Feet and back
#[derive(Debug, Clone, Copy)] struct Vec2 { x: f64, y: f64 }
// TODO: impl std::ops::Add for Vec2
```

## Hints

- impl From<A> for B automatically provides Into<B> for A — implement From only.
- Operator impls take self by value for small Copy types; Output is an associated type.
- From should never fail or lose information silently; fallible conversions belong to TryFrom.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


