
# 067 — Admin Pants Required

## Concept

A role-checking layer on a merged admin router turns a whole feature area admin-only without repeating checks per handler.

## Task

Merge board_admin_routes() and user_admin_routes() into one admin router, guard the merged result with a layer demanding an x-role: admin header, and test a non-admin is rejected from both areas.

## Starter

```rust
fn admin_routes() -> Router {
    Router::new().merge(board_admin()).merge(user_admin())
    // TODO: one layer guards the merged whole
}
```

## Hints

- Layer after merge guards everything merged so far in one place.
- Handlers themselves stay role-agnostic — the layer owns the rule.
- Also test that x-role: admin passes both areas, proving one guard, two features.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


