
# 062 — Version One, Version Two

## Concept

Nesting the same feature router shape under /v1 and /v2 prefixes is the standard layout for versioned APIs.

## Task

Build two tiny routers: v1 with GET /mood returning "v1 mood: chill", v2 with GET /mood returning "v2 mood: chill, but structured". Nest them at /v1 and /v2 so both moods are served side by side. Old clients keep their chill; new clients get the deluxe chill.

## Starter

```rust
fn v1() -> axum::Router { todo!() }
fn v2() -> axum::Router { todo!() }
// TODO: nest both into one app
```

## Hints

- The two inner routers each define just /mood — the prefixes disambiguate them.
- This is nest used twice, not a new concept — reuse is the point.
- A shared handler returning different strings per version can be two tiny handlers instead; clarity wins.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


