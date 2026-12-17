
# 096 — Shadow Writes

## Concept

During transition, writing to both stores (new writes mirrored) keeps the fallback fresh without trusting the new backend yet.

## Task

Add a shadow mode: add_bookmark writes to the JSON store as primary AND mirrors into sqlx, logging (not failing on) mirror errors. Add two bookmarks in shadow mode and verify both stores agree; then break the mirror on purpose and show the app survives, with the log line to prove it noticed.

## Starter

```rust
struct ShadowStore { primary: JsonStore, mirror: SqlxStore }
// TODO: add_bookmark writes primary, then mirror with error logged
```

## Hints

- Mirror failures must not fail the user's request — that tolerance is the design, and also its danger; say both in a comment.
- Reads still come from the primary during shadowing; flipping reads is the NEXT step, not this one.
- A periodic verifier run (previous exercise) is how shadow drift gets caught.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


