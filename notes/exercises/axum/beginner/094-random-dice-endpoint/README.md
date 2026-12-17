
# 094 — Server-Side Dice

## Concept

Handlers can compute non-deterministic responses per request; a tiny hand-rolled pseudo-random source (clock-seeded) needs no external crates.

## Task

Build GET /roll/{sides} returning a number from 1 to sides inclusive, derived from the current time's nanoseconds modulo sides. Roll a d6 twenty times via a shell loop and eyeball that you get varied results including at least one 1 and one 6 (probably). Add a comment admitting this is dice-flavored determinism, not cryptography.

## Starter

```rust
async fn roll(axum::extract::Path(sides): axum::extract::Path<u64>) -> String {
    // TODO: SystemTime nanos -> (n % sides) + 1; handle sides == 0
    todo!()
}
```

## Hints

- subsec_nanos() on the SystemTime duration gives fast-changing input.
- sides == 0 would divide by zero — return a 400 for the impossible die.
- The rand crate is the grown-up answer; this exercise is about per-request computation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


