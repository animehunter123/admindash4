
# Axum 022 - Testing State, Auth & Errors

> Track: Axum · Exercise 22 of 25 · Hints only - no solutions.

## Concept

Tests can seed state (build the app with a known store), send headers, and assert error mapping - the regression net for gating and 404 behavior.

## Task

Build app_with(state) taking a seeded store, protect one route with a token check, and test: seeded item found (200), missing item (404 with message), protected route without token (401) and with token (200). Four tests.

## Starter snippet

```rust
// TODO: app_with + 4 oneshot tests
```

## Hints

- Seeding via the app constructor keeps tests independent of each other.
- Assert on body text for the 404 message, not just status.

## Check yourself

All four tests pass and each builds its own app instance.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


