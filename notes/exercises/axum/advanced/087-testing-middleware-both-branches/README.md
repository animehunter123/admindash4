
# 087 — Testing the Gate, Open and Shut

## Concept

Middleware deserves direct oneshot tests for both its pass-through and rejection branches, including the exact rejection status.

## Task

For an API-key middleware app, write tests: no header gives 401 and the handler is not reached, correct header gives 200, wrong header gives 401 — and prove handler-not-reached by having the handler bump a counter in state.

## Starter

```rust
#[tokio::test]
async fn gate_rejects_and_passes() {
    // TODO: three oneshot calls, counter assertion at the end
}
```

## Hints

- A counter in state distinguishes 'rejected by middleware' from 'handler errored'.
- Wrong and missing headers should behave identically — pin that.
- Build the app once per test with fresh state to keep counts predictable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


