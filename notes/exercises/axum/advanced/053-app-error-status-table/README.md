
# 053 — Every Error Gets a Status

## Concept

A mature AppError maps each variant to a deliberate (StatusCode, message) pair in one match inside IntoResponse.

## Task

Extend an AppError with NotFound, Forbidden, Conflict and Internal variants, give each a distinct status and public-safe message, and test all four through real failing handlers.

## Starter

```rust
enum AppError { NotFound, Forbidden, Conflict(String), Internal }
// TODO: impl IntoResponse with one match
```

## Hints

- Internal's public message should hide details: log the cause, say 'internal error'.
- Conflict (409) suits duplicate-name creates — use it in a POST handler.
- Four small handlers, one per variant, keep the tests honest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


